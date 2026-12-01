"""Download the whole of Goa, piece by piece, for the game's map.

    python tools/fetch_goa.py            # everything still missing
    python tools/fetch_goa.py --list     # just print the pieces

Goa is cut into pieces the size of the home map (948 x 640 tiles of 20 m, 19 x 12.8 km) on the home map's own grid:
piece (r, c) is r pieces north and c pieces east of the home piece (Panjim, r = c = 0, which is built already as goa3).
Only pieces that overlap the state's outline (tools/goa_outline.json) are kept.

For each piece this writes data/goa/r{R}c{C}.osm.json.gz (the same OpenStreetMap features tools/fetch_region.py fetches,
gzipped: the disk is small). Once for all of Goa it writes data/goa/goa.overture.json.gz (every Overture building
outline in the state, as tools/fetch_overture.py does) and downloads the Copernicus height tiles into data/copdem/.
Map data (c) OpenStreetMap contributors (ODbL). Buildings: Overture Maps Foundation. Heights: Copernicus GLO-30.
"""
import gzip, json, math, pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from osm_import import overpass, DATA
from shapely.geometry import Polygon, box

OUT = DATA / 'goa'; OUT.mkdir(exist_ok=True)
# the home piece (goa3): centre 15.504804 / 73.833079, 948 x 640 tiles of 20 m
LAT0, LON0, W_M, H_M = 15.504804, 73.833079, 948 * 20, 640 * 20
DLAT = H_M / 110540
DLON = W_M / (111320 * math.cos(math.radians(LAT0)))
SOUTH0, WEST0 = LAT0 - DLAT / 2, LON0 - DLON / 2

o = json.load(open(pathlib.Path(__file__).with_name('goa_outline.json')))
goa = Polygon(o[0])


def pieces():
    out = []
    for r in range(-6, 4):
        for c in range(-2, 5):
            s, w = SOUTH0 + r * DLAT, WEST0 + c * DLON
            cell = box(w, s, w + DLON, s + DLAT)
            share = cell.intersection(goa).area / cell.area
            if share > 0.005 and (r, c) != (0, 0):
                out.append({'name': f'r{r}c{c}', 'r': r, 'c': c, 'bbox': [round(s, 6), round(w, 6), round(s + DLAT, 6), round(w + DLON, 6)],
                            'centre': [round(s + DLAT / 2, 6), round(w + DLON / 2, 6)], 'share': round(share, 2)})
    return out


def osm(p):
    f = OUT / f'{p["name"]}.osm.json.gz'
    if f.exists(): return
    if p['name'] == 'r-1c0' and (DATA / 'vasco.osm.json').exists():   # fetched already, as "vasco"
        f.write_bytes(gzip.compress((DATA / 'vasco.osm.json').read_bytes())); (DATA / 'vasco.osm.json').unlink(); print(p['name'], 'from vasco.osm.json'); return
    s, w, n, e = p['bbox']; b = f'({s},{w},{n},{e})'
    q = (f'[out:json][timeout:600];(way["highway"]{b};way["building"]{b};nwr["landuse"]{b};nwr["natural"]{b};'
         f'nwr["waterway"]{b};nwr["amenity"]{b};nwr["highway"="bus_stop"]{b};nwr["place"]{b};nwr["shop"]{b};nwr["historic"]{b};'
         f'nwr["tourism"]{b};nwr["leisure"]{b};nwr["man_made"]{b};);out geom;')
    t = time.time(); d = overpass(q)
    f.write_bytes(gzip.compress(json.dumps(d).encode('utf-8')))
    print(f'{p["name"]}: {len(d["elements"])} OSM elements, {f.stat().st_size / 1e6:.1f} MB gz, {time.time() - t:.0f}s', flush=True)
    time.sleep(10)   # be gentle with the public Overpass servers


def overture():
    f = OUT / 'goa.overture.json.gz'
    if f.exists(): return
    import duckdb
    s, w, n, e = goa.bounds[1], goa.bounds[0], goa.bounds[3], goa.bounds[2]
    con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    rel = '2026-11-18.0'
    rows = con.execute(f"""SELECT ST_AsGeoJSON(geometry), height, num_floors, sources[1].dataset
      FROM read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=buildings/type=building/*', hive_partitioning=1)
      WHERE bbox.xmin > {w} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}""").fetchall()
    out = []
    for gj, h, fl, src in rows:
        g = json.loads(gj)
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []):
            out.append([[round(v, 7) for pt in poly[0] for v in pt[:2]], round(h, 1) if h else None, int(fl) if fl else None, src])
    f.write_bytes(gzip.compress(json.dumps({'release': rel, 'bbox': [s, w, n, e], 'b': out}).encode('utf-8')))
    print(f'Overture: {len(out)} buildings in Goa, {f.stat().st_size / 1e6:.1f} MB gz', flush=True)


def copdem():
    (DATA / 'copdem').mkdir(exist_ok=True)
    for la in (14, 15):
        for lo in (73, 74):
            t = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'; f = DATA / 'copdem' / f'{t}.tif'
            if not f.exists():
                r = subprocess.run(['curl', '-s', '-f', '-o', str(f), f'https://copernicus-dem-30m.s3.amazonaws.com/{t}/{t}.tif'])
                if r.returncode: print('heights:', t, 'has no tile (all sea)', flush=True); continue
                print('heights:', f.name, f'{f.stat().st_size / 1e6:.0f} MB', flush=True)


P = pieces()
(OUT / 'pieces.json').write_text(json.dumps(P, indent=1), encoding='utf-8')
if '--list' in sys.argv:
    for p in P: print(p['name'], p['bbox'], p['share'])
    print(len(P), 'pieces besides the home one'); sys.exit()
copdem()
overture()
for p in sorted(P, key=lambda p: -p['share']): osm(p)
print('all of Goa downloaded')
