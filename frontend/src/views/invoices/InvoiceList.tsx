import { useEffect, useState } from 'react';
import { Receipt, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import { groupsApi } from '../../api/groupsApi';
import { invoicesApi } from '../../api/invoicesApi';
import { ApiError } from '../../api/httpClient';
import { useDebounce } from '../../hooks/useDebounce';
import { useResource } from '../../hooks/useResource';
import { daysToDue, invoiceCode, invoiceStatusInfo } from '../../config/invoices';
import { orderCode } from '../../config/workOrders';
import { formatDate, formatMoney } from '../../utils/format';
import type { Invoice, InvoiceKind, InvoicePage, InvoiceStats, InvoiceStatus } from '../../types/invoice';
import { InvoiceDetailModal } from './InvoiceDetailModal';

const PAGE_SIZE = 20;

interface Props {
  mine?: boolean;                       // true: "Mis facturas" (solo las de mis grupos, solo lectura)
  onStats?: (s: InvoiceStats) => void;  // para que la pantalla de arriba muestre sus tarjetas
  refreshKey?: number;
}

export function InvoiceList({ mine = false, onStats, refreshKey = 0 }: Props) {
  const groups = useResource(groupsApi.list);

  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 350);
  const [kind, setKind] = useState<InvoiceKind>('customer');
  const [status, setStatus] = useState<'' | InvoiceStatus>('');
  const [groupId, setGroupId] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<InvoicePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Invoice | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const fetcher = mine ? invoicesApi.mine : invoicesApi.list;
    fetcher({
      q: debounced || undefined, kind, status: status || undefined,
      groupId: groupId || undefined, page, pageSize: PAGE_SIZE,
    })
      .then((r) => { if (!cancelled) { setData(r); onStats?.(r.stats); } })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // onStats viene del padre y cambia en cada render: no debe disparar otra carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, debounced, kind, status, groupId, page, reload, refreshKey]);

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  const s = data?.stats;

  const customerTotal = s ? s.pending + s.overdue + s.paid : undefined;
  const materialsTotal = s ? s.materials_pending + s.materials_assigned : undefined;

  const chips: { value: '' | InvoiceStatus; label: string; count?: number }[] =
    kind === 'customer'
      ? [
          { value: '', label: 'Todas', count: customerTotal },
          { value: 'pending', label: 'Pendientes', count: s?.pending },
          { value: 'overdue', label: 'Vencidas', count: s?.overdue },
          { value: 'paid', label: 'Pagadas', count: s?.paid },
        ]
      : [
          { value: '', label: 'Todas', count: materialsTotal },
          { value: 'pending', label: 'Pendientes', count: s?.materials_pending },
          { value: 'assigned', label: 'Asignadas', count: s?.materials_assigned },
        ];

  const changeTab = (k: InvoiceKind) => { setKind(k); setStatus(''); setPage(1); };

  return (
    <>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={kind === 'customer'} className={`tabs__item ${kind === 'customer' ? 'active' : ''}`} onClick={() => changeTab('customer')}>
          Facturas de cliente{customerTotal !== undefined && ` (${customerTotal})`}
        </button>
        <button role="tab" aria-selected={kind === 'materials'} className={`tabs__item ${kind === 'materials' ? 'active' : ''}`} onClick={() => changeTab('materials')}>
          Materiales y horas{materialsTotal !== undefined && ` (${materialsTotal})`}
        </button>
      </div>

    <section className="panel">
      <div className="status-chips">
        {chips.map((c) => (
          <button key={c.label} className={`status-chip ${status === c.value ? 'active' : ''}`} onClick={() => resetPage(setStatus)(c.value)}>
            {c.label}<b>{c.count ?? '–'}</b>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="toolbar__search">
          <Search size={16} />
          <input placeholder="Buscar por factura, orden o propiedad" value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} />
        </div>
        {!mine && (
          <select value={groupId} onChange={(e) => resetPage(setGroupId)(e.target.value)}>
            <option value="">Todos los grupos</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
      </div>

      {error && <div className="alert alert--error">{error}</div>}

      {loading && !data ? (
        <div className="skeleton" style={{ height: 260 }} />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No hay facturas"
          text={mine ? 'Aquí verás las facturas de tu grupo.' : 'Las facturas se crean solas cuando se finaliza una orden de reparación.'}
        />
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Factura</th><th>Orden / propiedad</th><th>Monto</th><th>{kind === 'customer' ? 'Vence' : 'Grupo asignado'}</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {data?.items.map((i) => {
                  const st = invoiceStatusInfo[i.status];
                  const days = i.kind === 'customer' && i.status !== 'paid' ? daysToDue(i.due_date) : null;
                  return (
                    <tr key={i.id} className="row-click" onClick={() => setSelected(i)} style={{ cursor: 'pointer' }}>
                      <td><span className="cell-main" style={{ color: 'var(--blue-700)' }}>{invoiceCode(i.number)}</span></td>
                      <td>
                        <div>{orderCode(i.order_number)} · {i.order_name}</div>
                        <div className="cell-sub">{i.place ?? '—'}{i.kind === 'materials' && ` · ${i.hours ?? '—'} h · cash`}</div>
                      </td>
                      <td>{i.amount === null ? <Badge tone="warning">Precio pendiente</Badge> : <b>{formatMoney(i.amount)}</b>}</td>
                      <td>
                        {i.kind === 'customer' ? (
                          <>
                            <div>{i.due_date ? formatDate(i.due_date) : '—'}</div>
                            {days !== null && (
                              <div className="cell-sub" style={days < 0 ? { color: 'var(--danger)' } : undefined}>
                                {days < 0 ? `Venció hace ${-days} d` : `Faltan ${days} d`}
                              </div>
                            )}
                          </>
                        ) : (
                          i.group_name ?? <span className="cell-sub">Sin asignar</span>
                        )}
                      </td>
                      <td><Badge tone={st.tone}>{st.label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
        </div>
      )}

      {selected && (
        <InvoiceDetailModal
          invoice={selected}
          canManage={!mine}
          onClose={() => setSelected(null)}
          onChanged={() => setReload((n) => n + 1)}
        />
      )}
    </section>
    </>
  );
}
