import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  PlusCircle,
  ThumbsUp,
  Users,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog } from '../hooks/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { aiService } from '../services/aiService';
import {
  confirmPriceValidity,
  reportIncorrectPrice,
  submitPriceReport,
  uploadPricePhoto,
} from '../services/dataService';
import { formatARS, formatRelativeDate, isPriceOutdated } from '../utils/formatters';
import { getReputationTier } from '../utils/reputation';
import { priceSubmissionSchema, reportPriceSchema } from '../utils/validation';
import { Button, Card } from '../components/ui/Primitives';
import { VerificationBadge } from '../components/products/VerificationBadge';
import { NewProductModal } from '../components/products/NewProductModal';

export function CommunityPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { products, stores, prices } = useCatalog();

  const [showForm, setShowForm] = useState(Boolean(searchParams.get('producto')));
  const [productId, setProductId] = useState(searchParams.get('producto') ?? products[0]?.id ?? '');
  const [storeId, setStoreId] = useState(stores[0]?.id ?? '');
  const [priceValue, setPriceValue] = useState('');
  const [reportedAt, setReportedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [newProductOpen, setNewProductOpen] = useState(false);
  const [parsingTag, setParsingTag] = useState(false);

  const handleParseTagWithAI = async () => {
    if (!photoFile) return;
    setParsingTag(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
        reader.readAsDataURL(photoFile);
      });
      const res = await aiService.parsePriceTag(base64);
      if (res.status === 'ok' && res.data?.price) {
        setPriceValue(String(res.data.price));
        if (res.data.productLabel && !notes) {
          setNotes(res.data.productLabel);
        }
        showToast(`Precio detectado: $${res.data.price}`, 'success');
      } else {
        showToast(res.message ?? 'No pudimos leer un precio claro en la foto.', 'info');
      }
    } catch {
      showToast('Error al analizar la fotografía', 'error');
    } finally {
      setParsingTag(false);
    }
  };

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const recentFeed = useMemo(
    () =>
      [...prices]
        .filter((p) => p.verification_status !== 'rejected')
        .sort((a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime())
        .slice(0, 25),
    [prices]
  );

  const handleSubmitPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Iniciá sesión para publicar precios en la comunidad', 'info');
      navigate('/perfil');
      return;
    }

    const parsed = priceSubmissionSchema.safeParse({
      product_id: productId || products[0]?.id,
      store_id: storeId || stores[0]?.id,
      price: Number(priceValue),
      reported_at: new Date(reportedAt).toISOString(),
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Revisá los campos del formulario', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | null = null;
      if (photoFile) {
        imageUrl = await uploadPricePhoto(photoFile, user.id);
      }

      const { anomalyWarning } = await submitPriceReport({
        product_id: parsed.data.product_id,
        store_id: parsed.data.store_id,
        user_id: user.id,
        author_name: user.full_name,
        price: parsed.data.price,
        reported_at: parsed.data.reported_at,
        notes: parsed.data.notes,
        image_url: imageUrl,
      });

      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      setPriceValue('');
      setNotes('');
      setPhotoFile(null);
      setShowForm(false);

      if (anomalyWarning) {
        showToast(anomalyWarning, 'info');
      } else {
        showToast('¡Precio publicado! Quedó pendiente de confirmación comunitaria.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo publicar el precio', 'error');
    } finally {
      setSubmitting(false);
    }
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
      showToast('Confirmación registrada. ¡Gracias por ayudar!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al confirmar', 'error');
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportingId) {
      showToast('Iniciá sesión para reportar precios', 'info');
      navigate('/perfil');
      return;
    }
    const parsed = reportPriceSchema.safeParse({ reason: reportReason });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message ?? 'Motivo inválido', 'error');
      return;
    }
    try {
      await reportIncorrectPrice(reportingId, user.id, parsed.data.reason);
      setReportingId(null);
      setReportReason('');
      showToast('Reporte enviado al equipo de moderación', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al reportar', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#202824]">Comunidad</h1>
          <p className="text-xs text-[#748078]">
            Compartí precios reales y confirmá reportes de otros vecinos
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          <PlusCircle className="w-4 h-4" />
          {showForm ? 'Cerrar formulario' : 'Publicar precio'}
        </Button>
      </div>

      {/* Formulario de publicación */}
      {showForm && (
        <Card className="p-4 sm:p-5 border-[#16A36A]/40">
          {!user ? (
            <div className="text-center space-y-3 py-2">
              <p className="text-sm text-[#202824]">
                Para publicar precios en la comunidad necesitás una cuenta.
              </p>
              <Button onClick={() => navigate('/perfil')}>Iniciar sesión o registrarme</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmitPrice} className="space-y-3.5">
              <h2 className="text-base font-bold text-[#202824]">Nuevo reporte de precio</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[#202824]">
                      Producto *
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewProductOpen(true)}
                      className="text-[11px] font-semibold text-[#117A50] hover:underline cursor-pointer"
                    >
                      + Nuevo producto
                    </button>
                  </div>
                  <select
                    value={productId || products[0]?.id}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm bg-white"
                  >
                    {products.length === 0 ? (
                      <option value="">Agregá un producto primero</option>
                    ) : (
                      products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.brand} — {p.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[#202824]">
                      Comercio *
                    </label>
                    <Link
                      to="/comercios"
                      className="text-[11px] font-semibold text-[#117A50] hover:underline"
                    >
                      + Nuevo comercio
                    </Link>
                  </div>
                  <select
                    value={storeId || stores[0]?.id}
                    onChange={(e) => setStoreId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm bg-white"
                  >
                    {stores.length === 0 ? (
                      <option value="">Agregá un comercio primero</option>
                    ) : (
                      stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.city})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">
                    Precio en pesos argentinos ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={priceValue}
                    onChange={(e) => setPriceValue(e.target.value)}
                    placeholder="Ej: 1590.50"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202824] mb-1">
                    Fecha del precio *
                  </label>
                  <input
                    type="date"
                    required
                    value={reportedAt}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setReportedAt(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202824] mb-1">
                  Foto de góndola o etiqueta (opcional)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#D4DDD8] bg-[#F7F9F8] text-xs text-[#748078] cursor-pointer hover:border-[#16A36A]">
                    <Camera className="w-4 h-4 text-[#16A36A]" />
                    <span>{photoFile ? photoFile.name : 'Adjuntar fotografía'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {photoFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={parsingTag}
                      onClick={handleParseTagWithAI}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {parsingTag ? 'Leyendo...' : 'Leer precio con IA'}
                    </Button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202824] mb-1">
                  Comentario (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Promo llevando 2 unidades o precio de góndola"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD8] text-sm"
                />
              </div>

              <div className="bg-[#F7F9F8] rounded-xl p-2.5 text-[11px] text-[#748078] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#16A36A] shrink-0" />
                <span>
                  Tu reporte se publicará como pendiente hasta recibir confirmaciones de la
                  comunidad o verificación.
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Publicando...' : 'Publicar precio'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Feed comunitario */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#16A36A]" />
          <h2 className="text-base font-bold text-[#202824]">Actividad reciente</h2>
        </div>

        {recentFeed.map((entry) => {
          const prod = productMap.get(entry.product_id);
          const store = storeMap.get(entry.store_id);
          if (!prod || !store) return null;

          const repInfo = getReputationTier(entry.author_reputation ?? 0);
          const outdated = isPriceOutdated(entry.reported_at, 14);

          return (
            <Card key={entry.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#202824]">
                      {entry.author_name ?? 'Colaborador'}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${repInfo.colorClass}`}
                    >
                      {repInfo.tier}
                    </span>
                    <span className="text-[11px] text-[#748078]">
                      · {formatRelativeDate(entry.reported_at)}
                    </span>
                  </div>

                  <Link
                    to={`/producto/${prod.id}`}
                    className="block text-sm font-bold text-[#117A50] hover:underline"
                  >
                    {prod.brand} — {prod.name}
                  </Link>
                  <p className="text-xs text-[#748078]">En {store.name}</p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-lg font-bold text-[#202824]">{formatARS(entry.price)}</p>
                  <VerificationBadge
                    status={entry.verification_status}
                    source={entry.source}
                    compact
                  />
                </div>
              </div>

              {entry.notes && (
                <p className="text-xs text-[#202824] bg-[#F7F9F8] rounded-xl px-3 py-2">
                  “{entry.notes}”
                </p>
              )}

              {entry.image_url && (
                <img
                  src={entry.image_url}
                  alt="Evidencia de precio"
                  className="w-full max-h-48 object-cover rounded-xl border border-[#E5EBE7]"
                />
              )}

              {outdated && (
                <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Publicación con más de 14 días. Confirmá si sigue vigente.
                </div>
              )}

              <div className="pt-2 border-t border-[#F0F4F1] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#748078] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A]" />
                  {entry.confirmations_valid ?? 0} confirmaciones
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirm(entry.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#F7F9F8] hover:bg-[#E8F5EE] text-[#117A50] cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Sigue vigente
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportingId(entry.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg text-[#748078] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Reportar
                  </button>
                </div>
              </div>

              {reportingId === entry.id && (
                <form onSubmit={handleReport} className="pt-2 space-y-2">
                  <input
                    type="text"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Motivo del reporte (ej: precio desactualizado o incorrecto)..."
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD8] text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setReportingId(null)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm" variant="danger">
                      Enviar
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          );
        })}
      </div>

      <NewProductModal
        open={newProductOpen}
        onClose={() => setNewProductOpen(false)}
        onCreated={(id) => setProductId(id)}
      />
    </div>
  );
}
