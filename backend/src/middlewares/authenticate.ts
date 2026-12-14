import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/tokens';

export const authenticate: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.access_token;
  if (!token) return next(new AppError('No autenticado', 401));
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    next(new AppError('Sesión inválida o expirada', 401));
  }
};