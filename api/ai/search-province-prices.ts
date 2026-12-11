/**
 * Vercel Serverless Function: POST /api/ai/search-province-prices
 * Busca precios de referencia de un producto en una provincia argentina
 * utilizando Gemini API con Google Search Grounding.
 *
 * Variable de entorno requerida en Vercel (NO usar prefijo VITE_):
 * - GEMINI_API_KEY (o AI_PROVIDER_API_KEY)
 */

interface RequestBody {
  query?: string;
  province?: string;
  city?: string;
}

interface GeminiGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface GeminiCandidate {
  content?: {
    parts?: Array<{ text?: string }>;
  };
  groundingMetadata?: {
    groundingChunks?: GeminiGroundingChunk[];
  };
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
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

  const apiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;
  if (!apiKey) {
    return res.status(501).json({
      status: 'unconfigured',
      message:
        'Falta configurar GEMINI_API_KEY en las variables de entorno del servidor (Vercel → Settings → Environment Variables).',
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

  const prompt = `Sos un asistente de compras para Argentina.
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
  ]
}

Reglas estrictas:
- Incluí únicamente precios que hayas encontrado en fuentes web reales.
- Si no encontrás un precio exacto en esa provincia, devolvé "findings": [] y explicalo honestamente en "summary". Nunca inventes precios.`;

  const candidateModels = Array.from(
    new Set([
      process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      'gemini-2.5-flash-lite',
    ])
  );

  try {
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
            generationConfig: {
              temperature: 0.2,
            },
          }),
        }
      );

      if (geminiRes.ok) break;
      lastErrText = await geminiRes.text();

      // Si es 404 o 429 probamos el siguiente modelo candidato
      if (geminiRes.status !== 404 && geminiRes.status !== 429) {
        break;
      }
    }

    if (!geminiRes || !geminiRes.ok) {
      const status = geminiRes?.status ?? 502;
      if (status === 429) {
        return res.status(429).json({
          status: 'error',
          message:
            'Tu clave de Gemini alcanzó el límite de cuota gratuita (429). En Google AI Studio, el uso de búsqueda web (Google Search Grounding) suele requerir habilitar facturación (Pay-as-you-go) o esperar a que se renueve la cuota.',
        });
      }
      return res.status(502).json({
        status: 'error',
        message: `Error al consultar el proveedor de IA (${status}): ${lastErrText.slice(0, 180)}`,
      });
    }

    const data = (await geminiRes.json()) as GeminiResponse;
    const candidate = data.candidates?.[0];
    const rawText = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';

    const sources =
      candidate?.groundingMetadata?.groundingChunks
        ?.map((chunk) => ({
          title: chunk.web?.title ?? 'Fuente web',
          url: chunk.web?.uri ?? '',
        }))
        .filter((s) => Boolean(s.url)) ?? [];

    let parsed: {
      summary?: string;
      findings?: Array<{
        store?: string;
        productTitle?: string;
        priceArs?: number | null;
        notes?: string;
      }>;
    } = {};

    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { summary: rawText, findings: [] };
    } catch {
      parsed = { summary: rawText || 'No se pudo interpretar la respuesta.', findings: [] };
    }

    return res.status(200).json({
      status: 'ok',
      province,
      city: city || null,
      summary: parsed.summary ?? 'Resultados obtenidos de búsqueda web.',
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
      sources,
    });
  } catch (err) {
    return res.status(500).json({
      status: 'error',
      message: err instanceof Error ? err.message : 'Error interno en la búsqueda con IA.',
    });
  }
}
