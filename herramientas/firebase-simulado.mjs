/* Sirve Alef con un Firebase de mentira, en memoria, para probar las cuentas sin tocar datos reales.
   Uso: node herramientas/firebase-simulado.mjs [puerto]
   http://localhost:PUERTO y http://127.0.0.1:PUERTO se comportan como dos dispositivos distintos.
   Imita las reglas de firebase/firestore.rules, pero NO las prueba: eso se hace con el proyecto real. */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const puerto = +(process.argv[2] || 8653);
const cuentas = new Map(), docs = new Map(), admins = new Set(), fichas = new Map();
let n = 0, reloj = 0;
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const CAMPOS = ['correo', 'estado', 'nombre', 'resumen', 'visto'];
const dar = c => { const t = `t${++n}`; fichas.set(t, c.uid); return t; };

http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  let cuerpo = ''; for await (const p of q) cuerpo += p;
  const json = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  const falla = (c, m, s) => json(c, { error: { code: c, message: m, status: s } });
  const p = decodeURIComponent(u.pathname);

  if (p === '/js/config.js') {
    r.writeHead(200, { 'Content-Type': 'text/javascript' });
    return r.end("'use strict'; const FIREBASE = { apiKey: 'x', projectId: 'demo', urls: { auth: '/_auth/', token: '/_token', datos: '/_datos/' } };");
  }
  if (p === '/_admin') { admins.add(cuentas.get(u.searchParams.get('correo'))?.uid); return json(200, {}); }
  if (p === '/_caducar') { fichas.clear(); for (const c of cuentas.values()) c.refresco = `r${++n}`; return json(200, {}); }
  if (p === '/_ver') return json(200, Object.fromEntries(docs));
  if (p.startsWith('/_auth/')) {
    const a = p.slice(7), d = JSON.parse(cuerpo), c = cuentas.get(d.email);
    const ok = x => json(200, { localId: x.uid, email: x.correo, idToken: dar(x), refreshToken: x.refresco, expiresIn: '3600' });
    if (a === 'signUp') {
      if (c) return falla(400, 'EMAIL_EXISTS');
      if (d.password.length < 6) return falla(400, 'WEAK_PASSWORD : Password should be at least 6 characters');
      const x = { uid: `u${++n}`, correo: d.email, clave: d.password, refresco: `r${n}` }; cuentas.set(d.email, x); return ok(x);
    }
    if (a === 'signInWithPassword') return c && c.clave === d.password ? ok(c) : falla(400, 'INVALID_LOGIN_CREDENTIALS');
    if (a === 'sendOobCode') return json(200, { email: d.email });
    if (a === 'delete') { for (const [k, x] of cuentas) if (x.uid === fichas.get(d.idToken)) cuentas.delete(k); return json(200, {}); }
  }
  if (p === '/_token') {
    const c = [...cuentas.values()].find(x => x.refresco === new URLSearchParams(cuerpo).get('refresh_token'));
    return c ? json(200, { id_token: dar(c), refresh_token: c.refresco, expires_in: '3600', user_id: c.uid }) : falla(400, 'TOKEN_EXPIRED');
  }
  if (p.startsWith('/_datos/')) {
    const uid = fichas.get((q.headers.authorization || '').slice(7)), ruta = p.split('/documents/')[1], [col, id] = ruta.split('/');
    const prohibido = () => falla(403, 'Missing or insufficient permissions.', 'PERMISSION_DENIED');
    if (!uid) return falla(401, 'sin sesión', 'UNAUTHENTICATED');
    if (col === 'admins') return id !== uid ? prohibido() : admins.has(uid) ? json(200, {}) : falla(404, 'no', 'NOT_FOUND');
    const mascara = d => { const m = u.searchParams.getAll('mask.fieldPaths'); return m.length ? { ...d, fields: Object.fromEntries(Object.entries(d.fields).filter(([k]) => m.includes(k))) } : d; };
    if (!id) return admins.has(uid) ? json(200, { documents: [...docs.values()].map(mascara) }) : prohibido();
    if (id !== uid && !(q.method === 'GET' && admins.has(uid))) return prohibido();
    const d = docs.get(id);
    if (q.method === 'GET') return d ? json(200, mascara(d)) : falla(404, 'no', 'NOT_FOUND');
    if (q.method === 'DELETE') { docs.delete(id); return json(200, {}); }
    const f = JSON.parse(cuerpo).fields, mio = [...cuentas.values()].find(x => x.uid === uid);
    if (Object.keys(f).sort().join() !== CAMPOS.join() || f.correo.stringValue !== mio?.correo) return prohibido();
    if (u.searchParams.get('currentDocument.exists') === 'false' && d) return falla(409, 'ya existe', 'ALREADY_EXISTS');
    const marca = u.searchParams.get('currentDocument.updateTime');
    if (marca && d?.updateTime !== marca) return falla(400, 'cambió', 'FAILED_PRECONDITION');
    const nuevo = { name: ruta, fields: f, updateTime: `m+${++reloj}` }; docs.set(id, nuevo); return json(200, mascara(nuevo));
  }
  try {
    const arch = path.join(raiz, p.endsWith('/') ? p + 'index.html' : p);
    if (!arch.startsWith(raiz)) throw 0;
    const b = await readFile(arch); r.writeHead(200, { 'Content-Type': tipos[arch.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(puerto, '127.0.0.1', () => console.log(`Alef de prueba en http://127.0.0.1:${puerto}`));
