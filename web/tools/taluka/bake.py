"""Step 2 of the taluka bake: the real map (OpenStreetMap and Overture, already in public/data) made ready to be built as
streets: roads run together into clean surfaces, pavements, kerb lines, plot walls, and which walls of which houses face a
road.   python tools/taluka/bake.py <folder of step 1> <out folder> culverts, then the same without `culverts`.
AREA=r-2c1 (a piece of the map) builds that part of Goa with a rim of its neighbours; without it, Tiswadi. All of them: goa.py."""
import json, math, statistics, sys, os, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np, shapely, shapely.affinity
from shapely import STRtree
from shapely.geometry import Polygon, LineString, Point, box, MultiPoint
from shapely.ops import unary_union, linemerge

SRC, OUT = sys.argv[1], sys.argv[2]
AREA = os.environ.get('AREA', '')
PIECES = [('r0c0', 0, 0), ('r0c1', 0, 1), ('r-1c0', -1, 0), ('r-1c1', -1, 1), ('r1c0', 1, 0), ('r1c1', 1, 1)]
T, B, C = 20, 1280, 160                         # metres: a map tile, a file, a cell
X0, Z0, NX, NZ = 3200, -1280, 17, 15            # the files' grid, in the home map's metres
W0, H0 = 948 * T, 640 * T
if AREA:
    ALL = [(q['key'], q['r'], q['c']) for q in json.load(open('public/data/goa/index.json', encoding='utf-8'))]; ME = next(q for q in ALL if q[0] == AREA)
    PIECES = [ME] + [q for q in ALL if q != ME and abs(q[1] - ME[1]) < 2 and abs(q[2] - ME[2]) < 2]   # (its own first: what two pieces both have is taken from it)
    X0, Z0, NX, NZ = ME[2] * W0 - B, -ME[1] * H0 - B, 17, 12
ROADS = '../data/roads/goa.osm-roads.json.gz' if AREA else '../data/roads/goa3.osm-roads.json'
def osm(f):
    import gzip
    return json.load(gzip.open(f, 'rt', encoding='utf-8') if f.endswith('.gz') else open(f, encoding='utf-8'))['elements']
OG = [(15.50091, 73.91165, 45), (15.50385, 73.91243, 52), (15.50395, 73.91120, 26), (15.505639, 73.915244, 48), (15.500509, 73.906358, 16)]   # Old Goa's great churches have models of their own

def flat(f): return [(f[i], f[i + 1]) for i in range(0, len(f), 2)]
# Public buildings whose photographs show something particular: floors and colour (the older game's table in src/world/buildings.ts).
SHOWN = {'Junta House': (64, 11, 0xd8b048), 'Corporation of the city of panaji': (64, 4, 0x2f6fc8), 'Maquinez Palace': (32, 2, 0xe8b83a), 'Maquinez Palace Annexe': (32, 2, 0xe8b83a), 'Old GMC Building': (32, 2, 0xeec04a)}
def load():
    blds, roads, paths, shops, lms, seen = [], [], [], [], [], set()
    x1, z1 = X0 + NX * B, Z0 + NZ * B
    for k, r, c in PIECES:
        d = json.load(open('public/data/panjim.json' if k == 'r0c0' else f'public/data/goa/{k}.json', encoding='utf-8')); ox, oz = c * W0, -r * H0
        lat, lon = d['centre']; kx = 111320 * math.cos(math.radians(d.get('kxLat', lat)))
        cov = [(a[0] * T + ox + l['cov'][0] * T, a[1] * T + oz + l['cov'][2] * T, a[0] * T + ox + l['cov'][1] * T, a[1] * T + oz + l['cov'][3] * T) for l in d.get('lm', []) for a in l['at'] if l['name'] != 'atalsetu']
        og = [((lo - lon) * kx + W0 / 2, (lat - la) * 110540 + H0 / 2, R) for la, lo, R in OG] if k == 'r0c0' else []
        for b in d['b']:
            p = [(x * T + ox, y * T + oz) for x, y in flat(b[0])]
            if p[0] == p[-1]: p.pop()
            if len(p) < 3: continue
            cx, cz = sum(a[0] for a in p) / len(p), sum(a[1] for a in p) / len(p)
            if not (X0 <= cx < x1 and Z0 <= cz < z1): continue
            key = (round(cx * 2), round(cz * 2))
            if key in seen: continue
            seen.add(key)
            if any(a <= cx <= c2 and e <= cz <= g for a, e, c2, g in cov) or any(math.hypot(cx - a, cz - e) < R * 0.75 for a, e, R in og): continue
            blds.append((p, max(1, b[1]), b[2]))
            # 8: a tiled roof and 16: a flat one, where the survey saw it
            if len(b) > 7 and b[7] in ('tile', 'flat'): KNOWN[key] = [8 if b[7] == 'tile' else 16, 0, -1]
        # the named public buildings: 32 the old Portuguese kind, 64 a modern block
        if d.get('named'):
            q = [Polygon(a[0]) for a in blds]; t = STRtree(q)
            for style, name, x, z, st in d['named']:
                if style not in ('pub', 'modern'): continue
                at = Point(x * T + ox, z * T + oz); i = t.nearest(at)
                if q[i].distance(at) > 4: print('no outline for', name); continue
                p, was, kind = blds[i]; c = Point(sum(a[0] for a in p) / len(p), sum(a[1] for a in p) / len(p)); st = st or was; bits, st, col = SHOWN.get(name, (32 if style == 'pub' and st <= 3 else 64, st, -1)); blds[i] = (p, st, kind); KNOWN[(round(c.x * 2), round(c.y * 2))] = [bits, 1, col]
        for q in d['r']:
            if q[2] & 1: continue
            p = [(x * T + ox, y * T + oz) for x, y in flat(q[0])]
            if len(p) < 2 or not any(X0 - 60 <= x < x1 + 60 and Z0 - 60 <= z < z1 + 60 for x, z in p): continue
            roads.append((p, q[1], q[2], q[3], d['names'][q[4]] if q[4] >= 0 else ''))
        for q in d.get('p', []):
            p = [(x * T + ox, y * T + oz) for x, y in flat(q[0])]
            if len(p) > 1 and not q[1] & 2: paths.append(p)
        shops += [(s[2] * T + ox, s[3] * T + oz) for s in d.get('shops', [])]
        lms += [(l['name'], a[0] * T + ox, a[1] * T + oz) for l in d.get('lm', []) for a in l['at'][:1] if not AREA or X0 < a[0] * T + ox < x1 and Z0 < a[1] * T + oz < z1]
    f = f'{SRC}/culverts{AREA}.json'   # (made by a first run with `culverts`)
    if os.path.exists(f): roads += [(flat(q[0]), q[1], q[2], q[3], '') for q in json.load(open(f))]
    if AREA: roads = drowned(roads)
    return blds, cut_ramps(roads), paths, shops, lms

def drowned(roads):
    """The map still has old roads that went under when a dam filled: what lies out in a lake (water 80 m wide or more) is left out."""
    lake = {}
    for k, r, c in PIECES:
        w = np.pad((np.fromfile(f'{SRC}/{k}.wet', np.uint8).reshape(640, 948) == 2).astype(int), ((1, 0), (1, 0))).cumsum(0).cumsum(1); f = np.zeros((641, 949), bool); f[2:-2, 2:-2] = (w[4:, 4:] - w[:-4, 4:] - w[4:, :-4] + w[:-4, :-4]) == 16; lake[(r, c)] = f[:-1, :-1] & f[1:, :-1] & f[:-1, 1:] & f[1:, 1:]
    def out(x, z): c = math.floor(x / W0); r = -math.floor(z / H0); f = lake.get((r, c)); return f is not None and f[int((z + r * H0) // 20), int((x - c * W0) // 20)]
    done = []; m = 0
    for q in roads:
        if not any(out(*a) for a in q[0]) and LineString(q[0]).length < 80: done.append(q); continue
        p = [q[0][0]]
        for a, b in zip(q[0], q[0][1:]): n = max(1, math.ceil(math.dist(a, b) / 10)); p += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) if i < n else b for i in range(1, n + 1)]
        w = [out(*a) for a in p]
        if sum(w) < 4: done.append(q); continue
        run = []
        for a, u in zip(p, w):
            if not u: run.append(a); continue
            if len(run) > 2: done.append((run, *q[1:]))
            run = []; m += 10
        if len(run) > 2: done.append((run, *q[1:]))
    print(m, 'm of old road under a lake left out', flush=True); return done

# Ramps: the map marks only the span as a bridge and its way up as plain road. Where a road passes below close to the bridge's
# end there is no room to climb without it, so that much of the road beyond (at most so many metres) belongs to the bridge.
RAMPS = [(9966, 7147, 60), (9900, 7108, 150), (23867, 3958, 150)]
def cut_ramps(roads):
    G['ramp'] = []
    for x, z, most in RAMPS:
        if not (X0 + 300 < x < X0 + NX * B - 300 and Z0 + 300 < z < Z0 + NZ * B - 300): continue
        i, e = min(((i, e) for i, q in enumerate(roads) for e in (0, -1)), key=lambda a: math.dist(roads[a[0]][0][a[1]], (x, z)))
        if math.dist(roads[i][0][e], (x, z)) > 30: print('no road for the ramp at', x, z); continue
        q = roads[i]; p = q[0] if e == 0 else q[0][::-1]; l = LineString(p); m = l.length if l.length < most + 8 else most
        cut = [p[0]] + [c for c in p[1:-1] if l.project(Point(c)) < m - 3] + [l.interpolate(m).coords[0]]; rest = [cut[-1]] + [c for c in p[1:] if l.project(Point(c)) > m + 0.01]
        G['ramp'].append(cut)
        if m < l.length: roads[i] = (rest if e == 0 else rest[::-1], *q[1:])
        else: roads.pop(i)
    return roads

def ramps(br):
    for cut in G['ramp']:
        q, e = min(((q, e) for q in br for e in (0, -1)), key=lambda a: math.dist(a[0]['p'][a[1]][:2], cut[0])); assert math.dist(q['p'][e][:2], cut[0]) < 2, cut[0]
        add = []
        for a, b in zip(cut, cut[1:]): n = max(1, math.ceil(math.dist(a, b) / 7)); add += [[round(a[0] + (b[0] - a[0]) * k / n, 2), round(a[1] + (b[1] - a[1]) * k / n, 2), q['p'][e][2]] for k in range(1, n + 1)]
        q['p'] = q['p'] + add if e else add[::-1] + q['p']; print('ramp of', round(LineString(cut).length), 'm at', [round(v) for v in cut[0]])

def true_width(q):
    """The game map draws its roads broad, to be seen from above. Here they are as wide as such roads are built in Goa: a highway
    two lanes and a shoulder each way, a main road two lanes, a village road a car and a half. In town they keep their room."""
    p, w, f, c = q[:4]; one = f & 4
    n = len(p); inner = statistics.median(dens(*p[i]) for i in {0, n // 2, n - 1}) > 0.12
    if c in (0, 2) and not one and not inner: return 7.6 if c == 0 else 7.4   # (both ways on one road: photographs of NH 748 and NH 66 south show 6.1-6.9 m between the edge lines and a hand of tarmac beyond)
    if c in (0, 1, 2, 3): return {0: 10.5, 1: 7.0, 2: 9.0 if one else 10.0, 3: 7.0}[c]
    if inner: return w
    return min(w, 7.6 if c in (4, 5) else 6.6 if c in (6, 7) else 5.5 if c == 8 else 4.8 if c == 9 else w)
def apart(roads):
    """A main road's two directions are often mapped so close that they would run into one another. Real ones have a divider: each
    is moved aside a little, up to 9 m from middle to middle, but not where a bridge carries on. Returns the roads and, for each, how far off its other direction is."""
    ends = [(a[0] + c * W0, a[1] - r * H0) for k, r, c in PIECES for q in json.load(open(f'{SRC}/{k}.bridges.json')) for a in (q['q'][0], q['q'][-1])]; et = STRtree([Point(e) for e in ends])
    fine = []
    for q in roads:
        p = [q[0][0]]
        if q[2] & 4 and q[3] <= 5 and not q[2] & 2:
            for a, b in zip(q[0], q[0][1:]): n = max(1, math.ceil(math.dist(a, b) / 8)); p += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) if k < n else b for k in range(1, n + 1)]
        else: p = q[0]
        fine.append((p, *q[1:]))
    idx = [i for i, q in enumerate(fine) if q[2] & 4 and q[3] <= 5 and not q[2] & 2 and LineString(q[0]).length > 25]; L = {i: LineString(fine[i][0]) for i in idx}; t = STRtree([L[i] for i in idx]); key = lambda a: (round(a[0] * 10), round(a[1] * 10)); move, off = {}, [99] * len(fine)
    for i in idx:
        p = fine[i][0]; D = []
        for k, a in enumerate(p):
            u, v = p[max(0, k - 1)], p[min(len(p) - 1, k + 1)]; ux, uz = v[0] - u[0], v[1] - u[1]; h = math.hypot(ux, uz) or 1; P = Point(a); best = None
            for j in t.query(P.buffer(14)):
                j = idx[j]
                if j == i: continue
                s = L[j].project(P); c, d = L[j].interpolate(max(0, s - 2)), L[j].interpolate(s + 2); n = L[j].interpolate(s); wx, wz = d.x - c.x, d.y - c.y; g = math.hypot(wx, wz) or 1; e = P.distance(n)
                if (ux * wx + uz * wz) / h / g < -0.9 and 1.2 < e < 14 and abs((n.x - a[0]) * ux + (n.y - a[1]) * uz) / h < 1.5 and (best is None or e < best[0]): best = (e, n.x, n.y)
            if best:
                D.append(best[0]); e = max(0, 9 - best[0]) / 2 * min(1, ends and P.distance(et.geometries[et.nearest(P)]) / 60)
                if e > 0: move.setdefault(key(a), []).append(((a[0] - best[1]) / best[0] * e, (a[1] - best[2]) / best[0] * e))
        if len(D) > len(p) * 0.4: off[i] = max(9, statistics.median(D))
    out = []
    for q in fine: out.append(([(a[0] + statistics.fmean(m[0] for m in v), a[1] + statistics.fmean(m[1] for m in v)) if (v := move.get(key(a))) else a for a in q[0]], *q[1:]))
    print(len(move), 'points of paired roads moved apart', flush=True); return out, off

def squares():
    """The paved squares people walk on, as the map has them, and the benches that stand on them."""
    on = lambda q: ((q['lon'] - 73.833079) * 111320 * math.cos(math.radians(15.504804)) + W0 / 2, (15.504804 - q['lat']) * 110540 + H0 / 2); sq = []; seats = []
    for e in osm(ROADS):
        t = e.get('tags') or {}; g = e.get('geometry') or []
        if t.get('highway') == 'pedestrian' and (t.get('area') == 'yes' or t.get('place') == 'square') and len(g) > 3:
            p = Polygon([on(q) for q in g]).buffer(0)
            if X0 < p.centroid.x < X0 + NX * B and Z0 < p.centroid.y < Z0 + NZ * B and p.area > 30: sq += polys(p)
    for e in json.load(open('../data/panjim.osm.json', encoding='utf-8'))['elements']:
        if e['type'] == 'node' and (e.get('tags') or {}).get('amenity') == 'bench': seats.append(on(e))
    return sq, seats
def beside(roads):
    """A road along a square keeps off it: moved aside a little where the two touch, and no wider than the room there is."""
    out = []; n = 0; t = STRtree(G['sq'])
    for q in roads:
        l = LineString(q[0]); near = [G['sq'][j] for j in t.query(l.buffer(7))]; near = [s for s in near if l.intersection(s.buffer(6)).length > max(25, l.length * 0.4) and l.intersection(s).length < 5]
        if not near or q[2] & 3: out.append(q); continue
        s = unary_union(near); p = [q[0][0]]; n += 1
        for a, b in zip(q[0], q[0][1:]): k = max(1, math.ceil(math.dist(a, b) / 6)); p += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) if i < k else b for i in range(1, k + 1)]
        f = []; room = []
        for a in p:
            P = Point(a); d = P.distance(s); o = s.boundary.interpolate(s.boundary.project(P)); m = max(0, 3.5 - d) * min(1, l.project(P) / 14, (l.length - l.project(P)) / 14) if 0.3 < d < 6 else 0
            f.append((a[0] + (a[0] - o.x) / d * m, a[1] + (a[1] - o.y) / d * m) if m > 0 else a)
            if m > 0 or 3.5 <= d < 6: room.append(d + m)
        out.append((f, min(q[1], max(6.4, 2 * statistics.median(room))) if room else q[1], *q[2:])); print('beside a square:', q[4].encode('ascii', 'replace').decode(), q[1], '->', round(out[-1][1], 1), flush=True)
    return out

def rising():
    """The parts of the bridges' ramps that one can neither ride under nor over: 0.4 to 4.9 m up (from the run with `culverts`)."""
    f = f'{SRC}/lift{AREA}.json'; seg = []
    if AREA and os.path.exists(f):
        for n, (w, p) in enumerate(json.load(open(f))):
            for a, b in zip(p, p[1:]):
                h = (a[2] + b[2]) / 2; L = math.dist(a[:2], b[:2])
                if 0.4 < h < 4.9 and L > 0.5: seg.append((LineString([a[:2], b[:2]]), w, (b[0] - a[0]) / L, (b[1] - a[1]) / L, a[0], a[1], L, n))
    return seg

def swing(lines, seg, most, fixed, slope=5):
    """Lines (points, width) that run along a ramp, moved aside until they are clear of its side; smoothly, and together where they meet."""
    if not seg: return [q[0] for q in lines], 0
    t = STRtree([s[0] for s in seg]); key = lambda a: (round(a[0] * 5), round(a[1] * 5)); F = []; M = []; n = 0
    for p, w in lines:
        l = LineString(p)
        if not len(t.query(l.buffer(w / 2 + 9))): F.append(None); M.append(None); continue
        f = [p[0]]
        for a, b in zip(p, p[1:]): k = max(1, math.ceil(math.dist(a, b) / 6)); f += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) if i < k else b for i in range(1, k + 1)]
        F.append(f); M.append([(0.0, 0.0)] * len(f))
    for turn in range(3):
        for q, (p, w) in enumerate(lines):
            f = F[q]
            if not f or turn: continue
            hit = []; cost = {1: 0.0, -1: 0.0}
            for i, a in enumerate(f):
                u, v = f[max(0, i - 1)], f[min(len(f) - 1, i + 1)]; L = math.dist(u, v) or 1; dx, dz = (v[0] - u[0]) / L, (v[1] - u[1]) / L; shut = []
                for j in t.query(Point(a).buffer(most + w / 2 + 6)):
                    _, sw, ux, uz, ax, az, sl, own = seg[j]; along = (a[0] - ax) * ux + (a[1] - az) * uz; c = dx * ux + dz * uz
                    if -3 < along < sl + 3 and abs(c) > 0.88: at = (-(a[0] - ax) * uz + (a[1] - az) * ux) * (-1 if c > 0 else 1); R = sw / 2 + w / 2 + 0.8; shut.append((at - R, at + R))   # (this far aside, it is in the way)
                if not any(b < 0 < e for b, e in shut): continue
                go = {}
                for way in (1, -1):
                    d = 0
                    for _ in range(9):
                        x = [e if way > 0 else b for b, e in shut if b + 0.01 < d < e - 0.01]
                        if not x: break
                        d = max(x) if way > 0 else min(x)
                    go[way] = d; cost[way] += abs(d) if abs(d) <= most else 30
                hit.append((i, dx, dz, go))
            if len(hit) < 3: continue
            side = 1 if cost[1] <= cost[-1] else -1
            for i, dx, dz, go in hit: d = max(-most, min(most, go[side])); M[q][i] = (-dz * d, dx * d)
        node = {}
        for f, m in zip(F, M):
            if f:
                for e in (0, -1):
                    k = key(f[e]); o = node.get(k, (0, 0)); node[k] = max(o, m[e], key=lambda a: math.hypot(*a))
        for q, f in enumerate(F):
            if not f: continue
            m = M[q]; S = [0.0]
            for i, a in enumerate(f): m[i] = node.get(key(a), m[i])
            for a, b in zip(f, f[1:]): S.append(S[-1] + math.dist(a, b))
            for order in (range(1, len(f)), range(len(f) - 2, -1, -1)):   # it leaves its line no faster than one in `slope`
                for i in order:
                    j = i - 1 if order.step > 0 else i + 1; g = math.hypot(*m[j]); r = g - abs(S[i] - S[j]) / slope
                    if r > math.hypot(*m[i]): m[i] = (m[j][0] * r / g, m[j][1] * r / g)
            for i, a in enumerate(f):
                r = min([1e9] + [abs(S[i] - S[e]) / slope for e in (0, len(f) - 1) if key(f[e]) in fixed]); g = math.hypot(*m[i])
                if g > r: m[i] = (m[i][0] * r / g, m[i][1] * r / g)
    out = []
    for (p, w), f, m in zip(lines, F, M):
        if not f or not any(math.hypot(*a) > 0.05 for a in m): out.append(p); continue
        n += 1; out.append([(a[0] + b[0], a[1] + b[1]) for a, b in zip(f, m)])
    return out, n

def clear_of_ramps(roads):
    """A road on the ground that runs along a bridge's ramp keeps clear of the ramp's side."""
    seg = rising(); fixed = {(round((a[0] + c * W0) * 5), round((a[1] - r * H0) * 5)) for k, r, c in PIECES for q in json.load(open(f'{SRC}/{k}.bridges.json')) for a in (q['q'][0], q['q'][-1])}
    few = [i for i, q in enumerate(roads) if q[3] > 3]; o, m = swing([(roads[i][0], roads[i][1]) for i in few], seg, 13, fixed); p = [q[0] for q in roads]; big = [i for i, q in enumerate(roads) if q[3] <= 3]; a, n = swing([(roads[i][0], roads[i][1]) for i in big], [s for s in seg if s[1] > 8], 8, fixed)
    for i, c in zip(few + big, o + a): p[i] = c
    print(n + m, 'roads kept clear of a ramp', flush=True); return [(a, *q[1:]) for a, q in zip(p, roads)]

def aside(br, roads):
    """A narrow ramp that comes down along a main road comes down beside it, not on it; and a narrow bridge has no sharp corners."""
    main = [(LineString([a, b]), q[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L, a[0], a[1], L, -1) for q in roads if q[3] <= 3 for a, b in zip(q[0], q[0][1:]) if (L := math.dist(a, b)) > 0.5]; seg = rising()
    if not main or not seg: return
    high = shapely.unary_union([s[0] for s in seg if s[1] <= 8]).buffer(1); n = 0; few = [q for q in br if q['w'] <= 8 and not q['f'] & 8]
    for q in few:
        if q['w'] >= 5 and LineString([a[:2] for a in q['p']]).intersection(high).length > 20:
            near = [m for m in main if m[0].distance(LineString([a[:2] for a in q['p']])) < 12 and m[0].buffer(9).intersects(high)]; ends = {(round(a[0] * 5), round(a[1] * 5)) for a in (q['p'][0], q['p'][-1])}
            p, k = swing([([tuple(a[:2]) for a in q['p']], q['w'])], near, 7, ends); n += k
            if k: l = LineString([a[:2] for a in q['p']]); q['p'] = [[round(a[0], 2), round(a[1], 2), q['p'][0][2]] for a in p[0]]
        if q['w'] < 5:
            for _ in range(8): p = q['p']; q['p'] = [p[0]] + [[(a[j] + 2 * b[j] + c[j]) / 4 for j in (0, 1)] + [b[2]] for a, b, c in zip(p, p[1:], p[2:])] + [p[-1]]
    print(n, 'narrow ramps brought down beside a main road', flush=True)

def off_lanes(b, r):
    """The map has a few houses lying across a lane (two surveys that do not quite agree): cut back to the roadside."""
    half = [min(q[1] / 2, max(1.8, q[1] * 0.22 + 0.95)) for q in r]; L = [LineString(q[0]) for q in r]; W = [l.buffer(h) for l, h in zip(L, half)]; t = STRtree(W); out = []; n = gone = 0
    for q in b:
        g = shapely.make_valid(Polygon(q[0])); on = [j for j in t.query(g, predicate='intersects') if not r[j][2] & 17 and W[j].intersection(g).area > 0.25]
        if not on: out.append(q); continue
        n += 1; k = max(polys(g.difference(unary_union([L[j].buffer(half[j] + 0.6) for j in on]))), key=lambda p: p.area, default=None)
        if k is None or k.area < 18: gone += 1; continue
        out.append(([c for c in k.exterior.coords[:-1]], *q[1:]))
    print(n, 'houses lay across a lane,', gone, 'of them nothing but road', flush=True); return out

def level_lots(E):
    """Flat ground under the big buildings of the river plain: the height survey saw their roofs and trees there."""
    g = [q for q, l in zip(G['sol'], [l for l in G['l'] if l[0] != 'atalsetu']) if l[0] in ('imb', 'postoffice', 'kadamba', 'donbosco', 'mahalaxmi', 'sebastian')]
    for s in g:
        s = s.convex_hull; x0, z0, x1, z1 = s.bounds; N = [(i, j, s.distance(Point(X0 + i * T, Z0 + j * T))) for i in range(int((x0 - 60 - X0) // T), int((x1 + 60 - X0) // T) + 2) for j in range(int((z0 - 60 - Z0) // T), int((z1 + 60 - Z0) // T) + 2)]
        lev = float(np.percentile([E[j, i] for i, j, d in N if d < 5], 40))
        for i, j, d in N:
            k = 1 if d < 29 else max(0, 1 - (d - 29) / 30)
            if E[j, i] > 60: E[j, i] = int(E[j, i] + (lev - E[j, i]) * k)

QW = 5.5   # how wide the walk by the river is
def quays(E):
    """Where a main road runs beside the river there is a walk with a railing on a stone wall, and the water beyond it."""
    def at(x, z):
        u, v = min(E.shape[1] - 1.001, max(0, (x - X0) / T)), min(E.shape[0] - 1.001, max(0, (z - Z0) / T)); i, j = int(u), int(v); a, b = u - i, v - j
        return ((E[j, i] * (1 - a) + E[j, i + 1] * a) * (1 - b) + (E[j + 1, i] * (1 - a) + E[j + 1, i + 1] * a) * b) / 100
    out = []
    for r, q in enumerate(G['r']):
        if q[3] > 4 or q[2] & 2: continue
        l = G['rl'][r]; n = int(l.length // 4); m = l.centroid
        if not (7400 < m.x < 9960 and 6500 < m.y < 7900): continue   # (Panjim's own front on the Mandovi and the creek)
        if n < 6: continue
        for side in (1, -1):
            S = []
            for k in range(n + 1):
                s = l.length * k / n; p = l.interpolate(s); a, b = l.interpolate(max(0, s - 3)), l.interpolate(min(l.length, s + 3)); h = math.hypot(b.x - a.x, b.y - a.y) or 1; nx, nz = -(b.y - a.y) / h * side, (b.x - a.x) / h * side; w = q[1] / 2; f = lambda d: (p.x + nx * (w + d), p.y + nz * (w + d)); ok = dens(p.x, p.y) > 0.03
                D = next((d for d in range(0, 47, 2) if at(*f(d)) < 0.3), None); ok = ok and D is not None and sum(at(*f(D + o)) < 0.3 for o in (12, 26, 45, 70, 110)) == 5
                if ok:
                    ray = LineString([f(0.4), f(max(D, QW) + 6)]); ok = not len(G['bt'].query(ray.buffer(1), predicate='intersects')) and not any(j != r and G['rl'][j].distance(ray) < G['r'][j][1] / 2 for j in G['rt'].query(ray.buffer(8)) if G['r'][j][3] <= 9)
                S.append((*f(QW), nx, nz, max(1.3, at(*f(0)))) if ok else None)
            for k in range(1, n):   # (a gap of a few metres is bridged)
                if S[k] is None and S[k - 1]:
                    m = next((m for m in range(k, min(n + 1, k + 4)) if S[m]), None)
                    if m: S[k] = tuple(a + (b - a) / (m - k + 1) for a, b in zip(S[k - 1], S[m]))
            k = 0
            while k <= n:
                if S[k] is None: k += 1; continue
                m = k
                while m < n and S[m + 1]: m += 1
                if m - k >= 12:
                    P = [list(a) for a in S[k:m + 1]]
                    for _ in range(5): P = [P[0]] + [[(a[i] + 2 * b[i] + c[i]) / 4 for i in range(5)] for a, b, c in zip(P, P[1:], P[2:])] + [P[-1]]
                    out.append(P)
                k = m + 1
    keep = []   # (a road can be in the map twice)
    for o in sorted(out, key=len, reverse=True):
        mid = o[len(o) // 2]
        if not any(min(math.dist(mid[:2], a[:2]) for a in k) < 5 for k in keep): keep.append(o)
    out = keep
    # one run carries on into the next: joined where their ends meet
    joined = True
    while joined:
        joined = False
        for i in range(len(out)):
            for j in range(len(out)):
                if i != j and out[i] and out[j] and math.dist(out[i][-1][:2], out[j][0][:2]) < 13 and out[i][-1][2] * out[j][0][2] + out[i][-1][3] * out[j][0][3] > 0.6: out[i] = out[i] + out[j]; out[j] = None; joined = True
        out = [o for o in out if o]
    # the land's corners out over the water are brought up to the walk, so that it is level with its road (the game cuts the river's bed back in)
    A = [a for o in out for a in o]; t = STRtree([Point(a[:2]) for a in A]); F = E.copy()
    for a in {(int((a[0] - X0) // T) + i, int((a[1] - Z0) // T) + j) for a in A for i in range(-2, 4) for j in range(-2, 4)}:
        x, z = X0 + a[0] * T, Z0 + a[1] * T; n = A[t.nearest(Point(x, z))]
        if math.dist((x, z), n[:2]) < 31 and (x - n[0]) * n[2] + (z - n[1]) * n[3] > -QW - 1: F[a[1], a[0]] = round(n[4] * 100)
    E[:] = F
    print('river walks:', [round(sum(math.dist(a[:2], b[:2]) for a, b in zip(o, o[1:]))) for o in out], 'm'); return [[round(v, 2) for a in o for v in a] for o in out]

def tapers():
    """Where one road runs on into a broader one, the edges ease across instead of jumping: (outline, both roads)."""
    at, out = {}, []
    for i, q in enumerate(G['r']):
        for e in (0, -1): at.setdefault((round(q[0][e][0] * 4), round(q[0][e][1] * 4)), []).append((i, e))
    for v in at.values():
        if len(v) != 2 or v[0][0] == v[1][0]: continue
        (i, e), (j, g) = sorted(v, key=lambda a: G['r'][a[0]][1]); w, W = G['r'][i][1], G['r'][j][1]
        if W - w < 0.3: continue
        a, b = G['rl'][i], G['rl'][j]; pa, pb = a.interpolate(min(3, a.length) if e == 0 else max(0, a.length - 3)), b.interpolate(min(3, b.length) if g == 0 else max(0, b.length - 3)); o = Point(G['r'][i][0][e]); u, t = (pa.x - o.x, pa.y - o.y), (pb.x - o.x, pb.y - o.y); m = math.hypot(*u) * math.hypot(*t)
        if m < 1 or (u[0] * t[0] + u[1] * t[1]) / m > -0.7: continue
        L = min(a.length * 0.8, 9 * (W - w)); n = max(2, int(L // 2)); S = [k * L / n for k in range(n + 1)]; P = [a.interpolate(s if e == 0 else a.length - s) for s in S]; l, r = [], []
        for k, c in enumerate(P):
            d, f = P[max(0, k - 1)], P[min(n, k + 1)]; x, z = f.x - d.x, f.y - d.y; h = math.hypot(x, z) or 1; k2 = S[k] / L; y = (W + (w - W) * k2 * k2 * (3 - 2 * k2)) / 2; l.append((c.x - z / h * y, c.y + x / h * y)); r.append((c.x + z / h * y, c.y - x / h * y))
        out.append(shapely.make_valid(Polygon(l + r[::-1])))
    return out

def dry(E):
    """The coarse heights let some riverside roads and houses dip under the tide: every tile they touch stands clear of it."""
    def lift(P, cm):
        i = np.clip(((P[:, 0] - X0) // T).astype(int), 0, E.shape[1] - 2); j = np.clip(((P[:, 1] - Z0) // T).astype(int), 0, E.shape[0] - 2)
        for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)): E[j + b, i + a] = np.maximum(E[j + b, i + a], cm)
    P = []
    for q in G['r']:
        for (ax, az), (bx, bz) in zip(q[0], q[0][1:]):
            L = math.hypot(bx - ax, bz - az)
            if L < 0.01: continue
            t = np.linspace(0, 1, int(L // 4) + 2); nx, nz = -(bz - az) / L, (bx - ax) / L
            for o in (-1, 0, 1): d = o * (q[1] / 2 + 2.6); P.append(np.stack([ax + (bx - ax) * t + nx * d, az + (bz - az) * t + nz * d], 1))
    lift(np.concatenate(P), 95); lift(np.concatenate([np.array(b[0]) for b in G['b']]), 80)

def meet(br, E):
    """Where a road leaves a level ramp on ground that falls away to the side, the ground beside the ramp comes up to it: no step at its edge."""
    n = 0
    for q in br:
        S = 0.0; P = q['p']; J = q.get('j', [])
        for k in range(len(P) - 1):
            (ax, az, ay), (bx, bz, by) = P[k][:3], P[k + 1][:3]; L = math.hypot(bx - ax, bz - az); m = S + L / 2; S += L
            if L < 0.01 or not any(a <= m <= b for a, b in J): continue
            nx, nz = -(bz - az) / L, (bx - ax) / L; y = round(((ay + by) / 2 - 0.08) * 100)
            for e in (-1, 1):
                x, z = (ax + bx) / 2 + nx * e * (q['w'] / 2 + 0.6), (az + bz) / 2 + nz * e * (q['w'] / 2 + 0.6); i, j = int((x - X0) // T), int((z - Z0) // T)
                if not (0 <= i < E.shape[1] - 1 and 0 <= j < E.shape[0] - 1): continue
                c = E[j:j + 2, i:i + 2]
                if c.mean() < y - 25 and c.min() > y - 250: n += int((c < y).sum()); np.maximum(c, y, out=c)
        q.pop('j', None)
    return n

def decks(br, E, K, ends, roads):
    """How high every bridge's road runs. Level with the ground where it meets an ordinary road; over the river 7 m up (Atal
    Setu 24 m); over a road, high enough for a bus to pass below; and never steeper than a real approach. Where that leaves no
    room, and where a road joins it on the way, it lies level with that road and its walls are open there (`o`: from and to, in
    metres along it). `s`: where its pillars stand, none of them on a road."""
    import heapq
    def at(x, z):
        u, v = min(E.shape[1] - 1.001, max(0, (x - X0) / T)), min(E.shape[0] - 1.001, max(0, (z - Z0) / T)); i, j = int(u), int(v); a, b = u - i, v - j
        return ((E[j, i] * (1 - a) + E[j, i + 1] * a) * (1 - b) + (E[j + 1, i] * (1 - a) + E[j + 1, i + 1] * a) * b) / 100
    wet = lambda x, z: K[min(K.shape[0] - 1, max(0, int((z - Z0) // T))), min(K.shape[1] - 1, max(0, int((x - X0) // T)))] in (0, 9)
    node, idx, nb, need, cap = [], {}, [], [], []
    def nd(x, z):
        k = (round(x), round(z))
        if k not in idx: idx[k] = len(node); node.append((x, z)); nb.append([]); need.append(-9.0); cap.append(1e9)
        return idx[k]
    for q in br:
        q['n'] = [nd(a[0], a[1]) for a in q['p']]; L = sum(math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(q['p'], q['p'][1:])); atal = q['f'] & 8; big = L > 160 or atal
        for a, b in zip(q['n'], q['n'][1:]):
            if a != b: d = math.hypot(node[a][0] - node[b][0], node[a][1] - node[b][1]); nb[a].append((b, d)); nb[b].append((a, d))
        for n in q['n']: g = max(0.6, at(*node[n])); need[n] = max(need[n], max(24 if atal else 7, g + 5 if g > 2 else 0) if wet(*node[n]) and big else g + (5.5 if big and atal else 0.25))
    tree = STRtree(shapely.points(np.array(ends)))
    for i, (x, z) in enumerate(node):
        if len(nb[i]) <= 1 and (len(tree.query(Point(x, z), predicate='dwithin', distance=2.5)) or not wet(x, z)): cap[i] = need[i] = max(0.6, at(x, z)) + 0.06
    # the roads that cross it on the way, or end at it: (bridge, metres along, road's width across it, nodes near by, joins)
    rl = [LineString(q[0]) for q in roads]; rt = STRtree(rl); cross = []
    def through(p):   # the road meets, or carries on as, another road that passes below here: it joins nothing up on the bridge
        D = []
        for i in rt.query(p.buffer(0.6), predicate='intersects'):
            c = roads[i][0]
            if 3 < rl[i].project(p) < rl[i].length - 3: return True
            for a, b in ((c[0], c[1]), (c[-1], c[-2])):
                if math.dist(a, (p.x, p.y)) < 0.6: L = math.dist(a, b) or 1; D.append(((b[0] - a[0]) / L, (b[1] - a[1]) / L, roads[i][3], roads[i][2] & 4))
        return any(a[0] * b[0] + a[1] * b[1] < -0.8 and a[2:] == b[2:] for k, a in enumerate(D) for b in D[:k])
    for bi, q in enumerate(br):
        P = [node[n] for n in q['n']]; line = LineString(P) if len(set(P)) > 1 else None; q['o'] = []; q['s'] = []
        if line is None: continue
        S = [0.0]
        for a, b in zip(P, P[1:]): S.append(S[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
        for i in rt.query(line.buffer(q['w'] / 2 + 1), predicate='intersects'):
            r = rl[i]; w = roads[i][1]; hit = r.intersection(line); pts = [p for p in (hit.geoms if hasattr(hit, 'geoms') else [hit]) if p.geom_type == 'Point' and not p.is_empty]
            for e in (0, -1):
                p = Point(r.coords[e]); d = line.distance(p)
                if d < q['w'] / 2 + 1 and not any(p.distance(o) < 3 for o in pts): pts.append(p)
            for p in pts:
                s = line.project(p)
                if s < 6 or s > S[-1] - 6: continue
                j = min(range(len(S)), key=lambda k: abs(S[k] - s)); t = r.project(p); a, b = r.interpolate(max(0, t - 3)), r.interpolate(min(r.length, t + 3)); k = max(1, min(len(S) - 1, next((k for k in range(1, len(S)) if S[k] >= s), len(S) - 1)))
                ux, uz = P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]; sn = abs(ux * (b.y - a.y) - uz * (b.x - a.x)) / max(1e-6, math.hypot(ux, uz) * math.hypot(b.x - a.x, b.y - a.y)); half = min(26, (w / 2 + 0.8 + q['w'] / 2 * math.sqrt(max(0, 1 - sn * sn))) / max(0.3, sn))
                near = [q['n'][k] for k in range(len(S)) if abs(S[k] - s) <= half + 4] or [q['n'][j]]; joins = not through(p) and min(t, r.length - t) < 0.6 and len(tree.query(p, predicate='dwithin', distance=0.6)) > 0 and line.distance(p) < 0.6 and min(math.hypot(p.x - a, p.y - b) for a, b in P) < 0.8
                cross.append((bi, s, half, near, joins, at(p.x, p.y)))
    for bi, s, half, near, joins, g in cross:
        if joins: br[bi].setdefault('j', []).append((s - half - 1, s + half + 1))
    print('roads that join a bridge on the way:', [(round(node[c[3][0]][0]), round(node[c[3][0]][1])) for c in cross if c[4]])
    for bi, s, half, near, joins, g in cross:
        if not joins:
            for n in near: need[n] = max(need[n], max(0.6, g) + 5.9)
    def spread(v, sign, grade):
        o = [sign * a for a in v]; h = [(-a, i) for i, a in enumerate(o)]; heapq.heapify(h)
        while h:
            a, i = heapq.heappop(h); a = -a
            if a < o[i] - 1e-9: continue
            for j, d in nb[i]:
                if a - grade * d > o[j] + 1e-6: o[j] = a - grade * d; heapq.heappush(h, (-o[j], j))
        return [sign * a for a in o]
    # no bridge dips into the ground it leaves from, anywhere across its width
    soil = [at(*n) + 0.05 for n in node]
    for q in br:
        P = [node[i] for i in q['n']]
        for k, i in enumerate(q['n']):
            a, b = P[max(0, k - 1)], P[min(len(P) - 1, k + 1)]; L = math.dist(a, b) or 1; nx, nz = -(b[1] - a[1]) / L * q['w'] / 2, (b[0] - a[0]) / L * q['w'] / 2
            if len(nb[i]) > 1: soil[i] = max(soil[i], *[min(soil[i] + 0.3, at(P[k][0] + nx * e, P[k][1] + nz * e) + 0.05) for e in (-1, -0.5, 0.5, 1)])
    def level():
        hi, lo = spread(need, 1, 0.045), spread(cap, -1, 0.075); y = [max(0.4, min(a, b), low) for a, b, low in zip(hi, lo, soil)]
        for _ in range(8): y = [max(a, low) for a, low in zip(smooth(y), soil)]
        return y
    smooth = lambda y: [y[i] if cap[i] < 1e8 or not nb[i] else (2 * y[i] + sum(y[j] for j, _ in nb[i])) / (2 + len(nb[i])) for i in range(len(y))]
    # two ramps so close that one lies over the other's edge are at one height there
    beside_ = []
    if AREA:
        nl = [LineString([node[i] for i in q['n']]) if len({node[i] for i in q['n']}) > 1 else None for q in br]
        for bi, q in enumerate(br):
            for oi, o in enumerate(br):
                if oi == bi or nl[bi] is None or nl[oi] is None or nl[bi].distance(nl[oi]) > 8: continue
                for i, c in zip(q['n'], range(len(q['n']))):
                    if i in o['n'] or nl[oi].distance(Point(node[i])) > (q['w'] + o['w']) / 2 + 0.4: continue
                    s = nl[oi].project(Point(node[i]))
                    if s < 1 or s > nl[oi].length - 1: continue
                    a, b = q['n'][max(0, c - 1)], q['n'][min(len(q['n']) - 1, c + 1)]; u, v = nl[oi].interpolate(s - 1), nl[oi].interpolate(s + 1); L = math.dist(node[a], node[b]) or 1; g = math.hypot(v.x - u.x, v.y - u.y) or 1
                    if abs((node[b][0] - node[a][0]) * (v.x - u.x) + (node[b][1] - node[a][1]) * (v.y - u.y)) / L / g < 0.8: continue
                    beside_.append((i, min(o['n'], key=lambda k: math.dist(node[k], node[i]))))
    flat, y = set(), None
    for go in range(6):   # what cannot be high enough lies level instead, and then the rest is worked out again
        if go: new = [k for k, (bi, s, half, near, joins, g) in enumerate(cross) if k not in flat and (joins if go == 1 else min(y[n] for n in near) - max(0.6, g) < 4.1)]
        else: new = [k for k, c in enumerate(cross) if c[4]]
        if go > 1 and not new: break
        for k in new:
            flat.add(k)
            for n in cross[k][3]: cap[n] = min(cap[n], max(0.6, at(*node[n])) + 0.06); need[n] = min(need[n], cap[n])
        y = level()
    keep = list(need); n = 0
    for _ in range(4):
        m = [(i, j) for i, j in beside_ if 0.3 < y[j] - y[i] < 3.2 and cap[i] > 1e8]
        if not m: break
        n = max(n, len(m))
        for i, j in m: need[i] = max(need[i], y[j])
        y = level()
    if beside_: print(n, 'points of ramps raised level with the one beside')
    for q in br: q['x'] = []
    for k in flat:   # where a road goes right across, the divider between two such bridges is open too
        bi, s, half, near, joins, g = cross[k]
        if not joins: br[bi]['x'].append([round(s - half - 1, 1), round(s + half + 1, 1)])
    for k in flat: bi, s, half = cross[k][:3]; br[bi]['o'].append([round(s - half - 1, 1), round(s + half + 1, 1)])
    print(len(cross), 'roads meet a bridge on the way:', sum(c[4] for c in cross), 'join it,', len(flat) - sum(c[4] for c in cross), 'cross level for want of room,', len(cross) - len(flat), 'pass below')
    G['lift'] = [[q['w'], [[round(node[n][0], 2), round(node[n][1], 2), round(y[n] - at(*node[n]), 2)] for n in q['n']]] for q in br]
    # what never leaves the ground is no bridge but a culvert: a whole run of them is laid as ordinary road instead (see `load`)
    grp = list(range(len(node)))
    def top(i):
        while grp[i] != i: grp[i] = grp[grp[i]]; i = grp[i]
        return i
    for q in br:
        for a, b in zip(q['n'], q['n'][1:]): grp[top(a)] = top(b)
    high = {top(i) for i, n in enumerate(node) if y[i] - at(*n) > 1.4 or at(*n) < 0.5 or wet(*n)}
    low = [q for q in br if top(q['n'][0]) not in high]
    # no side wall across a road that runs beside the bridge or into it at about its own height
    n = 0
    for q in br:
        P = [node[i] for i in q['n']]; Y = [y[i] for i in q['n']]; S = 0; bad = []
        for k in range(1, len(P)):
            L = math.dist(P[k - 1], P[k])
            if L < 0.01: continue
            nx, nz = -(P[k][1] - P[k - 1][1]) / L, (P[k][0] - P[k - 1][0]) / L; m = max(1, int(L // 1.5))
            for j in range(m + 1):
                t = j / m; cx, cz, h = P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t, Y[k - 1] + (Y[k] - Y[k - 1]) * t
                for e in (1, -1):
                    c = Point(cx + nx * e * (q['w'] / 2 + 0.2), cz + nz * e * (q['w'] / 2 + 0.2))
                    if abs(h - at(c.x, c.y)) < 1.5 and any(rl[i].distance(c) < roads[i][1] / 2 + 0.9 for i in rt.query(c.buffer(8))): bad.append(S + L * t)
            S += L
        for v in sorted(bad):
            if q['o'] and q['o'][-1][0] - 2.5 <= v <= q['o'][-1][1] + 2.5: q['o'][-1] = [round(min(q['o'][-1][0], v - 2), 1), round(max(q['o'][-1][1], v + 2), 1)]
            else: q['o'].append([round(v - 2, 1), round(v + 2, 1)]); n += 1
    print(n, 'more openings in side walls')
    # pillars: every 32 m (18 m under a small one), moved along to where no road is
    for q in br:
        P = [node[n] for n in q['n']]; L = sum(math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(P, P[1:]))
        if L < 20: continue
        line = LineString(P); big = L > 60; R = 1.25 if big else 0.8; s = 16
        while s < L:
            for d in (0, 2, -2, 4, -4, 6, -6, 9, -9, 12, -12):
                if not 3 < s + d < L - 3: continue
                p = line.interpolate(s + d)
                if all(rl[i].distance(p) > roads[i][1] / 2 + R for i in rt.query(p.buffer(12))): q['s'].append(round(s + d, 1)); break
            s += 32 if big else 18
    low = [[[c for n in q['n'] for c in node[n][:2]], q['w'], q['f'] & ~1, q['c']] for q in low]
    for q in br: q['p'] = [[round(node[n][0], 2), round(node[n][1], 2), round(y[n], 2)] for n in q.pop('n')]
    return low

def polys(g): return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 0.05]
def lines(g):
    if g.is_empty: return []
    return [l for l in (g.geoms if hasattr(g, 'geoms') else [g]) if l.geom_type == 'LineString' and l.length > 0.4]
def enc(pts, x, z): return [int(round(v)) for a in pts for v in ((a[0] - x) * 50, (a[1] - z) * 50)]     # 2 cm steps

def facing(P):
    """Which way a church looks, in degrees: the end of its long side with open ground before it, best with a road there, else the west."""
    best = None
    for a, b in zip(P, np.roll(P, -1, 0)):
        d = b - a; l = np.hypot(*d)
        if l < 1: continue
        d = d / l; t = P @ d; s = P @ np.array([-d[1], d[0]]); w, h = np.ptp(t), np.ptp(s)
        if best is None or w * h < best[0]: best = (w * h, d if w >= h else np.array([-d[1], d[0]]))
    if best is None: return 180
    if 'bt' not in G: G['bt'] = STRtree([Polygon(q[0]).buffer(0) for q in G['b']])
    me = Polygon(P).buffer(0); out = []
    for d in (best[1], -best[1]):
        r = np.array([d[1], -d[0]]); t = P @ d; end = t.max(); s = (P[t > end - max(2.5, np.ptp(t) * 0.3)]) @ r; m = (s.min() + s.max()) / 2; w = max(2.0, (s.max() - s.min()) * 0.35)
        ahead = Polygon([d * (end + o) + r * (m + e) for o, e in ((0.5, -w), (0.5, w), (45, w), (45, -w))]); foot = LineString([d * end + r * (m - w), d * end + r * (m + w)]); free = 45.0
        for i in G['bt'].query(ahead):
            g = G['bt'].geometries[i]
            if g.intersection(me).area < 0.5 * min(g.area, me.area) and g.intersects(ahead): free = min(free, foot.distance(g.intersection(ahead)))
        near = G['st'].query_nearest(ahead, max_distance=1, return_distance=False); out.append((free + (14 if len(near) else 0) + (4 if d[0] < 0 else 0), d))
    d = max(out, key=lambda q: q[0])[1]; return int(round(np.degrees(np.arctan2(d[1], d[0])))) % 360

def footprint(name, x, z, low):
    """Where a landmark's model stands on the ground (`low`: its foot, in its own metres), so nothing grows or rides through it."""
    import struct
    f = open(f'public/models/{name}.glb', 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + n]); data = f[28 + n:]; out = []
    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; ty = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0); w = np.dtype(ty).itemsize * k
        return np.frombuffer(data, ty, a['count'] * k, o).reshape(-1, k) if not st or st == w else np.stack([np.frombuffer(data, ty, k, o + q * st) for q in range(a['count'])])
    def walk(i, M):
        nd = j['nodes'][i]; m = np.eye(4)
        if 'matrix' in nd: m = np.array(nd['matrix']).reshape(4, 4).T
        else:
            qx, qy, qz, qw = nd.get('rotation', [0, 0, 0, 1]); R = np.array([[1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)], [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)], [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)]]); m[:3, :3] = R * np.array(nd.get('scale', [1, 1, 1])); m[:3, 3] = nd.get('translation', [0, 0, 0])
        M = M @ m
        if 'mesh' in nd:
            for pr in j['meshes'][nd['mesh']]['primitives']:
                P = read(pr['attributes']['POSITION']) @ M[:3, :3].T + M[:3, 3]; I = read(pr['indices']).ravel() if 'indices' in pr else np.arange(len(P)); t = P[I].reshape(-1, 3, 3); t = t[(t[:, :, 1].min(1) < low + 2.2) & (t[:, :, 1].max(1) > low + 0.35)]; out.extend(shapely.polygons(t[:, :, [0, 2]]).tolist()); out.extend(shapely.linestrings(np.concatenate([t[:, :, [0, 2]], t[:, :1, [0, 2]]], 1)).tolist())
        for c in nd.get('children', []): walk(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    g = unary_union([shapely.make_valid(q).buffer(0.25, quad_segs=1) for q in out]); g = g.buffer(0.8, quad_segs=1).buffer(-0.8, quad_segs=1); g = unary_union([Polygon(q.exterior) if q.area < 2500 else q for q in polys(g)])
    return shapely.affinity.translate(g.simplify(0.15), x, z)
SOLID = [('bomjesus', 15.50091, 73.91165), ('secathedral', 15.50385, 73.91243), ('stcajetan', 15.505639, 73.915244), ('staugustine', 15.500509, 73.906358)]

G = {}
KNOWN = {}
def setup():
    if G: return
    b, r, p, s, l = load()
    # the map's outlines come from two surveys: where two lie over each other, the larger one stands
    q0 = np.array([shapely.make_valid(Polygon(q[0])) for q in b], dtype=object); ar = shapely.area(q0); i, j = STRtree(q0).query(q0, predicate='intersects'); k = i < j; i, j = i[k], j[k]; ov = shapely.area(shapely.intersection(q0[i], q0[j])); k = ov > 0.22 * np.minimum(ar[i], ar[j]); gone = set(np.where(ar[i[k]] < ar[j[k]], i[k], j[k]).tolist()); b = [q for n, q in enumerate(b) if n not in gone]
    G.update(b=b, r=r, p=p, s=s, l=l, gone=len(gone)); kx = 111320 * math.cos(math.radians(15.504804))
    G['sol'] = [footprint(n, x, z, -12.4 if n == 'church' else 0) for n, x, z in l if n != 'atalsetu'] + [footprint(n, (lo - 73.833079) * kx + W0 / 2, (15.504804 - la) * 110540 + H0 / 2, 0) for n, la, lo in SOLID]
    G['bp'] = np.array([shapely.make_valid(Polygon(q[0])) for q in b], dtype=object); G['bt'] = STRtree(G['bp']); G['area'] = shapely.area(G['bp']); cen = shapely.centroid(G['bp']); G['cx'], G['cz'] = shapely.get_x(cen), shapely.get_y(cen)
    # how built up: the share of the ground under roofs, over 300 m
    n = 100; gx, gz = NX * B // n + 1, NZ * B // n + 1; D = np.zeros((gz, gx)); np.add.at(D, (((G['cz'] - Z0) // n).astype(int), ((G['cx'] - X0) // n).astype(int)), G['area'] / (n * n)); P = np.pad(D, 1, mode='edge'); G['dens'] = sum(P[1 + a:1 + a + gz, 1 + c:1 + c + gx] for a in (-1, 0, 1) for c in (-1, 0, 1)) / 9
    r, off = apart(r); r = G['r'] = [(q[0], min(true_width(q), max(7.2, d - 1.8)) if d < 14 else true_width(q), *q[2:]) for q, d in zip(r, off)]
    G['sq'], G['seat'] = squares(); r = G['r'] = beside(r)
    if AREA:
        r = G['r'] = clear_of_ramps(r); b = G['b'] = off_lanes(b, r); G['bp'] = np.array([shapely.make_valid(Polygon(q[0])) for q in b], dtype=object); G['bt'] = STRtree(G['bp']); G['area'] = shapely.area(G['bp']); cen = shapely.centroid(G['bp']); G['cx'], G['cz'] = shapely.get_x(cen), shapely.get_y(cen)
    G['rl'] = np.array([LineString(q[0]) for q in r], dtype=object); G['rt'] = STRtree(G['rl'])
    G['tp'] = tapers(); G['tt'] = STRtree(G['tp'])
    seg, own = [], []
    for i, q in enumerate(r):
        for a, c in zip(q[0], q[0][1:]):
            if a != c: seg.append((a, c)); own.append(i)
    G['seg'] = shapely.linestrings(np.array(seg)); G['own'] = np.array(own); G['st'] = STRtree(shapely.buffer(G['seg'], np.array([r[i][1] / 2 for i in own]), cap_style='flat'))
    sh = np.zeros(len(b), bool)
    if s: i, j = G['bt'].query_nearest(shapely.points(np.array(s)), max_distance=18); sh[j] = True
    G['shop'] = sh; G['nm'] = {n: i for i, n in enumerate(sorted({q[4] for q in r}))}
def dens(x, z): D = G['dens']; return D[min(D.shape[0] - 1, max(0, int((z - Z0) // 100))), min(D.shape[1] - 1, max(0, int((x - X0) // 100)))]

FOOT = box(17650, 6350, 18450, 7200)
def block(at):
    setup(); bx, bz = at; x0, z0 = X0 + bx * B, Z0 + bz * B; pad = 24; big = box(x0 - pad, z0 - pad, x0 + B + pad, z0 + B + pad)
    ri = G['rt'].query(big, predicate='intersects'); R = [(G['rl'][i].intersection(big), *G['r'][i][1:]) for i in ri]; R = [q for q in R if not q[0].is_empty]
    bi = G['bt'].query(big, predicate='intersects'); homes = unary_union(G['bp'][bi]) if len(bi) else Polygon()
    town = lambda g: dens(g.centroid.x, g.centroid.y)
    road = unary_union([q[0].buffer(q[1] / 2, quad_segs=5) for q in R]) if R else Polygon()
    if R: road = unary_union([road, *[G['tp'][i] for i in G['tt'].query(big, predicate='intersects')]]).intersection(big)
    # corners rounded as a kerb turns them. The narrow ground between two carriageways stays: that is the divider, raised, with a kerb
    split = Polygon()
    if not road.is_empty:
        own = road; road = road.buffer(3.2, quad_segs=5).buffer(-3.2, quad_segs=5); far = [q[0].buffer(q[1] / 2 + 3.2, cap_style='flat') for q in R if q[3] <= 8 and q[2] & 4]; two = []
        if len(far) > 1:
            i, j = STRtree(far).query(far, predicate='intersects'); pair = [far[a].intersection(far[b]) for a, b in zip(i, j) if a < b]
            if pair: split = unary_union(pair).intersection(road.difference(own)).buffer(-0.25).buffer(0.25, join_style='mitre'); split = unary_union([p for p in polys(split) if p.area > 14 and p.area / p.length > 0.2] or [Polygon()])
        if not split.is_empty: road = road.difference(split)
    # the squares: paved, with a kerb, save where the map takes a road across one
    plaza = Polygon(); here = [s for s in G['sq'] if s.intersects(big)]
    if here:
        plaza = unary_union(here); over = [q[0].buffer(q[1] / 2) for q in R if q[0].intersection(plaza).length > 6]
        if over: plaza = plaza.difference(unary_union(over))
        plaza = plaza.intersection(big).buffer(-0.4).buffer(0.4, quad_segs=3); road = road.difference(plaza)
        if not split.is_empty: split = split.difference(plaza)
    near = homes.buffer(0.45, join_style='mitre') if not homes.is_empty else homes
    road = road.difference(near).buffer(-0.9).buffer(0.9, quad_segs=3) if not road.is_empty else road     # (slivers behind a house corner go)
    pv = [q[0].buffer(q[1] / 2 + (2.2 if q[1] >= 8 else 1.6), quad_segs=5) for q in R if q[1] >= 5.5 and q[3] not in (10, 11) and town(q[0]) > (0.13 if q[3] <= 6 else 0.2)]
    if 'qu' not in G: G['qu'] = [Polygon([(a[0], a[1]) for a in o] + [(a[0] - a[2] * (QW + 0.8), a[1] - a[3] * (QW + 0.8)) for a in o[::-1]]).buffer(0) for o in ([q[i:i + 5] for i in range(0, len(q), 5)] for q in json.load(open(f'{OUT}/index.json'))['quay'])]
    pv += [q for q in G['qu'] if q.intersects(big)]
    # the footpaths between Old Goa's churches, as the map has them (not through a church, nor doubled by a road)
    foot = LineString()
    if big.intersects(FOOT):
        if 'foot' not in G: G['foot'] = unary_union([LineString(p) for p in G['p'] if LineString(p).intersects(FOOT)]).intersection(FOOT).difference(unary_union([q.buffer(1.6) for q in G['sol'] if q.intersects(FOOT)]))
        foot = G['foot'].intersection(big).difference(unary_union([road.buffer(1), homes.buffer(1.4)]))
        if not foot.is_empty: pv += [foot.buffer(1.15, quad_segs=3)]
    pave = unary_union(pv).buffer(1.5, quad_segs=3).buffer(-1.5, quad_segs=3).difference(road).difference(homes.buffer(0.02)).buffer(-0.3).buffer(0.3, join_style='mitre').difference(road) if pv else Polygon()
    pave = unary_union([p for p in polys(pave) if p.area > 6]) if not pave.is_empty else pave
    if not split.is_empty: pave = unary_union([pave, split.difference(near)])
    if not plaza.is_empty: pave = unary_union([pave, plaza.difference(near)])
    kerb = road.boundary.intersection(pave.buffer(0.12)) if not pave.is_empty else LineString()
    # walls round the plots, along the road where houses stand back from it
    full = road.union(pave) if not pave.is_empty else road; wall = LineString()
    if not full.is_empty and not homes.is_empty:
        lanes = [LineString(p) for p in G['p'] if any(x0 - pad < x < x0 + B + pad and z0 - pad < z < z0 + B + pad for x, z in p)]
        wall = full.buffer(0.7, quad_segs=3).simplify(0.15).boundary.intersection(homes.buffer(15)).difference(homes.buffer(1.3))
        if lanes: wall = wall.difference(unary_union(lanes).buffer(1.6))
        if AREA:   # a narrow lane's sharp corner has room to turn in
            bend = [Point(b).buffer(q[1] / 2 + 2.4) for q in R if q[1] < 6 for l in lines(q[0]) for a, b, c in zip(l.coords, l.coords[1:], l.coords[2:]) if abs(math.remainder(math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0]), 2 * math.pi)) > 0.8]
            if bend: wall = wall.difference(unary_union(bend))
    # the middles of the roads that are painted, stopping short of where others join
    mid = []
    for i, q in enumerate(R):
        if q[3] > 7 and not (q[1] >= 7 and town(q[0]) > 0.13): continue
        cut = []
        for o, w in enumerate(R):
            if o == i or w[3] > 9: continue
            x = q[0].intersection(w[0].buffer(0.05)) if q[0].distance(w[0]) < 0.3 else None
            if x is None or x.is_empty: continue
            for g2 in (x.geoms if hasattr(x, 'geoms') else [x]):
                if g2.length < 3: cut.append(g2.centroid.buffer(w[1] / 2 + 3))
        g = q[0].difference(unary_union(cut)) if cut else q[0]
        mid += [(l, q[1], q[2], q[3]) for l in lines(g) if l.length > 6]
    # the white line along each edge: only on highways and main roads outside the streets, following the tarmac itself, and open where a road joins
    fast = [q for q in R if q[3] <= 5 and not q[2] & 2 and (q[3] <= 3 or town(q[0]) < 0.12)]; rim = LineString()
    if fast and not road.is_empty:
        joins = [q[0].buffer(q[1] / 2 + 1.6, cap_style='flat') for q in R if q[3] > 5]
        rim = road.buffer(2, quad_segs=6).buffer(-4.5, quad_segs=6).buffer(2.15, quad_segs=6).simplify(0.04).boundary.intersection(unary_union([q[0].buffer(q[1] / 2 + 0.3, cap_style='flat') for q in fast]))
        if joins: rim = rim.difference(unary_union(joins))
        # not across the mouth of another main road: an edge lies half its road's width from the middle, never nearer
        rim = rim.difference(unary_union([q[0].buffer(q[1] / 2 - 0.75, cap_style='flat') for q in fast]))
        # a bridge has edge lines of its own
        if 'dk' not in G: G['dk'] = [shapely.union(LineString([a[:2] for a in q['p']]).buffer(q['w'] / 2 + 0.8, cap_style='flat'), shapely.union(Point(q['p'][0][:2]).buffer(q['w'] / 2 + 2), Point(q['p'][-1][:2]).buffer(q['w'] / 2 + 2))) for q in json.load(open(f'{OUT}/index.json'))['bridges']]
        near_dk = [d for d in G['dk'] if d.intersects(big)]
        if near_dk: rim = rim.difference(unary_union(near_dk))
        rim = linemerge(rim) if rim.geom_type == 'MultiLineString' else rim; rim = shapely.MultiLineString([l for l in lines(rim) if l.length > 7])
    # zebra crossings and the line to stop at, on the arms of the town's bigger junctions
    zeb = []; ends = {}
    for q in R:
        if q[3] > 8 or q[1] < 6.4 or q[2] & 2: continue
        for l in lines(q[0]):
            for e in (0, -1): ends.setdefault((round(l.coords[e][0]), round(l.coords[e][1])), []).append((l, q, e))
    for (jx, jz), v in ends.items():
        if len(v) < 3 or dens(jx, jz) < 0.12: continue
        for l, q, e in v:
            s = max(o[1][1] for o in v) / 2 + 4.2
            if l.length < s + 12: continue
            a, b = (l.interpolate(s), l.interpolate(s + 1)) if e == 0 else (l.interpolate(l.length - s), l.interpolate(l.length - s - 1)); dx, dz = b.x - a.x, b.y - a.y; h = math.hypot(dx, dz) or 1
            if not road.contains(LineString([(a.x - dz / h * (q[1] / 2 - 0.6), a.y + dx / h * (q[1] / 2 - 0.6)), (a.x + dz / h * (q[1] / 2 - 0.6), a.y - dx / h * (q[1] / 2 - 0.6))])): continue
            zeb.append((a.x, a.y, dx / h, dz / h, q[1], 1 if q[2] & 4 else 0))
    cells = []
    order = {}
    for i in bi:
        x, z = G['cx'][i], G['cz'][i]
        if x0 <= x < x0 + B and z0 <= z < z0 + B: order.setdefault((int((x - x0) // C), int((z - z0) // C)), []).append(i)
    # which walls face a road, and how far off it is
    for cz in range(B // C):
        for cx in range(B // C):
            X, Z = x0 + cx * C, z0 + cz * C; sq = box(X, Z, X + C, Z + C); o = {}
            for k, g, tol in (('r', road, 0.05), ('v', pave, 0.05)):
                if g.is_empty: continue
                a = [[enc(p.exterior.coords[:-1], X, Z), *[enc(h.coords[:-1], X, Z) for h in p.interiors if Polygon(h).area > 0.3]] for p in polys(g.intersection(sq).simplify(tol))]
                if a: o[k] = a
            for k, g in (('k', kerb), ('w', wall)):
                if g.is_empty: continue
                a = g.intersection(sq); a = linemerge(a) if a.geom_type == 'MultiLineString' else a; a = [enc(l.simplify(0.05).coords, X, Z) for l in lines(a) if l.length > 1]
                if a: o[k] = a
            a = [[enc(l.coords, X, Z), w, f, c] for g, w, f, c in mid for l in lines(g.intersection(sq)) if l.length > 3]
            if a: o['c'] = a
            a = [enc(l.coords, X, Z) for l in lines(linemerge(rim.intersection(sq)) if rim.intersection(sq).geom_type == 'MultiLineString' else rim.intersection(sq)) if l.length > 2]
            if a: o['e'] = a
            a = [[int(round((q[0] - X) * 50)), int(round((q[1] - Z) * 50)), round(q[2], 3), round(q[3], 3), q[4], q[5]] for q in zeb if X <= q[0] < X + C and Z <= q[1] < Z + C]
            if a: o['z'] = a
            a = [[enc(l.simplify(0.05).coords, X, Z), q[1], q[2], q[3], G['nm'][q[4]]] for q in R for l in lines(q[0].intersection(sq)) if l.length > 2]
            if a: o['l'] = a
            a = foot.intersection(sq); a = linemerge(a) if a.geom_type == 'MultiLineString' else a; a = [enc(l.simplify(0.1).coords, X, Z) for l in lines(a) if l.length > 4]
            if a: o['f'] = a
            a = []
            for x, z in G['seat']:
                if X <= x < X + C and Z <= z < Z + C and plaza.distance(Point(x, z)) < 1.5 and not plaza.is_empty:
                    b = min((s for s in polys(plaza)), key=lambda s: s.distance(Point(x, z))); e = b.exterior; o2 = e.interpolate(e.project(Point(x, z))); u = e.interpolate(e.project(o2) + 0.5); tx, tz = u.x - o2.x, u.y - o2.y; h = math.hypot(tx, tz) or 1; nx, nz = -tz / h, tx / h
                    if b.contains(Point(o2.x + nx, o2.y + nz)): nx, nz = -nx, -nz
                    a.append([int(round((o2.x - nx * 1.1 - X) * 50)), int(round((o2.y - nz * 1.1 - Z) * 50)), round(math.atan2(nx, nz), 2)])
            if a: o['n'] = a
            sq2 = box(X, Z, X + C, Z + C); a = [[enc(h.coords, X, Z) for h in (g.exterior, *g.interiors)] for q in G['sol'] if q.intersects(sq2) for g in polys(q.intersection(sq2).difference(road))]
            if a: o['s'] = a
            hs = []
            for i in order.get((cx, cz), []):
                p, st, kind = G['b'][i]; P = np.array(p); a2 = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
                if a2 < 0: P = P[::-1]
                Q = np.roll(P, -1, 0); m = (P + Q) / 2; e = Q - P; L = np.hypot(e[:, 0], e[:, 1]); n = np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(L, 1e-6)[:, None]
                gap = np.full(len(P), -1); cls = 99; big_w = 0
                ok = L > 2.6
                if ok.any():
                    idx = np.nonzero(ok)[0]; pt = shapely.points(m[idx] + n[idx] * 0.05); (qi, si), ds = G['st'].query_nearest(pt, max_distance=26, return_distance=True)
                    done = set()
                    for a, s, dd in zip(qi, si, ds):
                        if a in done: continue
                        done.add(a); j = idx[a]; d2 = shapely.distance(G['st'].geometries[s], Point(m[j] + n[j] * min(1.0, dd * 0.5 + 0.05)))
                        if dd < 0.2 or d2 < dd - 0.62 * min(0.95, dd * 0.5): gap[j] = int(round(dd * 10)); r = G['r'][G['own'][s]]; cls = min(cls, r[3]); big_w = max(big_w, r[1])
                D = dens(G['cx'][i], G['cz'][i]); f = (1 if G['shop'][i] or (D > 0.24 and cls <= 9 and big_w >= 6) or (D > 0.3 and cls <= 9) else 0) | (2 if D > 0.2 else 0) | (4 if D > 0.1 else 0)
                kn = KNOWN.get((round(sum(a[0] for a in p) / len(p) * 2), round(sum(a[1] for a in p) / len(p) * 2)))
                if kn: f = (f & ~1 if kn[0] == 32 else f) | kn[0]
                hs.append([enc(P, X, Z), int(st), int(kind), f, [int(v) for v in gap], *([facing(P)] if kind == 1 else [kn[2]] if kn and kn[2] >= 0 else [])])
            if hs: o['b'] = hs
            cells.append(o)
    s = json.dumps(cells, separators=(',', ':'))
    with open(f'{OUT}/b{bx}_{bz}.json', 'w') as fh: fh.write(s)
    return at, len(s), sum(len(c.get('b', [])) for c in cells), road.intersection(box(x0, z0, x0 + B, z0 + B)).area

def run(q): return sum(math.dist(a[:2], b[:2]) for a, b in zip(q['p'], q['p'][1:]))

def level_pair(two):
    """Atal Setu's two roads share one deck: the same height across, and no corners in their line. Their ends stay where they are."""
    if len(two) != 2: return
    for q in two:
        for _ in range(6): p = q['p']; q['p'] = [p[0]] + [[(a[j] + 2 * b[j] + c[j]) / 4 for j in (0, 1)] + [b[2]] for a, b, c in zip(p, p[1:], p[2:])] + [p[-1]]
    def side(q, o):
        S = 0; L = run(q); out = []
        for i, a in enumerate(q['p']):
            if i: S += math.dist(a[:2], q['p'][i - 1][:2])
            b = (1e9, 0)
            for u, v in zip(o['p'], o['p'][1:]):
                vx, vz = v[0] - u[0], v[1] - u[1]; t = max(0, min(1, ((a[0] - u[0]) * vx + (a[1] - u[1]) * vz) / (vx * vx + vz * vz or 1))); d = math.hypot(a[0] - u[0] - vx * t, a[1] - u[1] - vz * t)
                if d < b[0]: b = (d, u[2] + (v[2] - u[2]) * t)
            k = min(1, S / 90, (L - S) / 90); out.append(a[2] + max(0, b[1] - a[2]) * k if b[0] < 12.5 else a[2])
        return out
    for _ in range(3):
        hs = [side(two[0], two[1]), side(two[1], two[0])]
        for q, h in zip(two, hs):
            for _ in range(4): h = [h[0]] + [max(b, (a + 2 * b + c) / 4) for a, b, c in zip(h, h[1:], h[2:])] + [h[-1]]
            for a, v in zip(q['p'], h): a[2] = v
    for q in two: q['p'] = [[round(v, 2) for v in a] for a in q['p']]

def ground():
    """Heights (cm) and what grows there, on the 20 m grid, all pieces in one."""
    w, h = NX * B // T, NZ * B // T; E = np.full((h + 1, w + 1), 1 << 20, np.int32); K = np.full((h, w), 255, np.uint8); LET = {c: i for i, c in enumerate('WGFMRLPSB')}
    for k, r, c in PIECES[::-1]:
        cor = np.fromfile(f'{SRC}/{k}.corner', np.float32).reshape(641, 949); d = json.load(open('public/data/panjim.json' if k == 'r0c0' else f'public/data/goa/{k}.json', encoding='utf-8')); rows = np.array([[LET.get(ch, 1) for ch in q] for q in d['rows']], np.uint8); wet = np.fromfile(f'{SRC}/{k}.wet', np.uint8).reshape(640, 948); rows[wet == 1] = 0; rows[wet == 2] = 9
        ox, oz = c * 948 - X0 // T, -r * 640 - Z0 // T
        for dst, src in ((E, np.round(cor * 100).astype(np.int32)), (K, rows)):
            a0, b0 = max(0, oz), max(0, ox); a1, b1 = min(dst.shape[0], oz + src.shape[0]), min(dst.shape[1], ox + src.shape[1])
            if a1 > a0 and b1 > b0: dst[a0:a1, b0:b1] = src[a0 - oz:a1 - oz, b0 - ox:b1 - ox]
    # past the map's own edge the land goes on as it was there
    from scipy.ndimage import distance_transform_edt
    for A, none in ((E, 1 << 20), (K, 255)):
        gap = A == none
        if gap.any() and not gap.all(): j, i = distance_transform_edt(gap, return_distances=False, return_indices=True); A[:] = A[j, i]
    if not AREA: E[:] = np.clip(E, -32000, 32000)
    return w, h, E, K

if __name__ == '__main__':
    t0 = time.time(); os.makedirs(OUT, exist_ok=True); w, h, E, K = ground()
    only = [tuple(map(int, a.split(','))) for a in sys.argv[3:] if ',' in a] or [(x, z) for x in range(NX) for z in range(NZ)]
    tal = json.load(open('../tools/goa_talukas.json', encoding='utf-8'))['Tiswadi'][0] if not AREA else [(73, 15), (73, 16), (74, 16)]; d = json.load(open('public/data/panjim.json', encoding='utf-8')); lat, lon = d['centre']; kx = 111320 * math.cos(math.radians(lat))
    edge = Polygon([((a - lon) * kx + W0 / 2, (lat - b) * 110540 + H0 / 2) for a, b in tal]).simplify(8)
    # across the Mandovi: the three bridges can be ridden to Porvorim and back, as far as the first place to turn round
    a0 = edge.area; edge = max(polys(edge.buffer(0)), key=lambda g: g.area); assert edge.area > a0 * 0.99
    if AREA: edge = box(X0 + 200, Z0 + 200, X0 + NX * B - 200, Z0 + NZ * B - 200)
    else: edge = edge.union(Polygon([(9100, 4700), (9900, 4700), (10060, 5400), (10240, 6200), (10240, 6700), (9560, 6700), (9420, 5700), (9100, 5250)]))
    if edge.geom_type != 'Polygon': edge = max(edge.geoms, key=lambda g: g.area)
    br = []
    for k, r, c in PIECES:
        for q in json.load(open(f'{SRC}/{k}.bridges.json')):
            p = [[round(a[0] + c * W0, 2), round(a[1] - r * H0, 2), round(a[2], 2)] for a in q['q']]
            fine = p[:1]
            for a, b in zip(p, p[1:]): n = max(1, math.ceil(math.dist(a[:2], b[:2]) / 7)); fine += [[round(a[j] + (b[j] - a[j]) * k / n, 2) for j in range(3)] for k in range(1, n + 1)]
            p = fine
            if any(X0 <= a[0] < X0 + NX * B and Z0 <= a[1] < Z0 + NZ * B for a in p): br.append(dict(p=p, w=8.0 if q['fl'] & 8 else min(q['w'], {0: 10.5 if q['fl'] & 4 else 9.0, 1: 7.0, 2: 9.0, 4: 8.0, 6: 7.0}.get(q['c'], q['w'])), f=q['fl'], c=q['c']))
    one = []   # (a long bridge can be in two pieces of the map: once is enough)
    for q in br:
        if not any(o['f'] == q['f'] and all(math.dist(o['p'][e][:2], q['p'][e][:2]) < 2 for e in (0, -1)) and abs(run(o) - run(q)) < 3 for o in one): one.append(q)
    print(len(br) - len(one), 'bridges were in twice'); br = one
    cul = f'{SRC}/culverts{AREA}.json'
    if 'culverts' in sys.argv:
        lift = f'{SRC}/lift{AREA}.json'
        for f in (cul, lift):
            if os.path.exists(f): os.remove(f)
        setup(); ramps(br); dry(E); low = decks(br, E / 1.0, K, [q[0][e] for q in G['r'] for e in (0, -1)], G['r']); json.dump(low, open(cul, 'w')); json.dump(G['lift'], open(lift, 'w')); print(len(low), 'culverts laid as road'); sys.exit()
    if os.path.exists(cul):
        key = lambda p: (round(p[0]), round(p[1]), round(p[-2]), round(p[-1])); low = {key(q[0]) for q in json.load(open(cul))}; br = [q for q in br if key([*q['p'][0][:2], *q['p'][-1][:2]]) not in low]
    setup(); dry(E); level_lots(E); qu = quays(E); S = max(1, math.ceil(np.abs(E).max() / 32000)); open(f'{OUT}/ground.bin', 'wb').write(np.round(E / S).astype(np.int16).tobytes() + K.tobytes());   # (the Ghats are higher than two bytes of centimetres)
    if AREA: aside(br, G['r'])
    ramps(br); decks(br, E / 1.0, K, [q[0][e] for q in G['r'] for e in (0, -1)], G['r']); level_pair([q for q in br if q['f'] & 8]); print(meet(br, E), 'corners of ground brought up to a ramp'); open(f'{OUT}/ground.bin', 'wb').write(np.round(E / S).astype(np.int16).tobytes() + K.tobytes()); print('highest decks', sorted({round(max(a[2] for a in q['p'])) for q in br})[-6:], 'highest ground', E.max() / 100); names = sorted({q[4] for q in G['r']}); print('loaded', G['gone'], 'doubles dropped,', len(G['b']), 'buildings', len(G['r']), 'roads', round(time.time() - t0, 1), 's', flush=True)
    json.dump(dict(names=names, x0=X0, z0=Z0, nx=NX, nz=NZ, block=B, cell=C, w=w, h=h, step=S, edge=[round(v) for p in edge.exterior.coords[:-1] for v in p], quay=qu, bridges=br, landmarks=[[n, round(x, 2), round(z, 2)] for n, x, z in G['l']]), open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
    if 'bridges' in sys.argv: sys.exit()   # (only the bridges and the ground)
    with ProcessPoolExecutor(int(os.environ.get('HANDS', 5))) as ex:
        n = b = 0
        for at, size, nb, ar in ex.map(block, only): n += size; b += nb; print(at, size // 1024, 'KB', nb, 'houses', round(ar), 'm2 road', flush=True) if len(only) < 9 else None
    print('done', b, 'buildings', round(n / 1e6, 1), 'MB', round(time.time() - t0, 1), 's')
