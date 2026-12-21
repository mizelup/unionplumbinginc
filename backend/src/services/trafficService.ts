import { env } from '../config/env';
import type { TileParams } from '../validators/geoValidators';

// Capa de tráfico en vivo de TomTom. El navegador nunca habla con TomTom ni ve la clave:
// pide los mosaicos a nuestro backend y este los trae.
const TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 2 * 60_000;   // el tráfico cambia poco en 2 minutos y así varios usuarios comparten el mismo mosaico
const CACHE_MAX = 800;
const DAILY_CAP = 40_000;          // tope propio por debajo de los 50,000 gratis al día de TomTom

// PNG transparente de 1x1: se devuelve cuando no hay datos, para que el mapa no marque errores
export const EMPTY_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const cache = new Map<string, { buf: Buffer; exp: number }>();
let day = '';
let used = 0;

const underDailyCap = () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; }
  return used < DAILY_CAP;
};

export const trafficService = {
  available: () => !!env.TOMTOM_API_KEY,

  async tile({ z, x, y }: TileParams): Promise<Buffer> {
    if (!env.TOMTOM_API_KEY) return EMPTY_TILE;

    const id = `${z}/${x}/${y}`;
    const hit = cache.get(id);
    if (hit && hit.exp > Date.now()) return hit.buf;

    if (!underDailyCap()) return EMPTY_TILE;
    used += 1;

    try {
      const res = await fetch(
        `https://api.tomtom.com/traffic/map/4/tile/flow/relative/${id}.png?tileSize=256&key=${encodeURIComponent(env.TOMTOM_API_KEY)}`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      if (!res.ok) {
        console.error(`[trafico] mosaico -> ${res.status}`); // nunca se imprime la URL (lleva la clave)
        return EMPTY_TILE;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string); // el más viejo
      cache.set(id, { buf, exp: Date.now() + CACHE_TTL_MS });
      return buf;
    } catch {
      return EMPTY_TILE;
    }
  },
};
