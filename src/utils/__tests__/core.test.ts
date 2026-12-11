import { describe, expect, it } from 'vitest';
import { calculateNormalizedUnitPrice, formatARS } from '../formatters';
import { compareShoppingCart } from '../comparison';
import { getReputationTier } from '../reputation';
import { priceSubmissionSchema } from '../validation';
import { applyBankPromo } from '../bankPromos';
import { DEMO_PRICES, DEMO_PRODUCTS, DEMO_STORES } from '../../data/demoData';

describe('Formateo y normalización argentina', () => {
  it('formatea montos en pesos argentinos correctamente', () => {
    expect(formatARS(1250.5)).toBe('$ 1.250,50');
    expect(formatARS(0)).toBe('$ 0,00');
  });

  it('normaliza presentaciones en gramos y mililitros a kg y litros', () => {
    const yerba500g = { quantity: 500, unit_type: 'g' as const, normalized_unit: 'kg' as const };
    const result = calculateNormalizedUnitPrice(2000, yerba500g);
    expect(result.unitPrice).toBe(4000);
    expect(result.normalizedUnit).toBe('kg');

    const leche950ml = { quantity: 950, unit_type: 'ml' as const, normalized_unit: 'l' as const };
    const lecheRes = calculateNormalizedUnitPrice(1900, leche950ml);
    expect(lecheRes.unitPrice).toBeCloseTo(2000, 1);
  });
});

describe('Comparador de listas de compras', () => {
  it('calcula totales por comercio y detecta faltantes sin inventar precios', () => {
    const items = [
      { id: '1', shopping_list_id: 'l1', product_id: 'prod-1', quantity: 2, purchased: false },
      { id: '2', shopping_list_id: 'l1', product_id: 'prod-11', quantity: 1, purchased: false }, // Banana: solo en store-1 y store-5
    ];

    const result = compareShoppingCart(items, DEMO_PRODUCTS, DEMO_STORES, DEMO_PRICES, 0.5);
    expect(result.bestSingleStore).not.toBeNull();
    expect(result.bestSingleStore?.store.id).toBe('store-1');
    expect(result.bestSingleStore?.isComplete).toBe(true);

    // En store-2 no hay precio de Banana (prod-11)
    const store2 = result.singleStoreOptions.find((o) => o.store.id === 'store-2');
    expect(store2?.missingItems.length).toBe(1);
    expect(store2?.missingItems[0].product.id).toBe('prod-11');
  });
});

describe('Reputación y validaciones', () => {
  it('asigna niveles de reputación correctamente', () => {
    expect(getReputationTier(0).tier).toBe('Usuario nuevo');
    expect(getReputationTier(20).tier).toBe('Colaborador');
    expect(getReputationTier(75).tier).toBe('Colaborador confiable');
    expect(getReputationTier(180).tier).toBe('Verificador comunitario');
  });

  it('rechaza precios negativos o cero en Zod', () => {
    const invalid = priceSubmissionSchema.safeParse({
      product_id: 'prod-1',
      store_id: 'store-1',
      price: -100,
      reported_at: new Date().toISOString(),
    });
    expect(invalid.success).toBe(false);
  });
});

describe('Simulador de promociones bancarias', () => {
  it('aplica el porcentaje y respeta el tope de reintegro', () => {
    const res = applyBankPromo(100000, 'cdni-20'); // 20% tope $6.000
    expect(res.discountAmount).toBe(6000);
    expect(res.finalTotal).toBe(94000);

    const noCap = applyBankPromo(20000, 'mp-10'); // 10% sin tope
    expect(noCap.discountAmount).toBe(2000);
    expect(noCap.finalTotal).toBe(18000);
  });
});
