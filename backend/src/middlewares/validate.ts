import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError';

export const validateBody = (schema: ZodType): RequestHandler => (req, _res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return next(new AppError('Datos inválidos', 400, result.error.flatten().fieldErrors));
  }
  req.body = result.data;
  next();
};

export const validateParams = (schema: ZodType): RequestHandler => (req, _res, next) => {
  if (!schema.safeParse(req.params).success) return next(new AppError('Identificador inválido', 400));
  next();
};