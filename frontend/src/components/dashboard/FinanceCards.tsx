import { useEffect, useState } from 'react';
import { AlertTriangle, CircleDollarSign, Clock, HandCoins } from 'lucide-react';
import { StatCard } from '../StatCard';
import { invoicesApi } from '../../api/invoicesApi';
import { formatMoney } from '../../utils/format';
import type { InvoiceStats, SalesReport } from '../../types/invoice';

// Tarjetas de ganancias (solo admin). Se actualizan al marcar facturas como pagadas.
export function FinanceCards() {
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [month, setMonth] = useState<SalesReport | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([invoicesApi.summary(), invoicesApi.sales('month')])
      .then(([s, m]) => { if (!cancelled) { setStats(s.stats); setMonth(m); } })
      .catch(() => undefined); // si falla, simplemente no se muestran: el resto del dashboard sigue
    return () => { cancelled = true; };
  }, []);

  if (!stats || !month) return null;

  // Último punto = mes actual; el anterior = mes pasado
  const thisMonth = month.current[month.current.length - 1]?.total ?? 0;
  const lastMonth = month.current[month.current.length - 2]?.total ?? 0;
  const pct = lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : null;

  return (
    <div className="stats-grid" data-count={4} style={{ marginTop: '1.25rem' }}>
      <StatCard
        label="Ganancias del mes" value={formatMoney(thisMonth)} icon={CircleDollarSign} tone="green" to="/facturas"
        trend={pct === null ? undefined : { label: `${pct >= 0 ? '+' : ''}${pct.toFixed(0)}% vs mes anterior`, direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat' }}
        hint="Facturas de cliente pagadas"
      />
      <StatCard label="Total cobrado" value={formatMoney(stats.paid_amount)} icon={HandCoins} tone="blue" to="/facturas" hint={`${stats.paid} facturas pagadas`} />
      <StatCard label="Por cobrar" value={formatMoney(stats.pending_amount)} icon={Clock} tone="amber" to="/facturas" hint={`${stats.pending} dentro de los 90 días`} />
      <StatCard
        label="Vencido" value={formatMoney(stats.overdue_amount)} icon={AlertTriangle} tone="red" to="/facturas"
        hint={`${stats.overdue} con más de 90 días`}
      />
    </div>
  );
}
