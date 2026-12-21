import type { PoolClient } from 'pg';
import { AppError } from '../utils/AppError';

// Deja el inventario principal acorde a los materiales de la orden.
// Regla: solo las REPARACIONES descuentan (el estimado solo cotiza). Una orden archivada devuelve su material,
// salvo que ya esté finalizada (ese material se usó). Llamar dentro de la transacción que modifica la orden.
export async function reconcileStock(c: PoolClient, orderId: string) {
  const { rows } = await c.query<{ product_id: string; code: string; desired: number; reserved: number }>(
    `WITH o AS (
       SELECT id, (order_kind = 'repair' AND (is_active OR status = 'finished')) AS keep
       FROM work_orders WHERE id = $1::uuid
     ),
     d AS (
       SELECT m.product_id, m.quantity FROM work_order_materials m JOIN o ON o.id = m.order_id WHERE o.keep
     ),
     r AS (
       SELECT product_id, quantity FROM order_stock_reservations WHERE order_id = $1::uuid
     )
     SELECT COALESCE(d.product_id, r.product_id) AS product_id, p.code,
            COALESCE(d.quantity, 0)::int AS desired, COALESCE(r.quantity, 0)::int AS reserved
     FROM d FULL JOIN r ON r.product_id = d.product_id
     JOIN products p ON p.id = COALESCE(d.product_id, r.product_id)
     WHERE COALESCE(d.quantity, 0) <> COALESCE(r.quantity, 0)
     ORDER BY COALESCE(d.product_id, r.product_id)`,
    [orderId],
  );

  // Orden fijo por producto para que dos órdenes a la vez no se bloqueen entre sí
  for (const row of rows) {
    const delta = row.desired - row.reserved;

    if (delta > 0) {
      const upd = await c.query(
        'UPDATE products SET stock = stock - $2::int WHERE id = $1::uuid AND is_active AND stock >= $2::int',
        [row.product_id, delta],
      );
      if (!upd.rowCount) {
        const { rows: cur } = await c.query<{ stock: number }>('SELECT stock FROM products WHERE id = $1::uuid', [row.product_id]);
        throw new AppError(`Stock insuficiente de ${row.code}: disponible ${cur[0]?.stock ?? 0}, se necesitan ${delta}`, 409);
      }
    } else {
      await c.query('UPDATE products SET stock = stock + $2::int WHERE id = $1::uuid', [row.product_id, -delta]);
    }

    if (row.desired > 0) {
      await c.query(
        `INSERT INTO order_stock_reservations (order_id, product_id, quantity) VALUES ($1::uuid, $2::uuid, $3::int)
         ON CONFLICT (order_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
        [orderId, row.product_id, row.desired],
      );
    } else {
      await c.query('DELETE FROM order_stock_reservations WHERE order_id = $1::uuid AND product_id = $2::uuid', [orderId, row.product_id]);
    }
  }
}
