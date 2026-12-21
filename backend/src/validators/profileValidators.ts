import { z } from 'zod';
import { passwordSchema } from './authValidators';

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(100),
  phone: z.string().trim().max(30).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Escribe tu contraseña actual').max(72),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'La nueva contraseña debe ser distinta a la actual',
    path: ['newPassword'],
  });
