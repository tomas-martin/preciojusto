export interface BankPromo {
  id: string;
  label: string;
  discountPct: number;
  maxCapArs: number | null;
}

export const ARGENTINE_BANK_PROMOS: BankPromo[] = [
  { id: 'none', label: 'Sin descuento bancario / billetera', discountPct: 0, maxCapArs: null },
  { id: 'modo-20', label: 'MODO / Bancos (20% · tope $ 15.000)', discountPct: 20, maxCapArs: 15000 },
  { id: 'bna-30', label: 'BNA+ / MODO (30% · tope $ 12.000)', discountPct: 30, maxCapArs: 12000 },
  { id: 'cdni-20', label: 'Cuenta DNI (20% · tope $ 6.000)', discountPct: 20, maxCapArs: 6000 },
  { id: 'super-15', label: 'Tarjeta del comercio (15% · tope $ 10.000)', discountPct: 15, maxCapArs: 10000 },
  { id: 'mp-10', label: 'Mercado Pago / Billetera (10% · sin tope)', discountPct: 10, maxCapArs: null },
];

export function applyBankPromo(
  totalAmount: number,
  promoId: string
): { finalTotal: number; discountAmount: number; promo: BankPromo } {
  const promo =
    ARGENTINE_BANK_PROMOS.find((p) => p.id === promoId) ?? ARGENTINE_BANK_PROMOS[0];
  if (promo.discountPct <= 0 || totalAmount <= 0) {
    return { finalTotal: totalAmount, discountAmount: 0, promo };
  }

  const rawDiscount = (totalAmount * promo.discountPct) / 100;
  const discountAmount =
    promo.maxCapArs !== null ? Math.min(rawDiscount, promo.maxCapArs) : rawDiscount;

  return {
    finalTotal: Math.max(0, totalAmount - discountAmount),
    discountAmount,
    promo,
  };
}
