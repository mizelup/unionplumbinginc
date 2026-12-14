import type { Request, Response } from 'express';
import { truckService } from '../services/truckService';

export const truckController = {
  async list(_req: Request, res: Response) {
    res.json({ trucks: await truckService.list() });
  },
};