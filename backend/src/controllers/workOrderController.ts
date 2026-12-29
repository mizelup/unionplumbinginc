import type { Request, Response } from 'express';
import { workOrderService } from '../services/workOrderService';
import { AppError } from '../utils/AppError';

export const workOrderController = {
  async list(req: Request, res: Response) {
    res.json(await workOrderService.list(res.locals.query, req.user!));
  },

  async calendar(req: Request, res: Response) {
    res.json({ items: await workOrderService.calendar(res.locals.query, req.user!) });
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
    res.json({ marks: await workOrderService.setMarks(req.params.id, req.body.marks) });
  },

  async archive(req: Request, res: Response) {
    await workOrderService.archive(req.params.id);
    res.status(204).end();
  },

  async advance(req: Request, res: Response) {
    res.json({ order: await workOrderService.advance(req.params.id, req.user!) });
  },

  async revert(req: Request, res: Response) {
    res.json({ order: await workOrderService.revert(req.params.id, req.user!) });
  },

  async finish(req: Request, res: Response) {
    res.json({ order: await workOrderService.finish(req.params.id, req.body, req.user!) });
  },

  async reopen(req: Request, res: Response) {
    res.json({ order: await workOrderService.reopen(req.params.id, req.body, req.user!) });
  },

  async decide(req: Request, res: Response) {
    const { order, followUpId } = await workOrderService.decide(req.params.id, req.body, req.user!);
    res.json({ order, followUpId });
  },

  async addFile(req: Request, res: Response) {
    if (!req.file) throw new AppError('Selecciona un archivo', 400);
    res.status(201).json({ order: await workOrderService.addFile(req.params.id, req.file, req.user!) });
  },

  async removeFile(req: Request, res: Response) {
    res.json({ order: await workOrderService.removeFile(req.params.id, req.params.fileId, req.user!) });
  },

  async addAfterFile(req: Request, res: Response) {
    if (!req.file) throw new AppError('Selecciona un archivo', 400);
    res.status(201).json({ order: await workOrderService.addAfterFile(req.params.id, req.file, req.user!) });
  },

  async removeAfterFile(req: Request, res: Response) {
    res.json({ order: await workOrderService.removeAfterFile(req.params.id, req.params.fileId, req.user!) });
  },

    async machineCheck(req: Request, res: Response) {
    res.json({ overlaps: await workOrderService.machineCheck(req.body) });
  },

    async materialCheck(req: Request, res: Response) {
    res.json({ overlaps: await workOrderService.materialCheck(req.body) });
  },
};