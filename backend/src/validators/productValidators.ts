import { z } from 'zod';

const money = z
  .number()
  .positive()
  .max(1_000_000)
  .refine((v) => Math.round(v * 100) / 100 === v, 'Máximo 2 decimales');

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Fecha inválida');

export const productSchema = z.object({
  code: z.string().trim().min(1).max(40).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(150),
  categoryId: z.string().uuid(),
  supplier: z.string().trim().max(120).optional(),
  purchasePrice: money,
  stock: z.number().int().min(0).max(1_000_000),
  minStock: z.number().int().min(0).max(1_000_000).nullable().default(null),
  purchasedAt: isoDate,
});

export const approveReviewSchema = z.object({ increment: money });

export const productQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().uuid().optional(),
  stockStatus: z.enum(['low', 'out', 'normal']).optional(),
  priceStatus: z.literal('pending_review').optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const previewQuerySchema = z.object({
  purchasePrice: z.coerce.number().positive().max(1_000_000),
});