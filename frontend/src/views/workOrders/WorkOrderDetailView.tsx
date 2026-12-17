import { useCallback, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ImageOff, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { workOrdersApi } from '../../api/workOrdersApi';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { formatDate } from '../../utils/format';
import {
  kindLabels, markInfo, orderCode, plumbingTypeLabels, serviceTypeLabels, statusInfo, unionEmergencyLabels,
} from '../../config/workOrders';
import type { OrderMark } from '../../types/workOrder';

function KV({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children || '—'}</dd></div>;
}

export default function WorkOrderDetailView() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canEdit = isAdmin || user?.role === 'warehouse';

  const fetcher = useCallback(() => workOrdersApi.get(id), [id]);
  const { data: o, error, reload } = useResource(fetcher);
  const groups = useResource(groupsApi.list);

  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  if (error && !o) return <div className="alert alert--error">{error}</div>;
  if (!o) return <p className="center">Cargando...</p>;

  const run = async (action: () => Promise<unknown>, okText: string) => {
    setActionError('');
    setBusy(true);
    try {
      await action();
      setNotice(okText);
      await reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const toggleMark = (mark: OrderMark) => {
    let next = o.marks.includes(mark) ? o.marks.filter((m) => m !== mark) : [...o.marks, mark];
    if (!o.marks.includes(mark)) {
      if (mark === 'paid') next = next.filter((m) => m !== 'unpaid');
      if (mark === 'unpaid') next = next.filter((m) => m !== 'paid');
    }
    void run(() => workOrdersApi.setMarks(o.id, next), 'Marcas actualizadas.');
  };

  const status = statusInfo[o.status];
  const property = o.service_mode === 'normal'
    ? (o.property_name ?? o.contact_name ?? 'Sin nombre')
    : `${o.sub_company} (subcontratación)`;

  return (
    <>
      <PageHeader
        title={`${orderCode(o.number)} · ${o.name}`}
        crumbs={[{ label: 'Work Orders', to: '/work-orders' }, { label: orderCode(o.number) }]}
        actions={canEdit && (
          <>
            <Link className="btn btn--outline" to={`/work-orders/${o.id}/editar`}><Pencil size={16} /> Editar</Link>
            {isAdmin && <button className="btn btn--outline" onClick={() => setConfirmArchive(true)}><Trash2 size={16} /> Archivar</button>}
          </>
        )}
      />

      {notice && <div className="alert alert--success" style={{ marginTop: '1rem' }}>{notice}</div>}
      {actionError && <div className="alert alert--error" style={{ marginTop: '1rem' }}>{actionError}</div>}

      <div className="stack" style={{ marginTop: '1rem' }}>
        <Badge tone={status.tone}>{status.label}</Badge>
        <Badge tone="info">{kindLabels[o.order_kind]}</Badge>
        {o.service_mode === 'subcontract' && <Badge tone="neutral">Subcontratación</Badge>}
        {o.property_emergency && <Badge tone="danger">Property emergency</Badge>}
        {o.union_emergency && <Badge tone="warning">Union emergency{o.union_emergency_type ? ` · ${unionEmergencyLabels[o.union_emergency_type]}` : ''}</Badge>}
        {!o.group_id && o.status !== 'finished' && <Badge tone="warning">Pendiente de agendar</Badge>}
      </div>

      <div className="detail-grid">
        <div>
          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Servicio</h3>
            <dl className="kv">
              <KV label="Tipo de servicio">
                {serviceTypeLabels[o.service_type]}{o.plumbing_type ? ` · ${plumbingTypeLabels[o.plumbing_type]}` : ''}
              </KV>
              <KV label="Fecha">{formatDate(o.scheduled_date)}{o.start_time ? ` · ${o.start_time}` : ''}</KV>
              <KV label="Ruta">{o.route ? `Ruta ${o.route}` : ''}</KV>
              {o.order_kind === 'estimate' && <KV label="Tipo de trabajo">{o.estimate_work_type}</KV>}
              <KV label="Office order by">{o.office_order_by}</KV>
              <KV label="Union order by">{o.union_order_by}</KV>
              <KV label="Management">{o.management}</KV>
            </dl>
            {o.description && (<><h4 className="pick-title" style={{ marginTop: '1.25rem' }}>Descripción</h4><div className="note-box">{o.description}</div></>)}
          </section>

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>
              {o.service_mode === 'normal' ? 'Propiedad' : 'Subcontratación'}
            </h3>
            <dl className="kv">
              {o.service_mode === 'normal' ? (
                <>
                  <KV label="Propiedad">{property}</KV>
                  <KV label="Encargado">{o.contact_name}</KV>
                  <KV label="Teléfono">{o.customer_phone}</KV>
                  <KV label="Correo">{o.customer_email}</KV>
                  <KV label="Dirección">{o.customer_address}</KV>
                  <KV label="Puerta">{o.door_number}</KV>
                </>
              ) : (
                <>
                  <KV label="Compañía">{o.sub_company}</KV>
                  <KV label="Teléfono">{o.sub_phone}</KV>
                  <KV label="Subcontratación by">{o.sub_by}</KV>
                  <KV label="Dirección">{o.sub_address}</KV>
                </>
              )}
            </dl>
          </section>

          {(o.employee_note || o.company_note) && (
            <section className="panel">
              <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Notas</h3>
              {o.employee_note && (<><h4 className="pick-title">Para el empleado</h4><div className="note-box">{o.employee_note}</div></>)}
              {o.company_note && (<><h4 className="pick-title" style={{ marginTop: '1rem' }}>Para la empresa</h4><div className="note-box">{o.company_note}</div></>)}
            </section>
          )}

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Materiales ({o.materials.length})</h3>
            {o.materials.length === 0 ? <p className="cell-sub">Sin materiales asignados.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Material</th><th>Código</th><th>Cantidad</th><th>En bodega</th></tr></thead>
                  <tbody>
                    {o.materials.map((m) => (
                      <tr key={m.product_id}>
                        <td>
                          <div className="product-cell">
                            {m.image_url ? <img className="thumb" src={m.image_url} alt="" loading="lazy" /> : <span className="thumb thumb--empty"><ImageOff size={18} /></span>}
                            <span className="cell-main">{m.name}</span>
                          </div>
                        </td>
                        <td>{m.code}</td>
                        <td><span className="qty-pill">{m.quantity}</span></td>
                        <td>{m.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Imágenes y videos ({o.files.length})</h3>
            {o.files.length === 0 ? <p className="cell-sub">Sin archivos.</p> : (
              <div className="file-grid">
                {o.files.map((file) => (
                  <div key={file.id} className="file-tile">
                    {!file.url ? <span className="file-tile__icon"><ImageOff size={24} /></span>
                      : file.kind === 'image'
                        ? <a href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt="" loading="lazy" /></a>
                        : <video src={file.url} controls preload="metadata" />}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside>
          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Asignación</h3>
            {canEdit ? (
              <div className="field">
                <label>Grupo de trabajo</label>
                <select
                  value={o.group_id ?? ''} disabled={busy}
                  onChange={(e) => run(() => workOrdersApi.setGroup(o.id, e.target.value || null), 'Grupo actualizado.')}
                >
                  <option value="">Sin asignar</option>
                  {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
            ) : (
              <dl className="kv"><KV label="Grupo de trabajo">{o.group_name}</KV></dl>
            )}
            <p className="cell-sub" style={{ margin: 0 }}>
              Los cambios de estado los hará el encargado del grupo (siguiente entrega).
            </p>
          </section>

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Marcas</h3>
            {canEdit ? (
              <div className="chip-group">
                {(Object.keys(markInfo) as OrderMark[]).map((m) => (
                  <label key={m} className="chip">
                    <input type="checkbox" checked={o.marks.includes(m)} disabled={busy} onChange={() => toggleMark(m)} />
                    {markInfo[m].label}
                  </label>
                ))}
              </div>
            ) : o.marks.length ? (
              <div className="stack">{o.marks.map((m) => <Badge key={m} tone={markInfo[m].tone}>{markInfo[m].label}</Badge>)}</div>
            ) : <p className="cell-sub">Sin marcas.</p>}
          </section>
        </aside>
      </div>

      {confirmArchive && (
        <ConfirmDialog
          title="Archivar orden"
          message={`La orden ${orderCode(o.number)} dejará de aparecer en los listados. Su historial se conserva.`}
          confirmLabel="Archivar" danger busy={busy}
          onCancel={() => setConfirmArchive(false)}
          onConfirm={async () => {
            setBusy(true);
            try { await workOrdersApi.remove(o.id); navigate('/work-orders', { replace: true }); }
            catch (err) { setActionError(err instanceof ApiError ? err.message : 'Error inesperado'); setBusy(false); setConfirmArchive(false); }
          }}
        />
      )}
    </>
  );
}