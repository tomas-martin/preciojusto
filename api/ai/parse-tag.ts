/**
 * Vercel Serverless Function: POST /api/ai/parse-tag
 * Interpreta una fotografía de etiqueta de góndola o ticket usando IA de visión
 * para extraer el precio en pesos argentinos y el nombre del producto.
 */

interface RequestBody {
  imageBase64?: string;
}

export default async function handler(
  req: { method?: string; body?: RequestBody },
  res: { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Método no permitido' });
  }

  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    return res.status(501).json({
      status: 'unconfigured',
      message: 'Configurá GROQ_API_KEY en Vercel para habilitar la lectura de etiquetas con IA.',
    });
  }

  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  if (!imageBase64.startsWith('data:image/')) {
    return res.status(400).json({
      status: 'error',
      message: 'Enviá una imagen válida en formato base64.',
    });
  }

  try {
    const modelsRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${groqKey}` },
    });
    const modelsData = (await modelsRes.json()) as { data?: Array<{ id?: string }> };
    const available = (modelsData.data ?? []).map((m) => m.id ?? '');
    const visionModel =
      [
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'meta-llama/llama-4-maverick-17b-128e-instruct',
        'llama-3.2-90b-vision-preview',
        'llama-3.2-11b-vision-preview',
      ].find((m) => available.includes(m)) ?? available.find((m) => m.includes('vision') || m.includes('llama-4'));

    if (!visionModel) {
      return res.status(501).json({
        status: 'unconfigured',
        message: 'No hay un modelo de visión habilitado en tu cuenta de Groq.',
      });
    }

    const prompt = `Observá esta fotografía de una etiqueta de precio o ticket de supermercado argentino.
Respondé exclusivamente en JSON válido con este formato:
{
  "price": 1590.50,
  "productLabel": "Nombre o descripción breve si se lee"
}
Si no podés leer un precio claro, devolvé "price": null.`;

    const aiRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: visionModel,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageBase64 } },
            ],
          },
        ],
        temperature: 0.1,
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      return res.status(502).json({
        status: 'error',
        message: `Error al analizar la imagen (${aiRes.status}): ${errText.slice(0, 150)}`,
      });
    }

    const data = (await aiRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? '';
    const match = raw.match(/\{[\s\S]*\}/);
    const parsed = match
      ? (JSON.parse(match[0]) as { price?: number | null; productLabel?: string | null })
      : { price: null, productLabel: null };

    return res.status(200).json({
      status: 'ok',
      price: typeof parsed.price === 'number' ? parsed.price : undefined,
      productLabel: parsed.productLabel ?? undefined,
    });
  } catch (err) {
    return res.status(500).json({
      status: 'error',
      message: err instanceof Error ? err.message : 'Error al procesar la etiqueta.',
    });
  }
}
