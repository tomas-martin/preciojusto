import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Barcode,
  CheckCircle2,
  Flag,
  Heart,
  Package,
  Plus,
  Scale,
  Store as StoreIcon,
  ThumbsUp,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  confirmPriceValidity,
  createShoppingList,
  reportIncorrectPrice,
  saveShoppingListItems,
  toggleFavoriteProduct,
} from '../services/dataService';
import {
  calculateNormalizedUnitPrice,
  formatARS,
  formatPresentation,
  formatRelativeDate,
} from '../utils/formatters';
import { reportPriceSchema } from '../utils/validation';
import { Button, Card, EmptyState } from '../components/ui/Primitives';
import { VerificationBadge } from '../components/products/VerificationBadge';
import { PriceHistoryChart } from '../components/products/PriceHistoryChart';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    products,
    categories,
    stores,
    prices,
    shoppingLists,
    favoriteProductIds,
    enrichedProducts,
  } = useCatalog();

  const [reportingPriceId, setReportingPriceId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const product = products.find((p) => p.id === id);
  const category = categories.find((c) => c.id === product?.category_id);
  const isFavorite = product ? favoriteProductIds.includes(product.id) : false;

  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const storeNameMap = useMemo(() => new Map(stores.map((s) => [s.id, s.name])), [stores]);

  const productPrices = useMemo(
    () =>
      prices.filter((p) => p.product_id === id && p.verification_status !== 'rejected'),
    [prices, id]
  );

  // Último precio por cada comercio, ordenado de menor a mayor
  const storeComparisons = useMemo(() => {
    const latestByStore = new Map<string, (typeof productPrices)[number]>();
    const sorted = [...productPrices].sort(
      (a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime()
    );
    for (const entry of sorted) {
      if (!latestByStore.has(entry.store_id)) {
        latestByStore.set(entry.store_id, entry);
      }
    }
    return Array.from(latestByStore.values())
      .sort((a, b) => a.price - b.price)
      .map((entry) => ({
        entry,
        store: storeMap.get(entry.store_id),
      }))
      .filter((x) => x.store);
  }, [productPrices, storeMap]);

  const lowestPrice = storeComparisons[0]?.entry.price ?? null;

  // Productos equivalentes en la misma categoría y unidad normalizada
  const equivalents = useMemo(() => {
    if (!product) return [];
    return enrichedProducts
      .filter(
        (p) =>
          p.id !== product.id &&
          p.category_id === product.category_id &&
          p.normalized_unit === product.normalized_unit &&
          p.bestPrice
      )
      .sort((a, b) => (a.unitPrice ?? Infinity) - (b.unitPrice ?? Infinity))
      .slice(0, 4);
  }, [enrichedProducts, product]);

  if (!product) {
    return (
      <EmptyState
        icon={<Package className="w-6 h-6" />}
        title="Producto no encontrado"
        description="El producto que buscás no existe o fue eliminado del catálogo."
        action={<Button onClick={() => navigate('/buscar')}>Ir al buscador</Button>}
      />
    );
  }

  const handleToggleFavorite = async () => {
    if (!user) {
      showToast('Iniciá sesión para guardar favoritos', 'info');
      navigate('/perfil');
      return;
    }
    await toggleFavoriteProduct(user.id, product.id);
    await queryClient.invalidateQueries({ queryKey: ['favorites'] });
    showToast(isFavorite ? 'Quitado de favoritos' : 'Guardado en favoritos', 'success');
  };

  const handleAddToList = async () => {
    let targetList = shoppingLists[0];
    if (!targetList) {
      targetList = await createShoppingList(user?.id ?? 'demo-user', 'Mi lista');
    }
    const existing = targetList.items.find((i) => i.product_id === product.id);
    const nextItems = existing
      ? targetList.items.map((i) =>
          i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        )
      : [
          ...targetList.items,
          {
            id: `li-${Date.now()}`,
            shopping_list_id: targetList.id,
            product_id: product.id,
            quantity: 1,
            purchased: false,
          },
        ];
    await saveShoppingListItems(targetList.id, nextItems);
    await queryClient.invalidateQueries({ queryKey: ['shopping_lists'] });
    showToast('Agregado a tu lista de compras', 'success');
  };

  const handleConfirm = async (priceId: string) => {
    if (!user) {
      showToast('Iniciá sesión para confirmar precios', 'info');
      navigate('/perfil');
      return;
    }
    try {
      await confirmPriceValidity(priceId, user.id, true);
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      showToast('¡Gracias! Confirmaste la vigencia de este precio.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo confirmar', 'error');
    }
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportingPriceId) {
      showToast('Iniciá sesión para reportar precios incorrectos', 'info');
      navigate('/perfil');
      return;
    }
    const parsed = reportPriceSchema.safeParse({ reason: reportReason });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Motivo inválido', 'error');
      return;
    }
    try {
      await reportIncorrectPrice(reportingPriceId, user.id, parsed.data.reason);
      setReportingPriceId(null);
      setReportReason('');
      showToast('Reporte enviado para revisión', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al enviar reporte', 'error');
    }
  };

  const bestUnitInfo =
    lowestPrice !== null ? calculateNormalizedUnitPrice(lowestPrice, product) : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#748078] hover:text-[#202824] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-600'
                : 'bg-white border-[#D4DDD8] text-[#748078]'
            }`}
            aria-label="Guardar en favoritos"
          >
            <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <Button size="sm" onClick={handleAddToList}>
            <Plus className="w-4 h-4" />
            A mi lista
          </Button>
        </div>
      </div>

      {/* Cabecera del producto */}
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start">
        <div className="w-24 h-24 rounded-2xl bg-[#F7F9F8] border border-[#E5EBE7] flex items-center justify-center shrink-0 overflow-hidden">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <Package className="w-10 h-10 text-[#748078]" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#117A50]">
              {product.brand}
            </span>
            {category && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F7F9F8] text-[#748078] border border-[#E5EBE7]">
                {category.name}
              </span>
            )}
            {product.is_demo && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Producto demo
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-[#202824]">{product.name}</h1>
          <p className="text-sm text-[#748078]">
            Presentación: <strong>{formatPresentation(product.quantity, product.unit_type)}</strong>
            {bestUnitInfo && (
              <span>
                {' '}
                · Desde <strong>{formatARS(bestUnitInfo.unitPrice)}/{bestUnitInfo.normalizedUnit}</strong>
              </span>
            )}
          </p>
          {product.barcode && (
            <p className="text-xs text-[#748078] inline-flex items-center gap-1.5">
              <Barcode className="w-3.5 h-3.5" />
              Código: {product.barcode}
            </p>
          )}
        </div>
      </Card>

      {/* Comparador por comercio */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#202824]">
            Comparación por comercio ({storeComparisons.length})
          </h2>
          <Link
            to={`/comunidad?producto=${product.id}`}
            className="text-xs font-semibold text-[#117A50]"
          >
            + Publicar nuevo precio
          </Link>
        </div>

        {storeComparisons.length === 0 ? (
          <EmptyState
            icon={<StoreIcon className="w-6 h-6" />}
            title="Sin precios registrados"
            description="Todavía no hay reportes para este producto. ¡Sé el primero en compartir su precio!"
            action={
              <Button onClick={() => navigate(`/comunidad?producto=${product.id}`)}>
                Publicar precio
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {storeComparisons.map(({ entry, store }, index) => {
              const isCheapest = index === 0;
              const diff = lowestPrice !== null ? entry.price - lowestPrice : 0;
              const diffPct =
                lowestPrice !== null && lowestPrice > 0 ? (diff / lowestPrice) * 100 : 0;

              return (
                <Card
                  key={entry.id}
                  className={`p-4 ${
                    isCheapest ? 'border-2 border-[#16A36A] bg-[#F4FBF7]' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isCheapest && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#16A36A] text-white">
                            <CheckCircle2 className="w-3 h-3" />
                            Mejor precio
                          </span>
                        )}
                        <h3 className="text-sm font-bold text-[#202824]">{store!.name}</h3>
                      </div>
                      <p className="text-xs text-[#748078]">
                        {store!.address}, {store!.city}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <VerificationBadge
                          status={entry.verification_status}
                          source={entry.source}
                        />
                        <span className="text-[11px] text-[#748078]">
                          Actualizado {formatRelativeDate(entry.reported_at)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-xl font-bold ${
                          isCheapest ? 'text-[#117A50]' : 'text-[#202824]'
                        }`}
                      >
                        {formatARS(entry.price)}
                      </p>
                      {!isCheapest && diff > 0 && (
                        <p className="text-xs font-medium text-red-600">
                          +{formatARS(diff)} (+{diffPct.toFixed(1)}%)
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-[#E5EBE7]/80 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#748078]">
                      {entry.author_name ? `Reportado por ${entry.author_name}` : 'Reporte registrado'}
                      {(entry.confirmations_valid ?? 0) > 0 &&
                        ` · ${entry.confirmations_valid} confirmaciones`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleConfirm(entry.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-[#D4DDD8] text-[#202824] hover:border-[#16A36A] hover:text-[#117A50] cursor-pointer"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        Sigue vigente
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportingPriceId(entry.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg text-[#748078] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Reportar
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal inline de reporte */}
      {reportingPriceId && (
        <Card className="p-4 border-red-200 bg-red-50/40">
          <form onSubmit={handleSendReport} className="space-y-3">
            <h3 className="text-sm font-bold text-[#202824]">Reportar precio incorrecto</h3>
            <textarea
              rows={2}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Ej: El precio en góndola es distinto o el producto no corresponde..."
              className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] bg-white text-sm"
              required
            />
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={() => setReportingPriceId(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="danger" size="sm">
                Enviar reporte
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Historial de precios */}
      <PriceHistoryChart prices={productPrices} storeNames={storeNameMap} />

      {/* Productos equivalentes normalizados */}
      {equivalents.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#16A36A]" />
            <div>
              <h2 className="text-base font-bold text-[#202824]">
                Alternativas equivalentes (precio por {product.normalized_unit})
              </h2>
              <p className="text-xs text-[#748078]">
                Comparamos presentaciones distintas normalizando por unidad de medida.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {equivalents.map((eq) => (
              <Card
                key={eq.id}
                onClick={() => navigate(`/producto/${eq.id}`)}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#117A50] uppercase">{eq.brand}</p>
                  <p className="text-sm font-semibold text-[#202824] truncate">{eq.name}</p>
                  <p className="text-xs text-[#748078]">
                    {formatPresentation(eq.quantity, eq.unit_type)} · {eq.bestStore?.name}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-[#16A36A]">
                    {eq.unitPrice !== undefined ? `${formatARS(eq.unitPrice)}/${eq.normalized_unit}` : '-'}
                  </p>
                  <p className="text-xs text-[#748078]">
                    Pack: {eq.bestPrice ? formatARS(eq.bestPrice.price) : '-'}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
