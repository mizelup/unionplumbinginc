import { pool } from '../config/db';

export interface RefreshTokenRow {
  id: string;
  user_id: string;
  expires_at: Date;
  revoked_at: Date | null;
  // Se renovó hace segundos: otra pestaña, o el teléfono perdió la respuesta. No es un robo
  just_rotated: boolean;
}

export const RefreshTokenModel = {
  async create(userId: string, tokenHash: string, expiresAt: Date, ip: string | null, userAgent: string | null) {
    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent) VALUES ($1,$2,$3,$4,$5)`,
      [userId, tokenHash, expiresAt, ip, userAgent],
    );
  },

  async findByHash(tokenHash: string) {
    const { rows } = await pool.query<RefreshTokenRow>(
      `SELECT id, user_id, expires_at, revoked_at,
              COALESCE(rotated_at > now() - interval '30 seconds', false) AS just_rotated
       FROM refresh_tokens WHERE token_hash = $1`,
      [tokenHash],
    );
    return rows[0] ?? null;
  },

  async rotate(id: string) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = now(), rotated_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]);
  },

  async revokeByHash(tokenHash: string) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [tokenHash]);
  },

  async revokeAllForUser(userId: string) {
    await pool.query(
      // rotated_at = NULL: los recién renovados tampoco sirven ya
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now()), rotated_at = NULL
       WHERE user_id = $1 AND (revoked_at IS NULL OR rotated_at IS NOT NULL)`,
      [userId],
    );
  },

   async revokeOthers(userId: string, currentTokenHash: string) {
    await pool.query(
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, now()), rotated_at = NULL
       WHERE user_id = $1 AND (revoked_at IS NULL OR rotated_at IS NOT NULL) AND token_hash <> $2`,
      [userId, currentTokenHash],
    );
  },
};