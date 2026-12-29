import type { ExternalItem, MachineOverlap, OrderMachine } from './machine';
import type { RoutePlan } from './geo';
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
  route_plan: RoutePlan | null;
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
  entry_time: string | null;
  exit_time: string | null;
  final_price: number | null;
  price_pending: boolean;
  finished_at: string | null;
    estimate_decision: 'pending' | 'accepted' | 'rejected' | null;
  source_order_id: string | null;
  source_number: number | null;
  follow_up_id: string | null;
  follow_up_number: number | null;
    has_overlap: boolean;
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

export interface OrderFile { id: string; kind: 'image' | 'video'; mime: string; phase: 'before' | 'after'; url: string | null }

export interface OrderEvent {
  id: string;
  kind: 'status' | 'finish' | 'reopen' | 'decision'
  from_status: OrderStatus | null;
  to_status: OrderStatus | null;
  note: string | null;
  data: {
    entry_time?: string | null; exit_time?: string | null; price?: number | null;
    price_pending?: boolean; new_date?: string; decision?: string;
  } | null;
  created_at: string;
  user_name: string | null;
}

export interface MaterialOverlap {
  product_id: string;
  product_name: string;
  stock: number;
  this_quantity: number;
  orders: { id: string; number: number; name: string; quantity: number }[];
}
export interface WorkOrderDetail extends WorkOrder {
  can_operate: boolean;
  materials: OrderMaterial[];
  files: OrderFile[];
  events: OrderEvent[];
  overlaps: MaterialOverlap[];
  machines: OrderMachine[];
  machine_overlaps: MachineOverlap[];
  external_items: ExternalItem[];
  can_decide: boolean;
}

export interface FinishInput {
  entryTime: string;
  exitTime: string;
  priceMode: 'amount' | 'pending';
  price?: number;
  externalItems?: ExternalItem[];
}

export interface ReopenInput { reason: string; scheduledDate: string }

export interface OrderStats {
  total: number;
  unscheduled: number;
  pending: number;
  in_truck: number;
  en_route: number;
  in_progress: number;
  finished: number;
  awaiting: number;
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
  routePlan?: RoutePlan | null;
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
  machineIds: string[];
}

export interface WorkOrderFilters {
  q?: string;
  status?: OrderStatus | 'unscheduled' | 'awaiting';
  groupId?: string;
  serviceType?: ServiceType;
  mark?: OrderMark;
  customerId?: string;
  page: number;
  pageSize: number;
}

export interface DecisionInput {
  decision: 'accepted' | 'rejected' | 'pending';
  scheduledDate?: string;
  groupId?: string | null;
  note?: string;
}