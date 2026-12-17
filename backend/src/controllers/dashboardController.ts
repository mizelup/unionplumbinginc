import type { Request, Response } from 'express';
import { dashboardService } from '../services/dashboardService';

export const dashboardController = {
  async summary(req: Request, res: Response) {
    res.json(await dashboardService.summary(req.user!.role));
  },
};