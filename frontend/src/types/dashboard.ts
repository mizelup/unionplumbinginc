export interface DashboardKpis {
  products: number;
  new_products_30d: number;
  low_stock: number;
  out_of_stock: number;
  categories: number;
  trucks: number;
  pending_review?: number;
  inventory_value?: string;
  potential_profit?: string;
  employees?: number;
}

export interface AttentionItem {
  id: string;
  code: string;
  name: string;
  category_name: string;
  image_url: string | null;
  stock: number;
  min_stock: number | null;
  stock_status: 'low' | 'out';
}

export interface DashboardSummary {
  kpis: DashboardKpis;
  by_category: { name: string; units: number; products: number }[];
  attention: AttentionItem[];
}