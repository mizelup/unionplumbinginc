import { useEffect, useState } from 'react';
import { Ban, ClipboardList, Pencil, Plus, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatCard } from '../../components/StatCard';
import { customersApi } from '../../api/customersApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import type { Customer, CustomerPage } from '../../types/customer';
import { CustomerFormModal } from './CustomerFormModal';
import { BanModal } from './BanModal';

const PAGE_SIZE = 25;
const labelOf = (c: Customer) => c.property_name ?? c.contact_name ?? 'Sin nombre';

export default function CustomersView() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canEdit = isAdmin || user?.role === 'warehouse';

  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 350);
  const [status, setStatus] = useState<'' | 'active' | 'banned'>('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  const [data, setData] = useState<CustomerPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [formFor, setFormFor] = useState<Customer | 'new' | null>(null);
  const [banFor, setBanFor] = useState<Customer | null>(null);
  const [unbanFor, setUnbanFor] = useState<Customer | null>(null);
  const [archiveFor, setArchiveFor] = useState<Customer | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    customersApi
      .list({ q: debounced || undefined, status: status || undefined, page, pageSize: PAGE_SIZE })
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced, status, page, version]);

  const reload = () => setVersion((v) => v + 1);

  const run = async (action: () => Promise<unknown>, okText: string, close: () => void) => {
    setBusy(true);
    try {
      await action();
      setNotice({ tone: 'success', text: okText });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof ApiError ? err.message : 'Error inesperado' });
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Propiedades y clientes de la empresa"
        crumbs={[{ label: 'Customers' }]}
        actions={canEdit && (
          <button className="btn btn--primary" onClick={() => setFormFor('new')}>
            <Plus size={16} /> Nuevo cliente
          </button>
        )}
      />

      <div className="stats-grid">
        <StatCard label="Clientes" value={data?.stats.total ?? '—'} icon={Users} tone="blue" />
        <StatCard
          label="Vetados" value={data?.stats.banned ?? '—'} icon={Ban} tone="red"
          trend={data && data.stats.banned > 0 ? { label: 'Por falta de pago', direction: 'down' } : undefined}
        />
        <StatCard label="Órdenes abiertas" value={data?.stats.open_orders ?? '—'} icon={ClipboardList} tone="amber"  />
      </div>

      <section className="panel">
        {notice && <div className={`alert alert--${notice.tone === 'success' ? 'success' : 'error'}`}>{notice.text}</div>}
        {error && <div className="alert alert--error">{error}</div>}

        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={16} />
            <input
              placeholder="Buscar por nombre, teléfono, correo o dirección"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select value={status} onChange={(e) => { setStatus(e.target.value as '' | 'active' | 'banned'); setPage(1); }}>
            <option value="">Todos</option>
            <option value="active">Activos</option>
            <option value="banned">Vetados</option>
          </select>
        </div>

        {loading && !data ? (
          <div className="skeleton" style={{ height: 260 }} />
        ) : data && data.items.length === 0 ? (
          <EmptyState icon={Users} title="No hay clientes" text="Agrega tu primer cliente o ajusta los filtros." />
        ) : (
          <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Propiedad</th><th>Contacto</th><th>Dirección</th><th>Órdenes</th><th>Estado</th>
                    {canEdit && <th className="th-actions">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {data?.items.map((c) => (
                    <tr key={c.id} className={c.is_banned ? 'row--danger' : ''}>
                      <td>
                        <div className="product-cell">
                          <span className="avatar">{labelOf(c).charAt(0)}</span>
                          <div>
                            <div className="cell-main">{labelOf(c)}</div>
                            {c.property_name && c.contact_name && <div className="cell-sub">{c.contact_name}</div>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>{c.phone ?? '—'}</div>
                        <div className="cell-sub">{c.email ?? ''}</div>
                      </td>
                      <td>
                        <div>{c.address ?? '—'}</div>
                        {c.door_number && <div className="cell-sub">Puerta {c.door_number}</div>}
                      </td>
                      <td>
                        <div className="cell-main">{c.orders_total}</div>
                        <div className="cell-sub">{c.orders_open} abiertas</div>
                      </td>
                      <td>
                        {c.is_banned ? (
                          <div title={c.ban_reason ?? ''}>
                            <Badge tone="danger">Vetado</Badge>
                            {c.ban_reason && <div className="cell-sub" style={{ marginTop: 4 }}>{c.ban_reason}</div>}
                          </div>
                        ) : (
                          <Badge tone="success">Activo</Badge>
                        )}
                      </td>
                      {canEdit && (
                        <td>
                          <div className="row-actions">
                            <button className="icon-btn" title="Editar" aria-label="Editar" onClick={() => setFormFor(c)}>
                              <Pencil size={15} />
                            </button>
                            {isAdmin && (c.is_banned ? (
                              <button className="icon-btn" title="Levantar veto" aria-label="Levantar veto" onClick={() => setUnbanFor(c)}>
                                <ShieldCheck size={15} />
                              </button>
                            ) : (
                              <button className="icon-btn" title="Vetar" aria-label="Vetar" onClick={() => setBanFor(c)}>
                                <Ban size={15} />
                              </button>
                            ))}
                            {isAdmin && (
                              <button className="icon-btn" title="Archivar" aria-label="Archivar" onClick={() => setArchiveFor(c)}>
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
          </div>
        )}
      </section>

      {formFor && (
        <CustomerFormModal
          customer={formFor === 'new' ? undefined : formFor}
          onClose={() => setFormFor(null)}
          onSaved={(created) => {
            setFormFor(null);
            setNotice({ tone: 'success', text: created ? 'Cliente creado.' : 'Cliente actualizado.' });
            reload();
          }}
        />
      )}

      {banFor && (
        <BanModal
          customer={banFor}
          name={labelOf(banFor)}
          onClose={() => setBanFor(null)}
          onDone={() => { setBanFor(null); setNotice({ tone: 'success', text: 'Propiedad vetada.' }); reload(); }}
        />
      )}

      {unbanFor && (
        <ConfirmDialog
          title="Levantar veto"
          message={`"${labelOf(unbanFor)}" podrá volver a recibir servicios.`}
          confirmLabel="Levantar veto"
          busy={busy}
          onConfirm={() => run(() => customersApi.unban(unbanFor.id), 'Veto levantado.', () => setUnbanFor(null))}
          onCancel={() => setUnbanFor(null)}
        />
      )}

      {archiveFor && (
        <ConfirmDialog
          title="Archivar cliente"
          message={`"${labelOf(archiveFor)}" dejará de aparecer en la lista. Su historial se conserva.`}
          confirmLabel="Archivar"
          danger
          busy={busy}
          onConfirm={() => run(() => customersApi.remove(archiveFor.id), 'Cliente archivado.', () => setArchiveFor(null))}
          onCancel={() => setArchiveFor(null)}
        />
      )}
    </>
  );
}