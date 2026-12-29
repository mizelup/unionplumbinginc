import app from './app';
import { env } from './config/env';
import { pool } from './config/db';

async function bootstrap() {
  await pool.query('SELECT 1');
  console.log('Base de datos conectada');

  const server = app.listen(env.PORT, '0.0.0.0', () => console.log(`API en http://localhost:${env.PORT}/api`));
  // Mayor que el del proxy de Render, para que no use una conexión que aquí ya se cerró (error 502)
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;

  // Render avisa con SIGTERM en cada despliegue: se terminan las peticiones en curso y se cierra
  const shutdown = () => {
    server.close(async () => { await pool.end(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 20_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((e) => {
  console.error('No se pudo iniciar:', e);
  process.exit(1);
});
