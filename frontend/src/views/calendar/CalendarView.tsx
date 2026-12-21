import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Segmented } from '../../components/ui/Segmented';
import { calendarApi } from '../../api/calendarApi';
import { groupsApi } from '../../api/groupsApi';
import { ApiError } from '../../api/httpClient';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { buildGroupColors, colorFor, NO_GROUP_COLOR } from '../../config/calendar';
import { addDays, addMonths, capitalize, fromISO, monthGridStart, startOfWeek, toISO } from '../../utils/calendarDates';
import type { CalendarOrder, CalendarViewMode } from '../../types/calendar';
import { EventQuickView } from './EventQuickView';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';

const NO_GROUP = 'none';

function markOverlaps(list: Omit<CalendarOrder, 'overlap'>[]): CalendarOrder[] {
  const seen = new Map<string, Set<string>>(); // grupo|fecha|producto -> ids de órdenes
  for (const o of list) {
    if (!o.group_id || o.status === 'finished') continue;
    for (const m of o.materials) {
      const key = `${o.group_id}|${o.scheduled_date}|${m.product_id}`;
      (seen.get(key) ?? seen.set(key, new Set()).get(key)!).add(o.id);
    }
  }
  return list.map((o) => ({
    ...o,
    overlap:
      !!o.group_id && o.status !== 'finished' &&
      o.materials.some((m) => (seen.get(`${o.group_id}|${o.scheduled_date}|${m.product_id}`)?.size ?? 0) > 1),
  }));
}

export default function CalendarView() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.role === 'warehouse';
  const groups = useResource(groupsApi.list);

  const [view, setView] = useState<CalendarViewMode>('week');
  const [cursorISO, setCursorISO] = useState(() => toISO(new Date()));
  const [groupFilter, setGroupFilter] = useState('');
  const [items, setItems] = useState<CalendarOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<CalendarOrder | null>(null);

  const cursor = fromISO(cursorISO);

  // Rango de fechas que se pide al servidor según la vista
  const range = useMemo(() => {
    const c = fromISO(cursorISO);
    if (view === 'day') return { from: cursorISO, to: cursorISO };
    if (view === 'week') {
      const s = startOfWeek(c);
      return { from: toISO(s), to: toISO(addDays(s, 6)) };
    }
    const s = monthGridStart(c);
    return { from: toISO(s), to: toISO(addDays(s, 41)) };
  }, [view, cursorISO]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    calendarApi
      .range({
        from: range.from,
        to: range.to,
        groupId: groupFilter && groupFilter !== NO_GROUP ? groupFilter : undefined,
        unscheduled: groupFilter === NO_GROUP,
      })
          .then((r) => { if (!cancelled) setItems(markOverlaps(r)); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range.from, range.to, groupFilter]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarOrder[]>();
    for (const o of items) {
      const list = map.get(o.scheduled_date);
      if (list) list.push(o);
      else map.set(o.scheduled_date, [o]);
    }
    return map;
  }, [items]);

  const colors = useMemo(() => buildGroupColors(groups.data ?? []), [groups.data]);

  const move = (dir: 1 | -1) => {
    const next = view === 'day' ? addDays(cursor, dir) : view === 'week' ? addDays(cursor, 7 * dir) : addMonths(cursor, dir);
    setCursorISO(toISO(next));
  };

  const openDay = (date: string) => { setCursorISO(date); setView('day'); };

  // Crear desde el calendario: el formulario se abre con la fecha, la hora y el grupo ya puestos
  const createAt = (date: string, time?: string) => {
    const p = new URLSearchParams({ date });
    if (time) p.set('time', time);
    if (groupFilter && groupFilter !== NO_GROUP) p.set('groupId', groupFilter);
    navigate(`/work-orders/nueva?${p}`);
  };

  const title =
    view === 'month'
      ? capitalize(cursor.toLocaleDateString('es', { month: 'long', year: 'numeric' }))
      : view === 'day'
        ? capitalize(cursor.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
        : `${fromISO(range.from).toLocaleDateString('es', { day: 'numeric', month: 'short' })} – ${fromISO(range.to).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}`;

  const days = view === 'day'
    ? [cursorISO]
    : Array.from({ length: 7 }, (_, i) => toISO(addDays(fromISO(range.from), i)));

  const hasUngrouped = items.some((o) => !o.group_id);

  return (
    <>
      <PageHeader
        title="Calendario"
        subtitle="Órdenes de trabajo por día, semana o mes"
        crumbs={[{ label: 'Calendario' }]}
        actions={canCreate && <Link className="btn btn--primary" to="/work-orders/nueva"><Plus size={16} /> Nueva orden</Link>}
      />

      <section className="panel">
        <div className="cal-toolbar">
          <div className="cal-toolbar__nav">
            <button type="button" className="btn btn--outline" onClick={() => setCursorISO(toISO(new Date()))}>Hoy</button>
            <button type="button" className="icon-btn" aria-label="Anterior" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
            <button type="button" className="icon-btn" aria-label="Siguiente" onClick={() => move(1)}><ChevronRight size={18} /></button>
            <h2 className="cal-title">{title}</h2>
          </div>
          <div className="cal-toolbar__right">
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} aria-label="Filtrar por grupo">
              <option value="">Todos los grupos</option>
              <option value={NO_GROUP}>Sin grupo asignado</option>
              {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <Segmented
              options={[{ value: 'day', label: 'Día' }, { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }]}
              value={view}
              onChange={setView}
            />
          </div>
        </div>

        {(groups.data?.length ?? 0) > 0 && (
          <div className="cal-legend">
            {groups.data?.map((g) => (
              <span key={g.id}><i className="cal-dot" style={{ background: colorFor(colors, { group_id: g.id }).bar }} />{g.name}</span>
            ))}
            {hasUngrouped && <span><i className="cal-dot" style={{ background: NO_GROUP_COLOR.bar }} />Sin grupo</span>}
          </div>
        )}

        {error && <div className="alert alert--error">{error}</div>}

        <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
          {view === 'month' ? (
            <MonthGrid
              cursor={cursor} byDate={byDate} colors={colors} canCreate={canCreate}
              onCreate={(d) => createAt(d)} onSelect={setSelected} onOpenDay={openDay}
            />
          ) : (
            <TimeGrid
              days={days} byDate={byDate} colors={colors} canCreate={canCreate}
              onCreate={createAt} onSelect={setSelected}
            />
          )}
        </div>
      </section>

      {selected && (
        <EventQuickView order={selected} color={colorFor(colors, selected)} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
