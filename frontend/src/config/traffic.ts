import { env } from './env';

// Capa de tráfico en vivo: la sirve nuestro backend (la clave de TomTom nunca llega al navegador).
// Las cookies de sesión viajan solas con cada imagen.
export const TRAFFIC_TILE_URL = `${env.API_URL}/geo/traffic/{z}/{x}/{y}`;
export const TRAFFIC_ATTRIBUTION = '&copy; <a href="https://www.tomtom.com" target="_blank" rel="noreferrer">TomTom</a>';

export const TRAFFIC_REFRESH_MS = 3 * 60_000; // el mapa vuelve a pedir el tráfico cada 3 minutos
