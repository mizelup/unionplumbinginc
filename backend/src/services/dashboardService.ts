import { DashboardModel } from '../models/Dashboard';
import type { Role } from '../models/User';
import { storageService } from './storageService';

interface Kpis {
  products: number;
  new_products_30d: number;
  low_stock: number;
  out_of_stock: number;
  categories: number;
  trucks: number;
  pending_review?: number;
  inventory_value?: string;
  potential_profit?: string;
  employees?: number;
}

export const dashboardService = {
  async summary(role: Role) {
    const [k, byCategory, attention, counts] = await Promise.all([
      DashboardModel.inventoryKpis(),
      DashboardModel.byCategory(),
      DashboardModel.attention(),
      DashboardModel.counts(),
    ]);

    // Las tarjetas financieras solo se envían al admin (se decide en el servidor)
    const kpis: Kpis = {
      products: k.products,
      new_products_30d: k.new_30d,
      low_stock: k.low_stock,
      out_of_stock: k.out_of_stock,
      categories: counts.categories,
      trucks: counts.trucks,
    };
    if (role !== 'truck_owner') kpis.pending_review = k.pending_review;
    if (role === 'admin') {
      kpis.inventory_value = k.inventory_value;
      kpis.potential_profit = k.potential_profit;
      kpis.employees = counts.employees;
    }

    const urls = await storageService.signedUrls(attention.map((a) => a.image_path).filter((p): p is string => !!p));

    return {
      kpis,
      by_category: byCategory,
      attention: attention.map(({ image_path, ...a }) => ({
        ...a,
        image_url: image_path ? (urls.get(image_path) ?? null) : null,
      })),
    };
  },
};