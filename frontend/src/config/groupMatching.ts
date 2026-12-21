import type { Specialty } from '../types/employee';
import type { WorkGroup } from '../types/group';
import type { PlumbingType, ServiceType } from '../types/workOrder';
import { plumbingTypeLabels, serviceTypeLabels } from './workOrders';

// Servicio → especialidades que cuentan como "experiencia".
// Electricidad y Construction bombs no tienen especialidad equivalente: no se filtran.
const bySpecialty: Partial<Record<ServiceType, Specialty[]>> = {
  boiler: ['boiler_technician'],
  jet_service: ['jet_service'],
  snake_service: ['snake'],
  gas_city_inspections: ['gas'],
};

const byPlumbing: Record<PlumbingType, Specialty[]> = {
  boiler: ['boiler_technician'],
  interior_drain: ['plumber'],
  exterior: ['plumber'],
  pressure_interior: ['plumber'],
  pressure_exterior: ['plumber'],
};

export function requiredSpecialties(service: ServiceType, plumbing?: PlumbingType | '' | null): Specialty[] {
  if (service === 'plumbing') return plumbing ? byPlumbing[plumbing] : ['plumber'];
  return bySpecialty[service] ?? [];
}

export function areaName(service: ServiceType, plumbing?: PlumbingType | '' | null) {
  return service === 'plumbing' && plumbing ? plumbingTypeLabels[plumbing] : serviceTypeLabels[service];
}

// Un grupo tiene experiencia si al menos un integrante tiene alguna de las especialidades requeridas
export function hasExperience(group: WorkGroup, required: Specialty[]) {
  return required.length === 0 || group.members.some((m) => m.specialties?.some((s) => required.includes(s)));
}