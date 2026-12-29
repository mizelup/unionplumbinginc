import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, ImageOff, Paperclip, Pencil, RotateCcw, Trash2, Undo2, X,  Map as MapIcon, Navigation} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { workOrdersApi } from '../../api/workOrdersApi';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { formatDate, formatMoney } from '../../utils/format';
import { checkFiles, MAX_FILES } from '../../utils/files';
import { EstimateDecisionModal } from './EstimateDecisionModal';
import { GroupSelect } from './GroupSelect';
import { RouteFinderModal } from '../../components/maps/RouteFinderModal';
import { TripModal } from '../../components/maps/TripModal';
import { formatRoutePlan } from '../../utils/routePlan';
import {
  advanceLabel, flowSteps, kindLabels, markInfo, orderCode, plumbingTypeLabels, serviceTypeLabels,
  statusInfo, unionEmergencyLabels,
} from '../../config/workOrders';
import type { OrderEvent, OrderMark, OrderStatus } from '../../types/workOrder';
import { FinishModal } from './FinishModal';
import { ReopenModal } from './ReopenModal';
import { MaterialOverlapNotice } from './MaterialOverlapNotice';
import { MachineOverlapNotice } from './MachineOverlapNotice';

function KV({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children || '—'}</dd></div>;
}

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });

function duration(entry: string | null, exit: string | null) {
  if (!entry || !exit) return '';
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const diff = (toMin(exit) - toMin(entry) + 1440) % 1440; // cubre trabajos que cruzan la medianoche
  return `${Math.floor(diff / 60)} h ${String(diff % 60).padStart(2, '0')} min`;
}

function Stepper({ status }: { status: OrderStatus }) {
  const current = flowSteps.indexOf(status);
  return (
    <ol className="stepper">
      {flowSteps.map((s, i) => (
        <li key={s} className={status === 'finished' || i < current ? 'done' : i === current ? 'current' : ''}>
          <span className="stepper__dot">{status === 'finished' || i < current ? <Check size={13} /> : i + 1}</span>
          {statusInfo[s].label}
        </li>
      ))}
    </ol>
  );
}

function eventLine(e: OrderEvent) {
  if (e.kind === 'status') {
    const from = e.from_status ? statusInfo[e.from_status].label : '—';
    const to = e.to_status ? statusInfo[e.to_status].label : '—';
    return `${from} → ${to}`;
  }
  const d = e.data;
  if (e.kind === 'finish') {
    const price = d?.price_pending ? 'precio pendiente' : d?.price != null ? formatMoney(d.price) : '';
    return `Finalizada · ${d?.entry_time ?? '?'} a ${d?.exit_time ?? '?'}${price ? ` · ${price}` : ''}`;
  }

    if (e.kind === 'decision') {
    if (d?.decision === 'accepted') return 'El cliente aceptó el estimado';
    if (d?.decision === 'rejected') return 'El cliente rechazó el estimado';
    return 'Estimado en espera de respuesta del cliente';
  }
  return `Reabierta${d?.new_date ? ` para el ${formatDate(d.new_date)}` : ''}`;
}

export default function WorkOrderDetailView() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const fetcher = useCallback(() => workOrdersApi.get(id), [id]);
  const { data: o, error, reload } = useResource(fetcher);
  const groups = useResource(groupsApi.list);

  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '');
  const [actionError, setActionError] = useState('');
    const [showMap, setShowMap] = useState(false);
    const [showTrip, setShowTrip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [modal, setModal] = useState<'finish' | 'reopen' | 'accepted' | 'rejected' | null>(null);

  // Marcas: se muestran al instante (optimista) y se confirman en segundo plano
  const [marksOverride, setMarksOverride] = useState<OrderMark[] | null>(null);
  const markSeq = useRef(0);

  if (error && !o) return <div className="alert alert--error">{error}</div>;
  if (!o) return <p className="center">Cargando...</p>;

  const canEdit = (isAdmin || user?.role === 'warehouse') && o.status !== 'finished';
  const canEditMarks = isAdmin || user?.role === 'warehouse';
  const marks = marksOverride ?? o.marks;
  const beforeFiles = o.files.filter((f) => f.phase === 'before');
  const afterFiles = o.files.filter((f) => f.phase === 'after');
  const canAfterPhotos = o.can_operate && (o.status === 'in_progress' || o.status === 'finished');

  const run = async (action: () => Promise<unknown>, okText: string) => {
    setActionError('');
    setNotice('');
    setBusy(true);
    try {
      await action();
      setNotice(okText);
      setMarksOverride(null);
      await reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const toggleMark = async (mark: OrderMark) => {
    let next = marks.includes(mark) ? marks.filter((m) => m !== mark) : [...marks, mark];
    if (!marks.includes(mark)) {
      if (mark === 'paid') next = next.filter((m) => m !== 'unpaid');
      if (mark === 'unpaid') next = next.filter((m) => m !== 'paid');
    }
    const previous = marks;
    const seq = ++markSeq.current;
    setActionError('');
    setMarksOverride(next);
    try {
      const saved = await workOrdersApi.setMarks(o.id, next);
      if (seq === markSeq.current) setMarksOverride(saved);
    } catch (err) {
      if (seq === markSeq.current) {
        setMarksOverride(previous);
        setActionError(err instanceof ApiError ? err.message : 'No se pudo guardar la marca');
      }
    }
  };

  const addAfterFiles = async (list: FileList | null) => {
    if (!list) return;
    const { accepted, problems } = checkFiles(list, afterFiles.length);
    setActionError(problems.join(' · '));
    if (!accepted.length) return;
    setBusy(true);
    setNotice('');
    const failed: string[] = [];
    for (const file of accepted) {
      try { await workOrdersApi.uploadAfterFile(o.id, file); } catch { failed.push(file.name); }
    }
    await reload();
    setBusy(false);
    if (failed.length) setActionError(`No se pudieron subir: ${failed.join(', ')}`);
    else setNotice('Fotos agregadas.');
  };

  const status = statusInfo[o.status];
  const hasNext = !!advanceLabel[o.status];
  const canBack = o.status === 'in_truck' || o.status === 'en_route' || o.status === 'in_progress';
  const property = o.service_mode === 'normal'
    ? (o.property_name ?? o.contact_name ?? 'Sin nombre')
    : `${o.sub_company} (subcontratación)`;

  return (
    <>
      <PageHeader
        title={`${orderCode(o.number)} · ${o.name}`}
        crumbs={[{ label: 'Work Orders', to: '/work-orders' }, { label: orderCode(o.number) }]}
        actions={(canEdit || isAdmin) && (
          <>
            {canEdit && <Link className="btn btn--outline" to={`/work-orders/${o.id}/editar`}><Pencil size={16} /> Editar</Link>}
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

            {o.source_order_id && o.source_number !== null && (
        <p className="cell-sub" style={{ marginBottom: 0 }}>
          Viene del estimado <Link to={`/work-orders/${o.source_order_id}`}>{orderCode(o.source_number)}</Link>
        </p>
      )}

           <MaterialOverlapNotice overlaps={o.overlaps} />
      <MachineOverlapNotice overlaps={o.machine_overlaps} />


      <div className="detail-grid">
        <div>
          {o.status === 'finished' && (
            <section className="panel">
              <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Cierre del trabajo</h3>
              <dl className="kv">
                <KV label="Hora de entrada">{o.entry_time}</KV>
                <KV label="Hora de salida">{o.exit_time}</KV>
                <KV label="Tiempo en sitio">{duration(o.entry_time, o.exit_time)}</KV>
                <KV label="Precio">
                  {o.price_pending ? <Badge tone="warning">Pendiente</Badge> : o.final_price !== null ? formatMoney(o.final_price) : ''}
                </KV>
                <KV label="Finalizada">{o.finished_at ? fmtDateTime(o.finished_at) : ''}</KV>
              </dl>
              {o.order_kind === 'estimate' && (
                <p className="cell-sub" style={{ marginBottom: 0 }}>Es un estimado: su precio no se cuenta en las ganancias.</p>
              )}
            </section>
          )}

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Servicio</h3>
            <dl className="kv">
              <KV label="Tipo de servicio">
                {serviceTypeLabels[o.service_type]}{o.plumbing_type ? ` · ${plumbingTypeLabels[o.plumbing_type]}` : ''}
              </KV>
              <KV label="Fecha">{formatDate(o.scheduled_date)}{o.start_time ? ` · ${o.start_time}` : ''}</KV>
              <KV label="Ruta">
                {o.route ? `Ruta ${o.route}` : ''}
                {o.route_plan && (
                  <div>
                    <b>{formatRoutePlan(o.route_plan)}</b>
                    <div className="cell-sub">{o.route_plan.duration_min} min · {o.route_plan.distance_km} km{o.route_plan.round_trip ? ' · con regreso' : ''}</div>
                  </div>
                )}
              </KV>
               <KV label="Cómo llegar">
                {o.route_plan ? (
                  <div className="trip-launch">
                    <button type="button" className="btn btn--primary" onClick={() => setShowTrip(true)}>
                      <Navigation size={15} /> Cómo llegar
                    </button>
                    <button type="button" className="btn btn--ghost" onClick={() => setShowMap(true)}>Ver otras rutas</button>
                  </div>
                ) : (
                  <button type="button" className="btn btn--outline" onClick={() => setShowMap(true)}>
                    <MapIcon size={15} /> Ver rutas al destino
                  </button>
                )}
              </KV>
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
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Maquinaria ({o.machines.length})</h3>
            {o.machines.length === 0 ? <p className="cell-sub">Sin maquinaria asignada.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Máquina</th><th>Código</th><th>Serie</th></tr></thead>
                  <tbody>
                    {o.machines.map((m) => (
                      <tr key={m.machine_id}>
                        <td className="cell-main">{m.name}</td><td>{m.code}</td><td>{m.serial ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {o.external_items.length > 0 && (
            <section className="panel">
              <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Usado fuera de inventario ({o.external_items.length})</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Tipo</th><th>Nombre</th><th>Cantidad</th><th>De dónde salió</th></tr></thead>
                  <tbody>
                    {o.external_items.map((x, i) => (
                      <tr key={x.id ?? i}>
                        <td>{x.kind === 'machine' ? 'Maquinaria' : 'Material'}</td>
                        <td className="cell-main">{x.name}</td>
                        <td><span className="qty-pill">{x.quantity}</span></td>
                        <td>{x.origin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Imágenes y videos ({beforeFiles.length})</h3>
            {beforeFiles.length === 0 ? <p className="cell-sub">Sin archivos.</p> : (
              <div className="file-grid">
                {beforeFiles.map((file) => (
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

          {(canAfterPhotos || afterFiles.length > 0) && (
            <section className="panel">
              <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Fotos del después ({afterFiles.length}/{MAX_FILES})</h3>
              {afterFiles.length === 0 ? <p className="cell-sub">Aún no hay fotos del trabajo terminado.</p> : (
                <div className="file-grid">
                  {afterFiles.map((file) => (
                    <div key={file.id} className="file-tile">
                      {!file.url ? <span className="file-tile__icon"><ImageOff size={24} /></span>
                        : file.kind === 'image'
                          ? <a href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt="" loading="lazy" /></a>
                          : <video src={file.url} controls preload="metadata" />}
                      {canAfterPhotos && (
                        <button
                          type="button" className="icon-btn file-tile__remove" aria-label="Quitar archivo" disabled={busy}
                          onClick={() => run(() => workOrdersApi.removeAfterFile(o.id, file.id), 'Archivo eliminado.')}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canAfterPhotos && (
                <label className={`btn btn--outline ${busy || afterFiles.length >= MAX_FILES ? 'is-disabled' : ''}`} style={{ marginTop: '1rem' }}>
                  <Paperclip size={16} /> Agregar fotos
                  <input
                    type="file" multiple hidden disabled={busy || afterFiles.length >= MAX_FILES}
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                    onChange={(e) => { void addAfterFiles(e.target.files); e.target.value = ''; }}
                  />
                </label>
              )}
            </section>
          )}
        </div>

        <aside>
          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Flujo de trabajo</h3>
            <Stepper status={o.status} />

            {!o.group_id && o.status !== 'finished' ? (
              <p className="cell-sub" style={{ marginBottom: 0 }}>Asigna un grupo de trabajo para iniciar el flujo.</p>
            ) : o.can_operate ? (
              <div className="flow-actions">
                {hasNext && (
                  <button className="btn btn--primary" disabled={busy} onClick={() => run(() => workOrdersApi.advance(o.id), 'Estado actualizado.')}>
                    {advanceLabel[o.status]}
                  </button>
                )}
                {o.status === 'in_progress' && (
                  <button className="btn btn--primary" disabled={busy} onClick={() => setModal('finish')}>Finalizar orden</button>
                )}
                {o.status === 'finished' && (
                  <button className="btn btn--outline" disabled={busy} onClick={() => setModal('reopen')}><RotateCcw size={16} /> Reabrir orden</button>
                )}
                {canBack && (
                  <button className="btn btn--ghost" disabled={busy} onClick={() => run(() => workOrdersApi.revert(o.id), 'Se volvió al paso anterior.')}>
                    <Undo2 size={16} /> Paso anterior
                  </button>
                )}
              </div>
            ) : (
              <p className="cell-sub" style={{ marginBottom: 0 }}>
                Solo el encargado del grupo asignado (o un administrador) cambia el estado.
              </p>
            )}
          </section>
          {o.order_kind === 'estimate' && o.status === 'finished' && (
            <section className="panel">
              <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Respuesta del cliente</h3>
              {o.estimate_decision === 'accepted' ? (
                <>
                  <Badge tone="success">Aceptó el estimado</Badge>
                  {o.follow_up_id && o.follow_up_number !== null && (
                    <p style={{ marginBottom: 0 }}>
                      Orden de reparación: <Link to={`/work-orders/${o.follow_up_id}`}>{orderCode(o.follow_up_number)}</Link>
                    </p>
                  )}
                </>
              ) : o.estimate_decision === 'rejected' ? (
                <>
                  <Badge tone="danger">Rechazó el estimado</Badge>
                  {o.can_decide && (
                    <div className="flow-actions">
                      <button
                        className="btn btn--ghost" disabled={busy}
                        onClick={() => run(() => workOrdersApi.decide(o.id, { decision: 'pending' }), 'El estimado volvió a esperar respuesta.')}
                      >
                        Reconsiderar
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <Badge tone="warning">Esperando respuesta</Badge>
                  <p className="cell-sub">Cuando el cliente responda, registra su decisión.</p>
                  {o.can_decide && (
                    <div className="flow-actions">
                      <button className="btn btn--primary" disabled={busy} onClick={() => setModal('accepted')}>El cliente aceptó</button>
                      <button className="btn btn--outline" disabled={busy} onClick={() => setModal('rejected')}>El cliente rechazó</button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Asignación</h3>
            {canEditMarks && o.status !== 'finished' ? (
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Grupo de trabajo</label>
                               <GroupSelect
                  groups={groups.data} value={o.group_id ?? ''} disabled={busy}
                  serviceType={o.service_type} plumbingType={o.plumbing_type}
                  emptyLabel="Sin asignar"
                  onChange={(id) => run(() => workOrdersApi.setGroup(o.id, id || null), 'Grupo actualizado.')}
                />
              </div>
            ) : (
              <dl className="kv"><KV label="Grupo de trabajo">{o.group_name}</KV></dl>
            )}
          </section>

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Marcas</h3>
            {canEditMarks ? (
              <div className="chip-group">
                {(Object.keys(markInfo) as OrderMark[]).map((m) => (
                  <label key={m} className="chip">
                    <input type="checkbox" checked={marks.includes(m)} onChange={() => void toggleMark(m)} />
                    {markInfo[m].label}
                  </label>
                ))}
              </div>
            ) : marks.length ? (
              <div className="stack">{marks.map((m) => <Badge key={m} tone={markInfo[m].tone}>{markInfo[m].label}</Badge>)}</div>
            ) : <p className="cell-sub">Sin marcas.</p>}
          </section>

          <section className="panel">
            <h3 className="panel__title" style={{ marginBottom: '1rem' }}>Historial</h3>
            {o.events.length === 0 ? <p className="cell-sub" style={{ margin: 0 }}>Sin movimientos todavía.</p> : (
              <ul className="timeline">
                {o.events.map((e) => (
                  <li key={e.id}>
                    <div className="cell-main">{eventLine(e)}</div>
                    {e.note && <div className="cell-sub">Motivo: {e.note}</div>}
                    <div className="cell-sub">{fmtDateTime(e.created_at)}{e.user_name ? ` · ${e.user_name}` : ''}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {modal === 'finish' && (
        <FinishModal
          order={o} onClose={() => setModal(null)}
          onDone={(msg) => { setModal(null); setNotice(msg); void reload(); }}
        />
      )}
      {modal === 'reopen' && (
        <ReopenModal
          order={o} onClose={() => setModal(null)}
          onDone={(msg) => { setModal(null); setNotice(msg); void reload(); }}
        />
      )}
      
      {(modal === 'accepted' || modal === 'rejected') && (
        <EstimateDecisionModal
          order={o} choice={modal} onClose={() => setModal(null)}
          onDone={(msg, followUpId) => {
            setModal(null);
            if (followUpId) navigate(`/work-orders/${followUpId}`, { state: { notice: msg } });
            else { setNotice(msg); void reload(); }
          }}
        />
      )}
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
       {showTrip && o.route_plan && <TripModal plan={o.route_plan} orderId={o.id} onClose={() => setShowTrip(false)} />}
       {showMap && <RouteFinderModal destination={o.customer_address ?? o.sub_address ?? ''} onClose={() => setShowMap(false)} />}
    </>
  );
}