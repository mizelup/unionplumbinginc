import { http } from './httpClient';
import type { StockLineInput, StockMovement, Truck, TruckItem, TrucksOverview } from '../types/truck';

export const trucksApi = {
  overview: () => http.get<TrucksOverview>('/trucks'),
  list: () => http.get<TrucksOverview>('/trucks').then((r) => r.trucks), // usado por el formulario de empleados
  get: (id: string) => http.get<{ truck: Truck }>(`/trucks/${id}`).then((r) => r.truck),
  items: (id: string, q?: string) =>
    http.get<{ items: TruckItem[] }>(`/trucks/${id}/items${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.items),
  movements: (id: string) =>
    http.get<{ movements: StockMovement[] }>(`/trucks/${id}/movements`).then((r) => r.movements),
  load: (id: string, items: StockLineInput[], note?: string) =>
    http.post<{ truck: Truck }>(`/trucks/${id}/load`, { items, note }).then((r) => r.truck),
  deliver: (id: string, items: StockLineInput[], note?: string) =>
    http.post<{ truck: Truck }>(`/trucks/${id}/deliver`, { items, note }).then((r) => r.truck),
};