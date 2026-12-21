import { http } from './httpClient';
import type { GeoCapabilities, Place, PlanOption, RouteOption } from '../types/geo';

const pt = (p: Place) => ({ lat: p.lat, lng: p.lng });

export const geoApi = {
  geocode: (q: string, near?: { lat: number; lng: number }) => {
    const p = new URLSearchParams({ q });
    if (near) { p.set('lat', String(near.lat)); p.set('lng', String(near.lng)); }
    return http.get<{ places: Place[] }>(`/geo/geocode?${p}`).then((r) => r.places);
  },
  route: (from: Place, to: Place, stops: Place[] = [], guidance = false) =>
    http
      .post<{ routes: RouteOption[] }>('/geo/route', { from: pt(from), to: pt(to), stops: stops.map(pt), guidance })
      .then((r) => r.routes),
  optimize: (from: Place, places: Place[], roundTrip: boolean) =>
    http
      .post<{ plans: PlanOption[] }>('/geo/optimize', { from: pt(from), places: places.map(pt), roundTrip })
      .then((r) => r.plans),
  // También sirve para renovar la sesión (el cliente http la refresca solo si da 401)
  capabilities: () => http.get<GeoCapabilities>('/geo/capabilities'),
};
