import { z } from 'zod';

export const machineSchema = z.object({
  code: z.string().trim().min(1, 'Indica el código').max(40).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Indica el nombre').max(150),
  serial: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(['available', 'maintenance']).default('available'),
});

export const machineQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['available', 'in_use', 'maintenance']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type MachineInput = z.infer<typeof machineSchema>;
export type MachineQuery = z.infer<typeof machineQuerySchema>;
