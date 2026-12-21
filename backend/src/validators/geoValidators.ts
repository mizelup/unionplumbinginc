import { z } from 'zod';

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

export const geocodeQuerySchema = z.object({
  q: z.string().trim().min(3, 'Escribe al menos 3 caracteres').max(200),
  // punto de referencia opcional para que los resultados cercanos salgan primero
  lat: lat.optional(),
  lng: lng.optional(),
});

const point = z.object({ lat, lng });

export const routeBodySchema = z.object({
  from: point,
  to: point,
  stops: z.array(point).max(8, 'Máximo 8 paradas').default([]), // paradas intermedias, en orden
  guidance: z.boolean().default(false), // true = incluir indicaciones paso a paso (para el modo viaje)
});

// Visitar varios lugares: el servidor calcula en qué orden conviene pasar
export const optimizeBodySchema = z.object({
  from: point,
  places: z.array(point).min(2, 'Agrega al menos 2 lugares').max(8, 'Máximo 8 lugares'),
  roundTrip: z.boolean().default(false), // true = al final se regresa al punto de salida
});

// Mosaico de tráfico: z/x/y del mapa. x e y deben caber en el nivel de zoom.
export const tileParamsSchema = z
  .object({
    z: z.coerce.number().int().min(0).max(22),
    x: z.coerce.number().int().min(0),
    y: z.coerce.number().int().min(0),
  })
  .refine((t) => t.x < 2 ** t.z && t.y < 2 ** t.z, 'Mosaico fuera de rango');

export type GeocodeQuery = z.infer<typeof geocodeQuerySchema>;
export type RouteBody = z.infer<typeof routeBodySchema>;
export type OptimizeBody = z.infer<typeof optimizeBodySchema>;
export type TileParams = z.infer<typeof tileParamsSchema>;
