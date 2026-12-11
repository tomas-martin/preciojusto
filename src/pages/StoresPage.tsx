import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Heart, MapPin, Navigation, Phone, PlusCircle, Store as StoreIcon } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createStore, toggleFavoriteStore } from '../services/dataService';
import { formatARS, formatRelativeDate } from '../utils/formatters';
import { Button, Card } from '../components/ui/Primitives';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function StoresPage() {
  const { stores, prices, products, favoriteStoreIds } = useCatalog();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [cityFilter, setCityFilter] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [showAddStore, setShowAddStore] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [storeCategory, setStoreCategory] = useState('Supermercado');
  const [savingStore, setSavingStore] = useState(false);

  const cities = useMemo(
    () => Array.from(new Set(stores.map((s) => s.city))).sort(),
    [stores]
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      showToast('Tu dispositivo no soporta geolocalización.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
        showToast('Comercios ordenados por cercanía', 'success');
      },
      () => {
        setLocating(false);
        showToast('No se pudo obtener tu ubicación. Podés filtrar por localidad.', 'info');
      },
      { timeout: 8000 }
    );
  };

  const enrichedStores = useMemo(() => {
    return stores
      .filter((s) => !cityFilter || s.city === cityFilter)
      .map((store) => {
        const storePrices = prices.filter(
          (p) => p.store_id === store.id && p.verification_status !== 'rejected'
        );
        const latestUpdate = storePrices.sort(
          (a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime()
        )[0]?.reported_at;

        const distanceKm =
          coords && store.latitude != null && store.longitude != null
            ? haversineKm(coords.lat, coords.lng, store.latitude, store.longitude)
            : null;

        return {
          store,
          pricesCount: storePrices.length,
          latestUpdate,
          distanceKm,
          storePrices,
        };
      })
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        return a.store.name.localeCompare(b.store.name);
      });
  }, [stores, prices, cityFilter, coords]);

  const handleToggleFavoriteStore = async (storeId: string) => {
    if (!user) {
      showToast('Iniciá sesión para guardar comercios favoritos', 'info');
      return;
    }
    await toggleFavoriteStore(user.id, storeId);
    await queryClient.invalidateQueries({ queryKey: ['favorite_stores'] });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#202824]">Comercios</h1>
          <p className="text-xs text-[#748078]">
            Supermercados, mayoristas y almacenes con precios publicados
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowAddStore((v) => !v)}>
            <PlusCircle className="w-4 h-4" />
            Agregar comercio
          </Button>
          <Button size="sm" variant="secondary" onClick={requestLocation} disabled={locating}>
            <Navigation className="w-4 h-4" />
            {locating ? 'Ubicando...' : coords ? 'Actualizar ubicación' : 'Ordenar por cercanía'}
          </Button>
        </div>
      </div>

      {showAddStore && (
        <Card className="p-4 border-[#16A36A]/40">
          {!user ? (
            <p className="text-xs text-[#202824]">
              Iniciá sesión en Perfil para registrar un nuevo comercio.
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingStore(true);
                try {
                  await createStore({
                    name: storeName.trim(),
                    address: storeAddress.trim(),
                    city: storeCity.trim(),
                    category: storeCategory,
                  });
                  await queryClient.invalidateQueries({ queryKey: ['stores'] });
                  setStoreName('');
                  setStoreAddress('');
                  setStoreCity('');
                  setShowAddStore(false);
                  showToast('Comercio agregado correctamente', 'success');
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : 'No se pudo agregar el comercio',
                    'error'
                  );
                } finally {
                  setSavingStore(false);
                }
              }}
              className="space-y-3"
            >
              <h2 className="text-sm font-bold text-[#202824]">Registrar comercio real</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Nombre (ej: Carrefour Express)"
                  className="px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
                <input
                  type="text"
                  required
                  value={storeCity}
                  onChange={(e) => setStoreCity(e.target.value)}
                  placeholder="Localidad / Provincia (ej: Córdoba)"
                  className="px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
                <input
                  type="text"
                  required
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder="Dirección (ej: Av. Colón 1250)"
                  className="px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm"
                />
                <select
                  value={storeCategory}
                  onChange={(e) => setStoreCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#D4DDD8] text-sm bg-white"
                >
                  <option value="Supermercado">Supermercado</option>
                  <option value="Hipermercado">Hipermercado</option>
                  <option value="Mayorista">Mayorista</option>
                  <option value="Autoservicio">Autoservicio</option>
                  <option value="Almacén">Almacén</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddStore(false)}>
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={savingStore}>
                  {savingStore ? 'Guardando...' : 'Guardar comercio'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Filtro por localidad */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCityFilter('')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
            cityFilter === ''
              ? 'bg-[#16A36A] border-[#16A36A] text-white'
              : 'bg-white border-[#E5EBE7] text-[#748078]'
          }`}
        >
          Todas las localidades
        </button>
        {cities.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => setCityFilter(city)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer ${
              cityFilter === city
                ? 'bg-[#16A36A] border-[#16A36A] text-white'
                : 'bg-white border-[#E5EBE7] text-[#748078]'
            }`}
          >
            {city}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {enrichedStores.map(({ store, pricesCount, latestUpdate, distanceKm, storePrices }) => {
          const isFav = favoriteStoreIds.includes(store.id);
          const isExpanded = selectedStoreId === store.id;

          return (
            <Card key={store.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center shrink-0">
                    <StoreIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-[#202824]">{store.name}</h2>
                      {store.is_demo && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#748078] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {store.address}, {store.city}
                    </p>
                    {distanceKm !== null && (
                      <p className="text-xs font-semibold text-[#117A50] mt-0.5">
                        A {distanceKm.toFixed(1)} km de tu ubicación
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleFavoriteStore(store.id)}
                  className={`p-2 rounded-xl border cursor-pointer ${
                    isFav
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-white border-[#E5EBE7] text-[#748078]'
                  }`}
                  aria-label="Comercio favorito"
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-[#748078]">
                <span className="px-2 py-0.5 rounded-lg bg-[#F7F9F8] font-medium text-[#202824]">
                  {store.category}
                </span>
                {store.hours && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {store.hours}
                  </span>
                )}
                {store.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" />
                    {store.phone}
                  </span>
                )}
              </div>

              <div className="pt-2 border-t border-[#F0F4F1] flex items-center justify-between text-xs">
                <span className="text-[#748078]">
                  {pricesCount} precios ·{' '}
                  {latestUpdate ? `Act. ${formatRelativeDate(latestUpdate)}` : 'Sin reportes'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedStoreId(isExpanded ? null : store.id)}
                  className="font-semibold text-[#117A50] cursor-pointer"
                >
                  {isExpanded ? 'Ocultar precios' : 'Ver productos'}
                </button>
              </div>

              {isExpanded && (
                <div className="pt-2 border-t border-[#E5EBE7] space-y-1.5">
                  {storePrices.slice(0, 5).map((pr) => {
                    const prod = productMap.get(pr.product_id);
                    if (!prod) return null;
                    return (
                      <Link
                        key={pr.id}
                        to={`/producto/${prod.id}`}
                        className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg hover:bg-[#F7F9F8]"
                      >
                        <span className="text-[#202824] font-medium truncate pr-2">
                          {prod.brand} {prod.name}
                        </span>
                        <span className="font-bold text-[#117A50] shrink-0">
                          {formatARS(pr.price)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
