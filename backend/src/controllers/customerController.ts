import type { Request, Response } from 'express';
import { customerService } from '../services/customerService';

export const customerController = {
  async list(_req: Request, res: Response) {
    res.json(await customerService.list(res.locals.query));
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ customer: await customerService.create(req.body, req.user!.id) });
  },

  async update(req: Request, res: Response) {
    res.json({ customer: await customerService.update(req.params.id, req.body) });
  },

  async ban(req: Request, res: Response) {
    res.json({ customer: await customerService.ban(req.params.id, req.body.reason, req.user!.id) });
  },

  async unban(req: Request, res: Response) {
    res.json({ customer: await customerService.unban(req.params.id) });
  },

  async archive(req: Request, res: Response) {
    await customerService.archive(req.params.id);
    res.status(204).end();
  },
};