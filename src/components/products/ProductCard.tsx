import { Link } from 'react-router-dom';
import { Package, Store as StoreIcon, Plus, Check } from 'lucide-react';
import type { ProductWithBestPrice } from '../../types/domain';
import { formatARS, formatPresentation, formatRelativeDate } from '../../utils/formatters';
import { Card } from '../ui/Primitives';
import { VerificationBadge } from './VerificationBadge';

export function ProductCard({
  product,
  onAddToList,
  inList = false,
}: {
  product: ProductWithBestPrice;
  onAddToList?: (productId: string) => void;
  inList?: boolean;
}) {
  const savingsPct =
    product.bestPrice && product.highestPrice && product.highestPrice > product.bestPrice.price
      ? Math.round(
          ((product.highestPrice - product.bestPrice.price) / product.highestPrice) * 100
        )
      : 0;

  return (
    <Card className="p-3.5 flex flex-col justify-between gap-3 hover:border-[#16A36A]/40 transition-colors">
      <Link to={`/producto/${product.id}`} className="flex gap-3 items-start group">
        <div className="w-16 h-16 rounded-xl bg-[#F7F9F8] border border-[#E5EBE7] flex items-center justify-center shrink-0 overflow-hidden">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <Package className="w-7 h-7 text-[#748078]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#117A50] truncate">
              {product.brand}
            </span>
            {savingsPct >= 5 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                -{savingsPct}%
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-[#202824] group-hover:text-[#117A50] line-clamp-2 leading-snug mt-0.5">
            {product.name}
          </h3>
          <p className="text-xs text-[#748078] mt-0.5">
            {formatPresentation(product.quantity, product.unit_type)}
            {product.category ? ` · ${product.category.name}` : ''}
          </p>
        </div>
      </Link>

      <div className="pt-2.5 border-t border-[#F0F4F1] flex items-end justify-between gap-2">
        <div className="min-w-0">
          {product.bestPrice ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold text-[#202824]">
                  {formatARS(product.bestPrice.price)}
                </span>
                {product.unitPrice !== undefined && (
                  <span className="text-[11px] text-[#748078]">
                    ({formatARS(product.unitPrice)}/{product.normalized_unit})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#748078] mt-0.5 truncate">
                <StoreIcon className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                <span className="truncate">{product.bestStore?.name ?? 'Comercio'}</span>
                <span>·</span>
                <span className="shrink-0">{formatRelativeDate(product.bestPrice.reported_at)}</span>
              </div>
              <div className="mt-1.5">
                <VerificationBadge
                  status={product.bestPrice.verification_status}
                  source={product.bestPrice.source}
                  compact
                />
              </div>
            </>
          ) : (
            <span className="text-xs text-[#748078] italic">Sin precios reportados aún</span>
          )}
        </div>

        {onAddToList && (
          <button
            type="button"
            onClick={() => onAddToList(product.id)}
            aria-label={inList ? 'En tu lista' : 'Agregar a mi lista'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              inList
                ? 'bg-[#E8F5EE] text-[#117A50]'
                : 'bg-[#16A36A] text-white hover:bg-[#117A50]'
            }`}
          >
            {inList ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          </button>
        )}
      </div>
    </Card>
  );
}
