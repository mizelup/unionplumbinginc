import { http } from './httpClient';
import type { Machine, MachineFilters, MachineInput, MachinePage } from '../types/machine';

export const machinesApi = {
  list: (f: MachineFilters) => {
    const params = new URLSearchParams();
    if (f.q) params.set('q', f.q);
    if (f.status) params.set('status', f.status);
    params.set('page', String(f.page));
    params.set('pageSize', String(f.pageSize));
    return http.get<MachinePage>(`/machines?${params}`);
  },
  create: (data: MachineInput) => http.post<{ machine: Machine }>('/machines', data).then((r) => r.machine),
  update: (id: string, data: MachineInput) => http.put<{ machine: Machine }>(`/machines/${id}`, data).then((r) => r.machine),
  archive: (id: string) => http.delete<null>(`/machines/${id}`),
};
