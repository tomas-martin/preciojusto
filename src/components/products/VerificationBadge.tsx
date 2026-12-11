import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import type { PriceSource, VerificationStatus } from '../../types/domain';

export function VerificationBadge({
  status,
  source,
  compact = false,
}: {
  status: VerificationStatus;
  source?: PriceSource;
  compact?: boolean;
}) {
  if (source === 'demo') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
        <Clock className="w-3 h-3" />
        {compact ? 'Demo' : 'Dato demo'}
      </span>
    );
  }

  switch (status) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
          <ShieldCheck className="w-3 h-3 text-[#16A36A]" />
          {compact ? 'Verificado' : 'Precio verificado'}
        </span>
      );
    case 'community_confirmed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200">
          <CheckCircle2 className="w-3 h-3 text-teal-600" />
          {compact ? 'Confirmado' : 'Confirmado por comunidad'}
        </span>
      );
    case 'flagged':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
          <AlertTriangle className="w-3 h-3" />
          En revisión
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
          <XCircle className="w-3 h-3" />
          Rechazado
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
          <Clock className="w-3 h-3" />
          {compact ? 'Sin verificar' : 'Pendiente de confirmación'}
        </span>
      );
  }
}
