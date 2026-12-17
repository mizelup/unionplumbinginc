import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../config/db';

export type StockStatus = 'low' | 'out' | 'normal';
export type PriceStatus = 'auto' | 'pending_review' | 'approved';

export interface ProductRow {
  id: string;
  code: string;
  name: string;
  category_id: string;
  category_name: string;
  supplier: string | null;
  image_path: string | null;
  purchase_price: string;
  tax_amount: string;
  increment: string | null;
  sale_price: string | null;
  price_status: PriceStatus;
  stock: number;
  min_stock: number | null;
  purchased_at: string;
  stock_status: StockStatus;
}

export interface HistoryRow {
  id: string;
  purchase_price: string;
  tax_amount: string;
  increment: string | null;
  sale_price: string | null;
  price_status: PriceStatus;
  purchased_at: string;
  created_at: Date;
  created_by_name: string | null;
}

export interface ProductFilters {
  q?: string;
  categoryId?: string;
  stockStatus?: StockStatus;
  priceStatus?: 'pending_review';
  page: number;
  pageSize: number;
}

export interface BaseData {
  code: string;
  name: string;
  categoryId: string;
  supplier: string | null;
  stock: number;
  minStock: number | null;
  purchasedAt: string;
}

export interface PricingData {
  purchasePrice: string;
  taxAmount: string;
  increment: string | null;
  salePrice: string | null;
  priceStatus: PriceStatus;
}

const STATUS_SQL = `(CASE WHEN p.stock = 0 THEN 'out'
                         WHEN p.min_stock IS NOT NULL AND p.stock <= p.min_stock THEN 'low'
                         ELSE 'normal' END)`;

const SELECT = `
  SELECT p.id, p.code, p.name, p.category_id, c.name AS category_name, p.supplier, p.image_path,
         p.purchase_price, p.tax_amount, p.increment, p.sale_price, p.price_status,
         p.stock, p.min_stock, to_char(p.purchased_at, 'YYYY-MM-DD') AS purchased_at,
         ${STATUS_SQL} AS stock_status
  FROM products p JOIN categories c ON c.id = p.category_id`;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

function buildWhere(f: ProductFilters) {
  const where = ['p.is_active'];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (f.q) add('(p.code ILIKE ? OR p.name ILIKE ?)', `%${escapeLike(f.q)}%`);
  if (f.categoryId) add('p.category_id = ?', f.categoryId);
  if (f.stockStatus) add(`${STATUS_SQL} = ?`, f.stockStatus);
  if (f.priceStatus) add('p.price_status = ?', f.priceStatus);

  return { clause: `WHERE ${where.join(' AND ')}`, params };
}

async function insertHistory(c: PoolClient, productId: string, pricing: PricingData, purchasedAt: string, userId: string) {
  await c.query(
    `INSERT INTO product_price_history
       (product_id, purchase_price, tax_amount, increment, sale_price, price_status, purchased_at, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [productId, pricing.purchasePrice, pricing.taxAmount, pricing.increment, pricing.salePrice, pricing.priceStatus, purchasedAt, userId],
  );
}

export const ProductModel = {
  async findPage(f: ProductFilters) {
    const { clause, params } = buildWhere(f);
    const offset = (f.page - 1) * f.pageSize;
    const [list, count] = await Promise.all([
      pool.query<ProductRow>(
        `${SELECT} ${clause} ORDER BY p.name, p.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, f.pageSize, offset],
      ),
      pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM products p ${clause}`, params),
    ]);
    return { rows: list.rows, total: Number(count.rows[0].count) };
  },

  async findById(id: string) {
    const { rows } = await pool.query<ProductRow>(`${SELECT} WHERE p.id = $1 AND p.is_active`, [id]);
    return rows[0] ?? null;
  },

  async codeTaken(code: string, excludeId?: string) {
    const { rows } = await pool.query(
      `SELECT 1 FROM products
       WHERE is_active AND lower(code) = lower($1) AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
      [code, excludeId ?? null],
    );
    return rows.length > 0;
  },

  async suppliers() {
    const { rows } = await pool.query<{ supplier: string }>(
      `SELECT DISTINCT supplier FROM products WHERE is_active AND supplier IS NOT NULL ORDER BY supplier`,
    );
    return rows.map((r) => r.supplier);
  },

  async create(base: BaseData, pricing: PricingData, userId: string) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO products
           (code, name, category_id, supplier, purchase_price, tax_amount, increment, sale_price, price_status,
            stock, min_stock, purchased_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          base.code, base.name, base.categoryId, base.supplier,
          pricing.purchasePrice, pricing.taxAmount, pricing.increment, pricing.salePrice, pricing.priceStatus,
          base.stock, base.minStock, base.purchasedAt, userId,
        ],
      );
      await insertHistory(c, rows[0].id, pricing, base.purchasedAt, userId);
      return rows[0].id;
    });
  },

  // `pricing` solo viene cuando cambió el costo: así se conserva una aprobación manual si no cambió
  async update(id: string, base: BaseData, pricing: PricingData | null, userId: string) {
    await withTransaction(async (c) => {
      await c.query(
        `UPDATE products SET code = $2, name = $3, category_id = $4, supplier = $5,
                stock = $6, min_stock = $7, purchased_at = $8 WHERE id = $1`,
        [id, base.code, base.name, base.categoryId, base.supplier, base.stock, base.minStock, base.purchasedAt],
      );
      if (pricing) {
        await c.query(
          `UPDATE products SET purchase_price = $2, tax_amount = $3, increment = $4,
                  sale_price = $5, price_status = $6 WHERE id = $1`,
          [id, pricing.purchasePrice, pricing.taxAmount, pricing.increment, pricing.salePrice, pricing.priceStatus],
        );
        await insertHistory(c, id, pricing, base.purchasedAt, userId);
      }
    });
  },

  async approveReview(id: string, increment: string, userId: string) {
    return withTransaction(async (c) => {
      const { rows } = await c.query<{
        purchase_price: string; tax_amount: string; increment: string; sale_price: string; purchased_at: string;
      }>(
        `UPDATE products
            SET increment = $2::numeric,
                sale_price = purchase_price + tax_amount + $2::numeric,
                price_status = 'approved'
          WHERE id = $1 AND is_active AND price_status = 'pending_review'
          RETURNING purchase_price, tax_amount, increment, sale_price,
                    to_char(purchased_at, 'YYYY-MM-DD') AS purchased_at`,
        [id, increment],
      );
      const r = rows[0];
      if (!r) return false;
      await insertHistory(
        c, id,
        { purchasePrice: r.purchase_price, taxAmount: r.tax_amount, increment: r.increment, salePrice: r.sale_price, priceStatus: 'approved' },
        r.purchased_at, userId,
      );
      return true;
    });
  },

  async priceHistory(productId: string) {
    const { rows } = await pool.query<HistoryRow>(
      `SELECT h.id, h.purchase_price, h.tax_amount, h.increment, h.sale_price, h.price_status,
              to_char(h.purchased_at, 'YYYY-MM-DD') AS purchased_at, h.created_at, u.name AS created_by_name
       FROM product_price_history h LEFT JOIN users u ON u.id = h.created_by
       WHERE h.product_id = $1 ORDER BY h.created_at DESC`,
      [productId],
    );
    return rows;
  },

  async setImagePath(id: string, path: string | null) {
    await pool.query('UPDATE products SET image_path = $2 WHERE id = $1', [id, path]);
  },

  async archive(id: string) {
    const { rowCount } = await pool.query('UPDATE products SET is_active = false WHERE id = $1 AND is_active', [id]);
    return (rowCount ?? 0) > 0;
  },
};