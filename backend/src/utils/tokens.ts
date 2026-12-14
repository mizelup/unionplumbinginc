import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { Role } from '../models/User';

export const generateOpaqueToken = () => crypto.randomBytes(48).toString('hex');
export const hashToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

export const signAccessToken = (userId: string, role: Role) =>
  jwt.sign({ role }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60,
  });

export const verifyAccessToken = (token: string) => {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || !payload.sub) throw new Error('Token inválido');
  return { sub: payload.sub, role: payload.role as Role };
};