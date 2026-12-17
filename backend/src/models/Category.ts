import { pool } from '../config/db';

export interface CategoryRow {
  id: string;
  name: string;
  created_at: Date;
  product_count: number;
}

const SELECT = `
  SELECT c.id, c.name, c.created_at,
         (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.is_active) AS product_count
  FROM categories c`;

export const CategoryModel = {
  async findAll() {
    const { rows } = await pool.query<CategoryRow>(`${SELECT} ORDER BY lower(c.name)`);
    return rows;
  },

  async findById(id: string) {
    const { rows } = await pool.query<CategoryRow>(`${SELECT} WHERE c.id = $1`, [id]);
    return rows[0] ?? null;
  },

  async nameTaken(name: string, excludeId?: string) {
    const { rows } = await pool.query(
      `SELECT 1 FROM categories WHERE lower(name) = lower($1) AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
      [name, excludeId ?? null],
    );
    return rows.length > 0;
  },

  async hasProducts(id: string) {
    const { rows } = await pool.query('SELECT 1 FROM products WHERE category_id = $1 LIMIT 1', [id]);
    return rows.length > 0;
  },

  async create(name: string) {
    const { rows } = await pool.query<{ id: string }>('INSERT INTO categories (name) VALUES ($1) RETURNING id', [name]);
    return rows[0].id;
  },

  async update(id: string, name: string) {
    await pool.query('UPDATE categories SET name = $2 WHERE id = $1', [id, name]);
  },

  async remove(id: string) {
    await pool.query('DELETE FROM categories WHERE id = $1', [id]);
  },
};
