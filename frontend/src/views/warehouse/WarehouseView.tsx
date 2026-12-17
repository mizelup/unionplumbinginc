import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, PackageOpen, Truck as TruckIcon, Warehouse } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../../components/ui/PageHeader';
import { ChartCard } from '../../components/ui/ChartCard';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/StatCard';
import { trucksApi } from '../../api/trucksApi';
import { useResource } from '../../hooks/useResource';
import { useAuth } from '../../hooks/useAuth';

const axis = { fontSize: 12, fill: '#64748b' };

export default function WarehouseView() {
  const { user } = useAuth();
  const { data, loading, error } = useResource(trucksApi.overview);

  const trucks = data?.trucks ?? [];
  const unitsInTrucks = trucks.reduce((sum, t) => sum + t.unit_count, 0);
  const chart = trucks.map((t) => ({ name: `#${t.number}`, units: t.unit_count }));

  return (
    <>
      <PageHeader
        title="Bodega y camiones"
        subtitle="Inventario en bodega y material que lleva cada camión"
        crumbs={[{ label: 'Bodega y camiones' }]}
      />

      {error && <div className="alert alert--error" style={{ marginTop: '1rem' }}>{error}</div>}

      <div className="stats-grid">
        {loading && !data && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 18 }} />)}
        {data && (
          <>
            <StatCard label="Productos en bodega" value={data.warehouse.products} icon={Warehouse} tone="blue" to="/inventario" />
            <StatCard label="Unidades en bodega" value={data.warehouse.units} icon={Boxes} tone="violet" />
            <StatCard label="Unidades en camiones" value={unitsInTrucks} icon={PackageOpen} tone="green" />
            <StatCard label="Camiones activos" value={trucks.filter((t) => t.is_active).length} icon={TruckIcon} tone="amber" />
          </>
        )}
      </div>

      {data && (
        <ChartCard title="Unidades por camión" subtitle="Material cargado actualmente en cada camión">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="truckBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ebf5" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={axis} />
              <YAxis tickLine={false} axisLine={false} tick={axis} allowDecimals={false} />
              <Tooltip
                cursor={{ fill: '#eff6ff' }}
                contentStyle={{ borderRadius: 12, border: '1px solid #e6ebf5' }}
                formatter={(v) => [String(v), 'Unidades']}
              />
              <Bar dataKey="units" fill="url(#truckBar)" radius={[8, 8, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      <div className="truck-grid">
        {trucks.map((t) => (
          <Link key={t.id} to={`/bodega/camiones/${t.id}`} className="truck-card">
            <div className="truck-card__head">
              <span className="truck-card__icon"><TruckIcon size={22} /></span>
              <div>
                <strong>Camión {t.number}</strong>
                <small>{t.owners.length ? t.owners.map((o) => o.name).join(', ') : 'Sin encargado'}</small>
              </div>
              {user?.role === 'truck_owner' && t.can_edit && <Badge tone="info">Tu camión</Badge>}
            </div>
            <div className="truck-card__stats">
              <div><strong>{t.item_count}</strong><span>materiales</span></div>
              <div><strong>{t.unit_count}</strong><span>unidades</span></div>
            </div>
            <span className="truck-card__cta">Ver detalle <ArrowRight size={15} /></span>
          </Link>
        ))}
      </div>
    </>
  );
}