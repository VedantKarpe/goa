"""Goa's kula ghars (areca-nut and spice plantations) from OpenStreetMap, for all of Goa at once:
web/public/data/goa/kula.json, the outlines in metres on the one Goa grid (x east and z south from the home map's corner,
the grid tools/build_piece.sh lays every piece on). Drawn by web/src/world/kula.ts.

    python tools/kula_tags.py [DOWNLOADS]      (DOWNLOADS: the folder of rRcC.osm.json.gz, default data/goa)

Only what the map says is a plantation, nothing guessed from the land (Dec 2026 survey of the 26 downloads: no
trees/produce/crop=areca or spices anywhere in Goa; 514 landuse=orchard, 469 with no trees tag, so an orchard alone is
not taken to be areca). Taken:
  1. landuse=orchard/plantation whose trees, produce, crop or plantation tag names areca, betel, supari or a spice;
  2. landuse=orchard/plantation named a spice farm or a plantation;
  3. an outline tagged tourism=attraction named a spice farm or plantation;
  4. an orchard with a point inside it named a spice farm or plantation (the farm's own grounds).
Hotels and resorts (landuse=commercial, tourism=hotel/resort) are left out. Names are not written out (no real business
names in the game), only the OSM id.
"""
import gzip, json, math, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data' / 'goa'
OUT = ROOT / 'web' / 'public' / 'data' / 'goa' / 'kula.json'

# the home map (web/public/data/panjim.json): its centre, its size; every piece is drawn at its east-west scale
HLAT, HLON, W, H, TILE = 15.504804, 73.833079, 948, 640, 20.0
KX, KY = 111320 * math.cos(math.radians(HLAT)), 110540
def grid(la, lo): return [round((lo - HLON) * KX + W * TILE / 2, 1), round((HLAT - la) * KY + H * TILE / 2, 1)]

CROP = re.compile(r'areca|betel|supari|spice|pepper|nutmeg|cardamom|clove|cinnamon|vanilla', re.I)
NAMED = re.compile(r'spice\s*(farm|plantation|garden)|plantation', re.I)
ORCH = ('orchard', 'plantation')

def ring(e):
    g = [p for p in e.get('geometry') or [] if p]
    return g if len(g) > 2 else None
def inside(lo, la, g):
    c = False
    for i in range(len(g)):
        a, b = g[i], g[i - 1]
        if (a['lat'] > la) != (b['lat'] > la) and lo < (b['lon'] - a['lon']) * (la - a['lat']) / (b['lat'] - a['lat']) + a['lon']: c = not c
    return c
def area(g):
    s = sum(p['lon'] * q['lat'] - q['lon'] * p['lat'] for p, q in zip(g, g[1:] + g[:1]))
    return abs(s) / 2 * KX * KY

out, why = {}, {}
for f in sorted(SRC.glob('r*c*.osm.json.gz')):
    els = json.load(gzip.open(f))['elements']
    orch = [e for e in els if e.get('tags', {}).get('landuse') in ORCH and ring(e)]
    pts = [e for e in els if 'lat' in e and NAMED.search(e.get('tags', {}).get('name', '')) and e['tags'].get('tourism') not in ('hotel', 'resort')]
    for e in els:
        t = e.get('tags', {}); g = ring(e)
        if not g or e['id'] in out or t.get('landuse') == 'commercial' or t.get('tourism') in ('hotel', 'resort'): continue
        nm = t.get('name', '')
        rule = (1 if t.get('landuse') in ORCH and any(CROP.search(t.get(k, '')) for k in ('trees', 'produce', 'crop', 'plantation')) else
                2 if t.get('landuse') in ORCH and NAMED.search(nm) else
                3 if t.get('tourism') == 'attraction' and NAMED.search(nm) else
                4 if t.get('landuse') in ORCH and any(inside(p['lon'], p['lat'], g) for p in pts) else 0)
        if not rule: continue
        out[e['id']] = {'id': e['id'], 'pts': [grid(p['lat'], p['lon']) for p in g]}
        why[e['id']] = (f.name[:-12], rule, round(area(g) / 1e4, 2))

OUT.write_text(json.dumps({'kula': list(out.values())}, separators=(',', ':')), encoding='utf-8')
for k, (p, r, ha) in why.items(): print(f'kula {k}: {p}, rule {r}, {ha} ha')
print(f'kula ghars: {len(out)} outlines, {round(sum(v[2] for v in why.values()), 1)} ha -> {OUT.relative_to(ROOT)}')
