import { pool, withTransaction } from '../config/db';
import { AppError } from '../utils/AppError';
import { escapeLike } from '../utils/sql';

export interface StockLine { productId: string; quantity: number }

export interface TruckItemRow {
  product_id: string;
  code: string;
  name: string;
  image_path: string | null;
  quantity: number;
  warehouse_stock: number;
}

export interface MovementRow {
  id: string;
  type: 'load' | 'delivery';
  quantity: number;
  note: string | null;
  created_at: Date;
  product_code: string;
  product_name: string;
  user_name: string | null;
}

const byProduct = (a: StockLine, b: StockLine) => a.productId.localeCompare(b.productId);

export const TruckStockModel = {
  async findItems(truckId: string, q?: string) {
    const params: unknown[] = [truckId];
    let filter = '';
    if (q) {
      params.push(`%${escapeLike(q)}%`);
      filter = 'AND (p.code ILIKE $2 OR p.name ILIKE $2)';
    }
    const { rows } = await pool.query<TruckItemRow>(
      `SELECT s.product_id, p.code, p.name, p.image_path, s.quantity, p.stock AS warehouse_stock
       FROM truck_stock s JOIN products p ON p.id = s.product_id
       WHERE s.truck_id = $1 AND s.quantity > 0 ${filter}
       ORDER BY p.name`,
      params,
    );
    return rows;
  },

  async movements(truckId: string, limit = 50) {
    const { rows } = await pool.query<MovementRow>(
      `SELECT m.id, m.type, m.quantity, m.note, m.created_at,
              p.code AS product_code, p.name AS product_name, u.name AS user_name
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN users u ON u.id = m.created_by
       WHERE m.truck_id = $1 ORDER BY m.created_at DESC LIMIT $2`,
      [truckId, limit],
    );
    return rows;
  },

  // Bodega -> camión. Descuenta del inventario principal en la misma transacción.
  async load(truckId: string, lines: StockLine[], note: string | null, userId: string) {
    await withTransaction(async (c) => {
      for (const l of [...lines].sort(byProduct)) {
        const upd = await c.query(
          'UPDATE products SET stock = stock - $2 WHERE id = $1 AND is_active AND stock >= $2',
          [l.productId, l.quantity],
        );
        if (!upd.rowCount) {
          const { rows } = await c.query<{ code: string; stock: number }>(
            'SELECT code, stock FROM products WHERE id = $1 AND is_active',
            [l.productId],
          );
          if (!rows[0]) throw new AppError('Un producto no existe o está archivado', 400);
          throw new AppError(`Stock insuficiente de ${rows[0].code}: disponible ${rows[0].stock}`, 409);
        }
        await c.query(
          `INSERT INTO truck_stock (truck_id, product_id, quantity) VALUES ($1, $2, $3)
           ON CONFLICT (truck_id, product_id)
           DO UPDATE SET quantity = truck_stock.quantity + EXCLUDED.quantity, updated_at = now()`,
          [truckId, l.productId, l.quantity],
        );
        await c.query(
          `INSERT INTO stock_movements (type, product_id, truck_id, quantity, note, created_by)
           VALUES ('load', $1, $2, $3, $4, $5)`,
          [l.productId, truckId, l.quantity, note, userId],
        );
      }
    });
  },

  // Entrega: descarga material del camión (no regresa a bodega)
  async deliver(truckId: string, lines: StockLine[], note: string | null, userId: string) {
    await withTransaction(async (c) => {
      for (const l of [...lines].sort(byProduct)) {
        const upd = await c.query<{ quantity: number }>(
          `UPDATE truck_stock SET quantity = quantity - $3, updated_at = now()
           WHERE truck_id = $1 AND product_id = $2 AND quantity >= $3 RETURNING quantity`,
          [truckId, l.productId, l.quantity],
        );
        if (!upd.rowCount) {
          const { rows } = await c.query<{ code: string }>('SELECT code FROM products WHERE id = $1', [l.productId]);
          throw new AppError(`El camión no tiene suficiente ${rows[0]?.code ?? 'material'}`, 409);
        }
        if (upd.rows[0].quantity === 0) {
          await c.query('DELETE FROM truck_stock WHERE truck_id = $1 AND product_id = $2', [truckId, l.productId]);
        }
        await c.query(
          `INSERT INTO stock_movements (type, product_id, truck_id, quantity, note, created_by)
           VALUES ('delivery', $1, $2, $3, $4, $5)`,
          [l.productId, truckId, l.quantity, note, userId],
        );
      }
    });
  },
};