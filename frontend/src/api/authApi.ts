import { http } from './httpClient';
import type { User } from '../types/auth';

let sessionPromise: Promise<{ user: User | null }> | null = null;

export const authApi = {
  session: () => {
    sessionPromise ??= http
      .get<{ user: User | null }>('/auth/session')
      .finally(() => { sessionPromise = null; });
    return sessionPromise;
  },
  login: (email: string, password: string) =>
    http.post<{ user: User }>('/auth/login', { email, password }),
  logout: () => http.post<null>('/auth/logout'),
  forgotPassword: (email: string) =>
    http.post<{ message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    http.post<{ message: string }>('/auth/reset-password', { token, password }),
};