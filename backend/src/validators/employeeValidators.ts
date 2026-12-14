import { z } from 'zod';
import { emailSchema } from './authValidators';

export const SPECIALTIES = [
  'plumber', 'boiler_technician', 'gas', 'camera', 'jet_service', 'backflow', 'snake',
] as const;

export const employeeSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: emailSchema,
    phone: z.string().trim().max(30).optional(),
    role: z.enum(['admin', 'warehouse', 'truck_owner']),
    specialties: z.array(z.enum(SPECIALTIES)).max(SPECIALTIES.length).default([]),
    truckIds: z.array(z.string().uuid()).max(7).default([]),
  })
  .superRefine((d, ctx) => {
    if (d.role === 'truck_owner') {
      if (d.specialties.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['specialties'], message: 'Selecciona al menos una especialidad' });
      }
      if (d.truckIds.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['truckIds'], message: 'Asigna al menos un camión' });
      }
    } else if (d.specialties.length > 0 || d.truckIds.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['role'],
        message: 'Solo los encargados de camión llevan especialidades y camiones',
      });
    }
  });

export const employeeStatusSchema = z.object({ isActive: z.boolean() });