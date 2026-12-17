export interface Customer {
  id: string;
  contact_name: string | null;
  property_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  door_number: string | null;
  is_banned: boolean;
  ban_reason: string | null;
  banned_at: string | null;
  created_at: string;
  orders_total: number;
  orders_open: number;
}

export interface CustomerPage {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
  stats: { total: number; banned: number; open_orders: number };
}

export interface CustomerInput {
  contactName?: string;
  propertyName?: string;
  phone?: string;
  email?: string;
  address?: string;
  doorNumber?: string;
}

export interface CustomerFilters {
  q?: string;
  status?: 'active' | 'banned';
  page: number;
  pageSize: number;
}