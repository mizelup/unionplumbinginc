import { useEffect, useState } from 'react';
import { AlertTriangle, BadgeDollarSign, CheckCircle2, Clock, HandCoins } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../../components/ui/PageHeader';
import { ChartCard } from '../../components/ui/ChartCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatCard } from '../../components/StatCard';
import { invoicesApi } from '../../api/invoicesApi';
import { formatMoney } from '../../utils/format';
import type { InvoiceStats, ProductProfit } from '../../types/invoice';
import { InvoiceList } from './InvoiceList';

const axis = { fontSize: 12, fill: '#64748b' };
const tooltipStyle = { borderRadius: 12, border: '1px solid #e6ebf5', boxShadow: '0 12px 30px -12px rgba(15,23,42,.25)' };

export default function InvoicesView() {
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [products, setProducts] = useState<ProductProfit[]>([]);

  // Ganancia por producto (se refresca cuando cambia la lista: pagar / asignar)
  useEffect(() => {
    let cancelled = false;
    invoicesApi.summary().then((r) => { if (!cancelled) setProducts(r.products); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [stats]);

  return (
    <>
      <PageHeader title="Facturas" subtitle="Cobros a clientes y facturas de materiales y horas" crumbs={[{ label: 'Facturas' }]} />

      <div className="stats-grid" data-count={4}>
        <StatCard label="Cobrado" value={formatMoney(stats?.paid_amount ?? 0)} icon={CheckCircle2} tone="green" hint={`${stats?.paid ?? 0} facturas pagadas`} />
        <StatCard label="Por cobrar" value={formatMoney(stats?.pending_amount ?? 0)} icon={Clock} tone="amber" hint={`${stats?.pending ?? 0} pendientes dentro de plazo`} />
        <StatCard label="Vencido" value={formatMoney(stats?.overdue_amount ?? 0)} icon={AlertTriangle} tone="red" hint={`${stats?.overdue ?? 0} facturas pasaron los 90 días`} />
        <StatCard label="Materiales asignados" value={formatMoney(stats?.assigned_amount ?? 0)} icon={HandCoins} tone="blue" hint={`${stats?.materials_pending ?? 0} por asignar`} />
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <InvoiceList onStats={setStats} />
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <ChartCard title="Ganancia por producto" subtitle="De las facturas de materiales ya asignadas (top 10)">
          {products.length === 0 ? (
            <EmptyState icon={BadgeDollarSign} title="Aún no hay ganancias" text="Aparecerán cuando asignes facturas de materiales a un grupo." />
          ) : (
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={products} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f9" vertical={false} />
                  <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={false} interval={0} tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: number) => `$${v}`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(Number(v))} />
                  <Bar dataKey="profit" name="Ganancia" fill="#2563eb" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>
    </>
  );
}
