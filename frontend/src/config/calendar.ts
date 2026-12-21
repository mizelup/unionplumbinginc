import type { CalendarOrder } from '../types/calendar';

export interface GroupColor { bg: string; fg: string; bar: string }

const PALETTE: GroupColor[] = [
  { bg: '#dbeafe', fg: '#1e40af', bar: '#3b82f6' }, // azul
  { bg: '#d1fae5', fg: '#065f46', bar: '#10b981' }, // verde
  { bg: '#ede9fe', fg: '#5b21b6', bar: '#8b5cf6' }, // violeta
  { bg: '#ffedd5', fg: '#9a3412', bar: '#f97316' }, // naranja
  { bg: '#fce7f3', fg: '#9d174d', bar: '#ec4899' }, // rosa
  { bg: '#cffafe', fg: '#155e75', bar: '#06b6d4' }, // celeste
  { bg: '#fef9c3', fg: '#854d0e', bar: '#eab308' }, // amarillo
];

export const NO_GROUP_COLOR: GroupColor = { bg: '#f1f5f9', fg: '#475569', bar: '#94a3b8' };

// Un color fijo por grupo (se asigna ordenando por id)
export function buildGroupColors(groups: { id: string }[]) {
  const map = new Map<string, GroupColor>();
  [...groups]
    .sort((a, b) => a.id.localeCompare(b.id))
    .forEach((g, i) => map.set(g.id, PALETTE[i % PALETTE.length]));
  return map;
}

export const colorFor = (colors: Map<string, GroupColor>, order: Pick<CalendarOrder, 'group_id'>): GroupColor =>
  (order.group_id && colors.get(order.group_id)) || NO_GROUP_COLOR;
