import { http } from './httpClient';
import type {
  PriceHistoryEntry, PricePreview, Product, ProductFilters, ProductInput, ProductPage,
} from '../types/product';

export const productsApi = {
  list: (f: ProductFilters) => {
    const params = new URLSearchParams();
    if (f.q) params.set('q', f.q);
    if (f.categoryId) params.set('categoryId', f.categoryId);
    if (f.stockStatus) params.set('stockStatus', f.stockStatus);
    if (f.priceStatus) params.set('priceStatus', f.priceStatus);
    params.set('page', String(f.page));
    params.set('pageSize', String(f.pageSize));
    return http.get<ProductPage>(`/products?${params}`);
  },
  suppliers: () => http.get<{ suppliers: string[] }>('/products/suppliers').then((r) => r.suppliers),
  pricePreview: (purchasePrice: number) =>
    http.get<{ preview: PricePreview }>(`/products/price-preview?purchasePrice=${purchasePrice}`).then((r) => r.preview),
  priceHistory: (id: string) =>
    http.get<{ history: PriceHistoryEntry[] }>(`/products/${id}/price-history`).then((r) => r.history),
  create: (data: ProductInput) => http.post<{ product: Product }>('/products', data).then((r) => r.product),
  update: (id: string, data: ProductInput) =>
    http.put<{ product: Product }>(`/products/${id}`, data).then((r) => r.product),
  archive: (id: string) => http.delete<null>(`/products/${id}`),
  approveReview: (id: string, increment: number) =>
    http.post<{ product: Product }>(`/products/${id}/approve-review`, { increment }).then((r) => r.product),
  uploadImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('image', file);
    return http.upload<{ product: Product }>(`/products/${id}/image`, form).then((r) => r.product);
  },
  removeImage: (id: string) => http.delete<{ product: Product }>(`/products/${id}/image`).then((r) => r.product),
};