import type { Request, Response } from 'express';
import { workOrderService } from '../services/workOrderService';
import { AppError } from '../utils/AppError';

export const workOrderController = {
  async list(req: Request, res: Response) {
    res.json(await workOrderService.list(res.locals.query, req.user!));
  },

  async get(req: Request, res: Response) {
    res.json({ order: await workOrderService.get(req.params.id, req.user!) });
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ order: await workOrderService.create(req.body, req.user!) });
  },

  async update(req: Request, res: Response) {
    res.json({ order: await workOrderService.update(req.params.id, req.body, req.user!) });
  },

  async setGroup(req: Request, res: Response) {
    res.json({ order: await workOrderService.setGroup(req.params.id, req.body.groupId, req.user!) });
  },

  async setMarks(req: Request, res: Response) {
    res.json({ order: await workOrderService.setMarks(req.params.id, req.body.marks, req.user!) });
  },

  async archive(req: Request, res: Response) {
    await workOrderService.archive(req.params.id);
    res.status(204).end();
  },

  async addFile(req: Request, res: Response) {
    if (!req.file) throw new AppError('Selecciona un archivo', 400);
    res.status(201).json({ order: await workOrderService.addFile(req.params.id, req.file.buffer, req.user!) });
  },

  async removeFile(req: Request, res: Response) {
    res.json({ order: await workOrderService.removeFile(req.params.id, req.params.fileId, req.user!) });
  },
};