import type { Request, Response } from 'express';
import { invoicePdfService } from '../services/invoicePdfService';
import { invoiceService } from '../services/invoiceService';

export const invoiceController = {
  async list(req: Request, res: Response) {
    res.json(await invoiceService.list(res.locals.query, req.user!));
  },

  async get(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.get(req.params.id, req.user!) });
  },

  // Descarga la factura en PDF (mismo permiso que ver la factura)
  async pdf(req: Request, res: Response) {
    const { filename, doc } = await invoicePdfService.create(req.params.id, req.user!);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    });
    doc.pipe(res);
    doc.end();
  },

  async summary(_req: Request, res: Response) {
    res.json(await invoiceService.summary());
  },

  async sales(_req: Request, res: Response) {
    res.json(await invoiceService.sales(res.locals.query.period));
  },

  async pay(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.pay(req.params.id, req.user!) });
  },

  async unpay(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.unpay(req.params.id, req.user!) });
  },

  async assign(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.assign(req.params.id, req.body.groupId, req.user!) });
  },

  async unassign(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.unassign(req.params.id, req.user!) });
  },

  async setAmount(req: Request, res: Response) {
    res.json({ invoice: await invoiceService.setAmount(req.params.id, req.body.amount, req.user!) });
  },
};
