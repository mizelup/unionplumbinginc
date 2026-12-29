import type { Request, Response } from 'express';
import { mapService } from '../services/mapService';
import { trafficService } from '../services/trafficService';
import { tileParamsSchema } from '../validators/geoValidators';
import { AppError } from '../utils/AppError';

export const geoController = {
  async geocode(_req: Request, res: Response) {
    res.json({ places: await mapService.geocode(res.locals.query) });
  },

  async route(req: Request, res: Response) {
    res.json({ routes: await mapService.route(req.body) });
  },

  async optimize(req: Request, res: Response) {
    res.json({ plans: await mapService.optimize(req.body) });
  },

  // Qué ofrece el servidor (sirve para mostrar u ocultar el botón de tráfico). No gasta cuota.
  capabilities(_req: Request, res: Response) {
    res.json({ traffic: mapService.trafficEnabled() });
  },

  // Mosaico PNG de la capa de tráfico
  async trafficTile(req: Request, res: Response) {
    const t = tileParamsSchema.safeParse(req.params);
    if (!t.success) throw new AppError('Mosaico inválido', 400);
    const { png, cacheControl } = await trafficService.tile(t.data);
    res
      .set({
        'Content-Type': 'image/png',
        'Cache-Control': cacheControl,
        // helmet bloquea por defecto que otro origen (el frontend) use esta imagen
        'Cross-Origin-Resource-Policy': 'cross-origin',
      })
      .send(png);
  },
};
