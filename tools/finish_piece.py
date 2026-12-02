"""The last step of building a piece of Goa (tools/build_piece.sh): its own place names from OpenStreetMap (the
importer's labels and landmarks are Panjim's), no Panjim landmarks, and which piece it is.

    python tools/finish_piece.py NAME
"""
import json, math, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
n = sys.argv[1]
f = ROOT / 'web' / 'public' / 'data' / 'goa' / f'{n}.json'
d = json.loads(f.read_text(encoding='utf-8'))
els = json.loads((ROOT / 'data' / f'{n}.osm.json').read_text(encoding='utf-8'))['elements']
clat, clon = d['centre']; kxl = float(__import__('os').environ.get('GOA_KX_LAT', 0)) or clat; kx = 111320 * math.cos(math.radians(kxl)) / d['tile']; ky = 110540 / d['tile']
tile = lambda la, lo: [round((lo - clon) * kx + d['W'] / 2, 2), round((clat - la) * ky + d['H'] / 2, 2)]
RANK = {'city': 0, 'town': 0, 'village': 1, 'suburb': 2, 'locality': 2, 'hamlet': 3, 'neighbourhood': 4}
pl, seen = [], set()
for e in els:
    t = e.get('tags', {}); nm = t.get('name')
    if not nm or nm in seen: continue
    c = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon']) if 'center' in e else None
    if c is None and e.get('geometry'): g = [q for q in e['geometry'] if q]; c = (sum(q['lat'] for q in g) / len(g), sum(q['lon'] for q in g) / len(g))
    if c is None: continue
    if t.get('place') in RANK: pl.append((RANK[t['place']], nm, *tile(*c))); seen.add(nm)
    elif t.get('waterway') == 'dam' or t.get('water') == 'reservoir' or t.get('natural') == 'beach' and nm.endswith('Beach'): pl.append((1, nm, *tile(*c))); seen.add(nm)
pl.sort(key=lambda q: q[0])
d['places'] = [[nm, x, y] for _, nm, x, y in pl if 0 <= x < d['W'] and 0 <= y < d['H']]
d['lm'] = []
d['kxLat'] = kxl   # the latitude whose east-west scale the piece is drawn at (the same for all of Goa)
r, c = (int(v) for v in n[1:].split('c'))
d['piece'] = {'r': r, 'c': c}
f.write_text(json.dumps(d, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
print(n, 'places:', [p[0] for p in d['places']][:12])
