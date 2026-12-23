/* Prueba la revisión de la escritura con trazos sintéticos: buenos, torcidos, al revés, incompletos, garabatos y letras cambiadas.
   Uso: node herramientas/probar-trazos.mjs [-v] [semilla] [suave|normal|exigente] [hebreo|griego]   (sin nivel o curso, prueba todos;
   son varios minutos: conviene lanzar cada nivel y curso a la vez) */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const T = createRequire(import.meta.url)('../js/trazos.js');
const raiz = new URL('../', import.meta.url);
const cursos = ['hebreo', 'griego'].map(c => JSON.parse(readFileSync(new URL(`contenido/${c}/trazos.json`, raiz))).letras);
const pedido = ['hebreo', 'griego'].findIndex(c => process.argv.includes(c));
const letras = pedido < 0 ? cursos.flat() : cursos[pedido];
const hermanas = l => cursos.find(c => c.includes(l)).filter(o => o.grupo === l.grupo);
const ver = process.argv.includes('-v');

const niveles = Object.keys(T.NIVELES).filter(k => process.argv.includes(k));
let nivel = '';
let semilla = +(process.argv.find(a => /^\d+$/.test(a)) || 7);
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const base = l => l.trazos.map(t => T.modelo(t.puntos));
// Mano humana: ondulación lenta, no ruido punto a punto.
const mano = (ts, amp) => ts.map(t => {
  const [a, b, c, d] = [azar(), azar(), azar(), azar()].map(x => x * 6.28), dx = (azar() - .5) * amp, dy = (azar() - .5) * amp;
  return t.map(([x, y], i) => [x + dx + amp * .6 * Math.sin(i / 9 + a) + amp * .25 * Math.sin(i / 3 + b), y + dy + amp * .6 * Math.sin(i / 10 + c) + amp * .25 * Math.sin(i / 3.4 + d)]);
});
const mover = (ts, f) => ts.map(t => t.map(f));
const girar = (ts, g) => { const c = T.caja(ts.flat()), r = g * Math.PI / 180; return mover(ts, ([x, y]) => [c.cx + (x - c.cx) * Math.cos(r) - (y - c.cy) * Math.sin(r), c.cy + (x - c.cx) * Math.sin(r) + (y - c.cy) * Math.cos(r)]); };
const garabato = (l, n, denso) => { const c = T.caja(base(l).flat()), s = []; let p = [c.cx, c.cy]; for (let i = 0; i < n; i++) { const q = [c.x0 + azar() * c.w, c.y0 + azar() * c.h]; for (let k = 0; k < denso; k++) s.push([p[0] + (q[0] - p[0]) * k / denso, p[1] + (q[1] - p[1]) * k / denso]); p = q; } return [s]; };
const zigzag = l => { const c = T.caja(base(l).flat()), s = []; for (let y = c.y0, k = 0; y <= c.y1; y += 45, k++) for (let i = 0; i <= 20; i++) s.push([k % 2 ? c.x1 - c.w * i / 20 : c.x0 + c.w * i / 20, y + 45 * i / 20]); return [s]; };
const ovalo = l => { const c = T.caja(base(l).flat()); return [Array.from({ length: 80 }, (_, i) => [c.cx + c.w / 2 * Math.cos(i / 12.6), c.cy + c.h / 2 * Math.sin(i / 12.6)])]; };

let mal = 0, n = 0, azarosos = 0, colados = 0;    // una línea al azar puede, muy rara vez, parecerse de verdad a la letra
const pide = (l, nombre, tinta, ok, op) => {
  const r = T.evaluar(tinta, l, { ...op, nivel, otras: hermanas(l) }), bien = ok(r);
  n++; if (!bien) mal++;
  if (ver || !bien) console.log(`${bien ? 'ok ' : 'MAL'} ${nivel} ${l.letra} ${(op?.memoria ? 'memoria · ' : '') + nombre}`.padEnd(42), `★${r.estrellas}`, ['cobertura', 'precision', 'desvio', 'paralelo', 'recorrido', 'hueco', 'exceso'].map(k => `${k.slice(0, 3)} ${r[k]?.toFixed(2)}`).join(' '), '|', r.mensajes.join(' '));
};
// Formas que de verdad son iguales a otra más simple: un óvalo es una ómicron, media iota es otra iota.
const REDONDAS = 'סםטכοΟΩΘσυφΦ', SIMPLES = 'ΙΓΞיו';
const GEMELAS = ['בכ', 'דר', 'הח', 'חת', 'ζξ', 'οσ', 'φψ', 'ΝΗ'];   // calcando, el nivel suave no las separa; de memoria sí avisa
const tercera = r => r.estrellas < 3;            // con guía y nivel suave se perdona mucho, pero nunca con la nota más alta
const no = r => !r.aprobado, si = r => r.aprobado;

for (nivel of niveles.length ? niveles : Object.keys(T.NIVELES)) for (const l of letras) for (const op of [{}, { memoria: true }]) {
  const b = base(l), cj = T.caja(b.flat()), tiembla = Math.min(34, (cj.w + cj.h) * .038);   // el temblor crece con la letra
  pide(l, 'exacto', b, r => r.estrellas === 3 && !r.mensajes.length, op);
  for (let i = 0; i < 12; i++) pide(l, 'buena mano', mano(b, 14), r => r.estrellas >= 2, op);
  for (let i = 0; i < 12; i++) pide(l, 'mano temblorosa', mano(b, tiembla), r => r.aprobado || (l.letra === 'ד' && !!r.otra), op);
  if (!l.trazos.every(t => t.libre) && !'טργ'.includes(l.letra)) pide(l, 'al revés', b.map(t => [...t].reverse()), r => r.aprobado && r.estrellas <= 2 && /otro sentido/.test(r.mensajes.join()), op);
  if (b.length > 1) {
    pide(l, 'otro orden', [...b].reverse(), r => r.estrellas === 3 && /También vale/.test(r.mensajes.join()), op);
    b.forEach((_, k) => pide(l, `sin el trazo ${k + 1}`, b.filter((_, j) => j !== k), no, op));
  }
  if (!op.memoria || !SIMPLES.includes(l.letra)) pide(l, 'a medias', b.map(t => t.slice(0, t.length * .5 | 0)), nivel === 'exigente' ? no : tercera, op);
  pide(l, 'levantando el lápiz', b.flatMap(t => [t.slice(0, t.length / 2 | 0), t.slice(t.length / 2 | 0)]), r => r.estrellas >= 2, op);
  if (!op.memoria) {
    pide(l, 'corrido 120', mover(b, ([x, y]) => [x + 120, y + 60]), no, op);
    if (nivel === 'exigente' && T.largo(b[0]) > 420 && b.length === 1 && l.letra !== 'ξ' && !REDONDAS.includes(l.letra)) pide(l, 'empieza tarde', b.map((t, k) => k ? t : t.slice(t.length * .22 | 0)), r => r.mensajes.length && r.estrellas < 3, op);
  } else {
    pide(l, 'chica y corrida', mover(b, ([x, y]) => [x * .65 + 200, y * .65 + 60]), r => r.estrellas >= 2, op);
    pide(l, 'algo inclinada', girar(b, l.letra === 'ן' ? 3 : 6), si, op);
  }
  if (!(REDONDAS + 'י').includes(l.letra)) pide(l, 'inclinada 35°', girar(b, 35), nivel === 'suave' ? tercera : no, op);
  if (l.letra !== 'Ι') for (let i = 0; i < 40; i++) pide(l, 'garabato', garabato(l, 4 + i % 16, 18), r => (azarosos++, r.aprobado && colados++, r.estrellas < (nivel === 'exigente' ? 2 : 3)), op);
  if (l.letra !== 'Ι') pide(l, 'zigzag', zigzag(l), no, op);
  if (!(REDONDAS + 'Ι').includes(l.letra)) pide(l, 'óvalo', ovalo(l), nivel === 'exigente' ? no : tercera, op);
  pide(l, 'línea', [[[200, 200], [800, 800]]], no, op);
  pide(l, 'un punto', [[[500, 500]]], no, op);
  pide(l, 'vacío', [], no, op);
  for (const o of hermanas(l)) if (o !== l) pide(l, `escribió ${o.letra}`, base(o), op.memoria ? r => !r.aprobado || (r.estrellas === 1 && !!r.otra) : nivel !== 'exigente' && GEMELAS.some(g => g.includes(o.letra) && g.includes(l.letra)) ? () => true : tercera, op);
  for (const v of l.variantes || []) pide(l, 'variante', v.map(t => T.modelo(t.puntos)), r => r.estrellas === 3 && !r.mensajes.length, op);
  if (l.id === 'h-bet') pide(l, 'base de izquierda a derecha', [b[0], [...b[1]].reverse()], r => r.estrellas === 3 && !r.mensajes.length, op);
}
console.log(`${n - mal} de ${n} pruebas bien.`);
console.log(`Garabatos al azar que aprobaron con una estrella: ${colados} de ${azarosos}.`);
const techo = { suave: .02, normal: .008, exigente: .003 }[niveles.length === 1 ? niveles[0] : 'suave'];
if (colados / azarosos > techo) mal++;
process.exit(mal ? 1 : 0);
