/**
 * Vercel Serverless Function: POST /api/ai/search-province-prices
 * Busca precios de referencia de un producto en una provincia argentina
 * utilizando búsqueda web en tiempo real con el proveedor de IA configurado.
 *
 * Variables de entorno soportadas en Vercel (NO usar prefijo VITE_):
 * - GROQ_API_KEY (Recomendado: gratis sin tarjeta, usa groq/compound-mini con búsqueda web)
 * - OPENROUTER_API_KEY (usa :online con búsqueda web)
 * - OPENAI_API_KEY (usa gpt-4o-mini con web_search_preview)
 * - GEMINI_API_KEY (usa Gemini con google_search)
 */

interface RequestBody {
  query?: string;
  province?: string;
  city?: string;
}

interface Finding {
  store?: string;
  productTitle?: string;
  priceArs?: number | null;
  notes?: string;
}

interface SourceLink {
  title: string;
  url: string;
}

function buildPrompt(query: string, locationLabel: string): string {
  return `Sos un asistente de compras para Argentina.
Buscá en la web precios actuales y reales publicados para el producto "${query}" en supermercados, mayoristas o comercios de "${locationLabel}".

Respondé exclusivamente en JSON válido con esta estructura exacta (sin markdown ni texto extra):
{
  "summary": "Resumen breve de 1 o 2 oraciones sobre los precios encontrados en esa provincia.",
  "findings": [
    {
      "store": "Nombre del comercio o cadena",
      "productTitle": "Nombre exacto del producto encontrado",
      "priceArs": 1250.50,
      "notes": "Presentación, promo o aclaración si existe"
    }
  ],
  "sources": [
    {
      "title": "Nombre del sitio",
      "url": "https://..."
    }
  ]
}

Reglas estrictas:
- Incluí únicamente precios que hayas encontrado en fuentes web reales.
- Si no encontrás un precio exacto en esa provincia, devolvé "findings": [] y explicalo honestamente en "summary". Nunca inventes precios.`;
}

function parseJsonFromText(rawText: string): {
  summary: string;
  findings: Finding[];
  sources: SourceLink[];
} {
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch
      ? (JSON.parse(jsonMatch[0]) as {
          summary?: string;
          findings?: Finding[];
          sources?: SourceLink[];
        })
      : null;

    return {
      summary: parsed?.summary ?? (rawText || 'No se pudo interpretar la respuesta.'),
      findings: Array.isArray(parsed?.findings) ? parsed.findings : [],
      sources: Array.isArray(parsed?.sources)
        ? parsed.sources.filter((s) => Boolean(s?.url))
        : [],
    };
  } catch {
    return {
      summary: rawText || 'No se pudo interpretar la respuesta.',
      findings: [],
      sources: [],
    };
  }
}

interface SupermarketResult {
  store: string;
  productTitle: string;
  brand: string;
  priceArs: number;
  listPriceArs?: number;
  url: string;
}

const ARGENTINE_VTEX_STORES = [
  { name: 'Carrefour Argentina', baseUrl: 'https://www.carrefour.com.ar' },
  { name: 'Vea Supermercados', baseUrl: 'https://www.vea.com.ar' },
  { name: 'Jumbo Argentina', baseUrl: 'https://www.jumbo.com.ar' },
  { name: 'MásOnline (Changomas)', baseUrl: 'https://www.masonline.com.ar' },
  { name: 'Dia Online', baseUrl: 'https://diaonline.supermercadosdia.com.ar' },
];

async function fetchArgentineSupermarketPrices(query: string): Promise<SupermarketResult[]> {
  const requests = ARGENTINE_VTEX_STORES.map(async (store) => {
    try {
      const url = `${store.baseUrl}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(
        query
      )}&_from=0&_to=3`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(4000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PrecioJustoBot/1.0)',
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const items = (await res.json()) as Array<{
        productName?: string;
        brand?: string;
        link?: string;
        items?: Array<{
          sellers?: Array<{
            commertialOffer?: {
              Price?: number;
              ListPrice?: number;
              IsAvailable?: boolean;
            };
          }>;
        }>;
      }>;

      const parsed: SupermarketResult[] = [];
      for (const item of items) {
        const offer = item.items?.[0]?.sellers?.[0]?.commertialOffer;
        const price = offer?.Price;
        if (typeof price === 'number' && price > 0 && offer?.IsAvailable !== false) {
          parsed.push({
            store: store.name,
            productTitle: item.productName ?? query,
            brand: item.brand ?? '',
            priceArs: price,
            listPriceArs:
              offer?.ListPrice && offer.ListPrice > price ? offer.ListPrice : undefined,
            url: item.link ?? store.baseUrl,
          });
        }
      }
      return parsed;
    } catch {
      return [];
    }
  });

  const settled = await Promise.allSettled(requests);
  return settled
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .slice(0, 15);
}

async function fetchWebSnippets(searchQuery: string): Promise<Array<{ title: string; url: string; snippet: string }>> {
  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'es-AR,es;q=0.9',
        },
      }
    );
    if (!res.ok) return [];
    const html = await res.text();

    const results: Array<{ title: string; url: string; snippet: string }> = [];
    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    const links = Array.from(html.matchAll(linkRegex));
    const snippets = Array.from(html.matchAll(snippetRegex));

    for (let i = 0; i < Math.min(links.length, 8); i++) {
      let url = links[i][1] || '';
      const uddgMatch = url.match(/uddg=([^&]+)/);
      if (uddgMatch) {
        url = decodeURIComponent(uddgMatch[1]);
      }
      const title = links[i][2].replace(/<[^>]+>/g, '').trim();
      const snippet = (snippets[i]?.[1] ?? '').replace(/<[^>]+>/g, '').trim();
      if (url && title) {
        results.push({ title, url, snippet });
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function getAvailableGroqModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    return (data.data ?? [])
      .map((m) => m.id ?? '')
      .filter(
        (id) =>
          Boolean(id) &&
          !id.includes('whisper') &&
          !id.includes('guard') &&
          !id.includes('tts') &&
          !id.includes('orpheus')
      );
  } catch {
    return [];
  }
}

async function queryGroq(apiKey: string, prompt: string, rawQuery: string, locationLabel: string) {
  const availableModels = await getAvailableGroqModels(apiKey);
  const preferredOrder = [
    process.env.GROQ_MODEL,
    'groq/compound',
    'groq/compound-mini',
    'compound-beta',
    'compound-beta-mini',
    'llama-3.3-70b-versatile',
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'llama-3.1-8b-instant',
    'qwen/qwen3-32b',
    'openai/gpt-oss-20b',
    'openai/gpt-oss-120b',
  ].filter((m): m is string => Boolean(m));

  const pickedModel =
    preferredOrder.find((m) => availableModels.includes(m)) ??
    availableModels[0] ??
    'llama-3.1-8b-instant';

  const isCompound = pickedModel.includes('compound');

  let finalPrompt = prompt;
  let webResults: Array<{ title: string; url: string; snippet: string }> = [];
  let supermarketResults: SupermarketResult[] = [];

  if (!isCompound) {
    supermarketResults = await fetchArgentineSupermarketPrices(rawQuery);
    if (supermarketResults.length === 0) {
      webResults = await fetchWebSnippets(`precio "${rawQuery}" supermercado ${locationLabel}`);
    }

    const marketBlock =
      supermarketResults.length > 0
        ? supermarketResults
            .map(
              (r, i) =>
                `[S${i + 1}] Comercio: ${r.store} | Producto: ${r.productTitle} | Marca: ${r.brand} | Precio actual ARS: ${r.priceArs}${
                  r.listPriceArs ? ` (Antes: ${r.listPriceArs})` : ''
                } | Link: ${r.url}`
            )
            .join('\n')
        : 'Sin resultados directos de supermercados online.';

    const webBlock =
      webResults.length > 0
        ? webResults
            .map((r, i) => `[W${i + 1}] ${r.title} (${r.url})\n${r.snippet}`)
            .join('\n\n')
        : '';

    finalPrompt = `Sos un asistente de compras para Argentina.
Analizá únicamente los siguientes datos reales obtenidos ahora para "${rawQuery}" pensando en un comprador ubicado en "${locationLabel}" (no llames a ninguna herramienta externa).

Precios reales de supermercados argentinos:
${marketBlock}
${webBlock ? `\nResultados web adicionales:\n${webBlock}` : ''}

Respondé exclusivamente en JSON válido con esta estructura exacta (sin markdown ni texto extra):
{
  "summary": "Resumen breve de 1 o 2 oraciones comparando los precios encontrados y aclarando si las cadenas operan en la provincia.",
  "findings": [
    {
      "store": "Nombre del comercio o cadena",
      "productTitle": "Nombre exacto del producto encontrado",
      "priceArs": 1250.50,
      "notes": "Presentación, oferta o aclaración si existe"
    }
  ],
  "sources": []
}

Reglas estrictas:
- Seleccioná hasta 6 resultados más relevantes para "${rawQuery}" (descartá productos que no correspondan, ej. galletitas si buscó leche).
- Copiá exactamente el precio numérico (priceArs) de los datos reales de arriba. Nunca inventes precios.
- Si no hay resultados relevantes, devolvé "findings": [] y explicalo en "summary".`;
  }

  const requestBody: Record<string, unknown> = {
    model: pickedModel,
    messages: [{ role: 'user', content: finalPrompt }],
    temperature: 0.1,
  };
  if (!isCompound) {
    requestBody.tool_choice = 'none';
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq (${res.status} con ${pickedModel}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
        executed_tools?: Array<{
          search_results?: {
            results?: Array<{ title?: string; url?: string }>;
          };
        }>;
      };
    }>;
  };

  const msg = data.choices?.[0]?.message;
  const parsed = parseJsonFromText(msg?.content ?? '');

  const toolSources: SourceLink[] = [];
  for (const tool of msg?.executed_tools ?? []) {
    for (const item of tool.search_results?.results ?? []) {
      if (item.url) {
        toolSources.push({ title: item.title || 'Fuente web', url: item.url });
      }
    }
  }

  const supermarketSources = supermarketResults.slice(0, 6).map((r) => ({
    title: `${r.store}: ${r.productTitle}`,
    url: r.url,
  }));
  const fallbackSources = webResults.map((r) => ({ title: r.title, url: r.url }));

  return {
    ...parsed,
    sources:
      toolSources.length > 0
        ? toolSources
        : supermarketSources.length > 0
          ? supermarketSources
          : fallbackSources.length > 0
            ? fallbackSources
            : parsed.sources,
  };
}

async function queryOpenRouter(apiKey: string, prompt: string) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-001:online',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenRouter (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  return parseJsonFromText(data.choices?.[0]?.message?.content ?? '');
}

async function queryOpenAI(apiKey: string, prompt: string) {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      tools: [{ type: 'web_search_preview' }],
      input: prompt,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as { output_text?: string };
  return parseJsonFromText(data.output_text ?? '');
}

async function queryGemini(apiKey: string, prompt: string) {
  const candidateModels = Array.from(
    new Set([process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'])
  );

  let geminiRes: Response | null = null;
  let lastErrText = '';

  for (const model of candidateModels) {
    geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.2 },
        }),
      }
    );

    if (geminiRes.ok) break;
    lastErrText = await geminiRes.text();
    if (geminiRes.status !== 404 && geminiRes.status !== 429) break;
  }

  if (!geminiRes || !geminiRes.ok) {
    const status = geminiRes?.status ?? 502;
    if (status === 429) {
      throw new Error(
        'Tu clave de Gemini alcanzó el límite de cuota gratuita (429). Podés configurar GROQ_API_KEY (gratis sin tarjeta) como alternativa en Vercel.'
      );
    }
    throw new Error(`Gemini (${status}): ${lastErrText.slice(0, 180)}`);
  }

  const data = (await geminiRes.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  };

  const candidate = data.candidates?.[0];
  const rawText = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const parsed = parseJsonFromText(rawText);
  const groundingSources =
    candidate?.groundingMetadata?.groundingChunks
      ?.map((chunk) => ({
        title: chunk.web?.title ?? 'Fuente web',
        url: chunk.web?.uri ?? '',
      }))
      .filter((s) => Boolean(s.url)) ?? [];

  return {
    ...parsed,
    sources: groundingSources.length > 0 ? groundingSources : parsed.sources,
  };
}

export default async function handler(
  req: { method?: string; body?: RequestBody },
  res: {
    status: (code: number) => { json: (data: unknown) => void };
  }
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Método no permitido' });
  }

  const groqKey = process.env.GROQ_API_KEY;
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;

  if (!groqKey && !openRouterKey && !openAiKey && !geminiKey) {
    return res.status(501).json({
      status: 'unconfigured',
      message:
        'Falta configurar una clave de IA en Vercel (GROQ_API_KEY gratis, OPENROUTER_API_KEY, OPENAI_API_KEY o GEMINI_API_KEY).',
    });
  }

  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const province = typeof req.body?.province === 'string' ? req.body.province.trim() : '';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';

  if (query.length < 2 || province.length < 2) {
    return res.status(400).json({
      status: 'error',
      message: 'Indicá el producto y la provincia para buscar.',
    });
  }

  const locationLabel = city ? `${city}, ${province}, Argentina` : `${province}, Argentina`;
  const prompt = buildPrompt(query, locationLabel);

  try {
    const result = groqKey
      ? await queryGroq(groqKey, prompt, query, locationLabel)
      : openRouterKey
        ? await queryOpenRouter(openRouterKey, prompt)
        : openAiKey
          ? await queryOpenAI(openAiKey, prompt)
          : await queryGemini(geminiKey!, prompt);

    return res.status(200).json({
      status: 'ok',
      province,
      city: city || null,
      summary: result.summary,
      findings: result.findings,
      sources: result.sources,
    });
  } catch (err) {
    return res.status(502).json({
      status: 'error',
      message: err instanceof Error ? err.message : 'Error interno en la búsqueda con IA.',
    });
  }
}
