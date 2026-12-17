import { AppError } from '../utils/AppError';
import { calculatePricing, fromCents, toCents, type Pricing } from '../utils/pricing';
import {
  ProductModel, type BaseData, type HistoryRow, type PricingData, type ProductFilters, type ProductRow,
} from '../models/Product';
import { PriceTierModel } from '../models/PriceTier';
import { CategoryModel } from '../models/Category';
import type { Role } from '../models/User';
import { storageService } from './storageService';

interface ProductInput {
  code: string;
  name: string;
  categoryId: string;
  supplier?: string;
  purchasePrice: number;
  stock: number;
  minStock: number | null;
  purchasedAt: string;
}

const toBase = (i: ProductInput): BaseData => ({
  code: i.code,
  name: i.name,
  categoryId: i.categoryId,
  supplier: i.supplier?.trim() || null,
  stock: i.stock,
  minStock: i.minStock,
  purchasedAt: i.purchasedAt,
});

const toPricingData = (p: Pricing): PricingData => ({
  purchasePrice: fromCents(p.purchaseCents),
  taxAmount: fromCents(p.taxCents),
  increment: p.incrementCents === null ? null : fromCents(p.incrementCents),
  salePrice: p.saleCents === null ? null : fromCents(p.saleCents),
  priceStatus: p.status,
});

// Lo que cada rol puede ver se decide aquí, en el servidor
function toView(row: ProductRow, role: Role, imageUrl: string | null) {
  const base = {
    id: row.id,
    code: row.code,
    name: row.name,
    category_id: row.category_id,
    category_name: row.category_name,
    supplier: row.supplier,
    image_url: imageUrl,
    stock: row.stock,
    min_stock: row.min_stock,
    stock_status: row.stock_status,
    purchased_at: row.purchased_at,
  };
  if (role === 'truck_owner') return base;

  const priced = {
    ...base,
    purchase_price: row.purchase_price,
    tax_amount: row.tax_amount,
    sale_price: row.sale_price,
    price_status: row.price_status,
  };
  if (role !== 'admin') return priced;
  return { ...priced, profit: row.increment };
}

async function present(rows: ProductRow[], role: Role) {
  const urls = await storageService.signedUrls(rows.map((r) => r.image_path).filter((p): p is string => !!p));
  return rows.map((r) => toView(r, role, r.image_path ? (urls.get(r.image_path) ?? null) : null));
}

async function assertValid(input: ProductInput, excludeId?: string) {
  if (await ProductModel.codeTaken(input.code, excludeId)) throw new AppError('Ya existe un producto con ese código', 409);
  if (!(await CategoryModel.findById(input.categoryId))) throw new AppError('La categoría no existe', 400);
}

export const productService = {
  async list(filters: ProductFilters, role: Role) {
    const { rows, total } = await ProductModel.findPage(filters);
    return { items: await present(rows, role), total, page: filters.page, pageSize: filters.pageSize };
  },

  async get(id: string, role: Role) {
    const row = await ProductModel.findById(id);
    if (!row) throw new AppError('Producto no encontrado', 404);
    return (await present([row], role))[0];
  },

  suppliers: () => ProductModel.suppliers(),

  async preview(purchasePrice: number, role: Role) {
    const p = calculatePricing(purchasePrice, await PriceTierModel.findAll());
    return {
      purchase_price: fromCents(p.purchaseCents),
      tax_amount: fromCents(p.taxCents),
      cost_with_tax: fromCents(p.costWithTaxCents),
      sale_price: p.saleCents === null ? null : fromCents(p.saleCents),
      price_status: p.status,
      profit: role === 'admin' && p.incrementCents !== null ? fromCents(p.incrementCents) : null,
    };
  },

  async create(input: ProductInput, userId: string, role: Role) {
    await assertValid(input);
    const pricing = toPricingData(calculatePricing(input.purchasePrice, await PriceTierModel.findAll()));
    const id = await ProductModel.create(toBase(input), pricing, userId);
    return productService.get(id, role);
  },

  async update(id: string, input: ProductInput, userId: string, role: Role) {
    const current = await ProductModel.findById(id);
    if (!current) throw new AppError('Producto no encontrado', 404);
    await assertValid(input, id);

    const priceChanged = toCents(current.purchase_price) !== toCents(input.purchasePrice);
    const pricing = priceChanged
      ? toPricingData(calculatePricing(input.purchasePrice, await PriceTierModel.findAll()))
      : null;

    await ProductModel.update(id, toBase(input), pricing, userId);
    return productService.get(id, role);
  },

  async approveReview(id: string, increment: number, userId: string, role: Role) {
    await productService.get(id, role);
    const ok = await ProductModel.approveReview(id, fromCents(toCents(increment)), userId);
    if (!ok) throw new AppError('El producto no está pendiente de revisión', 409);
    return productService.get(id, role);
  },

  async priceHistory(id: string, role: Role) {
    await productService.get(id, role);
    const rows: HistoryRow[] = await ProductModel.priceHistory(id);
    return rows.map((h) => ({
      id: h.id,
      purchase_price: h.purchase_price,
      tax_amount: h.tax_amount,
      sale_price: h.sale_price,
      price_status: h.price_status,
      purchased_at: h.purchased_at,
      created_at: h.created_at,
      created_by_name: h.created_by_name,
      ...(role === 'admin' ? { profit: h.increment } : {}),
    }));
  },

  async setImage(id: string, file: Buffer, role: Role) {
    const row = await ProductModel.findById(id);
    if (!row) throw new AppError('Producto no encontrado', 404);
    const path = await storageService.uploadImage(file, 'products');
    await ProductModel.setImagePath(id, path);
    if (row.image_path) await storageService.remove([row.image_path]);
    return productService.get(id, role);
  },

  async removeImage(id: string, role: Role) {
    const row = await ProductModel.findById(id);
    if (!row) throw new AppError('Producto no encontrado', 404);
    if (row.image_path) {
      await ProductModel.setImagePath(id, null);
      await storageService.remove([row.image_path]);
    }
    return productService.get(id, role);
  },

  async archive(id: string) {
    if (!(await ProductModel.archive(id))) throw new AppError('Producto no encontrado', 404);
  },
};