export type InvoiceKind = 'customer' | 'materials';
export type InvoiceStatus = 'pending' | 'overdue' | 'paid' | 'assigned';

export interface Invoice {
  id: string;
  number: number;
  kind: InvoiceKind;
  order_id: string;
  order_number: number;
  order_name: string;
  place: string | null;
  order_group_id: string | null;
  order_group_name: string | null;
  group_id: string | null;      // grupo asignado (solo materiales)
  group_name: string | null;
  status: InvoiceStatus;
  amount: number | null;
  hours: number | null;
  issued_at: string;
  due_date: string | null;       // YYYY-MM-DD (solo cliente)
  paid_at: string | null;
  assigned_at: string | null;
  item_count: number;
}

export interface InvoiceItem {
  id: string;
  product_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
}

export interface InvoiceDetail extends Invoice {
  items: InvoiceItem[];
  profit: number;
}

export interface InvoiceStats {
  total: number;
  pending: number;
  overdue: number;
  paid: number;
  materials_pending: number;
  materials_assigned: number;
  pending_amount: number;
  overdue_amount: number;
  paid_amount: number;
  assigned_amount: number;
}

export interface InvoicePage {
  items: Invoice[];
  total: number;
  page: number;
  pageSize: number;
  stats: InvoiceStats;
}

export interface InvoiceFilters {
  q?: string;
  kind?: InvoiceKind;
  status?: InvoiceStatus;
  groupId?: string;
  page: number;
  pageSize: number;
}

export interface ProductProfit { product_id: string; name: string; units: number; revenue: number; profit: number }

export interface InvoiceSummary { stats: InvoiceStats; products: ProductProfit[] }

export type SalesPeriod = 'day' | 'month' | 'year';
export interface SalesPoint { date: string; total: number }
export interface SalesReport {
  period: SalesPeriod;
  current: SalesPoint[];
  previous: SalesPoint[];
  total: number;
  previous_total: number;
}
