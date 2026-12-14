import { pool } from '../config/db';

export const PasswordResetTokenModel = {
  async create(userId: string, tokenHash: string, purpose: 'reset' | 'invite', expiresAt: Date) {
    // invalida los anteriores sin usar
    await pool.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId]);
    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, purpose, expires_at) VALUES ($1,$2,$3,$4)',
      [userId, tokenHash, purpose, expiresAt],
    );
  },

  // Consumo atómico: solo funciona una vez y si no ha expirado
  async consume(tokenHash: string) {
    const { rows } = await pool.query<{ user_id: string }>(
      `UPDATE password_reset_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [tokenHash],
    );
    return rows[0]?.user_id ?? null;
  },
};