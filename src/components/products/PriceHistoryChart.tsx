import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { PriceEntry } from '../../types/domain';
import { formatARS, formatShortDate } from '../../utils/formatters';
import { Card } from '../ui/Primitives';

type PeriodDays = 7 | 30 | 90 | 365;

export function PriceHistoryChart({
  prices,
  storeNames,
}: {
  prices: PriceEntry[];
  storeNames: Map<string, string>;
}) {
  const [period, setPeriod] = useState<PeriodDays>(30);

  const filteredPoints = useMemo(() => {
    const cutoff = Date.now() - period * 86400000;
    return [...prices]
      .filter(
        (p) =>
          p.verification_status !== 'rejected' && new Date(p.reported_at).getTime() >= cutoff
      )
      .sort((a, b) => new Date(a.reported_at).getTime() - new Date(b.reported_at).getTime())
      .map((p) => ({
        date: formatShortDate(p.reported_at),
        price: p.price,
        store: storeNames.get(p.store_id) ?? 'Comercio',
        isDemo: p.source === 'demo',
      }));
  }, [prices, period, storeNames]);

  const stats = useMemo(() => {
    if (filteredPoints.length === 0) return null;
    const values = filteredPoints.map((p) => p.price);
    const current = values[values.length - 1];
    const previous = values.length > 1 ? values[0] : current;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pctChange = previous > 0 ? ((current - previous) / previous) * 100 : 0;
    return { current, previous, min, max, pctChange };
  }, [filteredPoints]);

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-bold text-[#202824]">Historial de precios</h3>
          <p className="text-xs text-[#748078]">
            Evolución basada únicamente en reportes registrados
          </p>
        </div>

        <div className="flex bg-[#F7F9F8] p-1 rounded-xl border border-[#E5EBE7]">
          {([
            { label: '7 días', value: 7 },
            { label: '30 días', value: 30 },
            { label: '90 días', value: 90 },
            { label: '1 año', value: 365 },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                period === opt.value
                  ? 'bg-white text-[#117A50] shadow-xs'
                  : 'text-[#748078] hover:text-[#202824]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {stats ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
            <div className="bg-[#F7F9F8] rounded-xl p-2.5">
              <span className="text-[11px] text-[#748078] block">Último</span>
              <span className="text-sm font-bold text-[#202824]">{formatARS(stats.current)}</span>
            </div>
            <div className="bg-[#F7F9F8] rounded-xl p-2.5">
              <span className="text-[11px] text-[#748078] block">Mínimo</span>
              <span className="text-sm font-bold text-[#16A36A]">{formatARS(stats.min)}</span>
            </div>
            <div className="bg-[#F7F9F8] rounded-xl p-2.5">
              <span className="text-[11px] text-[#748078] block">Máximo</span>
              <span className="text-sm font-bold text-[#202824]">{formatARS(stats.max)}</span>
            </div>
            <div className="bg-[#F7F9F8] rounded-xl p-2.5">
              <span className="text-[11px] text-[#748078] block">Variación</span>
              <span
                className={`text-sm font-bold inline-flex items-center gap-1 ${
                  stats.pctChange > 1
                    ? 'text-red-600'
                    : stats.pctChange < -1
                      ? 'text-[#16A36A]'
                      : 'text-[#202824]'
                }`}
              >
                {stats.pctChange > 1 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : stats.pctChange < -1 ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {stats.pctChange > 0 ? '+' : ''}
                {stats.pctChange.toFixed(1)}%
              </span>
            </div>
          </div>

          {filteredPoints.length >= 2 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredPoints} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16A36A" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#16A36A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#748078' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#748078' }}
                    tickFormatter={(v: number) => `$${Math.round(v)}`}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value) => [formatARS(Number(value ?? 0)), 'Precio']}
                    labelFormatter={(label) => `Fecha: ${label}`}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E5EBE7',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#16A36A"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#priceGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-[#748078] bg-[#F7F9F8] rounded-xl p-4 text-center">
              Se necesitan al menos 2 reportes en este período para graficar la tendencia.
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-[#748078] bg-[#F7F9F8] rounded-xl p-4 text-center">
          No hay registros de precios en los últimos {period} días.
        </p>
      )}
    </Card>
  );
}
