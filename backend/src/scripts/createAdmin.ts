import bcrypt from 'bcrypt';
import { pool } from '../config/db';
import { passwordSchema } from '../validators/authValidators';

async function main() {
  const [name, email, password] = process.argv.slice(2);
  if (!name || !email || !password) {
    console.error('Uso: npm run create-admin -- "Nombre" correo@empresa.com "Password"');
    process.exit(1);
  }
  passwordSchema.parse(password);
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, 'admin', $3)`,
    [name, email.toLowerCase(), hash],
  );
  console.log('Admin creado');
  await pool.end();
}

main().catch((e) => { console.error(e.message); process.exit(1); });