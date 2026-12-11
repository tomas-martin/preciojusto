import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ShieldCheck, Tag, Users, AlertCircle } from 'lucide-react';
import { useCatalog } from '../hooks/useCatalog';
import { formatARS, formatRelativeDate, formatShortDate } from '../utils/formatters';
import { Card, EmptyState } from '../components/ui/Primitives';

export function OffersPage() {
  const { offers, products, stores } = useCatalog();
  const [filterSource, setFilterSource] = useState<'all' | 'verified' | 'community'>('all');

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const visibleOffers = useMemo(() => {
    return offers.filter((o) => {
      if (filterSource === 'verified') return o.source === 'verified';
      if (filterSource === 'community') return o.source === 'community' || o.source === 'demo';
      return true;
    });
  }, [offers, filterSource]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#202824]">Ofertas y descuentos</h1>
        <p className="text-xs text-[#748078]">
          Indicamos la fuente del dato y la vigencia cuando está confirmada
        </p>
      </div>

      <div className="flex gap-2">
        {(
          [
            { id: 'all', label: 'Todas' },
            { id: 'verified', label: 'Verificadas' },
            { id: 'community', label: 'Comunidad / Demo' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterSource(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              filterSource === tab.id
                ? 'bg-[#16A36A] border-[#16A36A] text-white'
                : 'bg-white border-[#E5EBE7] text-[#748078]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleOffers.length === 0 ? (
        <EmptyState
          icon={<Tag className="w-6 h-6" />}
          title="Sin ofertas en esta categoría"
          description="Probá seleccionando 'Todas' o explorá los precios comparados en el buscador."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleOffers.map((offer) => {
            const product = productMap.get(offer.product_id);
            const store = storeMap.get(offer.store_id);
            if (!product || !store) return null;

            const hasValidUntil = Boolean(offer.valid_until);
            const isExpired =
              offer.valid_until ? new Date(offer.valid_until).getTime() < Date.now() : false;

            return (
              <Card key={offer.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {offer.source === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" />
                          Oferta verificada
                        </span>
                      ) : offer.source === 'demo' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          Dato demo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                          <Users className="w-3 h-3" />
                          Reporte comunitario
                        </span>
                      )}

                      {offer.discount_percentage && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#16A36A] text-white">
                          -{offer.discount_percentage}%
                        </span>
                      )}
                    </div>

                    <Link
                      to={`/producto/${product.id}`}
                      className="text-sm font-bold text-[#202824] hover:text-[#117A50] block"
                    >
                      {product.brand} — {product.name}
                    </Link>
                    <p className="text-xs text-[#748078] mt-0.5">{store.name}</p>
                  </div>

                  <div className="text-right shrink-0">
                    {offer.previous_price && (
                      <span className="text-xs text-[#748078] line-through block">
                        {formatARS(offer.previous_price)}
                      </span>
                    )}
                    <span className="text-lg font-bold text-[#16A36A]">
                      {formatARS(offer.current_price)}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#F0F4F1] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#748078]">
                  {hasValidUntil ? (
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isExpired ? 'text-red-600' : 'text-[#117A50]'
                      }`}
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      {isExpired
                        ? `Venció el ${formatShortDate(offer.valid_until!)}`
                        : `Vigente hasta ${formatShortDate(offer.valid_until!)}`}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-800">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Vigencia no informada
                    </span>
                  )}
                  <span>Act. {formatRelativeDate(offer.created_at)}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
