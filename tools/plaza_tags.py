"""Squares and promenades from OpenStreetMap, carried into a built map as paved open ground (21 Dec 2026):

  plaza  closed pedestrian areas (highway=pedestrian with area=yes, or a pedestrian multipolygon): outlines, tiles.
         Panjim's Church Square promenade (way 1155877338), Anjuna's seafront plaza, the ghats and the like.
  p      the footpath the importer drew round each such outline (tools/mock_real.py took any highway=pedestrian for a
         path) is taken out again: a square is open paving, not a path along its edge.

The game paves each outline (world/roads.ts) and keeps the roads beside it off it: a carriageway's kerb stops at the
square's edge, and the two one-way halves of a road either side of a square are two roads, not one wide one.

A closed highway=pedestrian way without area=yes is a loop of street (OpenStreetMap's rule), so it stays a path.

    python tools/plaza_tags.py NAME     NAME: a piece (r1c0, from data/goa/NAME.osm.json.gz) or goa3 (the home map)

Nothing is invented: only what the download has. Run it again at any time: it recomputes all of this from the download.
"""
import json, math, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from country_tags import load, rings   # (the same download and the same ring joining)

ROOT = pathlib.Path(__file__).resolve().parent.parent


def plaza(t, e):
    if t.get('highway') != 'pedestrian' and t.get('area:highway') != 'pedestrian': return False
    return t.get('area') == 'yes' or t.get('area:highway') == 'pedestrian' or (e['type'] == 'relation' and t.get('type') == 'multipolygon')


def main(n):
    f = ROOT / 'web' / 'public' / 'data' / ('panjim.json' if n == 'goa3' else f'goa/{n}.json')
    d = json.loads(f.read_text(encoding='utf-8')); els = load(n)
    W, H = d['W'], d['H']
    clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(d.get('kxLat') or clat)) / d['tile']; ky = 110540 / d['tile']
    tile = lambda la, lo: ((lo - clon) * kx + W / 2, (clat - la) * ky + H / 2)
    flat = lambda q: [round(v, 2) for x, y in q for v in (x, y)]
    inside = lambda q: any(0 <= x < W and 0 <= y < H for x, y in q)

    out, edges = [], []
    for e in els:
        t = e.get('tags', {})
        if not plaza(t, e): continue
        for r in rings(e):
            q = [tile(*p) for p in r]
            if inside(q): out.append(flat(q[:-1])); edges.append(q)

    # the importer's path round each outline: every point of it on that outline (within 0.6 m)
    tol = 0.6 / d['tile']
    def on_edge(x, y, ring):
        for (ax, ay), (bx, by) in zip(ring, ring[1:]):
            vx, vy = bx - ax, by - ay; L2 = vx * vx + vy * vy or 1e-12
            s = max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / L2))
            if math.hypot(ax + vx * s - x, ay + vy * s - y) < tol: return True
        return False
    before = len(d['p'])
    d['p'] = [p for p in d['p'] if not any(all(on_edge(p[0][i], p[0][i + 1], ring) for i in range(0, len(p[0]), 2)) for ring in edges)]
    d['plaza'] = out
    if not out: d.pop('plaza')
    f.write_text(json.dumps(d, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    print(f'{n}: {len(out)} squares and promenades paved, {before - len(d["p"])} edge paths taken out')


if __name__ == '__main__':
    for n in sys.argv[1:]: main(n)
