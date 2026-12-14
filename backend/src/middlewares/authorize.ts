import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError';
import type { Role } from '../models/User';

export const authorize = (...roles: Role[]): RequestHandler => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new AppError('No tienes permisos', 403));
  next();
};