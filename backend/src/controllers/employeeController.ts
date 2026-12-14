import type { Request, Response } from 'express';
import { employeeService } from '../services/employeeService';

export const employeeController = {
  async list(_req: Request, res: Response) {
    res.json({ employees: await employeeService.list() });
  },

  async create(req: Request, res: Response) {
    res.status(201).json({ employee: await employeeService.create(req.body) });
  },

  async update(req: Request, res: Response) {
    res.json({ employee: await employeeService.update(req.params.id, req.body, req.user!.id) });
  },

  async setStatus(req: Request, res: Response) {
    res.json({ employee: await employeeService.setActive(req.params.id, req.body.isActive, req.user!.id) });
  },

  async resendInvite(req: Request, res: Response) {
    await employeeService.resendInvite(req.params.id);
    res.json({ message: 'Invitación reenviada' });
  },
};