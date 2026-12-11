import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchCategories,
  fetchFavoriteProductIds,
  fetchFavoriteStoreIds,
  fetchOffers,
  fetchPrices,
  fetchProducts,
  fetchShoppingLists,
  fetchStores,
} from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import type { ProductWithBestPrice } from '../types/domain';
import { calculateNormalizedUnitPrice } from '../utils/formatters';

export function useCatalog() {
  const { user } = useAuth();

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  });

  const storesQuery = useQuery({
    queryKey: ['stores'],
    queryFn: fetchStores,
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts,
  });

  const pricesQuery = useQuery({
    queryKey: ['prices'],
    queryFn: fetchPrices,
  });

  const offersQuery = useQuery({
    queryKey: ['offers'],
    queryFn: fetchOffers,
  });

  const listsQuery = useQuery({
    queryKey: ['shopping_lists', user?.id ?? 'guest'],
    queryFn: () => fetchShoppingLists(user?.id ?? 'demo-user'),
  });

  const favoriteProductsQuery = useQuery({
    queryKey: ['favorites', user?.id ?? 'guest'],
    queryFn: () => (user ? fetchFavoriteProductIds(user.id) : Promise.resolve([])),
  });

  const favoriteStoresQuery = useQuery({
    queryKey: ['favorite_stores', user?.id ?? 'guest'],
    queryFn: () => (user ? fetchFavoriteStoreIds(user.id) : Promise.resolve([])),
  });

  const enrichedProducts = useMemo<ProductWithBestPrice[]>(() => {
    const categories = categoriesQuery.data ?? [];
    const stores = storesQuery.data ?? [];
    const products = productsQuery.data ?? [];
    const prices = pricesQuery.data ?? [];

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const storeMap = new Map(stores.map((s) => [s.id, s]));

    return products.map((product) => {
      // Último precio por cada comercio para este producto
      const latestByStore = new Map<string, (typeof prices)[number]>();
      const productPrices = prices
        .filter((p) => p.product_id === product.id && p.verification_status !== 'rejected')
        .sort((a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime());

      for (const p of productPrices) {
        if (!latestByStore.has(p.store_id)) {
          latestByStore.set(p.store_id, p);
        }
      }

      const activePrices = Array.from(latestByStore.values()).sort((a, b) => a.price - b.price);
      const bestPrice = activePrices[0];
      const highestPrice = activePrices.length > 0 ? activePrices[activePrices.length - 1].price : undefined;
      const bestStore = bestPrice ? storeMap.get(bestPrice.store_id) : undefined;
      const unitPrice = bestPrice
        ? calculateNormalizedUnitPrice(bestPrice.price, product).unitPrice
        : undefined;

      return {
        ...product,
        category: categoryMap.get(product.category_id),
        bestPrice,
        bestStore,
        highestPrice,
        storeCount: activePrices.length,
        unitPrice,
      };
    });
  }, [categoriesQuery.data, storesQuery.data, productsQuery.data, pricesQuery.data]);

  const isLoading =
    categoriesQuery.isLoading ||
    storesQuery.isLoading ||
    productsQuery.isLoading ||
    pricesQuery.isLoading;

  return {
    categories: categoriesQuery.data ?? [],
    stores: storesQuery.data ?? [],
    products: productsQuery.data ?? [],
    prices: pricesQuery.data ?? [],
    offers: offersQuery.data ?? [],
    shoppingLists: listsQuery.data ?? [],
    favoriteProductIds: favoriteProductsQuery.data ?? [],
    favoriteStoreIds: favoriteStoresQuery.data ?? [],
    enrichedProducts,
    isLoading,
  };
}
