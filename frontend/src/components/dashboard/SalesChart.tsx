import { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '../ui/ChartCard';
import { EmptyState } from '../ui/EmptyState';
import { Segmented } from '../ui/Segmented';
import { invoicesApi } from '../../api/invoicesApi';
import { ApiError } from '../../api/httpClient';
import { formatMoney } from '../../utils/format';
import type { SalesPeriod, SalesReport } from '../../types/invoice';

const axis = { fontSize: 12, fill: '#64748b' };
const tooltipStyle = { borderRadius: 12, border: '1px solid #e6ebf5', boxShadow: '0 12px 30px -12px rgba(15,23,42,.25)' };

const subtitles: Record<SalesPeriod, string> = {
  day: 'Últimos 14 días vs los 14 anteriores',
  month: 'Últimos 12 meses vs los 12 anteriores',
  year: 'Últimos 5 años vs los 5 anteriores',
};

// Etiqueta corta del eje según el periodo ("YYYY-MM-DD" local, sin zona horaria)
function label(date: string, period: SalesPeriod) {
  const d = new Date(`${date}T00:00:00`);
  if (period === 'day') return d.toLocaleDateString('es', { day: 'numeric', month: 'short' });
  if (period === 'month') return d.toLocaleDateString('es', { month: 'short', year: '2-digit' });
  return String(d.getFullYear());
}

export function SalesChart() {
  const [period, setPeriod] = useState<SalesPeriod>('month');
  const [report, setReport] = useState<SalesReport | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    invoicesApi
      .sales(period)
      .then((r) => { if (!cancelled) setReport(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); });
    return () => { cancelled = true; };
  }, [period]);

  // El reporte que se ve siempre corresponde al periodo elegido (evita mezclar etiquetas al cambiar)
  const ready = report && report.period === period ? report : null;

  const data = ready?.current.map((p, i) => ({
    name: label(p.date, period),
    current: p.total,
    previous: ready.previous[i]?.total ?? 0,
    previousName: ready.previous[i] ? label(ready.previous[i].date, period) : '',
  })) ?? [];

  const change = ready && ready.previous_total > 0
    ? ((ready.total - ready.previous_total) / ready.previous_total) * 100
    : null;

  return (
    <ChartCard
      title="Ventas totales"
      subtitle={`${subtitles[period]} · solo facturas de cliente pagadas`}
      actions={
        <Segmented
          options={[{ value: 'day', label: 'Día' }, { value: 'month', label: 'Mes' }, { value: 'year', label: 'Año' }]}
          value={period}
          onChange={setPeriod}
        />
      }
    >
      {error && <div className="alert alert--error">{error}</div>}

      {!ready && !error ? (
        <div className="skeleton" style={{ height: 300 }} />
      ) : ready && ready.total === 0 && ready.previous_total === 0 ? (
        <EmptyState icon={TrendingUp} title="Aún no hay ventas cobradas" text="Cuando marques facturas de cliente como pagadas, aparecerán aquí." />
      ) : ready ? (
        <>
          <div className="stack" style={{ marginBottom: '0.75rem', gap: '1.5rem' }}>
            <div>
              <div className="cell-sub">Periodo actual</div>
              <b style={{ fontSize: '1.4rem' }}>{formatMoney(ready.total)}</b>
            </div>
            <div>
              <div className="cell-sub">Periodo anterior</div>
              <b style={{ fontSize: '1.4rem', color: '#64748b' }}>{formatMoney(ready.previous_total)}</b>
            </div>
            {change !== null && (
              <div>
                <div className="cell-sub">Cambio</div>
                <b style={{ fontSize: '1.4rem', color: change >= 0 ? '#059669' : '#dc2626' }}>
                  {change >= 0 ? '+' : ''}{change.toFixed(1)}%
                </b>
              </div>
            )}
          </div>

          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ebf5" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={axis} interval={0} />
              <YAxis tickLine={false} axisLine={false} tick={axis} tickFormatter={(v: number) => `$${v}`} />
              <Tooltip
                cursor={{ fill: '#eff6ff' }}
                contentStyle={tooltipStyle}
                formatter={(v, key, item) => [
                  formatMoney(Number(v)),
                  key === 'previous' ? `Anterior (${(item.payload as { previousName: string }).previousName})` : 'Actual',
                ]}
              />
              <Legend formatter={(v: string) => (v === 'previous' ? 'Periodo anterior' : 'Periodo actual')} />
              <Bar dataKey="previous" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Bar dataKey="current" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </>
      ) : null}
    </ChartCard>
  );
}
