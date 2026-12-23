'use strict';
/* Alef · «Escribir»: taller de caligrafía con lápiz, dedo o ratón.
   Las letras viven en contenido/<curso>/trazos.json, la revisión en js/trazos.js y las planas en js/planas.js.
   Las estrellas van en E.escritura[curso][letra] y viajan con la cuenta. Los dibujos se quedan en el dispositivo. */

const PASOS_ESCRIBIR = [
  ['mira', 'Mira'], ['repasa', 'Repasa'], ['completa', 'Completa'], ['memoria', 'De memoria'],
];
const RONDAS = 3;                    // veces que se escribe en «Completa», cada vez con menos guía
const MAX_DIBUJOS = 12;              // por letra
const cursoDeLetra = id => id.startsWith('g-') ? 'griego' : 'hebreo';
const GRUPOS = { letras: 'Letras', finales: 'Formas finales', mayusculas: 'Mayúsculas' };
const EXIGENCIAS = [
  ['suave', 'Suave', 'Basta con que la letra se reconozca.'],
  ['normal', 'Normal', 'Pide seguir la forma con algo de cuidado.'],
  ['exigente', 'Exigente', 'Pide un trazo fino, cerca del modelo.'],
];
const nivelEscritura = () => EXIGENCIAS.some(([k]) => k === E.ajustes.exigencia) ? E.ajustes.exigencia : 'suave';
const estrellas = n => `<span class="estrellas" role="img" aria-label="${n} de 3 estrellas">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;

/* ---------------- Avance y dibujos ---------------- */

const avanceLetra = id => E.escritura?.[cursoDeLetra(id)]?.[id] || {};
const letraCompleta = id => PASOS_ESCRIBIR.slice(1).every(([k]) => avanceLetra(id)[k]);
const estrellasLetra = id => letraCompleta(id) ? Math.round(['repasa', 'completa', 'memoria'].reduce((n, k) => n + avanceLetra(id)[k], 0) / 3) : 0;
function anotarLetra(id, paso, n) {
  const c = cursoDeLetra(id), previo = avanceLetra(id);
  E.escritura = { ...E.escritura, [c]: { ...E.escritura?.[c], [id]: { ...previo, [paso]: Math.max(n, previo[paso] || 0), fecha: hoy() } } };
  guardar();
}

const claveDibujos = () => `${claveActual()}.dibujos`;
function leerDibujos() { try { return JSON.parse(localStorage.getItem(claveDibujos())) || {}; } catch { return {}; } }
function guardarDibujo(id, tinta) {
  const d = leerDibujos();
  const breve = tinta.map(t => t.filter((_, i) => i % 3 === 0 || i === t.length - 1).map(p => p.map(Math.round)));
  d[id] = [...(d[id] || []), breve].slice(-MAX_DIBUJOS);
  try { localStorage.setItem(claveDibujos(), JSON.stringify(d)); } catch { /* sin espacio: el avance importa más que el dibujo */ }
}
function traerDibujos(clave) {      // de un avance sin cuenta a la cuenta actual, en este mismo dispositivo
  try {
    const otros = JSON.parse(localStorage.getItem(clave)) || {}, d = leerDibujos();
    for (const [id, v] of Object.entries(otros)) d[id] = [...v, ...(d[id] || [])].slice(-MAX_DIBUJOS);
    localStorage.setItem(claveDibujos(), JSON.stringify(d)); localStorage.removeItem(clave);
  } catch { /* los dibujos son un recuerdo: si no se pueden pasar, el avance sigue igual */ }
}
const borrarDibujos = () => { localStorage.removeItem(claveDibujos()); localStorage.removeItem(clavePlanas()); };

/* ---------------- Dibujo ---------------- */

const color = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

function linea(x, p, ancho, tono, { guiones, hasta = p.length } = {}) {
  x.save();
  x.lineCap = x.lineJoin = 'round'; x.lineWidth = ancho; x.strokeStyle = tono;
  if (guiones) x.setLineDash(guiones);
  x.beginPath();
  for (let i = 0; i < hasta; i++) i ? x.lineTo(p[i][0], p[i][1]) : x.moveTo(p[i][0], p[i][1]);
  x.stroke(); x.restore();
}
/* La tinta cambia de grosor punto a punto. «desde» permite añadir solo lo nuevo mientras se escribe. */
function tintar(x, t, tono, desde = 0) {
  x.strokeStyle = x.fillStyle = tono; x.lineCap = 'round';
  if (t.length === 1) { x.beginPath(); x.arc(t[0][0], t[0][1], t[0][2] / 2, 0, 7); x.fill(); return; }
  const medio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let i = Math.max(1, desde); i < t.length; i++) {
    const a = i > 1 ? medio(t[i - 2], t[i - 1]) : t[0], b = medio(t[i - 1], t[i]);
    x.lineWidth = (t[i - 1][2] + t[i][2]) / 2;
    x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(t[i - 1][0], t[i - 1][1], b[0], b[1]); x.stroke();
  }
}
function rematar(x, t, tono) {       // al levantar el lápiz: la última media curva
  const n = t.length;
  if (n > 1) linea(x, [[(t[n - 2][0] + t[n - 1][0]) / 2, (t[n - 2][1] + t[n - 1][1]) / 2], t[n - 1]], t[n - 1][2], tono);
}
function renglones(x, D, L) {           // L.origen dice si la letra va corrida para que quepa (ל, ק y algunas finales)
  const corre = L.origen[1] - D.base;
  D.renglones.forEach(y => {
    const base = y === D.renglones[D.direccion === 'rtl' ? 1 : 2];
    linea(x, [[20, y + corre], [980, y + corre]], base ? 4 : 2.5, color('--borde'), base ? {} : { guiones: [10, 14] });
  });
}
function inicio(x, p, n, tono) {     // punto de inicio con el número del trazo
  x.save();
  x.fillStyle = tono; x.beginPath(); x.arc(p[0], p[1], 27, 0, 7); x.fill();
  x.fillStyle = color('--tarjeta'); x.font = '700 36px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(n, p[0], p[1] + 2); x.restore();
}
function flecha(x, m, tono) {        // hacia dónde arranca el trazo
  const n = Math.min(m.length - 1, 13), p = m[n], r = Trazos.rumbo(m, n), a = Math.atan2(r[1], r[0]);
  linea(x, m, 9, tono, { hasta: n + 1 });
  x.save(); x.translate(p[0], p[1]); x.rotate(a); x.fillStyle = tono;
  x.beginPath(); x.moveTo(34, 0); x.lineTo(-6, 21); x.lineTo(-6, -21); x.fill(); x.restore();
}
function ajustar(lienzo, alto = 1000) { // nitidez: tantos puntos reales como tenga la pantalla. El ancho siempre mide 1000
  const lado = Math.round(lienzo.clientWidth * Math.min(3, window.devicePixelRatio || 1)), otro = Math.round(lado * alto / 1000);
  if (lado && (lienzo.width !== lado || lienzo.height !== otro)) { lienzo.width = lado; lienzo.height = otro; }
  const x = lienzo.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, lienzo.width, lienzo.height);
  x.scale(lienzo.width / 1000, lienzo.width / 1000);
  return x;
}
function miniatura(lienzo, tinta) {
  const x = ajustar(lienzo), tono = color('--acento');
  tinta.forEach(t => { tintar(x, t, tono); rematar(x, t, tono); });
}

/* ---------------- Papel: recibe el lápiz ----------------
   En cuanto aparece un lápiz, los toques dejan de escribir: así la palma puede apoyarse. */

let usaLapiz = false;

function crearPapel(caja, { alCambiar, alVerLapiz, alto = () => 1000, escala = () => 1 }) {
  const lienzo = $('.tinta', caja);
  let trazos = [], actual = null, dedo = null, tipo = '', activo = true, ultimoLapiz = 0, x = null, marco = null;
  const tono = () => color('--tinta');
  const pintar = () => { x = ajustar(lienzo, alto()); [...trazos, ...(actual ? [actual] : [])].forEach(t => { tintar(x, t, tono()); rematar(x, t, tono()); }); };
  const punto = e => {
    const lapiz = e.pointerType === 'pen';
    return [(e.clientX - marco.left) / marco.width * 1000, (e.clientY - marco.top) / marco.width * 1000,
      Math.max(3, (lapiz ? 14 + 48 * Math.min(1, e.pressure || .3) ** .8 : 38) * escala())];
  };
  const agregar = p => {
    const u = actual[actual.length - 1];
    if (u && Math.hypot(p[0] - u[0], p[1] - u[1]) < (escala() < 1 ? 1.2 : 2)) return;
    if (u) p[2] = u[2] + (p[2] - u[2]) * .35;                        // el grosor cambia poco a poco
    actual.push(p);
  };
  lienzo.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (e.pointerType === 'pen') {
      ultimoLapiz = Date.now();
      if (!usaLapiz) { usaLapiz = true; alVerLapiz(); }
      if (actual && tipo === 'touch') { actual = null; dedo = null; pintar(); }   // la palma llegó antes que el lápiz
    } else if (e.pointerType === 'touch' && usaLapiz) return;
    if (!activo || dedo !== null || e.button !== 0) return;
    dedo = e.pointerId; tipo = e.pointerType; marco = lienzo.getBoundingClientRect(); actual = [];
    try { lienzo.setPointerCapture(dedo); } catch { /* el puntero ya se levantó */ }
    agregar(punto(e)); tintar(x, actual, tono());
  });
  lienzo.addEventListener('pointermove', e => {
    if (e.pointerId !== dedo) return;
    e.preventDefault();
    const desde = actual.length, juntos = e.getCoalescedEvents?.() || [];
    (juntos.length ? juntos : [e]).forEach(q => agregar(punto(q)));
    if (actual.length > desde) tintar(x, actual, tono(), desde);
    if (tipo === 'pen') ultimoLapiz = Date.now();
  });
  const soltar = e => {
    if (e.pointerId !== dedo) return;
    rematar(x, actual, tono());
    trazos.push(actual); actual = null; dedo = null;
    if (tipo === 'pen') ultimoLapiz = Date.now();
    alCambiar(trazos);
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  for (const ev of ['touchstart', 'touchmove', 'contextmenu', 'selectstart']) caja.addEventListener(ev, e => e.preventDefault(), { passive: false });

  pintar();
  return {
    pintar,
    get trazos() { return trazos; },
    ocupado: () => tipo === 'pen' && (dedo !== null || Date.now() - ultimoLapiz < 350),
    limpiar() { trazos = []; actual = null; dedo = null; pintar(); alCambiar(trazos); },
    deshacer() { trazos.pop(); pintar(); alCambiar(trazos); },
    activar(si) { activo = si; },
    poner(t) { trazos = t; actual = null; dedo = null; pintar(); },
  };
}

/* Un toque de la palma mientras se escribe no debe apretar botones ni mover la página. */
function cuidarPalma(taller, papel) {
  let toque = '';
  taller.addEventListener('pointerdown', e => { toque = e.pointerType; }, true);
  taller.addEventListener('click', e => { if (toque === 'touch' && papel.ocupado()) { e.preventDefault(); e.stopPropagation(); } }, true);
  taller.addEventListener('touchmove', e => { if (papel.ocupado()) e.preventDefault(); }, { passive: false });
}
const AVISO_LAPIZ = '<p class="aviso-lapiz muted chico" hidden>Lápiz detectado: la palma no escribe. <button id="con-dedo">Usar el dedo</button></p>';
function avisarLapiz() {
  const aviso = $('.aviso-lapiz'), ver = () => { aviso.hidden = !usaLapiz; };
  $('#con-dedo').onclick = () => { usaLapiz = false; ver(); };
  ver();
  return ver;
}

/* ---------------- Portada: letras y cuaderno ---------------- */

const botonesCurso = () => `<div class="cursos" role="group" aria-label="Curso">${Object.entries(CURSOS).map(([k, c]) =>
  `<button data-curso="${k}" aria-pressed="${k === cursoActual()}">${original(c.letra)} ${c.nombre}</button>`).join('')}</div>`;
const activarCurso = () => $$('[data-curso]').forEach(b => b.onclick = () => { elegirCurso(b.dataset.curso); router(); });

function sugerencias(D) {            // letras ya escritas que conviene volver a ver: las flojas y las más antiguas
  const dias = id => Math.round((new Date(hoy()) - new Date(avanceLetra(id).fecha || hoy())) / 864e5);
  return D.letras.filter(l => letraCompleta(l.id) && dias(l.id) > 0 && (estrellasLetra(l.id) < 3 || dias(l.id) > 14))
    .sort((a, b) => dias(b.id) - 7 * estrellasLetra(b.id) - dias(a.id) + 7 * estrellasLetra(a.id)).slice(0, 3);
}

async function vistaEscribir(id) {
  if (id === 'planas') return vistaPlanas();
  if (id === 'cuaderno') return vistaCuaderno();
  if (id?.startsWith('plana:')) return vistaPlana(...id.split(':').slice(1));
  if (id) return vistaLetra(id);
  const D = await cargarJSON('trazos.json');
  const sigue = D.letras.find(l => !letraCompleta(l.id)), repasar = sugerencias(D), hechas = D.letras.filter(l => letraCompleta(l.id)).length;
  const ficha = l => {
    const hechos = PASOS_ESCRIBIR.slice(1).filter(([k]) => avanceLetra(l.id)[k]).length;
    return `<a class="card" href="#/escribir/${l.id}" dir="ltr">${original(l.letra)}<b>${esc(l.nombre.replace(/ (mayúscula|final)$/, ''))}</b>
      ${letraCompleta(l.id) ? estrellas(estrellasLetra(l.id)) : `<small class="muted">${hechos ? `${hechos} de 3` : '&nbsp;'}</small>`}</a>`;
  };
  mostrar(`
    ${botonesCurso()}
    <h2>${esc(D.titulo)} <span class="en-prueba">En prueba</span></h2>
    <p class="muted">${esc(D.intro)} Usa el Apple Pencil, el dedo o el ratón.</p>
    ${sigue ? `<a class="btn primario" href="#/escribir/${sigue.id}">${hechas || avanceLetra(sigue.id).fecha ? 'Seguir con' : 'Empezar con'} ${esc(sigue.nombre)}</a>` : ''}
    <div class="accesos">
      <a class="card" href="#/escribir/planas"><b>Planas</b><small class="muted">Llena hojas con la misma letra</small></a>
      <a class="card" href="#/escribir/cuaderno"><b>Mi cuaderno</b><small class="muted">Lo que has escrito</small></a>
    </div>
    <div class="card exigencia"><b>Nivel de exigencia</b>
      <div role="group" aria-label="Nivel de exigencia">${EXIGENCIAS.map(([k, n]) => `<button data-nivel="${k}">${n}</button>`).join('')}</div>
      <p class="muted chico" id="que-pide" aria-live="polite"></p></div>
    ${repasar.length ? `<p class="repasar-letras">Te conviene repasar: ${repasar.map(l => `<a href="#/escribir/${l.id}">${original(l.letra)} ${esc(l.nombre)}</a>`).join(' ')}</p>` : ''}
    ${Object.entries(GRUPOS).map(([g, titulo]) => {
      const ls = D.letras.filter(l => l.grupo === g);
      return ls.length ? `<h3>${cursoActual() === 'griego' && g === 'letras' ? 'Minúsculas' : cursoActual() === 'griego' && g === 'finales' ? 'Forma final' : titulo}</h3>
        <div class="letras-escribir" dir="${D.direccion}">${ls.map(ficha).join('')}</div>` : '';
    }).join('')}`);
  activarCurso();
  const marcar = () => {
    $$('[data-nivel]').forEach(b => b.setAttribute('aria-pressed', b.dataset.nivel === nivelEscritura()));
    $('#que-pide').textContent = EXIGENCIAS.find(([k]) => k === nivelEscritura())[2];
  };
  $$('[data-nivel]').forEach(b => b.onclick = () => { E.ajustes.exigencia = b.dataset.nivel; guardar(); marcar(); });
  marcar();
}

async function vistaCuaderno() {
  const D = await cargarJSON('trazos.json');
  const dibujos = leerDibujos(), con = D.letras.filter(l => dibujos[l.id]?.length);
  mostrar(`
    <div class="leccion-top"><a href="#/escribir" class="cerrar" aria-label="Volver">✕</a><h2>Mi cuaderno</h2></div>
    ${botonesCurso()}
    <div id="mis-planas"></div>
    <h3>Letras</h3>
    ${con.length ? `<div class="card cuaderno" dir="${D.direccion}">${con.map(l => `
      <div class="renglon"><a class="muestra" href="#/escribir/${l.id}" aria-label="${esc(l.nombre)}">${original(l.letra)}</a>${
        Array.from({ length: MAX_DIBUJOS }, (_, k) => dibujos[l.id][k] ? `<canvas data-letra="${l.id}" data-k="${k}" role="img" aria-label="${esc(l.nombre)} escrita por ti"></canvas>` : '<span class="hueco"></span>').join('')}</div>`).join('')}
    </div>` : '<p class="muted">Aquí aparecerán las letras que vayas escribiendo.</p>'}
    <p class="muted chico">De cada letra quedan las últimas ${MAX_DIBUJOS}. Los dibujos y las planas se guardan solo en este dispositivo${S ? '; tus estrellas, también en tu cuenta' : ''}.</p>`);
  activarCurso();
  $$('.cuaderno canvas').forEach(c => miniatura(c, dibujos[c.dataset.letra][+c.dataset.k]));
  await mostrarHojas($('#mis-planas'), D);
}

/* ---------------- Práctica de una letra ---------------- */

async function vistaLetra(id) {
  elegirCurso(cursoDeLetra(id));
  const D = await cargarJSON('trazos.json');
  const L = D.letras.find(l => l.id === id);
  if (!L) throw new Error('Esta letra todavía no está disponible.');
  const modelos = L.trazos.map(t => Trazos.modelo(t.puntos));
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paso = 'mira', ronda = 0, notas = [], revision = null, animacion = 0;

  mostrar(`
    <div class="leccion-top">
      <a href="#/escribir" class="cerrar" aria-label="Salir">✕</a>
      <div class="pasos-escribir">${PASOS_ESCRIBIR.map(([k, n], i) => `<button data-paso="${k}"><span>${i + 1}</span> ${n}<em></em></button>`).join('')}</div>
    </div>
    <div class="taller">
      <div class="panel card"><div id="guia" aria-live="polite"></div><div id="botones"></div></div>
      <div class="papel"><canvas class="guia-letra"></canvas><canvas class="tinta" aria-label="Papel para escribir la letra"></canvas></div>
      ${AVISO_LAPIZ}
    </div>`);
  const taller = $('.taller'), fondo = $('.guia-letra'), guia = $('#guia'), botones = $('#botones'), verAviso = avisarLapiz();
  const papel = crearPapel($('.papel'), {
    alVerLapiz: verAviso,
    alCambiar: t => {
      const b = $('#listo'); if (b) b.disabled = !t.length;
      $$('.con-tinta').forEach(x => { x.disabled = !t.length; });
      if (paso === 'repasa' && !revision) pintarFondo();
    },
  });
  cuidarPalma(taller, papel);

  const gris = () => color('--letra-guia');
  function pintarFondo() {
    const x = ajustar(fondo);
    renglones(x, D, L);
    if (paso === 'mira') return;
    if (paso === 'repasa') {
      modelos.forEach(m => linea(x, m, 84, gris()));
      modelos.forEach(m => linea(x, m, 4, color('--suave'), { guiones: [3, 16] }));
      if (!revision) {
        const k = Trazos.siguiente(papel.trazos, L);
        modelos.forEach((m, i) => { if (i !== k) inicio(x, m[0], i + 1, color('--suave')); });
        if (k >= 0) { flecha(x, modelos[k], color('--oro')); inicio(x, modelos[k][0], k + 1, color('--oro')); }
      }
    } else if (paso === 'completa') {
      if (ronda === 0) modelos.forEach(m => linea(x, m, 60, gris()));
      if (ronda === 1) modelos.forEach(m => linea(x, m, 16, gris(), { guiones: [1, 44] }));
      if (!revision) modelos.forEach((m, i) => inicio(x, m[0], i + 1, color('--oro')));
    }
    if (revision && (paso === 'memoria' || !revision.aprobado)) encimar(x);
  }
  function encimar(x) {              // el modelo sobre lo escrito; de memoria se ajusta al tamaño y lugar de la persona
    let ms = modelos;
    if (paso === 'memoria' && revision.aprobado) {
      const u = Trazos.caja(papel.trazos.flat()), m = Trazos.caja(modelos.flat());
      const k = Math.max(u.w, u.h) / Math.max(m.w, m.h);
      ms = modelos.map(t => t.map(p => [u.cx + (p[0] - m.cx) * k, u.cy + (p[1] - m.cy) * k]));
    }
    ms.forEach(m => linea(x, m, 70, color('--modelo')));
  }

  /* 1 · Mira */
  function animar() {
    const yo = ++animacion, tono = color('--acento');
    const cuadro = (k, n) => {
      const x = ajustar(fondo);
      renglones(x, D, L);
      modelos.forEach(m => linea(x, m, 84, gris()));
      modelos.forEach((m, i) => { if (i < k) linea(x, m, 40, tono); });
      if (k < modelos.length && n > 1) linea(x, modelos[k], 40, tono, { hasta: n });
      modelos.forEach((m, i) => { if (i <= k) inicio(x, m[0], i + 1, color('--oro')); });
    };
    if (quieto) return cuadro(modelos.length, 0);
    let k = 0, n = 0, antes = 0, espera = 450;
    const avanzar = t => {
      if (yo !== animacion || !fondo.isConnected) return;
      const dt = Math.min(50, antes ? t - antes : 0); antes = t;
      if (espera > 0) espera -= dt;
      else { n += dt * .036; if (n >= modelos[k].length) { k++; n = 0; espera = 380; } }
      cuadro(k, n | 0);
      if (k < modelos.length) requestAnimationFrame(avanzar);
    };
    requestAnimationFrame(avanzar);
  }

  /* Texto y botones de cada paso */
  const textos = {
    mira: () => `<h2>${esc(L.nombre)} ${botonAudio(L.letra, L.audio)}</h2>
      <p class="impresa">${original(L.letra)}<small class="muted">Así se ve impresa</small></p>
      <p>${esc(L.sonido)}.</p><p class="nota">${esc(L.consejo)}</p>
      <p class="chico"><a href="#/escribir/plana:${id}">Practicar en una plana</a></p>`,
    repasa: () => `<h2>Repasa la letra gris</h2><p>Empieza en el punto dorado y sigue la flecha.</p>`,
    completa: () => `<h2>Completa</h2><p>${['La guía se ve menos. Escribe la letra encima.', 'Ahora solo quedan unos puntos.', 'Solo te queda el comienzo. ¡Tú puedes!'][ronda]}</p>
      <p class="rondas" aria-label="Vez ${ronda + 1} de ${RONDAS}">${Array.from({ length: RONDAS }, (_, i) => `<i class="${i < ronda ? 'hecha' : i === ronda ? 'esta' : ''}"></i>`).join('')}</p>`,
    memoria: () => `<h2>De memoria</h2><p>Escribe esta letra:</p>
      <p class="dictado"><b>${esc(L.nombre)}</b> ${botonAudio(L.nombre, L.audio)}<br>${esc(L.sonido)}</p>`,
  };
  function pintarPasos() {
    $$('.pasos-escribir button').forEach(b => {
      const k = b.dataset.paso, n = avanceLetra(id)[k] || 0;
      b.setAttribute('aria-current', k === paso ? 'step' : 'false');
      $('em', b).textContent = '★'.repeat(n);
    });
  }
  function preparar(p, r = 0) {      // empieza un paso (o una ronda) con el papel limpio
    if (p !== paso || r === 0) notas = [];
    paso = p; ronda = r; revision = null; animacion++;
    taller.dataset.paso = p;
    guia.innerHTML = textos[p]();
    botones.innerHTML = p === 'mira'
      ? '<button class="btn primario" id="seguir">Ahora yo</button><button class="btn" id="ver-otra">Ver otra vez</button>'
      : `<button class="btn primario" id="listo" disabled>Listo</button>
         <div class="fila-botones"><button class="btn con-tinta" id="deshacer" disabled>Deshacer</button><button class="btn con-tinta" id="limpiar" disabled>Borrar</button></div>`;
    envolverOriginal(guia);
    papel.activar(p !== 'mira'); papel.limpiar(); pintarFondo(); pintarPasos();
    if (p === 'mira') { $('#seguir').onclick = () => preparar('repasa'); $('#ver-otra').onclick = animar; animar(); }
    else { $('#listo').onclick = revisar; $('#deshacer').onclick = papel.deshacer; $('#limpiar').onclick = papel.limpiar; }
  }

  function revisar() {
    const r = revision = Trazos.evaluar(papel.trazos, L, { memoria: paso === 'memoria', nivel: nivelEscritura(), otras: D.letras.filter(l => l.grupo === L.grupo) });
    papel.activar(false);
    if (r.aprobado) {
      guardarDibujo(id, papel.trazos);
      if (paso === 'completa') {
        notas[ronda] = r.estrellas;
        if (ronda === RONDAS - 1) anotarLetra(id, paso, Math.max(1, Math.round(notas.reduce((a, b) => a + b, 0) / RONDAS)));
      } else anotarLetra(id, paso, r.estrellas);
      if (paso === 'memoria') marcarRacha();
    }
    pintarFondo(); pintarPasos();
    guia.innerHTML = `<div class="resultado ${r.aprobado ? 'bien' : ''}">
      ${r.aprobado ? estrellas(r.estrellas) : ''}
      <h2>${r.aprobado ? ['', '¡Se reconoce!', '¡Muy bien!', '¡Excelente!'][r.estrellas] : 'Casi. Vamos otra vez'}</h2>
      ${r.mensajes.slice(0, r.aprobado ? 1 : 2).map(m => `<p>${esc(m)}</p>`).join('')}
      ${paso === 'memoria' || !r.aprobado ? '<p class="muted chico">En dorado ves el modelo.</p>' : ''}</div>`;
    const seguir = paso === 'repasa' ? () => preparar('completa')
      : paso === 'completa' ? () => ronda < RONDAS - 1 ? preparar('completa', ronda + 1) : preparar('memoria')
      : terminar;
    botones.innerHTML = r.aprobado
      ? '<button class="btn primario" id="seguir">Seguir</button><button class="btn" id="otra">Otra vez</button>'
      : '<button class="btn primario" id="otra">Otra vez</button><button class="btn" id="mirar">Ver cómo se escribe</button>'
        + (nivelEscritura() === 'suave' ? '' : '<button class="btn" id="mas-suave">Revisar con nivel suave</button>');
    if (r.aprobado) $('#seguir').onclick = seguir; else $('#mirar').onclick = () => preparar('mira');
    $('#otra').onclick = () => preparar(paso, ronda);
    const s = $('#mas-suave'); if (s) s.onclick = () => { E.ajustes.exigencia = 'suave'; guardar(); revisar(); };
  }

  function terminar() {
    const P = L.palabra, i = D.letras.indexOf(L), sig = D.letras[i + 1];
const palabra = () => {             // se marca la letra: la primera, o la última en las formas finales
      const t = P.he.normalize('NFC'), final = L.grupo === 'finales';
      const m = t.match(final ? /.[\u0300-\u036f\u0591-\u05c7]*$/u : /^.[\u0300-\u036f\u0591-\u05c7]*/u)[0], resto = final ? t.slice(0, -m.length) : t.slice(m.length);
      return `<span class="etiqueta">Una palabra que ${final ? 'termina' : 'empieza'} así</span>
        <span class="he ${cursoActual() === 'griego' ? 'gr ' : ''}grande" lang="${cursoActual() === 'griego' ? 'grc' : 'he'}">${final ? esc(resto) : ''}<b>${esc(m)}</b>${final ? '' : esc(resto)}</span>`;
    };
    const mia = papel.trazos;
    mostrar(`<div class="card final final-letra">
      <span class="etiqueta">Letra escrita de memoria</span>
      <div class="mia"><canvas role="img" aria-label="${esc(L.nombre)} escrita por ti"></canvas></div>
      <h2>${esc(L.nombre)} ${botonAudio(L.letra, L.audio)}</h2>
      <p class="muted">${esc(L.sonido)}</p>
      ${letraCompleta(id) ? `<p>${estrellas(estrellasLetra(id))}</p>` : ''}
      ${P ? `<div class="palabra-letra">
        ${palabra()}
        <p>${botonAudio(P.he, P.audio)} <span class="tr">${esc(P.tr)}</span> · <b>${esc(P.es)}</b></p>
        ${P.cita ? `<p>«${esc(P.cita)}»<br><span class="ejemplo-ref">${esc(P.ref)}</span></p>` : ''}
        <a class="chico" href="#/leccion/${P.leccion}">Ver en la lección ${+P.leccion.slice(1)}</a>
      </div>` : ''}
      ${L.historia ? `<div class="nota dato"><b>Dato histórico sobre el dibujo</b><br>${esc(L.historia)} No es el significado de las palabras que llevan esta letra.</div>` : ''}
      ${sig ? `<a class="btn primario" href="#/escribir/${sig.id}">Siguiente letra: ${esc(sig.nombre)}</a>` : ''}
      <a class="btn" href="#/escribir/plana:${id}">Practicar en una plana</a>
      <a class="btn ${sig ? '' : 'primario'}" href="#/escribir">Ver todas las letras</a>
    </div>`);
    window.scrollTo(0, 0);
    miniatura($('.mia canvas'), mia);
  }

  $$('.pasos-escribir button').forEach(b => b.onclick = () => preparar(b.dataset.paso));
  preparar('mira');
  const repintar = () => { if (!fondo.isConnected) return; papel.pintar(); if (paso === 'mira') animar(); else pintarFondo(); };
  let lado = fondo.clientWidth;
  const mira = new ResizeObserver(() => {
    if (!fondo.isConnected) return mira.disconnect();
    if (fondo.clientWidth !== lado) { lado = fondo.clientWidth; repintar(); }
  });
  mira.observe(fondo);
}
