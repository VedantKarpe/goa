"""Cut one piece's building outlines out of the whole of Goa's (data/goa/goa.overture.json.gz, tools/fetch_goa.py).

    python tools/slice_overture.py NAME SOUTH WEST NORTH EAST

Writes data/NAME.overture.json in the format tools/fetch_overture.py writes (a building goes to the piece its first
corner is in, so none is in two pieces).
"""
import gzip, json, pathlib, sys

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
name, s, w, n, e = sys.argv[1], *map(float, sys.argv[2:6])
cache = DATA / 'goa' / 'goa.overture.json.gz'
d = json.loads(gzip.decompress(cache.read_bytes()))
out = [b for b in d['b'] if w <= b[0][0] < e and s <= b[0][1] < n]
(DATA / f'{name}.overture.json').write_text(json.dumps({'release': d['release'], 'bbox': [s, w, n, e], 'b': out}), encoding='utf-8')
print(f'{name}: {len(out)} Overture buildings')
