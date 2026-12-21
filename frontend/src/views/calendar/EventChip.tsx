import { MapPin, Package, Siren } from 'lucide-react';
import { orderCode } from '../../config/workOrders';
import type { GroupColor } from '../../config/calendar';
import type { CalendarOrder } from '../../types/calendar';
import { routeText } from '../../utils/routePlan';

interface Props {
  order: CalendarOrder;
  color: GroupColor;
  onSelect: (order: CalendarOrder) => void;
}

// Línea compacta de una orden (vista de mes y fila "sin hora")
export function EventChip({ order, color, onSelect }: Props) {
  const emergency = order.property_emergency || order.union_emergency;
  const route = routeText(order.route, order.route_plan);
  return (
    <button
      type="button"
      className={`cal-chip ${order.status === 'finished' ? 'is-finished' : ''}`}
      style={{ background: color.bg, color: color.fg, borderLeftColor: color.bar }}
      title={`${orderCode(order.number)} · ${order.name}${route ? `\n${route}` : ''}`}
      onClick={() => onSelect(order)}
    >
      {emergency && <Siren size={11} />}
         {order.overlap && <Package size={11} />}
      {order.route_plan && <MapPin size={11} />}
      <span>
        {order.start_time ? `${order.start_time} ` : ''}
        {order.order_kind === 'estimate' ? 'Est. ' : ''}
        {orderCode(order.number)} · {order.name}
      </span>
    </button>
  );
}
