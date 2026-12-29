import fs from 'fs/promises';
import os from 'os';
import type { RequestHandler } from 'express';
import multer from 'multer';

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
}).single('image');

// Imágenes y videos de work orders (las imágenes se limitan a 4 MB en storageService).
// Van a un archivo temporal, no a memoria: varios videos de 50 MB juntos llenaban la RAM del servidor.
const toDisk = multer({
  storage: multer.diskStorage({ destination: os.tmpdir() }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
}).single('file');

// El temporal se borra al terminar, también si hubo error o la persona cerró la página
const cleanUp: RequestHandler = (req, res, next) => {
  const path = req.file?.path;
  if (path) {
    const remove = () => { fs.unlink(path).catch(() => undefined); };
    if (res.destroyed) { remove(); return; }
    res.once('close', remove);
  }
  next();
};

export const uploadMedia: RequestHandler[] = [toDisk, cleanUp];
