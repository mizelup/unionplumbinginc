import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { generateOpaqueToken, hashToken, signAccessToken } from '../utils/tokens';
import { UserModel, type Role, type UserRow, type PublicUser } from '../models/User';
import { RefreshTokenModel } from '../models/RefreshToken';
import { PasswordResetTokenModel } from '../models/PasswordResetToken';
import { mailService } from './mailService';

const BCRYPT_COST = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_MS = 30 * 60 * 1000;
const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_COST);

interface RequestMeta { ip: string | null; userAgent: string | null }

const toPublic = (u: UserRow): PublicUser => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role,
  is_active: u.is_active, last_login_at: u.last_login_at, created_at: u.created_at,
});

async function issueSession(user: UserRow, meta: RequestMeta) {
  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await RefreshTokenModel.create(user.id, hashToken(refreshToken), expiresAt, meta.ip, meta.userAgent);
  return { user: toPublic(user), accessToken, refreshToken };
}

export const authService = {
  async login(email: string, password: string, meta: RequestMeta) {
    // Un solo mensaje para todo: no revela si el correo existe ni si la cuenta está bloqueada
    const invalid = new AppError('Credenciales inválidas. Tras 5 intentos fallidos la cuenta se bloquea 15 minutos.', 401);
    const user = await UserModel.findByEmail(email);

    if (!user || !user.is_active) {
      await bcrypt.compare(password, DUMMY_HASH); // evita diferencias de tiempo
      throw invalid;
    }
    if (user.locked_until && user.locked_until > new Date()) {
      await bcrypt.compare(password, DUMMY_HASH);
      throw invalid;
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      await UserModel.registerFailedLogin(user.id, MAX_FAILED_ATTEMPTS, LOCK_MINUTES);
      throw invalid;
    }
    await UserModel.registerSuccessfulLogin(user.id);
    return issueSession(user, meta);
  },

  async refresh(rawToken: string, meta: RequestMeta) {
    const stored = await RefreshTokenModel.findByHash(hashToken(rawToken));
    if (!stored) throw new AppError('Sesión inválida', 401);

    if (stored.revoked_at && !stored.just_rotated) {
      // token reutilizado: posible robo, se cierran todas las sesiones
      await RefreshTokenModel.revokeAllForUser(stored.user_id);
      throw new AppError('Sesión inválida', 401);
    }
    if (stored.expires_at < new Date()) throw new AppError('Sesión expirada', 401);

    const user = await UserModel.findById(stored.user_id);
    if (!user || !user.is_active) throw new AppError('Sesión inválida', 401);

    await RefreshTokenModel.rotate(stored.id);
    return issueSession(user, meta);
  },

  async logout(rawToken?: string) {
    if (rawToken) await RefreshTokenModel.revokeByHash(hashToken(rawToken));
  },

  async getMe(userId: string) {
    const user = await UserModel.findPublicById(userId);
    if (!user || !user.is_active) throw new AppError('No autenticado', 401);
    return user;
  },

  async forgotPassword(email: string) {
    const user = await UserModel.findByEmail(email);
    if (!user || !user.is_active) return; // misma respuesta siempre
    const token = generateOpaqueToken();
    await PasswordResetTokenModel.create(user.id, hashToken(token), 'reset', new Date(Date.now() + RESET_TTL_MS));
    void mailService.sendPasswordReset(user.email, user.name, token).catch((e) => console.error('Error enviando correo:', e));
  },

  async resetPassword(token: string, newPassword: string) {
    const userId = await PasswordResetTokenModel.consume(hashToken(token));
    if (!userId) throw new AppError('El enlace es inválido o ya expiró', 400);
    const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
    await UserModel.updatePassword(userId, hash);
    await RefreshTokenModel.revokeAllForUser(userId); // cierra todas las sesiones
  },

    async sendInvite(user: { id: string; name: string; email: string }) {
    const token = generateOpaqueToken();
    await PasswordResetTokenModel.create(user.id, hashToken(token), 'invite', new Date(Date.now() + INVITE_TTL_MS));
    void mailService.sendInvite(user.email, user.name, token).catch((e) => console.error('Error enviando correo:', e));
  },
};