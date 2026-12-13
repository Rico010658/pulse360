#!/usr/bin/env python3
"""Assemble PILOTCOM.html (fichier unique autonome) à partir de src/.
Usage : python3 build.py [sortie] [fichiers_supplémentaires...]"""
import sys, glob, os
here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'PILOTCOM.html')
extra = sys.argv[2:]
tpl = open(os.path.join(here, 'src/template.html'), encoding='utf-8').read()
css = open(os.path.join(here, 'src/style.css'), encoding='utf-8').read()
files = sorted(glob.glob(os.path.join(here, 'src/[0-9][0-9]-*.js')))
main = [f for f in files if os.path.basename(f).startswith('99-')]
files = [f for f in files if f not in main] + extra + main
js = '\n'.join(open(f, encoding='utf-8').read() for f in files)
assert '</script' not in js.lower(), 'balise </script> interdite dans le JS'
html = tpl.replace('/*CSS*/', css).replace('/*JS*/', js)
open(out, 'w', encoding='utf-8').write(html)
print(out, len(html), 'octets,', len(files)+len(main), 'fichiers JS')
