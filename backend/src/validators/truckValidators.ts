import { z } from 'zod';

export const stockMovementSchema = z.object({
  items: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(1_000_000) }))
    .min(1)
    .max(100),
  note: z.string().trim().max(300).optional(),
});

export const truckItemsQuerySchema = z.object({ q: z.string().trim().max(100).optional() });