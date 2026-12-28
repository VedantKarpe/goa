"""Traffic signals and speed breakers of Tiswadi -> public/data/tiswadi/street.json. Run after bake.py, from web/: python tools/taluka/street.py

Signals stand only where OpenStreetMap has them; where each road stops is worked out from the road's own line. The map knows
one speed breaker; the others are OUR guess, laid where Goa has them: on the smaller roads outside schools."""
import glob, json, math
OUT = 'public/data/tiswadi'
LAT, LON = 15.504804, 73.833079; KX = 111320 * math.cos(math.radians(LAT))
def on(lat, lon): return ((lon - LON) * KX + 9480, (LAT - lat) * 110540 + 6400)
R = 13.0      # a junction's stop lines stand this far from its middle

lines = []    # points, width, flags (1 bridge, 4 one way), class
for f in glob.glob(f'{OUT}/b*_*.json'):
    bx, bz = map(int, f.replace('\\', '/').split('/b')[-1][:-5].split('_'))
    for i, q in enumerate(json.load(open(f))):
        X, Z = 3200 + bx * 1280 + (i % 8) * 160, -1280 + bz * 1280 + (i // 8) * 160
        for l in (q or {}).get('l', []): lines.append(([(X + l[0][k] / 50, Z + l[0][k + 1] / 50) for k in range(0, len(l[0]), 2)], l[1], l[2], l[3]))
def nodes(path, ok): return [on(e['lat'], e['lon']) for e in json.load(open(path, encoding='utf-8'))['elements'] if e['type'] == 'node' and ok(e.get('tags') or {})]

groups = []
for p in nodes('../data/roads/goa3.osm-roads.json', lambda t: t.get('highway') == 'traffic_signals'):
    g = next((g for g in groups if math.dist(g[0], p) < 25), None)
    if g: g.append(p)
    else: groups.append([p])
signals = []
for g in groups:
    cx, cz = sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g); arms = []
    for p, w, fl, c in lines:
        if c > 11 or fl & 1: continue
        for way in ([p] if fl & 4 else [p, p[::-1]]):
            for a, b in zip(way, way[1:]):
                da, db = math.dist(a, (cx, cz)), math.dist(b, (cx, cz))
                if da <= R or db > R and min(math.dist((a[0] + (b[0] - a[0]) * t / 40, a[1] + (b[1] - a[1]) * t / 40), (cx, cz)) for t in range(41)) > R: continue
                t = next(t / 200 for t in range(201) if math.dist((a[0] + (b[0] - a[0]) * t / 200, a[1] + (b[1] - a[1]) * t / 200), (cx, cz)) <= R + 0.05)
                x, z, h = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, math.atan2(b[1] - a[1], b[0] - a[0])
                wide, off = (w, 0) if fl & 4 else (w / 2, w / 4); x += math.sin(h) * off; z -= math.cos(h) * off
                if not any(math.dist((x, z), o[:2]) < 3 for o in arms): arms.append([round(x, 2), round(z, 2), round(h, 3), round(wide, 2), c])
    if len(arms) < 2: print('no arms at', cx, cz); continue
    main = min(arms, key=lambda a: a[4])[2]
    signals.append(dict(x=round(cx, 2), z=round(cz, 2), arms=[a[:4] + [0 if abs(math.cos(a[2] - main)) > 0.7 else 1] for a in arms]))

def spot(x, z, far):
    """The nearest straight stretch of a small road, clear of any corner or meeting."""
    best = None
    for p, w, fl, c in lines:
        if fl & 1 or not (6 <= c <= 11) or not 4.4 <= w <= 8.2: continue
        for a, b in zip(p, p[1:]):
            L = math.dist(a, b)
            if L < 16 or min(math.dist(a, (x, z)), math.dist(b, (x, z))) > far + L: continue
            t = max(7, min(L - 7, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L)); q = (a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L); d = math.dist(q, (x, z))
            if d < far and (best is None or d < best[0]) and not any(math.dist(e, q) < 6.5 + o / 2 for r, o, _, _ in lines if r is not p for e in r): best = (d, q, math.atan2(b[1] - a[1], b[0] - a[0]), w)
    return best
humps = []
def lay(x, z, far, known):
    s = spot(x, z, far)
    if s and all(math.dist(s[1], h[:2]) > 110 for h in humps) and all(math.dist(s[1], (g['x'], g['z'])) > 45 for g in signals): humps.append([round(s[1][0], 2), round(s[1][1], 2), round(s[2], 3), round(s[3], 2), known])
for x, z in nodes('../data/panjim.osm.json', lambda t: t.get('traffic_calming') == 'bump'): lay(x, z, 20, 1)
d = json.load(open('public/data/panjim.json', encoding='utf-8'))
for b in d['b']:
    if len(b) > 5 and b[5] and b[5][0] == 'school':
        f = b[0]; n = len(f) // 2; lay(sum(f[::2]) / n * d['tile'], sum(f[1::2]) / n * d['tile'], 55, 0)
KINDS = ['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']
limits = []   # speed limits somebody has mapped: a point every 12 m along
for e in json.load(open('../data/roads/goa3.osm-roads.json', encoding='utf-8'))['elements']:
    t = e.get('tags') or {}
    if not t.get('maxspeed', '').isdigit() or t.get('highway') not in KINDS or not e.get('geometry'): continue
    p = [on(q['lat'], q['lon']) for q in e['geometry']]
    for a, b in zip(p, p[1:]):
        for k in range(max(1, math.ceil(math.dist(a, b) / 12))): s = k * 12 / (math.dist(a, b) or 1); limits.append([round(a[0] + (b[0] - a[0]) * s), round(a[1] + (b[1] - a[1]) * s), int(t['maxspeed']), KINDS.index(t['highway'])])
json.dump(dict(signals=signals, humps=humps, limits=limits), open(f'{OUT}/street.json', 'w'), separators=(',', ':'))
for s in signals: print(s)
print(len(limits), 'points with a mapped speed limit')
print(len(humps), 'speed breakers,', sum(h[4] for h in humps), 'from the map')
