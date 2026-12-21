import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../config/db';
import { escapeLike } from '../utils/sql';

export type InvoiceKind = 'customer' | 'materials';
const TZ = 'America/El_Salvador';

export interface InvoiceRow {
  id: string;
  number: number;
  kind: InvoiceKind;
  order_id: string;
  order_number: number;
  order_name: string;
  place: string | null;
  order_group_id: string | null;
  order_group_name: string | null;
  group_id: string | null;
  group_name: string | null;
  status: 'pending' | 'overdue' | 'paid' | 'assigned';
  amount: number | null;
  hours: number | null;
  issued_at: Date;
  due_date: string | null;
  paid_at: Date | null;
  assigned_at: Date | null;
  item_count: number;
}

export interface InvoiceFilters {
  q?: string;
  kind?: InvoiceKind;
  status?: 'pending' | 'overdue' | 'paid' | 'assigned';
  groupId?: string;
  page: number;
  pageSize: number;
}

// Un encargado de camión solo ve lo de sus grupos (miembro o encargado):
//  - factura de cliente: grupo de la orden
//  - factura de materiales: solo cuando ya fue asignada a su grupo
const myGroups = (p: string) =>
  `SELECT group_id AS id FROM work_group_members WHERE user_id = ${p}
   UNION SELECT id FROM work_groups WHERE leader_id = ${p}`;
const scopeSql = (p: string) =>
  `((i.kind = 'customer' AND wo.group_id IN (${myGroups(p)}))
    OR (i.kind = 'materials' AND i.status = 'assigned' AND i.group_id IN (${myGroups(p)})))`;

const EFFECTIVE_STATUS = `CASE WHEN i.kind = 'customer' AND i.status = 'pending' AND i.due_at < now()
                               THEN 'overdue' ELSE i.status END`;

const FROM = `FROM invoices i
  JOIN work_orders wo ON wo.id = i.order_id
  LEFT JOIN customers c ON c.id = wo.customer_id
  LEFT JOIN work_groups og ON og.id = wo.group_id
  LEFT JOIN work_groups g ON g.id = i.group_id`;

const SELECT = `
  SELECT i.id, i.number, i.kind, i.order_id, wo.number AS order_number, wo.name AS order_name,
         COALESCE(c.property_name, c.contact_name, wo.sub_company) AS place,
         wo.group_id AS order_group_id, og.name AS order_group_name,
         i.group_id, g.name AS group_name,
         ${EFFECTIVE_STATUS} AS status,
         i.amount::float8 AS amount, i.hours::float8 AS hours,
         i.issued_at, to_char(i.due_at AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS due_date,
         i.paid_at, i.assigned_at,
         (SELECT count(*)::int FROM invoice_items it WHERE it.invoice_id = i.id) AS item_count
  ${FROM}`;

function buildWhere(f: Partial<InvoiceFilters>, scopeUserId?: string) {
  const where = [`i.status <> 'void'`];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (scopeUserId) add(scopeSql('?::uuid'), scopeUserId);
  if (f.kind) add('i.kind = ?::text', f.kind);
  if (f.status === 'overdue') where.push(`i.kind = 'customer' AND i.status = 'pending' AND i.due_at < now()`);
  else if (f.status === 'pending') where.push(`i.status = 'pending' AND NOT (i.kind = 'customer' AND i.due_at < now())`);
  else if (f.status) add('i.status = ?::text', f.status);
  if (f.groupId) add('(i.group_id = ?::uuid OR wo.group_id = ?::uuid)', f.groupId);
  if (f.q) {
    add(
      `(('FAC-' || lpad(i.number::text, 4, '0')) ILIKE ? OR ('WO-' || lpad(wo.number::text, 4, '0')) ILIKE ?
        OR wo.name ILIKE ? OR c.property_name ILIKE ? OR c.contact_name ILIKE ? OR wo.sub_company ILIKE ?)`,
      `%${escapeLike(f.q)}%`,
    );
  }
  return { clause: `WHERE ${where.join(' AND ')}`, params };
}

// ── Generación automática (se llama dentro de la transacción de cerrar / reabrir la orden) ──
export const InvoiceSync = {
  async onFinish(c: PoolClient, orderId: string) {
    // Factura al cliente: solo reparaciones (el estimado no genera cobro). 90 días desde el último cierre.
    await c.query(
      `INSERT INTO invoices (kind, order_id, status, amount, issued_at, due_at)
       SELECT 'customer', wo.id, 'pending', wo.final_price, wo.finished_at, wo.finished_at + interval '90 days'
       FROM work_orders wo WHERE wo.id = $1::uuid AND wo.order_kind = 'repair'
       ON CONFLICT (order_id, kind) DO UPDATE
         SET status    = CASE WHEN invoices.status = 'paid' THEN 'paid' ELSE 'pending' END,
             amount    = CASE WHEN invoices.status = 'paid' THEN invoices.amount ELSE EXCLUDED.amount END,
             issued_at = CASE WHEN invoices.status = 'paid' THEN invoices.issued_at ELSE EXCLUDED.issued_at END,
             due_at    = CASE WHEN invoices.status = 'paid' THEN invoices.due_at ELSE EXCLUDED.due_at END`,
      [orderId],
    );

    // Factura de materiales y horas: solo si la orden usó materiales
    await c.query(
      `INSERT INTO invoices (kind, order_id, status, amount, hours, issued_at)
       SELECT 'materials', wo.id, 'pending',
              (SELECT COALESCE(sum(m.quantity * COALESCE(p.sale_price, 0)), 0)
                 FROM work_order_materials m JOIN products p ON p.id = m.product_id WHERE m.order_id = wo.id),
              round((CASE WHEN wo.exit_time >= wo.entry_time
                          THEN extract(epoch FROM (wo.exit_time - wo.entry_time))
                          ELSE extract(epoch FROM (wo.exit_time - wo.entry_time)) + 86400 END / 3600.0)::numeric, 2),
              wo.finished_at
       FROM work_orders wo
       WHERE wo.id = $1::uuid AND wo.order_kind = 'repair'
         AND EXISTS (SELECT 1 FROM work_order_materials m WHERE m.order_id = wo.id)
       ON CONFLICT (order_id, kind) DO UPDATE
         SET status = 'pending', amount = EXCLUDED.amount, hours = EXCLUDED.hours, issued_at = EXCLUDED.issued_at
         WHERE invoices.status IN ('pending', 'void')`,
      [orderId],
    );

    // Detalle (foto de precios y costos de hoy). Una factura ya pagada o asignada no se toca.
    await c.query(
      `DELETE FROM invoice_items
       WHERE invoice_id IN (SELECT id FROM invoices WHERE order_id = $1::uuid AND status = 'pending')`,
      [orderId],
    );
    await c.query(
      `INSERT INTO invoice_items (invoice_id, product_id, name, quantity, unit_price, unit_cost)
       SELECT i.id, p.id, p.name, m.quantity, COALESCE(p.sale_price, 0), p.purchase_price + p.tax_amount
       FROM invoices i
       JOIN work_order_materials m ON m.order_id = i.order_id
       JOIN products p ON p.id = m.product_id
       WHERE i.order_id = $1::uuid AND i.status = 'pending'`,
      [orderId],
    );
  },

  // Al reabrir, lo pendiente se anula (la nueva factura nace al volver a cerrar). Lo pagado/asignado se conserva.
  async onReopen(c: PoolClient, orderId: string) {
    await c.query(`UPDATE invoices SET status = 'void' WHERE order_id = $1::uuid AND status = 'pending'`, [orderId]);
  },
};

export const InvoiceModel = {
  async findPage(f: InvoiceFilters, scopeUserId?: string) {
    const { clause, params } = buildWhere(f, scopeUserId);
    const [list, count] = await Promise.all([
      pool.query<InvoiceRow>(
        `${SELECT} ${clause} ORDER BY i.issued_at DESC, i.number DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, f.pageSize, (f.page - 1) * f.pageSize],
      ),
      pool.query<{ count: string }>(`SELECT count(*)::text AS count ${FROM} ${clause}`, params),
    ]);
    return { rows: list.rows, total: Number(count.rows[0].count) };
  },

  async findById(id: string, scopeUserId?: string) {
    const scope = scopeUserId ? `AND ${scopeSql('$2::uuid')}` : '';
    const { rows } = await pool.query<InvoiceRow>(
      `${SELECT} WHERE i.id = $1::uuid AND i.status <> 'void' ${scope}`,
      scopeUserId ? [id, scopeUserId] : [id],
    );
    return rows[0] ?? null;
  },

  async items(invoiceId: string) {
    const { rows } = await pool.query<{
      id: string; product_id: string | null; name: string; quantity: number; unit_price: number; unit_cost: number;
    }>(
      `SELECT id, product_id, name, quantity, unit_price::float8 AS unit_price, unit_cost::float8 AS unit_cost
       FROM invoice_items WHERE invoice_id = $1::uuid ORDER BY name`,
      [invoiceId],
    );
    return rows;
  },

  async stats(scopeUserId?: string) {
    const { clause, params } = buildWhere({}, scopeUserId);
    const { rows } = await pool.query<Record<string, number>>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE i.kind = 'customer' AND i.status = 'pending' AND i.due_at >= now())::int AS pending,
              count(*) FILTER (WHERE i.kind = 'customer' AND i.status = 'pending' AND i.due_at < now())::int AS overdue,
              count(*) FILTER (WHERE i.kind = 'customer' AND i.status = 'paid')::int AS paid,
              count(*) FILTER (WHERE i.kind = 'materials' AND i.status = 'pending')::int AS materials_pending,
              count(*) FILTER (WHERE i.kind = 'materials' AND i.status = 'assigned')::int AS materials_assigned,
              COALESCE(sum(i.amount) FILTER (WHERE i.kind = 'customer' AND i.status = 'pending' AND i.due_at >= now()), 0)::float8 AS pending_amount,
              COALESCE(sum(i.amount) FILTER (WHERE i.kind = 'customer' AND i.status = 'pending' AND i.due_at < now()), 0)::float8 AS overdue_amount,
              COALESCE(sum(i.amount) FILTER (WHERE i.kind = 'customer' AND i.status = 'paid'), 0)::float8 AS paid_amount,
              COALESCE(sum(i.amount) FILTER (WHERE i.kind = 'materials' AND i.status = 'assigned'), 0)::float8 AS assigned_amount
       ${FROM} ${clause}`,
      params,
    );
    return rows[0];
  },

  // Solo facturas de cliente pendientes con monto definido
  async markPaid(id: string, userId: string) {
    const { rowCount } = await pool.query(
      `UPDATE invoices SET status = 'paid', paid_at = now(), paid_by = $2::uuid
       WHERE id = $1::uuid AND kind = 'customer' AND status = 'pending' AND amount IS NOT NULL`,
      [id, userId],
    );
    return (rowCount ?? 0) > 0;
  },

  async markUnpaid(id: string) {
    const { rowCount } = await pool.query(
      `UPDATE invoices SET status = 'pending', paid_at = NULL, paid_by = NULL
       WHERE id = $1::uuid AND kind = 'customer' AND status = 'paid'`,
      [id],
    );
    return (rowCount ?? 0) > 0;
  },

  async groupExists(groupId: string) {
    const { rows } = await pool.query('SELECT 1 FROM work_groups WHERE id = $1::uuid', [groupId]);
    return rows.length > 0;
  },

  // Asignar (o cambiar de grupo) una factura de materiales
  async assign(id: string, groupId: string, userId: string) {
    const { rowCount } = await pool.query(
      `UPDATE invoices SET status = 'assigned', group_id = $2::uuid, assigned_at = now(), assigned_by = $3::uuid
       WHERE id = $1::uuid AND kind = 'materials' AND status IN ('pending', 'assigned')`,
      [id, groupId, userId],
    );
    return (rowCount ?? 0) > 0;
  },

  async unassign(id: string) {
    const { rowCount } = await pool.query(
      `UPDATE invoices SET status = 'pending', group_id = NULL, assigned_at = NULL, assigned_by = NULL
       WHERE id = $1::uuid AND kind = 'materials' AND status = 'assigned'`,
      [id],
    );
    return (rowCount ?? 0) > 0;
  },

  // Define el precio cuando la orden se cerró con "precio pendiente". También lo guarda en la orden.
  async setAmount(id: string, amount: number) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{ order_id: string }>(
        `UPDATE invoices SET amount = $2::numeric
         WHERE id = $1::uuid AND kind = 'customer' AND status = 'pending'
         RETURNING order_id`,
        [id, amount],
      );
      if (!rows[0]) return false;
      await c.query(
        `UPDATE work_orders SET final_price = $2::numeric, price_pending = false WHERE id = $1::uuid AND status = 'finished'`,
        [rows[0].order_id, amount],
      );
      return true;
    });
  },

  // Ganancias por producto de las facturas de materiales ya asignadas
  async productProfit() {
    const { rows } = await pool.query<{
      product_id: string; name: string; units: number; revenue: number; profit: number;
    }>(
      `SELECT it.product_id, max(it.name) AS name, sum(it.quantity)::int AS units,
              sum(it.quantity * it.unit_price)::float8 AS revenue,
              sum(it.quantity * (it.unit_price - it.unit_cost))::float8 AS profit
       FROM invoice_items it
       JOIN invoices i ON i.id = it.invoice_id AND i.kind = 'materials' AND i.status = 'assigned'
       WHERE it.product_id IS NOT NULL
       GROUP BY it.product_id ORDER BY profit DESC LIMIT 10`,
    );
    return rows;
  },

  async today() {
    const { rows } = await pool.query<{ today: string }>(
      `SELECT to_char((now() AT TIME ZONE '${TZ}')::date, 'YYYY-MM-DD') AS today`,
    );
    return rows[0].today;
  },

  // Ventas cobradas (facturas de cliente pagadas) agrupadas por día / mes / año
  async sales(unit: 'day' | 'month' | 'year', start: string, end: string) {
    const step = unit === 'day' ? '1 day' : unit === 'month' ? '1 month' : '1 year';
    const { rows } = await pool.query<{ date: string; total: number }>(
      `WITH s AS (SELECT generate_series($1::date, $2::date, $3::interval)::date AS d)
       SELECT to_char(s.d, 'YYYY-MM-DD') AS date, COALESCE(sum(i.amount), 0)::float8 AS total
       FROM s
       LEFT JOIN invoices i
         ON i.kind = 'customer' AND i.status = 'paid'
        AND date_trunc($4::text, i.paid_at AT TIME ZONE '${TZ}')::date = s.d
       GROUP BY s.d ORDER BY s.d`,
      [start, end, step, unit],
    );
    return rows;
  },
};
