import { useAuth } from '../../hooks/useAuth';
import { StatCard } from '../../components/StatCard';
import { PageHeader } from '../../components/ui/PageHeader';

export default function DashboardView() {
  const { user } = useAuth();
  const canSeeFinance = user?.role === 'admin';

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Resumen general de tu operación" />

      <div className="stats-grid">
        <StatCard label="Órdenes abiertas" value={0} />
        <StatCard label="Productos con stock bajo" value={0} />
        <StatCard label="Camiones activos" value={7} />
        {canSeeFinance && <StatCard label="Facturas pendientes" value={0} />}
        {canSeeFinance && <StatCard label="Ganancias del mes" value="$0.00" />}
      </div>

      <section className="panel">
        <h3>Ventas totales</h3>
        <p>Aquí irá la gráfica con filtros por día, mes y año (Fase 6).</p>
      </section>
    </>
  );
}