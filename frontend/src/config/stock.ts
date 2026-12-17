import type { StockStatus } from '../types/product';

export const stockLabels: Record<StockStatus, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  normal: { label: 'Normal', tone: 'success' },
  low: { label: 'Stock bajo', tone: 'warning' },
  out: { label: 'Agotado', tone: 'danger' },
};