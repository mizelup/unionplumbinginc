import type { Role } from './auth';
import type { Specialty } from './employee';

export interface ProfileGroup {
  id: string;
  name: string;
  is_leader: boolean;
  leader_name: string | null;
  members: { id: string; name: string }[];
}

export interface Profile {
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
  groups: ProfileGroup[];
  stats: { open_orders: number; finished_orders: number; created_orders: number };
  active_sessions: number;
}

export interface UpdateProfileInput { name: string; phone?: string }
export interface ChangePasswordInput { currentPassword: string; newPassword: string }
