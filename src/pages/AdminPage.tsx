import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Check, ShieldAlert, X, ClipboardList, Flag } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCatalog } from '../hooks/useCatalog';
import {
  fetchAdminAuditLogs,
  fetchReports,
  updatePriceVerificationAdmin,
} from '../services/dataService';
import { formatARS, formatRelativeDate } from '../utils/formatters';
import { Button, Card } from '../components/ui/Primitives';
import { VerificationBadge } from '../components/products/VerificationBadge';

export function AdminPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { prices, products, stores, categories } = useCatalog();
  const [tab, setTab] = useState<'prices' | 'reports' | 'catalog' | 'audit'>('prices');

  const reportsQuery = useQuery({
    queryKey: ['admin_reports'],
    queryFn: fetchReports,
    enabled: Boolean(user && (user.role === 'admin' || user.role === 'moderator')),
  });

  const auditQuery = useQuery({
    queryKey: ['admin_audit'],
    queryFn: fetchAdminAuditLogs,
    enabled: Boolean(user && (user.role === 'admin' || user.role === 'moderator')),
  });

  if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
    return <Navigate to="/" replace />;
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const storeMap = new Map(stores.map((s) => [s.id, s]));

  const handleSetStatus = async (priceId: string, status: 'verified' | 'rejected') => {
    try {
      await updatePriceVerificationAdmin(user.id, priceId, status);
      await queryClient.invalidateQueries({ queryKey: ['prices'] });
      await queryClient.invalidateQueries({ queryKey: ['admin_audit'] });
      showToast(
        status === 'verified' ? 'Precio aprobado y verificado' : 'Publicación rechazada',
        'success'
      );
    } catch {
      showToast('Error al actualizar estado', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#202824]">Panel de Administración</h1>
          <p className="text-xs text-[#748078]">
            Moderación de precios, verificaciones, reportes y auditoría
          </p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'prices', label: `Precios (${prices.length})` },
            { id: 'reports', label: `Reportes (${reportsQuery.data?.length ?? 0})` },
            { id: 'catalog', label: 'Catálogo' },
            { id: 'audit', label: 'Auditoría' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-[#16A36A] border-[#16A36A] text-white'
                : 'bg-white border-[#E5EBE7] text-[#748078]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'prices' && (
        <div className="space-y-2.5">
          {prices.slice(0, 30).map((pr) => {
            const prod = productMap.get(pr.product_id);
            const store = storeMap.get(pr.store_id);
            return (
              <Card key={pr.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#202824]">
                      {prod ? `${prod.brand} ${prod.name}` : pr.product_id}
                    </span>
                    <VerificationBadge status={pr.verification_status} source={pr.source} compact />
                  </div>
                  <p className="text-xs text-[#748078]">
                    {store?.name ?? pr.store_id} · {formatARS(pr.price)} ·{' '}
                    {formatRelativeDate(pr.reported_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleSetStatus(pr.id, 'verified')}
                  >
                    <Check className="w-4 h-4" />
                    Aprobar
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => handleSetStatus(pr.id, 'rejected')}
                  >
                    <X className="w-4 h-4" />
                    Rechazar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-2.5">
          {(reportsQuery.data ?? []).length === 0 ? (
            <Card className="p-6 text-center text-xs text-[#748078]">
              <Flag className="w-6 h-6 mx-auto mb-2 text-[#16A36A]" />
              No hay reportes abiertos actualmente.
            </Card>
          ) : (
            (reportsQuery.data ?? []).map((rep) => (
              <Card key={rep.id} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#202824]">Precio ID: {rep.price_id}</span>
                  <span className="text-[#748078]">{formatRelativeDate(rep.created_at)}</span>
                </div>
                <p className="text-xs text-[#202824]">Motivo: {rep.reason}</p>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'catalog' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="p-4">
            <span className="text-xs text-[#748078]">Productos</span>
            <p className="text-2xl font-bold text-[#202824]">{products.length}</p>
          </Card>
          <Card className="p-4">
            <span className="text-xs text-[#748078]">Comercios</span>
            <p className="text-2xl font-bold text-[#202824]">{stores.length}</p>
          </Card>
          <Card className="p-4">
            <span className="text-xs text-[#748078]">Categorías</span>
            <p className="text-2xl font-bold text-[#202824]">{categories.length}</p>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-2">
          {(auditQuery.data ?? []).length === 0 ? (
            <Card className="p-6 text-center text-xs text-[#748078]">
              <ClipboardList className="w-6 h-6 mx-auto mb-2 text-[#16A36A]" />
              Sin acciones administrativas registradas aún.
            </Card>
          ) : (
            (auditQuery.data ?? []).map((log) => (
              <Card key={log.id} className="p-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#202824]">
                  {log.action} · {log.target_table}
                </span>
                <span className="text-[#748078]">{formatRelativeDate(log.created_at)}</span>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
