import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/httpClient';

// `fetcher` debe ser una referencia estable (ej. employeesApi.list)
export function useResource<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetcher());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error inesperado');
    } finally {
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => { void reload(); }, [reload]);

  return { data, loading, error, reload };
}