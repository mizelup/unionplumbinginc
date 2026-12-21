import type { RoutePlan } from '../types/geo';

// "Salida → Metrocentro → Galerias"
export const formatRoutePlan = (p: RoutePlan) => p.stops.map((s) => s.name).join(' → ');

// "Ruta 01 · Salida → Metrocentro → Galerias" (lo que haya)
export const routeText = (route: string | null | undefined, plan: RoutePlan | null | undefined) =>
  [route ? `Ruta ${route}` : '', plan ? formatRoutePlan(plan) : ''].filter(Boolean).join(' · ');
