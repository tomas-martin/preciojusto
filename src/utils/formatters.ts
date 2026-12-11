import type { NormalizedUnit, Product, UnitType } from '../types/domain';

/**
 * Formatea un monto en pesos argentinos: "$ 1.250,50"
 */
export function formatARS(amount: number): string {
  if (!Number.isFinite(amount)) return '$ 0,00';
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `$ ${formatted}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Fecha desconocida';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Fecha desconocida';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Hace un instante';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  if (diffHours < 24) return `Hace ${diffHours} h`;
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 30) return `Hace ${diffDays} días`;
  return formatShortDate(isoDate);
}

export function formatPresentation(quantity: number, unitType: UnitType): string {
  const cleanQty = Number.isInteger(quantity) ? quantity.toString() : quantity.toString().replace('.', ',');
  return `${cleanQty} ${unitType}`;
}

/**
 * Normaliza el precio a kg, l o unidad para poder comparar presentaciones distintas
 * sin comparar valores crudos engañosos.
 */
export function calculateNormalizedUnitPrice(
  price: number,
  product: Pick<Product, 'quantity' | 'unit_type' | 'normalized_unit'>
): { unitPrice: number; normalizedUnit: NormalizedUnit } {
  let factor = product.quantity;

  if (product.unit_type === 'g' && product.normalized_unit === 'kg') {
    factor = product.quantity / 1000;
  } else if (product.unit_type === 'ml' && product.normalized_unit === 'l') {
    factor = product.quantity / 1000;
  }

  const safeFactor = factor > 0 ? factor : 1;
  return {
    unitPrice: price / safeFactor,
    normalizedUnit: product.normalized_unit,
  };
}

export function isPriceOutdated(isoDate: string, thresholdDays = 14): boolean {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return true;
  const diffDays = (Date.now() - date.getTime()) / 86400000;
  return diffDays > thresholdDays;
}
