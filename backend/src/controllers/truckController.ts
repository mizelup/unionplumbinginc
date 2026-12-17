import type { Request, Response } from 'express';
import { truckService } from '../services/truckService';

export const truckController = {
  async list(req: Request, res: Response) {
    res.json(await truckService.list(req.user!));
  },

  async get(req: Request, res: Response) {
    res.json({ truck: await truckService.get(req.params.id, req.user!) });
  },

  async items(req: Request, res: Response) {
    res.json({ items: await truckService.items(req.params.id, res.locals.query.q) });
  },

  async movements(req: Request, res: Response) {
    res.json({ movements: await truckService.movements(req.params.id) });
  },

  async load(req: Request, res: Response) {
    res.json({ truck: await truckService.load(req.params.id, req.body, req.user!) });
  },

  async deliver(req: Request, res: Response) {
    res.json({ truck: await truckService.deliver(req.params.id, req.body, req.user!) });
  },
};