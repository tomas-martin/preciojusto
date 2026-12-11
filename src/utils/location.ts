export const ARGENTINE_PROVINCES = [
  'Ciudad Autónoma de Buenos Aires',
  'Buenos Aires',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Córdoba',
  'Corrientes',
  'Entre Ríos',
  'Formosa',
  'Jujuy',
  'La Pampa',
  'La Rioja',
  'Mendoza',
  'Misiones',
  'Neuquén',
  'Río Negro',
  'Salta',
  'San Juan',
  'San Luis',
  'Santa Cruz',
  'Santa Fe',
  'Santiago del Estero',
  'Tierra del Fuego',
  'Tucumán',
] as const;

export interface DetectedLocation {
  province: string;
  city?: string;
}

/**
 * Resuelve coordenadas GPS a provincia y localidad de Argentina usando Nominatim (OSM).
 */
export async function reverseGeocodeArgentina(
  lat: number,
  lon: number
): Promise<DetectedLocation> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lon)}&accept-language=es`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('No se pudo determinar tu provincia desde las coordenadas.');
  }

  const data = (await response.json()) as {
    address?: {
      state?: string;
      city?: string;
      town?: string;
      village?: string;
      state_district?: string;
    };
  };

  const rawState = data.address?.state ?? '';
  const city = data.address?.city ?? data.address?.town ?? data.address?.village ?? undefined;

  // Normalizar contra la lista oficial de provincias argentinas
  const normalized = rawState.toLowerCase();
  const matched =
    ARGENTINE_PROVINCES.find((p) => normalized.includes(p.toLowerCase())) ??
    (normalized.includes('autonomous city of buenos aires') || normalized.includes('caba')
      ? 'Ciudad Autónoma de Buenos Aires'
      : rawState || 'Buenos Aires');

  return { province: matched, city };
}
