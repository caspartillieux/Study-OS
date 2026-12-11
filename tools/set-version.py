#!/usr/bin/env python3
"""Stamp every local JS/CSS reference with ?v=<version>.

Why: Safari caches GitHub Pages files for ~10 minutes. Without a version,
right after an update it can mix old and new modules, and the app fails to
start. Every import uses the same stamp, so each version loads as one set.

Usage:  python3 tools/set-version.py            (uses today's date + time)
        python3 tools/set-version.py 2026.12.11a
"""
import re, sys, pathlib, datetime

root = pathlib.Path(__file__).resolve().parent.parent
ver = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime('%Y%m%d%H%M')

def stamp(text, pattern):
    # Replace an existing ?v=... or add one.
    return re.sub(pattern, lambda m: f"{m.group(1)}{m.group(2)}?v={ver}{m.group(4)}", text)

js_import = r"""((?:from|import)\s*\(?\s*['"])(\.{1,2}/[^'"?]+\.js)(\?v=[^'"]*)?(['"])"""
for f in list((root / 'js').rglob('*.js')):
    t = f.read_text()
    n = stamp(t, js_import)
    if n != t: f.write_text(n)

html = root / 'index.html'
t = html.read_text()
t = stamp(t, r"""((?:src|href)=")((?:js|css)/[^"?]+\.(?:js|css))(\?v=[^"]*)?(")""")
html.write_text(t)
(root / 'version.txt').write_text(ver + '\n')
print('version', ver)
