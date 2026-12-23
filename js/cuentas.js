'use strict';
/* Alef · cuentas y avance sincronizado (opcional).
   El avance siempre se guarda primero en el dispositivo; esto lo une con la copia de la nube.
   Usa la API web de Firebase sin librerías. Sin js/config.js completo, nada de esto se activa. */

const CLAVE_SESION = 'alef.sesion';
const hayCuentas = () => !!(FIREBASE.apiKey && FIREBASE.projectId);
const URLS = {
  auth: 'https://identitytoolkit.googleapis.com/v1/accounts:',
  token: 'https://securetoken.googleapis.com/v1/token',
  datos: 'https://firestore.googleapis.com/v1/projects/',
  ...FIREBASE.urls,
};

/* ---------------- Sesión ---------------- */

let S = null;                        // { uid, correo, nombre, refresco, admin, vencida }
try { S = hayCuentas() ? JSON.parse(localStorage.getItem(CLAVE_SESION)) : null; } catch { S = null; }
let ficha = { t: '', hasta: 0 };     // token breve: solo en memoria
let sinc = { estado: '', hora: 0 };  // '', 'subiendo', 'bien', 'sin-red', 'error'

const claveDe = uid => `alef.v1.u.${uid}`;
const claveActual = () => S ? claveDe(S.uid) : 'alef.v1';
function guardarSesion() { S ? localStorage.setItem(CLAVE_SESION, JSON.stringify(S)) : localStorage.removeItem(CLAVE_SESION); }

class ErrorNube extends Error { constructor(codigo, estado) { super(codigo); this.codigo = codigo; this.estado = estado; } }
async function pedir(url, opciones) {
  let r;
  try { r = await fetch(url, { ...opciones, cache: 'no-store', referrerPolicy: 'strict-origin-when-cross-origin' }); }
  catch { throw new ErrorNube('SIN_RED', 0); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorNube(String(d.error?.status && url.startsWith(URLS.datos) ? d.error.status : d.error?.message || r.status).split(' ')[0], r.status);
  return d;
}
const pedirAuth = (accion, cuerpo) => pedir(`${URLS.auth}${accion}?key=${encodeURIComponent(FIREBASE.apiKey)}`,
  { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'es' }, body: JSON.stringify(cuerpo) });

async function obtenerFicha() {
  if (ficha.t && Date.now() < ficha.hasta) return ficha.t;
  const s = S;
  let d;
  try {
    d = await pedir(`${URLS.token}?key=${encodeURIComponent(FIREBASE.apiKey)}`,
      { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refresco }) });
  } catch (e) {
    if (S === s && /TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(e.codigo)) { S.vencida = true; guardarSesion(); }
    throw e;
  }
  if (S !== s) throw new ErrorNube('OTRA_SESION', 0);
  S.refresco = d.refresh_token; delete S.vencida; guardarSesion();
  ficha = { t: d.id_token, hasta: Date.now() + (d.expires_in - 120) * 1000 };
  return ficha.t;
}
async function pedirDatos(ruta, opciones = {}) {
  const t = await obtenerFicha();
  return pedir(`${URLS.datos}${encodeURIComponent(FIREBASE.projectId)}/databases/(default)/documents/${ruta}`,
    { ...opciones, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } });
}

/* ---------------- Unir dos avances ----------------
   Da el mismo resultado en cualquier orden, para que dos dispositivos siempre terminen iguales. */

const ordenado = o => Array.isArray(o) ? o.map(ordenado)
  : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, ordenado(o[k])])) : o;
const texto = o => JSON.stringify(ordenado(o));
const mayor = (a, b) => a > b ? a : b;

function unirRacha(a, b) {
  if (!a?.ultimo) return b || { ultimo: null, dias: 0 };
  if (!b?.ultimo) return a;
  const [v, n] = a.ultimo <= b.ultimo ? [a, b] : [b, a];            // v: la que terminó antes
  const inicio = r => sumarDias(r.ultimo, 1 - r.dias);
  if (v.ultimo < sumarDias(inicio(n), -1)) return n;                 // hubo días sin estudiar entre ambas
  const desde = inicio(v) < inicio(n) ? inicio(v) : inicio(n);
  let dias = 1;
  for (let d = n.ultimo; d > desde; d = sumarDias(d, -1)) dias++;
  return { ultimo: n.ultimo, dias };
}
function unirTarjeta(a, b) {
  if (!a || !b) return a || b;
  for (const k of ['m', 'n', 'vence']) {                             // m: momento del último repaso
    const x = a[k] || 0, y = b[k] || 0;
    if (x !== y) return x > y ? a : b;
  }
  return texto(a) >= texto(b) ? a : b;
}
function unirEscritura(a = {}, b = {}) {                                // de cada paso queda la mejor nota
  const r = {};
  for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) {
    r[c] = {};
    for (const id of new Set([...Object.keys(a[c] || {}), ...Object.keys(b[c] || {})])) {
      const x = a[c]?.[id] || {}, y = b[c]?.[id] || {}, l = r[c][id] = { fecha: mayor(x.fecha || '', y.fecha || '') };
      for (const p of ['repasa', 'completa', 'memoria']) if (x[p] || y[p]) l[p] = Math.max(x[p] || 0, y[p] || 0);
    }
  }
  return r;
}
const conEscritura = e => Object.keys(e || {}).length ? { escritura: e } : {};   // sin letras escritas, el avance queda como siempre
function unirAvances(a, b) {
  const da = a.desde || 0, db = b.desde || 0;
  if (da !== db) return da > db ? a : b;                             // uno se borró a propósito: ese manda
  const r = { lecciones: {}, tarjetas: {}, racha: unirRacha(a.racha, b.racha) };
  if (da) r.desde = da;
  for (const id of new Set([...Object.keys(a.lecciones), ...Object.keys(b.lecciones)])) {
    const x = a.lecciones[id] || {}, y = b.lecciones[id] || {};
    r.lecciones[id] = { completada: !!(x.completada || y.completada), mejor: Math.max(x.mejor || 0, y.mejor || 0), fecha: mayor(x.fecha || '', y.fecha || '') };
  }
  for (const id of new Set([...Object.keys(a.tarjetas), ...Object.keys(b.tarjetas)])) r.tarjetas[id] = unirTarjeta(a.tarjetas[id], b.tarjetas[id]);
  return { ...r, ...conEscritura(unirEscritura(a.escritura, b.escritura)) };
}
const paraNube = e => ({ lecciones: e.lecciones, tarjetas: e.tarjetas, racha: e.racha, ...conEscritura(e.escritura), ...(e.desde ? { desde: e.desde } : {}) });
const tieneAvance = e => !!e && (Object.keys(e.lecciones || {}).length > 0 || Object.keys(e.tarjetas || {}).length > 0 || Object.keys(e.escritura || {}).length > 0);

/* Cambia E sin sustituir los objetos que una pantalla abierta pueda estar usando. */
function aplicarAvance(n) {
  for (const id of Object.keys(E.tarjetas)) if (!n.tarjetas[id]) delete E.tarjetas[id];
  for (const [id, t] of Object.entries(n.tarjetas)) E.tarjetas[id] = E.tarjetas[id] ? Object.assign(E.tarjetas[id], t) : { ...t };
  E.lecciones = { ...n.lecciones }; E.racha = { ...n.racha }; E.escritura = { ...n.escritura };
  if (n.desde) E.desde = n.desde; else delete E.desde;
  guardarLocal();
}

/* ---------------- Sincronizar ---------------- */

let enCurso = null, repetir = false, reloj = 0, ultimaVisita = 0;

function leerDoc(d) {
  const f = d.fields || {};
  let estado = null;
  try { estado = JSON.parse(f.estado?.stringValue || 'null'); } catch { /* copia dañada: manda la de este dispositivo */ }
  if (!estado?.lecciones || !estado?.tarjetas) estado = { lecciones: {}, tarjetas: {}, racha: { ultimo: null, dias: 0 } };
  return { estado, nombre: f.nombre?.stringValue || '', correo: f.correo?.stringValue || '', visto: +(f.visto?.integerValue || 0), marca: d.updateTime };
}
function resumen(e) {
  const l = {};
  for (const [id, x] of Object.entries(e.lecciones)) if (x.completada) l[id] = x.mejor || 0;
  return { l, t: Object.keys(e.tarjetas).length, r: e.racha };
}

async function pasada() {
  const s = S;
  const ruta = `usuarios/${s.uid}`;
  for (let intento = 0; intento < 5; intento++) {
    let nube = null;
    try { nube = leerDoc(await pedirDatos(ruta)); } catch (e) { if (e.estado !== 404) throw e; }
    if (S !== s) throw new ErrorNube('OTRA_SESION', 0);

    const antes = texto(paraNube(E));
    const unido = nube ? unirAvances(paraNube(E), nube.estado) : paraNube(E);
    if (texto(unido) !== antes) {
      const reinicio = (unido.desde || 0) !== (E.desde || 0);
      aplicarAvance(unido); pintarRacha(); alTraerAvance(reinicio);
    }
    if (nube?.nombre && s.nombre !== nube.nombre && !s.nombreNuevo) { s.nombre = nube.nombre; guardarSesion(); }
    const ahora = Date.now();
    const igual = nube && texto(nube.estado) === texto(unido) && nube.nombre === s.nombre && ahora - nube.visto < 6 * 3600e3;
    if (igual) return;

    const campos = {
      nombre: { stringValue: s.nombre }, correo: { stringValue: s.correo }, visto: { integerValue: String(ahora) },
      resumen: { stringValue: JSON.stringify(resumen(unido)) }, estado: { stringValue: JSON.stringify(unido) },
    };
    const cond = nube ? `currentDocument.updateTime=${encodeURIComponent(nube.marca)}` : 'currentDocument.exists=false';
    try {
      await pedirDatos(`${ruta}?${cond}&mask.fieldPaths=nombre`, { method: 'PATCH', body: JSON.stringify({ fields: campos }) });
      if (s.nombreNuevo) { delete s.nombreNuevo; if (S === s) guardarSesion(); }
      return;
    } catch (e) {
      if (!/FAILED_PRECONDITION|ABORTED|ALREADY_EXISTS/.test(e.codigo)) throw e;   // otro dispositivo escribió antes: se vuelve a unir
    }
  }
  throw new ErrorNube('OCUPADO', 0);
}

function sincronizar() {
  clearTimeout(reloj);
  if (!S || S.vencida) return Promise.resolve(false);
  if (enCurso) { repetir = true; return enCurso; }
  ponerSinc('subiendo');
  enCurso = (async () => {
    try {
      do { repetir = false; await pasada(); } while (repetir);
      ponerSinc('bien');
      return true;
    } catch (e) {
      if (e.codigo !== 'OTRA_SESION') { ponerSinc(e.codigo === 'SIN_RED' ? 'sin-red' : 'error'); if (e.codigo !== 'SIN_RED') console.warn('Sincronización:', e.codigo); }
      return false;
    } finally { enCurso = null; repetir = false; }
  })();
  return enCurso;
}
function avisarCambio() {            // app.js la llama cada vez que guarda
  if (!S) return;
  if (enCurso) { repetir = true; return; }
  clearTimeout(reloj); reloj = setTimeout(sincronizar, 4000);
}

const TEXTO_SINC = { '': '', subiendo: 'Guardando en tu cuenta…', 'sin-red': 'Sin conexión: tu avance está a salvo en este dispositivo y se subirá al volver la red.', error: 'No se pudo guardar en tu cuenta. Tu avance sigue en este dispositivo.' };
function ponerSinc(estado) {
  sinc = { estado, hora: estado === 'bien' ? Date.now() : sinc.hora };
  const n = $('#sinc'); if (n) n.textContent = textoSinc();
}
function textoSinc() {
  if (S?.vencida) return 'Tu sesión terminó. Vuelve a entrar para seguir sincronizando; tu avance sigue aquí.';
  if (sinc.estado === 'bien') return `Guardado en tu cuenta a las ${new Date(sinc.hora).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })}.`;
  return TEXTO_SINC[sinc.estado];
}
function alTraerAvance(reinicio) {   // llegó avance de otro dispositivo: refresca, sin interrumpir una lección
  const r = location.hash.replace(/^#\/?/, '').split('/')[0];
  if (reinicio && (r === 'leccion' || r === 'repaso' || r === 'escribir')) location.hash = '#/';
  else if (r === '') router();
}

/* ---------------- Entrar y salir ---------------- */

const ERRORES = {
  SIN_RED: 'No hay conexión a internet. Inténtalo de nuevo cuando vuelva.',
  EMAIL_EXISTS: 'Ya hay una cuenta con ese correo. Elige «Ya tengo cuenta».',
  INVALID_LOGIN_CREDENTIALS: 'El correo o la contraseña no coinciden.',
  INVALID_PASSWORD: 'El correo o la contraseña no coinciden.',
  EMAIL_NOT_FOUND: 'El correo o la contraseña no coinciden.',
  INVALID_EMAIL: 'Ese correo no parece válido.',
  WEAK_PASSWORD: 'La contraseña debe tener al menos 6 caracteres.',
  PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'La contraseña es demasiado sencilla. Prueba con una más larga.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Demasiados intentos. Espera unos minutos.',
  USER_DISABLED: 'Esta cuenta está desactivada.',
  OPERATION_NOT_ALLOWED: 'Las cuentas con correo aún no están activadas en Firebase.',
  ADMIN_ONLY_OPERATION: 'Por ahora no se aceptan cuentas nuevas.',
};
const mensaje = e => ERRORES[e.codigo] || `No se pudo completar (${e.codigo || e.message}).`;

async function comprobarAdmin() {
  const s = S;
  let admin = false;
  try { await pedirDatos(`admins/${s.uid}`); admin = true; } catch (e) { if (e.estado !== 404 && e.estado !== 403) return; }
  if (S === s && !!s.admin !== admin) { s.admin = admin; guardarSesion(); if (/^#\/(cuenta|ajustes)/.test(location.hash)) router(); }
}

async function entrar(d, correo, nombre) {
  S = { uid: d.localId, correo: (d.email || correo).toLowerCase(), nombre: nombre || d.displayName || (d.email || correo).split('@')[0], refresco: d.refreshToken };
  if (nombre) S.nombreNuevo = true;
  ficha = { t: d.idToken, hasta: Date.now() + (d.expiresIn - 120) * 1000 };
  guardarSesion();
  E = { ...cargarEstado(), ajustes: E.ajustes };
  guardarLocal(); pintarRacha();
  await sincronizar();
  comprobarAdmin();
}
async function salir() {
  const uid = S.uid, guardado = await sincronizar();
  S = null; ficha = { t: '', hasta: 0 }; sinc = { estado: '', hora: 0 }; clearTimeout(reloj);
  guardarSesion();
  if (guardado) localStorage.removeItem(claveDe(uid));               // si no se pudo subir, se conserva para la próxima entrada
  E = { ...cargarEstado(), ajustes: E.ajustes }; pintarRacha();
  return guardado;
}
function avanceInvitado() {
  try { const g = JSON.parse(localStorage.getItem('alef.v1')); return tieneAvance(g) ? { ...estadoInicial(), ...g } : null; } catch { return null; }
}
function sumarAvance(otro) {         // suma un avance (sin cuenta o de un respaldo) al actual
  const o = { ...estadoInicial(), ...otro, desde: E.desde };
  aplicarAvance(unirAvances(paraNube(E), paraNube(o))); pintarRacha(); avisarCambio();
}

/* ---------------- Pantalla de cuenta ---------------- */

function tarjetaCuenta() {           // resumen que aparece en Ajustes
  if (!hayCuentas()) return '';
  return `<div class="card"><h3>Tu cuenta</h3>${S
    ? `<p><b>${esc(S.nombre)}</b><br><span class="muted chico">${esc(S.correo)}</span></p>
       <p class="muted chico" id="sinc">${esc(textoSinc())}</p>
       <a class="btn" href="#/cuenta">Administrar mi cuenta</a>
       ${S.admin ? '<a class="btn" href="#/grupo">Ver el avance del grupo</a>' : ''}`
    : `<p class="muted chico">Con una cuenta, tu avance te sigue en el teléfono, la tableta y la computadora. Es opcional.</p>
       <a class="btn primario" href="#/cuenta">Entrar o crear una cuenta</a>`}</div>`;
}

function vistaCuenta(modo) {
  if (!hayCuentas()) return mostrar('<div class="card"><h2>Cuentas</h2><p class="muted">Las cuentas aún no están disponibles.</p><a class="btn" href="#/">Volver al inicio</a></div>');
  if (S && !S.vencida) return vistaMiCuenta();
  const nueva = modo === 'nueva' && !S;
  mostrar(`<div class="card">
    <h2>${nueva ? 'Crear una cuenta' : 'Entrar a tu cuenta'}</h2>
    ${S?.vencida ? `<p class="nota">${esc(textoSinc())}</p>` : ''}
    <form id="f-cuenta" class="formulario">
      ${nueva ? '<label>Tu nombre<input name="nombre" required maxlength="60" autocomplete="name"></label>' : ''}
      <label>Correo<input name="correo" type="email" required autocomplete="username" autocapitalize="none" value="${esc(S?.correo || '')}"></label>
      <label>Contraseña<input name="clave" type="password" required minlength="6" autocomplete="${nueva ? 'new-password' : 'current-password'}"></label>
      ${nueva ? '<p class="muted chico">Quien administra Alef puede ver tu nombre, tu correo y tu avance: lecciones, puntajes, tarjetas, letras escritas y días de estudio. Nadie puede ver tu contraseña.</p>' : ''}
      <p class="error" id="aviso" role="alert"></p>
      <button class="btn primario">${nueva ? 'Crear mi cuenta' : 'Entrar'}</button>
    </form>
    ${nueva ? '<a class="btn" href="#/cuenta">Ya tengo cuenta</a>'
      : `${S ? '' : '<a class="btn" href="#/cuenta/nueva">Crear una cuenta</a>'}<button class="btn" id="olvido">Olvidé mi contraseña</button>`}
    </div>`);
  const f = $('#f-cuenta'), aviso = $('#aviso'), boton = $('button', f);
  f.onsubmit = async ev => {
    ev.preventDefault();
    const correo = f.correo.value.trim().toLowerCase(), nombre = nueva ? f.nombre.value.trim() : '';
    if (nueva && !nombre) { aviso.textContent = 'Escribe tu nombre.'; return; }
    boton.disabled = true; aviso.textContent = '';
    try {
      const d = await pedirAuth(nueva ? 'signUp' : 'signInWithPassword', { email: correo, password: f.clave.value, returnSecureToken: true });
      await entrar(d, correo, nombre);
      if (location.hash === '#/cuenta') router(); else location.hash = '#/cuenta';
    } catch (e) { aviso.textContent = mensaje(e); boton.disabled = false; }
  };
  const o = $('#olvido');
  if (o) o.onclick = async () => {
    const correo = f.correo.value.trim().toLowerCase();
    if (!correo) { aviso.textContent = 'Escribe primero tu correo y vuelve a tocar «Olvidé mi contraseña».'; f.correo.focus(); return; }
    try { await pedirAuth('sendOobCode', { requestType: 'PASSWORD_RESET', email: correo }); }
    catch (e) { if (e.codigo !== 'EMAIL_NOT_FOUND') { aviso.textContent = mensaje(e); return; } }
    aviso.textContent = 'Si hay una cuenta con ese correo, recibirás un enlace para cambiar la contraseña. Revisa también el correo no deseado.';
  };
}

function vistaMiCuenta() {
  const g = avanceInvitado();
  const nL = g ? Object.values(g.lecciones).filter(l => l.completada).length : 0;
  mostrar(`
    <h2>Hola, ${esc(S.nombre)}</h2>
    ${g ? `<div class="card"><h3>En este dispositivo hay un avance sin cuenta</h3>
      <p>${nL} ${nL === 1 ? 'lección completada' : 'lecciones completadas'} y ${Object.keys(g.tarjetas).length} tarjetas. ¿Es tuyo?</p>
      <button class="btn primario" id="sumar">Sí, sumarlo a mi cuenta</button>
      <a class="btn" href="#/">No, dejarlo aparte</a></div>` : ''}
    <div class="card">
      <p><span class="muted chico">Correo</span><br>${esc(S.correo)}</p>
      <p class="muted chico" id="sinc">${esc(textoSinc())}</p>
      ${S.admin ? '<a class="btn primario" href="#/grupo">Ver el avance del grupo</a>' : ''}
      <button class="btn" id="ahora">Sincronizar ahora</button>
      <button class="btn" id="salir">Cerrar sesión en este dispositivo</button>
    </div>
    <div class="card">
      <h3>Eliminar la cuenta</h3>
      <p class="muted chico">Borra de internet tu cuenta y todo tu avance. No se puede deshacer.</p>
      <form id="f-eliminar" class="formulario">
        <label>Escribe tu contraseña para confirmar<input name="clave" type="password" required autocomplete="current-password"></label>
        <p class="error" id="aviso" role="alert"></p>
        <button class="btn" style="color:var(--mal)">Eliminar mi cuenta y mi avance</button>
      </form>
    </div>`);
  if (g) $('#sumar').onclick = async () => { sumarAvance(g); traerDibujos('alef.v1.dibujos'); traerPlanas('alef.v1.planas'); localStorage.removeItem('alef.v1'); await sincronizar(); router(); };
  $('#ahora').onclick = sincronizar;
  $('#salir').onclick = async ev => {
    ev.target.disabled = true;
    if (!await salir()) alert('No se pudo subir lo último que hiciste. Quedó guardado en este dispositivo y se subirá cuando vuelvas a entrar aquí.');
    location.hash = '#/';
  };
  $('#f-eliminar').onsubmit = async ev => {
    ev.preventDefault();
    const uid = S.uid, clave = ev.target.clave.value;
    try {
      const d = await pedirAuth('signInWithPassword', { email: S.correo, password: clave, returnSecureToken: true });
      ficha = { t: d.idToken, hasta: Date.now() + (d.expiresIn - 120) * 1000 };
      if (enCurso) await enCurso;
      await pedirDatos(`usuarios/${uid}`, { method: 'DELETE' });
      await pedirAuth('delete', { idToken: d.idToken });
    } catch (e) { $('#aviso').textContent = mensaje(e); return; }
    S = null; ficha = { t: '', hasta: 0 }; clearTimeout(reloj); guardarSesion(); localStorage.removeItem(claveDe(uid)); localStorage.removeItem(`${claveDe(uid)}.dibujos`); localStorage.removeItem(`${claveDe(uid)}.planas`);
    E = { ...cargarEstado(), ajustes: E.ajustes }; pintarRacha();
    alert('Tu cuenta y tu avance se eliminaron.'); location.hash = '#/';
  };
}

/* ---------------- Pantalla de administrador ---------------- */

function haceCuanto(ms) {
  if (!ms) return 'sin visitas';
  const dias = Math.round((new Date(hoy() + 'T12:00') - new Date(fecha(new Date(ms)) + 'T12:00')) / 864e5);
  return dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`;
}
async function vistaGrupo() {
  if (!S) { location.hash = '#/cuenta'; return; }
  mostrar('<p class="cargando">Cargando…</p>');
  const cursos = await Promise.all(Object.entries(CURSOS).map(async ([id, c]) => ({ nombre: c.nombre, lecciones: (await todasLasLecciones(id)).filter(l => l.disponible) })));
  const todas = cursos.flatMap(c => c.lecciones);
  const personas = [];
  let pagina = '';
  try {
    do {                             // sin el campo «estado»: aquí solo hace falta el resumen
      const d = await pedirDatos(`usuarios?pageSize=100${['nombre', 'correo', 'visto', 'resumen'].map(c => `&mask.fieldPaths=${c}`).join('')}${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`);
      for (const x of d.documents || []) {
        const f = x.fields || {};
        let r = {}; try { r = JSON.parse(f.resumen?.stringValue || '{}') || {}; } catch { /* resumen dañado */ }
        const notas = Object.fromEntries(todas.filter(l => r.l && l.id in r.l).map(l => [l.id, Math.min(100, Math.max(0, Math.round(+r.l[l.id]) || 0))]));
        const activa = r.r?.ultimo && r.r.ultimo >= sumarDias(hoy(), -1);
        personas.push({ nombre: f.nombre?.stringValue || 'Sin nombre', correo: f.correo?.stringValue || '', visto: +(f.visto?.integerValue || 0), notas, tarjetas: +r.t || 0, racha: activa ? +r.r.dias || 0 : 0 });
      }
      pagina = d.nextPageToken || '';
    } while (pagina);
  } catch (e) {
    return mostrar(`<div class="card"><h2>Avance del grupo</h2><p class="muted">${e.estado === 403 ? 'Esta pantalla es solo para quien administra Alef.' : esc(mensaje(e))}</p><a class="btn" href="#/ajustes">Volver</a></div>`);
  }
  personas.sort((a, b) => b.visto - a.visto);
  mostrar(`<h2>Avance del grupo</h2>
    <p class="muted chico">${personas.length} ${personas.length === 1 ? 'persona' : 'personas'}. Toca un nombre para ver sus puntajes.</p>
    ${personas.map(p => {
      const suyos = cursos.map(c => ({ ...c, hechas: c.lecciones.filter(l => l.id in p.notas) })).filter(c => c.hechas.length);
      const barras = suyos.length ? suyos : [{ ...cursos[0], hechas: [] }];
      return `<details class="card persona"><summary>
          <span class="persona-nombre"><b>${esc(p.nombre)}</b><small>Última visita: ${haceCuanto(p.visto)}</small></span>
          <span class="persona-cuenta">${barras.map(c => `<span><small>${c.nombre}</small> <b>${c.hechas.length}</b> <small>de ${c.lecciones.length}</small></span>`).join('')}</span>
          ${barras.map(c => `<span class="barra"><div style="width:${c.hechas.length / c.lecciones.length * 100}%"></div></span>`).join('')}</summary>
        <p class="chico">${esc(p.correo)}</p>
        <p class="chico">Tarjetas: <b>${p.tarjetas}</b> · Días seguidos: <b>${p.racha}</b></p>
        ${suyos.map(c => {
          const ult = c.hechas.at(-1), prom = Math.round(c.hechas.reduce((x, l) => x + p.notas[l.id], 0) / c.hechas.length);
          return `<h3>${c.nombre}</h3><p class="chico">Promedio: <b>${prom}%</b> · Lección más avanzada: ${ult.n}. ${esc(ult.titulo)}</p>
            <div class="notas">${c.hechas.map(l => `<span class="${p.notas[l.id] < 70 ? 'baja' : ''}" title="${esc(l.titulo)}"><small>${l.n}</small>${p.notas[l.id]}%</span>`).join('')}</div>`;
        }).join('') || '<p class="muted chico">Aún no completa ninguna lección.</p>'}
      </details>`;
    }).join('')}
    <a class="btn" href="#/ajustes">Volver</a>`);
}

/* ---------------- Arranque ---------------- */

function iniciarCuentas() {
  if (!hayCuentas()) return;
  const revisar = () => { if (S && !document.hidden && Date.now() - ultimaVisita > 30e3) { ultimaVisita = Date.now(); sincronizar(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S) sincronizar(); } else revisar(); });
  window.addEventListener('online', () => { if (S) sincronizar(); });
  revisar();
  if (S && !S.vencida) comprobarAdmin();
}
