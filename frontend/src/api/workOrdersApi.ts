import type { MachineOverlap } from '../types/machine';
import { http } from './httpClient';
import type {
  DecisionInput, FinishInput, OrderMark, ReopenInput, WorkOrderDetail, WorkOrderFilters, WorkOrderInput, WorkOrderPage,MaterialOverlap
} from '../types/workOrder';

type One = { order: WorkOrderDetail };

export const workOrdersApi = {
  list: (f: WorkOrderFilters) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', f.q);
    if (f.status === 'unscheduled') p.set('unscheduled', 'true');
    else if (f.status === 'awaiting') p.set('decision', 'pending');
    else if (f.status) p.set('status', f.status);
    if (f.groupId) p.set('groupId', f.groupId);
    if (f.serviceType) p.set('serviceType', f.serviceType);
    if (f.mark) p.set('mark', f.mark);
    if (f.customerId) p.set('customerId', f.customerId);
    p.set('page', String(f.page));
    p.set('pageSize', String(f.pageSize));
    return http.get<WorkOrderPage>(`/work-orders?${p}`);
  },
  get: (id: string) => http.get<One>(`/work-orders/${id}`).then((r) => r.order),
  create: (data: WorkOrderInput) => http.post<One>('/work-orders', data).then((r) => r.order),
  update: (id: string, data: WorkOrderInput) => http.put<One>(`/work-orders/${id}`, data).then((r) => r.order),
  remove: (id: string) => http.delete<void>(`/work-orders/${id}`),
  setGroup: (id: string, groupId: string | null) =>
    http.patch<One>(`/work-orders/${id}/group`, { groupId }).then((r) => r.order),
  setMarks: (id: string, marks: OrderMark[]) =>
    http.patch<{ marks: OrderMark[] }>(`/work-orders/${id}/marks`, { marks }).then((r) => r.marks),

  // Archivos del "antes" (se suben desde el formulario)
  uploadFile: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return http.upload<One>(`/work-orders/${id}/files`, form).then((r) => r.order);
  },
  removeFile: (id: string, fileId: string) =>
    http.delete<One>(`/work-orders/${id}/files/${fileId}`).then((r) => r.order),

  // Flujo de estados
  advance: (id: string) => http.post<One>(`/work-orders/${id}/advance`, {}).then((r) => r.order),
  revert: (id: string) => http.post<One>(`/work-orders/${id}/revert`, {}).then((r) => r.order),
  finish: (id: string, data: FinishInput) => http.post<One>(`/work-orders/${id}/finish`, data).then((r) => r.order),
  reopen: (id: string, data: ReopenInput) => http.post<One>(`/work-orders/${id}/reopen`, data).then((r) => r.order),

  // Fotos del "después" (las sube el encargado)
  uploadAfterFile: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return http.upload<One>(`/work-orders/${id}/after-files`, form).then((r) => r.order);
  },
  removeAfterFile: (id: string, fileId: string) =>
    http.delete<One>(`/work-orders/${id}/after-files/${fileId}`).then((r) => r.order),

    materialCheck: (data: {
    groupId: string; scheduledDate: string; excludeId?: string; materials: { productId: string; quantity: number }[];
  }) => http.post<{ overlaps: MaterialOverlap[] }>('/work-orders/material-check', data).then((r) => r.overlaps),

  machineCheck: (data: { groupId: string | null; scheduledDate: string; excludeId?: string; machineIds: string[] }) =>
    http.post<{ overlaps: MachineOverlap[] }>('/work-orders/machine-check', data).then((r) => r.overlaps),

  // Respuesta del cliente a un estimado
  decide: (id: string, data: DecisionInput) =>
    http.post<{ order: WorkOrderDetail; followUpId: string | null }>(`/work-orders/${id}/estimate-decision`, data),
};