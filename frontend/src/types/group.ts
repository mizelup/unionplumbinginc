import type { Role } from './auth';
import type { Specialty } from './employee';

export interface WorkGroup {
  id: string;
  name: string;
  leader_id: string | null;
  leader_name: string | null;
  created_at: string;
  members: { id: string; name: string; role: Role; specialties: Specialty[] }[];
}

export interface GroupInput {
  name: string;
  leaderId: string;
  memberIds: string[];
}