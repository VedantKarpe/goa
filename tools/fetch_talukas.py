"""Goa's 12 talukas from OpenStreetMap (boundary=administrative, admin_level=6), for the photo postcards: "Greetings from
Panjim" names the taluka a picture was taken in, not the exact spot.

    python tools/fetch_talukas.py      # -> web/public/data/talukas.json [{taluka, town, rings: [[lat, lon, lat, lon, ...]]}]

`town` is the name the postcard uses: the taluka's best-known town (TOWN below). To print the official taluka names
instead (Tiswadi, Bardez...), set TOWN to {} and run it again.
"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from osm_import import overpass

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOWN = {'Tiswadi': 'Panjim', 'Bardez': 'Mapusa', 'Salcete': 'Margao', 'Mormugao': 'Vasco', 'Ponda': 'Ponda', 'Bicholim': 'Bicholim',
        'Pernem': 'Pernem', 'Satari': 'Valpoi', 'Sanguem': 'Sanguem', 'Quepem': 'Quepem', 'Canacona': 'Canacona', 'Dharbandora': 'Dharbandora'}

def join(ways):
    """Outer ways joined end to end into closed rings."""
    segs, out = [w[:] for w in ways if len(w) > 1], []
    while segs:
        r = segs.pop(0); grown = True
        while grown and r[0] != r[-1]:
            grown = False
            for i, s in enumerate(segs):
                if s[0] == r[-1]: r += s[1:]
                elif s[-1] == r[-1]: r += s[::-1][1:]
                elif s[-1] == r[0]: r = s[:-1] + r
                elif s[0] == r[0]: r = s[::-1][:-1] + r
                else: continue
                segs.pop(i); grown = True; break
        if len(r) > 3: out.append(r)
    return out

def simplify(pts, eps=0.0004):   # Douglas-Peucker, about 40 m
    if len(pts) < 3: return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]; L = ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5 or 1e-12
    k, dm = 0, -1
    for i in range(1, len(pts) - 1):
        d = abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / L
        if d > dm: k, dm = i, d
    if dm <= eps: return [pts[0], pts[-1]]
    return simplify(pts[:k + 1], eps)[:-1] + simplify(pts[k:], eps)

q = '[out:json][timeout:180];relation(id:10090769,10090770,10090771,10090772,10090773,10090774,10090775,10090776,10090777,10090778,10090779,10090780);out geom;'   # the 12 talukas (admin_level 6), by id
out = []
for e in overpass(q)['elements']:
    name = e['tags'].get('name', '')
    ways = [[(round(p['lat'], 6), round(p['lon'], 6)) for p in m['geometry']] for m in e.get('members', []) if m.get('type') == 'way' and m.get('role') in ('outer', '') and m.get('geometry')]
    rings = [(lambda h: simplify(r[:h + 1])[:-1] + simplify(r[h:]))(len(r) // 2) for r in join(ways)]   # a closed ring in two halves (its ends meet)
    out.append({'taluka': name, 'town': TOWN.get(name, name), 'rings': [[v for q2 in r for v in q2] for r in rings]})
    print(name, len(rings), 'rings', sum(len(r) for r in rings), 'points')
(ROOT / 'web' / 'public' / 'data' / 'talukas.json').write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8')
print(len(out), 'talukas')
