import crypto from 'crypto';
import { createReadStream } from 'fs';
import { open } from 'fs/promises';
import type { Readable } from 'stream';
import { supabase } from '../config/storage';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
};
const MAX_IMAGE = 4 * 1024 * 1024;
const NOT_VIDEO_BRANDS = ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1', 'avif'];

// Se valida por los bytes reales, no por el nombre ni el header que manda el cliente
function detectImageMime(buf: Buffer): string | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function detectVideoMime(buf: Buffer): string | null {
  if (buf.length > 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (NOT_VIDEO_BRANDS.includes(brand)) return null; // HEIC/AVIF también usan 'ftyp'
    return brand.startsWith('qt') ? 'video/quicktime' : 'video/mp4';
  }
  if (buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
  return null;
}

async function readHead(path: string) {
  const f = await open(path);
  try {
    const { buffer, bytesRead } = await f.read(Buffer.alloc(64), 0, 64, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await f.close();
  }
}

async function put(file: Buffer | Readable, folder: string, mime: string) {
  const path = `${folder}/${crypto.randomUUID()}.${EXTENSIONS[mime]}`;
  const { error } = await supabase.storage
    .from(env.SUPABASE_BUCKET)
    .upload(path, file, { contentType: mime, upsert: false, duplex: 'half' });
  if (error) {
    console.error('Error subiendo archivo:', error);
    throw new AppError('No se pudo subir el archivo', 502);
  }
  return path;
}

export const storageService = {
  async uploadImage(file: Buffer, folder: string): Promise<string> {
    const mime = detectImageMime(file);
    if (!mime) throw new AppError('Formato no permitido. Usa JPG, PNG o WEBP', 400);
    return put(file, folder, mime);
  },

  // Imágenes (máx. 4 MB) o videos (el límite de 50 MB lo aplica multer)
  // El archivo se envía desde el disco, sin cargarlo entero en memoria
  async uploadMedia(file: { path: string; size: number }, folder: string) {
    const head = await readHead(file.path);
    const image = detectImageMime(head);
    if (image) {
      if (file.size > MAX_IMAGE) throw new AppError('Las imágenes no pueden superar los 4 MB', 400);
      return { path: await put(createReadStream(file.path), folder, image), kind: 'image' as const, mime: image };
    }
    const video = detectVideoMime(head);
    if (video) return { path: await put(createReadStream(file.path), folder, video), kind: 'video' as const, mime: video };
    throw new AppError('Formato no permitido. Imágenes JPG, PNG, WEBP o videos MP4, MOV, WEBM', 400);
  },

  async remove(paths: string[]) {
    if (!paths.length) return;
    const { error } = await supabase.storage.from(env.SUPABASE_BUCKET).remove(paths);
    if (error) console.error('Error eliminando archivos:', error);
  },

  async signedUrls(paths: string[]) {
    const urls = new Map<string, string>();
    if (!paths.length) return urls;
    const { data, error } = await supabase.storage
      .from(env.SUPABASE_BUCKET)
      .createSignedUrls([...new Set(paths)], 3600);
    if (error || !data) {
      console.error('Error firmando URLs:', error);
      return urls;
    }
    for (const item of data) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    return urls;
  },
};