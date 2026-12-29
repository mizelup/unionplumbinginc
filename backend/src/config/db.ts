import { Pool, type PoolClient } from 'pg';
import { env } from './env';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // Con DATABASE_CA_CERT (certificado que da Supabase) se comprueba que el servidor sea el verdadero
  ssl: env.DATABASE_CA_CERT ? { ca: env.DATABASE_CA_CERT, rejectUnauthorized: true } : { rejectUnauthorized: false },
  max: env.DATABASE_POOL_MAX,
  connectionTimeoutMillis: 10_000, // si la base no responde se devuelve un error, no se espera para siempre
  idleTimeoutMillis: 30_000,
  query_timeout: 20_000,
  keepAlive: true,
});

// Supabase puede cerrar conexiones que no se usan. Sin esto, ese aviso apaga todo el servidor
pool.on('error', (e) => console.error('[db] conexión perdida, se abrirá otra:', e.message));

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  // si la conexión se corta a la mitad de la transacción, tampoco debe tumbar el servidor
  const onError = (e: Error) => { broken = e; };
  client.on('error', onError);
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch((r: Error) => { broken = r; });
    throw e;
  } finally {
    client.off('error', onError);
    client.release(broken); // una conexión dañada se descarta
  }
}
