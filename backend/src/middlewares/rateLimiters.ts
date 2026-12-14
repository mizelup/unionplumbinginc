import rateLimit from 'express-rate-limit';

const common = { standardHeaders: 'draft-7' as const, legacyHeaders: false };

export const globalLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 300,
  message: { message: 'Demasiadas solicitudes, intenta más tarde.' },
});

export const loginLimiter = rateLimit({
  ...common, windowMs: 15 * 60 * 1000, limit: 10,
  message: { message: 'Demasiados intentos de inicio de sesión.' },
});

export const passwordResetLimiter = rateLimit({
  ...common, windowMs: 60 * 60 * 1000, limit: 5,
  message: { message: 'Demasiados intentos, intenta más tarde.' },
});