/**
 * Arquitectura preparada para integrar capacidades de Inteligencia Artificial
 * mediante endpoints de backend (Vercel Functions o Supabase Edge Functions).
 * Las claves privadas (AI_PROVIDER_API_KEY) viven exclusivamente en el servidor.
 * Nunca se simulan respuestas de IA con datos estáticos.
 */

export type AICapability =
  | 'recognize_product_photo'
  | 'parse_price_tag'
  | 'detect_equivalents'
  | 'recommend_alternatives'
  | 'organize_shopping_list'
  | 'detect_price_anomaly';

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

    if (response.status === 404 || response.status === 501) {
      return {
        status: 'unconfigured',
        message:
          'El servicio de IA aún no está configurado en el servidor. Configurá AI_PROVIDER_API_KEY en el backend.',
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        message: `Error del servidor de IA (${response.status}).`,
      };
    }

    const data = (await response.json()) as T;
    return { status: 'ok', data };
  } catch {
    return {
      status: 'unconfigured',
      message:
        'Integración de IA lista para conectar. Desplegá el endpoint /api/ai/* con tu clave privada en el backend.',
    };
  }
}

export const aiService = {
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
