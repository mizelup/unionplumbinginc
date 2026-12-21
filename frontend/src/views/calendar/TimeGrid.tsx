import { routeText } from '../../utils/routePlan';
import { useEffect, useState, type MouseEvent } from 'react';
import { Package, Siren } from 'lucide-react';
import { orderCode } from '../../config/workOrders';
import { colorFor, type GroupColor } from '../../config/calendar';
import { fromISO, minutesToTime, timeToMinutes, toISO } from '../../utils/calendarDates';
import type { CalendarOrder } from '../../types/calendar';
import { EventChip } from './EventChip';
import { DEFAULT_MINUTES, layoutDay } from './layout';

const HOUR_PX = 56;

interface Props {
  days: string[]; // 1 día (vista día) o 7 (vista semana)
  byDate: Map<string, CalendarOrder[]>;
  colors: Map<string, GroupColor>;
  canCreate: boolean;
  onCreate: (date: string, time: string) => void;
  onSelect: (order: CalendarOrder) => void;
}

export function TimeGrid({ days, byDate, colors, canCreate, onCreate, onSelect }: Props) {
  // La línea roja de "ahora" se mueve cada minuto
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const today = toISO(now);

  // El rango de horas se ajusta a las órdenes visibles (mínimo 7:00 a 19:00)
  const minutes = days
    .flatMap((d) => byDate.get(d) ?? [])
    .filter((o) => o.start_time)
    .map((o) => timeToMinutes(o.start_time as string));
  const startHour = Math.min(7, minutes.length ? Math.floor(Math.min(...minutes) / 60) : 7);
  const endHour = Math.min(24, Math.max(19, minutes.length ? Math.ceil((Math.max(...minutes) + DEFAULT_MINUTES) / 60) : 19));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = hours.length * HOUR_PX;
  const columns = `56px repeat(${days.length}, minmax(0, 1fr))`;

  const hasUntimed = days.some((d) => (byDate.get(d) ?? []).some((o) => !o.start_time));

  const onColumnClick = (e: MouseEvent<HTMLDivElement>, date: string) => {
    if (!canCreate || (e.target as HTMLElement).closest('.cal-event')) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const slot = Math.floor(y / (HOUR_PX / 2)); // bloques de 30 minutos
    onCreate(date, minutesToTime(Math.min(startHour * 60 + slot * 30, 23 * 60 + 30)));
  };

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = nowMinutes >= startHour * 60 && nowMinutes < endHour * 60
    ? ((nowMinutes - startHour * 60) / 60) * HOUR_PX
    : null;

  return (
    <div className="cal-time-scroll">
      <div className="cal-time-inner">
        <div className="cal-time__head" style={{ display: 'grid', gridTemplateColumns: columns }}>
          <div />
          {days.map((d) => {
            const date = fromISO(d);
            return (
              <div key={d} className={d === today ? 'is-today' : ''}>
                <div className="cal-dayname">{date.toLocaleDateString('es', { weekday: 'short' })}</div>
                <span className="cal-daynum">{date.getDate()}</span>
              </div>
            );
          })}
        </div>

        {hasUntimed && (
          <div className="cal-time__untimed" style={{ display: 'grid', gridTemplateColumns: columns }}>
            <div>Sin hora</div>
            {days.map((d) => (
              <div key={d}>
                {(byDate.get(d) ?? []).filter((o) => !o.start_time).map((o) => (
                  <EventChip key={o.id} order={o} color={colorFor(colors, o)} onSelect={onSelect} />
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="cal-time__body" style={{ display: 'grid', gridTemplateColumns: columns, height }}>
          <div className="cal-gutter">
            {hours.map((h, i) => (
              <span key={h} style={{ top: i * HOUR_PX + 2 }}>{String(h).padStart(2, '0')}:00</span>
            ))}
          </div>

          {days.map((d) => (
            <div
              key={d}
              className={`cal-col ${canCreate ? 'can-create' : ''} ${d === today ? 'is-today' : ''}`}
              style={{ backgroundSize: `100% ${HOUR_PX}px` }}
              title={canCreate ? 'Clic en un espacio vacío para crear una orden' : undefined}
              onClick={(e) => onColumnClick(e, d)}
            >
              {layoutDay(byDate.get(d) ?? []).map(({ item, start, lane, lanes }) => {
                const c = colorFor(colors, item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`cal-event ${item.status === 'finished' ? 'is-finished' : ''}`}
                    style={{
                      top: ((start - startHour * 60) / 60) * HOUR_PX,
                      height: Math.max((DEFAULT_MINUTES / 60) * HOUR_PX - 3, 26),
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                      background: c.bg,
                      color: c.fg,
                      borderLeftColor: c.bar,
                    }}
                    onClick={() => onSelect(item)}
                  >
                    <b>
                      {(item.property_emergency || item.union_emergency) && <Siren size={11} style={{ marginRight: 3 }} />}
                      {item.overlap && <Package size={11} style={{ marginRight: 3 }} />}
                      {item.start_time} · {orderCode(item.number)}
                    </b>
                    <small>
                      {item.order_kind === 'estimate' ? 'Est. · ' : ''}{item.name}{item.place ? ` · ${item.place}` : ''}
                    </small>
                    {(item.route || item.route_plan) && (
                      <small className="cal-event__route">{routeText(item.route, item.route_plan)}</small>
                    )}
                  </button>
                );
              })}
              {d === today && nowTop !== null && <div className="cal-now" style={{ top: nowTop }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
