import { pool } from '../config/db';
import { escapeLike } from '../utils/sql';

export type MachineStatus = 'available' | 'maintenance';
export type MachineEffectiveStatus = 'available' | 'in_use' | 'maintenance';

export interface MachineRow {
  id: string;
  code: string;
  name: string;
  serial: string | null;
  notes: string | null;
  status: MachineStatus;
  effective_status: MachineEffectiveStatus; // "en uso" se calcula: está en una orden que ya salió del taller
  current_order_id: string | null;
  current_order_number: number | null;
}

export interface MachineFilters {
  q?: string;
  status?: MachineEffectiveStatus;
  page: number;
  pageSize: number;
}

// En uso = asignada a una orden activa que ya está en camión, en camino o en progreso
const BASE = `
  SELECT m.id, m.code, m.name, m.serial, m.notes, m.status,
         CASE WHEN m.status = 'maintenance' THEN 'maintenance'
              WHEN cur.id IS NOT NULL THEN 'in_use' ELSE 'available' END AS effective_status,
         cur.id AS current_order_id, cur.number AS current_order_number
  FROM machines m
  LEFT JOIN LATERAL (
    SELECT wo.id, wo.number
    FROM work_order_machines wm JOIN work_orders wo ON wo.id = wm.order_id
    WHERE wm.machine_id = m.id AND wo.is_active AND wo.status IN ('in_truck', 'en_route', 'in_progress')
    ORDER BY wo.scheduled_date LIMIT 1
  ) cur ON true
  WHERE m.is_active`;

export const MachineModel = {
  async findPage(f: MachineFilters) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (f.q) {
      params.push(`%${escapeLike(f.q)}%`);
      where.push(`(t.code ILIKE $${params.length} OR t.name ILIKE $${params.length} OR t.serial ILIKE $${params.length})`);
    }
    if (f.status) {
      params.push(f.status);
      where.push(`t.effective_status = $${params.length}::text`);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [list, count] = await Promise.all([
      pool.query<MachineRow>(
        `SELECT t.* FROM (${BASE}) t ${clause} ORDER BY t.name, t.code LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, f.pageSize, (f.page - 1) * f.pageSize],
      ),
      pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM (${BASE}) t ${clause}`, params),
    ]);
    return { rows: list.rows, total: Number(count.rows[0].count) };
  },

  async findById(id: string) {
    const { rows } = await pool.query<MachineRow>(`SELECT t.* FROM (${BASE}) t WHERE t.id = $1::uuid`, [id]);
    return rows[0] ?? null;
  },

  async codeTaken(code: string, exceptId?: string) {
    const { rows } = await pool.query(
      'SELECT 1 FROM machines WHERE is_active AND code = $1::text AND ($2::uuid IS NULL OR id <> $2::uuid)',
      [code, exceptId ?? null],
    );
    return rows.length > 0;
  },

  async create(d: { code: string; name: string; serial: string | null; notes: string | null; status: MachineStatus }) {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO machines (code, name, serial, notes, status) VALUES ($1::text, $2::text, $3::text, $4::text, $5::text) RETURNING id`,
      [d.code, d.name, d.serial, d.notes, d.status],
    );
    return rows[0].id;
  },

  async update(id: string, d: { code: string; name: string; serial: string | null; notes: string | null; status: MachineStatus }) {
    const { rowCount } = await pool.query(
      `UPDATE machines SET code = $2::text, name = $3::text, serial = $4::text, notes = $5::text, status = $6::text, updated_at = now()
       WHERE id = $1::uuid AND is_active`,
      [id, d.code, d.name, d.serial, d.notes, d.status],
    );
    return !!rowCount;
  },

  // ¿Está en alguna orden que todavía no se finaliza?
  async inOpenOrders(id: string) {
    const { rows } = await pool.query<{ number: number }>(
      `SELECT wo.number FROM work_order_machines wm JOIN work_orders wo ON wo.id = wm.order_id
       WHERE wm.machine_id = $1::uuid AND wo.is_active AND wo.status <> 'finished' ORDER BY wo.number LIMIT 5`,
      [id],
    );
    return rows.map((r) => r.number);
  },

  async archive(id: string) {
    const { rowCount } = await pool.query('UPDATE machines SET is_active = false, updated_at = now() WHERE id = $1::uuid AND is_active', [id]);
    return !!rowCount;
  },

  // Para validar una orden: cuántas existen y cuáles están en mantenimiento
  async check(ids: string[]) {
    const { rows } = await pool.query<{ id: string; name: string; status: MachineStatus }>(
      'SELECT id, name, status FROM machines WHERE is_active AND id = ANY($1::uuid[])',
      [ids],
    );
    return rows;
  },
};
