export type LL = [number, number]; // [lat, lng]

const R = 6_371_000; // radio de la Tierra en metros
const rad = (d: number) => (d * Math.PI) / 180;

// Distancia en metros entre dos puntos
export function haversine(a: LL, b: LL): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Metros acumulados desde el inicio de la ruta hasta cada punto
export function cumulative(coords: LL[]): number[] {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + haversine(coords[i - 1], coords[i]));
  return out;
}

// Punto de la ruta más cercano a una posición, y a qué distancia está
export function nearest(coords: LL[], p: LL): { index: number; dist: number } {
  let index = 0;
  let dist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversine(coords[i], p);
    if (d < dist) { dist = d; index = i; }
  }
  return { index, dist };
}

export const formatDistance = (m: number) =>
  m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;

export const clockIn = (min: number) =>
  new Date(Date.now() + min * 60_000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
