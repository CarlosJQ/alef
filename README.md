# Alef · Hebreo y griego bíblico

App web instalable para aprender hebreo y griego bíblico desde cero: lecciones cortas, ejercicios, repaso espaciado y un glosario de los términos que aparecen en los análisis léxicos de versículos de la Biblia.

## Cómo probarla en tu computadora

```bash
python3 -m http.server 8000
```

Luego abre <http://localhost:8000>.

## Estructura

| Carpeta / archivo | Contenido |
|---|---|
| `index.html`, `css/`, `js/app.js` | El motor: no depende del idioma |
| `contenido/hebreo/curso.json` | Módulos y lecciones (`"disponible": true` las activa) |
| `contenido/hebreo/lecciones/lNN.json` | Una lección: tarjetas y pasos |
| `contenido/griego/` | El curso de griego, con la misma forma: lecciones `gNN.json` y tarjetas con id `gr:…` |
| `contenido/hebreo/alfabeto.json` | Tabla de consulta de letras y vocales |
| `contenido/hebreo/glosario.json` | Glosario del análisis léxico |
| `contenido/<curso>/trazos.json` | Letras del taller «Escribir»: línea central de cada trazo, en orden, y sus fuentes; trazos básicos (`ejercicios`) y letras parecidas (`pares`) |
| `js/trazos.js`, `js/escribir.js`, `js/planas.js` | Revisión de la escritura, taller y planas |
| `sw.js` | Uso sin conexión. **Al añadir lecciones, sube `VERSION` y ajusta el número de lecciones en `ARCHIVOS`.** |

## Tipos de paso de una lección

- `texto`: explicación con HTML (`titulo`, `html`)
- `tarjetas`: muestra tarjetas de la lección (`ids` opcional)
- `tabla`: `columnas` y `filas`
- `ejemplo`: versículo (`he`, `tr`, `es`, `ref`, `palabras` opcional)
- `opcion`: pregunta de opción múltiple (`pregunta`, `mostrar`, `opciones`, `correcta`, `explica`)
- `emparejar`: `pares` de dos columnas
- `quiz`: genera `n` preguntas a partir de las tarjetas (`ids` opcional)

El texto hebreo o griego se detecta solo y se muestra con la fuente y dirección correctas.

## Escribir (en prueba)

Taller de caligrafía con Apple Pencil, dedo o ratón: 27 letras hebreas (con las finales) y 49 griegas (minúsculas, ς y mayúsculas).

- Cada letra vive en un cuadro de 1000 × 1000; sus puntos se superponen a la letra impresa (`fuente` y `origen`). Si `origen` baja o sube respecto a `base`, los renglones se corren igual. Un punto repetido marca una esquina, `"libre": true` acepta los dos sentidos, `"clave": true` exige ese trazo (sin él sería otra letra) y `variantes` admite otras formas de escribirla.
- Nivel de exigencia: Suave (por defecto), Normal o Exigente. Los márgenes están en `NIVELES`, en `js/trazos.js`; la elección se guarda en cada dispositivo.
- Planas: hojas optativas para repetir letras, trazos básicos, letras parecidas, vocales y palabras. No cambian las estrellas. Se guardan en el dispositivo, las 3 últimas de cada práctica.
- Antes de publicar un cambio: `node herramientas/probar-trazos.mjs` (admite nivel y curso, para lanzar varias pruebas a la vez).

## Progreso

Se guarda en el dispositivo (localStorage). Desde Ajustes se puede exportar e importar un respaldo.

## Cuentas (opcional)

Con `js/config.js` completo, cada persona puede crear una cuenta y su avance se une entre dispositivos (`js/cuentas.js`, Firebase Authentication y Firestore, sin librerías). Con `js/config.js` vacío, la app funciona sin cuentas.

- `firebase/firestore.rules`: reglas de seguridad; se pegan en la consola de Firebase. Cada persona accede solo a su documento `usuarios/{uid}`.
- Administradores: un documento `admins/{uid}` creado a mano en la consola. Pueden ver el avance de todos, no modificarlo.
- `node herramientas/firebase-simulado.mjs`: versión de prueba con un Firebase simulado.

## Fuentes

Texto hebreo cotejado con TAHOT, de [STEPBible.org](https://www.stepbible.org) (CC BY 4.0), basado en el códice de Leningrado. Para repetir el cotejo: `python3 herramientas/cotejar.py CARPETA_CON_TAHOT`. Texto griego cotejado con TAGNT, también de STEPBible.org (CC BY 4.0): `python3 herramientas/cotejar-griego.py CARPETA_CON_TAGNT`. Fuentes tipográficas: Noto Serif Hebrew y Gentium Plus (SIL Open Font License).
