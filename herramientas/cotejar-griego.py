#!/usr/bin/env python3
"""Coteja el griego de las lecciones con TAGNT (STEPBible, CC BY 4.0).

Uso: python3 herramientas/cotejar-griego.py CARPETA_CON_TAGNT [g01 g02 ...]
- Avisa de palabras que no existen como forma o lema del Nuevo Testamento.
- Comprueba que cada paso "ejemplo" con "ref" sea texto seguido de ese versículo.
- Recalcula la transliteración de ejemplos, tarjetas y desgloses, y avisa si difiere.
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

def cargar(carpeta):
    formas, versos = set(), {}
    for f in sorted(glob.glob(os.path.join(carpeta, 'TAGNT_*.txt'))):
        for ln in open(f, encoding='utf-8'):
            ln = unicodedata.normalize('NFC', ln)      # el signo de pregunta griego (U+037E) pasa a «;»
            m = re.match(r'^([1-3]?[A-Za-z]+\.\d+\.\d+)\S*#(\d+)\S*\t([^\t]+?) \(', ln)
            if not m: continue
            col = ln.split('\t')
            versos.setdefault(m[1], []).append(m[3])
            for w in re.findall(PALABRA, m[3].replace('᾽', '’') + ' ' + col[4].split('=')[0]):
                formas.update((norma(w), una(norma(w))))
    return formas, versos

def textos(x):
    if isinstance(x, str): yield x
    elif isinstance(x, list):
        for y in x: yield from textos(y)
    elif isinstance(x, dict):
        for y in x.values(): yield from textos(y)

def solo(s): return [norma(w) for w in re.findall(PALABRA, s.replace('᾽', '’'))]

def main():
    raiz = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'contenido', 'griego')
    formas, versos = cargar(sys.argv[1])
    print(len(formas), 'formas;', len(versos), 'versículos')
    for f in sorted(glob.glob(os.path.join(raiz, 'lecciones', '*.json'))) + [os.path.join(raiz, 'glosario.json'), os.path.join(raiz, 'alfabeto.json')]:
        ident = os.path.basename(f)[:-5]
        if sys.argv[2:] and ident not in sys.argv[2:]: continue
        L = json.load(open(f, encoding='utf-8'))
        raras, avisos = set(), []
        for t in textos(L):
            if unicodedata.normalize('NFC', t) != t: avisos.append('sin normalizar: ' + t[:40])
            for w in re.findall(PALABRA, re.sub('<[^>]+>', '', t)):
                if len(re.findall(r'[^\W\d_]', unicodedata.normalize('NFC', w))) > 2 and norma(w) not in formas and una(norma(w)) not in formas: raras.add(w)
        if isinstance(L, dict) and 'pasos' in L:
            pares = [(t['frente'], t['tr']) for t in L['tarjetas'] if t.get('tr') and len(t['frente']) > 3]
            for p in L['pasos']:
                if p['tipo'] != 'ejemplo': continue
                pares.append((p['he'], p['tr'])); pares += [(a, b) for a, b, _ in p.get('palabras', [])]
                if p.get('ref'):
                    lib, cv = p['ref'].rsplit(' ', 1); c, v = re.match(r'(\d+):(\d+)', cv).groups()
                    todo = [x for w in versos[f'{LIBROS[lib]}.{c}.{v}'] for x in solo(w)]; mio = solo(p['he'])
                    if not any(todo[i:i+len(mio)] == mio for i in range(len(todo))): avisos.append(f"{p['ref']} no coincide: {' '.join(todo)}")
            avisos += [f'transliteración {a}: dice {b!r}, sale {translitera(a)!r}' for a, b in pares if translitera(a) != b]
        print(ident, 'bien' if not raras and not avisos else '', *(['raras: ' + ' '.join(sorted(raras))] if raras else []), *avisos, sep='\n   ' if raras or avisos else ' ')

if __name__ == '__main__': main()
