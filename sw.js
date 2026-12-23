/* Service worker: guarda la app para usarla sin conexión.
   Al publicar contenido nuevo, cambia VERSION y ajusta el número de lecciones de cada curso en ARCHIVOS. */
const VERSION = 'alef-v16';
const lecciones = (curso, letra, n) => Array.from({ length: n }, (_, i) => `contenido/${curso}/lecciones/${letra}${String(i + 1).padStart(2, '0')}.json`);
const ARCHIVOS = [
  './', 'index.html', 'css/app.css', 'js/config.js', 'js/cuentas.js', 'js/trazos.js', 'js/escribir.js', 'js/planas.js', 'js/app.js', 'manifest.webmanifest',
  'img/icono.svg', 'img/icono-180.png', 'img/icono-192.png', 'img/icono-512.png',
  ...['hebreo', 'griego'].flatMap(c => ['curso', 'alfabeto', 'glosario', 'trazos'].map(a => `contenido/${c}/${a}.json`)),
  ...lecciones('hebreo', 'l', 63), ...lecciones('griego', 'g', 63),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Archivos propios: primero la red (para recibir contenido nuevo), y la copia guardada si no hay conexión.
// Fuentes de Google: primero la copia guardada.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then(r => { const copia = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); return r; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
    );
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.match(e.request).then(r => r || fetch(e.request).then(res => {
        const copia = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); return res;
      }))
    );
  }
});
