"""Fetch every named waterfall and lake in Goa from OpenStreetMap (for the Water theme).

    python tools/fetch_water.py

Writes data/goa.water.osm.json: Overpass output (centres only, with tags) for waterfalls and named lakes, ponds and
reservoirs inside the state of Goa.
"""
import json, sys
from osm_import import overpass, DATA

Q = """[out:json][timeout:120];
area["name"="Goa"]["admin_level"="4"]->.goa;
(
  nwr["waterway"="waterfall"](area.goa);
  nwr["natural"="waterfall"](area.goa);
  nwr["natural"="water"]["name"](area.goa);
  nwr["water"~"^(lake|reservoir|pond|lagoon)$"]["name"](area.goa);
);
out center bb tags;"""
d = overpass(Q)
(DATA / 'goa.water.osm.json').write_text(json.dumps(d), encoding='utf-8', newline=chr(10))
print(len(d['elements']), 'elements -> goa.water.osm.json')
