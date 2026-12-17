import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../config/db';
import { escapeLike } from '../utils/sql';

export const ORDER_COLUMNS = [
  'name', 'description', 'service_mode', 'customer_id', 'sub_company', 'sub_phone', 'sub_by', 'sub_address',
  'order_kind', 'estimate_work_type', 'service_type', 'plumbing_type', 'scheduled_date', 'start_time', 'route',
  'office_order_by', 'union_order_by', 'management', 'property_emergency', 'union_emergency',
  'union_emergency_type', 'employee_note', 'company_note', 'group_id',
] as const;

export type OrderData = Record<(typeof ORDER_COLUMNS)[number], string | boolean | null>;
export interface MaterialLine { productId: string; quantity: number }

export interface WorkOrderRow {
  id: string;
  number: number;
  name: string;
  description: string | null;
  service_mode: 'normal' | 'subcontract';
  customer_id: string | null;
  property_name: string | null;
  contact_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_address: string | null;
  door_number: string | null;
  sub_company: string | null;
  sub_phone: string | null;
  sub_by: string | null;
  sub_address: string | null;
  order_kind: 'estimate' | 'repair';
  estimate_work_type: string | null;
  service_type: string;
  plumbing_type: string | null;
  scheduled_date: string;
  start_time: string | null;
  route: string | null;
  office_order_by: string | null;
  union_order_by: string | null;
  management: string | null;
  property_emergency: boolean;
  union_emergency: boolean;
  union_emergency_type: string | null;
  employee_note: string | null;
  company_note: string | null;
  group_id: string | null;
  group_name: string | null;
  status: string;
  marks: string[];
  created_at: Date;
  material_count: number;
  file_count: number;
}

export interface OrderFilters {
  q?: string;
  status?: string;
  groupId?: string;
  customerId?: string;
  serviceType?: string;
  mark?: string;
  unscheduled?: 'true';
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

const SELECT = `
  SELECT wo.id, wo.number, wo.name, wo.description, wo.service_mode, wo.customer_id,
         c.property_name, c.contact_name, c.phone AS customer_phone, c.email AS customer_email,
         c.address AS customer_address, c.door_number,
         wo.sub_company, wo.sub_phone, wo.sub_by, wo.sub_address,
         wo.order_kind, wo.estimate_work_type, wo.service_type, wo.plumbing_type,
         to_char(wo.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
         to_char(wo.start_time, 'HH24:MI') AS start_time, wo.route,
         wo.office_order_by, wo.union_order_by, wo.management,
         wo.property_emergency, wo.union_emergency, wo.union_emergency_type,
         wo.employee_note, wo.company_note, wo.group_id, g.name AS group_name,
         wo.status, wo.marks, wo.created_at,
         (SELECT count(*)::int FROM work_order_materials m WHERE m.order_id = wo.id) AS material_count,
         (SELECT count(*)::int FROM work_order_files f WHERE f.order_id = wo.id) AS file_count
  FROM work_orders wo
  LEFT JOIN customers c ON c.id = wo.customer_id
  LEFT JOIN work_groups g ON g.id = wo.group_id`;

const FROM = `FROM work_orders wo LEFT JOIN customers c ON c.id = wo.customer_id`;

// scopeUserId: un encargado de camión solo ve las órdenes de los grupos a los que pertenece
function buildWhere(f: Partial<OrderFilters>, scopeUserId?: string) {
  const where = ['wo.is_active'];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (scopeUserId) add('wo.group_id IN (SELECT group_id FROM work_group_members WHERE user_id = ?)', scopeUserId);
  if (f.q) {
    add(
      `(wo.name ILIKE ? OR ('WO-' || lpad(wo.number::text, 4, '0')) ILIKE ? OR c.property_name ILIKE ?
        OR c.contact_name ILIKE ? OR wo.sub_company ILIKE ?)`,
      `%${escapeLike(f.q)}%`,
    );
  }
  if (f.status) add('wo.status = ?', f.status);
  if (f.groupId) add('wo.group_id = ?', f.groupId);
  if (f.customerId) add('wo.customer_id = ?', f.customerId);
  if (f.serviceType) add('wo.service_type = ?', f.serviceType);
  if (f.mark) add('? = ANY(wo.marks)', f.mark);
  if (f.unscheduled) where.push(`wo.group_id IS NULL AND wo.status <> 'finished'`);
  if (f.from) add('wo.scheduled_date >= ?::date', f.from);
  if (f.to) add('wo.scheduled_date <= ?::date', f.to);

  return { clause: `WHERE ${where.join(' AND ')}`, params };
}

async function replaceMaterials(c: PoolClient, orderId: string, lines: MaterialLine[]) {
  await c.query('DELETE FROM work_order_materials WHERE order_id = $1', [orderId]);
  if (!lines.length) return;
  await c.query(
    `INSERT INTO work_order_materials (order_id, product_id, quantity)
     SELECT $1::uuid, unnest($2::uuid[]), unnest($3::int[])`,
    [orderId, lines.map((l) => l.productId), lines.map((l) => l.quantity)],
  );
}

export const WorkOrderModel = {
  async findPage(f: OrderFilters, scopeUserId?: string) {
    const { clause, params } = buildWhere(f, scopeUserId);
    const [list, count] = await Promise.all([
      pool.query<WorkOrderRow>(
        `${SELECT} ${clause} ORDER BY wo.scheduled_date DESC, wo.number DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, f.pageSize, (f.page - 1) * f.pageSize],
      ),
      pool.query<{ count: string }>(`SELECT count(*)::text AS count ${FROM} ${clause}`, params),
    ]);
    return { rows: list.rows, total: Number(count.rows[0].count) };
  },

  async stats(scopeUserId?: string) {
    const { clause, params } = buildWhere({}, scopeUserId);
    const { rows } = await pool.query<Record<string, number>>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE wo.group_id IS NULL AND wo.status <> 'finished')::int AS unscheduled,
              count(*) FILTER (WHERE wo.status = 'pending')::int AS pending,
              count(*) FILTER (WHERE wo.status = 'in_truck')::int AS in_truck,
              count(*) FILTER (WHERE wo.status = 'en_route')::int AS en_route,
              count(*) FILTER (WHERE wo.status = 'in_progress')::int AS in_progress,
              count(*) FILTER (WHERE wo.status = 'finished')::int AS finished
       ${FROM} ${clause}`,
      params,
    );
    return rows[0];
  },

  async findById(id: string, scopeUserId?: string) {
    const scope = scopeUserId
      ? 'AND wo.group_id IN (SELECT group_id FROM work_group_members WHERE user_id = $2)'
      : '';
    const { rows } = await pool.query<WorkOrderRow>(
      `${SELECT} WHERE wo.id = $1 AND wo.is_active ${scope}`,
      scopeUserId ? [id, scopeUserId] : [id],
    );
    return rows[0] ?? null;
  },

  async materials(orderId: string) {
    const { rows } = await pool.query<{
      product_id: string; code: string; name: string; image_path: string | null; quantity: number; stock: number;
    }>(
      `SELECT m.product_id, p.code, p.name, p.image_path, m.quantity, p.stock
       FROM work_order_materials m JOIN products p ON p.id = m.product_id
       WHERE m.order_id = $1 ORDER BY p.name`,
      [orderId],
    );
    return rows;
  },

  async activeProductCount(ids: string[]) {
    const { rows } = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM products WHERE is_active AND id = ANY($1::uuid[])',
      [ids],
    );
    return Number(rows[0].count);
  },

  async create(d: OrderData, materials: MaterialLine[], userId: string) {
    return withTransaction(async (c) => {
      const cols = ORDER_COLUMNS.join(', ');
      const marks = ORDER_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO work_orders (${cols}, created_by) VALUES (${marks}, $${ORDER_COLUMNS.length + 1}) RETURNING id`,
        [...ORDER_COLUMNS.map((k) => d[k]), userId],
      );
      await replaceMaterials(c, rows[0].id, materials);
      return rows[0].id;
    });
  },

  async update(id: string, d: OrderData, materials: MaterialLine[]) {
    await withTransaction(async (c) => {
      const sets = ORDER_COLUMNS.map((k, i) => `${k} = $${i + 2}`).join(', ');
      await c.query(`UPDATE work_orders SET ${sets} WHERE id = $1`, [id, ...ORDER_COLUMNS.map((k) => d[k])]);
      await replaceMaterials(c, id, materials);
    });
  },

  async setGroup(id: string, groupId: string | null) {
    await pool.query('UPDATE work_orders SET group_id = $2 WHERE id = $1', [id, groupId]);
  },

  async setMarks(id: string, marks: string[]) {
    await pool.query('UPDATE work_orders SET marks = $2 WHERE id = $1', [id, marks]);
  },

  async archive(id: string) {
    const { rowCount } = await pool.query('UPDATE work_orders SET is_active = false WHERE id = $1 AND is_active', [id]);
    return (rowCount ?? 0) > 0;
  },

  // Archivos
  async files(orderId: string) {
    const { rows } = await pool.query<{ id: string; path: string; kind: 'image' | 'video'; mime: string }>(
      'SELECT id, path, kind, mime FROM work_order_files WHERE order_id = $1 ORDER BY created_at',
      [orderId],
    );
    return rows;
  },

  async countFiles(orderId: string) {
    const { rows } = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM work_order_files WHERE order_id = $1',
      [orderId],
    );
    return Number(rows[0].count);
  },

  async addFile(orderId: string, f: { path: string; kind: string; mime: string; size: number }, userId: string) {
    await pool.query(
      `INSERT INTO work_order_files (order_id, path, kind, mime, size_bytes, created_by) VALUES ($1,$2,$3,$4,$5,$6)`,
      [orderId, f.path, f.kind, f.mime, f.size, userId],
    );
  },

  async findFile(orderId: string, fileId: string) {
    const { rows } = await pool.query<{ id: string; path: string }>(
      'SELECT id, path FROM work_order_files WHERE id = $1 AND order_id = $2',
      [fileId, orderId],
    );
    return rows[0] ?? null;
  },

  async deleteFile(fileId: string) {
    await pool.query('DELETE FROM work_order_files WHERE id = $1', [fileId]);
  },
};