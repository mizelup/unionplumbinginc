import { pool } from '../config/db';
import { escapeLike } from '../utils/sql';

export interface CustomerRow {
  id: string;
  contact_name: string | null;
  property_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  door_number: string | null;
  is_banned: boolean;
  ban_reason: string | null;
  banned_at: Date | null;
  created_at: Date;
  orders_total: number;
  orders_open: number;
}

export interface CustomerData {
  contactName: string | null;
  propertyName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  doorNumber: string | null;
}

export interface CustomerFilters {
  q?: string;
  status?: 'active' | 'banned';
  page: number;
  pageSize: number;
}

// orders_total / orders_open se conectan a work_orders en la Fase 5
const SELECT = `
  SELECT c.id, c.contact_name, c.property_name, c.phone, c.email, c.address, c.door_number,
         c.is_banned, c.ban_reason, c.banned_at, c.created_at,
         (SELECT count(*)::int FROM work_orders wo
           WHERE wo.customer_id = c.id AND wo.is_active) AS orders_total,
         (SELECT count(*)::int FROM work_orders wo
           WHERE wo.customer_id = c.id AND wo.is_active AND wo.status <> 'finished') AS orders_open
  FROM customers c`;

export const CustomerModel = {
  async findPage(f: CustomerFilters) {
    const where = ['c.is_active'];
    const params: unknown[] = [];
    if (f.q) {
      params.push(`%${escapeLike(f.q)}%`);
      const i = params.length;
      where.push(
        `(c.contact_name ILIKE $${i} OR c.property_name ILIKE $${i} OR c.phone ILIKE $${i} OR c.email ILIKE $${i} OR c.address ILIKE $${i})`,
      );
    }
    if (f.status) where.push(f.status === 'banned' ? 'c.is_banned' : 'NOT c.is_banned');
    const clause = `WHERE ${where.join(' AND ')}`;

    const [list, count] = await Promise.all([
      pool.query<CustomerRow>(
        `${SELECT} ${clause} ORDER BY lower(COALESCE(c.property_name, c.contact_name)), c.id
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, f.pageSize, (f.page - 1) * f.pageSize],
      ),
      pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM customers c ${clause}`, params),
    ]);
    return { rows: list.rows, total: Number(count.rows[0].count) };
  },

  async stats() {
    const { rows } = await pool.query<{ total: number; banned: number; open_orders: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE is_banned)::int AS banned,
              (SELECT count(*)::int FROM work_orders WHERE is_active AND status <> 'finished') AS open_orders
       FROM customers WHERE is_active`,
    );
    return rows[0];
  },

  async findById(id: string) {
    const { rows } = await pool.query<CustomerRow>(`${SELECT} WHERE c.id = $1 AND c.is_active`, [id]);
    return rows[0] ?? null;
  },

  async create(d: CustomerData, userId: string) {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO customers (contact_name, property_name, phone, email, address, door_number, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [d.contactName, d.propertyName, d.phone, d.email, d.address, d.doorNumber, userId],
    );
    return rows[0].id;
  },

  async update(id: string, d: CustomerData) {
    await pool.query(
      `UPDATE customers SET contact_name = $2, property_name = $3, phone = $4, email = $5,
              address = $6, door_number = $7 WHERE id = $1`,
      [id, d.contactName, d.propertyName, d.phone, d.email, d.address, d.doorNumber],
    );
  },

  async ban(id: string, reason: string, userId: string) {
    const { rowCount } = await pool.query(
      `UPDATE customers SET is_banned = true, ban_reason = $2, banned_at = now(), banned_by = $3
       WHERE id = $1 AND is_active AND NOT is_banned`,
      [id, reason, userId],
    );
    return (rowCount ?? 0) > 0;
  },

  async unban(id: string) {
    const { rowCount } = await pool.query(
      `UPDATE customers SET is_banned = false, ban_reason = NULL, banned_at = NULL, banned_by = NULL
       WHERE id = $1 AND is_active AND is_banned`,
      [id],
    );
    return (rowCount ?? 0) > 0;
  },

  async archive(id: string) {
    const { rowCount } = await pool.query('UPDATE customers SET is_active = false WHERE id = $1 AND is_active', [id]);
    return (rowCount ?? 0) > 0;
  },
};