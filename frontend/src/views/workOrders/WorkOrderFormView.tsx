import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FileVideo, ImageIcon, Paperclip, X, TriangleAlert, Map as MapIcon} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Segmented } from '../../components/ui/Segmented';
import { groupsApi } from '../../api/groupsApi';
import { workOrdersApi } from '../../api/workOrdersApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { todayISO } from '../../utils/format';
import { GroupSelect } from './GroupSelect';
import { MaterialOverlapNotice } from './MaterialOverlapNotice';
import type { MaterialOverlap } from '../../types/workOrder';
import { RouteFinderModal } from '../../components/maps/RouteFinderModal';
import type { RoutePlan } from '../../types/geo';
import { formatRoutePlan } from '../../utils/routePlan';

import {
  kindLabels, plumbingTypeLabels, routeOptions, serviceTypeLabels, unionEmergencyLabels,
} from '../../config/workOrders';
import type {
  OrderKind, PlumbingType, Route, ServiceMode, ServiceType, UnionEmergencyType, WorkOrderDetail,
} from '../../types/workOrder';
import { CustomerPicker, type PickedCustomer } from './CustomerPicker';
import { MaterialsPicker, type MaterialLine } from './MaterialsPicker';
import { MachinesPicker, type MachineLine } from './MachinesPicker';
import { MachineOverlapNotice } from './MachineOverlapNotice';
import type { MachineOverlap } from '../../types/machine';

const MAX_FILES = 10;
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

interface FormState {
  name: string; description: string; serviceMode: ServiceMode; orderKind: OrderKind; estimateWorkType: string;
  subCompany: string; subPhone: string; subBy: string; subAddress: string;
  serviceType: ServiceType; plumbingType: PlumbingType | ''; scheduledDate: string; startTime: string; route: Route | ''; routePlan: RoutePlan | null;
  officeOrderBy: string; unionOrderBy: string; management: string;
  propertyEmergency: boolean; unionEmergency: boolean; unionEmergencyType: UnionEmergencyType | '';
  employeeNote: string; companyNote: string; groupId: string;
}

function initialState(o?: WorkOrderDetail, prefill?: { date?: string; time?: string; groupId?: string }): FormState {
  return {
    name: o?.name ?? '', description: o?.description ?? '',
    serviceMode: o?.service_mode ?? 'normal', orderKind: o?.order_kind ?? 'repair',
    estimateWorkType: o?.estimate_work_type ?? '',
    subCompany: o?.sub_company ?? '', subPhone: o?.sub_phone ?? '', subBy: o?.sub_by ?? '', subAddress: o?.sub_address ?? '',
    serviceType: o?.service_type ?? 'plumbing', plumbingType: o?.plumbing_type ?? '',
    scheduledDate: o?.scheduled_date ?? prefill?.date ?? todayISO(), startTime: o?.start_time ?? prefill?.time ?? '', route: o?.route ?? '', routePlan: o?.route_plan ?? null,
    officeOrderBy: o?.office_order_by ?? '', unionOrderBy: o?.union_order_by ?? '', management: o?.management ?? '',
    propertyEmergency: o?.property_emergency ?? false, unionEmergency: o?.union_emergency ?? false,
    unionEmergencyType: o?.union_emergency_type ?? '',
     employeeNote: o?.employee_note ?? '', companyNote: o?.company_note ?? '', groupId: o?.group_id ?? prefill?.groupId ?? '',
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <h3 className="panel__title" style={{ marginBottom: '1rem' }}>{title}</h3>
      {children}
    </section>
  );
}

function Field(props: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; max?: number; required?: boolean;
}) {
  return (
    <div className="field">
      <label>{props.label}</label>
      <input
        type={props.type ?? 'text'} value={props.value} maxLength={props.max}
        required={props.required} onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

const yesNo = [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Sí' }] as const;

function OrderForm({ order }: { order?: WorkOrderDetail }) {
  const navigate = useNavigate();
  const groups = useResource(groupsApi.list);
  const [showMap, setShowMap] = useState(false);

   const [params] = useSearchParams();
   
  const [f, setF] = useState<FormState>(() =>
    initialState(order, order ? undefined : {
      date: /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : undefined,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(params.get('time') ?? '') ? params.get('time')! : undefined,
      groupId: params.get('groupId') ?? undefined,
    }),
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setF((p) => ({ ...p, [key]: value }));

  const [customer, setCustomer] = useState<PickedCustomer | null>(
    order?.customer_id
      ? {
          id: order.customer_id, property_name: order.property_name, contact_name: order.contact_name,
          phone: order.customer_phone, email: order.customer_email, address: order.customer_address,
          door_number: order.door_number,
        }
      : null,
  );
  const [materials, setMaterials] = useState<MaterialLine[]>(
    order?.materials.map((m) => ({
      productId: m.product_id, code: m.code, name: m.name, imageUrl: m.image_url, stock: m.stock, quantity: String(m.quantity),
    })) ?? [],
  );
  const [machines, setMachines] = useState<MachineLine[]>(
    order?.machines.map((m) => ({ machineId: m.machine_id, code: m.code, name: m.name })) ?? [],
  );
  const [existing, setExisting] = useState(order?.files.filter((f) => f.phase === 'before') ?? []);
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

    // Aviso en vivo: ¿otra orden del mismo grupo y fecha usa estos materiales?
  const [overlaps, setOverlaps] = useState<MaterialOverlap[]>([]);
  const materialsKey = materials.map((m) => `${m.productId}:${m.quantity}`).join(',');
  useEffect(() => {
    const valid = materials
      .map((m) => ({ productId: m.productId, quantity: Number(m.quantity) }))
      .filter((m) => Number.isInteger(m.quantity) && m.quantity >= 1);
    if (!f.groupId || !f.scheduledDate || valid.length === 0) { setOverlaps([]); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      workOrdersApi
        .materialCheck({ groupId: f.groupId, scheduledDate: f.scheduledDate, excludeId: order?.id, materials: valid })
        .then((r) => { if (!cancelled) setOverlaps(r); })
        .catch(() => { if (!cancelled) setOverlaps([]); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.groupId, f.scheduledDate, materialsKey, order?.id]);

  // Aviso en vivo: ¿esta maquinaria ya va en otra orden ese día (de este grupo o de otro)?
  const [machineOverlaps, setMachineOverlaps] = useState<MachineOverlap[]>([]);
  const machinesKey = machines.map((m) => m.machineId).join(',');
  useEffect(() => {
    if (!f.scheduledDate || machines.length === 0) { setMachineOverlaps([]); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      workOrdersApi
        .machineCheck({ groupId: f.groupId || null, scheduledDate: f.scheduledDate, excludeId: order?.id, machineIds: machines.map((m) => m.machineId) })
        .then((r) => { if (!cancelled) setMachineOverlaps(r); })
        .catch(() => { if (!cancelled) setMachineOverlaps([]); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.groupId, f.scheduledDate, machinesKey, order?.id]);

  const normal = f.serviceMode === 'normal';
  const totalFiles = existing.length + newFiles.length;

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const problems: string[] = [];
    const accepted: File[] = [];
    for (const file of Array.from(list)) {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      if (!isImage && !isVideo) problems.push(`${file.name}: formato no permitido`);
      else if (isImage && file.size > MAX_IMAGE) problems.push(`${file.name}: la imagen supera 4 MB`);
      else if (isVideo && file.size > MAX_VIDEO) problems.push(`${file.name}: el video supera 50 MB`);
      else if (totalFiles + accepted.length >= MAX_FILES) { problems.push(`Máximo ${MAX_FILES} archivos por orden`); break; }
      else accepted.push(file);
    }
    setNewFiles((prev) => [...prev, ...accepted]);
    setErrors(problems);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors([]);

    if (normal && !customer) return setErrors(['Selecciona la propiedad']);
    const badQty = materials.some((m) => !Number.isInteger(Number(m.quantity)) || Number(m.quantity) < 1);
    if (badQty) return setErrors(['Las cantidades de los materiales deben ser enteros mayores a 0']);

    setSubmitting(true);
    const orUndef = (v: string) => v.trim() || undefined;
    const payload = {
      name: f.name.trim(),
      description: orUndef(f.description),
      serviceMode: f.serviceMode,
      customerId: normal ? customer?.id : undefined,
      subCompany: normal ? undefined : orUndef(f.subCompany),
      subPhone: normal ? undefined : orUndef(f.subPhone),
      subBy: normal ? undefined : orUndef(f.subBy),
      subAddress: normal ? undefined : orUndef(f.subAddress),
      orderKind: f.orderKind,
      estimateWorkType: f.orderKind === 'estimate' ? orUndef(f.estimateWorkType) : undefined,
      serviceType: f.serviceType,
      plumbingType: f.serviceType === 'plumbing' && f.plumbingType ? f.plumbingType : undefined,
      scheduledDate: f.scheduledDate,
      startTime: f.startTime || undefined,
      route: f.route || undefined,
      routePlan: f.routePlan,
      officeOrderBy: orUndef(f.officeOrderBy),
      unionOrderBy: orUndef(f.unionOrderBy),
      management: orUndef(f.management),
      propertyEmergency: f.propertyEmergency,
      unionEmergency: f.unionEmergency,
      unionEmergencyType: f.unionEmergency ? (f.unionEmergencyType || 'after_hours') : undefined,
      employeeNote: orUndef(f.employeeNote),
      companyNote: orUndef(f.companyNote),
      groupId: f.groupId || null,
      materials: materials.map((m) => ({ productId: m.productId, quantity: Number(m.quantity) })),
      machineIds: machines.map((m) => m.machineId),
    };

    let saved: WorkOrderDetail;
    try {
      saved = order ? await workOrdersApi.update(order.id, payload) : await workOrdersApi.create(payload);
    } catch (err) {
      if (err instanceof ApiError) setErrors([err.message, ...Object.values(err.errors ?? {}).flat()]);
      else setErrors(['Error inesperado']);
      setSubmitting(false);
      return;
    }

    // La orden ya está guardada: los archivos se procesan uno por uno y se reportan los que fallen
       const failed: string[] = [];
    const reason = (err: unknown) => (err instanceof ApiError ? err.message : 'error de conexión');
    for (const id of removeIds) {
      try { await workOrdersApi.removeFile(saved.id, id); }
      catch (err) { console.error(err); failed.push(`un archivo a eliminar (${reason(err)})`); }
    }
    for (const file of newFiles) {
      try { await workOrdersApi.uploadFile(saved.id, file); }
      catch (err) { console.error(err); failed.push(`${file.name} (${reason(err)})`); }
    }

    
    const notice = failed.length
      ? `Orden guardada, pero fallaron estos archivos: ${failed.join(', ')}. Edita la orden para reintentar.`
      : order ? 'Orden actualizada.' : 'Orden creada.';
    navigate(`/work-orders/${saved.id}`, { replace: true, state: { notice } });
  };

  return (
    <>
      <PageHeader
        title={order ? 'Editar orden' : 'Nueva orden'}
        crumbs={[{ label: 'Work Orders', to: '/work-orders' }, { label: order ? 'Editar' : 'Nueva' }]}
      />

      <form onSubmit={onSubmit}>
        {errors.length > 0 && (
          <div className="alert alert--error" style={{ marginTop: '1rem' }}>
            {errors.map((m) => <p key={m}>{m}</p>)}
          </div>
        )}

        <Section title="Tipo de servicio">
          <Segmented
            options={[{ value: 'normal', label: 'Servicio normal' }, { value: 'subcontract', label: 'Subcontratación' }]}
            value={f.serviceMode} onChange={(v) => set('serviceMode', v)}
          />
          {normal ? (
            <div className="field">
              <label>Propiedad</label>
              <CustomerPicker value={customer} onChange={setCustomer} />
            </div>
          ) : (
            <div className="form-grid">
              <Field label="Compañía" value={f.subCompany} onChange={(v) => set('subCompany', v)} max={150} required />
              <Field label="Teléfono" value={f.subPhone} onChange={(v) => set('subPhone', v)} max={30} />
              <Field label="Subcontratación by" value={f.subBy} onChange={(v) => set('subBy', v)} max={120} required />
              <Field label="Dirección del trabajo" value={f.subAddress} onChange={(v) => set('subAddress', v)} max={250} />
            </div>
          )}

          <div className="field">
            <label>Tipo de orden</label>
            <Segmented
              options={[{ value: 'repair', label: kindLabels.repair }, { value: 'estimate', label: kindLabels.estimate }]}
              value={f.orderKind} onChange={(v) => set('orderKind', v)}
            />
          </div>
          {f.orderKind === 'estimate' && (
            <Field label="Tipo de trabajo del estimado" value={f.estimateWorkType} onChange={(v) => set('estimateWorkType', v)} max={150} required />
          )}
        </Section>

        <Section title="Detalle de la orden">
          <div className="form-grid">
            <Field label="Nombre de la orden" value={f.name} onChange={(v) => set('name', v)} max={150} required />
            <div className="field">
              <label>Tipo de servicio</label>
              <select value={f.serviceType} onChange={(e) => set('serviceType', e.target.value as ServiceType)}>
                {(Object.keys(serviceTypeLabels) as ServiceType[]).map((s) => <option key={s} value={s}>{serviceTypeLabels[s]}</option>)}
              </select>
            </div>
            {f.serviceType === 'plumbing' && (
              <div className="field">
                <label>Tipo de plomería</label>
                <select value={f.plumbingType} onChange={(e) => set('plumbingType', e.target.value as PlumbingType)} required>
                  <option value="" disabled>Selecciona...</option>
                  {(Object.keys(plumbingTypeLabels) as PlumbingType[]).map((s) => <option key={s} value={s}>{plumbingTypeLabels[s]}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="field">
            <label>Descripción</label>
            <textarea rows={3} value={f.description} maxLength={3000} onChange={(e) => set('description', e.target.value)} />
          </div>
        </Section>

        <Section title="Fecha, ruta y solicitud">
          <div className="form-grid">
            <Field label="Fecha" type="date" value={f.scheduledDate} onChange={(v) => set('scheduledDate', v)} required />
            <Field label="Hora de inicio (opcional)" type="time" value={f.startTime} onChange={(v) => set('startTime', v)} />
            <div className="field">
              <label>Ruta</label>
              <select value={f.route} onChange={(e) => set('route', e.target.value as Route | '')}>
                <option value="">Sin ruta</option>
                {routeOptions.map((r) => <option key={r} value={r}>Ruta {r}</option>)}
              </select>
              <button type="button" className="btn btn--outline" style={{ marginTop: '0.5rem' }} onClick={() => setShowMap(true)}>
                <MapIcon size={15} /> Buscar ruta en el mapa
              </button>
              {f.routePlan && (
                <div className="route-plan-chip">
                  <div>
                    <b>{formatRoutePlan(f.routePlan)}</b>
                    <div className="cell-sub">{f.routePlan.duration_min} min · {f.routePlan.distance_km} km{f.routePlan.round_trip ? ' · con regreso' : ''}</div>
                  </div>
                  <button type="button" className="btn btn--ghost" onClick={() => set('routePlan', null)}>Quitar</button>
                </div>
              )}
              {showMap && (
                <RouteFinderModal
                  destination={normal ? (customer?.address ?? '') : f.subAddress}
                  onSelect={(plan) => set('routePlan', plan)}
                  onClose={() => setShowMap(false)}
                />
              )}
            </div>
            <Field label="Office order by" value={f.officeOrderBy} onChange={(v) => set('officeOrderBy', v)} max={120} />
            <Field label="Union order by" value={f.unionOrderBy} onChange={(v) => set('unionOrderBy', v)} max={120} />
            <Field label="Management" value={f.management} onChange={(v) => set('management', v)} max={120} />
          </div>
        </Section>

        <Section title="Emergencias">
          <div className="form-grid">
            <div className="field">
              <label>Property emergency</label>
              <Segmented options={[...yesNo]} value={f.propertyEmergency ? 'yes' : 'no'} onChange={(v) => set('propertyEmergency', v === 'yes')} />
            </div>
            <div className="field">
              <label>Union emergency</label>
              <Segmented options={[...yesNo]} value={f.unionEmergency ? 'yes' : 'no'} onChange={(v) => set('unionEmergency', v === 'yes')} />
            </div>
          </div>
          {f.unionEmergency && (
            <div className="field">
              <label>Tipo de emergencia de Union</label>
              <Segmented
                options={(Object.keys(unionEmergencyLabels) as UnionEmergencyType[]).map((v) => ({ value: v, label: unionEmergencyLabels[v] }))}
                value={(f.unionEmergencyType || 'after_hours') as UnionEmergencyType}
                onChange={(v) => set('unionEmergencyType', v)}
              />
              {!f.unionEmergencyType && (
                <small>Elige una opción para confirmarla.</small>
              )}
            </div>
          )}
        </Section>

        <Section title="Notas y asignación">
          <div className="form-grid">
            <div className="field">
              <label>Nota para el empleado</label>
              <textarea rows={3} value={f.employeeNote} maxLength={2000} onChange={(e) => set('employeeNote', e.target.value)} />
            </div>
            <div className="field">
              <label>Nota para la empresa (interna)</label>
              <textarea rows={3} value={f.companyNote} maxLength={2000} onChange={(e) => set('companyNote', e.target.value)} />
            </div>
          </div>
          <div className="field" style={{ maxWidth: 360 }}>
            <label>Grupo de trabajo</label>
           <GroupSelect
              groups={groups.data} value={f.groupId} onChange={(id) => set('groupId', id)}
              serviceType={f.serviceType} plumbingType={f.plumbingType}
              emptyLabel="Sin asignar (pendiente de agendar)"
            />
              {(overlaps.length > 0 || machineOverlaps.length > 0) && (
              <p className="group-select__warn">
                <TriangleAlert size={15} /> Hay material o maquinaria repetida ese día. Revisa las secciones Materiales y Maquinaria.
              </p>
            )}
          </div>
        </Section>

                <Section title="Materiales a utilizar">
          <MaterialsPicker lines={materials} onChange={setMaterials} />
          <MaterialOverlapNotice overlaps={overlaps} newTab />
        </Section>

        <Section title="Maquinaria a utilizar">
          <MachinesPicker lines={machines} onChange={setMachines} />
          <MachineOverlapNotice overlaps={machineOverlaps} newTab />
        </Section>
        
        <Section title={`Imágenes y videos (${totalFiles}/${MAX_FILES})`}>
          <div className="file-grid">
            {existing.map((file) => (
              <div key={file.id} className="file-tile">
                {file.kind === 'image' && file.url ? <img src={file.url} alt="" /> : <span className="file-tile__icon"><FileVideo size={26} /></span>}
                <button
                  type="button" className="icon-btn file-tile__remove" aria-label="Quitar archivo"
                  onClick={() => { setExisting((p) => p.filter((x) => x.id !== file.id)); setRemoveIds((p) => [...p, file.id]); }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {newFiles.map((file, i) => (
              <div key={`${file.name}-${i}`} className="file-tile">
                <span className="file-tile__icon">
                  {file.type.startsWith('video/') ? <FileVideo size={26} /> : <ImageIcon size={26} />}
                  <small>{file.name}</small>
                </span>
                <button type="button" className="icon-btn file-tile__remove" aria-label="Quitar archivo" onClick={() => setNewFiles((p) => p.filter((_, idx) => idx !== i))}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <label className={`btn btn--outline ${totalFiles >= MAX_FILES ? 'is-disabled' : ''}`} style={{ marginTop: totalFiles ? '1rem' : 0 }}>
            <Paperclip size={16} /> Agregar archivos
            <input
              type="file" multiple hidden disabled={totalFiles >= MAX_FILES}
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
              onChange={(e) => { pickFiles(e.target.files); e.target.value = ''; }}
            />
          </label>
          <small style={{ display: 'block', marginTop: '0.5rem', color: 'var(--text-muted)' }}>
            Imágenes JPG, PNG o WEBP de hasta 4 MB. Videos MP4, MOV o WEBM de hasta 50 MB.
          </small>
        </Section>

        <div className="form-actions">
          <Link className="btn btn--ghost" to={order ? `/work-orders/${order.id}` : '/work-orders'}>Cancelar</Link>
          <button className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Guardando...' : order ? 'Guardar cambios' : 'Crear orden'}
          </button>
        </div>
      </form>
    </>
  );
}

export default function WorkOrderFormView() {
  const { id } = useParams();
  const fetcher = useCallback(() => (id ? workOrdersApi.get(id) : Promise.resolve(null)), [id]);
  const { data, loading, error } = useResource(fetcher);

  if (loading) return <p className="center">Cargando...</p>;
  if (error) return <div className="alert alert--error">{error}</div>;
  return <OrderForm key={id ?? 'new'} order={data ?? undefined} />;
}