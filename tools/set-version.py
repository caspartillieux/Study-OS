#!/usr/bin/env python3
"""Stamp every local JS/CSS reference with ?v=<version>, and write the
service worker's list of files to keep for offline use.

Why: Safari caches GitHub Pages files for ~10 minutes. Without a version,
right after an update it can mix old and new modules, and the app fails to
start. Every import uses the same stamp, so each version loads as one set.
The service worker (sw.js) saves exactly that set, so the app also opens
offline, and a new version replaces the old copy in one go.

Run it after every change, before committing:
        python3 tools/set-version.py            (uses today's date + time)
        python3 tools/set-version.py 2026.12.11a
"""
import re, sys, json, pathlib, datetime

root = pathlib.Path(__file__).resolve().parent.parent
ver = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime('%Y%m%d%H%M')

def stamp(text, pattern):
    # Replace an existing ?v=... or add one.
    return re.sub(pattern, lambda m: f"{m.group(1)}{m.group(2)}?v={ver}{m.group(4)}", text)

js_files = sorted((root / 'js').rglob('*.js'))
js_import = r"""((?:from|import)\s*\(?\s*['"])(\.{1,2}/[^'"?]+\.js)(\?v=[^'"]*)?(['"])"""
for f in js_files:
    t = f.read_text()
    n = stamp(t, js_import)
    if n != t: f.write_text(n)

html = root / 'index.html'
t = html.read_text()
t = stamp(t, r"""((?:src|href)=")((?:js|css)/[^"?]+\.(?:js|css))(\?v=[^"]*)?(")""")
html.write_text(t)

# The files the service worker keeps for offline use: the page, every module
# and the stylesheet (with this version's stamp), the manifest and the icons.
rel = lambda p: p.relative_to(root).as_posix()
precache = (['index.html']
            + [f'{rel(p)}?v={ver}' for p in sorted((root / 'css').glob('*.css'))]
            + [f'{rel(p)}?v={ver}' for p in js_files]
            + ['manifest.webmanifest']
            + [rel(p) for p in sorted((root / 'icons').glob('*.png'))])
sw = root / 'sw.js'
t = sw.read_text()
block = ("// BEGIN GENERATED (tools/set-version.py)\n"
         f"const VERSION = '{ver}';\n"
         "const PRECACHE = [\n" + ''.join(f"  {json.dumps(u)},\n" for u in precache) + "];\n"
         "// END GENERATED")
t, n = re.subn(r"// BEGIN GENERATED \(tools/set-version\.py\)\n.*?// END GENERATED", lambda m: block, t, flags=re.S)
if n != 1: sys.exit('sw.js: generated block not found')
sw.write_text(t)

(root / 'version.txt').write_text(ver + '\n')
print('version', ver, '·', len(precache), 'files for offline use')
