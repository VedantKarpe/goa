"""The names of Goa's towns, villages and neighbourhoods for the maps, from OpenStreetMap's place points (never a shop or
a business: only place=city/town/suburb/village/hamlet/neighbourhood).

    python tools/fetch_placenames.py      # -> web/public/data/placenames.json [[name, rank, lat, lon], ...]

rank: 0 city, 1 town, 2 suburb, 3 village, 4 hamlet or neighbourhood (the maps show the low ranks only zoomed in).
"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from osm_import import overpass

ROOT = pathlib.Path(__file__).resolve().parent.parent
ALIAS = {'Panaji': 'Panjim'}   # the names the game uses everywhere else
RANK = {'city': 0, 'town': 1, 'suburb': 2, 'village': 3, 'hamlet': 4, 'neighbourhood': 4}
q = '[out:json][timeout:120];node["place"~"^(city|town|suburb|village|hamlet|neighbourhood)$"]["name"](14.85,73.65,15.82,74.36);out;'
out, seen = [], set()
for e in overpass(q)['elements']:
    t = e['tags']; name = t.get('name:en') or t['name']; name = ALIAS.get(name, name)
    if not name.isascii(): continue   # (an English name for every label)
    k = (name, round(e['lat'], 2), round(e['lon'], 2))
    if k in seen: continue
    seen.add(k); out.append([name, RANK[t['place']], round(e['lat'], 5), round(e['lon'], 5)])
out.sort(key=lambda r: r[1])
(ROOT / 'web' / 'public' / 'data' / 'placenames.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
print(len(out), 'places;', {r: sum(1 for p in out if p[1] == r) for r in range(5)})
