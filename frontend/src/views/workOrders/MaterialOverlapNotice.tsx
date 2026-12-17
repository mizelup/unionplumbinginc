import { Link } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { orderCode } from '../../config/workOrders';
import type { MaterialOverlap } from '../../types/workOrder';

interface Props { overlaps: MaterialOverlap[]; newTab?: boolean }

export function MaterialOverlapNotice({ overlaps, newTab }: Props) {
  if (!overlaps.length) return null;
  const linkProps = newTab ? { target: '_blank', rel: 'noreferrer' } : {};

  return (
    <div className="overlap-box" role="alert">
      <strong>
        <TriangleAlert size={16} style={{ verticalAlign: -3 }} /> Este grupo ya lleva estos materiales en otra orden del mismo día
      </strong>
      <ul>
        {overlaps.map((m) => {
          const total = m.this_quantity + m.orders.reduce((sum, x) => sum + x.quantity, 0);
          return (
            <li key={m.product_id}>
              <b>{m.product_name}</b>: esta orden {m.this_quantity}
              {m.orders.map((x) => (
                <span key={x.id}> · <Link to={`/work-orders/${x.id}`} {...linkProps}>{orderCode(x.number)}</Link> {x.quantity}</span>
              ))}
              {' '}= <b>{total}</b> en total
              {total > m.stock ? <> — <b>en bodega solo hay {m.stock}</b></> : <> (en bodega hay {m.stock})</>}
            </li>
          );
        })}
      </ul>
      <small>Confirma que el camión lleve la cantidad suficiente para todas las órdenes.</small>
    </div>
  );
}