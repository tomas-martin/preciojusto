import {
  DEMO_CATEGORIES,
  DEMO_DEFAULT_LISTS,
  DEMO_OFFERS,
  DEMO_PRICES,
  DEMO_PRODUCTS,
  DEMO_STORES,
} from '../data/demoData';
import { loadFromOfflineCache, saveToOfflineCache } from '../lib/offlineCache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AdminAuditLog,
  Category,
  Offer,
  PriceEntry,
  PriceReport,
  Product,
  Profile,
  ShoppingList,
  ShoppingListItem,
  Store,
  VerificationStatus,
} from '../types/domain';

const LOCAL_KEYS = {
  products: 'pj_local_products_v1',
  prices: 'pj_local_prices_v1',
  stores: 'pj_local_stores_v1',
  offers: 'pj_local_offers_v1',
  lists: 'pj_local_lists_v1',
  favorites: 'pj_local_favorites_v1',
  favoriteStores: 'pj_local_fav_stores_v1',
  reports: 'pj_local_reports_v1',
  auditLogs: 'pj_local_audit_v1',
  confirmations: 'pj_local_confirmations_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ============================================================================
// LECTURA DE CATÁLOGO (Categorías, Productos, Comercios, Precios, Ofertas)
// ============================================================================

export async function fetchCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured || !supabase) {
    return DEMO_CATEGORIES;
  }
  try {
    const { data, error } = await supabase.from('categories').select('*').order('name');
    if (error) throw error;
    const rows = (data ?? []) as Category[];
    saveToOfflineCache('categories', rows);
    return rows;
  } catch {
    return loadFromOfflineCache<Category[]>('categories')?.data ?? [];
  }
}

export async function fetchStores(): Promise<Store[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<Store[]>(LOCAL_KEYS.stores, DEMO_STORES);
  }
  try {
    const { data, error } = await supabase
      .from('stores')
      .select('*')
      .eq('is_demo', false)
      .order('name');
    if (error) throw error;
    const rows = (data ?? []) as Store[];
    saveToOfflineCache('stores', rows);
    return rows;
  } catch {
    return loadFromOfflineCache<Store[]>('stores')?.data ?? [];
  }
}

export async function fetchProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<Product[]>(LOCAL_KEYS.products, DEMO_PRODUCTS);
  }
  try {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('is_demo', false)
      .order('name');
    if (error) throw error;
    const rows = (data ?? []) as Product[];
    saveToOfflineCache('products', rows);
    return rows;
  } catch {
    return loadFromOfflineCache<Product[]>('products')?.data ?? [];
  }
}

export async function fetchPrices(): Promise<PriceEntry[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<PriceEntry[]>(LOCAL_KEYS.prices, DEMO_PRICES);
  }
  try {
    const { data, error } = await supabase
      .from('prices')
      .select('*, profiles(full_name, reputation)')
      .neq('verification_status', 'rejected')
      .neq('source', 'demo')
      .order('reported_at', { ascending: false })
      .limit(500);
    if (error) throw error;

    const mapped: PriceEntry[] = (data ?? []).map((row) => {
      const profile = row.profiles as { full_name?: string; reputation?: number } | null;
      return {
        id: row.id,
        product_id: row.product_id,
        store_id: row.store_id,
        user_id: row.user_id,
        author_name: profile?.full_name ?? 'Usuario',
        author_reputation: profile?.reputation ?? 0,
        price: Number(row.price),
        image_url: row.image_url,
        notes: row.notes,
        reported_at: row.reported_at,
        verification_status: row.verification_status,
        source: row.source,
        created_at: row.created_at,
      };
    });

    saveToOfflineCache('prices', mapped);
    return mapped;
  } catch {
    return loadFromOfflineCache<PriceEntry[]>('prices')?.data ?? [];
  }
}

export async function fetchOffers(): Promise<Offer[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<Offer[]>(LOCAL_KEYS.offers, DEMO_OFFERS);
  }
  try {
    const { data, error } = await supabase
      .from('offers')
      .select('*')
      .neq('source', 'demo')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const mapped = (data ?? []).map((o) => ({
      ...o,
      previous_price: o.previous_price ? Number(o.previous_price) : null,
      current_price: Number(o.current_price),
      discount_percentage: o.discount_percentage ? Number(o.discount_percentage) : null,
    })) as Offer[];
    saveToOfflineCache('offers', mapped);
    return mapped;
  } catch {
    return loadFromOfflineCache<Offer[]>('offers')?.data ?? [];
  }
}

// ============================================================================
// REGISTRO DE PRODUCTOS Y PRECIOS (COMUNIDAD)
// ============================================================================

export async function createProduct(input: {
  name: string;
  brand: string;
  barcode?: string;
  category_id: string;
  unit_type: Product['unit_type'];
  quantity: number;
}): Promise<Product> {
  const normalized_unit: Product['normalized_unit'] =
    input.unit_type === 'g' || input.unit_type === 'kg'
      ? 'kg'
      : input.unit_type === 'ml' || input.unit_type === 'l'
        ? 'l'
        : 'unidad';

  if (!isSupabaseConfigured || !supabase) {
    const existing = readLocal<Product[]>(LOCAL_KEYS.products, DEMO_PRODUCTS);
    if (input.barcode && existing.some((p) => p.barcode === input.barcode)) {
      throw new Error('Ya existe un producto con ese código de barras.');
    }
    const created: Product = {
      id: `prod-${uid()}`,
      name: input.name,
      brand: input.brand,
      barcode: input.barcode || null,
      category_id: input.category_id,
      unit_type: input.unit_type,
      quantity: input.quantity,
      normalized_unit,
      is_demo: false,
      created_at: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.products, [created, ...existing]);
    return created;
  }

  const { data, error } = await supabase
    .from('products')
    .insert({
      name: input.name,
      brand: input.brand,
      barcode: input.barcode || null,
      category_id: input.category_id,
      unit_type: input.unit_type,
      quantity: input.quantity,
      normalized_unit,
      is_demo: false,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Product;
}

export async function uploadPricePhoto(file: File, userId: string): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  const ext = file.name.split('.').pop() || 'jpg';
  const filePath = `${userId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('price-evidence').upload(filePath, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error('No se pudo subir la fotografía.');

  const { data } = supabase.storage.from('price-evidence').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function submitPriceReport(input: {
  product_id: string;
  store_id: string;
  user_id: string;
  author_name: string;
  price: number;
  reported_at: string;
  notes?: string;
  image_url?: string | null;
}): Promise<{ entry: PriceEntry; anomalyWarning: string | null }> {
  const existingPrices = await fetchPrices();

  // Detección de duplicados recientes (últimas 12 horas)
  const twelveHoursAgo = Date.now() - 12 * 3600 * 1000;
  const duplicate = existingPrices.find(
    (p) =>
      p.product_id === input.product_id &&
      p.store_id === input.store_id &&
      p.user_id === input.user_id &&
      Math.abs(p.price - input.price) < 0.01 &&
      new Date(p.reported_at).getTime() > twelveHoursAgo
  );

  if (duplicate) {
    throw new Error('Ya publicaste este mismo precio en este comercio hace menos de 12 horas.');
  }

  // Detección de valores fuera de rango razonable frente a la mediana del producto
  const productPrices = existingPrices
    .filter((p) => p.product_id === input.product_id && p.verification_status !== 'rejected')
    .map((p) => p.price)
    .sort((a, b) => a - b);

  let isFlagged = false;
  let anomalyWarning: string | null = null;
  if (productPrices.length >= 2) {
    const median = productPrices[Math.floor(productPrices.length / 2)];
    if (input.price > median * 2.5 || input.price < median * 0.3) {
      isFlagged = true;
      anomalyWarning =
        'El precio ingresado difiere mucho de los valores recientes y quedó marcado para revisión comunitaria.';
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    const created: PriceEntry = {
      id: `pr-${uid()}`,
      product_id: input.product_id,
      store_id: input.store_id,
      user_id: input.user_id,
      author_name: input.author_name,
      author_reputation: 15,
      price: input.price,
      image_url: input.image_url || null,
      notes: input.notes || null,
      reported_at: input.reported_at,
      verification_status: isFlagged ? 'flagged' : 'pending', // Nunca verificado automáticamente
      source: 'community',
      confirmations_valid: 0,
      confirmations_invalid: 0,
      created_at: new Date().toISOString(),
    };
    const current = readLocal<PriceEntry[]>(LOCAL_KEYS.prices, DEMO_PRICES);
    writeLocal(LOCAL_KEYS.prices, [created, ...current]);
    return { entry: created, anomalyWarning };
  }

  const { data, error } = await supabase
    .from('prices')
    .insert({
      product_id: input.product_id,
      store_id: input.store_id,
      user_id: input.user_id,
      price: input.price,
      image_url: input.image_url || null,
      notes: input.notes || null,
      reported_at: input.reported_at,
      verification_status: isFlagged ? 'flagged' : 'pending',
      source: 'community',
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return {
    entry: {
      ...(data as PriceEntry),
      price: Number(data.price),
      author_name: input.author_name,
    },
    anomalyWarning,
  };
}

export async function confirmPriceValidity(
  priceId: string,
  userId: string,
  isValid: boolean
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const confirmations = readLocal<Record<string, boolean>>(LOCAL_KEYS.confirmations, {});
    const key = `${priceId}::${userId}`;
    if (key in confirmations) {
      throw new Error('Ya votaste sobre este precio.');
    }
    confirmations[key] = isValid;
    writeLocal(LOCAL_KEYS.confirmations, confirmations);

    const prices = readLocal<PriceEntry[]>(LOCAL_KEYS.prices, DEMO_PRICES);
    const updated = prices.map((p) => {
      if (p.id !== priceId) return p;
      const validCount = (p.confirmations_valid ?? 0) + (isValid ? 1 : 0);
      const invalidCount = (p.confirmations_invalid ?? 0) + (!isValid ? 1 : 0);
      let nextStatus: VerificationStatus = p.verification_status;
      if (validCount >= 2 && invalidCount === 0 && nextStatus === 'pending') {
        nextStatus = 'community_confirmed';
      } else if (invalidCount >= 2) {
        nextStatus = 'flagged';
      }
      return {
        ...p,
        confirmations_valid: validCount,
        confirmations_invalid: invalidCount,
        verification_status: nextStatus,
      };
    });
    writeLocal(LOCAL_KEYS.prices, updated);
    return;
  }

  const { error } = await supabase.from('price_confirmations').insert({
    price_id: priceId,
    user_id: userId,
    is_valid: isValid,
  });
  if (error) {
    if (error.code === '23505') throw new Error('Ya confirmaste este precio anteriormente.');
    throw new Error(error.message);
  }
}

export async function reportIncorrectPrice(
  priceId: string,
  userId: string,
  reason: string
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const reports = readLocal<PriceReport[]>(LOCAL_KEYS.reports, []);
    if (reports.some((r) => r.price_id === priceId && r.user_id === userId)) {
      throw new Error('Ya reportaste esta publicación.');
    }
    const newReport: PriceReport = {
      id: `rep-${uid()}`,
      price_id: priceId,
      user_id: userId,
      reason,
      status: 'open',
      created_at: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.reports, [newReport, ...reports]);
    return;
  }

  const { error } = await supabase.from('reports').insert({
    price_id: priceId,
    user_id: userId,
    reason,
  });
  if (error) {
    if (error.code === '23505') throw new Error('Ya reportaste esta publicación.');
    throw new Error(error.message);
  }
}

// ============================================================================
// LISTAS DE COMPRAS Y FAVORITOS
// ============================================================================

export async function fetchShoppingLists(userId: string): Promise<ShoppingList[]> {
  if (!isSupabaseConfigured || !supabase || userId === 'demo-user') {
    const fallback = isSupabaseConfigured ? [] : DEMO_DEFAULT_LISTS;
    return readLocal<ShoppingList[]>(LOCAL_KEYS.lists, fallback);
  }

  const { data, error } = await supabase
    .from('shopping_lists')
    .select('*, shopping_list_items(*)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: (row.shopping_list_items ?? []) as ShoppingListItem[],
  }));
}

export async function createStore(input: {
  name: string;
  address: string;
  city: string;
  category: string;
  hours?: string;
  phone?: string;
}): Promise<Store> {
  if (!isSupabaseConfigured || !supabase) {
    const existing = readLocal<Store[]>(LOCAL_KEYS.stores, DEMO_STORES);
    const created: Store = {
      id: `store-${uid()}`,
      name: input.name,
      address: input.address,
      city: input.city,
      category: input.category,
      hours: input.hours || null,
      phone: input.phone || null,
      is_demo: false,
      created_at: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.stores, [created, ...existing]);
    return created;
  }

  const { data, error } = await supabase
    .from('stores')
    .insert({
      name: input.name,
      address: input.address,
      city: input.city,
      category: input.category,
      hours: input.hours || null,
      phone: input.phone || null,
      is_demo: false,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as Store;
}

export async function createShoppingList(userId: string, name: string): Promise<ShoppingList> {
  if (!isSupabaseConfigured || !supabase || userId === 'demo-user') {
    const fallback = isSupabaseConfigured ? [] : DEMO_DEFAULT_LISTS;
    const lists = readLocal<ShoppingList[]>(LOCAL_KEYS.lists, fallback);
    const created: ShoppingList = {
      id: `list-${uid()}`,
      user_id: userId,
      name,
      items: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    writeLocal(LOCAL_KEYS.lists, [created, ...lists]);
    return created;
  }

  const { data, error } = await supabase
    .from('shopping_lists')
    .insert({ user_id: userId, name })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { ...(data as ShoppingList), items: [] };
}

export async function saveShoppingListItems(
  listId: string,
  items: ShoppingListItem[]
): Promise<void> {
  if (!isSupabaseConfigured || !supabase || listId.startsWith('list-')) {
    const fallback = isSupabaseConfigured ? [] : DEMO_DEFAULT_LISTS;
    const lists = readLocal<ShoppingList[]>(LOCAL_KEYS.lists, fallback);
    const updated = lists.map((l) =>
      l.id === listId ? { ...l, items, updated_at: new Date().toISOString() } : l
    );
    writeLocal(LOCAL_KEYS.lists, updated);
    return;
  }

  // Sincronización limpia en Supabase
  await supabase.from('shopping_list_items').delete().eq('shopping_list_id', listId);
  if (items.length > 0) {
    const { error } = await supabase.from('shopping_list_items').insert(
      items.map((item) => ({
        shopping_list_id: listId,
        product_id: item.product_id,
        quantity: item.quantity,
        notes: item.notes ?? null,
        purchased: item.purchased,
      }))
    );
    if (error) throw new Error(error.message);
  }
  await supabase
    .from('shopping_lists')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', listId);
}

export async function deleteShoppingList(listId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase || listId.startsWith('list-')) {
    const fallback = isSupabaseConfigured ? [] : DEMO_DEFAULT_LISTS;
    const lists = readLocal<ShoppingList[]>(LOCAL_KEYS.lists, fallback);
    writeLocal(
      LOCAL_KEYS.lists,
      lists.filter((l) => l.id !== listId)
    );
    return;
  }
  const { error } = await supabase.from('shopping_lists').delete().eq('id', listId);
  if (error) throw new Error(error.message);
}

export async function fetchFavoriteProductIds(userId: string): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<string[]>(LOCAL_KEYS.favorites, ['prod-1', 'prod-3']);
  }
  const { data, error } = await supabase
    .from('favorites')
    .select('product_id')
    .eq('user_id', userId);
  if (error) return [];
  return (data ?? []).map((r) => r.product_id as string);
}

export async function toggleFavoriteProduct(userId: string, productId: string): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readLocal<string[]>(LOCAL_KEYS.favorites, ['prod-1', 'prod-3']);
    const next = current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId];
    writeLocal(LOCAL_KEYS.favorites, next);
    return next;
  }

  const current = await fetchFavoriteProductIds(userId);
  if (current.includes(productId)) {
    await supabase.from('favorites').delete().eq('user_id', userId).eq('product_id', productId);
    return current.filter((id) => id !== productId);
  } else {
    await supabase.from('favorites').insert({ user_id: userId, product_id: productId });
    return [...current, productId];
  }
}

export async function fetchFavoriteStoreIds(userId: string): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<string[]>(LOCAL_KEYS.favoriteStores, ['store-1']);
  }
  const { data, error } = await supabase
    .from('favorite_stores')
    .select('store_id')
    .eq('user_id', userId);
  if (error) return [];
  return (data ?? []).map((r) => r.store_id as string);
}

export async function toggleFavoriteStore(userId: string, storeId: string): Promise<string[]> {
  if (!isSupabaseConfigured || !supabase) {
    const current = readLocal<string[]>(LOCAL_KEYS.favoriteStores, ['store-1']);
    const next = current.includes(storeId)
      ? current.filter((id) => id !== storeId)
      : [...current, storeId];
    writeLocal(LOCAL_KEYS.favoriteStores, next);
    return next;
  }

  const current = await fetchFavoriteStoreIds(userId);
  if (current.includes(storeId)) {
    await supabase.from('favorite_stores').delete().eq('user_id', userId).eq('store_id', storeId);
    return current.filter((id) => id !== storeId);
  } else {
    await supabase.from('favorite_stores').insert({ user_id: userId, store_id: storeId });
    return [...current, storeId];
  }
}

// ============================================================================
// ADMINISTRACIÓN
// ============================================================================

export async function fetchReports(): Promise<PriceReport[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<PriceReport[]>(LOCAL_KEYS.reports, []);
  }
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data as PriceReport[];
}

export async function fetchAllProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }
  const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data as Profile[];
}

export async function updatePriceVerificationAdmin(
  adminId: string,
  priceId: string,
  status: VerificationStatus
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const prices = readLocal<PriceEntry[]>(LOCAL_KEYS.prices, DEMO_PRICES);
    writeLocal(
      LOCAL_KEYS.prices,
      prices.map((p) => (p.id === priceId ? { ...p, verification_status: status } : p))
    );
    const logs = readLocal<AdminAuditLog[]>(LOCAL_KEYS.auditLogs, []);
    writeLocal(LOCAL_KEYS.auditLogs, [
      {
        id: uid(),
        admin_id: adminId,
        action: `PRICE_${status.toUpperCase()}`,
        target_table: 'prices',
        target_id: priceId,
        created_at: new Date().toISOString(),
      },
      ...logs,
    ]);
    return;
  }

  const { error } = await supabase
    .from('prices')
    .update({ verification_status: status })
    .eq('id', priceId);
  if (error) throw new Error(error.message);

  await supabase.from('admin_audit_logs').insert({
    admin_id: adminId,
    action: `PRICE_${status.toUpperCase()}`,
    target_table: 'prices',
    target_id: priceId,
  });
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readLocal<AdminAuditLog[]>(LOCAL_KEYS.auditLogs, []);
  }
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return [];
  return data as AdminAuditLog[];
}

/**
 * Guarda un producto encontrado en supermercados online en el catálogo (si no existe),
 * registra su precio actual y lo agrega a la lista de compras del usuario.
 */
export async function saveLiveOfferToList(input: {
  userId: string;
  authorName: string;
  productTitle: string;
  brand?: string;
  storeName: string;
  province: string;
  priceArs: number | null;
  categories: Category[];
  existingProducts: Product[];
  existingStores: Store[];
  activeList: ShoppingList | undefined;
}): Promise<void> {
  const cleanTitle = input.productTitle.trim();
  const cleanBrand = (input.brand || input.storeName.split(' ')[0] || 'Marca').trim();

  // 1. Buscar o crear producto
  let product = input.existingProducts.find(
    (p) => p.name.toLowerCase() === cleanTitle.toLowerCase()
  );

  if (!product) {
    const defaultCategoryId = input.categories[0]?.id;
    if (!defaultCategoryId) {
      throw new Error('No hay categorías cargadas en la base de datos.');
    }
    product = await createProduct({
      name: cleanTitle.slice(0, 115),
      brand: cleanBrand.slice(0, 75),
      category_id: defaultCategoryId,
      unit_type: 'unidad',
      quantity: 1,
    });
  }

  // 2. Buscar o crear comercio
  let store = input.existingStores.find(
    (s) => s.name.toLowerCase() === input.storeName.toLowerCase()
  );
  if (!store) {
    store = await createStore({
      name: input.storeName,
      address: 'Sucursal online / cadena nacional',
      city: input.province || 'Argentina',
      category: 'Supermercado',
    });
  }

  // 3. Registrar el precio si es válido
  if (typeof input.priceArs === 'number' && input.priceArs > 0) {
    try {
      await submitPriceReport({
        product_id: product.id,
        store_id: store.id,
        user_id: input.userId,
        author_name: input.authorName,
        price: input.priceArs,
        reported_at: new Date().toISOString(),
        notes: 'Agregado desde búsqueda en tiempo real',
      });
    } catch {
      // Ignorar si ya se reportó ese mismo precio en las últimas 12 horas
    }
  }

  // 4. Agregar a la lista de compras
  const targetList =
    input.activeList ?? (await createShoppingList(input.userId, 'Mi lista'));
  const existingItem = targetList.items.find((i) => i.product_id === product!.id);
  const nextItems = existingItem
    ? targetList.items.map((i) =>
        i.product_id === product!.id ? { ...i, quantity: i.quantity + 1 } : i
      )
    : [
        ...targetList.items,
        {
          id: `li-${uid()}`,
          shopping_list_id: targetList.id,
          product_id: product.id,
          quantity: 1,
          purchased: false,
        },
      ];

  await saveShoppingListItems(targetList.id, nextItems);
}
