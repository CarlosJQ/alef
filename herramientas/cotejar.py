#!/usr/bin/env python3
"""Coteja el hebreo de las lecciones con TAHOT (STEPBible, CC BY 4.0).

Uso: python3 herramientas/cotejar.py CARPETA_CON_TAHOT [l09 l10 ...]
- Avisa de palabras con vocales que no existen como forma, segmento o lema del AT.
- Comprueba que cada paso "ejemplo" con "ref" sea texto seguido de ese versículo.
"""
import glob, json, os, re, sys, unicodedata

LIBROS = {'Malaquías':'Mal','Ezequiel':'Ezk','Daniel':'Dan','Joel':'Jol','Amós':'Amo','Habacuc':'Hab','Sofonías':'Zep','Zacarías':'Zec','Lamentaciones':'Lam','1 Crónicas': '1Ch', '2 Crónicas': '2Ch', 'Génesis':'Gen','Éxodo':'Exo','Levítico':'Lev','Números':'Num','Deuteronomio':'Deu','Josué':'Jos','Jueces':'Jdg',
 'Rut':'Rut','Nehemías':'Neh','1 Samuel':'1Sa','2 Samuel':'2Sa','1 Reyes':'1Ki','2 Reyes':'2Ki','Isaías':'Isa','Jeremías':'Jer','Oseas':'Hos',
 'Jonás':'Jon','Miqueas':'Mic','Salmo':'Psa','Proverbios':'Pro','Job':'Job','Eclesiastés':'Ecc','Cantares':'Sng'}

def limpiar(s):
    s = unicodedata.normalize('NFD', s)
    s = re.sub('[֑-ֽ֯׀׃ֿׅׄ͏‍⁠]', '', s)
    return s.replace('ֺ', 'ֹ')

def cargar(carpeta):
    formas, versos = set(), {}
    for f in sorted(glob.glob(os.path.join(carpeta, 'TAHOT_*.txt'))):
        for ln in open(f, encoding='utf-8'):
            m = re.match(r'^([1-3]?[A-Za-z]+\.\d+\.\d+)(?:\([^)]*\))?#(\d+)\S*\t([^\t]+)\t', ln)
            if not m: continue
            bruto = limpiar(m[3].split('\\')[0])
            for seg in bruto.split('/'): formas.add(seg.strip('־'))
            w = bruto.replace('/', '').strip()
            formas.update(p for p in re.split('[־ ]', w) if p)
            versos.setdefault(m[1], []).append(w)
            for lema in re.findall(r'=([֐-׿ ]+)=', ln): formas.update(limpiar(lema).split())
    return formas, versos

def textos(x):
    if isinstance(x, str): yield x
    elif isinstance(x, list):
        for y in x: yield from textos(y)
    elif isinstance(x, dict):
        for k, y in x.items():
            if k != 'audio': yield from textos(y)

def main():
    raiz = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'contenido', 'hebreo', 'lecciones')
    formas, versos = cargar(sys.argv[1])
    for f in sorted(glob.glob(os.path.join(raiz, '*.json'))):
        ident = os.path.basename(f)[:-5]
        if sys.argv[2:] and ident not in sys.argv[2:]: continue
        L = json.load(open(f, encoding='utf-8'))
        raras = set()
        for t in textos(L):
            for w in re.findall('[֑-ֽֿ-ׂׄ-ת]+', re.sub('<[^>]+>', '', t)):
                w = limpiar(w)
                if len(re.findall('[א-ת]', w)) > 1 and re.search('[ְ-ֻ]', w) and w not in formas: raras.add(w)
        print(ident, 'sin atestiguar:', ' '.join(sorted(raras)) or 'ninguna')
        for p in L['pasos']:
            if p['tipo'] != 'ejemplo' or not p.get('ref'): continue
            m = re.match(r'(.+?) (\d+):(\d+)', p['ref'])
            clave = f'{LIBROS[m[1]]}.{m[2]}.{m[3]}'
            junto = lambda s: re.sub('[־ ׀]+', ' ', limpiar(s)).strip()
            ok = junto(p['he']) in junto(' '.join(versos.get(clave, [])))
            print('   ', 'OK ' if ok else 'NO COINCIDE', p['ref'], '' if ok else ' '.join(versos.get(clave, [])))

main()
