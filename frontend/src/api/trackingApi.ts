import { http } from './httpClient';
import type { MyTracking, PositionInput, StartShiftInput, TruckShift } from '../types/tracking';

export const trackingApi = {
  live: () => http.get<{ shifts: TruckShift[] }>('/tracking/live').then((r) => r.shifts),
  me: () => http.get<MyTracking>('/tracking/me'),
  start: (input: StartShiftInput) => http.post<{ shift: TruckShift }>('/tracking/shifts', input).then((r) => r.shift),
  position: (id: string, input: PositionInput) => http.post<null>(`/tracking/shifts/${id}/position`, input),
  stop: (id: string) => http.post<null>(`/tracking/shifts/${id}/stop`),
};
