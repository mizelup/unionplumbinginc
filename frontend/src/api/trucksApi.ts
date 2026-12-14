import { http } from './httpClient';
import type { Truck } from '../types/truck';

export const trucksApi = {
  list: () => http.get<{ trucks: Truck[] }>('/trucks').then((r) => r.trucks),
};