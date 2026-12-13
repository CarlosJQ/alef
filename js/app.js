'use strict';
/* Alef · motor de la app. El contenido vive en contenido/<idioma>/ y este archivo no sabe de hebreo
   más allá de cómo mostrarlo: el mismo motor servirá para el griego. */

const BASE = 'contenido/hebreo/';
const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------- Estado guardado en el dispositivo ----------------
   Cada cuenta tiene su propia copia (claveActual, en cuentas.js); sin cuenta se usa «alef.v1». */

const estadoInicial = () => ({
  lecciones: {},            // id -> { completada, mejor, fecha }
  tarjetas: {},             // id -> { f, a, tr, nota, ef, iv, n, vence, m }
  racha: { ultimo: null, dias: 0 },
  ajustes: { audio: true },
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
const HEB = /[֑-״יִ-ﭏ]+(?:[  ־]+[֑-״יִ-ﭏ]+)*/g;

/* Envuelve cada tramo de texto hebreo en <span class="he"> para darle fuente y dirección correctas.
   Así el contenido se escribe en texto normal, sin marcar a mano cada palabra hebrea. */
function envolverHebreo(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (!n.parentElement.closest('.he, script, style, textarea, input') && /[א-תיִ-ﭏ]/.test(n.data))
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  const nodos = [];
  while (w.nextNode()) nodos.push(w.currentNode);
  for (const n of nodos) {
    const frag = document.createDocumentFragment();
    let ult = 0;
    n.data.replace(HEB, (m, pos) => {
      if (pos > ult) frag.append(n.data.slice(ult, pos));
      const s = document.createElement('span');
      s.className = 'he'; s.lang = 'he'; s.textContent = m;
      frag.append(s);
      ult = pos + m.length;
    });
    if (ult < n.data.length) frag.append(n.data.slice(ult));
    n.replaceWith(frag);
  }
}
function mostrar(html) { app.innerHTML = html; envolverHebreo(app); }

/* ---------------- Audio (voz del sistema, si hay una en hebreo) ---------------- */

let vozHe = null;
function buscarVoz() { vozHe = speechSynthesis.getVoices().find(v => /^he/i.test(v.lang)) || null; }
if ('speechSynthesis' in window) { buscarVoz(); speechSynthesis.onvoiceschanged = buscarVoz; }
const hayAudio = () => vozHe && E.ajustes.audio;
function hablar(txt) {
  if (!hayAudio()) return;
  const u = new SpeechSynthesisUtterance(txt);
  u.voice = vozHe; u.lang = vozHe.lang; u.rate = .75;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const botonAudio = (txt, tts) => hayAudio() ? `<button class="audio" data-hablar="${esc(tts || txt)}" aria-label="Escuchar">🔊</button>` : '';
document.addEventListener('click', e => { const b = e.target.closest('[data-hablar]'); if (b) hablar(b.dataset.hablar); });

/* ---------------- Datos ---------------- */

const cache = {};
async function cargarJSON(ruta) {
  if (!cache[ruta]) {
    const r = await fetch(BASE + ruta);
    if (!r.ok) throw new Error(`No se encontró ${ruta}`);
    cache[ruta] = await r.json();
  }
  return cache[ruta];
}
async function todasLasLecciones() {
  const curso = await cargarJSON('curso.json');
  return curso.modulos.flatMap(m => m.lecciones.map(l => ({ ...l, modulo: m })));
}

/* ---------------- Router ---------------- */

const rutas = { '': vistaInicio, leccion: vistaLeccion, repaso: vistaRepaso, alefato: vistaAlefato, glosario: vistaGlosario, ajustes: vistaAjustes, cuenta: vistaCuenta, grupo: vistaGrupo };
async function router() {
  const [r, arg] = location.hash.replace(/^#\/?/, '').split('/');
  document.body.classList.toggle('en-leccion', r === 'leccion');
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
  const total = Object.keys(E.tarjetas).length;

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
    <section class="card hero">
      <span class="he grande">שָׁלוֹם</span>
      <p class="tr">šālôm · «paz»</p>
      <div class="estadisticas">
        <div><b>${hechas}</b><span>lecciones</span></div>
        <div><b>${total}</b><span>tarjetas</span></div>
        <div><b>${rachaActual()}</b><span>días seguidos</span></div>
      </div>
      ${sig ? `<a class="btn primario" href="#/leccion/${sig.id}">${hechas ? 'Continuar' : 'Empezar'} · Lección ${sig.n}: ${esc(sig.titulo)}</a>`
            : `<p>¡Completaste todas las lecciones! Sigue con el repaso diario para no olvidarlas.</p>`}
      ${pend ? `<a class="btn" href="#/repaso">Repasar ${pend} ${pend === 1 ? 'tarjeta' : 'tarjetas'}</a>` : ''}
    </section>
    <h2>${esc(curso.titulo)}</h2>
    <div class="modulos">${curso.modulos.map(modulo).join('')}</div>
  `);
}

/* ---------------- Lección ---------------- */

const EJERCICIOS = new Set(['opcion', 'emparejar']);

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
      const otras = barajar(fuente.filter(o => o.id !== t.id && o.atras !== t.atras && o.frente !== t.frente)).slice(0, 3);
      const lado = c => inverso ? c.frente : c.atras;
      const ops = barajar([t, ...otras]);
      salida.push({
        tipo: 'opcion',
        etiqueta: 'Repaso rápido',
        pregunta: inverso ? (p.preguntaInversa || '¿Cuál corresponde?') : (p.pregunta || '¿Qué es esto?'),
        mostrar: inverso ? t.atras : t.frente,
        mostrarHebreo: !inverso,
        opciones: ops.map(lado),
        correcta: ops.indexOf(t),
        explica: [t.tr && `${t.frente} · ${t.tr}.`, t.nota].filter(Boolean).join(' '),
      });
    }
  }
  return salida;
}

async function vistaLeccion(id) {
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
    envolverHebreo(cont);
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
          <span class="he" lang="he">${esc(t.frente)}</span>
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
      <span class="he verso" lang="he">${esc(p.he)}</span>
      <p style="text-align:center">${botonAudio(p.he, p.audio)}</p>
      ${p.tr ? `<p class="ejemplo-tr tr">${esc(p.tr)}</p>` : ''}
      ${p.es ? `<p class="ejemplo-es">«${esc(p.es)}»</p>` : ''}
      ${p.palabras ? `<div class="tabla-envoltura desglose"><table>
        <thead><tr><th>Hebreo</th><th>Transliteración</th><th>Sentido</th></tr></thead>
        <tbody>${p.palabras.map(([h, t, s]) => `<tr><td>${esc(h)}</td><td class="tr">${esc(t)}</td><td>${esc(s)}</td></tr>`).join('')}</tbody>
      </table></div>` : ''}
      ${p.nota ? `<div class="nota">${p.nota}</div>` : ''}`;
  },

  opcion(c, p, listo) {
    c.innerHTML = `<span class="etiqueta">${esc(p.etiqueta || 'Ejercicio')}</span>
      <p class="pregunta">${esc(p.pregunta)}</p>
      ${p.mostrar ? (p.mostrarHebreo !== false && /[א-ת]/.test(p.mostrar)
        ? `<span class="he enorme" lang="he">${esc(p.mostrar)}</span><p style="text-align:center">${botonAudio(p.mostrar)}</p>`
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
      envolverHebreo(r);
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
const pendientes = () => Object.entries(E.tarjetas).filter(([, t]) => t.vence <= hoy()).map(([id]) => id);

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
  let cola = libre ? barajar(Object.keys(E.tarjetas)).slice(0, 12) : barajar(pendientes());
  let hechas = 0;

  if (!cola.length) {
    const total = Object.keys(E.tarjetas).length;
    return mostrar(`<div class="card" style="text-align:center">
      <span class="he grande">טוֹב</span><p class="tr">ṭôb · «bueno»</p>
      <h2>${total ? 'No tienes tarjetas pendientes hoy' : 'Aún no tienes tarjetas'}</h2>
      <p class="muted">${total ? 'Vuelve mañana o practica sin afectar tu calendario de repaso.' : 'Completa una lección y sus palabras y letras aparecerán aquí.'}</p>
      ${total ? `<a class="btn" href="#/repaso/libre" onclick="setTimeout(router)">Práctica libre</a>` : `<a class="btn primario" href="#/">Ir a las lecciones</a>`}
    </div>`);
  }

  const pintar = () => {
    if (!cola.length) {
      if (!libre) marcarRacha();
      return mostrar(`<div class="card" style="text-align:center">
        <span class="he grande">חֲזַק</span><p class="tr">ḥăzaq · «¡sé fuerte!»</p>
        <h2>Repaso terminado</h2><p>Repasaste ${hechas} ${hechas === 1 ? 'tarjeta' : 'tarjetas'}.</p>
        <a class="btn primario" href="#/">Volver al inicio</a></div>`);
    }
    const id = cola[0], t = E.tarjetas[id];
    mostrar(`
      <p class="muted chico" style="text-align:center">${libre ? 'Práctica libre · ' : ''}Quedan ${cola.length}</p>
      <div class="card tarjeta-repaso">
        <span class="he enorme" lang="he">${esc(t.f)}</span>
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

/* ---------------- Alefato (consulta) ---------------- */

async function vistaAlefato() {
  const A = await cargarJSON('alefato.json');
  mostrar(`
    <h2>Alefato</h2>
    <p class="muted">Las 22 consonantes, sus formas finales y las vocales. La transliteración es la que usan los análisis léxicos.</p>
    <div class="card"><div class="rejilla">${A.letras.map(l => `
      <div class="letra">${botonAudio(l.he, l.audio)}
        <span class="he" lang="he">${esc(l.he)}${l.final ? ` <small style="display:inline;font-size:.6em">${esc(l.final)}</small>` : ''}</span>
        <b>${esc(l.nombre)}</b><span class="tr">${esc(l.tr)}</span><small>${esc(l.sonido)}</small></div>`).join('')}
    </div></div>
    <h2>Vocales</h2>
    <div class="card"><div class="tabla-envoltura"><table>
      <thead><tr><th>Signo</th><th>Nombre</th><th>Translit.</th><th>Suena</th></tr></thead>
      <tbody>${A.vocales.map(v => `<tr><td>${esc(v.he)}</td><td>${esc(v.nombre)}</td><td class="tr">${esc(v.tr)}</td><td>${esc(v.sonido)}</td></tr>`).join('')}</tbody>
    </table></div></div>
    <h2>Otros signos</h2>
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
    <input class="buscar" type="search" placeholder="Buscar un término (piel, constructo, LXX…)" id="q">
    <div class="card" id="lista">${G.map(fila).join('')}</div>`);
  const sinTildes = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  $('#q').oninput = e => {
    const q = sinTildes(e.target.value.toLowerCase().trim());
    $$('.termino').forEach(t => { t.hidden = q && !sinTildes(t.dataset.buscar).includes(q); });
  };
}

/* ---------------- Ajustes ---------------- */

function vistaAjustes() {
  const nT = Object.keys(E.tarjetas).length, nL = Object.values(E.lecciones).filter(l => l.completada).length;
  mostrar(`
    <h2>Ajustes</h2>
    ${tarjetaCuenta()}
    <div class="card">
      <label class="ajuste"><span><b>Audio</b><br><span class="muted chico">${vozHe ? `Voz del sistema: ${esc(vozHe.name)} (pronunciación israelí moderna).` : 'Este dispositivo no tiene una voz en hebreo instalada.'}</span></span>
        <input type="checkbox" id="audio" ${E.ajustes.audio ? 'checked' : ''}></label>
    </div>
    <div class="card">
      <h3>Tu progreso</h3>
      <p class="muted chico">${nL} lecciones completadas y ${nT} tarjetas. ${S ? 'Se guarda en este dispositivo y en tu cuenta.' : 'Se guarda solo en este dispositivo: haz un respaldo para pasarlo a otro.'}</p>
      <div class="fila-botones">
        <button class="btn" id="exportar">Exportar respaldo</button>
        <label class="btn" for="archivo">Importar respaldo</label>
      </div>
      <input type="file" id="archivo" accept="application/json" hidden>
      <button class="btn" id="borrar" style="color:var(--mal)">Borrar todo mi progreso</button>
    </div>
    <div class="card">
      <h3>Acerca de</h3>
      <p class="chico">Alef enseña hebreo bíblico para leer el texto del Antiguo Testamento y entender los análisis léxicos de los versículos. Texto hebreo cotejado con TAHOT, de STEPBible.org (CC BY 4.0), basado en el códice de Leningrado. Fuente: Noto Serif Hebrew (SIL OFL).</p>
    </div>`);
  $('#audio').onchange = e => { E.ajustes.audio = e.target.checked; guardar(); };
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
    if (confirm(`¿Borrar todas tus lecciones completadas y tarjetas${S ? ', también en tu cuenta y en tus otros dispositivos' : ''}? Esta acción no se puede deshacer.`)) {
      E = { ...estadoInicial(), desde: Date.now() }; guardar(); location.hash = '#/';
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
router();
iniciarCuentas();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
