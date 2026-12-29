// Respaldo completo: datos, estructura de la base, fotos y videos. Solo lee, nunca cambia nada en Supabase.
// Uso (desde la carpeta backend):  node scripts/respaldo.mjs
// Lee las claves de backend/.env.respaldo si existe; si no, de backend/.env
// Guarda en la carpeta "Respaldos-UnionPlumbing" de tu usuario, o en la que indique RESPALDO_DIR.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import pg from 'pg';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Se guarda su estructura, no su contenido: son sesiones y enlaces temporales. Tras restaurar, todos vuelven a entrar
const SIN_DATOS = ['refresh_tokens', 'password_reset_tokens'];
// La app promete borrar la ubicación al terminar el turno: tampoco se conserva en los respaldos
const SIN_COLUMNAS = { truck_shifts: ['lat', 'lng', 'accuracy', 'located_at'] };

export const q = (name) => `"${String(name).replaceAll('"', '""')}"`;

export function leerClaves(...archivos) {
  const file = archivos.map((f) => path.join(BACKEND, f)).find((f) => fs.existsSync(f));
  if (!file) throw new Error(`No existe backend/${archivos.join(' ni backend/')}`);
  const env = dotenv.parse(fs.readFileSync(file));
  for (const k of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) if (!env[k]) throw new Error(`Falta ${k} en ${path.basename(file)}`);
  return {
    archivo: path.basename(file),
    db: env.DATABASE_URL,
    url: env.SUPABASE_URL,
    key: env.SUPABASE_SERVICE_ROLE_KEY,
    bucket: env.SUPABASE_BUCKET || 'uploads',
    proyecto: new URL(env.SUPABASE_URL).hostname.split('.')[0],
    dir: path.resolve(process.env.RESPALDO_DIR || env.RESPALDO_DIR || path.join(os.homedir(), 'Respaldos-UnionPlumbing')),
  };
}

// Evita mezclar la base de un proyecto con los archivos de otro
export function comprobarMismoProyecto(c) {
  if (/\.supabase\.co$/.test(new URL(c.url).hostname) && !c.db.includes(c.proyecto)) {
    throw new Error(`En ${c.archivo}, DATABASE_URL y SUPABASE_URL son de proyectos distintos`);
  }
}

export async function conectar(c) {
  const client = new pg.Client({ connectionString: c.db, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20_000 });
  client.on('error', () => undefined); // el error se informa en la consulta que falle
  await client.connect();
  return client;
}

export const almacen = (c) => createClient(c.url, c.key, { auth: { persistSession: false } }).storage;

export async function archivosEnSupabase(client, bucket) {
  const { rows } = await client.query(
    `SELECT name, (metadata->>'size')::float8 AS size, metadata->>'mimetype' AS mime
     FROM storage.objects WHERE bucket_id = $1 AND metadata IS NOT NULL ORDER BY name`, [bucket]);
  return rows;
}

// La ruta viene de fuera: nunca debe salir de la carpeta de archivos
export function rutaLocal(base, name) {
  const p = path.resolve(base, name);
  if (!p.startsWith(path.resolve(base) + path.sep)) throw new Error(`Nombre de archivo no permitido: ${name}`);
  return p;
}

export async function enParalelo(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); }));
}

const tablas = async (c) => (await c.query(
  `SELECT c.relname AS t FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e') ORDER BY 1`)).rows.map((r) => r.t);

const secuencias = async (c) => (await c.query(
  `SELECT s.relname AS nombre, t.relname AS tabla, a.attname AS columna, d.deptype = 'i' AS identidad,
          format_type(q.seqtypid, NULL) AS tipo, q.seqstart::text AS inicio, q.seqincrement::text AS paso,
          pg_sequence_last_value(s.oid)::text AS ultimo
   FROM pg_class s JOIN pg_sequence q ON q.seqrelid = s.oid
   LEFT JOIN pg_depend d ON d.objid = s.oid AND d.classid = 'pg_class'::regclass AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')
   LEFT JOIN pg_class t ON t.oid = d.refobjid LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
   WHERE s.relnamespace = 'public'::regnamespace AND s.relkind = 'S' ORDER BY 1`)).rows;

// Estructura para poder restaurar en un proyecto de Supabase vacío
export async function estructura(c) {
  const out = ["SET check_function_bodies = off;"];
  const add = async (sql) => { for (const r of (await c.query(sql)).rows) out.push(`${r.s};`); };
  const propio = (oid) => `NOT EXISTS (SELECT 1 FROM pg_depend e WHERE e.objid = ${oid} AND e.deptype = 'e')`;

  const raro = (await c.query(
    `SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('p', 'm', 'f') AND ${propio('c.oid')}
     UNION ALL SELECT t.typname FROM pg_type t WHERE t.typnamespace = 'public'::regnamespace AND t.typtype IN ('d', 'r') AND ${propio('t.oid')}`)).rows;
  if (raro.length) throw new Error(`Este script no sabe respaldar: ${raro.map((r) => r.relname).join(', ')}`);

  await add(`SELECT format('CREATE EXTENSION IF NOT EXISTS %I WITH SCHEMA %I', e.extname, n.nspname) AS s FROM pg_extension e
             JOIN pg_namespace n ON n.oid = e.extnamespace WHERE n.nspname IN ('public', 'extensions') ORDER BY 1`);
  if (out.some((s) => s.includes('SCHEMA extensions'))) out.splice(1, 0, 'CREATE SCHEMA IF NOT EXISTS extensions;');
  await add(`SELECT format('CREATE TYPE public.%I AS ENUM (%s)', t.typname, string_agg(quote_literal(e.enumlabel), ', ' ORDER BY e.enumsortorder)) AS s
             FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typnamespace = 'public'::regnamespace AND ${propio('t.oid')} GROUP BY t.typname ORDER BY 1`);

  const seqs = await secuencias(c);
  for (const s of seqs.filter((x) => !x.identidad)) out.push(`CREATE SEQUENCE public.${q(s.nombre)} AS ${s.tipo} INCREMENT BY ${s.paso} START WITH ${s.inicio};`);
  await add(`SELECT format(E'CREATE TABLE public.%I (\\n%s\\n)', c.relname, string_agg(format('  %I %s', a.attname, format_type(a.atttypid, a.atttypmod))
               || CASE WHEN a.attcollation <> 0 AND a.attcollation <> ty.typcollation THEN (SELECT format(' COLLATE %I.%I', cn.nspname, co.collname) FROM pg_collation co JOIN pg_namespace cn ON cn.oid = co.collnamespace WHERE co.oid = a.attcollation) ELSE '' END
               || CASE a.attidentity WHEN 'a' THEN ' GENERATED ALWAYS AS IDENTITY' WHEN 'd' THEN ' GENERATED BY DEFAULT AS IDENTITY' ELSE '' END
               || CASE a.attgenerated WHEN 's' THEN ' GENERATED ALWAYS AS (' || pg_get_expr(ad.adbin, ad.adrelid) || ') STORED'
                                      WHEN 'v' THEN ' GENERATED ALWAYS AS (' || pg_get_expr(ad.adbin, ad.adrelid) || ') VIRTUAL' ELSE '' END
               || CASE WHEN a.attnotnull THEN ' NOT NULL' ELSE '' END, E',\\n' ORDER BY a.attnum)) AS s
             FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped JOIN pg_type ty ON ty.oid = a.atttypid
             LEFT JOIN pg_attrdef ad ON ad.adrelid = c.oid AND ad.adnum = a.attnum
             WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND ${propio('c.oid')} GROUP BY c.relname ORDER BY c.relname`);
  for (const s of seqs.filter((x) => !x.identidad && x.tabla)) out.push(`ALTER SEQUENCE public.${q(s.nombre)} OWNED BY public.${q(s.tabla)}.${q(s.columna)};`);
  await add(`SELECT pg_get_functiondef(p.oid) AS s FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p') AND ${propio('p.oid')} ORDER BY p.proname, p.oid`);
  await add(`SELECT format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT %s', c.relname, a.attname, pg_get_expr(ad.adbin, ad.adrelid)) AS s
             FROM pg_attrdef ad JOIN pg_class c ON c.oid = ad.adrelid JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ad.adnum
             WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND a.attgenerated = '' AND ${propio('c.oid')} ORDER BY c.relname, a.attnum`);
  await add(`SELECT format('ALTER TABLE public.%I ADD CONSTRAINT %I %s', c.relname, k.conname, pg_get_constraintdef(k.oid)) AS s
             FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid WHERE c.relnamespace = 'public'::regnamespace AND k.contype IN ('p', 'u', 'x', 'c', 'f') AND ${propio('c.oid')}
             ORDER BY array_position(ARRAY['p', 'u', 'x', 'c', 'f'], k.contype::text), c.relname, k.conname`);
  await add(`SELECT pg_get_indexdef(i.indexrelid) AS s FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid
             WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND ${propio('c.oid')} AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid AND k.contype IN ('p', 'u', 'x')) ORDER BY 1`);
  await add(`SELECT format('CREATE VIEW public.%I %s AS %s', c.relname, CASE WHEN c.reloptions IS NOT NULL THEN 'WITH (' || array_to_string(c.reloptions, ', ') || ')' ELSE '' END, rtrim(pg_get_viewdef(c.oid), ';')) AS s
             FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'v' AND ${propio('c.oid')} ORDER BY c.oid`);
  await add(`SELECT pg_get_triggerdef(t.oid) AS s FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal ORDER BY 1`);
  await add(`SELECT format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', c.relname) AS s FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity ORDER BY 1`);
  await add(`SELECT format('CREATE POLICY %I ON public.%I AS %s FOR %s TO %s%s%s', policyname, tablename, permissive, cmd,
               (SELECT string_agg(CASE WHEN r = 'public' THEN 'PUBLIC' ELSE quote_ident(r) END, ', ') FROM unnest(roles) r),
               COALESCE(' USING (' || qual || ')', ''), COALESCE(' WITH CHECK (' || with_check || ')', '')) AS s FROM pg_policies WHERE schemaname = 'public' ORDER BY 1`);
  out.push('RESET check_function_bodies;');
  return out.join('\n\n') + '\n';
}

async function guardarTabla(c, t, file) {
  const quitar = SIN_COLUMNAS[t];
  const fila = quitar ? `(to_jsonb(x) - ARRAY[${quitar.map((k) => `'${k}'`).join(', ')}])::text` : 'row_to_json(x)::text';
  const fd = fs.openSync(file, 'w');
  let n = 0;
  try {
    // por partes, para no cargar toda la tabla en memoria
    await c.query(`DECLARE filas NO SCROLL CURSOR FOR SELECT ${fila} AS j FROM public.${q(t)} x`);
    for (;;) {
      const { rows } = await c.query('FETCH 1000 FROM filas');
      if (!rows.length) break;
      fs.writeSync(fd, rows.map((r) => r.j).join('\n') + '\n');
      n += rows.length;
    }
    await c.query('CLOSE filas');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  return n;
}

export async function respaldar(c, log = console.log) {
  comprobarMismoProyecto(c);
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const nombre = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
  const final = path.join(c.dir, nombre);
  const tmp = `${final}.incompleto`; // solo cambia a su nombre final si todo salió bien
  const comunes = path.join(c.dir, 'archivos', c.proyecto);
  fs.mkdirSync(path.join(tmp, 'datos'), { recursive: true });
  fs.mkdirSync(comunes, { recursive: true });

  log(`Respaldando el proyecto ${c.proyecto} (claves de ${c.archivo})`);
  const client = await conectar(c);
  const filas = {};
  let seqs, archivos, version;
  try {
    // Una sola "foto" de la base: aunque alguien use la app mientras tanto, todo queda coherente
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL search_path = ''"); // los nombres salen completos en la estructura
    await client.query("SET LOCAL TimeZone = 'UTC'");
    version = (await client.query('SHOW server_version')).rows[0].server_version;
    fs.writeFileSync(path.join(tmp, 'esquema.sql'), await estructura(client));
    for (const t of await tablas(client)) {
      if (SIN_DATOS.includes(t)) continue;
      filas[t] = await guardarTabla(client, t, path.join(tmp, 'datos', `${t}.jsonl`));
    }
    seqs = await secuencias(client);
    archivos = await archivosEnSupabase(client, c.bucket);
    await client.query('COMMIT');
  } finally {
    await client.end().catch(() => undefined);
  }
  log(`Datos: ${Object.values(filas).reduce((a, b) => a + b, 0)} registros en ${Object.keys(filas).length} tablas`);

  // Los archivos nunca cambian de contenido: cada uno se descarga una sola vez y sirve para todos los respaldos
  const bucket = almacen(c).from(c.bucket);
  const tiene = (a) => { const s = fs.statSync(rutaLocal(comunes, a.name), { throwIfNoEntry: false }); return !!s && (a.size == null || s.size === a.size); };
  const nuevos = archivos.filter((a) => !tiene(a));
  const fallas = [];
  await enParalelo(nuevos, 3, async (a) => {
    const dest = rutaLocal(comunes, a.name);
    for (let intento = 1; ; intento += 1) {
      try {
        const { data, error } = await bucket.download(a.name);
        if (error) throw error;
        const buf = Buffer.from(await data.arrayBuffer());
        if (a.size != null && buf.length !== a.size) throw new Error('llegó incompleto');
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(`${dest}.parte`, buf);
        fs.renameSync(`${dest}.parte`, dest);
        return;
      } catch (e) {
        if (intento >= 3) { fallas.push({ name: a.name, motivo: e.message }); return; }
        await new Promise((r) => { setTimeout(r, 1000 * intento); });
      }
    }
  });
  log(`Fotos y videos: ${archivos.length} en total, ${nuevos.length - fallas.length} descargados ahora`);

  // Si falta alguna foto, los datos se conservan igual y el resultado lo avisa
  const faltantes = fallas.map((f) => f.name);
  fs.writeFileSync(path.join(tmp, 'resumen.json'), JSON.stringify({ formato: 1, fecha: d.toISOString(), proyecto: c.proyecto, postgres: version, bucket: c.bucket, filas, secuencias: seqs, archivos, faltantes }, null, 1));
  fs.renameSync(tmp, final);
  return { final, fallas };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let c;
  const anotar = (texto) => { try { fs.mkdirSync(c.dir, { recursive: true }); fs.writeFileSync(path.join(c.dir, 'ULTIMO-RESPALDO.txt'), `${new Date().toLocaleString('es')}\r\n${texto}\r\n`); } catch { /* sin carpeta no hay dónde anotar */ } };
  try {
    c = leerClaves('.env.respaldo', '.env');
    const { final, fallas } = await respaldar(c);
    if (fallas.length) {
      const texto = `Los datos se guardaron en ${final}, pero no se pudieron descargar ${fallas.length} fotos o videos:\n${fallas.slice(0, 20).map((f) => `${f.name} (${f.motivo})`).join('\n')}`;
      anotar(`INCOMPLETO: ${texto}`);
      console.error(`\nRESPALDO INCOMPLETO: ${texto}`);
      process.exitCode = 1;
    } else {
      anotar(`CORRECTO: ${final}`);
      console.log(`\nRespaldo completo en ${final}`);
    }
  } catch (e) {
    if (c) anotar(`FALLÓ: ${e.message}`);
    console.error(`\nEL RESPALDO FALLÓ: ${e.message}`);
    process.exitCode = 1;
  }
}
