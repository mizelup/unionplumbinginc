import type { Role } from './auth';

export interface WorkGroup {
  id: string;
  name: string;
  leader_id: string | null;
  leader_name: string | null;
  created_at: string;
  members: { id: string; name: string; role: Role }[];
}

export interface GroupInput {
  name: string;
  leaderId: string;
  memberIds: string[];
}