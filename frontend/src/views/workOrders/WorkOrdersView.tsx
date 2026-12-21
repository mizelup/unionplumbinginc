import { routeText } from '../../utils/routePlan';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Plus, Search, Siren } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { groupsApi } from '../../api/groupsApi';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { useResource } from '../../hooks/useResource';
import { formatDate } from '../../utils/format';
import { kindLabels, markInfo, orderCode, serviceTypeLabels, statusInfo } from '../../config/workOrders';
import type { OrderMark, OrderStatus, ServiceType, WorkOrderPage } from '../../types/workOrder';


const PAGE_SIZE = 25;
type StatusFilter = '' | OrderStatus | 'unscheduled' | 'awaiting';

export default function WorkOrdersView() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'warehouse';
  const groups = useResource(groupsApi.list);

  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 350);
  const [status, setStatus] = useState<StatusFilter>('');
  const [groupId, setGroupId] = useState('');
  const [serviceType, setServiceType] = useState<'' | ServiceType>('');
  const [mark, setMark] = useState<'' | OrderMark>('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<WorkOrderPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    workOrdersApi
      .list({
        q: debounced || undefined, status: status || undefined, groupId: groupId || undefined,
        serviceType: serviceType || undefined, mark: mark || undefined, page, pageSize: PAGE_SIZE,
      })
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced, status, groupId, serviceType, mark, page]);

  const s = data?.stats;
  const chips: { value: StatusFilter; label: string; count?: number }[] = [
    { value: '', label: 'Todas', count: s?.total },
    { value: 'unscheduled', label: 'Pendientes de agendar', count: s?.unscheduled },
    { value: 'awaiting', label: 'Esperando cliente', count: s?.awaiting },
    { value: 'pending', label: 'Pendiente', count: s?.pending },
    { value: 'in_truck', label: 'En camión', count: s?.in_truck },
    { value: 'en_route', label: 'En camino', count: s?.en_route },
    { value: 'in_progress', label: 'En progreso', count: s?.in_progress },
    { value: 'finished', label: 'Finalizadas', count: s?.finished },
  ];

  const reset = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };

  return (
    <>
      <PageHeader
        title="Work Orders"
        subtitle="Órdenes de trabajo, asignación y seguimiento"
        crumbs={[{ label: 'Work Orders' }]}
        actions={canEdit && <Link className="btn btn--primary" to="/work-orders/nueva"><Plus size={16} /> Nueva orden</Link>}
      />

      <section className="panel">
        <div className="status-chips">
          {chips.map((c) => (
            <button key={c.label} className={`status-chip ${status === c.value ? 'active' : ''}`} onClick={() => reset(setStatus)(c.value)}>
              {c.label}<b>{c.count ?? '–'}</b>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={16} />
            <input placeholder="Buscar por orden, nombre o propiedad" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
          </div>
          <select value={groupId} onChange={(e) => reset(setGroupId)(e.target.value)}>
            <option value="">Todos los grupos</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <select value={serviceType} onChange={(e) => reset(setServiceType)(e.target.value as '' | ServiceType)}>
            <option value="">Todos los servicios</option>
            {(Object.keys(serviceTypeLabels) as ServiceType[]).map((t) => <option key={t} value={t}>{serviceTypeLabels[t]}</option>)}
          </select>
          <select value={mark} onChange={(e) => reset(setMark)(e.target.value as '' | OrderMark)}>
            <option value="">Todas las marcas</option>
            {(Object.keys(markInfo) as OrderMark[]).map((m) => <option key={m} value={m}>{markInfo[m].label}</option>)}
          </select>
        </div>

        {error && <div className="alert alert--error">{error}</div>}

        {loading && !data ? (
          <div className="skeleton" style={{ height: 260 }} />
        ) : data && data.items.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No hay órdenes" text="Crea una nueva orden o ajusta los filtros." />
        ) : (
          <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Orden</th><th>Propiedad</th><th>Fecha</th><th>Grupo</th><th>Estado</th><th>Marcas</th></tr>
                </thead>
                <tbody>
                  {data?.items.map((o) => {
                    const st = statusInfo[o.status];
                    return (
                      <tr key={o.id}>
                        <td>
                          <Link to={`/work-orders/${o.id}`} className="cell-main" style={{ textDecoration: 'none', color: 'var(--blue-700)' }}>
                            {orderCode(o.number)} · {o.name}
                          </Link>
                          <div className="cell-sub">
                            {serviceTypeLabels[o.service_type]} · {kindLabels[o.order_kind]}

                          {(o.property_emergency || o.union_emergency) && <Siren size={13} style={{ marginLeft: 6, verticalAlign: -2, color: 'var(--danger)' }} />}
                          </div>
                          {o.has_overlap && <div style={{ marginTop: 4 }}><Badge tone="warning">Material repetido</Badge></div>}
                        </td>
                        <td>
                          <div>{o.service_mode === 'normal' ? (o.property_name ?? o.contact_name ?? '—') : o.sub_company}</div>
                          <div className="cell-sub">{o.service_mode === 'normal' ? (o.customer_address ?? '') : 'Subcontratación'}</div>
                        </td>
                        <td>
                          <div>{formatDate(o.scheduled_date)}</div>
                          <div className="cell-sub">{[o.start_time, routeText(o.route, o.route_plan)].filter(Boolean).join(' · ')}</div>
                        </td>
                        <td>{o.group_name ?? (o.status === 'finished' ? '—' : <Badge tone="warning">Sin agendar</Badge>)}</td>
                        <td>
                          <div className="stack">
                            <Badge tone={st.tone}>{st.label}</Badge>
                            {o.estimate_decision === 'pending' && <Badge tone="warning">Esperando cliente</Badge>}
                            {o.estimate_decision === 'accepted' && <Badge tone="success">Aceptado</Badge>}
                          </div>
                        </td>
                        <td>
                          <div className="stack">
                            {o.marks.length ? o.marks.map((m) => <Badge key={m} tone={markInfo[m].tone}>{markInfo[m].label}</Badge>) : '—'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
          </div>
        )}
      </section>
    </>
  );
}