#!/usr/bin/env python3
"""Assemble PILOTCOM.html (fichier unique autonome) à partir de src/.
Usage : python3 build.py [sortie] [fichiers_supplémentaires...]"""
import sys, glob, os, zipfile, base64, json
here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'PILOTCOM.html')
args = [a for a in sys.argv[2:] if a != '--sans-modeles']
sans_modeles = '--sans-modeles' in sys.argv
extra = args
tpl = open(os.path.join(here, 'src/template.html'), encoding='utf-8').read()
css = open(os.path.join(here, 'src/style.css'), encoding='utf-8').read()
files = sorted(glob.glob(os.path.join(here, 'src/[0-9][0-9]-*.js')))
main = [f for f in files if os.path.basename(f).startswith('99-')]
files = [f for f in files if f not in main] + extra + main
def odt_model(path):
    # Modèle ODT fourni par l'utilisateur : entrées décompressées, embarquées en base64
    # (vignette, settings.xml — paramètres d'imprimante du poste — et dossiers retirés ;
    # le manifeste ne garde que les entrées réellement présentes).
    import re
    z = zipfile.ZipFile(path); keep = []
    for i in z.infolist():
        if i.filename.startswith('Thumbnails/') or i.filename == 'settings.xml' or i.is_dir(): continue
        keep.append(i.filename)
    out = []
    for name in keep:
        data = z.read(name)
        if name == 'META-INF/manifest.xml':
            def ok(m):
                fp = re.search(rb'full-path="([^"]*)"', m.group(0)).group(1).decode()
                return m.group(0) if fp == '/' or fp in keep else b''
            data = re.sub(rb'<manifest:file-entry\b[^>]*?(?:/>|>.*?</manifest:file-entry>)', ok, data, flags=re.S)
        out.append([name, base64.b64encode(data).decode()])
    return out
models = {k: odt_model(os.path.join(here, 'modeles', f)) for k, f in [('cr', 'compte_rendu.odt'), ('ns', 'note_de_service.odt')] if not sans_modeles and os.path.exists(os.path.join(here, 'modeles', f))}
odt_js = 'const ODT_MODELS = ' + json.dumps(models) + ';'
js = odt_js + '\n' + '\n'.join(open(f, encoding='utf-8').read() for f in files)
assert '</script' not in js.lower(), 'balise </script> interdite dans le JS'
html = tpl.replace('/*CSS*/', css).replace('/*JS*/', js)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
open(out, 'w', encoding='utf-8').write(html)
print(out, len(html), 'octets,', len(files)+len(main), 'fichiers JS')
