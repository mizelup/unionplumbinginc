import type { Request, Response } from 'express';
import { profileService } from '../services/profileService';

export const profileController = {
  async get(req: Request, res: Response) {
    res.json({ profile: await profileService.get(req.user!.id) });
  },

  async update(req: Request, res: Response) {
    res.json({ profile: await profileService.update(req.user!.id, req.body) });
  },

  async changePassword(req: Request, res: Response) {
    await profileService.changePassword(
      req.user!.id, req.body.currentPassword, req.body.newPassword, req.cookies?.refresh_token,
    );
    res.json({ message: 'Contraseña actualizada. Se cerraron tus otras sesiones.' });
  },

  async revokeOtherSessions(req: Request, res: Response) {
    await profileService.revokeOtherSessions(req.user!.id, req.cookies?.refresh_token);
    res.json({ message: 'Se cerraron tus otras sesiones.' });
  },
};
