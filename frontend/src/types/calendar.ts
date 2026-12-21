
import type { OrderKind, OrderStatus, ServiceType } from './workOrder';
import type { RoutePlan } from './geo';
export interface CalendarMaterial { product_id: string; name: string; quantity: number }
export type CalendarViewMode = 'day' | 'week' | 'month';

// Solo lo que el calendario dibuja (el detalle completo se ve al abrir la orden)
export interface CalendarOrder {
  id: string;
  number: number;
  name: string;
  order_kind: OrderKind;
  service_type: ServiceType;
  status: OrderStatus;
  group_id: string | null;
  group_name: string | null;
  scheduled_date: string; // YYYY-MM-DD
  start_time: string | null; // HH:MM
  route: string | null;
  route_plan: RoutePlan | null; // ruta elegida en el mapa (orden a seguir)
  property_emergency: boolean;
  union_emergency: boolean;
  estimate_decision: 'pending' | 'accepted' | 'rejected' | null;
  place: string | null;
   materials: CalendarMaterial[];
  overlap: boolean;
}
