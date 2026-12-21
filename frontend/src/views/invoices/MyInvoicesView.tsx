import { useState } from 'react';
import { CheckCircle2, Clock, HandCoins } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatCard } from '../../components/StatCard';
import { formatMoney } from '../../utils/format';
import type { InvoiceStats } from '../../types/invoice';
import { InvoiceList } from './InvoiceList';

// Facturas de los grupos donde participa el usuario: solo lectura
export default function MyInvoicesView() {
  const [stats, setStats] = useState<InvoiceStats | null>(null);

  return (
    <>
      <PageHeader title="Mis facturas" subtitle="Facturas de tu grupo de trabajo" crumbs={[{ label: 'Mis facturas' }]} />

      <div className="stats-grid" data-count={3}>
        <StatCard label="Facturas de materiales asignadas" value={stats?.materials_assigned ?? 0} icon={HandCoins} tone="blue" hint={formatMoney(stats?.assigned_amount ?? 0)} />
        <StatCard label="Facturas por cobrar" value={(stats?.pending ?? 0) + (stats?.overdue ?? 0)} icon={Clock} tone="amber" />
        <StatCard label="Facturas pagadas" value={stats?.paid ?? 0} icon={CheckCircle2} tone="green" />
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <InvoiceList mine onStats={setStats} />
      </div>
    </>
  );
}
