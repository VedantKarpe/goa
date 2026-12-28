"""Every road of the map as one net, for finding the way (src/taluka/route.ts): nodes where roads meet, and what runs between them,
with its name, width, class and which way it may be driven. From web:   python tools/taluka/routes.py public/data/ride/roads.bin
Layout (little-endian, zipped): u32 length of the JSON head {names, nodes, edges, points}; nodes i32 x, z in decimetres; edges u32 a, u32 b,
u16 name + 1, u8 width in quarter metres, u8 class + 16 one way + 32 bridge, u16 corners between; corners i16 dx, dz in decimetres from the one before."""
import json, math, sys, gzip, struct
from collections import defaultdict
import numpy as np
from shapely import STRtree, LineString, Point
T, W0, H0 = 20, 948 * 20, 640 * 20
idx = json.load(open('public/data/goa/index.json', encoding='utf-8')); names, seen, L = {}, set(), []
for q in idx:
    k, ox, oz = q['key'], q['c'] * W0, -q['r'] * H0
    d = json.load(open('public/data/panjim.json' if k == 'r0c0' else f'public/data/goa/{k}.json', encoding='utf-8'))
    for r in d['r']:
        w, f, c = r[1], r[2], r[3]
        if c > 9 and w < 2.4: continue
        p = [(round(r[0][i] * T + ox, 1), round(r[0][i + 1] * T + oz, 1)) for i in range(0, len(r[0]) - 1, 2)]; p = [a for i, a in enumerate(p) if not i or a != p[i - 1]]
        if len(p) < 2: continue
        key = min((p[0], p[-1], len(p)), (p[-1], p[0], len(p)))
        if key in seen: continue
        seen.add(key); L.append([p, w, f, c, d['names'][r[4]] if r[4] >= 0 else ''])
print(len(L), 'roads')
# an end that stops on, or a hair from, another road joins it there (not a bridge passing over)
ends = [(n, e, Point(l[0][e])) for n, l in enumerate(L) for e in (0, -1)]; G = [LineString(l[0]) for l in L]; tree = STRtree(G); put = defaultdict(list); joined = 0
E, S = tree.query([e[2] for e in ends], predicate='dwithin', distance=1.6)
for a, b in zip(E, S):
    n, e, pt = ends[a]
    if n == b: continue
    s = G[b].project(pt); near = min(L[b][0], key=lambda v: math.dist(v, (pt.x, pt.y)))
    if math.dist(near, (pt.x, pt.y)) < 0.7: L[n][0][e] = near; continue
    if (L[b][2] & 1) and 2 < s < G[b].length - 2: continue
    put[b].append((s, (pt.x, pt.y))); joined += 1
for b, at in put.items():
    p, d, out = L[b][0], 0, []; at.sort(); k = 0
    for i, v in enumerate(p):
        if i:
            step = math.dist(p[i - 1], v)
            while k < len(at) and at[k][0] < d + step: out.append(at[k][1]); k += 1
            d += step
        out.append(v)
    L[b][0] = [a for i, a in enumerate(out) if not i or a != out[i - 1]]
use = defaultdict(int)
for p, *_ in L:
    for i, v in enumerate(p): use[v] += 2 if i in (0, len(p) - 1) else 1
def thin(p, e=0.9):
    if len(p) < 3: return p
    a, b = np.array(p[0]), np.array(p[-1]); q = np.array(p[1:-1]) - a; v = b - a; n = math.hypot(*v)
    d = np.abs(q[:, 0] * v[1] - q[:, 1] * v[0]) / n if n > .1 else np.hypot(q[:, 0], q[:, 1]); i = int(d.argmax())
    return [p[0], p[-1]] if d[i] < e else thin(p[:i + 2], e)[:-1] + thin(p[i + 1:], e)
node, N, Eb, Pb, P = {}, [], bytearray(), bytearray(), 0
def at(v):
    if v not in node: node[v] = len(N); N.append(v)
    return node[v]
name = lambda s: names.setdefault(s, len(names) + 1) if s else 0
par = {}
def root(a):
    while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
    return a
edges = 0; km = 0
for p, w, f, c, s in L:
    cuts = [i for i, v in enumerate(p) if i in (0, len(p) - 1) or use[v] > 1]
    for i, j in zip(cuts, cuts[1:]):
        q = thin(p[i:j + 1]); a, b = at(q[0]), at(q[-1]); par[root(a)] = root(b); km += sum(math.dist(x, y) for x, y in zip(q, q[1:])) / 1000
        mid, was, count = [], q[0], 0
        for v in q[1:-1]:
            n = max(1, math.ceil(max(abs(v[0] - was[0]), abs(v[1] - was[1])) / 3000))
            for m in range(1, n + 1):
                x = (was[0] + (v[0] - was[0]) * m / n, was[1] + (v[1] - was[1]) * m / n); mid.append(x)
            was = v
        px, pz = round(q[0][0] * 10), round(q[0][1] * 10)
        for v in mid: x, z = round(v[0] * 10), round(v[1] * 10); Pb += struct.pack('<hh', x - px, z - pz); px, pz = x, z; count += 1
        Eb += struct.pack('<IIHBBH', a, b, name(s), min(255, round(w * 4)), min(15, c) | (16 if f & 6 else 0) | (32 if f & 1 else 0), count); P += count; edges += 1
size = defaultdict(int)
for a in range(len(N)): size[root(a)] += 1
top = sorted(size.values(), reverse=True)[:6]; print('joined', joined, 'nodes', len(N), 'edges', edges, 'km', round(km), 'largest nets', top, 'share', round(top[0] / len(N), 3))
head = json.dumps(dict(names=list(names), nodes=len(N), edges=edges, points=P), ensure_ascii=False).encode(); head += b' ' * (-(len(head) + 4) % 4)
body = struct.pack('<I', len(head)) + head + b''.join(struct.pack('<ii', round(x * 10), round(z * 10)) for x, z in N) + bytes(Eb) + bytes(Pb)
z = gzip.compress(body, 9, mtime=0); open(sys.argv[1], 'wb').write(z); print(len(body), '->', len(z))
