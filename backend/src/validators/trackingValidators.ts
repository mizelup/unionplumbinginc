import { z } from 'zod';

export const startShiftSchema = z
  .object({
    truckId: z.string().uuid(),
    kind: z.enum(['shift', 'trip']),
    orderId: z.string().uuid().optional(),
    // Sin permiso explícito del encargado no se inicia nada
    consent: z.literal(true, { message: 'Debes aceptar compartir tu ubicación' }),
  })
  .refine((d) => d.kind === 'shift' || !!d.orderId, { path: ['orderId'], message: 'El viaje necesita una orden' });

export const positionSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(1_000_000),
  ageSec: z.number().min(0).max(86_400), // hace cuántos segundos la tomó el GPS
});

export type StartShiftInput = z.infer<typeof startShiftSchema>;
export type PositionInput = z.infer<typeof positionSchema>;
