# Alef · Hebreo bíblico

App web instalable para aprender hebreo bíblico desde cero: lecciones cortas, ejercicios, repaso espaciado y un glosario de los términos que aparecen en los análisis léxicos de versículos del Antiguo Testamento.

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
| `contenido/hebreo/alefato.json` | Tabla de consulta de letras y vocales |
| `contenido/hebreo/glosario.json` | Glosario del análisis léxico |
| `sw.js` | Uso sin conexión. **Al añadir lecciones, sube `VERSION` y ajusta el número de lecciones en `ARCHIVOS`.** |

## Tipos de paso de una lección

- `texto`: explicación con HTML (`titulo`, `html`)
- `tarjetas`: muestra tarjetas de la lección (`ids` opcional)
- `tabla`: `columnas` y `filas`
- `ejemplo`: versículo (`he`, `tr`, `es`, `ref`, `palabras` opcional)
- `opcion`: pregunta de opción múltiple (`pregunta`, `mostrar`, `opciones`, `correcta`, `explica`)
- `emparejar`: `pares` de dos columnas
- `quiz`: genera `n` preguntas a partir de las tarjetas (`ids` opcional)

El texto hebreo se detecta solo y se muestra con la fuente y dirección correctas.

## Progreso

Se guarda en el dispositivo (localStorage). Desde Ajustes se puede exportar e importar un respaldo.

## Fuentes

Texto hebreo cotejado con TAHOT, de [STEPBible.org](https://www.stepbible.org) (CC BY 4.0), basado en el códice de Leningrado. Para repetir el cotejo: `python3 herramientas/cotejar.py CARPETA_CON_TAHOT`. Fuente tipográfica: Noto Serif Hebrew (SIL Open Font License).
