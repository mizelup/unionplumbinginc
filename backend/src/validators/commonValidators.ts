import { z } from 'zod';

export const idParamSchema = z.object({ id: z.string().uuid() });
export const idFileParamSchema = z.object({ id: z.string().uuid(), fileId: z.string().uuid() });

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Fecha inválida');