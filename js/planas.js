'use strict';
/* Alef · planas: hojas para repetir una letra, un trazo, dos letras parecidas, una vocal o una palabra.
   Son optativas y no ponen nota al avance. La hoja mide 1000 de ancho; su alto se fija al crearla, según la pantalla,
   y después solo cambia de tamaño. Se guardan en el dispositivo: las últimas de cada práctica. */

const TAMANOS = { grande: ['Grande', .42], mediana: ['Mediana', .28], pequena: ['Pequeña', .19] };
const MAX_HOJAS = 3;                 // por práctica
const LIMITE_HOJAS = 2e6;            // caracteres en total; al pasarlo se van las hojas más antiguas
const clavePlanas = () => `${claveActual()}.planas`;

/* ---------------- Guardado: { práctica: [{ t: tamaño, a: alto, f: fecha, z: trazos }] } ---------------- */

let pendiente = null;                // lo escrito en el último medio segundo, aún sin guardar
const guardarPendiente = () => { const g = pendiente; pendiente = null; g?.(); };
addEventListener('pagehide', guardarPendiente);
function leerPlanas() { guardarPendiente(); try { return JSON.parse(localStorage.getItem(clavePlanas())) || {}; } catch { return {}; } }
function escribirPlanas(P) {
  for (;;) {
    const t = JSON.stringify(P);
    if (t.length < LIMITE_HOJAS) try { localStorage.setItem(clavePlanas(), t); return true; } catch { /* sin espacio: se quita la más antigua */ }
    const viejas = Object.entries(P).flatMap(([id, h]) => h.map(x => ({ id, x }))).sort((a, b) => a.x.f < b.x.f ? -1 : 1);
    if (viejas.length < 2) return false;
    P[viejas[0].id] = P[viejas[0].id].filter(x => x !== viejas[0].x);
    if (!P[viejas[0].id].length) delete P[viejas[0].id];
  }
}
function guardarHoja(id, hoja, trazos) {
  const P = leerPlanas(), otras = (P[id] || []).filter(h => h.f !== hoja.f);
  const z = trazos.map(t => t.filter((_, i) => i % 2 === 0 || i === t.length - 1).map(p => p.map(v => Math.round(v * 10) / 10)));
  P[id] = [...otras, ...(z.length ? [{ ...hoja, z }] : [])].sort((a, b) => a.f < b.f ? -1 : 1).slice(-MAX_HOJAS);
  if (!P[id].length) delete P[id];
  return escribirPlanas(P);
}
function traerPlanas(clave) {
  try {
    const otras = JSON.parse(localStorage.getItem(clave)); if (!otras) return;
    const P = leerPlanas();
    for (const [id, v] of Object.entries(otras)) P[id] = [...v, ...(P[id] || [])].slice(-MAX_HOJAS);
    if (escribirPlanas(P)) localStorage.removeItem(clave);
  } catch { /* igual que los dibujos: el avance no depende de esto */ }
}

/* ---------------- Qué se practica ----------------
   Cada práctica es una lista de modelos que se alternan. Un modelo con trazos se puede revisar; uno con texto solo se calca. */

async function practica(id) {
  const D = await cargarJSON('trazos.json'), pre = id.slice(0, 2), resto = id.slice(2);
  const letra = i => D.letras.find(l => l.id === i);
  if (resto.startsWith('ej-')) { const e = D.ejercicios.find(x => x.id === id); return e && { D, titulo: e.nombre, consejo: e.consejo, items: [e] }; }
  if (resto.startsWith('par-')) {
    const p = D.pares[+resto.slice(4)]?.map(letra);
    return p && { D, titulo: p.map(l => l.nombre).join(' y '), consejo: 'Se parecen: escríbelas una tras otra y fíjate en qué cambian.', items: p };
  }
  if (resto.startsWith('voc-')) {
    const v = (await vocalesDe())[+resto.slice(4)];
    return v && { D, titulo: v.nombre, consejo: [v.sonido || v.uso].join(''), items: [{ texto: v.he }], audio: v.he };
  }
  if (resto.startsWith('pal-')) {
    const l = letra(pre + resto.slice(4)), p = l?.palabra;
    return p && { D, titulo: `${p.tr} · ${p.es}`, consejo: 'Calca y luego copia la palabra completa.', items: [{ texto: p.he }], audio: p.audio || p.he };
  }
  const l = letra(id);
  return l && { D, titulo: l.nombre, consejo: l.consejo, items: [l], audio: l.audio, letra: l };
}
async function vocalesDe() {         // en griego, los diptongos de dos letras y los signos que van sobre una vocal
  const A = await cargarJSON('alfabeto.json');
  return cursoActual() === 'hebreo' ? A.vocales : [...A.vocales.filter(v => !v.he.includes(' ')), ...A.signos.filter(v => /^[ἀἁάὰᾶϊ]$/.test(v.he.normalize('NFC')))];
}

/* ---------------- Cuadrícula de la hoja ---------------- */

function cuadricula(P, tam, alto) {
  const { D, items } = P, x = document.createElement('canvas').getContext('2d');
  x.font = `400 ${D.fuente.tam}px "${D.fuente.familia}"`;
  const v = items.map(l => {
    if (l.texto) { const m = x.measureText(l.texto); return { ancho: m.width + 160, y0: D.base - m.actualBoundingBoxAscent - 60, y1: D.base + m.actualBoundingBoxDescent + 60 }; }
    const corre = l.origen ? l.origen[1] - D.base : 0;
    const modelos = l.trazos.map(t => Trazos.modelo(t.puntos).map(([a, b]) => [a, b - corre])), c = Trazos.caja(modelos.flat());
    return { modelos, corre, medio: c.cx, ancho: Math.max(430, c.w + 190), y0: c.y0 - 70, y1: c.y1 + 70 };
  });
  const base = D.renglones[D.direccion === 'rtl' ? 1 : 2], techo = D.renglones[D.direccion === 'rtl' ? 0 : 1];
  const ancho = Math.max(...v.map(m => m.ancho)), y0 = Math.min(techo - 70, ...v.map(m => m.y0)), y1 = Math.max(base + 80, ...v.map(m => m.y1));
  const k = Math.min(TAMANOS[tam][1], 960 / ancho), columnas = Math.max(1, Math.floor(960 / (ancho * k)));
  const cw = 960 / columnas, ch = (y1 - y0) * k, filas = Math.max(1, Math.floor((alto - 16) / ch)), aire = (alto - filas * ch) / 2;
  const centro = c => D.direccion === 'rtl' ? 980 - cw * (c + .5) : 20 + cw * (c + .5);
  return {
    k, columnas, filas, cw, ch, v, base, techo, centro,
    cima: f => aire + f * ch,
    poner: (f, c, medio) => ([a, b, g]) => [centro(c) + (a - medio) * k, aire + f * ch + (b - y0) * k, g],
    quitar: (f, c, m) => ([a, b]) => [(a - centro(c)) / k + m.medio, (b - aire - f * ch) / k + y0 + m.corre],
    celda: (a, b) => {
      const f = Math.floor((b - aire) / ch), n = Math.floor((a - 20) / cw), c = D.direccion === 'rtl' ? columnas - 1 - n : n;
      return [Math.min(filas - 1, Math.max(0, f)), Math.min(columnas - 1, Math.max(0, c))];
    },
  };
}

function fondoHoja(x, P, q, conInicio = true) {
  const { D, items } = P, gris = color('--letra-guia');
  for (let f = 0; f < q.filas; f++) {
    for (const y of [q.techo, q.base]) {
      const [, b] = q.poner(f, 0, 0)([0, y]);
      linea(x, [[14, b], [986, b]], y === q.base ? 2.4 : 1.4, color('--borde'), y === q.base ? {} : { guiones: [6, 8] });
    }
    for (let c = 0; c < q.columnas; c++) {
      const i = c % items.length, m = q.v[i], muestra = f < 2 || c < items.length;   // dos filas para calcar; después, solo la muestra
      if (!m.modelos) {
        if (f > 1 && (!muestra || q.columnas === 1)) continue;   // una palabra que ocupa la fila se copia sin guía debajo
        x.save(); x.globalAlpha = f === 1 ? .5 : 1; x.fillStyle = gris; x.textAlign = 'center'; x.direction = D.direccion;
        x.font = `400 ${D.fuente.tam * q.k}px "${D.fuente.familia}"`;
        x.fillText(items[i].texto, q.centro(c), q.poner(f, c, 0)([0, D.base])[1]); x.restore();
        continue;
      }
      const ms = m.modelos.map(t => t.map(q.poner(f, c, m.medio)));
      if (muestra) ms.forEach(t => linea(x, t, (f === 1 && c >= items.length ? 14 : 64) * q.k, gris, f === 1 && c >= items.length ? { guiones: [1, 34 * q.k] } : {}));
      if (conInicio && f < 3) ms.forEach(t => { x.fillStyle = color('--oro'); x.beginPath(); x.arc(t[0][0], t[0][1], Math.max(3, 13 * q.k), 0, 7); x.fill(); });
    }
  }
}

/* ---------------- Lista de planas ---------------- */

async function vistaPlanas() {
  const D = await cargarJSON('trazos.json'), pre = cursoActual() === 'griego' ? 'g-' : 'h-', vocales = await vocalesDe();
  const letra = i => D.letras.find(l => l.id === i);
  const enlace = (id, html, clase = '') => `<a class="card ${clase}" dir="ltr" href="#/escribir/plana:${id}">${html}</a>`;
  const vistas = new Set();
  const seccion = (t, nota, cuerpo, clase, abierta) => `<details class="card seccion-planas" ${abierta ? 'open' : ''}><summary><b>${t}</b> <small class="muted">${nota}</small></summary><div class="planas ${clase}" dir="${D.direccion}">${cuerpo}</div></details>`;
  mostrar(`
    <div class="leccion-top"><a href="#/escribir" class="cerrar" aria-label="Volver">✕</a><h2>Planas</h2></div>
    ${botonesCurso()}
    <p class="muted">Hojas para repetir con calma, como en los cuadernos de caligrafía. Son optativas y no cambian tus estrellas.</p>
    ${seccion('Letras', 'una hoja para cada una', D.letras.map(l => enlace(l.id, `${original(l.letra)}<small class="muted">${esc(l.nombre.replace(' mayúscula', ''))}</small>`)).join(''), '', true)}
    ${seccion('Trazos básicos', 'para soltar la mano', D.ejercicios.map(e => enlace(e.id, `<canvas data-ej="${e.id}"></canvas><small>${esc(e.nombre)}</small>`)).join(''), '')}
    ${seccion('Letras parecidas', 'de dos en dos', D.pares.map((p, i) => enlace(`${pre}par-${i}`, `${original(p.map(x => letra(x).letra).join(' '))}<small class="muted">${esc(p.map(x => letra(x).nombre.replace(' mayúscula', '')).join(' y '))}</small>`)).join(''), 'anchas')}
    ${seccion(cursoActual() === 'griego' ? 'Diptongos y signos' : 'Vocales', 'para calcar y copiar', vocales.map((v, i) => enlace(`${pre}voc-${i}`, `${original(v.he)}<small class="muted">${esc(v.nombre)}</small>`)).join(''), 'anchas')}
    ${seccion('Palabras', 'de tus lecciones', D.letras.filter(l => l.palabra && !vistas.has(l.palabra.he) && vistas.add(l.palabra.he)).map(l => enlace(`${pre}pal-${l.id.slice(2)}`, `${original(l.palabra.he)}<small class="muted">${esc(l.palabra.es)}</small>`)).join(''), 'anchas')}`);
  activarCurso();
  const pintar = () => $$('[data-ej]').forEach(c => {
    if (!c.clientWidth) return;
    const x = ajustar(c), m = Trazos.modelo(D.ejercicios.find(e => e.id === c.dataset.ej).trazos[0].puntos);
    linea(x, m, 60, color('--acento'));
  });
  $$('.seccion-planas').forEach(d => d.addEventListener('toggle', pintar));
  pintar();
}

async function mostrarHojas(caja, D) { // miniaturas del cuaderno
  const pre = cursoActual() === 'griego' ? 'g-' : 'h-';
  const hojas = Object.entries(leerPlanas()).filter(([id]) => id.startsWith(pre)).flatMap(([id, h]) => h.map(x => ({ id, x }))).sort((a, b) => a.x.f > b.x.f ? -1 : 1);
  if (!hojas.length) return;
  await document.fonts.load(`400 40px "${D.fuente.familia}"`, D.letras[0].letra);
  const listas = [];
  for (const h of hojas) { const P = await practica(h.id); if (P) listas.push({ ...h, P }); }
  if (!caja.isConnected) return;
  caja.innerHTML = `<h3>Planas</h3><div class="hojas">${listas.map((h, i) => `<a class="card" href="#/escribir/plana:${h.id}:${h.x.f}"><canvas data-i="${i}" style="aspect-ratio:1000/${h.x.a}"></canvas><small>${esc(h.P.titulo)}</small></a>`).join('')}</div>`;
  $$('canvas', caja).forEach(c => {
    const h = listas[+c.dataset.i], x = ajustar(c, h.x.a);
    fondoHoja(x, h.P, cuadricula(h.P, h.x.t, h.x.a), false);
    h.x.z.forEach(t => { tintar(x, t, color('--tinta')); rematar(x, t, color('--tinta')); });
  });
}

/* ---------------- Una hoja ---------------- */

async function vistaPlana(id, cual) {
  elegirCurso(cursoDeLetra(id));
  const P = await practica(id);
  if (!P) throw new Error('Esta plana no está disponible.');
  const { D } = P;
  await document.fonts.load(`400 40px "${D.fuente.familia}"`, D.letras[0].letra);
  const revisable = P.items.every(i => i.trazos);
  mostrar(`
    <div class="taller hoja-taller">
      <div class="barra-plana">
        <a href="#/escribir/planas" class="cerrar" aria-label="Volver a las planas">✕</a>
        <h2>${esc(P.titulo)} ${P.audio ? botonAudio(P.audio) : ''}</h2>
        <label class="chico">Tamaño <select id="tam">${Object.entries(TAMANOS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <div class="acciones">
          <button class="btn" id="deshacer">Deshacer</button><button class="btn" id="limpiar">Borrar</button>
          <button class="btn" id="nueva">Hoja nueva</button>${revisable ? '<button class="btn primario" id="revisar">Revisar</button>' : ''}
        </div>
      </div>
      <p class="dice-plana" id="dice" aria-live="polite"></p>
      <div class="papel hoja"><canvas class="guia-letra"></canvas><canvas class="tinta" aria-label="Hoja para escribir"></canvas></div>
      ${AVISO_LAPIZ}
    </div>`);
  const caja = $('.hoja'), fondo = $('.guia-letra', caja), dice = $('#dice'), tam = $('#tam');
  let hoja, q, reloj, notas = [], racha = false;
  const sitio = () => ({ w: caja.parentElement.clientWidth, h: Math.max(320, innerHeight - caja.getBoundingClientRect().top - scrollY - 58) });
  const crear = t => { const s = sitio(); return { t, a: Math.round(Math.min(1500, Math.max(520, 1000 * s.h / s.w))), f: Date.now() }; };
  const medir = () => { const s = sitio(), w = Math.min(s.w, s.h * 1000 / hoja.a); caja.style.width = `${w}px`; caja.style.height = `${w * hoja.a / 1000}px`; };
  const papel = crearPapel(caja, {
    alVerLapiz: () => verAviso(), alto: () => hoja?.a || 1000, escala: () => q ? Math.min(1, q.k * 1.15) : 1,
    alCambiar: t => {
      if (!hoja) return;
      if (notas.length) { notas = []; pintarFondo(); }
      botones(); clearTimeout(reloj); pendiente = guardarYa; reloj = setTimeout(guardarPendiente, 500);
      if (!racha && t.length >= 8) { racha = true; marcarRacha(); }
    },
  });
  const verAviso = avisarLapiz();
  cuidarPalma($('.taller'), papel);

  function guardarYa() {
    clearTimeout(reloj);
    if (!guardarHoja(id, hoja, papel.trazos)) dice.textContent = 'No queda espacio para guardar esta hoja en el dispositivo. Puedes seguir escribiendo.';
  }
  function botones() { const n = papel.trazos.length; for (const b of ['#deshacer', '#limpiar', '#nueva', '#revisar']) { const x = $(b); if (x) x.disabled = !n; } }
  function pintarFondo() {
    const x = ajustar(fondo, hoja.a);
    fondoHoja(x, P, q);
    const mejor = notas.reduce((a, b) => b.r.nota > (a?.r.nota ?? 0) ? b : a, null);
    for (const { f, c, r } of notas) if (r.aprobado) {
      x.fillStyle = color('--oro'); x.font = `${Math.max(12, 15 + 20 * q.k)}px system-ui, sans-serif`; x.textAlign = 'center';
      x.fillText('★'.repeat(r.estrellas), q.centro(c), q.cima(f) + q.ch - 3);
      if (notas.find(n => n === mejor)?.f === f && mejor.c === c) {
        x.strokeStyle = color('--oro'); x.lineWidth = 3; x.beginPath();
        x.ellipse(q.centro(c), q.cima(f) + q.ch / 2, q.cw * .47, q.ch * .48, 0, 0, 7); x.stroke();
      }
    }
  }
  function abrir(h, trazos = []) {
    hoja = h; notas = []; tam.value = h.t;
    dice.textContent = P.consejo;
    medir(); q = cuadricula(P, h.t, h.a);
    papel.poner(trazos.map(t => t.map(p => [...p]))); pintarFondo(); botones();
  }
  function revisar() {
    const celdas = new Map();
    for (const t of papel.trazos) {
      const b = Trazos.caja(t), [f, c] = q.celda(b.cx, b.cy), i = `${f}-${c}`;
      if (!celdas.has(i)) celdas.set(i, { f, c, tinta: [] });
      celdas.get(i).tinta.push(t);
    }
    notas = [...celdas.values()].map(({ f, c, tinta }) => {
      const i = c % P.items.length;
      return { f, c, r: Trazos.evaluar(tinta.map(t => t.map(q.quitar(f, c, q.v[i]))), P.items[i], { memoria: true, nivel: nivelEscritura(), otras: P.items.length > 1 ? P.items : [] }) };
    });
    const bien = notas.filter(n => n.r.aprobado).length, cuenta = {};
    notas.forEach(n => n.r.estrellas < 3 && n.r.mensajes.slice(0, 1).forEach(m => { cuenta[m] = (cuenta[m] || 0) + 1; }));
    const [consejo, veces] = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0] || [];
    dice.innerHTML = bien ? `<b>${bien} de ${notas.length} se reconocen.</b> La del círculo dorado es la que mejor te salió.${veces > 1 ? ` Para la próxima: ${esc(consejo)}` : ''}`
      : '<b>Vas empezando.</b> Calca despacio las dos primeras filas y vuelve a probar.';
    envolverOriginal(dice);
    pintarFondo();
  }

  const guardada = leerPlanas()[id] || [], previa = cual ? guardada.find(h => cual === String(h.f)) : guardada[guardada.length - 1];
  dice.textContent = P.consejo;
  if (previa) abrir({ t: previa.t, a: previa.a, f: previa.f }, previa.z);
  else abrir(crear('mediana'));

  const otra = t => { guardarPendiente(); abrir(crear(t)); };
  tam.onchange = () => otra(tam.value);
  $('#nueva').onclick = () => otra(hoja.t);
  $('#deshacer').onclick = papel.deshacer;
  $('#limpiar').onclick = () => { if (papel.trazos.length < 6 || confirm('¿Borrar todo lo escrito en esta hoja?')) papel.limpiar(); };
  if (revisable) $('#revisar').onclick = revisar;

  const alGirar = () => {
    if (!caja.isConnected) { removeEventListener('resize', alGirar); return; }
    medir(); papel.pintar(); pintarFondo();
  };
  addEventListener('resize', alGirar);
}
