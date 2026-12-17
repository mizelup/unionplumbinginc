export type StockStatus = 'low' | 'out' | 'normal';
export type PriceStatus = 'auto' | 'pending_review' | 'approved';

// Los campos de precio son opcionales: el backend no los envía a los encargados de camión
export interface Product {
  id: string;
  code: string;
  name: string;
  category_id: string;
  category_name: string;
  supplier: string | null;
  image_url: string | null;
  stock: number;
  min_stock: number | null;
  stock_status: StockStatus;
  purchased_at: string;
  purchase_price?: string;
  tax_amount?: string;
  sale_price?: string | null;
  price_status?: PriceStatus;
  profit?: string | null;
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProductInput {
  code: string;
  name: string;
  categoryId: string;
  supplier?: string;
  purchasePrice: number;
  stock: number;
  minStock: number | null;
  purchasedAt: string;
}

export interface ProductFilters {
  q?: string;
  categoryId?: string;
  stockStatus?: StockStatus;
  priceStatus?: 'pending_review';
  page: number;
  pageSize: number;
}

export interface PriceHistoryEntry {
  id: string;
  purchase_price: string;
  tax_amount: string;
  sale_price: string | null;
  price_status: PriceStatus;
  purchased_at: string;
  created_at: string;
  created_by_name: string | null;
  profit?: string | null;
}

export interface PricePreview {
  purchase_price: string;
  tax_amount: string;
  cost_with_tax: string;
  sale_price: string | null;
  price_status: 'auto' | 'pending_review';
  profit: string | null;
}