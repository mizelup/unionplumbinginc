import { http } from './httpClient';
import type {
  InvoiceDetail, InvoiceFilters, InvoicePage, InvoiceSummary, SalesPeriod, SalesReport,
} from '../types/invoice';

const query = (f: InvoiceFilters) => {
  const p = new URLSearchParams({ page: String(f.page), pageSize: String(f.pageSize) });
  if (f.q) p.set('q', f.q);
  if (f.kind) p.set('kind', f.kind);
  if (f.status) p.set('status', f.status);
  if (f.groupId) p.set('groupId', f.groupId);
  return p.toString();
};

const one = (r: { invoice: InvoiceDetail }) => r.invoice;

export const invoicesApi = {
  list: (f: InvoiceFilters) => http.get<InvoicePage>(`/invoices?${query(f)}`),
  mine: (f: InvoiceFilters) => http.get<InvoicePage>(`/invoices/mine?${query(f)}`),
  get: (id: string) => http.get<{ invoice: InvoiceDetail }>(`/invoices/${id}`).then(one),
  pdf: (id: string) => http.blob(`/invoices/${id}/pdf`),
  summary: () => http.get<InvoiceSummary>('/invoices/summary'),
  sales: (period: SalesPeriod) => http.get<SalesReport>(`/invoices/sales?period=${period}`),
  pay: (id: string) => http.post<{ invoice: InvoiceDetail }>(`/invoices/${id}/pay`, {}).then(one),
  unpay: (id: string) => http.post<{ invoice: InvoiceDetail }>(`/invoices/${id}/unpay`, {}).then(one),
  assign: (id: string, groupId: string) =>
    http.patch<{ invoice: InvoiceDetail }>(`/invoices/${id}/assign`, { groupId }).then(one),
  unassign: (id: string) => http.post<{ invoice: InvoiceDetail }>(`/invoices/${id}/unassign`, {}).then(one),
  setAmount: (id: string, amount: number) =>
    http.patch<{ invoice: InvoiceDetail }>(`/invoices/${id}/amount`, { amount }).then(one),
};
