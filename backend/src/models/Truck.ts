import { pool } from '../config/db';

export interface TruckRow {
  id: string;
  number: number;
  is_active: boolean;
  owners: { id: string; name: string }[];
  item_count: number;
  unit_count: number;
}

const SELECT = `
  SELECT t.id, t.number, t.is_active,
         COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY u.name)
                   FROM truck_assignments ta JOIN users u ON u.id = ta.user_id
                   WHERE ta.truck_id = t.id AND u.is_active), '[]'::json) AS owners,
         (SELECT count(*)::int FROM truck_stock s WHERE s.truck_id = t.id AND s.quantity > 0) AS item_count,
         COALESCE((SELECT sum(s.quantity)::int FROM truck_stock s WHERE s.truck_id = t.id), 0) AS unit_count
  FROM trucks t`;

export const TruckModel = {
  async findAll() {
    const { rows } = await pool.query<TruckRow>(`${SELECT} ORDER BY t.number`);
    return rows;
  },

  async findById(id: string) {
    const { rows } = await pool.query<TruckRow>(`${SELECT} WHERE t.id = $1`, [id]);
    return rows[0] ?? null;
  },

  async isAssigned(userId: string, truckId: string) {
    const { rows } = await pool.query(
      'SELECT 1 FROM truck_assignments WHERE user_id = $1 AND truck_id = $2 LIMIT 1',
      [userId, truckId],
    );
    return rows.length > 0;
  },

  async assignedIds(userId: string) {
    const { rows } = await pool.query<{ truck_id: string }>(
      'SELECT truck_id FROM truck_assignments WHERE user_id = $1',
      [userId],
    );
    return rows.map((r) => r.truck_id);
  },

  async warehouseSummary() {
    const { rows } = await pool.query<{ products: number; units: number }>(
      `SELECT count(*) FILTER (WHERE stock > 0)::int AS products, COALESCE(sum(stock), 0)::int AS units
       FROM products WHERE is_active`,
    );
    return rows[0];
  },
};