import type { Request, Response } from 'express';
import { categoryService } from '../services/categoryService';

export const categoryController = {
  async list(_req: Request, res: Response) {
    res.json({ categories: await categoryService.list() });
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ category: await categoryService.create(req.body.name) });
  },

  async update(req: Request, res: Response) {
    res.json({ category: await categoryService.update(req.params.id, req.body.name) });
  },

  async remove(req: Request, res: Response) {
    await categoryService.remove(req.params.id);
    res.status(204).end();
  },
};