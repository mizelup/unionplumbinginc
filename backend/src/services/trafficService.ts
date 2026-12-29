import { env } from '../config/env';
import type { TileParams } from '../validators/geoValidators';

// Capa de tráfico en vivo de TomTom. El navegador nunca habla con TomTom ni ve la clave:
// pide los mosaicos a nuestro backend y este los trae.
const TIMEOUT_MS = 8_000;
const DAILY_CAP = 40_000;          // tope propio por debajo de los 50,000 gratis al día de TomTom

// PNG transparente de 1x1: se devuelve cuando no hay datos, para que el mapa no marque errores
export const EMPTY_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=',
  'base64',
);

let day = '';
let used = 0;

const underDailyCap = () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; }
  return used < DAILY_CAP;
};

export const trafficService = {
  available: () => !!env.TOMTOM_API_KEY,

  // Los términos de TomTom no permiten guardar resultados para varios usuarios: no hay caché en el servidor,
  // solo la del navegador y únicamente por el tiempo que indique TomTom.
  async tile({ z, x, y }: TileParams): Promise<{ png: Buffer; cacheControl: string }> {
    const empty = { png: EMPTY_TILE, cacheControl: 'no-store' };
    if (!env.TOMTOM_API_KEY) return empty;

    const id = `${z}/${x}/${y}`;
    if (!underDailyCap()) return empty;
    used += 1;

    try {
      const res = await fetch(
        `https://api.tomtom.com/traffic/map/4/tile/flow/relative/${id}.png?tileSize=256&key=${encodeURIComponent(env.TOMTOM_API_KEY)}`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      if (!res.ok) {
        console.error(`[trafico] mosaico -> ${res.status}`); // nunca se imprime la URL (lleva la clave)
        return empty;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      return { png: buf, cacheControl: res.headers.get('cache-control') ?? 'no-store' };
    } catch {
      return empty;
    }
  },
};
