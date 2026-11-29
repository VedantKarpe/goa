"""Pack a built region as a piece of the game's map that joins on to the south of the map before it.

    python tools/pack_region.py BUILT.json NAME DY

BUILT.json is a region built with the usual pipeline (tools/build_region.sh writes it in its own frame, rows 0..H).
DY is the tile row where it starts in the whole map (the height of everything north of it). Every y is moved down by
DY, so the game only has to append the piece: rows, features and heights. Writes web/public/data/regions/NAME.json
and adds NAME to web/public/data/regions.json (the list of pieces, north to south).
Map data (c) OpenStreetMap contributors (ODbL).
"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
src, name, dy = sys.argv[1], sys.argv[2], int(sys.argv[3])
d = json.load(open(src, encoding='utf-8'))

def flat(f): return [round(v + dy, 3) if i % 2 else v for i, v in enumerate(f)]

out = {
    'name': name, 'dy': dy, 'H': d['H'], 'W': d['W'], 'rows': d['rows'],
    'b': [[flat(x[0]), *x[1:]] for x in d['b']],
    'r': [[flat(x[0]), *x[1:]] for x in d['r']],
    'p': [[flat(x[0]), *x[1:]] for x in d['p']],
    'water': [flat(f) for f in d['water']], 'mang': [flat(f) for f in d['mang']], 'marsh': [flat(f) for f in d['marsh']],
    'names': d['names'],
    # heights: one row every `eg` tiles; the first row is the north piece's last row (the shared edge), so leave it out
    'eg': d['eg'], 'ew': d['ew'], 'eh': d['eh'] - 1, 'elev': d['elev'][d['ew']:],
    'lm': [{**l, 'at': [[a[0], a[1] + dy] for a in l['at']]} for l in d.get('lm', [])],
    'places': [[q[0], q[1], q[2] + dy, *q[3:]] for q in d.get('places', [])],
    'named': [[q[0], q[1], q[2], q[3] + dy, *q[4:]] for q in d.get('named', [])],
    'casinos': [[q[0], q[1], q[2] + dy, *q[3:]] for q in d.get('casinos', [])],
    'shops': [[q[0], q[1], q[2], q[3] + dy, *q[4:]] for q in d.get('shops', [])],
}
dst = ROOT / 'web' / 'public' / 'data' / 'regions'; dst.mkdir(exist_ok=True)
(dst / f'{name}.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
lst = ROOT / 'web' / 'public' / 'data' / 'regions.json'
names = json.loads(lst.read_text()) if lst.exists() else []
if name not in names: names.append(name)
lst.write_text(json.dumps(names))
print(f'{name}: {d["W"]}x{d["H"]} tiles from row {dy} -> regions/{name}.json')
