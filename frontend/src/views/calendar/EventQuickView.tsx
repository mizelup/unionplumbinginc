import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { kindLabels, orderCode, serviceTypeLabels, statusInfo } from '../../config/workOrders';
import type { GroupColor } from '../../config/calendar';
import { formatDate } from '../../utils/format';
import { formatRoutePlan } from '../../utils/routePlan';
import type { CalendarOrder } from '../../types/calendar';
import { ModalShell } from '../workOrders/ModalShell';

interface Props {
  order: CalendarOrder;
  color: GroupColor;
  onClose: () => void;
}

// Vista rápida de una orden: lo esencial sin salir del calendario
export function EventQuickView({ order, color, onClose }: Props) {
  const status = statusInfo[order.status];
  return (
    <ModalShell title={`${orderCode(order.number)} · ${order.name}`} onClose={onClose}>
      <div className="stack" style={{ marginBottom: '1rem' }}>
        <Badge tone={status.tone}>{status.label}</Badge>
        <Badge tone="info">{kindLabels[order.order_kind]}</Badge>
        {order.estimate_decision === 'pending' && <Badge tone="warning">Esperando cliente</Badge>}
        {order.estimate_decision === 'accepted' && <Badge tone="success">Aceptado</Badge>}
        {order.estimate_decision === 'rejected' && <Badge tone="danger">Rechazado</Badge>}
        {order.property_emergency && <Badge tone="danger">Property emergency</Badge>}
        {order.union_emergency && <Badge tone="warning">Union emergency</Badge>}
      </div>

      <dl className="kv">
        <div>
          <dt>Fecha</dt>
          <dd>{formatDate(order.scheduled_date)}{order.start_time ? ` · ${order.start_time}` : ' · sin hora'}</dd>
        </div>
        <div>
          <dt>Grupo</dt>
          <dd>
            <span className="cal-dot" style={{ background: color.bar, marginRight: 6 }} />
            {order.group_name ?? 'Sin asignar'}
          </dd>
        </div>
        <div><dt>Propiedad</dt><dd>{order.place ?? '—'}</dd></div>
        <div><dt>Servicio</dt><dd>{serviceTypeLabels[order.service_type]}</dd></div>
        <div><dt>Ruta</dt><dd>{order.route ? `Ruta ${order.route}` : order.route_plan ? '' : '—'}</dd></div>
      </dl>
      {order.route_plan && (
        <div className="cal-route">
          <h4 style={{ margin: '1rem 0 0.4rem' }}>Ruta a seguir</h4>
          <p style={{ margin: 0 }}><b>{formatRoutePlan(order.route_plan)}</b></p>
          <p className="cell-sub" style={{ margin: '0.2rem 0 0.5rem' }}>
            {order.route_plan.duration_min} min · {order.route_plan.distance_km} km{order.route_plan.round_trip ? ' · con regreso' : ''}
          </p>
          <ol className="cal-route__list">
            {order.route_plan.stops.map((s, k) => (
              <li key={k}><b>{s.name}</b><span className="cell-sub">{s.address}</span></li>
            ))}
          </ol>
        </div>
      )}                            
      <h4 style={{ margin: '1rem 0 0.5rem' }}>Materiales ({order.materials.length})</h4>
      {order.overlap && (
        <div className="overlap-box" style={{ marginBottom: '0.6rem' }}>
          Este grupo lleva materiales repetidos con otra orden del mismo día.
        </div>
      )}
      {order.materials.length === 0 ? (
        <p className="cell-sub">Sin materiales asignados.</p>
      ) : (
        <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
          {order.materials.map((m) => <li key={m.product_id}>{m.quantity} × {m.name}</li>)}
        </ul>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onClose}>Cerrar</button>
        <Link className="btn btn--primary" to={`/work-orders/${order.id}`}>Abrir orden</Link>
      </div>
    </ModalShell>
  );
}
