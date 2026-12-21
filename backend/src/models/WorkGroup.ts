import { pool, withTransaction } from '../config/db';
import type { Role } from './User';

export interface WorkGroupRow {
  id: string;
  name: string;
  leader_id: string | null;
  leader_name: string | null;
  created_at: Date;
  members: { id: string; name: string; role: Role; specialties: string[] }[];
}

interface GroupData { name: string; leaderId: string; memberIds: string[] }

const SELECT = `
  SELECT g.id, g.name, g.leader_id, l.name AS leader_name, g.created_at,
         COALESCE((SELECT json_agg(
                     json_build_object('id', u.id, 'name', u.name, 'role', u.role, 'specialties', u.specialties)
                     ORDER BY u.name)
                   FROM work_group_members m JOIN users u ON u.id = m.user_id
                   WHERE m.group_id = g.id), '[]'::json) AS members
  FROM work_groups g LEFT JOIN users l ON l.id = g.leader_id`;

export const WorkGroupModel = {
  async findAll() {
    const { rows } = await pool.query<WorkGroupRow>(`${SELECT} WHERE g.is_active ORDER BY g.name`);
    return rows;
  },

  async findById(id: string) {
    const { rows } = await pool.query<WorkGroupRow>(`${SELECT} WHERE g.id = $1 AND g.is_active`, [id]);
    return rows[0] ?? null;
  },

  async nameTaken(name: string, excludeId?: string) {
    const { rows } = await pool.query(
      `SELECT 1 FROM work_groups
       WHERE is_active AND lower(name) = lower($1) AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
      [name, excludeId ?? null],
    );
    return rows.length > 0;
  },

  async create(data: GroupData) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{ id: string }>(
        'INSERT INTO work_groups (name, leader_id) VALUES ($1, $2) RETURNING id',
        [data.name, data.leaderId],
      );
      const id = rows[0].id;
      await c.query(
        'INSERT INTO work_group_members (group_id, user_id) SELECT $1::uuid, unnest($2::uuid[])',
        [id, data.memberIds],
      );
      return id;
    });
  },

  async update(id: string, data: GroupData) {
    await withTransaction(async (c) => {
      await c.query('UPDATE work_groups SET name = $2, leader_id = $3 WHERE id = $1', [id, data.name, data.leaderId]);
      await c.query('DELETE FROM work_group_members WHERE group_id = $1', [id]);
      await c.query(
        'INSERT INTO work_group_members (group_id, user_id) SELECT $1::uuid, unnest($2::uuid[])',
        [id, data.memberIds],
      );
    });
  },

  async addMember(groupId: string, userId: string) {
    await pool.query(
      'INSERT INTO work_group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [groupId, userId],
    );
  },

  async archive(id: string) {
    const { rowCount } = await pool.query(
      'UPDATE work_groups SET is_active = false WHERE id = $1 AND is_active',
      [id],
    );
    return (rowCount ?? 0) > 0;
  },
};