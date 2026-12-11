import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, ScanBarcode, X, PlusCircle } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createShoppingList, saveShoppingListItems } from '../services/dataService';
import { formatPresentation } from '../utils/formatters';
import { ProductCard } from '../components/products/ProductCard';
import { Button, Card, EmptyState } from '../components/ui/Primitives';
import { BarcodeScannerModal } from '../components/scanner/BarcodeScannerModal';
import { NewProductModal } from '../components/products/NewProductModal';
import { ProvinceAIPriceSearch } from '../components/ai/ProvinceAIPriceSearch';

type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'unit_price' | 'recent';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, stores, shoppingLists, enrichedProducts } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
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

      {/* Barra de búsqueda */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[#748078] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre, marca, categoría, presentación o código..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#D4DDD8] text-sm focus:outline-none focus:border-[#16A36A]"
          />
        </div>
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

      {/* Resultados */}
      <p className="text-xs text-[#748078]">
        {filtered.length} {filtered.length === 1 ? 'producto encontrado' : 'productos encontrados'}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="No encontramos productos"
          description="Probá ajustando los filtros o escaneá el código de barras para registrarlo."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          }
        />
      ) : (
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
      )}

      <ProvinceAIPriceSearch initialQuery={query} />

      <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
      <NewProductModal open={newProductOpen} onClose={() => setNewProductOpen(false)} />
    </div>
  );
}
