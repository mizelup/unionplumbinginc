// Mapa base de OpenStreetMap (gratis, sin clave). Debe mostrarse siempre la atribución.
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> | rutas &copy; <a href="https://openrouteservice.org" target="_blank" rel="noreferrer">openrouteservice by HeiGIT</a>';

// Vista inicial antes de buscar nada. Cámbiala por la zona donde trabaja la empresa: [latitud, longitud]
export const DEFAULT_CENTER: [number, number] = [34.15, -118.65];
export const DEFAULT_ZOOM = 10;

export const formatDuration = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
