#!/usr/bin/env bash
# Build a stand-alone piece of Goa (a day trip, opened with ?map=NAME): same pipeline as tools/build_goa3.sh, written to
# web/public/data/maps/NAME.json, then the home map is put back the way it was.
#   tools/build_trip.sh NAME CENTRE_LAT CENTRE_LON "Start place, Other place"
# Fetch it first: ELEV_STEP=0.0005 python tools/fetch_region.py NAME S W N E (948 x 640 tiles of 20 m around the centre).
set -e
cd "$(dirname "$0")/.."
NAME=$1 LAT=$2 LON=$3 STARTS=$4
cp web/public/data/panjim.json /tmp/panjim.home.json; cp rakhondar.html /tmp/rakhondar.home.html 2>/dev/null || true
trap 'cp /tmp/panjim.home.json web/public/data/panjim.json; cp /tmp/rakhondar.home.html rakhondar.html 2>/dev/null || true' EXIT
export GOA_REGION=$NAME GOA_OX=0 GOA_OY=0
python tools/osm_import.py build $NAME $LAT $LON --tile 20 --size 948x640 > /dev/null
python tools/export_real.py
python tools/export_web.py
python tools/export_named.py | tail -1
mkdir -p web/public/data/maps
python - "$NAME" "$STARTS" <<'PY'
import json, sys
n, starts = sys.argv[1], [s.strip() for s in sys.argv[2].split(',') if s.strip()]
d = json.load(open(sys.argv[3] if len(sys.argv) > 3 else 'web/public/data/panjim.json', encoding='utf-8'))
# its own place names from OpenStreetMap (the importer's labels and landmarks are Panjim's), and no Panjim landmarks
import math
els = json.load(open(f'data/{n}.osm.json', encoding='utf-8'))['elements']
clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(clat)) / d['tile']; ky = 110540 / d['tile']
tile = lambda la, lo: [round((lo - clon) * kx + d['W'] / 2, 2), round((clat - la) * ky + d['H'] / 2, 2)]
RANK = {'town': 0, 'village': 1, 'locality': 2, 'hamlet': 3, 'neighbourhood': 4}
pl = []
for e in els:
    t = e.get('tags', {}); nm = t.get('name')
    if not nm: continue
    c = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon']) if 'center' in e else None
    if c is None and e.get('geometry'): g = [q for q in e['geometry'] if q]; c = (sum(q['lat'] for q in g) / len(g), sum(q['lon'] for q in g) / len(g))
    if c is None: continue
    if t.get('place') in RANK: pl.append((RANK[t['place']], nm, *tile(*c)))
    elif t.get('waterway') == 'dam' or t.get('water') == 'reservoir': pl.append((0, nm, *tile(*c)))
pl.sort(key=lambda q: q[0])
d['places'] = [[nm, x, y] for _, nm, x, y in pl if 0 <= x < d['W'] and 0 <= y < d['H']]
d['lm'] = []
d['dams'] = [[v for q in e['geometry'] if q for v in tile(q['lat'], q['lon'])] for e in els if e.get('tags', {}).get('waterway') == 'dam' and e.get('geometry')]
d['away'] = n
have = {p[0] for p in d['places']}
d['start'] = [s for s in starts if s in have] or [d['places'][0][0]] if d['places'] else []
json.dump(d, open(f'web/public/data/maps/{n}.json', 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
print(n, d['W'], 'x', d['H'], 'starts:', d['start'], '| places:', [p[0] for p in d['places']][:15])
PY
python tools/trip_fixes.py "$NAME"
