export interface Truck {
  id: string;
  number: number;
  is_active: boolean;
  owners: { id: string; name: string }[];
  item_count: number;
  unit_count: number;
  can_edit: boolean;
}

export interface TrucksOverview {
  trucks: Truck[];
  warehouse: { products: number; units: number };
}

export interface TruckItem {
  product_id: string;
  code: string;
  name: string;
  image_url: string | null;
  quantity: number;
  warehouse_stock: number;
}

export interface StockMovement {
  id: string;
  type: 'load' | 'delivery';
  quantity: number;
  note: string | null;
  created_at: string;
  product_code: string;
  product_name: string;
  user_name: string | null;
}

export interface StockLineInput { productId: string; quantity: number }