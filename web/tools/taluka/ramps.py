"""Where the approach to a bridge is solid: walls filled with earth up to 5.5 m, as flyovers here are built. Never where a road, a path,
water or a lower ramp passes beneath. Adds `e` (from and to, in metres along) to every bridge in an area's index.json.
   python tools/taluka/ramps.py <area folder> ...            (run after bake.py)"""
import glob, json, math, os, sys
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point
TOP, LOW, STEP = 5.5, 1.9, 2.0     # as high as walls go; what nobody passes under anyway
for D in sys.argv[1:]:
    I = json.load(open(D + '/index.json', encoding='utf-8')); X0, Z0, W, H, B = I['x0'], I['z0'], I['w'], I['h'], I['block']; C = I['cell']
    b = np.fromfile(D + '/ground.bin', np.uint8); n = (W + 1) * (H + 1); E = np.frombuffer(b[:n * 2].tobytes(), np.int16).reshape(H + 1, W + 1).astype(float) * I.get('step', 1) / 100; K = b[n * 2:n * 2 + W * H].reshape(H, W)
    def at(x, z):
        u, v = min(W - .001, max(0, (x - X0) / 20)), min(H - .001, max(0, (z - Z0) / 20)); i, j = int(u), int(v); u -= i; v -= j
        return (E[j, i] + (E[j, i + 1] - E[j, i]) * u + (E[j + 1, i + 1] - E[j, i + 1]) * v) if u > v else (E[j, i] + (E[j + 1, i] - E[j, i]) * v + (E[j + 1, i + 1] - E[j + 1, i]) * u)
    wet = lambda x, z: K[min(H - 1, max(0, int((z - Z0) // 20))), min(W - 1, max(0, int((x - X0) // 20)))] in (0, 9) or at(x, z) < 0.3
    road = []
    for f in glob.glob(D + '/b*_*.json'):
        bi, bj = map(int, os.path.basename(f)[1:-5].split('_')); m = B // C
        for k, s in enumerate(json.load(open(f, encoding='utf-8'))):
            if not s: continue
            x, z = X0 + (bi * m + k % m) * C, Z0 + (bj * m + k // m) * C; L = lambda q: LineString([(x + q[i] / 50, z + q[i + 1] / 50) for i in range(0, len(q), 2)])
            road += [(L(l[0]), l[1]) for l in s.get('l', []) if len(l[0]) > 3] + [(L(l), 1.6) for l in s.get('f', []) if len(l) > 3]
    rt = STRtree([r[0] for r in road]) if road else None
    br = I['bridges']; bl = [LineString([a[:2] for a in q['p']]) if len({tuple(a[:2]) for a in q['p']}) > 1 else None for q in br]; bt = STRtree([l if l is not None else Point(1e9, 1e9) for l in bl])
    def high(k, p):
        s = bl[k].project(p); S = 0
        for a, c in zip(br[k]['p'], br[k]['p'][1:]):
            d = math.dist(a[:2], c[:2])
            if d and S + d >= s: return a[2] + (c[2] - a[2]) * (s - S) / d
            S += d
        return br[k]['p'][-1][2]
    solid = 0
    for k, q in enumerate(br):
        q['e'] = []; l = bl[k]
        if l is None or q['f'] & 8: continue
        ok = []; N = max(1, int(l.length / STEP))
        for i in range(N):
            s = (i + .5) * l.length / N; p = l.interpolate(s); a, c = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1)); g = math.dist((a.x, a.y), (c.x, c.y)) or 1; nx, nz = -(c.y - a.y) / g, (c.x - a.x) / g; y = high(k, p); w = q['w'] / 2 + .35
            v = max(y - at(p.x + nx * o, p.y + nz * o) for o in (-w, 0, w)); fine = 0.25 < v < TOP and not any(wet(p.x + nx * o, p.y + nz * o) for o in (-w, 0, w))
            if fine:   # (the slice of ground under it here)
                cut = LineString([(p.x - nx * w, p.y - nz * w), (p.x + nx * w, p.y + nz * w)])
                if v > LOW and rt is not None and any(cut.distance(road[r][0]) < road[r][1] / 2 + 1 for r in rt.query(cut.buffer(9))): fine = False
                for o in bt.query(cut.buffer(8)):
                    if fine and o != k and bl[o] is not None and cut.distance(bl[o]) < br[o]['w'] / 2 + .4: z = bl[o].interpolate(bl[o].project(p)); fine = high(o, z) > y - 1.5
            ok.append(fine)
        i = 0
        while i < N:
            if not ok[i]: i += 1; continue
            j = i
            while j < N and ok[j]: j += 1
            if (j - i) * l.length / N >= 5: q['e'].append([round(i * l.length / N, 1), round(j * l.length / N, 1)]); solid += (j - i) * l.length / N
            i = j
    json.dump(I, open(D + '/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(D, len(br), 'bridges,', round(solid), 'm of solid approach')
