#!/usr/bin/env bash
# Build one piece of Goa (from tools/fetch_goa.py) into web/public/data/goa/NAME.json, the same way as the home map
# (tools/build_goa3.sh): OpenStreetMap, the Overture building outlines and the Copernicus heights.
#   tools/build_piece.sh r1c0            (or several: tools/build_piece.sh r1c0 r2c0 ...; "all" builds every missing one)
# Pieces build one after another (they share the mock's working file). The home map is never touched. Temporary
# files are removed after each piece (the disk is small); the downloads in data/goa/ stay.
set -e
export PYTHONIOENCODING=utf-8 PYTHONUTF8=1
export GOA_KX_LAT=15.504804   # every piece drawn at the home map's east-west scale: they tile exactly
cd "$(dirname "$0")/.."
mkdir -p web/public/data/goa
cp rakhondar.html /tmp/rakhondar.home.html 2>/dev/null || true
trap 'cp /tmp/rakhondar.home.html rakhondar.html 2>/dev/null || true' EXIT
NAMES="$@"
[ "$1" = "all" ] && NAMES=$(python -c "import json;print(' '.join(p['name'] for p in sorted(json.load(open('data/goa/pieces.json')),key=lambda p:-p['share'])))")
for NAME in $NAMES; do
  [ -f "web/public/data/goa/$NAME.json" ] && [ "$1" = "all" ] && { echo "$NAME: built already"; continue; }
  T0=$(date +%s)
  read S W N E LAT LON < <(python -c "import json;p=next(p for p in json.load(open('data/goa/pieces.json')) if p['name']=='$NAME');print(*p['bbox'],*p['centre'])")
  python -c "import gzip,shutil;shutil.copyfileobj(gzip.open('data/goa/$NAME.osm.json.gz'),open('data/$NAME.osm.json','wb'))"
  python tools/copdem_elev.py $NAME $S $W $N $E > /dev/null
  python tools/slice_overture.py $NAME $S $W $N $E
  export GOA_REGION=$NAME GOA_OX=0 GOA_OY=0 GOA_OUT=web/public/data/goa/$NAME.json
  python tools/osm_import.py build $NAME $LAT $LON --tile 20 --size 948x640 > /dev/null
  python tools/export_real.py > /dev/null
  python tools/export_web.py > /dev/null
  python tools/export_named.py > /dev/null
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
  python tools/export_shops.py data/$NAME.shops.json > /dev/null
  python tools/finish_piece.py $NAME
  python tools/civic_tags.py $NAME   # the public buildings: what OpenStreetMap says each is, its levels, height, roof (reads the download)
  python tools/kula_tags.py   # [kula] the kula ghars (areca and spice plantations) of all Goa, from every piece's download
  python tools/osm_terrain.py $NAME   # the ground's shape from OpenStreetMap: cliffs, embankments, cuttings, long tunnels, bridge=no
  python tools/country_tags.py $NAME   # the countryside: salt pans, upland fields and hill paddy, streams in the woods, tracks and earth paths
  python tools/plaza_tags.py $NAME   # squares and promenades (closed highway=pedestrian areas): paved open ground, not a path round the edge
  rm -f data/$NAME.osm.json data/$NAME.elev.json data/$NAME.overture.json data/$NAME.map.json data/$NAME.real.json data/$NAME.shops.json data/$NAME.sights.json
  echo "$NAME: $(du -h web/public/data/goa/$NAME.json | cut -f1), $(( $(date +%s) - T0 ))s"
done
