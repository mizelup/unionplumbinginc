import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { machinesApi } from '../../api/machinesApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { orderCode } from '../../config/workOrders';
import { machineStatusLabels, type Machine, type MachineEffectiveStatus, type MachinePage } from '../../types/machine';
import '../../styles/machinery.css';
import { MachineFormModal } from './MachineFormModal';

const PAGE_SIZE = 25;

export function MachineryView() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canEdit = isAdmin || user?.role === 'warehouse';

  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 350);
  const [status, setStatus] = useState<'' | MachineEffectiveStatus>('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<MachinePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formFor, setFormFor] = useState<Machine | 'new' | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Machine | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    machinesApi
      .list({ q: debounced || undefined, status: status || undefined, page, pageSize: PAGE_SIZE })
      .then((r) => { if (!cancelled) setData(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debounced, status, page, version]);

  const reload = () => setVersion((v) => v + 1);

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    setBusy(true);
    try {
      await machinesApi.archive(archiveTarget.id);
      setNotice({ tone: 'success', text: 'Máquina archivada.' });
      reload();
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof ApiError ? err.message : 'Error inesperado' });
    } finally {
      setBusy(false);
      setArchiveTarget(null);
    }
  };

  const items = data?.items ?? [];

  return (
    <>
      <section className="panel">
        {notice && <div className={`alert alert--${notice.tone === 'success' ? 'success' : 'error'}`}>{notice.text}</div>}
        {error && <div className="alert alert--error">{error}</div>}

        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={16} />
            <input placeholder="Buscar por código, nombre o serie" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select value={status} onChange={(e) => { setStatus(e.target.value as '' | MachineEffectiveStatus); setPage(1); }}>
            <option value="">Todos los estados</option>
            <option value="available">Disponible</option>
            <option value="in_use">En uso</option>
            <option value="maintenance">Mantenimiento</option>
          </select>
          {canEdit && (
            <button className="btn btn--primary" style={{ marginLeft: 'auto' }} onClick={() => setFormFor('new')}>
              <Plus size={16} /> Nueva máquina
            </button>
          )}
        </div>

        {loading && !data ? <p className="center">Cargando...</p> : (
          <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Máquina</th><th>Serie</th><th>Estado</th><th>Orden actual</th><th>Notas</th>
                    {canEdit && <th className="th-actions">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && <tr><td colSpan={canEdit ? 6 : 5} className="empty">No hay maquinaria que coincida.</td></tr>}
                  {items.map((m) => {
                    const st = machineStatusLabels[m.effective_status];
                    return (
                      <tr key={m.id}>
                        <td><div className="cell-main">{m.name}</div><div className="cell-sub">{m.code}</div></td>
                        <td>{m.serial ?? '—'}</td>
                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td>
                          {m.current_order_id && m.current_order_number
                            ? <Link to={`/work-orders/${m.current_order_id}`}>{orderCode(m.current_order_number)}</Link>
                            : '—'}
                        </td>
                        <td className="cell-sub">{m.notes ?? '—'}</td>
                        {canEdit && (
                          <td>
                            <div className="row-actions">
                              <button className="icon-btn" title="Editar" aria-label={`Editar ${m.name}`} onClick={() => setFormFor(m)}><Pencil size={15} /></button>
                              {isAdmin && (
                                <button className="icon-btn" title="Archivar" aria-label={`Archivar ${m.name}`} onClick={() => setArchiveTarget(m)}><Trash2 size={15} /></button>
                              )}
                            </div>
                          </td>
                        )}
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

      {formFor && (
        <MachineFormModal
          machine={formFor === 'new' ? undefined : formFor}
          onClose={() => setFormFor(null)}
          onSaved={(created) => { setFormFor(null); reload(); setNotice({ tone: 'success', text: created ? 'Máquina creada.' : 'Máquina actualizada.' }); }}
        />
      )}
      {archiveTarget && (
        <ConfirmDialog
          title="Archivar máquina"
          message={`"${archiveTarget.name}" (${archiveTarget.code}) dejará de aparecer. Si está en órdenes sin finalizar no se podrá archivar.`}
          confirmLabel="Archivar" danger busy={busy}
          onConfirm={confirmArchive} onCancel={() => setArchiveTarget(null)}
        />
      )}
    </>
  );
}
