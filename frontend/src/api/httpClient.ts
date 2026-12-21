import { env } from '../config/env';

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(status: number, message: string, errors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown; parse?: 'json' | 'blob' };

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password'];

// Single-flight: si varias peticiones fallan con 401 a la vez, se refresca una sola vez
let refreshPromise: Promise<boolean> | null = null;

const refreshSession = (): Promise<boolean> => {
  refreshPromise ??= fetch(`${env.API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
};

async function request<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const { body, headers, parse, ...rest } = options;
  const isForm = body instanceof FormData;

  const res = await fetch(`${env.API_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      // con FormData el navegador pone el Content-Type (y el boundary) solo
      ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });

  const basePath = path.split('?')[0];
  if (res.status === 401 && retry && !NO_REFRESH.includes(basePath)) {
    if (await refreshSession()) return request<T>(path, options, false);
    window.dispatchEvent(new Event('auth:expired'));
  }

  if (res.ok && parse === 'blob') return (await res.blob()) as T; // archivos (PDF)

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'Error de conexión', data?.errors);
  return data as T;
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  blob: (path: string) => request<Blob>(path, { parse: 'blob', headers: { Accept: 'application/pdf' } }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form }),
};