import { pool } from '../config/db';

export interface InventoryKpis {
  products: number;
  new_30d: number;
  out_of_stock: number;
  low_stock: number;
  pending_review: number;
  inventory_value: string;
  potential_profit: string;
}

export interface CategoryUnits { name: string; units: number; products: number }

export interface AttentionRow {
  id: string;
  code: string;
  name: string;
  category_name: string;
  image_path: string | null;
  stock: number;
  min_stock: number | null;
  stock_status: 'low' | 'out';
}

export const DashboardModel = {
  async inventoryKpis() {
    const { rows } = await pool.query<InventoryKpis>(
      `SELECT count(*)::int AS products,
              count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS new_30d,
              count(*) FILTER (WHERE stock = 0)::int AS out_of_stock,
              count(*) FILTER (WHERE stock > 0 AND min_stock IS NOT NULL AND stock <= min_stock)::int AS low_stock,
              count(*) FILTER (WHERE price_status = 'pending_review')::int AS pending_review,
              COALESCE(sum(stock * (purchase_price + tax_amount)), 0)::text AS inventory_value,
              COALESCE(sum(stock * increment) FILTER (WHERE increment IS NOT NULL), 0)::text AS potential_profit
       FROM products WHERE is_active`,
    );
    return rows[0];
  },

  async byCategory() {
    const { rows } = await pool.query<CategoryUnits>(
      `SELECT c.name, COALESCE(sum(p.stock), 0)::int AS units, count(p.id)::int AS products
       FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active
       GROUP BY c.id ORDER BY units DESC, c.name LIMIT 8`,
    );
    return rows;
  },

  async attention() {
    const { rows } = await pool.query<AttentionRow>(
      `SELECT p.id, p.code, p.name, c.name AS category_name, p.image_path, p.stock, p.min_stock,
              (CASE WHEN p.stock = 0 THEN 'out' ELSE 'low' END) AS stock_status
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.is_active AND (p.stock = 0 OR (p.min_stock IS NOT NULL AND p.stock <= p.min_stock))
       ORDER BY (p.stock = 0) DESC, p.stock, p.name LIMIT 8`,
    );
    return rows;
  },

  async counts() {
    const { rows } = await pool.query<{ categories: number; trucks: number; employees: number }>(
      `SELECT (SELECT count(*) FROM categories)::int AS categories,
              (SELECT count(*) FROM trucks WHERE is_active)::int AS trucks,
              (SELECT count(*) FROM users WHERE is_active)::int AS employees`,
    );
    return rows[0];
  },
};