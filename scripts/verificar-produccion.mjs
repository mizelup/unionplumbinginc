// Revisión rápida después de desplegar. Solo hace unas pocas consultas: no es una prueba de carga
// (Vercel prohíbe hacerlas sin autorización).
// Uso: node scripts/verificar-produccion.mjs https://unionplumbinginc.vercel.app
// Todo se pide a Vercel, que reenvía /api a Render (frontend/vercel.json), igual que hace el navegador.
const app = process.argv[2]?.replace(/\/+$/, '');
if (!app) { console.error('Uso: node scripts/verificar-produccion.mjs <url del frontend>'); process.exit(1); }
const api = app;

let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad += 1; console.log(`${ok ? 'OK   ' : 'FALLA'} ${name}${ok ? '' : ` ${extra}`}`); };
const get = (url, init) => fetch(url, { redirect: 'manual', ...init }).catch((e) => ({ status: 0, headers: new Headers(), text: async () => String(e) }));
const login = (email, origin = app) => get(`${api}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ email, password: "' OR '1'='1" }),
});

let r = await get(`${api}/api/health`);
check('El backend responde y llega a la base', r.status === 200, `(${r.status})`);
for (const p of ['work-orders', 'employees', 'invoices', 'customers', 'tracking/live']) {
  r = await get(`${api}/api/${p}`);
  check(`Sin sesión no se puede ver ${p}`, r.status === 401, `(${r.status})`);
}
r = await login("' OR 1=1--");
check('Inyección SQL en el login rechazada', r.status === 400, `(${r.status})`);
r = await login('nadie@example.com');
check('El backend acepta a tu frontend (FRONTEND_URL)', r.status === 401 && r.headers.get('access-control-allow-origin') === app, `(${r.status}, permite ${r.headers.get('access-control-allow-origin')})`);
r = await login('nadie@example.com', 'https://malo.example');
check('Otro sitio web no puede usar el login', r.status === 403, `(${r.status})`);

r = await get(`${app}/work-orders`);
const html = await r.text();
check('Recargar una página interna no da 404', r.status === 200, `(${r.status})`);
check('Cabeceras de seguridad activas', !!r.headers.get('content-security-policy'));

let code = html;
for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)) code += await (await get(app + m[1])).text();
check('El frontend apunta al backend (VITE_API_URL)', /API_URL:\s*[`"']\/api[`"']/.test(code), '(debe ser /api; después de cambiarla hay que volver a desplegar)');
const secrets = { 'clave de Supabase': /sb_secret_[\w-]{10,}|eyJ[\w-]{20,}\.eyJ[\w-]{20,}\.[\w-]{20,}/, 'cadena de la base': /postgres(?:ql)?:\/\/\w+/, 'clave de Brevo': /xsmtpsib-[\w-]+|xkeysib-[\w-]+/, 'nombre de una variable secreta': /SERVICE_ROLE|JWT_ACCESS_SECRET|TOMTOM_API_KEY|ORS_API_KEY/ };
for (const [name, re] of Object.entries(secrets)) check(`Sin ${name} en el frontend público`, !re.test(code));

console.log(bad ? `\n${bad} cosas por corregir` : '\nTodo en orden');
process.exit(bad ? 1 : 0);
