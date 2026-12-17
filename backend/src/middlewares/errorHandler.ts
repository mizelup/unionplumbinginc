import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../utils/AppError';

export const notFound: RequestHandler = (_req, _res, next) => next(new AppError('Ruta no encontrada', 404));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message, errors: err.details });
    return;
  }

  const code = (err as { code?: string }).code;
  if (code === '23505') { res.status(409).json({ message: 'Ya existe un registro con esos datos' }); return; }
  if (code === '23503') { res.status(400).json({ message: 'Referencia inválida' }); return; }
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ message: 'JSON inválido' });
    return;
  }
  
  if ((err as { name?: string }).name === 'MulterError') {
    const tooBig = (err as { code?: string }).code === 'LIMIT_FILE_SIZE';
       res.status(400).json({ message: tooBig ? 'El archivo supera el tamaño permitido' : 'Archivo inválido' });
    return;
  }

  console.error(err);
  res.status(500).json({ message: 'Error interno del servidor' });
};