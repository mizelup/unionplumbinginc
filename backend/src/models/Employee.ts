import { pool, withTransaction } from '../config/db';
import type { Role } from './User';

export type Specialty =
  | 'plumber' | 'boiler_technician' | 'gas' | 'camera' | 'jet_service' | 'backflow' | 'snake';

export interface EmployeeRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  specialties: Specialty[];
  last_login_at: Date | null;
  created_at: Date;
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

const SELECT = `
  SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.specialties,
         u.last_login_at, u.created_at,
         COALESCE((SELECT json_agg(json_build_object('id', t.id, 'number', t.number) ORDER BY t.number)
                   FROM truck_assignments ta JOIN trucks t ON t.id = ta.truck_id
                   WHERE ta.user_id = u.id), '[]'::json) AS trucks,
         COALESCE((SELECT json_agg(json_build_object('id', g.id, 'name', g.name) ORDER BY g.name)
                   FROM work_group_members m JOIN work_groups g ON g.id = m.group_id
                   WHERE m.user_id = u.id AND g.is_active), '[]'::json) AS groups
  FROM users u`;

export const EmployeeModel = {
  async findAll() {
    const { rows } = await pool.query<EmployeeRow>(`${SELECT} ORDER BY u.is_active DESC, u.name`);
    return rows;
  },

  async findById(id: string) {
    const { rows } = await pool.query<EmployeeRow>(`${SELECT} WHERE u.id = $1`, [id]);
    return rows[0] ?? null;
  },

  async create(data: EmployeeInput & { passwordHash: string }) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO users (name, email, phone, role, password_hash, specialties)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [data.name, data.email, data.phone ?? null, data.role, data.passwordHash, data.specialties],
      );
      const id = rows[0].id;
      if (data.truckIds.length) {
        await c.query(
          'INSERT INTO truck_assignments (user_id, truck_id) SELECT $1::uuid, unnest($2::uuid[])',
          [id, data.truckIds],
        );
      }
      return id;
    });
  },

  async update(id: string, data: EmployeeInput) {
    await withTransaction(async (c) => {
      await c.query(
        'UPDATE users SET name = $2, email = $3, phone = $4, role = $5, specialties = $6 WHERE id = $1',
        [id, data.name, data.email, data.phone ?? null, data.role, data.specialties],
      );
      await c.query('DELETE FROM truck_assignments WHERE user_id = $1', [id]);
      if (data.truckIds.length) {
        await c.query(
          'INSERT INTO truck_assignments (user_id, truck_id) SELECT $1::uuid, unnest($2::uuid[])',
          [id, data.truckIds],
        );
      }
    });
  },

  async setActive(id: string, isActive: boolean) {
    await pool.query('UPDATE users SET is_active = $2 WHERE id = $1', [id, isActive]);
  },

  async countActive(ids: string[]) {
    const { rows } = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM users WHERE is_active AND id = ANY($1::uuid[])',
      [ids],
    );
    return Number(rows[0].count);
  },
};