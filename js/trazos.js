'use strict';
/* Alef · trazos: geometría y revisión de la escritura. No toca la pantalla, para poder probarlo con
   «node herramientas/probar-trazos.mjs». Las letras viven en un cuadro de 1000 × 1000 (contenido/<curso>/trazos.json).

   Cómo se revisa un intento:
   - cobertura: qué parte del modelo tiene tinta cerca;
   - desvío: a qué distancia del modelo pasa la tinta, y cuánta queda fuera;
   - recorrido: si la tinta avanza a lo largo del trazo sin saltar de una parte a otra (un garabato salta mucho);
   - dirección: si la tinta avanza en el sentido de cada trazo;
   - orden: solo da un consejo; nunca quita estrellas.
   El nivel (suave, normal, exigente) cambia el margen y lo que se pide para aprobar y para cada estrella.
   De memoria se compara también con las letras parecidas, para no dar por buena una resh cuando se pedía dálet. */

const Trazos = (() => {
  const PASO = 12;                    // separación entre puntos al comparar
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* Curva suave que pasa por los puntos (Catmull-Rom). Un punto repetido marca una esquina. */
  function curva(p) {
    const s = [];
    for (let i = 0; i < p.length - 1; i++) {
      const b = p[i], c = p[i + 1];
      if (dist(b, c) === 0) continue;
      const a = p[i - 1] || b, d = p[i + 2] || c;
      for (let k = 0; k < 16; k++) {
        const t = k / 16, t2 = t * t, t3 = t2 * t;
        s.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
      }
    }
    s.push(p[p.length - 1]);
    return s;
  }
  const largo = p => p.reduce((n, q, i) => i ? n + dist(p[i - 1], q) : 0, 0);
  function muestrear(p, paso = PASO) { // puntos a distancia pareja: la velocidad de la mano no cuenta
    if (!p.length) return [];
    const s = [[p[0][0], p[0][1]]];
    let falta = paso;
    for (let i = 1; i < p.length; i++) {
      let a = p[i - 1], d = dist(a, p[i]);
      while (d >= falta) {
        const t = falta / d;
        a = [a[0] + (p[i][0] - a[0]) * t, a[1] + (p[i][1] - a[1]) * t];
        s.push(a); d = dist(a, p[i]); falta = paso;
      }
      falta -= d;
    }
    return s;
  }
  const modelo = puntos => muestrear(curva(puntos));

  function rumbo(p, i) {              // sentido del trazo en un punto
    const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], d = dist(a, b) || 1;
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  }
  function caja(ps) {
    const x = ps.map(p => p[0]), y = ps.map(p => p[1]);
    const x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
    return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  /* De memoria no hay guía: se perdona que la letra salga más grande, más pequeña o corrida. */
  function encajar(tinta, trazos) {
    const u = caja(tinta.flat()), m = caja(trazos.flat());
    const lim = v => Math.min(2.2, Math.max(.6, v));
    const k = lim(Math.max(m.w, m.h) / Math.max(u.w, u.h, 1));
    const suave = v => Math.min(1.2, Math.max(.84, v));
    const kx = k * suave(m.w / Math.max(u.w * k, 1)), ky = k * suave(m.h / Math.max(u.h * k, 1));
    return tinta.map(t => t.map(p => [m.cx + (p[0] - u.cx) * kx, m.cy + (p[1] - u.cy) * ky]));
  }

  /* radio: margen alrededor del modelo. cob, prec, par y rec son mínimos; hueco, rel y exceso, máximos.
     duda: cuánto más debe parecerse a otra letra para no aprobar; con menos de eso (desde .2) solo se avisa. e2 y e3: [cobertura, precisión, desvío] para dos y tres estrellas. */
  const NIVELES = {
    suave: { radio: 1.3, exceso: 2.2, par: .66, rec: .62, parte: .6, cob: .74, hueco: .17, prec: .74, rel: .72, parecido: 3.05, duda: .9, e2: [.8, .86, .5], e3: [.9, .94, .33] },
    normal: { radio: 1.15, exceso: 1.9, par: .7, rec: .7, parte: .55, cob: .76, hueco: .16, prec: .78, rel: .65, parecido: 3.25, duda: .5, e2: [.85, .88, .46], e3: [.93, .96, .28] },
    exigente: { radio: 1, exceso: 1.7, par: .74, rec: .76, parte: .6, cob: .8, hueco: .12, prec: .8, rel: .6, parecido: 3.45, duda: .3, e2: [.88, .9, .42], e3: [.95, .97, .22] },
  };

  const HACIA = { arriba: 'más arriba', abajo: 'más abajo', izq: 'más a la izquierda', der: 'más a la derecha' };
  function hacia(de, a) {
    const dx = a[0] - de[0], dy = a[1] - de[1];
    return Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? HACIA.arriba : HACIA.abajo) : (dx < 0 ? HACIA.izq : HACIA.der);
  }

  function comparar(tinta, definicion, { radio, encaje, N }) {
    const trazos = definicion.map(t => modelo(t.puntos));
    let t = tinta.filter(s => s.length).map(s => muestrear(s)).filter(s => s.length > 2);
    if (!t.length) return { aprobado: false, estrellas: 0, nota: 0, mensajes: ['Escribe la letra completa y toca «Listo».'] };
    if (encaje) t = encajar(t, trazos).map(s => muestrear(s));
    const ref = trazos.flatMap((s, k) => s.map((p, i) => ({ p, k, i, r: rumbo(s, i), cerca: Infinity })));
    const por = trazos.map(() => ({ puntos: 0, sentido: 0, tiempo: 0, primero: null, ultimo: null }));

    // Cada punto de tinta se asigna al punto del modelo que mejor combina cercanía y rumbo (así se distinguen los cruces).
    let total = 0, dentro = 0, desvio = 0, alineado = 0, reloj = 0, seguidos = 0, pares = 0;
    for (const s of t) for (let i = 0, antes = []; i < s.length; i++) {
      const p = s[i], r = rumbo(s, i);
      total++; reloj++;
      let mejor = null, costo = Infinity, minimo = Infinity;
      for (const q of ref) {
        const d = dist(p, q.p);
        if (d < minimo) minimo = d;
        if (d > radio) continue;
        const al = Math.abs(r[0] * q.r[0] + r[1] * q.r[1]);
        if (al > .5 && d < q.cerca) q.cerca = d;
        const c = d + (1 - al) * radio;
        if (c < costo) { costo = c; mejor = q; }
      }
      desvio += Math.min(minimo, radio * 2);
      antes.push(mejor);
      if (i > 3) { const q = antes[i - 4]; pares++; if (q && mejor && q.k === mejor.k && Math.abs(q.i - mejor.i) <= 10) seguidos++; }
      if (!mejor) continue;
      dentro++;
      const giro = r[0] * mejor.r[0] + r[1] * mejor.r[1], w = por[mejor.k];
      alineado += Math.abs(giro);
      w.puntos++; w.sentido += giro; w.tiempo += reloj;
      w.primero ??= p; w.ultimo = p;
    }
    desvio /= total;
    const cubierto = q => q.cerca <= radio;
    const cobertura = ref.filter(cubierto).length / ref.length;
    const precision = dentro / total;
    const paralelo = dentro ? alineado / dentro : 0;
    const recorrido = pares ? seguidos / pares : 0;
    const exceso = total / ref.length;
    let hueco = 0;                    // el tramo seguido más largo que quedó sin escribir
    for (let i = 0, n = 0; i < ref.length; i++) { n = cubierto(ref[i]) ? 0 : i && ref[i].k !== ref[i - 1].k ? 1 : n + 1; hueco = Math.max(hueco, n / ref.length); }
    const parte = trazos.map((s, k) => { const v = ref.filter(q => q.k === k); return v.filter(cubierto).length / v.length; });
    const alReves = definicion.map((d, k) => !d.libre && por[k].puntos > 4 && por[k].sentido / por[k].puntos < -.25);
    const tiempos = por.map(w => w.puntos ? w.tiempo / w.puntos : 0);
    const otroOrden = tiempos.some((x, k) => k && x && tiempos[k - 1] && x < tiempos[k - 1]);

    const rel = desvio / radio;
    const garabato = exceso > N.exceso || paralelo < N.par || recorrido < N.rec;
    const parecido = cobertura + precision + paralelo + recorrido - rel / 2;   // de 0 a 4; una letra temblorosa pasa de 3,5
    const falta = parte.findIndex(x => x < N.parte);
    const clave = definicion.every((d, k) => !d.clave || parte[k] >= .85);   // un trazo sin el cual sería otra letra
    const aprobado = !garabato && falta < 0 && clave && cobertura >= N.cob && hueco <= N.hueco && precision >= N.prec && rel <= N.rel && parecido >= N.parecido;
    let estrellas = 0;
    if (aprobado) {
      estrellas = 1;
      const llega = ([c, p, d]) => cobertura >= c && precision >= p && rel <= d;
      if (llega(N.e2)) estrellas = 2;
      if (llega(N.e3)) estrellas = 3;
      if (alReves.some(Boolean)) estrellas = Math.min(estrellas, 2);
    }

    // Consejos: primero lo que más ayuda. Como mucho dos.
    const m = [], uno = definicion.length === 1;
    if (garabato) m.push(exceso > 1.3 ? 'Hay más líneas de las que lleva la letra. Bórrala y prueba despacio.'
      : exceso < .75 ? 'Parece que quedó incompleta. Mira el modelo y prueba otra vez.'
      : 'Todavía no se parece a la letra. Mira el modelo y prueba despacio.');
    else {
      const faltan = uno ? [] : definicion.filter((_, k) => parte[k] < .25).map(d => d.nombre);
      if (faltan.length) m.push(`${faltan.length > 1 ? 'Faltan' : 'Falta'} ${faltan.join(' y ')}.`);
      for (let k = 0; k < trazos.length && m.length < 2; k++) {
        const v = ref.filter(q => q.k === k), w = por[k];
        if (!w.puntos || parte[k] < .25) continue;
        const ini = v.findIndex(cubierto), fin = v.length - 1 - v.map(cubierto).lastIndexOf(true);
        const sobra = Math.max(3, v.length * (aprobado ? .07 * N.radio ** 2 : .07)), cual = uno ? '' : ` en ${definicion[k].nombre}`;
        const [a, z] = w.sentido < 0 ? [w.ultimo, w.primero] : [w.primero, w.ultimo];
        if (ini > sobra) m.push(`${alReves[k] ? 'Esa punta va' : 'Empieza'} ${hacia(a, v[0].p)}${cual}.`);
        else if (fin > sobra) m.push(`Llega ${hacia(z, v[v.length - 1].p)}${cual}.`);
        else if (parte[k] < N.cob) m.push(`Sigue mejor la forma${uno ? ' de la letra' : ` de ${definicion[k].nombre}`.replace(' de el ', ' del ')}.`);
      }
      if (!m.length && !aprobado) m.push('Vas cerca, pero todavía se aleja del modelo. Prueba más despacio.');
      if (!m.length && estrellas < 2) m.push('Te alejaste un poco del modelo. Prueba más despacio.');
      const rev = alReves.findIndex(Boolean);
      if (rev >= 0 && m.length < 2) {
        const v = trazos[rev];
        m.push(`${uno ? 'La forma va bien, pero se escribe en el otro sentido' : `Haz ${definicion[rev].nombre} en el otro sentido`}: empieza ${hacia(v[v.length - 1], v[0])}.`);
      } else if (otroOrden && aprobado && m.length < 2) m.push('Lo hiciste en otro orden. También vale; el sugerido es el de los números.');
    }
    const nota = (aprobado ? 10 : 0) + estrellas + cobertura + precision - rel - (alReves.some(Boolean) ? .5 : 0);
    return { aprobado, estrellas, nota, mensajes: m, cobertura, precision, desvio, paralelo, recorrido, parecido, hueco, exceso, parte, alReves, otroOrden };
  }

  /* Margen permitido: proporcional al tamaño de la letra, para que una letra pequeña como α no lo perdone todo. */
  function radioDe(letra) {
    const c = caja(letra.trazos.flatMap(d => modelo(d.puntos)));
    return Math.min(62, Math.max(46, (c.w + c.h) * .062));
  }

  /* Revisa un intento. tinta: lista de trazos, cada uno con puntos [x, y]. Prueba el modelo y sus variantes y se queda con la mejor. */
  function evaluar(tinta, letra, { memoria = false, nivel = 'exigente', otras = [] } = {}) {
    const N = NIVELES[nivel] || NIVELES.suave;
    const probar = l => {
      const op = { radio: radioDe(l) * (memoria ? Math.max(1.2, N.radio * .95) : N.radio), encaje: memoria, N };
      return [l.trazos, ...(l.variantes || [])].map(d => comparar(tinta, d, op)).reduce((a, b) => b.nota > a.nota ? b : a);
    };
    const r = probar(letra);
    if (!memoria || !r.aprobado) return r;
    // ¿Se parece claramente más a otra letra? Se mide con el mismo margen en todas.
    const calza = l => { const k = { radio: 60, encaje: true, N: NIVELES.exigente }; return Math.max(...[l.trazos, ...(l.variantes || [])].map(d => { const c = comparar(tinta, d, k); return (c.parecido || 0) - c.desvio / 60 + Math.min(...(c.parte || [0])); })); };
    const mia = calza(letra);
    let otra = null, mejor = mia + .2;
    for (const l of otras) if (l !== letra) { const c = calza(l); if (c > mejor) { mejor = c; otra = l; } }
    if (!otra) return r;
    if (mejor - mia >= N.duda) return { ...r, aprobado: false, estrellas: 0, otra: otra.id, mensajes: [`Se parece más a ${otra.nombre} (${otra.letra}). Mira en qué se diferencian.`] };
    return { ...r, estrellas: 1, otra: otra.id, mensajes: [`Cuidado: podría confundirse con ${otra.nombre} (${otra.letra}).`] };
  }

  /* Durante el calco: qué trazo toca ahora (el primero que aún no tiene tinta encima). */
  function siguiente(tinta, letra) {
    const radio = radioDe(letra) * NIVELES.normal.radio, t = tinta.flatMap(s => muestrear(s));
    return letra.trazos.findIndex(d => { const v = modelo(d.puntos); return v.filter(p => t.some(q => dist(p, q) <= radio)).length / v.length < .8; });
  }

  return { NIVELES, curva, modelo, muestrear, evaluar, siguiente, rumbo, largo, encajar, caja };
})();
if (typeof module !== 'undefined') module.exports = Trazos;
