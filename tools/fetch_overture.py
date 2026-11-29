"""Fetch every building outline in a rectangle from Overture Maps (OpenStreetMap plus the Microsoft and Google
machine-traced footprints, which have the small Goan houses OpenStreetMap is missing).

    python tools/fetch_overture.py NAME SOUTH WEST NORTH EAST [RELEASE]

Writes data/NAME.overture.json: {"b": [[ring, height, floors, source], ...]} with ring a flat [lon, lat, lon, lat, ...]
(outer ring only), height in metres and floors when Overture knows them (else null), source the dataset it came from.
Buildings: (c) OpenStreetMap contributors, Microsoft, Google, Esri, via Overture Maps Foundation (ODbL / CDLA).
"""
import json, pathlib, sys
import duckdb

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
name, s, w, n, e = sys.argv[1], *map(float, sys.argv[2:6])
rel = sys.argv[6] if len(sys.argv) > 6 else '2026-11-18.0'
con = duckdb.connect()
con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
rows = con.execute(f"""
  SELECT ST_AsGeoJSON(geometry), height, num_floors, sources[1].dataset
  FROM read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=buildings/type=building/*', hive_partitioning=1)
  WHERE bbox.xmin > {w} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}
""").fetchall()
out = []
for gj, h, fl, src in rows:
    g = json.loads(gj)
    polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
    for p in polys:
        ring = [round(v, 7) for pt in p[0] for v in pt[:2]]
        out.append([ring, round(h, 1) if h else None, int(fl) if fl else None, src])
(DATA / f'{name}.overture.json').write_text(json.dumps({'release': rel, 'bbox': [s, w, n, e], 'b': out}), encoding='utf-8')
by = {}
for b in out: by[b[3]] = by.get(b[3], 0) + 1
print(f'{len(out)} buildings -> {name}.overture.json  {by}')
