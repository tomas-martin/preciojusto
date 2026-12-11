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

async function queryGroq(apiKey: string, prompt: string) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'groq/compound-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq (${res.status}): ${errText.slice(0, 180)}`);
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

  // Extraer fuentes reales devueltas por la herramienta web de Groq Compound
  const toolSources: SourceLink[] = [];
  for (const tool of msg?.executed_tools ?? []) {
    for (const item of tool.search_results?.results ?? []) {
      if (item.url) {
        toolSources.push({ title: item.title || 'Fuente web', url: item.url });
      }
    }
  }

  return {
    ...parsed,
    sources: toolSources.length > 0 ? toolSources : parsed.sources,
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
      ? await queryGroq(groqKey, prompt)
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
