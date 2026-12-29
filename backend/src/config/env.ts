import 'dotenv/config';
import { z } from 'zod';
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().url().transform((v) => v.replace(/\/+$/, '')), // sin "/" final: debe ser igual al origen del navegador
  // Cuántos proxies hay delante del servidor (ver /api/health/ip)
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DATABASE_CA_CERT: z.string().optional().transform((v) => v?.replace(/\\n/g, '\n') || undefined),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(7),
  BREVO_SMTP_HOST: z.string().default('smtp-relay.brevo.com'),
  BREVO_SMTP_PORT: z.coerce.number().default(587),
  BREVO_SMTP_USER: z.string().min(1),
  BREVO_SMTP_PASS: z.string().min(1),
  MAIL_FROM_NAME: z.string().min(1),
  MAIL_FROM_EMAIL: z.string().email(),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SUPABASE_BUCKET: z.string().default('uploads'),
  ORS_API_KEY: z.string().min(20).optional(),
 ORS_BASE_URL: z.string().url().default('https://api.heigit.org/openrouteservice'),
 TOMTOM_API_KEY: z.string().min(20).optional(),
  GEOCODE_BASE_URL: z.string().url().default('https://api.heigit.org/pelias/v1'),
});
const checked = schema.refine((e) => e.NODE_ENV !== 'production' || e.FRONTEND_URL.startsWith('https://'), {
  path: ['FRONTEND_URL'], message: 'En producción debe empezar con https://',
});
const parsed = checked.safeParse(process.env);
if (!parsed.success) {
  console.error('Variables de entorno inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = { ...parsed.data, isProd: parsed.data.NODE_ENV === 'production' };