import { pool } from '../config/db';
import type { Role } from './User';

export interface ProfileGroup {
  id: string;
  name: string;
  is_leader: boolean;
  leader_name: string | null;
  members: { id: string; name: string }[];
}

export interface ProfileData {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  specialties: string[];
  last_login_at: Date | null;
  created_at: Date;
  trucks: { id: string; number: number }[];
  groups: ProfileGroup[];
  stats: { open_orders: number; finished_orders: number; created_orders: number };
  active_sessions: number;
}

export const ProfileModel = {
  async get(userId: string): Promise<ProfileData | null> {
    const { rows } = await pool.query<ProfileData>(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.specialties, u.last_login_at, u.created_at,
              COALESCE((SELECT json_agg(json_build_object('id', t.id, 'number', t.number) ORDER BY t.number)
                        FROM truck_assignments ta JOIN trucks t ON t.id = ta.truck_id
                        WHERE ta.user_id = u.id), '[]'::json) AS trucks,
              COALESCE((
                SELECT json_agg(json_build_object(
                         'id', g.id, 'name', g.name, 'is_leader', (g.leader_id = u.id), 'leader_name', l.name,
                         'members', COALESCE((SELECT json_agg(json_build_object('id', mu.id, 'name', mu.name) ORDER BY mu.name)
                                              FROM work_group_members gm JOIN users mu ON mu.id = gm.user_id
                                              WHERE gm.group_id = g.id), '[]'::json)
                       ) ORDER BY g.name)
                FROM work_groups g
                LEFT JOIN users l ON l.id = g.leader_id
                WHERE g.is_active AND (g.leader_id = u.id
                  OR EXISTS (SELECT 1 FROM work_group_members gm WHERE gm.group_id = g.id AND gm.user_id = u.id))
              ), '[]'::json) AS groups,
              json_build_object(
                'open_orders', (SELECT count(*)::int FROM work_orders wo
                                 WHERE wo.is_active AND wo.status <> 'finished' AND wo.group_id IN (
                                   SELECT group_id FROM work_group_members WHERE user_id = u.id
                                   UNION SELECT id FROM work_groups WHERE leader_id = u.id)),
                'finished_orders', (SELECT count(*)::int FROM work_orders wo
                                     WHERE wo.is_active AND wo.status = 'finished' AND wo.group_id IN (
                                       SELECT group_id FROM work_group_members WHERE user_id = u.id
                                       UNION SELECT id FROM work_groups WHERE leader_id = u.id)),
                'created_orders', (SELECT count(*)::int FROM work_orders wo WHERE wo.created_by = u.id)
              ) AS stats,
              (SELECT count(*)::int FROM refresh_tokens r
                WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.expires_at > now()) AS active_sessions
       FROM users u WHERE u.id = $1::uuid`,
      [userId],
    );
    return rows[0] ?? null;
  },

  // Solo datos personales. Correo, rol y habilidades los administra el admin en Empleados.
  async updateBasic(userId: string, name: string, phone: string | null) {
    await pool.query('UPDATE users SET name = $2::text, phone = $3::text WHERE id = $1::uuid', [userId, name, phone]);
  },
};
