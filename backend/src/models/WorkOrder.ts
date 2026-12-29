import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../config/db';
import { escapeLike } from '../utils/sql';
import { InvoiceSync } from './Invoice';
import { reconcileStock } from './StockReservation';
import { ExternalItemModel, OrderMachineModel, type ExternalItem } from './OrderResources';

export const ORDER_COLUMNS = [
  'name', 'description', 'service_mode', 'customer_id', 'sub_company', 'sub_phone', 'sub_by', 'sub_address',
  'order_kind', 'estimate_work_type', 'service_type', 'plumbing_type', 'scheduled_date', 'start_time', 'route', 'route_plan',
  'office_order_by', 'union_order_by', 'management', 'property_emergency', 'union_emergency',
  'union_emergency_type', 'employee_note', 'company_note', 'group_id',
] as const;

export type OrderData = Record<(typeof ORDER_COLUMNS)[number], string | boolean | null>;
export interface MaterialLine { productId: string; quantity: number }
export interface FinishData { entryTime: string; exitTime: string; price: number | null; pending: boolean }
export type FilePhase = 'before' | 'after';
export type Decision = 'accepted' | 'rejected' | 'pending';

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
  route_plan: unknown | null;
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
  entry_time: string | null;
  exit_time: string | null;
  final_price: number | null;
  price_pending: boolean;
  finished_at: Date | null;
  estimate_decision: Decision | null;
  source_order_id: string | null;
  source_number: number | null;
  follow_up_id: string | null;
  follow_up_number: number | null;
  has_overlap: boolean;
  created_at: Date;
  material_count: number;
  file_count: number;
}

export interface OverlapRow {
  product_id: string;
  product_name: string;
  stock: number;
  this_quantity?: number;
  order_id: string;
  number: number;
  order_name: string;
  other_quantity: number;
}

export interface OrderFilters {
  q?: string;
  status?: string;
  groupId?: string;
  customerId?: string;
  serviceType?: string;
  mark?: string;
  decision?: string;
  unscheduled?: 'true';
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

// ── Alcance por grupo ─────────────────────────────────────────────────────────
// Si tu tabla guarda al encargado de otra forma, ajusta SOLO ledGroups. Ejemplo con bandera en miembros:
//   `SELECT group_id AS id FROM work_group_members WHERE user_id = ${p} AND is_leader`
const memberGroups = (p: string) => `SELECT group_id AS id FROM work_group_members WHERE user_id = ${p}`;
const ledGroups = (p: string) => `SELECT id FROM work_groups WHERE leader_id = ${p}`;
const scopeSql = (p: string) => `wo.group_id IN (${memberGroups(p)} UNION ${ledGroups(p)})`;

const SELECT = `
  SELECT wo.id, wo.number, wo.name, wo.description, wo.service_mode, wo.customer_id,
         c.property_name, c.contact_name, c.phone AS customer_phone, c.email AS customer_email,
         c.address AS customer_address, c.door_number,
         wo.sub_company, wo.sub_phone, wo.sub_by, wo.sub_address,
         wo.order_kind, wo.estimate_work_type, wo.service_type, wo.plumbing_type,
         to_char(wo.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
         to_char(wo.start_time, 'HH24:MI') AS start_time, wo.route, wo.route_plan,
         wo.office_order_by, wo.union_order_by, wo.management,
         wo.property_emergency, wo.union_emergency, wo.union_emergency_type,
         wo.employee_note, wo.company_note, wo.group_id, g.name AS group_name,
         wo.status, wo.marks,
         to_char(wo.entry_time, 'HH24:MI') AS entry_time, to_char(wo.exit_time, 'HH24:MI') AS exit_time,
         wo.final_price::float8 AS final_price, wo.price_pending, wo.finished_at,
         wo.estimate_decision, wo.source_order_id,
         (SELECT s.number FROM work_orders s WHERE s.id = wo.source_order_id) AS source_number,
         (SELECT f.id FROM work_orders f WHERE f.source_order_id = wo.id AND f.is_active
            ORDER BY f.created_at DESC LIMIT 1) AS follow_up_id,
            (SELECT f.number FROM work_orders f WHERE f.source_order_id = wo.id AND f.is_active
            ORDER BY f.created_at DESC LIMIT 1) AS follow_up_number,
         wo.created_at,
         (SELECT count(*)::int FROM work_order_materials m WHERE m.order_id = wo.id) AS material_count,
         (SELECT count(*)::int FROM work_order_files f WHERE f.order_id = wo.id AND f.phase = 'before') AS file_count
  FROM work_orders wo
  LEFT JOIN customers c ON c.id = wo.customer_id
  LEFT JOIN work_groups g ON g.id = wo.group_id`;

const FROM = `FROM work_orders wo LEFT JOIN customers c ON c.id = wo.customer_id`;

// scopeUserId: un encargado de camión solo ve las órdenes de los grupos donde participa o que dirige
function buildWhere(f: Partial<OrderFilters>, scopeUserId?: string) {
  const where = ['wo.is_active'];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (scopeUserId) add(scopeSql('?'), scopeUserId);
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
  if (f.decision) add('wo.estimate_decision = ?', f.decision);
  if (f.unscheduled) where.push(`wo.group_id IS NULL AND wo.status <> 'finished'`);
  if (f.from) add('wo.scheduled_date >= ?::date', f.from);
  if (f.to) add('wo.scheduled_date <= ?::date', f.to);

  return { clause: `WHERE ${where.join(' AND ')}`, params };
}

async function replaceMaterials(c: PoolClient, orderId: string, lines: MaterialLine[]) {
  await c.query('DELETE FROM work_order_materials WHERE order_id = $1::uuid', [orderId]);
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


  async findCalendar(
    f: { from: string; to: string; groupId?: string; unassigned?: boolean },
    scopeUserId?: string,
  ) {
    const { clause, params } = buildWhere({ from: f.from, to: f.to, groupId: f.groupId }, scopeUserId);
    const extra = f.unassigned ? ' AND wo.group_id IS NULL' : '';
    const { rows } = await pool.query(
      `SELECT wo.id, wo.number, wo.name, wo.order_kind, wo.service_type, wo.status, wo.group_id,
              g.name AS group_name,
              to_char(wo.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
              to_char(wo.start_time, 'HH24:MI') AS start_time,
              wo.route, wo.route_plan, wo.property_emergency, wo.union_emergency, wo.estimate_decision,
              COALESCE(c.property_name, c.contact_name, wo.sub_company) AS place,
                            COALESCE(c.property_name, c.contact_name, wo.sub_company) AS place,
              COALESCE((
                SELECT json_agg(json_build_object('product_id', m.product_id, 'name', p.name, 'quantity', m.quantity) ORDER BY p.name)
                FROM work_order_materials m JOIN products p ON p.id = m.product_id
                WHERE m.order_id = wo.id
              ), '[]'::json) AS materials
       FROM work_orders wo
       LEFT JOIN customers c ON c.id = wo.customer_id
       LEFT JOIN work_groups g ON g.id = wo.group_id
       ${clause}${extra}
       ORDER BY wo.scheduled_date, wo.start_time NULLS FIRST, wo.number
       LIMIT 1500`,
      params,
    );
    return rows;
  },


  async stats(scopeUserId?: string) {
    const { clause, params } = buildWhere({}, scopeUserId);
    const { rows } = await pool.query<Record<string, number>>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE wo.group_id IS NULL AND wo.status <> 'finished')::int AS unscheduled,
              count(*) FILTER (WHERE wo.estimate_decision = 'pending')::int AS awaiting,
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
    const scope = scopeUserId ? `AND ${scopeSql('$2')}` : '';
    const { rows } = await pool.query<WorkOrderRow>(
      `${SELECT} WHERE wo.id = $1 AND wo.is_active ${scope}`,
      scopeUserId ? [id, scopeUserId] : [id],
    );
    return rows[0] ?? null;
  },

  async isLeader(groupId: string, userId: string) {
    const { rows } = await pool.query(`SELECT 1 FROM (${ledGroups('$2')}) l WHERE l.id = $1`, [groupId, userId]);
    return rows.length > 0;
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

  // Materiales de esta orden que otra orden activa del mismo grupo y fecha también usa
  // Materiales de esta orden que otra orden activa del mismo grupo y fecha también usa
  async overlaps(orderId: string, groupId: string, date: string) {
    const { rows } = await pool.query<OverlapRow>(
      `SELECT m.product_id, p.name AS product_name, p.stock, m.quantity AS this_quantity,
              o2.id AS order_id, o2.number, o2.name AS order_name, m2.quantity AS other_quantity
       FROM work_order_materials m
       JOIN products p ON p.id = m.product_id
       JOIN work_order_materials m2 ON m2.product_id = m.product_id AND m2.order_id <> m.order_id
           JOIN work_orders o2 ON o2.id = m2.order_id AND o2.is_active
                          AND o2.group_id = $2::uuid AND o2.scheduled_date = $3::date
       WHERE m.order_id = $1::uuid
       ORDER BY p.name, o2.number`,
      [orderId, groupId, date],
    );
    return rows;
  },

  // Lo mismo para una orden que todavía no está guardada (aviso en vivo del formulario)
  async overlapsFor(groupId: string, date: string, productIds: string[], excludeId: string | null) {
    const { rows } = await pool.query<OverlapRow>(
      `SELECT m2.product_id, p.name AS product_name, p.stock,
              o2.id AS order_id, o2.number, o2.name AS order_name, m2.quantity AS other_quantity
       FROM work_orders o2
       JOIN work_order_materials m2 ON m2.order_id = o2.id
       JOIN products p ON p.id = m2.product_id
             WHERE o2.is_active
         AND o2.group_id = $1::uuid AND o2.scheduled_date = $2::date
         AND m2.product_id = ANY($3::uuid[])
         AND ($4::uuid IS NULL OR o2.id <> $4::uuid)
       ORDER BY p.name, o2.number`,
      [groupId, date, productIds, excludeId],
    );
    return rows;
  },

  async events(orderId: string) {
    const { rows } = await pool.query<{
      id: string; kind: string; from_status: string | null; to_status: string | null;
      note: string | null; data: unknown; created_at: Date; user_name: string | null;
    }>(
      `SELECT e.id, e.kind, e.from_status, e.to_status, e.note, e.data, e.created_at, u.name AS user_name
       FROM work_order_events e LEFT JOIN users u ON u.id = e.created_by
       WHERE e.order_id = $1 ORDER BY e.created_at DESC`,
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

  async create(d: OrderData, materials: MaterialLine[], userId: string, machineIds: string[] = []) {
    return withTransaction(async (c) => {
      const cols = ORDER_COLUMNS.join(', ');
      const marks = ORDER_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO work_orders (${cols}, created_by) VALUES (${marks}, $${ORDER_COLUMNS.length + 1}) RETURNING id`,
        [...ORDER_COLUMNS.map((k) => d[k]), userId],
      );
      await replaceMaterials(c, rows[0].id, materials);
      await OrderMachineModel.replace(c, rows[0].id, machineIds);
      await reconcileStock(c, rows[0].id);
      return rows[0].id;
    });
  },

  async update(id: string, d: OrderData, materials: MaterialLine[], machineIds: string[] = []) {
    await withTransaction(async (c) => {
      const sets = ORDER_COLUMNS.map((k, i) => `${k} = $${i + 2}`).join(', ');
      await c.query(`UPDATE work_orders SET ${sets} WHERE id = $1`, [id, ...ORDER_COLUMNS.map((k) => d[k])]);
      await replaceMaterials(c, id, materials);
      await OrderMachineModel.replace(c, id, machineIds);
    });
  },

  async setGroup(id: string, groupId: string | null) {
    await pool.query('UPDATE work_orders SET group_id = $2::uuid WHERE id = $1::uuid', [id, groupId]);
  },

  async setMarks(id: string, marks: string[]) {
    const { rowCount } = await pool.query(
      'UPDATE work_orders SET marks = $2::text[] WHERE id = $1::uuid AND is_active',
      [id, marks],
    );
    return (rowCount ?? 0) > 0;
  },

  async archive(id: string) {
    return withTransaction(async (c) => {
      const { rowCount } = await c.query('UPDATE work_orders SET is_active = false WHERE id = $1::uuid AND is_active', [id]);
      if (!rowCount) return false;
      await reconcileStock(c, id); // devuelve el material (si la orden ya estaba finalizada, no)
      return true;
    });
  },

  // ── Flujo de estados (el WHERE status = from evita que dos clics se pisen) ──
  async transition(id: string, from: string, to: string, userId: string) {
    return withTransaction(async (c) => {
      const { rowCount } = await c.query(
        'UPDATE work_orders SET status = $3::text WHERE id = $1::uuid AND status = $2::text AND is_active',
        [id, from, to],
      );
      if (!rowCount) return false;
      await c.query(
        `INSERT INTO work_order_events (order_id, kind, from_status, to_status, created_by)
         VALUES ($1::uuid, 'status', $2::text, $3::text, $4::uuid)`,
        [id, from, to, userId],
      );
      return true;
    });
  },

  async finish(id: string, d: FinishData, userId: string, externalItems: ExternalItem[] = []) {
    return withTransaction(async (c) => {
      const { rowCount } = await c.query(
        `UPDATE work_orders
         SET status = 'finished',
             entry_time = $2::time,
             exit_time = $3::time,
             final_price = $4::numeric,
             price_pending = $5::boolean,
             finished_at = now(),
             finished_by = $6::uuid,
             estimate_decision = CASE WHEN order_kind = 'estimate' THEN 'pending' ELSE NULL END
         WHERE id = $1::uuid AND status = 'in_progress' AND is_active`,
        [id, d.entryTime, d.exitTime, d.price, d.pending, userId],
      );
      if (!rowCount) return false;
      await c.query(
        `INSERT INTO work_order_events (order_id, kind, from_status, to_status, data, created_by)
         VALUES ($1::uuid, 'finish', 'in_progress', 'finished', $2::jsonb, $3::uuid)`,
        [id, JSON.stringify({ entry_time: d.entryTime, exit_time: d.exitTime, price: d.price, price_pending: d.pending, external_items: externalItems.length }), userId],
      );
      await ExternalItemModel.replace(c, id, externalItems);
      await InvoiceSync.onFinish(c, id);
      return true;
    });
  },

  // Reabre una orden finalizada: vuelve a pendiente con nueva fecha y guarda en el historial los datos del cierre anterior
  async reopen(id: string, date: string, reason: string, userId: string) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{
        status: string; entry_time: string | null; exit_time: string | null; final_price: number | null; price_pending: boolean;
      }>(
        `SELECT status, to_char(entry_time, 'HH24:MI') AS entry_time, to_char(exit_time, 'HH24:MI') AS exit_time,
                final_price::float8 AS final_price, price_pending
         FROM work_orders WHERE id = $1::uuid AND is_active FOR UPDATE`,
        [id],
      );
      const cur = rows[0];
      if (!cur || cur.status !== 'finished') return false;
      await c.query(
        `UPDATE work_orders
         SET status = 'pending',
             scheduled_date = $2::date,
             entry_time = NULL,
             exit_time = NULL,
             final_price = NULL,
             price_pending = false,
             finished_at = NULL,
             finished_by = NULL,
             marks = CASE WHEN estimate_decision = 'rejected' THEN array_remove(marks, 'rejected') ELSE marks END,
             estimate_decision = NULL
         WHERE id = $1::uuid`,
        [id, date],
      );
      await c.query(
        `INSERT INTO work_order_events (order_id, kind, from_status, to_status, note, data, created_by)
         VALUES ($1::uuid, 'reopen', 'finished', 'pending', $2::text, $3::jsonb, $4::uuid)`,
        [id, reason, JSON.stringify({
          entry_time: cur.entry_time, exit_time: cur.exit_time, price: cur.final_price,
          price_pending: cur.price_pending, new_date: date,
        }), userId],
      );
        await InvoiceSync.onReopen(c, id);
      return true;
    });
  },

  // Respuesta del cliente a un estimado. Si acepta, crea la orden de reparación copiando la del estimado.
  async decide(
    id: string,
    decision: Decision,
    note: string | null,
    followUp: { date: string; groupId: string | null } | undefined,
    userId: string,
  ) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{ estimate_decision: string | null; order_kind: string; status: string }>(
        `SELECT estimate_decision, order_kind, status FROM work_orders WHERE id = $1::uuid AND is_active FOR UPDATE`,
        [id],
      );
      const cur = rows[0];
      if (!cur || cur.order_kind !== 'estimate' || cur.status !== 'finished') {
        return { ok: false as const, reason: 'invalid' as const };
      }
      const from = cur.estimate_decision;
      const allowed =
        (decision === 'pending' && from === 'rejected') ||
        ((decision === 'accepted' || decision === 'rejected') && from === 'pending');
      if (!allowed) return { ok: false as const, reason: 'state' as const };

      await c.query(
        `UPDATE work_orders
         SET estimate_decision = $2::text,
             marks = CASE
               WHEN $2::text = 'rejected' AND NOT ('rejected' = ANY(marks)) THEN array_append(marks, 'rejected')
               WHEN $2::text = 'pending' THEN array_remove(marks, 'rejected')
               ELSE marks END
         WHERE id = $1::uuid`,
        [id, decision],
      );

      let followUpId: string | null = null;
      if (decision === 'accepted' && followUp) {
        const ins = await c.query<{ id: string }>(
          `INSERT INTO work_orders (name, description, service_mode, customer_id, sub_company, sub_phone, sub_by,
              sub_address, order_kind, service_type, plumbing_type, scheduled_date, route, route_plan, office_order_by,
              union_order_by, management, employee_note, company_note, group_id, source_order_id, created_by)
           SELECT left(name, 135) || ' (reparación)', description, service_mode, customer_id, sub_company, sub_phone,
              sub_by, sub_address, 'repair', service_type, plumbing_type, $2::date, route, route_plan, office_order_by,
              union_order_by, management, employee_note, company_note, $3::uuid, id, $4::uuid
           FROM work_orders WHERE id = $1::uuid
           RETURNING id`,
          [id, followUp.date, followUp.groupId, userId],
        );
        followUpId = ins.rows[0].id;
        await c.query(
          `INSERT INTO work_order_materials (order_id, product_id, quantity)
           SELECT $2::uuid, product_id, quantity FROM work_order_materials WHERE order_id = $1::uuid`,
          [id, followUpId],
          
        );
        await OrderMachineModel.copy(c, id, followUpId);
        await reconcileStock(c, followUpId);
      }

      await c.query(
        `INSERT INTO work_order_events (order_id, kind, from_status, to_status, note, data, created_by)
         VALUES ($1::uuid, 'decision', 'finished', 'finished', $2::text, $3::jsonb, $4::uuid)`,
        [id, note, JSON.stringify({ decision, follow_up_id: followUpId }), userId],
      );
      return { ok: true as const, followUpId };
    });
  },

  // ── Archivos ────────────────────────────────────────────────────────────────
  async files(orderId: string) {
    const { rows } = await pool.query<{ id: string; path: string; kind: 'image' | 'video'; mime: string; phase: FilePhase }>(
      'SELECT id, path, kind, mime, phase FROM work_order_files WHERE order_id = $1 ORDER BY created_at',
      [orderId],
    );
    return rows;
  },

  async countFiles(orderId: string, phase: FilePhase) {
    const { rows } = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM work_order_files WHERE order_id = $1 AND phase = $2',
      [orderId, phase],
    );
    return Number(rows[0].count);
  },

  async addFile(
    orderId: string,
    f: { path: string; kind: string; mime: string; size: number },
    phase: FilePhase,
    userId: string,
  ) {
    await pool.query(
      `INSERT INTO work_order_files (order_id, path, kind, mime, size_bytes, phase, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [orderId, f.path, f.kind, f.mime, f.size, phase, userId],
    );
  },

  async findFile(orderId: string, fileId: string, phase: FilePhase) {
    const { rows } = await pool.query<{ id: string; path: string }>(
      'SELECT id, path FROM work_order_files WHERE id = $1 AND order_id = $2 AND phase = $3',
      [fileId, orderId, phase],
    );
    return rows[0] ?? null;
  },

  async deleteFile(fileId: string) {
    await pool.query('DELETE FROM work_order_files WHERE id = $1', [fileId]);
  },
};