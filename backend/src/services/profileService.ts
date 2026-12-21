import bcrypt from 'bcrypt';
import { AppError } from '../utils/AppError';
import { hashPassword } from '../utils/passwords';
import { hashToken } from '../utils/tokens';
import { ProfileModel } from '../models/Profile';
import { RefreshTokenModel } from '../models/RefreshToken';
import { UserModel } from '../models/User';

export const profileService = {
  async get(userId: string) {
    const profile = await ProfileModel.get(userId);
    if (!profile || !profile.is_active) throw new AppError('No autenticado', 401);
    return profile;
  },

  async update(userId: string, input: { name: string; phone?: string }) {
    await ProfileModel.updateBasic(userId, input.name.trim(), input.phone?.trim() || null);
    return profileService.get(userId);
  },

  // Cambia la contraseña y cierra las demás sesiones (la actual se conserva)
  async changePassword(userId: string, currentPassword: string, newPassword: string, currentRefreshToken?: string) {
    const user = await UserModel.findById(userId);
    if (!user || !user.is_active) throw new AppError('No autenticado', 401);

    // 400 y no 401: un 401 haría que el navegador intente renovar la sesión o la cierre
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
      throw new AppError('La contraseña actual no es correcta', 400);
    }
    await UserModel.updatePassword(userId, await hashPassword(newPassword));
    await revokeOthers(userId, currentRefreshToken);
  },

  async revokeOtherSessions(userId: string, currentRefreshToken?: string) {
    await revokeOthers(userId, currentRefreshToken);
  },
};

async function revokeOthers(userId: string, currentRefreshToken?: string) {
  if (currentRefreshToken) await RefreshTokenModel.revokeOthers(userId, hashToken(currentRefreshToken));
  else await RefreshTokenModel.revokeAllForUser(userId);
}
