import { http } from './httpClient';
import type { Category } from '../types/category';

export const categoriesApi = {
  list: () => http.get<{ categories: Category[] }>('/categories').then((r) => r.categories),
  create: (name: string) => http.post<{ category: Category }>('/categories', { name }).then((r) => r.category),
  update: (id: string, name: string) =>
    http.put<{ category: Category }>(`/categories/${id}`, { name }).then((r) => r.category),
  remove: (id: string) => http.delete<null>(`/categories/${id}`),
};