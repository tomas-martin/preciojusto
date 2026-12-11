import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  ScanBarcode,
  X,
  PlusCircle,
  MapPin,
  Navigation,
  Sparkles,
  Store as StoreIcon,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useUserLocation } from '../context/LocationContext';
import { useToast } from '../context/ToastContext';
import {
  createShoppingList,
  saveLiveOfferToList,
  saveShoppingListItems,
} from '../services/dataService';
import { aiService, type AIProvinceFinding, type AIProvinceSearchResult } from '../services/aiService';
import { ARGENTINE_PROVINCES } from '../utils/location';
import { formatARS, formatPresentation } from '../utils/formatters';
import { ProductCard } from '../components/products/ProductCard';
import { Button, Card, EmptyState } from '../components/ui/Primitives';
import { BarcodeScannerModal } from '../components/scanner/BarcodeScannerModal';
import { NewProductModal } from '../components/products/NewProductModal';

type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'unit_price' | 'recent';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, stores, products, shoppingLists, enrichedProducts } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('categoria') ?? '');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedStore, setSelectedStore] = useState('');
  const [selectedPresentation, setSelectedPresentation] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [maxDaysOld, setMaxDaysOld] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [newProductOpen, setNewProductOpen] = useState(false);

  // Ubicación compartida y búsqueda unificada con IA
  const { province, city, locating, setLocation, detectLocation } = useUserLocation();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AIProvinceSearchResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingTitle, setSavingTitle] = useState<string | null>(null);

  const handleSaveLiveOffer = async (item: AIProvinceFinding) => {
    if (!user) {
      showToast('Iniciá sesión en Perfil para guardar productos y comparar en tu lista.', 'info');
      return;
    }
    setSavingTitle(item.productTitle);
    try {
      await saveLiveOfferToList({
        userId: user.id,
        authorName: user.full_name,
        productTitle: item.productTitle,
        storeName: item.store,
        province,
        priceArs: item.priceArs,
        categories,
        existingProducts: products,
        existingStores: stores,
        activeList,
      });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['stores'] });
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
      showToast('Guardado en el catálogo y agregado a tu lista', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo guardar en tu lista', 'error');
    } finally {
      setSavingTitle(null);
    }
  };

  const activeList = shoppingLists[0];
  const activeListProductIds = useMemo(
    () => new Set(activeList?.items.map((i) => i.product_id) ?? []),
    [activeList]
  );

  const brands = useMemo(
    () => Array.from(new Set(enrichedProducts.map((p) => p.brand))).sort(),
    [enrichedProducts]
  );

  const presentations = useMemo(
    () =>
      Array.from(
        new Set(enrichedProducts.map((p) => formatPresentation(p.quantity, p.unit_type)))
      ).sort(),
    [enrichedProducts]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    const daysCutoff = maxDaysOld ? Date.now() - Number(maxDaysOld) * 86400000 : null;

    const list = enrichedProducts.filter((p) => {
      if (q) {
        const haystack = `${p.name} ${p.brand} ${p.barcode ?? ''} ${
          p.category?.name ?? ''
        } ${formatPresentation(p.quantity, p.unit_type)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (selectedCategory && p.category_id !== selectedCategory) return false;
      if (selectedBrand && p.brand !== selectedBrand) return false;
      if (
        selectedPresentation &&
        formatPresentation(p.quantity, p.unit_type) !== selectedPresentation
      ) {
        return false;
      }
      if (selectedStore && p.bestPrice?.store_id !== selectedStore) return false;
      if (min !== null && (!p.bestPrice || p.bestPrice.price < min)) return false;
      if (max !== null && (!p.bestPrice || p.bestPrice.price > max)) return false;
      if (
        daysCutoff !== null &&
        (!p.bestPrice || new Date(p.bestPrice.reported_at).getTime() < daysCutoff)
      ) {
        return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return (a.bestPrice?.price ?? Infinity) - (b.bestPrice?.price ?? Infinity);
        case 'price_desc':
          return (b.bestPrice?.price ?? -1) - (a.bestPrice?.price ?? -1);
        case 'unit_price':
          return (a.unitPrice ?? Infinity) - (b.unitPrice ?? Infinity);
        case 'recent':
          return (
            new Date(b.bestPrice?.reported_at ?? 0).getTime() -
            new Date(a.bestPrice?.reported_at ?? 0).getTime()
          );
        default:
          return b.storeCount - a.storeCount;
      }
    });
  }, [
    enrichedProducts,
    query,
    selectedCategory,
    selectedBrand,
    selectedStore,
    selectedPresentation,
    minPrice,
    maxPrice,
    maxDaysOld,
    sortBy,
  ]);

  const runAISearch = async (searchTerm: string, targetProvince = province, targetCity = city) => {
    const clean = searchTerm.trim();
    if (clean.length < 2) {
      setAiResult(null);
      setAiError(null);
      return;
    }

    setAiLoading(true);
    setAiError(null);
    const res = await aiService.searchProvincePrices({
      query: clean,
      province: targetProvince,
      city: targetCity || undefined,
    });
    setAiLoading(false);

    if (res.status === 'ok' && res.data) {
      setAiResult(res.data);
    } else {
      setAiResult(null);
      setAiError(res.message ?? null);
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 2) {
      runAISearch(initialQuery);
    }
  }, [initialQuery]);

  const handleDetectLocation = async () => {
    try {
      const detected = await detectLocation();
      showToast(
        `Ubicación: ${detected.city ? `${detected.city}, ` : ''}${detected.province}`,
        'success'
      );
      if (query.trim().length >= 2) {
        runAISearch(query, detected.province, detected.city);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No pudimos detectar tu ubicación.', 'info');
    }
  };

  const sortedAiFindings = useMemo(() => {
    if (!aiResult) return [];
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;

    const list = aiResult.findings.filter((item) => {
      if (min !== null && (typeof item.priceArs !== 'number' || item.priceArs < min)) {
        return false;
      }
      if (max !== null && (typeof item.priceArs !== 'number' || item.priceArs > max)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => (a.priceArs ?? Infinity) - (b.priceArs ?? Infinity));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => (b.priceArs ?? -1) - (a.priceArs ?? -1));
    }
    return list;
  }, [aiResult, minPrice, maxPrice, sortBy]);

  const clearFilters = () => {
    setSelectedCategory('');
    setSelectedBrand('');
    setSelectedStore('');
    setSelectedPresentation('');
    setMinPrice('');
    setMaxPrice('');
    setMaxDaysOld('');
    setSearchParams({});
  };

  const handleAddToList = async (productId: string) => {
    try {
      let targetList = activeList;
      if (!targetList) {
        targetList = await createShoppingList(user?.id ?? 'demo-user', 'Mi lista');
      }
      const existing = targetList.items.find((i) => i.product_id === productId);
      const nextItems = existing
        ? targetList.items.map((i) =>
            i.product_id === productId ? { ...i, quantity: i.quantity + 1 } : i
          )
        : [
            ...targetList.items,
            {
              id: `li-${Date.now()}`,
              shopping_list_id: targetList.id,
              product_id: productId,
              quantity: 1,
              purchased: false,
            },
          ];
      await saveShoppingListItems(targetList.id, nextItems);
      await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
      showToast('Producto agregado a tu lista', 'success');
    } catch {
      showToast('Error al agregar producto', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#202824]">Buscar productos</h1>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setNewProductOpen(true)}>
            <PlusCircle className="w-4 h-4" />
            Nuevo
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setScannerOpen(true)}>
            <ScanBarcode className="w-4 h-4" />
            Escanear
          </Button>
        </div>
      </div>

      {/* Buscador único unificado (Catálogo + IA + Supermercados en tu provincia) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAISearch(query);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[#748078] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscá producto, marca o código (ej: leche, coca cola, yerba)..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#D4DDD8] text-sm focus:outline-none focus:border-[#16A36A]"
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={aiLoading} className="flex-1 sm:flex-initial">
            <Sparkles className="w-4 h-4" />
            {aiLoading ? 'Buscando...' : 'Buscar'}
          </Button>
          <Button
            type="button"
            variant={filtersOpen ? 'primary' : 'outline'}
            onClick={() => setFiltersOpen((v) => !v)}
            className="shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filtros
          </Button>
        </div>
      </form>

      {/* Selector compacto de provincia y ubicación */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <MapPin className="w-3.5 h-3.5 text-[#16A36A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={province}
            onChange={(e) => {
              const nextProv = e.target.value;
              setLocation(nextProv, '');
              if (query.trim().length >= 2) runAISearch(query, nextProv, '');
            }}
            aria-label="Provincia"
            className="pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#E5EBE7] text-xs font-semibold text-[#202824]"
          >
            {ARGENTINE_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={locating}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F5EE] text-[#117A50] text-xs font-semibold hover:bg-[#D5EDE0] cursor-pointer"
        >
          <Navigation className="w-3.5 h-3.5" />
          {locating ? 'Detectando...' : city ? `${city}, ${province}` : 'Usar mi ubicación'}
        </button>
      </div>

      {/* Ordenamiento rápido */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs font-medium text-[#748078] shrink-0">Ordenar:</span>
        {(
          [
            { id: 'relevance', label: 'Relevancia' },
            { id: 'price_asc', label: 'Menor precio' },
            { id: 'price_desc', label: 'Mayor precio' },
            { id: 'unit_price', label: 'Precio por unidad' },
            { id: 'recent', label: 'Más recientes' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSortBy(opt.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              sortBy === opt.id
                ? 'bg-[#E8F5EE] border-[#16A36A] text-[#117A50]'
                : 'bg-white border-[#E5EBE7] text-[#748078]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Panel de filtros */}
      {filtersOpen && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#202824]">Filtros avanzados</h2>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[#117A50] flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Limpiar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#748078] mb-1">Categoría</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="">Todas</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#748078] mb-1">Marca</label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="">Todas</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#748078] mb-1">Comercio</label>
              <select
                value={selectedStore}
                onChange={(e) => setSelectedStore(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="">Todos</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#748078] mb-1">Presentación</label>
              <select
                value={selectedPresentation}
                onChange={(e) => setSelectedPresentation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="">Todas</option>
                {presentations.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#748078] mb-1">Precio mín.</label>
                <input
                  type="number"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="$ 0"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#748078] mb-1">Precio máx.</label>
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="$ 50000"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#748078] mb-1">
                Actualización
              </label>
              <select
                value={maxDaysOld}
                onChange={(e) => setMaxDaysOld(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
              >
                <option value="">Cualquier fecha</option>
                <option value="1">Últimas 24 horas</option>
                <option value="7">Últimos 7 días</option>
                <option value="30">Últimos 30 días</option>
              </select>
            </div>
          </div>
        </Card>
      )}

      {/* Resultados en tiempo real con IA + Supermercados */}
      {aiLoading && (
        <Card className="p-4 text-xs text-[#748078] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#16A36A] animate-pulse" />
          Consultando precios en supermercados de {province} con IA...
        </Card>
      )}

      {aiError && (
        <div className="rounded-xl p-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{aiError}</span>
        </div>
      )}

      {aiResult && (
        <Card className="p-4 space-y-3 border-[#16A36A]/30 bg-[#F4FBF7]/60">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#117A50]">
              <Sparkles className="w-4 h-4" />
              Precios encontrados en tiempo real ({aiResult.city ? `${aiResult.city}, ` : ''}
              {aiResult.province})
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
              Referencia web IA
            </span>
          </div>

          <p className="text-xs text-[#202824]">{aiResult.summary}</p>

          {sortedAiFindings.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sortedAiFindings.map((item, idx) => (
                <div
                  key={`${item.store}-${idx}`}
                  className="bg-white rounded-xl border border-[#E5EBE7] p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#117A50] flex items-center gap-1">
                      <StoreIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.store}</span>
                    </p>
                    <p className="text-xs font-semibold text-[#202824] mt-0.5 line-clamp-2">
                      {item.productTitle}
                    </p>
                    {item.notes && (
                      <p className="text-[11px] text-[#748078] mt-0.5">{item.notes}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {typeof item.priceArs === 'number' && item.priceArs > 0 && (
                      <span className="text-sm font-bold text-[#202824]">
                        {formatARS(item.priceArs)}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={savingTitle === item.productTitle}
                      onClick={() => handleSaveLiveOffer(item)}
                      className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-[#E8F5EE] text-[#117A50] hover:bg-[#D5EDE0] cursor-pointer disabled:opacity-50"
                    >
                      {savingTitle === item.productTitle ? 'Guardando...' : '+ A mi lista'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : aiResult.findings.length > 0 ? (
            <p className="text-xs text-[#748078]">
              Ningún resultado coincide con los filtros de precio aplicados.{' '}
              <button
                type="button"
                onClick={clearFilters}
                className="font-semibold text-[#117A50] underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            </p>
          ) : null}

          {aiResult.sources.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {aiResult.sources.slice(0, 5).map((src, i) => (
                <a
                  key={`${src.url}-${i}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#117A50] bg-white border border-[#D4DDD8] px-2.5 py-1 rounded-lg hover:border-[#16A36A]"
                >
                  <span className="truncate max-w-[180px]">{src.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Resultados del catálogo comunitario */}
      {filtered.length > 0 && (
        <>
          <p className="text-xs text-[#748078]">
            {filtered.length}{' '}
            {filtered.length === 1
              ? 'producto en el catálogo comunitario'
              : 'productos en el catálogo comunitario'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onAddToList={handleAddToList}
                inList={activeListProductIds.has(p.id)}
              />
            ))}
          </div>
        </>
      )}

      {filtered.length === 0 && !aiResult && !aiLoading && (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="Escribí un producto y presioná Buscar"
          description="Buscamos en tu catálogo comunitario y consultamos precios reales en supermercados de tu provincia."
        />
      )}

      <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
      <NewProductModal open={newProductOpen} onClose={() => setNewProductOpen(false)} />
    </div>
  );
}
