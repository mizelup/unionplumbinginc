import { http } from './httpClient';
import type {
  OrderMark, WorkOrderDetail, WorkOrderFilters, WorkOrderInput, WorkOrderPage,
} from '../types/workOrder';

type One = { order: WorkOrderDetail };

export const workOrdersApi = {
  list: (f: WorkOrderFilters) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', f.q);
    if (f.status === 'unscheduled') p.set('unscheduled', 'true');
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
  setGroup: (id: string, groupId: string | null) =>
    http.patch<One>(`/work-orders/${id}/group`, { groupId }).then((r) => r.order),
  setMarks: (id: string, marks: OrderMark[]) =>
    http.patch<One>(`/work-orders/${id}/marks`, { marks }).then((r) => r.order),
  remove: (id: string) => http.delete<null>(`/work-orders/${id}`),
  uploadFile: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return http.upload<One>(`/work-orders/${id}/files`, form).then((r) => r.order);
  },
  removeFile: (id: string, fileId: string) =>
    http.delete<One>(`/work-orders/${id}/files/${fileId}`).then((r) => r.order),
};