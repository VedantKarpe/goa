"""The roads of all Goa, once, for tools/road_merge.py: today's OpenStreetMap streets and footpaths (Overpass, band by band), and
TomTom's streets out of Overture Maps (one look through it). Into data/roads/goa.*.json.gz.

    python tools/fetch_goa_roads.py osm | overture

Map data (c) OpenStreetMap contributors (ODbL); Overture Maps Foundation, TomTom (ODbL).
"""
import gzip, json, pathlib, sys, time, urllib.parse, urllib.request
from road_merge import RELEASE, ROOT, goa_bounds

OUT = ROOT / 'data/roads'; S, W, N, E = goa_bounds()
HOSTS = ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter')


def osm(bands=24):
    """Each band is kept as it comes (data/roads/bands), so that a run cut short goes on where it stopped."""
    keep = OUT / 'bands'; keep.mkdir(exist_ok=True)
    for i in range(bands):
        f = keep / f'{i}of{bands}.json.gz'
        if f.exists(): continue
        s, n = S + (N - S) * i / bands, S + (N - S) * (i + 1) / bands
        q = f'[out:json][timeout:90];way["highway"]({s},{W},{n},{E});out geom;'
        for t in range(24):
            u = HOSTS[t % 3]
            try:
                r = json.loads(urllib.request.urlopen(urllib.request.Request(u, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'map-pipeline/1.0'}), timeout=100).read())
                if 'error' in r.get('remark', ''): raise ValueError(r['remark'])
                break
            except Exception as err: print('  no answer from', u, str(err)[:80], flush=True); time.sleep(min(90, 8 * (1 + t)))
        else: sys.exit(f'band {i} could not be fetched: run it again later')
        f.write_bytes(gzip.compress(json.dumps(dict(at=r['osm3s']['timestamp_osm_base'], w=[{k: e[k] for k in ('type', 'id', 'tags', 'geometry')} for e in r['elements']])).encode())); print(f'band {i + 1} of {bands}: {len(r["elements"])} ways', flush=True); time.sleep(3)
    got, stamp = {}, '9'
    for i in range(bands):
        r = json.loads(gzip.decompress((keep / f'{i}of{bands}.json.gz').read_bytes())); stamp = min(stamp, r['at']); got.update((e['id'], e) for e in r['w'])
    (OUT / 'goa.osm-roads.json.gz').write_bytes(gzip.compress(json.dumps(dict(osm3s=dict(timestamp_osm_base=stamp), elements=list(got.values())), separators=(',', ':')).encode())); print(len(got), 'ways, all bands', stamp)


def overture():
    import duckdb
    con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'; SET memory_limit='2GB'; SET threads=4;")
    rows = con.execute(f"""SELECT ST_AsGeoJSON(geometry), class, subclass, names.primary, NULL, NULL, NULL, NULL, sources[1].dataset
      FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=transportation/type=segment/*', hive_partitioning=1)
      WHERE subtype='road' AND bbox.xmin<{E} AND bbox.xmax>{W} AND bbox.ymin<{N} AND bbox.ymax>{S} AND sources[1].dataset='TomTom'""").fetchall()
    (OUT / 'goa.overture-roads.json.gz').write_bytes(gzip.compress(json.dumps(rows).encode())); print(len(rows), 'TomTom pieces')


if __name__ == '__main__': {'osm': osm, 'overture': overture}[sys.argv[1]]()
