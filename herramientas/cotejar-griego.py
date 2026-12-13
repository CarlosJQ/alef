#!/usr/bin/env python3
"""Coteja el griego de las lecciones con TAGNT (STEPBible, CC BY 4.0).

Uso: python3 herramientas/cotejar-griego.py CARPETA_CON_TAGNT [g01 g02 ...]
- Avisa de palabras que no existen como forma o lema del Nuevo Testamento.
- Comprueba que cada paso "ejemplo" con "ref" sea texto seguido de ese versículo.
- Comprueba que toda frase griega de tres palabras o más esté seguida en algún versículo.
- Recalcula la transliteración de ejemplos, tarjetas y desgloses, y avisa si difiere.
- Comprueba los análisis declarados en control.cotejo y la estructura de cada ejercicio.
"""
import glob, json, os, re, sys, unicodedata

LIBROS = {'Mateo':'Mat','Marcos':'Mrk','Lucas':'Luk','Juan':'Jhn','Hechos':'Act','Romanos':'Rom','1 Corintios':'1Co','2 Corintios':'2Co',
 'Gálatas':'Gal','Efesios':'Eph','Filipenses':'Php','Colosenses':'Col','1 Tesalonicenses':'1Th','2 Tesalonicenses':'2Th','1 Timoteo':'1Ti',
 '2 Timoteo':'2Ti','Tito':'Tit','Filemón':'Phm','Hebreos':'Heb','Santiago':'Jas','1 Pedro':'1Pe','2 Pedro':'2Pe','1 Juan':'1Jn',
 '2 Juan':'2Jn','3 Juan':'3Jn','Judas':'Jud','Apocalipsis':'Rev'}
PALABRA = '[Ͱ-Ͽἀ-῿̀-ͯ]+’?'
LETRAS = dict(zip('αβγδεζηθικλμνξοπρστυφχψως', ['a','b','g','d','e','z','ē','th','i','k','l','m','n','x','o','p','r','s','t','y','ph','ch','ps','ō','s']))

def norma(s):
    """Minúsculas y sin distinguir el acento grave del agudo."""
    s = unicodedata.normalize('NFD', s.replace('᾽', '’').replace('ʼ', '’')).replace('̀', '́')
    return unicodedata.normalize('NFC', s).lower()

def una(s):
    """Quita el segundo acento que una palabra recibe de una enclítica (ἄνθρωπός)."""
    d = unicodedata.normalize('NFD', s)
    ac = [i for i, c in enumerate(d) if c in '́͂']
    if len(ac) > 1: d = d[:ac[-1]] + d[ac[-1] + 1:]
    return unicodedata.normalize('NFC', d)

def translitera(texto):
    def palabra(m):
        g = []
        for c in unicodedata.normalize('NFD', m[0]):
            if c.lower() in LETRAS: g.append([c, set()])
            elif unicodedata.combining(c) and g: g[-1][1].add(c)
        salida, aspera = [], False
        for i, (c, marcas) in enumerate(g):
            b = c.lower(); t = LETRAS[b]
            ant = g[i-1][0].lower() if i else ''
            if b == 'υ' and ant in 'αεηοω' and ant and '̈' not in marcas: t = 'u'
            if b == 'ι' and '̈' in marcas: t = 'ï'
            if b == 'γ' and i + 1 < len(g) and g[i+1][0].lower() in 'γκξχ': t = 'n'
            if b == 'ρ' and '̔' in marcas: t = 'rh'
            elif '̔' in marcas: aspera = True
            salida.append(t.capitalize() if c != b and c != 'ς' else t)
        r = ''.join(salida)
        if aspera: r = ('H' + r[0].lower() + r[1:]) if r[0].isupper() else 'h' + r
        return r
    s = re.sub(PALABRA.replace('’?', ''), palabra, unicodedata.normalize('NFC', texto))
    return s.replace(';', '?').replace('·', ';')

def datos(carpeta):
    """Lista de (cita, palabra, etiqueta, lema, strong, forma limpia, ¿está en el texto crítico?)."""
    salida = []
    for f in sorted(glob.glob(os.path.join(carpeta, 'TAGNT_*.txt'))):
        for ln in open(f, encoding='utf-8'):
            ln = unicodedata.normalize('NFC', ln)      # el signo de pregunta griego (U+037E) pasa a «;»
            m = re.match(r'^([1-3]?[A-Za-z]+\.\d+\.\d+)\S*#\d+=(\S*)\t([^\t]+?) \(', ln)
            if not m: continue
            col = ln.split('\t'); g, et = col[3].split('=')[:2]; w = m[3].replace('᾽', '\u2019')
            forma = (re.findall(PALABRA, w) or [''])[0]
            salida.append((m[1], w, et.strip(), col[4].split('=')[0], g.lstrip('G'), forma, 'NA28' in col[5]))
    return salida

def cargar(carpeta):
    formas, versos, criticos, etiquetas = set(), {}, {}, {}
    for r, w, et, lema, _, forma, critico in datos(carpeta):
        n = norma(forma); u = una(n)
        versos.setdefault(r, []).append(n)
        if critico: criticos.setdefault(r, []).append(n)
        for x in (n, u): etiquetas.setdefault(x, set()).add(et); formas.add(x)
        for x in re.findall(PALABRA, lema): formas.add(norma(x))
    return formas, versos, criticos, etiquetas

def textos(x):
    if isinstance(x, str): yield x
    elif isinstance(x, list):
        for y in x: yield from textos(y)
    elif isinstance(x, dict):
        for y in x.values(): yield from textos(y)

def solo(s): return [norma(w) for w in re.findall(PALABRA, s.replace('᾽', '’'))]

def seguido(frase, versos):
    n = len(frase)
    return any(v[i:i+n] == frase for v in versos.values() for i in range(len(v) - n + 1))

TIPOS = {'texto', 'tarjetas', 'tabla', 'ejemplo', 'opcion', 'emparejar', 'quiz'}
def estructura(L):
    """Errores de forma que harían fallar la lección o un ejercicio."""
    av, tj = [], {t['id']: t for t in L['tarjetas']}
    if len(tj) != len(L['tarjetas']): av.append('ids de tarjeta repetidos')
    for k, p in enumerate(L['pasos'], 1):
        x = f"paso {k} ({p['tipo']})"
        if p['tipo'] not in TIPOS: av.append(x + ': tipo desconocido')
        if any(i not in tj for i in p.get('ids', [])): av.append(x + ': id de tarjeta inexistente')
        if p['tipo'] == 'opcion':
            o = p['opciones']
            if len(set(o)) < len(o) or not 2 <= len(o) <= 4: av.append(x + ': opciones repetidas o en número raro')
            if '<' in p['pregunta'] + p['explica'] + ''.join(o): av.append(x + ': HTML donde va texto plano')
        if p['tipo'] == 'emparejar':
            for c in (0, 1):
                y = [q[c] for q in p['pares']]
                if len(set(y)) < len(y): av.append(x + ': pares repetidos')
        if p['tipo'] == 'quiz' and len({t['atras'] for i, t in tj.items() if i in p.get('ids', tj)}) < 4: av.append(x + ': pocas tarjetas distintas')
        if p['tipo'] == 'tabla' and (any(len(f) != len(p['columnas']) for f in p['filas']) or '<' in str(p['filas'])): av.append(x + ': columnas desiguales o HTML en celdas')
        if p['tipo'] == 'ejemplo' and not p.get('palabras'): pass
    sin = set(tj) - {i for p in L['pasos'] if p['tipo'] == 'tarjetas' for i in p.get('ids', tj)}
    if sin: av.append('tarjetas que nunca se enseñan: ' + ' '.join(sorted(sin)))
    return av

def revisar(L, ident, formas, versos, criticos, etiquetas):
    raras, avisos = set(), []
    ctrl = L.get('control', {}) if isinstance(L, dict) else {}
    libres = {norma(w) for w in ctrl.get('paradigma', [])}
    for t in textos({k: v for k, v in L.items() if k != 'control'} if isinstance(L, dict) else L):
        if unicodedata.normalize('NFC', t) != t: avisos.append('sin normalizar: ' + t[:40])
        limpio = re.sub('<[^>]+>', '', t)
        for w in re.findall(PALABRA, limpio):
            n = norma(w)
            if len(re.findall(r'[^\W\d_]', n)) > 2 and not {n, una(n)} & (formas | libres): raras.add(w)
        for fr in re.findall(f'{PALABRA}(?:[,.;·]? {PALABRA}){{2,}}', limpio):
            s = solo(fr)
            if max(map(len, s)) < 3: continue      # lista de letras
            if not seguido(s, criticos) and not seguido(s, versos) and not set(s) <= libres: avisos.append('frase que no está seguida en el NT: ' + fr)
    if isinstance(L, dict) and 'pasos' in L:
        pares = [(t['frente'], t['tr']) for t in L['tarjetas'] if t.get('tr') and len(t['frente']) > 4]
        for p in L['pasos']:
            if p['tipo'] != 'ejemplo': continue
            pares.append((p['he'], p['tr'])); pares += [(a, b) for a, b, _ in p.get('palabras', [])]
            if p.get('ref'):
                try:
                    lib, cv = p['ref'].rsplit(' ', 1); c, v, v2 = re.match(r'(\d+):(\d+)(?:[–-](\d+))?', cv).groups()
                    rs = [f'{LIBROS[lib]}.{c}.{k}' for k in range(int(v), int(v2 or v) + 1)]
                    if not any(seguido(solo(p['he']), {0: [w for r in rs for w in vs[r]]}) for vs in (criticos, versos)):
                        avisos.append(f"{p['ref']} no coincide; el texto es: {' '.join(w for r in rs for w in criticos[r])}")
                except (KeyError, AttributeError): avisos.append('cita que no entiendo: ' + p['ref'])
        avisos += [f'transliteración {a}: dice {b!r}, sale {translitera(a)!r}' for a, b in pares if translitera(a) != b]
        for f, et in ctrl.get('cotejo', []):
            hay = etiquetas.get(norma(f), set())
            if not any(e.startswith(et) for e in hay): avisos.append(f"análisis: {f} no figura como {et}; figura como {', '.join(sorted(hay)) or 'nada'}")
        avisos += estructura(L)
    return raras, avisos

def main():
    """Uso: ... CARPETA_CON_TAGNT [--en CARPETA_DE_LECCIONES] [g09 g10 ...]"""
    raiz = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'contenido', 'griego'); arg = sys.argv[2:]
    if arg[:1] == ['--en']: archivos, arg = sorted(glob.glob(os.path.join(arg[1], '*.json'))), arg[2:]
    else: archivos = sorted(glob.glob(os.path.join(raiz, 'lecciones', '*.json'))) + [os.path.join(raiz, 'glosario.json'), os.path.join(raiz, 'alfabeto.json')]
    base = cargar(sys.argv[1])
    for f in archivos:
        ident = os.path.basename(f)[:-5]
        if arg and ident not in arg: continue
        raras, avisos = revisar(json.load(open(f, encoding='utf-8')), ident, *base)
        print(ident, *(['palabras que no están en el NT: ' + ' '.join(sorted(raras))] if raras else []), *avisos, sep='\n   ') if raras or avisos else print(ident, 'bien')

if __name__ == '__main__': main()
