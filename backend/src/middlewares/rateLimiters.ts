import rateLimit from 'express-rate-limit';

const common = { standardHeaders: 'draft-7' as const, legacyHeaders: false };

export const globalLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 300,
  // los mosaicos del mapa tienen su propio límite (trafficTileLimiter)
  skip: (req) => req.path.startsWith('/api/geo/traffic/'),
  message: { message: 'Demasiadas solicitudes, intenta más tarde.' },
});

export const trafficTileLimiter = rateLimit({
  ...common, windowMs: 60 * 1000, limit: 600,
  message: { message: 'Demasiadas solicitudes de mapa, intenta en un minuto.' },
});

export const loginLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 10,
  message: { message: 'Demasiados intentos de inicio de sesión.' },
});

export const passwordResetLimiter = rateLimit({
  ...common, windowMs: 60 * 60 * 1000, limit: 5,
  message: { message: 'Demasiados intentos, intenta más tarde.' },
});

export const passwordChangeLimiter = rateLimit({
  ...common, windowMs: 60 * 60 * 1000, limit: 10,
  message: { message: 'Demasiados intentos, intenta más tarde.' },
});

export const geoLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 60,
  message: { message: 'Demasiadas búsquedas de mapa, intenta en unos minutos.' },
});