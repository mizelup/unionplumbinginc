import type { Role } from './auth';

export type Specialty =
  | 'plumber' | 'boiler_technician' | 'gas' | 'camera' | 'jet_service' | 'backflow' | 'snake';

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  specialties: Specialty[];
  last_login_at: string | null;
  created_at: string;
  trucks: { id: string; number: number }[];
  groups: { id: string; name: string }[];
}

export interface EmployeeInput {
  name: string;
  email: string;
  phone?: string;
  role: Role;
  specialties: Specialty[];
  truckIds: string[];
}