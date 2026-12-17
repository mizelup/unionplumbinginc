export type OrderStatus = 'pending' | 'in_truck' | 'en_route' | 'in_progress' | 'finished';
export type OrderMark = 'rejected' | 'incomplete' | 'unpaid' | 'paid';
export type ServiceMode = 'normal' | 'subcontract';
export type OrderKind = 'estimate' | 'repair';
export type ServiceType =
  | 'electricity' | 'boiler' | 'plumbing' | 'jet_service' | 'snake_service' | 'construction_bombs' | 'gas_city_inspections';
export type PlumbingType = 'boiler' | 'interior_drain' | 'exterior' | 'pressure_interior' | 'pressure_exterior';
export type Route = '01' | '02' | '03';
export type UnionEmergencyType = 'after_hours' | 'company_covered';

export interface WorkOrder {
  id: string;
  number: number;
  name: string;
  description: string | null;
  service_mode: ServiceMode;
  customer_id: string | null;
  property_name: string | null;
  contact_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_address: string | null;
  door_number: string | null;
  sub_company: string | null;
  sub_phone: string | null;
  sub_by: string | null;
  sub_address: string | null;
  order_kind: OrderKind;
  estimate_work_type: string | null;
  service_type: ServiceType;
  plumbing_type: PlumbingType | null;
  scheduled_date: string;
  start_time: string | null;
  route: Route | null;
  office_order_by: string | null;
  union_order_by: string | null;
  management: string | null;
  property_emergency: boolean;
  union_emergency: boolean;
  union_emergency_type: UnionEmergencyType | null;
  employee_note: string | null;
  company_note?: string | null; // no llega a los encargados de camión
  group_id: string | null;
  group_name: string | null;
  status: OrderStatus;
  marks: OrderMark[];
  created_at: string;
  material_count: number;
  file_count: number;
}

export interface OrderMaterial {
  product_id: string;
  code: string;
  name: string;
  image_url: string | null;
  quantity: number;
  stock: number;
}

export interface OrderFile { id: string; kind: 'image' | 'video'; mime: string; url: string | null }

export interface WorkOrderDetail extends WorkOrder {
  materials: OrderMaterial[];
  files: OrderFile[];
}

export interface OrderStats {
  total: number;
  unscheduled: number;
  pending: number;
  in_truck: number;
  en_route: number;
  in_progress: number;
  finished: number;
}

export interface WorkOrderPage {
  items: WorkOrder[];
  total: number;
  page: number;
  pageSize: number;
  stats: OrderStats;
}

export interface WorkOrderInput {
  name: string;
  description?: string;
  serviceMode: ServiceMode;
  customerId?: string;
  subCompany?: string;
  subPhone?: string;
  subBy?: string;
  subAddress?: string;
  orderKind: OrderKind;
  estimateWorkType?: string;
  serviceType: ServiceType;
  plumbingType?: PlumbingType;
  scheduledDate: string;
  startTime?: string;
  route?: Route;
  officeOrderBy?: string;
  unionOrderBy?: string;
  management?: string;
  propertyEmergency: boolean;
  unionEmergency: boolean;
  unionEmergencyType?: UnionEmergencyType;
  employeeNote?: string;
  companyNote?: string;
  groupId: string | null;
  materials: { productId: string; quantity: number }[];
}

export interface WorkOrderFilters {
  q?: string;
  status?: OrderStatus | 'unscheduled';
  groupId?: string;
  serviceType?: ServiceType;
  mark?: OrderMark;
  customerId?: string;
  page: number;
  pageSize: number;
}