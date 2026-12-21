import { timeToMinutes } from '../../utils/calendarDates';

// Las órdenes no guardan duración: en la cuadrícula se dibujan como bloques de 1 hora
export const DEFAULT_MINUTES = 60;

export interface Positioned<T> {
  item: T;
  start: number; // minutos desde las 00:00
  end: number;
  lane: number; // carril dentro del grupo de eventos que se cruzan
  lanes: number; // total de carriles de ese grupo
}

// Reparte en carriles las órdenes de un día que se cruzan en horario, para que no queden encimadas
export function layoutDay<T extends { start_time: string | null }>(items: T[]): Positioned<T>[] {
  const timed = items
    .filter((i) => i.start_time)
    .map((item) => {
      const start = timeToMinutes(item.start_time as string);
      return { item, start, end: start + DEFAULT_MINUTES };
    })
    .sort((a, b) => a.start - b.start);

  const result: Positioned<T>[] = [];
  let cluster: Positioned<T>[] = [];
  let clusterEnd = -1;

  const flush = () => {
    const lanes = Math.max(...cluster.map((c) => c.lane)) + 1;
    for (const c of cluster) c.lanes = lanes;
    result.push(...cluster);
    cluster = [];
    clusterEnd = -1;
  };

  for (const e of timed) {
    if (cluster.length && e.start >= clusterEnd) flush();
    const busy = new Set(cluster.filter((c) => c.end > e.start).map((c) => c.lane));
    let lane = 0;
    while (busy.has(lane)) lane++;
    cluster.push({ ...e, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, e.end);
  }
  if (cluster.length) flush();
  return result;
}
