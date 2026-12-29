import { Link } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { orderCode } from '../../config/workOrders';
import type { MachineOverlap } from '../../types/machine';
import '../../styles/machinery.css';

interface Props { overlaps: MachineOverlap[]; newTab?: boolean }

export function MachineOverlapNotice({ overlaps, newTab }: Props) {
  if (!overlaps.length) return null;
  const linkProps = newTab ? { target: '_blank', rel: 'noreferrer' } : {};

  return (
    <div className="overlap-box overlap-box--machine" role="alert">
      <strong>
        <TriangleAlert size={16} style={{ verticalAlign: -3 }} /> Esta maquinaria ya está en otra orden del mismo día
      </strong>
      <ul>
        {overlaps.map((m) => (
          <li key={m.machine_id}>
            <b>{m.name}</b> ({m.code}) también va en:
            {m.orders.map((x) => (
              <span key={x.id}>
                {' '}· <Link to={`/work-orders/${x.id}`} {...linkProps}>{orderCode(x.number)}</Link>{' '}
                {x.same_group ? <span className="overlap-same">(mismo grupo)</span> : <span>({x.group_name ?? 'sin grupo'})</span>}
              </span>
            ))}
          </li>
        ))}
      </ul>
      <small>Una máquina no puede estar en dos lugares a la vez: confirma el horario o usa otra unidad.</small>
    </div>
  );
}
