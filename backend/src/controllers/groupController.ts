import type { Request, Response } from 'express';
import { groupService } from '../services/groupService';

export const groupController = {
  async list(_req: Request, res: Response) {
    res.json({ groups: await groupService.list() });
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ group: await groupService.create(req.body) });
  },

  async update(req: Request, res: Response) {
    res.json({ group: await groupService.update(req.params.id, req.body) });
  },

  async archive(req: Request, res: Response) {
    await groupService.archive(req.params.id);
    res.status(204).end();
  },

  async addMember(req: Request, res: Response) {
    res.json({ group: await groupService.addMember(req.params.id, req.body.userId) });
  },
};