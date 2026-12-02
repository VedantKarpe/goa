"""Goa's river ferries from OpenStreetMap (route=ferry), for rides in the game.

    python tools/fetch_ferries.py      # -> web/public/data/ferries.json: [{name, line: [[lat, lon], ...]}]
"""
import json, pathlib, re
from osm_import import overpass

ROOT = pathlib.Path(__file__).resolve().parent.parent
d = overpass('[out:json][timeout:120];area["name"="Goa"]["admin_level"="4"]->.goa;way["route"="ferry"](area.goa);out geom tags;')
out = []
for e in d['elements']:
    g = [[round(p['lat'], 6), round(p['lon'], 6)] for p in e.get('geometry') or [] if p]
    if len(g) < 2: continue
    t = e.get('tags', {}); nm = t.get('name') or ' – '.join(x for x in [t.get('from'), t.get('to')] if x) or 'Ferry'
    if re.search(r'cruise|casino|boat club|tour', nm, re.I): continue
    out.append({'name': nm, 'line': g})
(ROOT / 'web' / 'public' / 'data' / 'ferries.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(out), 'ferry routes:', [f['name'] for f in out][:30])
