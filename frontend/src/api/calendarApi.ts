import { http } from './httpClient';
import type { CalendarOrder } from '../types/calendar';

interface RangeParams {
  from: string;
  to: string;
  groupId?: string;
  unscheduled?: boolean; // solo órdenes sin grupo asignado
}

export const calendarApi = {
  range: (p: RangeParams) => {
    const q = new URLSearchParams({ from: p.from, to: p.to });
    if (p.groupId) q.set('groupId', p.groupId);
    if (p.unscheduled) q.set('unscheduled', 'true');
    return http.get<{ items: CalendarOrder[] }>(`/work-orders/calendar?${q}`).then((r) => r.items);
  },
};
