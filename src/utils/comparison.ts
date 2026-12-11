import type { PriceEntry, Product, ShoppingListItem, Store } from '../types/domain';

export interface StoreCartOption {
  store: Store;
  totalEstimated: number;
  coveredItemsCount: number;
  missingItems: Array<{ item: ShoppingListItem; product: Product }>;
  itemBreakdown: Array<{
    item: ShoppingListItem;
    product: Product;
    unitPrice: number;
    subtotal: number;
    priceEntry: PriceEntry;
  }>;
  isComplete: boolean;
}

export interface MultiStoreAllocation {
  store: Store;
  items: Array<{
    item: ShoppingListItem;
    product: Product;
    unitPrice: number;
    subtotal: number;
    priceEntry: PriceEntry;
  }>;
  subtotal: number;
}

export interface CartComparisonResult {
  singleStoreOptions: StoreCartOption[];
  bestSingleStore: StoreCartOption | null;
  worstCompleteSingleStore: StoreCartOption | null;
  multiStoreAllocations: MultiStoreAllocation[];
  multiStoreTotal: number;
  multiStoreMissingItems: Array<{ item: ShoppingListItem; product: Product }>;
  potentialSavingsVsBestSingle: number;
  potentialSavingsVsWorstSingle: number;
  recommendedMode: 'single' | 'multi';
  recommendationReason: string;
}

/**
 * Obtiene el último precio vigente (no rechazado) por producto y comercio.
 */
export function getLatestPricesMap(prices: PriceEntry[]): Map<string, PriceEntry> {
  const map = new Map<string, PriceEntry>();
  const sorted = [...prices]
    .filter((p) => p.verification_status !== 'rejected')
    .sort((a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime());

  for (const entry of sorted) {
    const key = `${entry.product_id}::${entry.store_id}`;
    if (!map.has(key)) {
      map.set(key, entry);
    }
  }
  return map;
}

/**
 * Compara el costo de una lista de compras completa:
 * - Modalidad A: Comprar todo en un solo comercio
 * - Modalidad B: Distribuir entre comercios según preferencia (comodidad vs ahorro)
 * Nunca inventa precios faltantes: los reporta explícitamente en `missingItems`.
 */
export function compareShoppingCart(
  items: ShoppingListItem[],
  products: Product[],
  stores: Store[],
  prices: PriceEntry[],
  convenienceWeight = 0.5 // 0 = máximo ahorro, 1 = máxima comodidad (menos comercios)
): CartComparisonResult {
  const activeItems = items.filter((i) => !i.purchased && i.quantity > 0);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const latestMap = getLatestPricesMap(prices);

  // Modalidad A: un solo comercio
  const singleStoreOptions: StoreCartOption[] = stores
    .map((store) => {
      const missingItems: StoreCartOption['missingItems'] = [];
      const itemBreakdown: StoreCartOption['itemBreakdown'] = [];
      let totalEstimated = 0;

      for (const item of activeItems) {
        const product = productMap.get(item.product_id);
        if (!product) continue;

        const priceEntry = latestMap.get(`${item.product_id}::${store.id}`);
        if (!priceEntry) {
          missingItems.push({ item, product });
        } else {
          const subtotal = priceEntry.price * item.quantity;
          totalEstimated += subtotal;
          itemBreakdown.push({
            item,
            product,
            unitPrice: priceEntry.price,
            subtotal,
            priceEntry,
          });
        }
      }

      return {
        store,
        totalEstimated,
        coveredItemsCount: itemBreakdown.length,
        missingItems,
        itemBreakdown,
        isComplete: missingItems.length === 0 && activeItems.length > 0,
      };
    })
    .filter((opt) => opt.coveredItemsCount > 0)
    .sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
      if (b.coveredItemsCount !== a.coveredItemsCount) {
        return b.coveredItemsCount - a.coveredItemsCount;
      }
      return a.totalEstimated - b.totalEstimated;
    });

  const completeOptions = singleStoreOptions.filter((o) => o.isComplete);
  const bestSingleStore = completeOptions[0] ?? singleStoreOptions[0] ?? null;
  const worstCompleteSingleStore =
    completeOptions.length > 1 ? completeOptions[completeOptions.length - 1] : null;

  // Modalidad B: distribuir entre múltiples comercios
  const allocationByStore = new Map<string, MultiStoreAllocation>();
  const multiStoreMissingItems: Array<{ item: ShoppingListItem; product: Product }> = [];
  let multiStoreTotal = 0;

  for (const item of activeItems) {
    const product = productMap.get(item.product_id);
    if (!product) continue;

    let cheapestEntry: PriceEntry | null = null;
    let cheapestStore: Store | null = null;

    for (const store of stores) {
      const entry = latestMap.get(`${item.product_id}::${store.id}`);
      if (!entry) continue;
      if (!cheapestEntry || entry.price < cheapestEntry.price) {
        cheapestEntry = entry;
        cheapestStore = store;
      }
    }

    if (!cheapestEntry || !cheapestStore) {
      multiStoreMissingItems.push({ item, product });
      continue;
    }

    const subtotal = cheapestEntry.price * item.quantity;
    multiStoreTotal += subtotal;

    const existing = allocationByStore.get(cheapestStore.id);
    const entryItem = {
      item,
      product,
      unitPrice: cheapestEntry.price,
      subtotal,
      priceEntry: cheapestEntry,
    };

    if (existing) {
      existing.items.push(entryItem);
      existing.subtotal += subtotal;
    } else {
      allocationByStore.set(cheapestStore.id, {
        store: cheapestStore,
        items: [entryItem],
        subtotal,
      });
    }
  }

  const multiStoreAllocations = Array.from(allocationByStore.values()).sort(
    (a, b) => b.subtotal - a.subtotal
  );

  const potentialSavingsVsBestSingle =
    bestSingleStore && bestSingleStore.isComplete
      ? Math.max(0, bestSingleStore.totalEstimated - multiStoreTotal)
      : 0;

  const potentialSavingsVsWorstSingle =
    worstCompleteSingleStore && bestSingleStore
      ? Math.max(0, worstCompleteSingleStore.totalEstimated - bestSingleStore.totalEstimated)
      : 0;

  // Evaluar recomendación según preferencia de comodidad vs ahorro
  const storeTrips = multiStoreAllocations.length;
  const savingsPct =
    bestSingleStore && bestSingleStore.totalEstimated > 0
      ? (potentialSavingsVsBestSingle / bestSingleStore.totalEstimated) * 100
      : 0;

  let recommendedMode: 'single' | 'multi' = 'single';
  let recommendationReason =
    'Comprar todo en un solo comercio evita traslados adicionales.';

  if (storeTrips > 1 && potentialSavingsVsBestSingle > 0) {
    // Si prioriza ahorro (convenienceWeight < 0.4) o el ahorro supera el umbral según peso de comodidad
    const minWorthwhilePct = 3 + convenienceWeight * 12; // entre 3% y 15%
    if (savingsPct >= minWorthwhilePct) {
      recommendedMode = 'multi';
      recommendationReason = `Dividir en ${storeTrips} comercios te ahorra un ${savingsPct.toFixed(1)}% respecto al mejor comercio único.`;
    } else {
      recommendedMode = 'single';
      recommendationReason = `La diferencia entre 1 comercio y ${storeTrips} comercios es solo del ${savingsPct.toFixed(1)}%. Conviene comprar todo junto.`;
    }
  }

  return {
    singleStoreOptions,
    bestSingleStore,
    worstCompleteSingleStore,
    multiStoreAllocations,
    multiStoreTotal,
    multiStoreMissingItems,
    potentialSavingsVsBestSingle,
    potentialSavingsVsWorstSingle,
    recommendedMode,
    recommendationReason,
  };
}
