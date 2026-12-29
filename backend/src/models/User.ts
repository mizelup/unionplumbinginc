import { pool } from '../config/db';

export type Role = 'admin' | 'warehouse' | 'truck_owner';

export interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  password_hash: string;
  is_active: boolean;
  failed_login_attempts: number;
  locked_until: Date | null;
  last_login_at: Date | null;
  created_at: Date;
}

export type PublicUser = Pick<
  UserRow,
  'id' | 'name' | 'email' | 'phone' | 'role' | 'is_active' | 'last_login_at' | 'created_at'
>;

const PUBLIC = 'id, name, email, phone, role, is_active, last_login_at, created_at';

export const UserModel = {
  async findByEmail(email: string) {
    const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE email = $1', [email]);
    return rows[0] ?? null;
  },

  async findById(id: string) {
    const { rows } = await pool.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] ?? null;
  },

  async findPublicById(id: string) {
    const { rows } = await pool.query<PublicUser>(`SELECT ${PUBLIC} FROM users WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async create(data: { name: string; email: string; phone?: string | null; role: Role; passwordHash: string }) {
    const { rows } = await pool.query<PublicUser>(
      `INSERT INTO users (name, email, phone, role, password_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${PUBLIC}`,
      [data.name, data.email, data.phone ?? null, data.role, data.passwordHash],
    );
    return rows[0];
  },

  async registerFailedLogin(id: string, maxAttempts: number, lockMinutes: number) {
    await pool.query(
      `UPDATE users SET
         -- si el bloqueo anterior ya venció, se empieza a contar de nuevo
         failed_login_attempts = CASE WHEN locked_until <= now() THEN 1 ELSE failed_login_attempts + 1 END,
         locked_until = CASE WHEN locked_until <= now() THEN NULL
                             WHEN failed_login_attempts + 1 >= $2 THEN now() + make_interval(mins => $3)
                             ELSE locked_until END
       WHERE id = $1`,
      [id, maxAttempts, lockMinutes],
    );
  },

  async registerSuccessfulLogin(id: string) {
    await pool.query(
      `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1`,
      [id],
    );
  },

  async updatePassword(id: string, passwordHash: string) {
    await pool.query(
      `UPDATE users SET password_hash = $2, failed_login_attempts = 0, locked_until = NULL WHERE id = $1`,
      [id, passwordHash],
    );
  },
};