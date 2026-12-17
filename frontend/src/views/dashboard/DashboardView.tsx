import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Boxes, ClipboardCheck, ImageOff, PackageX, TrendingUp, Truck, Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { dashboardApi } from '../../api/dashboardApi';
import { StatCard } from '../../components/StatCard';
import { ChartCard } from '../../components/ui/ChartCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { formatMoney } from '../../utils/format';

const axis = { fontSize: 12, fill: '#64748b' };
const tooltipStyle = { borderRadius: 12, border: '1px solid #e6ebf5', boxShadow: '0 12px 30px -12px rgba(15,23,42,.25)' };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export default function DashboardView() {
  const { user } = useAuth();
  const { data, loading, error } = useResource(dashboardApi.summary);
  const isAdmin = user?.role === 'admin';
  const isTruckOwner = user?.role === 'truck_owner';

  const firstName = user?.name.split(' ')[0] ?? '';
  const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const k = data?.kpis;
  const attentionCount = k ? k.low_stock + k.out_of_stock : 0;

  const normal = k ? Math.max(0, k.products - k.low_stock - k.out_of_stock) : 0;
  const pie = k
    ? [
        { name: 'Normal', value: normal, color: '#10b981' },
        { name: 'Stock bajo', value: k.low_stock, color: '#f59e0b' },
        { name: 'Agotado', value: k.out_of_stock, color: '#ef4444' },
      ]
    : [];

  const value = Number(k?.inventory_value ?? 0);
  const profit = Number(k?.potential_profit ?? 0);
  const margin = value > 0 ? (profit / value) * 100 : 0;

  return (
    <>
      <section className="hero">
        <div>
          <div className="hero__date">{today}</div>
          <h1>{greeting()}, {firstName}</h1>
          <p>
            {!k
              ? 'Cargando el resumen de tu operación...'
              : attentionCount === 0
                ? 'Todo en orden: tu inventario está al día.'
                : `Tienes ${attentionCount} producto${attentionCount === 1 ? '' : 's'} que necesitan reposición.`}
          </p>
        </div>
        <div className="hero__actions">
          <Link className="btn btn--light" to="/inventario">Ver inventario</Link>
          <Link className="btn btn--glass" to="/bodega">Bodega y camiones</Link>
        </div>
      </section>

      {error && <div className="alert alert--error" style={{ marginTop: '1.25rem' }}>{error}</div>}

      <div className="stats-grid" data-count={isAdmin ? 6 : 4}>
        {loading && !k && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 150, borderRadius: 18 }} />)}

        {k && (
          <>
            <StatCard
              label="Productos activos" value={k.products} icon={Boxes} tone="blue" to="/inventario"
              trend={{ label: `+${k.new_products_30d} en 30 días`, direction: k.new_products_30d > 0 ? 'up' : 'flat' }}
            />
            <StatCard
              label="Stock bajo" value={k.low_stock} icon={AlertTriangle} tone="amber" to="/inventario?stock=low"
              trend={{ label: k.low_stock > 0 ? 'Requiere acción' : 'Sin alertas', direction: k.low_stock > 0 ? 'down' : 'flat' }}
              hint="Por debajo del mínimo configurado"
            />
            <StatCard
              label="Agotados" value={k.out_of_stock} icon={PackageX} tone="red" to="/inventario?stock=out"
              trend={{ label: k.out_of_stock > 0 ? 'Sin existencias' : 'Sin alertas', direction: k.out_of_stock > 0 ? 'down' : 'flat' }}
            />
            {isAdmin && (
              <StatCard
                label="Valor del inventario" value={formatMoney(k.inventory_value)} icon={Wallet} tone="violet"
                hint="Costo con taxes de lo que hay en bodega"
              />
            )}
            {isAdmin && (
              <StatCard
                label="Utilidad potencial" value={formatMoney(k.potential_profit)} icon={TrendingUp} tone="green"
                trend={{ label: `${margin.toFixed(1)}% sobre el costo`, direction: 'up' }}
                hint="Si se vende todo el stock actual"
              />
            )}
            {!isTruckOwner && (
              <StatCard label="Precios en revisión" value={k.pending_review ?? 0} icon={ClipboardCheck} tone="violet" to="/inventario" hint="Productos mayores a $1,500" />
            )}
            {isTruckOwner && <StatCard label="Camiones" value={k.trucks} icon={Truck} tone="blue" to="/bodega" />}
          </>
        )}
      </div>

      <div className="dash-grid">
        <ChartCard title="Stock por categoría" subtitle="Unidades disponibles en bodega (top 8)">
          {!data ? (
            <div className="skeleton" style={{ height: 260 }} />
          ) : data.by_category.length === 0 ? (
            <EmptyState icon={Boxes} title="Aún no hay datos" text="Crea categorías y productos para ver esta gráfica." />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.by_category} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="barBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#1d4ed8" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ebf5" />
                <XAxis
                  dataKey="name" tickLine={false} axisLine={false} tick={axis} interval={0}
                  tickFormatter={(v: string) => (v.length > 10 ? `${v.slice(0, 9)}…` : v)}
                />
                <YAxis tickLine={false} axisLine={false} tick={axis} allowDecimals={false} />
                <Tooltip cursor={{ fill: '#eff6ff' }} contentStyle={tooltipStyle} formatter={(v) => [String(v), 'Unidades']} />
                <Bar dataKey="units" fill="url(#barBlue)" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Estado del inventario" subtitle="Distribución de productos">
          {!k ? (
            <div className="skeleton" style={{ height: 260 }} />
          ) : k.products === 0 ? (
            <EmptyState icon={Boxes} title="Sin productos" />
          ) : (
            <>
              <div className="donut">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pie} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">
                      {pie.map((s) => <Cell key={s.name} fill={s.color} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut__center"><strong>{k.products}</strong><span>productos</span></div>
              </div>
              <ul className="legend">
                {pie.map((s) => (
                  <li key={s.name}>
                    <i style={{ background: s.color }} />{s.name}
                    <b>{s.value}</b>
                    <small>{k.products ? Math.round((s.value / k.products) * 100) : 0}%</small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </ChartCard>
      </div>

      {isAdmin && (
        <ChartCard title="Ventas totales" subtitle="Comparativo por día, mes y año">
          <EmptyState
            icon={TrendingUp}
            title="Disponible con las facturas"
            text="Cuando existan órdenes y facturas pagadas, aquí verás la gráfica de ventas con filtros y comparación."
          />
        </ChartCard>
      )}

      <section className="panel">
        <div className="panel__head">
          <div>
            <h3 className="panel__title">Requieren atención <Badge tone="warning">{attentionCount}</Badge></h3>
            <p className="panel__subtitle">Productos agotados o por debajo del mínimo</p>
          </div>
          <Link className="link-action" to="/inventario?stock=low">Ver todo <ArrowRight size={15} /></Link>
        </div>

        {!data ? (
          <div className="skeleton" style={{ height: 160 }} />
        ) : data.attention.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="Todo en orden" text="Ningún producto está por debajo de su mínimo." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Producto</th><th>Categoría</th><th>Stock</th><th>Mínimo</th><th>Estado</th><th className="th-actions">Acción</th></tr>
              </thead>
              <tbody>
                {data.attention.map((a) => (
                  <tr key={a.id} className={a.stock_status === 'out' ? 'row--danger' : ''}>
                    <td>
                      <div className="product-cell">
                        {a.image_url
                          ? <img className="thumb" src={a.image_url} alt="" loading="lazy" />
                          : <span className="thumb thumb--empty"><ImageOff size={18} /></span>}
                        <div><div className="cell-main">{a.name}</div><div className="cell-sub">{a.code}</div></div>
                      </div>
                    </td>
                    <td>{a.category_name}</td>
                    <td className="cell-main" style={{ color: a.stock === 0 ? 'var(--danger)' : 'var(--warning)' }}>{a.stock}</td>
                    <td>{a.min_stock ?? '—'}</td>
                    <td>
                      <Badge tone={a.stock_status === 'out' ? 'danger' : 'warning'}>
                        {a.stock_status === 'out' ? 'Agotado' : 'Stock bajo'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link className="link-action" to={`/inventario?q=${encodeURIComponent(a.code)}`}>Ver <ArrowRight size={14} /></Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}