import app from './app';
import { env } from './config/env';
import { pool } from './config/db';

async function bootstrap() {
  await pool.query('SELECT 1');
  console.log('Base de datos conectada');

  const server = app.listen(env.PORT, () => console.log(`API en http://localhost:${env.PORT}/api`));

  const shutdown = () => server.close(async () => { await pool.end(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((e) => {
  console.error('No se pudo iniciar:', e);
  process.exit(1);
});