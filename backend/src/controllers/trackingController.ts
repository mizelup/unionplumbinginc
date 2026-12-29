import type { Request, Response } from 'express';
import { trackingService } from '../services/trackingService';

export const trackingController = {
  async live(req: Request, res: Response) {
    res.json({ shifts: await trackingService.live(req.user!) });
  },
  async mine(req: Request, res: Response) {
    res.json(await trackingService.mine(req.user!));
  },
  async start(req: Request, res: Response) {
    res.status(201).json({ shift: await trackingService.start(req.body, req.user!) });
  },
  async position(req: Request, res: Response) {
    await trackingService.position(req.params.id, req.body, req.user!);
    res.status(204).end();
  },
  async stop(req: Request, res: Response) {
    await trackingService.stop(req.params.id, req.user!);
    res.status(204).end();
  },
};
