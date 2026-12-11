/**
 * Vercel Serverless Function: POST /api/ai/daily-deals
 * Busca productos con descuento real vigente hoy (ListPrice > Price) en
 * supermercados argentinos y los cura con IA según la provincia del usuario.
 */

interface RequestBody {
  province?: string;
  city?: string;
}

interface RawDeal {
  store: string;
  productTitle: string;
  brand: string;
  previousPrice: number;
  currentPrice: number;
  discountPercentage: number;
  imageUrl?: string;
  url: string;
}

const STORES = [
  { name: 'Carrefour Argentina', baseUrl: 'https://www.carrefour.com.ar' },
  { name: 'Vea Supermercados', baseUrl: 'https://www.vea.com.ar' },
  { name: 'Jumbo Argentina', baseUrl: 'https://www.jumbo.com.ar' },
  { name: 'MásOnline (Changomas)', baseUrl: 'https://www.masonline.com.ar' },
  { name: 'Dia Online', baseUrl: 'https://diaonline.supermercadosdia.com.ar' },
];

const DAILY_STAPLES = ['leche', 'yerba', 'aceite', 'fideos', 'gaseosa', 'cafe', 'detergente', 'arroz'];

async function fetchStoreDeals(
  store: { name: string; baseUrl: string },
  term: string
): Promise<RawDeal[]> {
  try {
    const url = `${store.baseUrl}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(
      term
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
        images?: Array<{ imageUrl?: string }>;
        sellers?: Array<{
          commertialOffer?: {
            Price?: number;
            ListPrice?: number;
            IsAvailable?: boolean;
          };
        }>;
      }>;
    }>;

    const deals: RawDeal[] = [];
    for (const item of items) {
      const sku = item.items?.[0];
      const offer = sku?.sellers?.[0]?.commertialOffer;
      const price = offer?.Price;
      const listPrice = offer?.ListPrice;

      if (
        typeof price === 'number' &&
        typeof listPrice === 'number' &&
        price > 0 &&
        listPrice > price &&
        offer?.IsAvailable !== false
      ) {
        const discountPct = Math.round(((listPrice - price) / listPrice) * 100);
        if (discountPct >= 5 && discountPct <= 80) {
          deals.push({
            store: store.name,
            productTitle: item.productName ?? term,
            brand: item.brand ?? '',
            previousPrice: listPrice,
            currentPrice: price,
            discountPercentage: discountPct,
            imageUrl: sku?.images?.[0]?.imageUrl,
            url: item.link ?? store.baseUrl,
          });
        }
      }
    }
    return deals;
  } catch {
    return [];
  }
}

async function curateSummaryWithGroq(
  apiKey: string,
  deals: RawDeal[],
  locationLabel: string
): Promise<string | null> {
  try {
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!modelsRes.ok) return null;
    const modelsData = (await modelsRes.json()) as { data?: Array<{ id?: string }> };
    const available = (modelsData.data ?? [])
      .map((m) => m.id ?? '')
      .filter(
        (id) =>
          Boolean(id) &&
          !id.includes('whisper') &&
          !id.includes('guard') &&
          !id.includes('tts') &&
          !id.includes('compound')
      );

    const picked =
      [
        'llama-3.3-70b-versatile',
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'llama-3.1-8b-instant',
        'qwen/qwen3-32b',
      ].find((m) => available.includes(m)) ?? available[0];

    if (!picked) return null;

    const summaryPrompt = `Sos un asistente de compras en Argentina.
Para un usuario ubicado en ${locationLabel}, redactá un resumen muy breve (1 oración, máximo 25 palabras) destacando estos descuentos reales de hoy:
${deals
  .slice(0, 6)
  .map((d) => `- ${d.productTitle} en ${d.store}: ${d.discountPercentage}% OFF ($${d.currentPrice})`)
  .join('\n')}`;

    const chatRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(4000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: picked,
        messages: [{ role: 'user', content: summaryPrompt }],
        temperature: 0.2,
        tool_choice: 'none',
      }),
    });

    if (!chatRes.ok) return null;
    const chatData = (await chatRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return chatData.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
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

  const province = typeof req.body?.province === 'string' ? req.body.province.trim() : 'Argentina';
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
  const locationLabel = city ? `${city}, ${province}` : province;

  // Elegir 4 productos básicos rotativos según el día para variar ofertas reales
  const daySeed = new Date().getDate();
  const selectedTerms = [
    DAILY_STAPLES[daySeed % DAILY_STAPLES.length],
    DAILY_STAPLES[(daySeed + 1) % DAILY_STAPLES.length],
    DAILY_STAPLES[(daySeed + 2) % DAILY_STAPLES.length],
    DAILY_STAPLES[(daySeed + 3) % DAILY_STAPLES.length],
  ];

  const tasks: Promise<RawDeal[]>[] = [];
  for (const store of STORES) {
    for (const term of selectedTerms.slice(0, 2)) {
      tasks.push(fetchStoreDeals(store, term));
    }
  }

  const settled = await Promise.allSettled(tasks);
  const allDeals = settled
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .sort((a, b) => b.discountPercentage - a.discountPercentage);

  // Deduplicar por título + comercio
  const seen = new Set<string>();
  const uniqueDeals: RawDeal[] = [];
  for (const deal of allDeals) {
    const key = `${deal.store}::${deal.productTitle.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueDeals.push(deal);
    }
    if (uniqueDeals.length >= 8) break;
  }

  let aiSummary: string | null = null;
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey && uniqueDeals.length > 0) {
    aiSummary = await curateSummaryWithGroq(groqKey, uniqueDeals, locationLabel);
  }

  return res.status(200).json({
    status: 'ok',
    province,
    city: city || null,
    summary:
      aiSummary ??
      (uniqueDeals.length > 0
        ? `Encontramos ${uniqueDeals.length} productos con descuento real hoy en supermercados argentinos.`
        : 'No se detectaron descuentos activos en este momento.'),
    deals: uniqueDeals,
  });
}
