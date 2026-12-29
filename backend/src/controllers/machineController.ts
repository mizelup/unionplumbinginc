import type { Request, Response } from 'express';
import { machineService } from '../services/machineService';

export const machineController = {
  async list(_req: Request, res: Response) {
    res.json(await machineService.list(res.locals.query));
  },
  async create(req: Request, res: Response) {
    res.status(201).json({ machine: await machineService.create(req.body) });
  },
  async update(req: Request, res: Response) {
    res.json({ machine: await machineService.update(req.params.id, req.body) });
  },
  async archive(req: Request, res: Response) {
    await machineService.archive(req.params.id);
    res.status(204).end();
  },
};
