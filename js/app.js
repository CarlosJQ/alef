'use strict';
/* Alef · motor de la app. El contenido vive en contenido/<curso>/; aquí solo está lo que cambia de un curso a otro.
   Las lecciones de griego son g01, g02… y sus tarjetas empiezan por «gr:», para convivir en el mismo avance. */

const CURSOS = {
  hebreo: {
    nombre: 'Hebreo', letra: 'א', voz: /^(he|iw)/i, avisoVoz: 'pronunciación israelí moderna',
    alfabeto: 'Alefato', letras: 'אב', buscar: 'piel, constructo, LXX…',
    saludo: ['שָׁלוֹם', 'šālôm · «paz»'], bien: ['טוֹב', 'ṭôb · «bueno»'], animo: ['חֲזַק', 'ḥăzaq · «¡sé fuerte!»'],
  },
  griego: {
    nombre: 'Griego', letra: 'Ω', voz: /^el/i, avisoVoz: 'griego moderno: suena distinto a la pronunciación del curso',
    alfabeto: 'Alfabeto', letras: 'αβ', buscar: 'aoristo, genitivo, TAGNT…',
    saludo: ['χάρις', 'charis · «gracia»'], bien: ['καλόν', 'kalon · «bueno»'], animo: ['ἀνδρίζεσθε', 'andrizesthe · «¡tengan valor!» (1 Co 16:13)'],
  },
};
const cursoActual = () => CURSOS[E.ajustes.curso] ? E.ajustes.curso : 'hebreo';
const C = () => CURSOS[cursoActual()];
const cursoDeLeccion = id => /^g\d/.test(id) ? 'griego' : 'hebreo';
const cursoDeTarjeta = id => id.startsWith('gr:') ? 'griego' : 'hebreo';
const misTarjetas = () => Object.keys(E.tarjetas).filter(id => cursoDeTarjeta(id) === cursoActual());
function elegirCurso(c) {
  if (c === cursoActual()) return;
  E.ajustes.curso = c; guardarLocal(); pintarCurso();
}
function pintarCurso() {             // la barra de navegación y la marca siguen al curso elegido
  $('#nav-alfabeto').innerHTML = `${original(C().letras)}${C().alfabeto}`;
}

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------- Estado guardado en el dispositivo ----------------
   Cada cuenta tiene su propia copia (claveActual, en cuentas.js); sin cuenta se usa «alef.v1». */

const estadoInicial = () => ({
  lecciones: {},            // id -> { completada, mejor, fecha }
  tarjetas: {},             // id -> { f, a, tr, nota, ef, iv, n, vence, m }
  racha: { ultimo: null, dias: 0 },
  escritura: {},            // curso -> letra -> { repasa, completa, memoria, fecha }: estrellas de cada paso (js/escribir.js)
  ajustes: { audio: true, audioGriego: false, curso: 'hebreo' },
});
let E = cargarEstado();

function cargarEstado() {
  try {
    const g = JSON.parse(localStorage.getItem(claveActual()));
    return g ? { ...estadoInicial(), ...g } : estadoInicial();
  } catch { return estadoInicial(); }
}
function guardarLocal() { localStorage.setItem(claveActual(), JSON.stringify(E)); }
function guardar() { guardarLocal(); pintarRacha(); avisarCambio(); }

const dosDig = n => String(n).padStart(2, '0');
const fecha = d => `${d.getFullYear()}-${dosDig(d.getMonth() + 1)}-${dosDig(d.getDate())}`;
const hoy = () => fecha(new Date());
function sumarDias(s, n) { const [y, m, d] = s.split('-').map(Number); return fecha(new Date(y, m - 1, d + n)); }

function marcarRacha() {
  const h = hoy(), r = E.racha;
  if (r.ultimo === h) return;
  r.dias = r.ultimo === sumarDias(h, -1) ? r.dias + 1 : 1;
  r.ultimo = h;
  guardar();
}
function rachaActual() {
  const r = E.racha;
  return r.ultimo && (r.ultimo === hoy() || r.ultimo === sumarDias(hoy(), -1)) ? r.dias : 0;
}
function pintarRacha() {
  const d = rachaActual();
  $('#racha').textContent = d ? `🔥 ${d} ${d === 1 ? 'día' : 'días'}` : '';
}

/* ---------------- Utilidades ---------------- */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const barajar = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const HEB = '[\u0591-\u05f4\ufb1d-\ufb4f]+(?:[ \u00a0\u05be]+[\u0591-\u05f4\ufb1d-\ufb4f]+)*';
const GRI = '[\u0370-\u03ff\u1f00-\u1fff][\u0300-\u036f\u0370-\u03ff\u1f00-\u1fff\u2019]*';
const ORIGINAL = new RegExp(`${HEB}|${GRI}(?:[,.;·]?[ \u00a0]+${GRI})*`, 'g');
const esOriginal = s => /[\u05d0-\u05ea\ufb1d-\ufb4f\u0370-\u03ff\u1f00-\u1fff]/.test(s);
const atributos = (txt, extra = '') => !esOriginal(txt) ? `class="he lat ${extra}" lang="es"`
  : /[\u0370-\u03ff\u1f00-\u1fff]/.test(txt) ? `class="he gr ${extra}${txt.length > 6 ? ' larga' : ''}${Math.max(...txt.split(' ').map(x => x.length)) > 10 ? ' larguisima' : ''}" lang="grc"` : `class="he ${extra}${txt.replace(/[^\u05d0-\u05ea]/g, '').length > 6 ? ' larga' : ''}" lang="he"`;
const original = (txt, extra) => `<span ${atributos(txt, extra)}>${esc(txt)}</span>`;

/* Envuelve cada tramo de hebreo o griego en <span class="he"> (o "he gr") para darle fuente y dirección correctas.
   Así el contenido se escribe en texto normal, sin marcar a mano cada palabra. */
function envolverOriginal(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (!n.parentElement.closest('.he, script, style, textarea, input') && esOriginal(n.data))
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  const nodos = [];
  while (w.nextNode()) nodos.push(w.currentNode);
  for (const n of nodos) {
    const frag = document.createDocumentFragment();
    let ult = 0;
    n.data.replace(ORIGINAL, (m, pos) => {
      if (pos > ult) frag.append(n.data.slice(ult, pos));
      const s = document.createElement('span');
      const g = /[\u0370-\u03ff\u1f00-\u1fff]/.test(m);
      s.className = g ? 'he gr' : 'he'; s.lang = g ? 'grc' : 'he'; s.textContent = m;
      frag.append(s);
      ult = pos + m.length;
    });
    if (ult < n.data.length) frag.append(n.data.slice(ult));
    n.replaceWith(frag);
  }
}
function mostrar(html) { app.innerHTML = html; envolverOriginal(app); }

/* ---------------- Audio (voz del sistema, si hay una en el idioma del curso) ----------------
   En griego empieza apagado: las voces son de griego moderno y no pronuncian como enseña el curso. */

let voces = [];
const buscarVoz = () => { voces = speechSynthesis.getVoices(); };
if ('speechSynthesis' in window) { buscarVoz(); speechSynthesis.onvoiceschanged = buscarVoz; }
const voz = () => voces.find(v => C().voz.test(v.lang)) || null;
const claveAudio = () => cursoActual() === 'griego' ? 'audioGriego' : 'audio';
const hayAudio = () => !!E.ajustes[claveAudio()] && !!voz();
function hablar(txt) {
  if (!hayAudio()) return;
  const u = new SpeechSynthesisUtterance(txt);
  u.voice = voz(); u.lang = u.voice.lang; u.rate = .75;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const botonAudio = (txt, tts) => hayAudio() ? `<button class="audio" data-hablar="${esc(tts || txt)}" aria-label="Escuchar">🔊</button>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-hablar]'); if (b) hablar(b.dataset.hablar); });

/* ---------------- Datos ---------------- */

const cache = {};
async function cargarJSON(archivo, curso = cursoActual()) {
  const ruta = `contenido/${curso}/${archivo}`;
  if (!cache[ruta]) {
    const r = await fetch(ruta);
    if (!r.ok) throw new Error(`No se encontró ${archivo}`);
    cache[ruta] = await r.json();
  }
  return cache[ruta];
}
async function todasLasLecciones(c) {
  const curso = await cargarJSON('curso.json', c);
  return curso.modulos.flatMap(m => m.lecciones.map(l => ({ ...l, modulo: m })));
}

/* ---------------- Router ---------------- */

const rutas = { '': vistaInicio, leccion: vistaLeccion, repaso: vistaRepaso, alfabeto: vistaAlfabeto, alefato: vistaAlfabeto, glosario: vistaGlosario, ajustes: vistaAjustes, cuenta: vistaCuenta, grupo: vistaGrupo, escribir: vistaEscribir };
async function router() {
  const [r, arg] = location.hash.replace(/^#\/?/, '').split('/');
  document.body.classList.toggle('en-leccion', r === 'leccion' || (r === 'escribir' && !!arg));
  document.body.classList.toggle('en-taller', r === 'escribir' && !!arg);
  $$('.nav a').forEach(a => a.classList.toggle('activo', a.dataset.r === (r || '')));
  window.scrollTo(0, 0);
  try { await (rutas[r] || vistaInicio)(arg); }
  catch (e) {
    console.error(e);
    mostrar(`<div class="card"><h2>No se pudo cargar</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="#/">Volver al inicio</a></div>`);
  }
}
window.addEventListener('hashchange', router);

/* ---------------- Inicio ---------------- */

async function vistaInicio() {
  const curso = await cargarJSON('curso.json');
  const todas = await todasLasLecciones();
  const disp = todas.filter(l => l.disponible);
  const sig = disp.find(l => !E.lecciones[l.id]?.completada);
  const hechas = disp.filter(l => E.lecciones[l.id]?.completada).length;
  const pend = pendientes().length;
  const total = misTarjetas().length;

  const modulo = (m, k) => {
    const abierto = sig && sig.modulo.id === m.id;
    const disponibles = m.lecciones.filter(l => l.disponible);
    const hechasM = disponibles.filter(l => E.lecciones[l.id]?.completada).length;
    const bloqueado = !disponibles.length;
    const items = m.lecciones.map(l => {
      const hecha = E.lecciones[l.id]?.completada;
      const cls = hecha ? 'hecha' : (sig && l.id === sig.id ? 'siguiente' : '');
      const marca = `<span class="marca-l">${hecha ? '✓' : l.n}</span>`;
      return l.disponible
        ? `<li class="${cls}"><a href="#/leccion/${l.id}">${marca}<span>${esc(l.titulo)}</span></a></li>`
        : `<li><span class="item">${marca}<span>${esc(l.titulo)}</span></span></li>`;
    }).join('');
    const estado = bloqueado ? 'Próximamente' : `${hechasM} de ${m.lecciones.length} lecciones`;
    return `<details class="card modulo ${bloqueado ? 'bloqueado' : ''}" ${abierto ? 'open' : ''}>
      <summary><span class="num-modulo">${k + 1}</span>
        <span class="modulo-info"><b>${esc(m.titulo)}</b><small>${estado}</small></span></summary>
      <ul class="lista-lecciones">${items}</ul></details>`;
  };

  mostrar(`
    <div class="cursos" role="group" aria-label="Curso">${Object.entries(CURSOS).map(([k, c]) =>
      `<button data-curso="${k}" aria-pressed="${k === cursoActual()}">${original(c.letra)} ${c.nombre}</button>`).join('')}</div>
    <section class="card hero">
      ${original(C().saludo[0], 'grande')}
      <p class="tr">${C().saludo[1]}</p>
      <div class="estadisticas">
        <div><b>${hechas}</b><span>lecciones</span></div>
        <div><b>${total}</b><span>tarjetas</span></div>
        <div><b>${rachaActual()}</b><span>días seguidos</span></div>
      </div>
      ${sig ? `<a class="btn primario" href="#/leccion/${sig.id}">${hechas ? 'Continuar' : 'Empezar'} · Lección ${sig.n}: ${esc(sig.titulo)}</a>`
            : `<p>¡Completaste todas las lecciones${disp.length < todas.length ? ' disponibles! Pronto habrá más.' : '!'} Sigue con el repaso diario para no olvidarlas.</p>`}
      ${pend ? `<a class="btn" href="#/repaso">Repasar ${pend} ${pend === 1 ? 'tarjeta' : 'tarjetas'}</a>` : ''}
    </section>
    <a class="card acceso-escribir" href="#/escribir"><span aria-hidden="true">✎</span><span><b>Escribir</b><small class="muted">Practica las letras a mano, como en un cuaderno</small></span><span class="en-prueba">En prueba</span></a>
    <h2>${esc(curso.titulo)}</h2>
    <div class="modulos">${curso.modulos.map(modulo).join('')}</div>
  `);
  $$('[data-curso]').forEach(b => b.onclick = () => { elegirCurso(b.dataset.curso); router(); });
}

/* ---------------- Lección ---------------- */

const EJERCICIOS = new Set(['opcion', 'emparejar']);

// Dos tarjetas con el mismo primer sentido («otro» / «otro, diferente») no compiten en una pregunta.
const sentido = t => t.atras.split(/[,;(]/)[0].trim().toLowerCase();

// Un paso "quiz" se convierte en varias preguntas generadas a partir de las tarjetas de la lección.
function expandirPasos(L) {
  const salida = [];
  for (const p of L.pasos) {
    if (p.tipo === 'opcion') {        // las opciones salen en distinto orden cada vez
      const orden = barajar(p.opciones.map((_, k) => k));
      salida.push({ ...p, opciones: orden.map(k => p.opciones[k]), correcta: orden.indexOf(p.correcta) });
      continue;
    }
    if (p.tipo !== 'quiz') { salida.push(p); continue; }
    const fuente = p.ids ? L.tarjetas.filter(t => p.ids.includes(t.id)) : L.tarjetas;
    const elegidas = barajar(fuente).slice(0, p.n || 6);
    for (const t of elegidas) {
      const inverso = p.modo === 'inverso' || (p.modo !== 'directo' && Math.random() < .4);
      const otras = barajar(fuente.filter(o => o.id !== t.id && sentido(o) !== sentido(t) && o.frente !== t.frente))
        .filter((o, k, v) => v.findIndex(x => sentido(x) === sentido(o)) === k).slice(0, 3);
      const lado = c => inverso ? c.frente : c.atras;
      const ops = barajar([t, ...otras]);
      salida.push({
        tipo: 'opcion',
        etiqueta: 'Repaso rápido',
        pregunta: inverso ? (p.preguntaInversa || '¿Cuál corresponde?') : (p.pregunta || '¿Qué es esto?'),
        mostrar: inverso ? t.atras : t.frente,
        mostrarOriginal: !inverso,
        opciones: ops.map(lado),
        correcta: ops.indexOf(t),
        explica: [t.tr && `${t.frente} · ${t.tr}.`, t.nota].filter(Boolean).join(' '),
      });
    }
  }
  return salida;
}

async function vistaLeccion(id) {
  elegirCurso(cursoDeLeccion(id));
  const todas = await todasLasLecciones();
  const meta = todas.find(l => l.id === id);
  if (!meta || !meta.disponible) throw new Error('Esta lección todavía no está disponible.');
  const L = await cargarJSON(`lecciones/${id}.json`);
  const pasos = expandirPasos(L);
  let i = 0, aciertos = 0, intentos = 0;

  const pintar = () => {
    if (i >= pasos.length) return terminar();
    const p = pasos[i];
    mostrar(`
      <div class="leccion-top">
        <a href="#/" class="cerrar" aria-label="Salir de la lección">✕</a>
        <div class="barra" role="progressbar" aria-valuenow="${i}" aria-valuemax="${pasos.length}"><div style="width:${(i / pasos.length) * 100}%"></div></div>
      </div>
      <article class="card paso" id="paso"></article>
      <div class="pie"><button class="btn primario" id="seguir" ${EJERCICIOS.has(p.tipo) ? 'disabled' : ''}>Continuar</button></div>`);
    const cont = $('#paso'), btn = $('#seguir');
    const listo = ok => {
      if (ok !== undefined) { intentos++; if (ok) aciertos++; }
      btn.disabled = false;
    };
    PASOS[p.tipo](cont, p, listo, L);
    envolverOriginal(cont);
    btn.onclick = () => { i++; pintar(); window.scrollTo(0, 0); };
  };

  const terminar = () => {
    const pct = intentos ? Math.round((aciertos / intentos) * 100) : 100;
    const previo = E.lecciones[id] || {};
    E.lecciones[id] = { completada: true, mejor: Math.max(pct, previo.mejor || 0), fecha: hoy() };
    const nuevas = agregarTarjetas(L.tarjetas || []);
    marcarRacha();
    guardar();
    const disp = todas.filter(l => l.disponible);
    const sig = disp[disp.findIndex(l => l.id === id) + 1];
    mostrar(`
      <div class="card final">
        <span class="etiqueta">Lección ${meta.n} completada</span>
        <h2>${esc(L.titulo)}</h2>
        <div class="puntaje">${pct}%</div>
        <p class="muted">${aciertos} de ${intentos} ejercicios correctos al primer intento</p>
        ${nuevas ? `<p>Se añadieron <b>${nuevas}</b> tarjetas nuevas a tu repaso. Las verás desde mañana.</p>` : ''}
        ${L.cierre ? `<div class="nota">${L.cierre}</div>` : ''}
        ${sig ? `<a class="btn primario" href="#/leccion/${sig.id}">Siguiente: ${esc(sig.titulo)}</a>` : ''}
        <a class="btn" href="#/">Volver al inicio</a>
        ${pct < 70 ? `<a class="btn" href="#/leccion/${id}" onclick="setTimeout(router)">Repetir la lección</a>` : ''}
      </div>`);
  };

  pintar();
}

/* Cada tipo de paso sabe pintarse. "listo(ok)" habilita Continuar y, en ejercicios, registra el resultado. */
const PASOS = {
  texto(c, p) {
    c.innerHTML = `${p.etiqueta ? `<span class="etiqueta">${esc(p.etiqueta)}</span>` : ''}
      ${p.titulo ? `<h2>${esc(p.titulo)}</h2>` : ''}${p.html}`;
  },

  tarjetas(c, p, listo, L) {
    const lista = p.ids ? p.ids.map(id => L.tarjetas.find(t => t.id === id)) : L.tarjetas;
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Conoce')}</span>
      ${p.titulo ? `<h2>${esc(p.titulo)}</h2>` : ''}${p.intro ? `<p>${p.intro}</p>` : ''}
      <div class="rejilla">${lista.map(t => `
        <div class="letra">${botonAudio(t.frente, t.audio)}
          ${original(t.frente)}
          <b>${esc(t.atras)}</b>${t.tr ? `<span class="tr">${esc(t.tr)}</span>` : ''}
          ${t.nota ? `<small>${esc(t.nota)}</small>` : ''}</div>`).join('')}</div>
      ${p.despues ? `<div class="nota">${p.despues}</div>` : ''}`;
  },

  tabla(c, p) {
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Tabla')}</span>
      ${p.titulo ? `<h2>${esc(p.titulo)}</h2>` : ''}${p.intro ? `<p>${p.intro}</p>` : ''}
      <div class="tabla-envoltura"><table>
        <thead><tr>${p.columnas.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${p.filas.map(f => `<tr>${f.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>${p.despues ? `<div class="nota">${p.despues}</div>` : ''}`;
  },

  ejemplo(c, p) {
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Texto bíblico')}</span>
      ${p.titulo ? `<h2>${esc(p.titulo)}</h2>` : ''}
      ${p.ref ? `<p class="ejemplo-ref">${esc(p.ref)}</p>` : ''}
      ${original(p.he, 'verso')}
      <p style="text-align:center">${botonAudio(p.he, p.audio)}</p>
      ${p.tr ? `<p class="ejemplo-tr tr">${esc(p.tr)}</p>` : ''}
      ${p.es ? `<p class="ejemplo-es">«${esc(p.es)}»</p>` : ''}
      ${p.palabras ? `<div class="tabla-envoltura desglose"><table>
        <thead><tr><th>${C().nombre}</th><th>Transliteración</th><th>Sentido</th></tr></thead>
        <tbody>${p.palabras.map(([h, t, s]) => `<tr><td>${esc(h)}</td><td class="tr">${esc(t)}</td><td>${esc(s)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      ${p.nota ? `<div class="nota">${p.nota}</div>` : ''}`;
  },

  opcion(c, p, listo) {
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Ejercicio')}</span>
      <p class="pregunta">${esc(p.pregunta)}</p>
      ${p.mostrar ? (p.mostrarOriginal !== false && esOriginal(p.mostrar)
        ? `${original(p.mostrar, 'enorme')}<p style="text-align:center">${botonAudio(p.mostrar)}</p>`
        : `<p style="text-align:center;font-size:1.25rem;font-weight:600">${esc(p.mostrar)}</p>`) : ''}
      <div class="opciones">${p.opciones.map((o, k) => `<button class="opcion" data-k="${k}"><span class="tecla">${k + 1}</span>${esc(o)}</button>`).join('')}</div>
      <div id="retro"></div>`;
    $$('.opcion', c).forEach(b => b.onclick = () => {
      const k = +b.dataset.k, ok = k === p.correcta;
      $$('.opcion', c).forEach(x => { x.disabled = true; });
      b.classList.add(ok ? 'correcta' : 'incorrecta');
      if (!ok) $$('.opcion', c)[p.correcta].classList.add('correcta');
      const r = $('#retro', c);
      r.className = `retro ${ok ? 'bien' : 'mal'}`;
      r.innerHTML = `<b>${ok ? '¡Correcto!' : 'No exactamente.'}</b>${p.explica ? esc(p.explica) : ''}`;
      envolverOriginal(r);
      listo(ok);
    });
  },

  emparejar(c, p, listo) {
    const izq = barajar(p.pares.map((x, k) => ({ t: x[0], k })));
    const der = barajar(p.pares.map((x, k) => ({ t: x[1], k })));
    let sel = null, errores = 0, unidos = 0;
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Empareja')}</span>
      <p class="pregunta">${esc(p.pregunta || 'Toca un elemento de cada columna para unirlos.')}</p>
      <div class="emparejar">
        <div class="col">${izq.map(x => `<button class="ficha" data-l="i" data-k="${x.k}">${esc(x.t)}</button>`).join('')}</div>
        <div class="col">${der.map(x => `<button class="ficha" data-l="d" data-k="${x.k}">${esc(x.t)}</button>`).join('')}</div>
      </div><div id="retro"></div>`;
    $$('.ficha', c).forEach(b => b.onclick = () => {
      if (b.classList.contains('unida')) return;
      if (!sel || sel.dataset.l === b.dataset.l) {
        if (sel) sel.classList.remove('elegida');
        sel = b; b.classList.add('elegida'); return;
      }
      if (sel.dataset.k === b.dataset.k) {
        [sel, b].forEach(x => { x.classList.remove('elegida'); x.classList.add('unida'); x.disabled = true; });
        unidos++;
        if (unidos === p.pares.length) {
          const r = $('#retro', c);
          r.className = `retro ${errores ? 'mal' : 'bien'}`;
          r.innerHTML = `<b>${errores ? `Completado con ${errores} ${errores === 1 ? 'error' : 'errores'}.` : '¡Perfecto!'}</b>${p.explica ? esc(p.explica) : ''}`;
          listo(errores === 0);
        }
      } else {
        errores++;
        const a = sel;
        [a, b].forEach(x => x.classList.add('error'));
        setTimeout(() => [a, b].forEach(x => x.classList.remove('error', 'elegida')), 600);
      }
      sel = null;
    });
  },
};

/* ---------------- Repaso espaciado (SM-2, como Anki) ---------------- */

function agregarTarjetas(lista) {
  let n = 0;
  for (const t of lista) {
    if (E.tarjetas[t.id]) continue;
    E.tarjetas[t.id] = { f: t.frente, a: t.atras, tr: t.tr || '', nota: t.nota || '', audio: t.audio || '', ef: 2.5, iv: 0, n: 0, vence: sumarDias(hoy(), 1) };
    n++;
  }
  return n;
}
const pendientes = () => misTarjetas().filter(id => E.tarjetas[id].vence <= hoy());

function calificar(t, q) {           // q: 1 otra vez · 3 difícil · 4 bien · 5 fácil
  if (q < 3) { t.n = 0; t.iv = 0; }
  else {
    t.n++;
    t.iv = t.n === 1 ? 1 : t.n === 2 ? (q === 3 ? 2 : 3) : Math.round(t.iv * t.ef * (q === 3 ? .8 : q === 5 ? 1.3 : 1));
    t.ef = Math.max(1.3, t.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  }
  t.vence = sumarDias(hoy(), t.iv);
  t.m = Date.now();                  // para saber qué repaso es el más reciente al unir dispositivos
}

function vistaRepaso(modo) {
  const libre = modo === 'libre';
  let cola = libre ? barajar(misTarjetas()).slice(0, 12) : barajar(pendientes());
  let hechas = 0;

  if (!cola.length) {
    const total = misTarjetas().length;
    return mostrar(`<div class="card" style="text-align:center">
      ${original(C().bien[0], 'grande')}<p class="tr">${C().bien[1]}</p>
      <h2>${total ? 'No tienes tarjetas pendientes hoy' : 'Aún no tienes tarjetas'}</h2>
      <p class="muted">${total ? 'Vuelve mañana o practica sin afectar tu calendario de repaso.' : 'Completa una lección y sus palabras y letras aparecerán aquí.'}</p>
      ${total ? `<a class="btn" href="#/repaso/libre" onclick="setTimeout(router)">Práctica libre</a>` : `<a class="btn primario" href="#/">Ir a las lecciones</a>`}
    </div>`);
  }

  const pintar = () => {
    if (!cola.length) {
      if (!libre) marcarRacha();
      return mostrar(`<div class="card" style="text-align:center">
        ${original(C().animo[0], 'grande')}<p class="tr">${C().animo[1]}</p>
        <h2>Repaso terminado</h2><p>Repasaste ${hechas} ${hechas === 1 ? 'tarjeta' : 'tarjetas'}.</p>
        <a class="btn primario" href="#/">Volver al inicio</a></div>`);
    }
    const id = cola[0], t = E.tarjetas[id];
    mostrar(`
      <p class="muted chico" style="text-align:center">${C().nombre} · ${libre ? 'Práctica libre · ' : ''}Quedan ${cola.length}</p>
      <div class="card tarjeta-repaso">
        ${original(t.f, 'enorme')}
        <p>${botonAudio(t.f, t.audio)}</p>
        <div id="resp" hidden class="respuesta">
          <b>${esc(t.a)}</b>${t.tr ? `<span class="tr">${esc(t.tr)}</span>` : ''}
          ${t.nota ? `<p class="muted chico">${esc(t.nota)}</p>` : ''}
        </div>
      </div>
      <div class="pie" id="acciones"><button class="btn primario" id="ver">Mostrar respuesta</button></div>`);
    $('#ver').onclick = () => {
      $('#resp').hidden = false;
      $('#acciones').innerHTML = `<div class="calificar">
        <button class="btn" data-q="1">Otra vez<small>repetir</small></button>
        <button class="btn" data-q="3">Difícil<small>me costó</small></button>
        <button class="btn" data-q="4">Bien<small>la sabía</small></button>
        <button class="btn" data-q="5">Fácil<small>sin dudar</small></button></div>`;
      $$('[data-q]').forEach(b => b.onclick = () => {
        const q = +b.dataset.q;
        cola.shift();
        if (!libre) { calificar(t, q); guardar(); }
        if (q < 3) cola.push(id); else hechas++;
        pintar();
      });
    };
  };
  pintar();
}

/* ---------------- Alefato y alfabeto (consulta) ---------------- */

async function vistaAlfabeto() {
  const A = await cargarJSON('alfabeto.json');
  mostrar(`
    <h2>${esc(A.titulo)}</h2>
    <p class="muted">${esc(A.intro)}</p>
    <div class="card"><div class="rejilla">${A.letras.map(l => `
      <div class="letra">${botonAudio(l.he, l.audio)}
        <span ${atributos(l.he)}>${esc(l.he)}${l.final ? ` <small style="display:inline;font-size:.6em">${esc(l.final)}</small>` : ''}</span>
        <b>${esc(l.nombre)}</b><span class="tr">${esc(l.tr)}</span><small>${esc(l.sonido)}</small></div>`).join('')}
    </div></div>
    <h2>${esc(A.tituloVocales)}</h2>
    <div class="card"><div class="tabla-envoltura"><table>
      <thead><tr><th>Signo</th><th>Nombre</th><th>Translit.</th><th>Suena</th></tr></thead>
      <tbody>${A.vocales.map(v => `<tr><td>${esc(v.he)}</td><td>${esc(v.nombre)}</td><td class="tr">${esc(v.tr)}</td><td>${esc(v.sonido)}</td></tr>`).join('')}</tbody>
    </table></div></div>
    <h2>${esc(A.tituloSignos)}</h2>
    <div class="card"><div class="tabla-envoltura"><table>
      <tbody>${A.signos.map(s => `<tr><td>${esc(s.he)}</td><td><b>${esc(s.nombre)}</b><br><span class="muted chico">${esc(s.uso)}</span></td></tr>`).join('')}</tbody>
    </table></div></div>`);
}

/* ---------------- Glosario ---------------- */

async function vistaGlosario() {
  const G = await cargarJSON('glosario.json');
  const todas = await todasLasLecciones();
  const porN = Object.fromEntries(todas.map(l => [l.n, l]));
  const fila = g => {
    const enlaces = g.lecciones.map(n => {
      const l = porN[n];
      return l?.disponible ? `<a href="#/leccion/${l.id}">Lección ${n}</a>` : `<span class="prox">Lección ${n} (próximamente)</span>`;
    }).join(' · ');
    return `<div class="termino" data-buscar="${esc((g.termino + ' ' + g.idea).toLowerCase())}">
      <b>${esc(g.termino)}</b><span>${esc(g.idea)}</span><br>${enlaces}</div>`;
  };
  mostrar(`
    <h2>Glosario del análisis léxico</h2>
    <p class="muted">Los términos que aparecen en los análisis de versículos, con la lección donde se aprenden.</p>
    <input class="buscar" type="search" placeholder="Buscar un término (${C().buscar})" id="q">
    <div class="card" id="lista">${G.map(fila).join('')}</div>`);
  const sinTildes = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  $('#q').oninput = e => {
    const q = sinTildes(e.target.value.toLowerCase().trim());
    $$('.termino').forEach(t => { t.hidden = q && !sinTildes(t.dataset.buscar).includes(q); });
  };
}

/* ---------------- Ajustes ---------------- */

const hayGriego = () => Object.keys(E.lecciones).some(id => cursoDeLeccion(id) === 'griego');

function vistaAjustes() {
  const nT = Object.keys(E.tarjetas).length, nL = Object.values(E.lecciones).filter(l => l.completada).length;
  mostrar(`
    <h2>Ajustes</h2>
    ${tarjetaCuenta()}
    <div class="card">
      <label class="ajuste"><span><b>Audio en ${C().nombre.toLowerCase()}</b><br><span class="muted chico">${voz() ? `Voz del sistema: ${esc(voz().name)} (${C().avisoVoz}).` : `Este dispositivo no tiene una voz en ${C().nombre.toLowerCase()} instalada.`}</span></span>
        <input type="checkbox" id="audio" ${E.ajustes[claveAudio()] ? 'checked' : ''}></label>
    </div>
    <div class="card">
      <h3>Tu progreso</h3>
      <p class="muted chico">${nL} lecciones completadas y ${nT} tarjetas${hayGriego() ? ', entre hebreo y griego' : ''}. ${S ? 'Se guarda en este dispositivo y en tu cuenta.' : 'Se guarda solo en este dispositivo: haz un respaldo para pasarlo a otro.'}</p>
      <div class="fila-botones">
        <button class="btn" id="exportar">Exportar respaldo</button>
        <label class="btn" for="archivo">Importar respaldo</label>
      </div>
      <input type="file" id="archivo" accept="application/json" hidden>
      <button class="btn" id="borrar" style="color:var(--mal)">Borrar todo mi progreso</button>
    </div>
    <div class="card">
      <h3>Acerca de</h3>
      <p class="chico">Alef enseña hebreo y griego bíblico para leer el texto de la Biblia y entender los análisis léxicos de los versículos. Textos cotejados con TAHOT (hebreo, basado en el códice de Leningrado) y TAGNT (griego), de STEPBible.org (CC BY 4.0). Fuentes: Noto Serif Hebrew y Gentium Plus (SIL OFL).</p>
    </div>`);
  $('#audio').onchange = e => { E.ajustes[claveAudio()] = e.target.checked; guardar(); };
  $('#exportar').onclick = () => {
    const blob = new Blob([JSON.stringify(E, null, 1)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `alef-respaldo-${hoy()}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  };
  $('#archivo').onchange = async e => {
    try {
      const datos = JSON.parse(await e.target.files[0].text());
      if (!datos.lecciones || !datos.tarjetas) throw new Error();
      if (S) sumarAvance(datos); else { E = { ...estadoInicial(), ...datos }; guardar(); }
      alert(S ? 'El respaldo se sumó al avance de tu cuenta.' : 'Respaldo importado.'); location.hash = '#/';
    } catch { alert('El archivo no es un respaldo válido de Alef.'); }
  };
  $('#borrar').onclick = () => {
    if (confirm(`¿Borrar todas tus lecciones completadas, tarjetas y letras escritas${hayGriego() ? ', de hebreo y de griego' : ''}${S ? ', también en tu cuenta y en tus otros dispositivos' : ''}? Esta acción no se puede deshacer.`)) {
      E = { ...estadoInicial(), desde: Date.now() }; borrarDibujos(); guardar(); location.hash = '#/';
    }
  };
}

/* ---------------- Teclado (PC y Mac) ----------------
   1-4 elige una opción o califica una tarjeta; Enter o espacio continúa o muestra la respuesta. */

document.addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, textarea')) return;
  if (/^[1-9]$/.test(e.key)) {
    const b = $$('.opcion, [data-q]')[+e.key - 1];
    if (b && !b.disabled) b.click();
  } else if (e.key === 'Enter' || e.key === ' ') {
    if (e.target.closest('a, button:not(:disabled), summary')) return;   // el elemento enfocado ya responde
    const b = $('#seguir:not(:disabled), #ver, .final .btn.primario');
    if (b) { e.preventDefault(); b.click(); }
  }
});

/* ---------------- Arranque ---------------- */

pintarRacha();
pintarCurso();
router();
iniciarCuentas();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
