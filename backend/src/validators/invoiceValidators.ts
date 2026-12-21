import { z } from 'zod';

export const invoiceQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  kind: z.enum(['customer', 'materials']).optional(),
  status: z.enum(['pending', 'overdue', 'paid', 'assigned']).optional(),
  groupId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const salesQuerySchema = z.object({
  period: z.enum(['day', 'month', 'year']).default('month'),
});

export const assignSchema = z.object({ groupId: z.string().uuid() });
export const amountSchema = z.object({ amount: z.number().min(0).max(10_000_000) });

export type InvoiceQuery = z.infer<typeof invoiceQuerySchema>;
