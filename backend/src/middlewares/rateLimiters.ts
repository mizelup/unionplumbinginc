import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { verifyAccessToken } from '../utils/tokens';

const common = { standardHeaders: 'draft-7' as const, legacyHeaders: false };

const ipKey = (req: Request) => `ip:${ipKeyGenerator(req.ip ?? '')}`;

function userId(req: Request) {
  try {
    return verifyAccessToken(req.cookies?.access_token).sub;
  } catch {
    return null;
  }
}

// Toda la oficina sale a internet con la misma IP: con sesión se cuenta por persona, sin sesión por IP
const byUser = (req: Request) => {
  const id = userId(req);
  return id ? `u:${id}` : ipKey(req);
};

const byEmailAndIp = (req: Request) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 255) : '';
  return `${email}|${ipKey(req)}`;
};

export const globalLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 1500, keyGenerator: byUser,
  // los mosaicos del mapa y el rastreo tienen su propio límite (trafficTileLimiter y trackingLimiter)
  skip: (req) => req.path.startsWith('/api/geo/traffic/') || req.path.startsWith('/api/tracking/'),
  message: { message: 'Demasiadas solicitudes, intenta más tarde.' },
});

export const trafficTileLimiter = rateLimit({
  ...common, windowMs: 60 * 1000, limit: 600, keyGenerator: byUser,
  message: { message: 'Demasiadas solicitudes de mapa, intenta en un minuto.' },
});

export const trackingLimiter = rateLimit({
  ...common, windowMs: 60 * 1000, limit: 120, keyGenerator: byUser,
  message: { message: 'Demasiadas solicitudes de rastreo, intenta en un minuto.' },
});

// Login: solo cuentan los intentos fallidos, así 30 personas pueden entrar a la vez desde la oficina.
// Además authService bloquea la cuenta 15 minutos tras 5 errores, vengan de la IP que vengan.
const loginMessage = { message: 'Demasiados intentos de inicio de sesión. Espera 15 minutos.' };
export const loginLimiter = [
  rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: 100, keyGenerator: ipKey, skipSuccessfulRequests: true, message: loginMessage }),
  rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: 10, keyGenerator: byEmailAndIp, skipSuccessfulRequests: true, message: loginMessage }),
];

const resetMessage = { message: 'Demasiados intentos, intenta más tarde.' };
export const forgotPasswordLimiter = [
  rateLimit({ ...common, windowMs: 60 * 60 * 1000, limit: 60, keyGenerator: ipKey, message: resetMessage }),
  rateLimit({ ...common, windowMs: 60 * 60 * 1000, limit: 5, keyGenerator: byEmailAndIp, message: resetMessage }),
];

// Crear la contraseña desde el correo: el enlace es imposible de adivinar, solo se frena el abuso
export const passwordResetLimiter = rateLimit({
  ...common, windowMs: 60 * 60 * 1000, limit: 60, keyGenerator: ipKey, message: resetMessage,
});

export const passwordChangeLimiter = rateLimit({
  ...common, windowMs: 60 * 60 * 1000, limit: 10, keyGenerator: byUser, message: resetMessage,
});

export const geoLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 60, keyGenerator: byUser,
  message: { message: 'Demasiadas búsquedas de mapa, intenta en unos minutos.' },
});
