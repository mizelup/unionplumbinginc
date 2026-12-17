import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max).optional();

export const customerSchema = z
  .object({
    contactName: text(120),
    propertyName: text(150),
    phone: text(30),
    email: z.union([z.literal(''), z.string().trim().toLowerCase().email().max(255)]).optional(),
    address: text(250),
    doorNumber: text(30),
  })
  .refine((d) => !!(d.contactName || d.propertyName), {
    message: 'Indica al menos el nombre de la propiedad o del encargado',
    path: ['propertyName'],
  });

export const banSchema = z.object({ reason: z.string().trim().min(3, 'Indica el motivo').max(300) });

export const customerQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'banned']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});