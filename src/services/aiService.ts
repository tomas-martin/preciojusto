/**
 * Arquitectura preparada para integrar capacidades de Inteligencia Artificial
 * mediante endpoints de backend (Vercel Functions o Supabase Edge Functions).
 * Las claves privadas (GEMINI_API_KEY / AI_PROVIDER_API_KEY) viven exclusivamente en el servidor.
 * Nunca se simulan respuestas de IA con datos estáticos.
 */

export type AICapability =
  | 'recognize_product_photo'
  | 'parse_price_tag'
  | 'detect_equivalents'
  | 'recommend_alternatives'
  | 'organize_shopping_list'
  | 'detect_price_anomaly'
  | 'search_province_prices';

export interface AIProvinceFinding {
  store: string;
  productTitle: string;
  priceArs: number | null;
  notes?: string;
}

export interface AIProvinceSearchResult {
  province: string;
  city: string | null;
  summary: string;
  findings: AIProvinceFinding[];
  sources: Array<{ title: string; url: string }>;
}

export interface AIDailyDeal {
  store: string;
  productTitle: string;
  brand: string;
  previousPrice: number;
  currentPrice: number;
  discountPercentage: number;
  imageUrl?: string;
  url: string;
}

export interface AIDailyDealsResult {
  province: string;
  city: string | null;
  summary: string;
  deals: AIDailyDeal[];
}

export interface AIResponse<T> {
  status: 'ok' | 'unconfigured' | 'error';
  message?: string;
  data?: T;
}

async function callAIBackend<T>(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<AIResponse<T>> {
  try {
    const response = await fetch(`/api/ai/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = (await response.json().catch(() => null)) as
      | (T & { status?: string; message?: string })
      | null;

    if (response.status === 404 || response.status === 501 || json?.status === 'unconfigured') {
      return {
        status: 'unconfigured',
        message:
          json?.message ??
          'El servicio de IA aún no está configurado en el servidor. Configurá GEMINI_API_KEY en Vercel.',
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        message: json?.message ?? `Error del servidor de IA (${response.status}).`,
      };
    }

    return { status: 'ok', data: json as T };
  } catch {
    return {
      status: 'unconfigured',
      message:
        'No se pudo contactar al endpoint /api/ai/. Verificá el despliegue en Vercel y la variable GEMINI_API_KEY.',
    };
  }
}

export const aiService = {
  searchProvincePrices: (input: { query: string; province: string; city?: string }) =>
    callAIBackend<AIProvinceSearchResult>('search-province-prices', input),

  fetchDailyDeals: (input: { province?: string; city?: string }) =>
    callAIBackend<AIDailyDealsResult>('daily-deals', input),

  recognizeProductFromPhoto: (imageBase64: string) =>
    callAIBackend<{ name?: string; brand?: string; barcode?: string }>('recognize-product', {
      imageBase64,
    }),

  parsePriceTag: (imageBase64: string) =>
    callAIBackend<{ price?: number; productLabel?: string }>('parse-tag', {
      imageBase64,
    }),

  recommendCheaperAlternatives: (productId: string) =>
    callAIBackend<{ alternatives: Array<{ productId: string; reason: string }> }>(
      'recommend-alternatives',
      { productId }
    ),
};
