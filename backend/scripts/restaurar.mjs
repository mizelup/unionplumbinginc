// Restaura un respaldo en el proyecto de Supabase indicado en backend/.env.restaurar
// Uso (desde la carpeta backend):  node scripts/restaurar.mjs "C:\ruta\del\respaldo\2027-01-15_18-00-00"
// Si el destino ya tiene datos, se niega; con --reemplazar los sustituye, después de respaldarlos.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { almacen, archivosEnSupabase, comprobarMismoProyecto, conectar, enParalelo, leerClaves, q, respaldar, rutaLocal } from './respaldo.mjs';

const reemplazar = process.argv.includes('--reemplazar');
const carpeta = process.argv.slice(2).find((a) => !a.startsWith('--'));

async function preguntar(texto) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await new Promise((r) => { rl.once('close', () => r('')); rl.question(texto, r); })).trim(); } finally { rl.close(); }
}

async function insertar(client, t, file) {
  const { rows } = await client.query(
    `SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) AS cols FROM pg_attribute
     WHERE attrelid = $1::regclass AND attnum > 0 AND NOT attisdropped AND attgenerated = ''`, [`public.${q(t)}`]);
  const sql = `INSERT INTO public.${q(t)} (${rows[0].cols}) OVERRIDING SYSTEM VALUE
               SELECT ${rows[0].cols} FROM json_populate_recordset(NULL::public.${q(t)}, $1::json)`;
  let lote = [], n = 0;
  const enviar = async () => { if (lote.length) { n += (await client.query(sql, [`[${lote.join(',')}]`])).rowCount; lote = []; } };
  for await (const linea of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!linea) continue;
    lote.push(linea);
    if (lote.length >= 500) await enviar();
  }
  await enviar();
  return n;
}

async function main() {
  if (!carpeta) throw new Error('Indica la carpeta del respaldo. Ejemplo: node scripts/restaurar.mjs "C:\\...\\2027-01-15_18-00-00"');
  const origen = path.resolve(carpeta);
  if (!fs.existsSync(path.join(origen, 'resumen.json'))) throw new Error(`${origen} no es un respaldo completo`);
  const r = JSON.parse(fs.readFileSync(path.join(origen, 'resumen.json'), 'utf8'));
  if (r.formato !== 1) throw new Error('Este respaldo es de otra versión del script');
  const locales = path.join(path.dirname(origen), 'archivos', r.proyecto);

  r.faltantes ??= [];
  if (r.faltantes.length) console.log(`AVISO: ${r.faltantes.length} fotos o videos no se pudieron descargar cuando se hizo este respaldo`);
  r.archivos = r.archivos.filter((a) => !r.faltantes.includes(a.name));

  // Todo se revisa antes de tocar el destino
  const faltan = [
    ...Object.keys(r.filas).map((t) => path.join(origen, 'datos', `${t}.jsonl`)),
    ...r.archivos.map((a) => rutaLocal(locales, a.name)),
  ].filter((f) => !fs.existsSync(f));
  if (faltan.length) throw new Error(`Al respaldo le faltan ${faltan.length} archivos. El primero: ${faltan[0]}`);

  const c = leerClaves('.env.restaurar');
  comprobarMismoProyecto(c);
  const client = await conectar(c);
  try {
    const existentes = (await client.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'`)).rows.map((x) => x.relname);
    const vacio = !existentes.length;
    let actuales = 0;
    for (const t of existentes) actuales += (await client.query(`SELECT count(*)::int AS n FROM public.${q(t)}`)).rows[0].n;

    console.log(`Respaldo: ${new Date(r.fecha).toLocaleString('es')} (proyecto ${r.proyecto}), ${Object.values(r.filas).reduce((a, b) => a + b, 0)} registros y ${r.archivos.length} archivos`);
    console.log(`Destino:  proyecto ${c.proyecto}, ${vacio ? 'vacío' : `con ${actuales} registros`}`);
    if (actuales && !reemplazar) throw new Error('El destino ya tiene datos. Si de verdad quieres sustituirlos, agrega --reemplazar');
    if (!vacio) {
      const sin = Object.keys(r.filas).filter((t) => !existentes.includes(t));
      if (sin.length) throw new Error(`Al destino le faltan tablas: ${sin.join(', ')}`);
    }
    if (actuales) console.log(`\nSE BORRARÁN esos ${actuales} registros y se pondrán los del respaldo. Antes se guarda una copia de lo que hay.`);
    if ((await preguntar(`\nPara continuar escribe el nombre del proyecto de destino (${c.proyecto}): `)) !== c.proyecto) throw new Error('Cancelado. No se cambió nada');

    if (actuales) {
      const copia = await respaldar(c);
      if (copia.fallas.length) throw new Error(`No se pudo copiar todo lo que hay en el destino (faltaron ${copia.fallas.length} archivos). No se cambió nada`);
      console.log(`Copia de lo que había: ${copia.final}`);
    }

    // Todo o nada: si algo falla, el destino queda como estaba
    await client.query('BEGIN');
    try {
      if (vacio) await client.query(fs.readFileSync(path.join(origen, 'esquema.sql'), 'utf8'));
      else await client.query(`TRUNCATE ${existentes.map((t) => `public.${q(t)}`).join(', ')}`);
      await client.query("SET LOCAL TimeZone = 'UTC'");
      await client.query('SET LOCAL session_replication_role = replica'); // sin disparadores ni orden entre tablas
      for (const [t, n] of Object.entries(r.filas)) {
        const puestos = await insertar(client, t, path.join(origen, 'datos', `${t}.jsonl`));
        if (puestos !== n) throw new Error(`${t}: se esperaban ${n} registros y se cargaron ${puestos}`);
      }
      for (const s of r.secuencias) {
        const nombre = s.identidad
          ? (await client.query('SELECT pg_get_serial_sequence($1, $2) AS s', [`public.${q(s.tabla)}`, s.columna])).rows[0].s
          : `public.${q(s.nombre)}`;
        await client.query('SELECT setval($1::regclass, $2::bigint, $3)', [nombre, s.ultimo ?? s.inicio, s.ultimo != null]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new Error(`${e.message}. No se cambió nada en la base`);
    }
    console.log('Datos restaurados');

    const st = almacen(c);
    if ((await st.getBucket(c.bucket)).error) {
      const { error } = await st.createBucket(c.bucket, { public: false });
      if (error) throw new Error(`Los datos ya están, pero no se pudo crear el bucket ${c.bucket}: ${error.message}`);
    }
    const ya = new Set((await archivosEnSupabase(client, c.bucket)).map((a) => a.name));
    const subir = r.archivos.filter((a) => !ya.has(a.name));
    const fallas = [];
    await enParalelo(subir, 3, async (a) => {
      const { error } = await st.from(c.bucket).upload(a.name, fs.readFileSync(rutaLocal(locales, a.name)), { contentType: a.mime ?? undefined, upsert: true });
      if (error) fallas.push(`${a.name}: ${error.message}`);
    });
    if (fallas.length) throw new Error(`Los datos ya están, pero ${fallas.length} archivos no se subieron:\n${fallas.slice(0, 10).join('\n')}`);
    console.log(`Fotos y videos: ${subir.length} subidos, ${r.archivos.length - subir.length} ya estaban`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

main().then(
  () => console.log('\nRestauración completa. Todos tendrán que volver a iniciar sesión.'),
  (e) => { console.error(`\nNO SE COMPLETÓ: ${e.message}`); process.exitCode = 1; },
);
