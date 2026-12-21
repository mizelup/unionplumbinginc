import { Plus } from 'lucide-react';
import { colorFor, type GroupColor } from '../../config/calendar';
import { addDays, monthGridStart, toISO } from '../../utils/calendarDates';
import type { CalendarOrder } from '../../types/calendar';
import { EventChip } from './EventChip';

const MAX_VISIBLE = 3;

interface Props {
  cursor: Date;
  byDate: Map<string, CalendarOrder[]>;
  colors: Map<string, GroupColor>;
  canCreate: boolean;
  onCreate: (date: string) => void;
  onSelect: (order: CalendarOrder) => void;
  onOpenDay: (date: string) => void;
}

export function MonthGrid({ cursor, byDate, colors, canCreate, onCreate, onSelect, onOpenDay }: Props) {
  const start = monthGridStart(cursor);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const today = toISO(new Date());
  const month = cursor.getMonth();
  const weekdays = days.slice(0, 7).map((d) => d.toLocaleDateString('es', { weekday: 'short' }));

  return (
    <div className="cal-month">
      <div className="cal-month__head">
        {weekdays.map((w) => <div key={w}>{w}</div>)}
      </div>
      <div className="cal-month__body">
        {days.map((d) => {
          const iso = toISO(d);
          const list = byDate.get(iso) ?? [];
          const hidden = list.length - MAX_VISIBLE;
          return (
            <div
              key={iso}
              className={`cal-cell ${d.getMonth() === month ? '' : 'is-other'} ${iso === today ? 'is-today' : ''}`}
            >
              <div className="cal-cell__top">
                <button type="button" className="cal-cell__num" onClick={() => onOpenDay(iso)} aria-label={`Ver el día ${iso}`}>
                  {d.getDate()}
                </button>
                {canCreate && (
                  <button type="button" className="cal-cell__add" onClick={() => onCreate(iso)} aria-label="Nueva orden este día" title="Nueva orden">
                    <Plus size={15} />
                  </button>
                )}
              </div>
              {list.slice(0, MAX_VISIBLE).map((o) => (
                <EventChip key={o.id} order={o} color={colorFor(colors, o)} onSelect={onSelect} />
              ))}
              {hidden > 0 && (
                <button type="button" className="cal-more" onClick={() => onOpenDay(iso)}>
                  +{hidden} más
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
