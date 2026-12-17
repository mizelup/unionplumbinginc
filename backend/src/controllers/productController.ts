import type { Request, Response } from 'express';
import { productService } from '../services/productService';
import { AppError } from '../utils/AppError';

export const productController = {
  async list(req: Request, res: Response) {
    res.json(await productService.list(res.locals.query, req.user!.role));
  },

  async suppliers(_req: Request, res: Response) {
    res.json({ suppliers: await productService.suppliers() });
  },

  async pricePreview(req: Request, res: Response) {
    res.json({ preview: await productService.preview(res.locals.query.purchasePrice, req.user!.role) });
  },

  async priceHistory(req: Request, res: Response) {
    res.json({ history: await productService.priceHistory(req.params.id, req.user!.role) });
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ product: await productService.create(req.body, req.user!.id, req.user!.role) });
  },

  async update(req: Request, res: Response) {
    res.json({ product: await productService.update(req.params.id, req.body, req.user!.id, req.user!.role) });
  },

  async approveReview(req: Request, res: Response) {
    res.json({
      product: await productService.approveReview(req.params.id, req.body.increment, req.user!.id, req.user!.role),
    });
  },

  async uploadImage(req: Request, res: Response) {
    if (!req.file) throw new AppError('Selecciona una imagen', 400);
    res.json({ product: await productService.setImage(req.params.id, req.file.buffer, req.user!.role) });
  },

  async removeImage(req: Request, res: Response) {
    res.json({ product: await productService.removeImage(req.params.id, req.user!.role) });
  },

  async archive(req: Request, res: Response) {
    await productService.archive(req.params.id);
    res.status(204).end();
  },
};