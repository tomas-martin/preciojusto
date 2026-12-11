import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ScanBarcode,
  ShoppingCart,
  TrendingDown,
  MapPin,
  ChevronRight,
  Sparkles,
  Tag,
  Clock,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCatalog } from '../hooks/useCatalog';
import { saveShoppingListItems, createShoppingList } from '../services/dataService';
import { aiService } from '../services/aiService';
import { ARGENTINE_PROVINCES, reverseGeocodeArgentina } from '../utils/location';
import { compareShoppingCart } from '../utils/comparison';
import { formatARS, formatRelativeDate } from '../utils/formatters';
import { Card } from '../components/ui/Primitives';
import { ProductCard } from '../components/products/ProductCard';
import { VerificationBadge } from '../components/products/VerificationBadge';
import { BarcodeScannerModal } from '../components/scanner/BarcodeScannerModal';

export function HomePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    categories,
    stores,
    products,
    prices,
    offers,
    shoppingLists,
    enrichedProducts,
    isLoading,
  } = useCatalog();

  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [province, setProvince] = useState('Mendoza');
  const [city, setCity] = useState('');
  const [locating, setLocating] = useState(false);

  const dailyDealsQuery = useQuery({
    queryKey: ['ai_daily_deals', province, city],
    queryFn: () => aiService.fetchDailyDeals({ province, city: city || undefined }),
    staleTime: 1000 * 60 * 10,
  });

  const dailyDeals = dailyDealsQuery.data?.data?.deals ?? [];
  const dailyDealsSummary = dailyDealsQuery.data?.data?.summary;

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Tu navegador no soporta geolocalización.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const detected = await reverseGeocodeArgentina(
            pos.coords.latitude,
            pos.coords.longitude
          );
          setProvince(detected.province);
          setCity(detected.city ?? '');
          showToast(
            `Ubicación: ${detected.city ? `${detected.city}, ` : ''}${detected.province}`,
            'success'
          );
        } catch {
          showToast('No pudimos detectar tu provincia.', 'error');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        showToast('Permiso de ubicación denegado.', 'info');
      },
      { timeout: 8000 }
    );
  };

  const greetingName = user?.full_name?.split(' ')[0] ?? 'vecino/a';

  // Calcular ahorro estimado de la lista activa
  const activeList = shoppingLists[0];
  const cartSummary = useMemo(() => {
    if (!activeList || activeList.items.length === 0) return null;
    return compareShoppingCart(activeList.items, products, stores, prices, 0.5);
  }, [activeList, products, stores, prices]);

  const activeListProductIds = useMemo(
    () => new Set(activeList?.items.map((i) => i.product_id) ?? []),
    [activeList]
  );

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
      showToast('Producto agregado a tu lista de compras', 'success');
    } catch {
      showToast('No se pudo actualizar la lista', 'error');
    }
  };

  const bestOfferProducts = useMemo(() => {
    return [...enrichedProducts]
      .filter((p) => p.bestPrice && p.highestPrice && p.highestPrice > p.bestPrice.price)
      .sort((a, b) => {
        const diffA = ((a.highestPrice! - a.bestPrice!.price) / a.highestPrice!) * 100;
        const diffB = ((b.highestPrice! - b.bestPrice!.price) / b.highestPrice!) * 100;
        return diffB - diffA;
      })
      .slice(0, 4);
  }, [enrichedProducts]);

  const interestingPrices = useMemo(() => enrichedProducts.slice(0, 4), [enrichedProducts]);

  const popularProducts = useMemo(
    () => [...enrichedProducts].sort((a, b) => b.storeCount - a.storeCount).slice(0, 4),
    [enrichedProducts]
  );

  const latestPrices = useMemo(() => {
    const prodMap = new Map(products.map((p) => [p.id, p]));
    const storeMap = new Map(stores.map((s) => [s.id, s]));
    return [...prices]
      .filter((p) => p.verification_status !== 'rejected')
      .sort((a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime())
      .slice(0, 4)
      .map((price) => ({
        price,
        product: prodMap.get(price.product_id),
        store: storeMap.get(price.store_id),
      }))
      .filter((x) => x.product && x.store);
  }, [prices, products, stores]);

  return (
    <div className="space-y-6">
      {/* Saludo y Buscador destacado */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#748078]">
              {user?.location ?? 'Argentina'} · Precios transparentes
            </p>
            <h1 className="text-2xl font-bold text-[#202824] mt-0.5">
              Hola, {greetingName}
            </h1>
          </div>
          <Link
            to="/comunidad"
            className="text-xs font-semibold px-3 py-2 rounded-xl bg-[#E8F5EE] text-[#117A50] hover:bg-[#D5EDE0] transition-colors shrink-0"
          >
            + Reportar precio
          </Link>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(`/buscar?q=${encodeURIComponent(query.trim())}`);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#748078] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscá yerba, leche, marca o código..."
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-[#D4DDD8] text-sm shadow-xs focus:outline-none focus:border-[#16A36A]"
            />
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="px-3.5 py-3 rounded-2xl bg-[#16A36A] text-white hover:bg-[#117A50] flex items-center gap-2 text-sm font-semibold shadow-xs cursor-pointer shrink-0"
            aria-label="Escanear código de barras"
          >
            <ScanBarcode className="w-5 h-5" />
            <span className="hidden sm:inline">Escanear</span>
          </button>
        </form>
      </section>

      {/* Resumen de ahorro estimado + Acceso rápido a Mi Lista */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card
          onClick={() => navigate('/mi-lista')}
          className="p-4 bg-gradient-to-br from-[#16A36A] to-[#117A50] text-white border-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-emerald-100 uppercase tracking-wide">
                Ahorro estimado en tu lista
              </span>
              <p className="text-2xl font-bold mt-1">
                {cartSummary && cartSummary.potentialSavingsVsWorstSingle > 0
                  ? formatARS(cartSummary.potentialSavingsVsWorstSingle)
                  : cartSummary?.bestSingleStore
                    ? formatARS(cartSummary.bestSingleStore.totalEstimated)
                    : '$ 0,00'}
              </p>
              <p className="text-xs text-emerald-50 mt-1">
                {activeList && activeList.items.length > 0
                  ? `${activeList.name} · ${activeList.items.filter((i) => !i.purchased).length} productos pendientes`
                  : 'Armá tu lista y compará el total por supermercado'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-xs font-semibold">
            <span>Comparar mi lista entre comercios</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </Card>

        <Card
          onClick={() => navigate('/ofertas')}
          className="p-4 flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-[#117A50] uppercase tracking-wide">
                Oportunidades de hoy
              </span>
              <p className="text-xl font-bold text-[#202824] mt-1">
                {offers.length + dailyDeals.length} ofertas detectadas
              </p>
              <p className="text-xs text-[#748078] mt-1">
                Diferenciamos ofertas verificadas de reportes de la comunidad.
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#F0F4F1] flex items-center justify-between text-xs font-semibold text-[#117A50]">
            <span>Ver ofertas y descuentos</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </Card>
      </section>

      {/* Descuentos del día revisados con IA */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#16A36A]" />
            <div>
              <h2 className="text-base font-bold text-[#202824]">
                Descuentos del día revisados con IA
              </h2>
              {dailyDealsSummary && (
                <p className="text-xs text-[#748078]">{dailyDealsSummary}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={province}
              onChange={(e) => {
                setProvince(e.target.value);
                setCity('');
              }}
              aria-label="Seleccionar provincia"
              className="px-2.5 py-1.5 rounded-xl bg-white border border-[#D4DDD8] text-xs font-medium text-[#202824]"
            >
              {ARGENTINE_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locating}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8F5EE] text-[#117A50] text-xs font-semibold hover:bg-[#D5EDE0] cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              {locating ? 'Ubicando...' : 'Mi ubicación'}
            </button>
          </div>
        </div>

        {dailyDealsQuery.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl bg-white border border-[#E5EBE7] animate-pulse"
              />
            ))}
          </div>
        ) : dailyDeals.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dailyDeals.map((deal, idx) => (
              <a
                key={`${deal.store}-${idx}`}
                href={deal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
              >
                <Card className="p-3.5 flex items-center gap-3 hover:border-[#16A36A]/50 transition-colors h-full">
                  {deal.imageUrl && (
                    <img
                      src={deal.imageUrl}
                      alt={deal.productTitle}
                      className="w-14 h-14 rounded-xl object-contain bg-white border border-[#E5EBE7] shrink-0"
                      loading="lazy"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-[#117A50] truncate">
                        {deal.store}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#16A36A] text-white">
                        -{deal.discountPercentage}%
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#202824] line-clamp-2 mt-0.5">
                      {deal.productTitle}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-base font-bold text-[#16A36A]">
                        {formatARS(deal.currentPrice)}
                      </span>
                      <span className="text-xs text-[#748078] line-through">
                        {formatARS(deal.previousPrice)}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#748078] ml-auto shrink-0" />
                    </div>
                  </div>
                </Card>
              </a>
            ))}
          </div>
        ) : (
          <Card className="p-4 text-xs text-[#748078]">
            No encontramos descuentos activos en este momento. Probá buscando un producto arriba.
          </Card>
        )}
      </section>

      {/* Categorías */}
      {categories.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#202824]">Categorías</h2>
            <Link to="/buscar" className="text-xs font-semibold text-[#117A50]">
              Ver todas
            </Link>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/buscar?categoria=${encodeURIComponent(cat.id)}`}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#E5EBE7] text-xs font-semibold text-[#202824] hover:border-[#16A36A] hover:text-[#117A50] whitespace-nowrap transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Precios que te pueden interesar */}
      {(isLoading || interestingPrices.length > 0) && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base font-bold text-[#202824]">Precios que te pueden interesar</h2>
            </div>
            <Link to="/buscar" className="text-xs font-semibold text-[#117A50]">
              Explorar
            </Link>
          </div>
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-36 rounded-2xl bg-white border border-[#E5EBE7] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {interestingPrices.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onAddToList={handleAddToList}
                  inList={activeListProductIds.has(p.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Productos con mejores ofertas / mayor diferencia */}
      {bestOfferProducts.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base font-bold text-[#202824]">
                Mayores diferencias de precio
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {bestOfferProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onAddToList={handleAddToList}
                inList={activeListProductIds.has(p.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Últimos precios reportados */}
      {latestPrices.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base font-bold text-[#202824]">Últimos precios reportados</h2>
            </div>
            <Link to="/comunidad" className="text-xs font-semibold text-[#117A50]">
              Ver comunidad
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {latestPrices.map(({ price, product, store }) => (
              <Card
                key={price.id}
                onClick={() => navigate(`/producto/${product!.id}`)}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#117A50] truncate">{product!.brand}</p>
                  <p className="text-sm font-semibold text-[#202824] truncate">{product!.name}</p>
                  <p className="text-xs text-[#748078] truncate mt-0.5">
                    {store!.name} · {formatRelativeDate(price.reported_at)}
                  </p>
                  <div className="mt-1.5">
                    <VerificationBadge
                      status={price.verification_status}
                      source={price.source}
                      compact
                    />
                  </div>
                </div>
                <span className="text-base font-bold text-[#202824] shrink-0">
                  {formatARS(price.price)}
                </span>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Productos populares */}
      {popularProducts.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#202824]">Productos populares</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {popularProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onAddToList={handleAddToList}
                inList={activeListProductIds.has(p.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Comercios cercanos */}
      {stores.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#16A36A]" />
              <h2 className="text-base font-bold text-[#202824]">Comercios</h2>
            </div>
            <Link to="/comercios" className="text-xs font-semibold text-[#117A50]">
              Ver todos
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stores.slice(0, 3).map((store) => (
              <Card
                key={store.id}
                onClick={() => navigate('/comercios')}
                className="p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#202824] truncate">{store.name}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F7F9F8] text-[#748078] shrink-0">
                    {store.city}
                  </span>
                </div>
                <p className="text-xs text-[#748078] truncate">{store.address}</p>
                <p className="text-[11px] text-[#117A50] font-medium">{store.category}</p>
              </Card>
            ))}
          </div>
        </section>
      )}

      <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />
    </div>
  );
}
