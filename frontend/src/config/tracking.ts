import type { TruckShift } from '../types/tracking';

export const SEND_EVERY_MS = 15_000; // cada cuánto envía su ubicación el teléfono
export const POLL_EVERY_MS = 10_000; // cada cuánto se actualiza el mapa de la oficina
const OFFLINE_AFTER_S = 90;          // sin señal durante este tiempo = "Sin señal"

export const isOnline = (s: TruckShift) => s.seen_ago !== null && s.seen_ago <= OFFLINE_AFTER_S;

export function formatAgo(sec: number) {
  if (sec < 60) return `hace ${sec} s`;
  const min = Math.floor(sec / 60);
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}
