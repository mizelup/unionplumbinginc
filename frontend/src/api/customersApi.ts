import { http } from './httpClient';
import type { Customer, CustomerFilters, CustomerInput, CustomerPage } from '../types/customer';

export const customersApi = {
  list: (f: CustomerFilters) => {
    const params = new URLSearchParams();
    if (f.q) params.set('q', f.q);
    if (f.status) params.set('status', f.status);
    params.set('page', String(f.page));
    params.set('pageSize', String(f.pageSize));
    return http.get<CustomerPage>(`/customers?${params}`);
  },
  create: (data: CustomerInput) => http.post<{ customer: Customer }>('/customers', data).then((r) => r.customer),
  update: (id: string, data: CustomerInput) =>
    http.put<{ customer: Customer }>(`/customers/${id}`, data).then((r) => r.customer),
  ban: (id: string, reason: string) =>
    http.post<{ customer: Customer }>(`/customers/${id}/ban`, { reason }).then((r) => r.customer),
  unban: (id: string) => http.post<{ customer: Customer }>(`/customers/${id}/unban`).then((r) => r.customer),
  remove: (id: string) => http.delete<null>(`/customers/${id}`),
};