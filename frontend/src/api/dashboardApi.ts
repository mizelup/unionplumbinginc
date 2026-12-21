import { http } from './httpClient';
import type { DashboardSummary } from '../types/dashboard';

export const dashboardApi = {
  summary: () => http.get<DashboardSummary>('/dashboard/summary'),
};