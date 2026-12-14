import type { Request, Response } from 'express';
import { authService } from '../services/authService';
import { AppError } from '../utils/AppError';
import { clearAuthCookies, setAuthCookies } from '../utils/cookies';
import { verifyAccessToken } from '../utils/tokens';

const meta = (req: Request) => ({ ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null });

export const authController = {
  async login(req: Request, res: Response) {
    const { user, accessToken, refreshToken } = await authService.login(req.body.email, req.body.password, meta(req));
    setAuthCookies(res, accessToken, refreshToken);
    res.json({ user });
  },

  async refresh(req: Request, res: Response) {
    const raw = req.cookies?.refresh_token;
    if (!raw) throw new AppError('No autenticado', 401);
    try {
      const { user, accessToken, refreshToken } = await authService.refresh(raw, meta(req));
      setAuthCookies(res, accessToken, refreshToken);
      res.json({ user });
    } catch (e) {
      clearAuthCookies(res);
      throw e;
    }
  },

  async logout(req: Request, res: Response) {
    await authService.logout(req.cookies?.refresh_token);
    clearAuthCookies(res);
    res.status(204).end();
  },

  async me(req: Request, res: Response) {
    res.json({ user: await authService.getMe(req.user!.id) });
  },

  async forgotPassword(req: Request, res: Response) {
    await authService.forgotPassword(req.body.email);
    res.json({ message: 'Si el correo existe, recibirás las instrucciones.' });
  },

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.token, req.body.password);
    clearAuthCookies(res);
    res.json({ message: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
  },

   async session(req: Request, res: Response) {
    const access = req.cookies?.access_token;
    if (access) {
      try {
        const payload = verifyAccessToken(access);
        const user = await authService.getMe(payload.sub);
        res.json({ user });
        return;
      } catch { /* el access expiró: se intenta con el refresh */ }
    }

    const raw = req.cookies?.refresh_token;
    if (!raw) { res.json({ user: null }); return; }

    try {
      const { user, accessToken, refreshToken } = await authService.refresh(raw, meta(req));
      setAuthCookies(res, accessToken, refreshToken);
      res.json({ user });
    } catch {
      clearAuthCookies(res);
      res.json({ user: null });
    }
  },
};