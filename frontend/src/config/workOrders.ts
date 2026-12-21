import type {
  OrderKind, OrderMark, OrderStatus, PlumbingType, Route, ServiceType, UnionEmergencyType,
} from '../types/workOrder';

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const orderCode = (n: number) => `WO-${String(n).padStart(4, '0')}`;

export const statusInfo: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pendiente', tone: 'warning' },
  in_truck: { label: 'En camión', tone: 'neutral' },
  en_route: { label: 'En camino', tone: 'info' },
  in_progress: { label: 'En progreso', tone: 'info' },
  finished: { label: 'Finalizada', tone: 'success' },
};

export const markInfo: Record<OrderMark, { label: string; tone: Tone }> = {
  rejected: { label: 'Rechazada', tone: 'danger' },
  incomplete: { label: 'Incompleta', tone: 'warning' },
  unpaid: { label: 'No pagada', tone: 'danger' },
  paid: { label: 'Pagada', tone: 'success' },
};

export const serviceTypeLabels: Record<ServiceType, string> = {
  electricity: 'Electricidad',
  boiler: 'Boiler',
  plumbing: 'Plomería',
  jet_service: 'Jet service',
  snake_service: 'Snake service',
  construction_bombs: 'Construction bombs',
  gas_city_inspections: 'Gas city inspections',
};

export const plumbingTypeLabels: Record<PlumbingType, string> = {
  boiler: 'Plomería de boiler',
  interior_drain: 'Drenaje interior',
  exterior: 'Plomería exterior',
  pressure_interior: 'Presión interior',
  pressure_exterior: 'Presión exterior',
};

export const kindLabels: Record<OrderKind, string> = { estimate: 'Estimado', repair: 'Reparación' };
export const routeOptions: Route[] = ['01', '02', '03'];
export const unionEmergencyLabels: Record<UnionEmergencyType, string> = {
  after_hours: 'Fuera de horario',
  company_covered: 'Cubierta por la empresa',
};

export const flowSteps: OrderStatus[] = ['pending', 'in_truck', 'en_route', 'in_progress', 'finished'];

// Texto del botón que avanza al siguiente estado
export const advanceLabel: Partial<Record<OrderStatus, string>> = {
  pending: 'Marcar en camión',
  in_truck: 'Marcar en camino',
  en_route: 'Iniciar trabajo',
};