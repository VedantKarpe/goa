#!/usr/bin/env bash
# Build a piece of Goa that joins on to the south of the map, and pack it for the game.
#   tools/build_region.sh NAME CENTRE_LAT CENTRE_LON DY
# Fetch it first: ELEV_STEP=0.0005 python tools/fetch_region.py NAME S W N E (same width as the home map, 948 x 640 tiles
# of 20 m). DY: the tile row where it starts (640 for the piece just south of the home map). Uses the same pipeline as
# tools/build_goa3.sh, then puts the home map back the way it was.
set -e
cd "$(dirname "$0")/.."
NAME=$1 LAT=$2 LON=$3 DY=$4
cp web/public/data/panjim.json /tmp/panjim.home.json; cp rakhondar.html /tmp/rakhondar.home.html 2>/dev/null || true
trap 'cp /tmp/panjim.home.json web/public/data/panjim.json; cp /tmp/rakhondar.home.html rakhondar.html 2>/dev/null || true' EXIT
export GOA_REGION=$NAME GOA_OX=364 GOA_OY=$((328 + DY))
python tools/osm_import.py build $NAME $LAT $LON --tile 20 --size 948x640 > /dev/null
python tools/export_real.py
python tools/export_web.py
python tools/export_named.py | tail -1
python - "$NAME" <<'PY'
import json, sys
n = sys.argv[1]
els = json.load(open(f'data/{n}.osm.json', encoding='utf-8'))['elements']
keep = [e for e in els if 'name' in e.get('tags', {}) and (e['tags'].get('shop') or e['tags'].get('amenity') in ('restaurant', 'cafe', 'bar', 'fast_food'))]
for e in keep:
    if 'lat' not in e and 'center' not in e:
        g = [p for p in e.get('geometry') or [] if p]
        if g: e['center'] = {'lat': sum(p['lat'] for p in g) / len(g), 'lon': sum(p['lon'] for p in g) / len(g)}
json.dump({'elements': keep}, open(f'data/{n}.shops.json', 'w', encoding='utf-8'))
PY
python tools/export_shops.py data/$NAME.shops.json | head -c 60; echo
cp web/public/data/panjim.json data/$NAME.built.json
python tools/pack_region.py data/$NAME.built.json $NAME $DY
