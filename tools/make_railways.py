"""OSM railway extract -> web/public/data/railways.json
tracks: every rail way (lat/lon points, bridge/tunnel, main or not)
routes: the long through-lines for trains, chained from the main-line ways
stations: name, lat, lon (and the station buildings' centres)"""
import json, sys, math
from collections import defaultdict

src, src2, out = sys.argv[1], sys.argv[2], sys.argv[3]
j = json.load(open(src, encoding='utf-8'))
ways = [e for e in j['elements'] if e['type'] == 'way']
nodes = [e for e in j['elements'] if e['type'] == 'node']

def r6(p): return [round(p['lat'], 6), round(p['lon'], 6)]

tracks = []
for w in ways:
    t = w['tags']
    main = t.get('usage') == 'main' and t.get('service') not in ('siding', 'yard', 'spur', 'crossover')
    tracks.append({'p': [r6(p) for p in w['geometry']], 'b': 1 if t.get('bridge') and t.get('bridge') != 'no' else 0,
                   't': 1 if t.get('tunnel') and t.get('tunnel') != 'no' else 0, 'm': 1 if main else 0,
                   'n': t.get('name') if (t.get('bridge') or t.get('tunnel')) and t.get('name') else None,
                   'k': 1 if t.get('operator') == 'KRCL' or t.get('name') == 'Konkan Railway' else 0})

# chain the main-line ways into long routes: join at shared end points
key = lambda p: (round(p[0], 6), round(p[1], 6))
mains = [tr['p'] for tr in tracks if tr['m']]
ends = defaultdict(list)
for i, p in enumerate(mains): ends[key(p[0])].append(i); ends[key(p[-1])].append(i)
used = set()
def walk(i, rev):
    seq = mains[i][::-1] if rev else mains[i][:]
    used.add(i)
    while True:
        nxt = [k for k in ends[key(seq[-1])] if k not in used]
        if not nxt: break
        # the straightest continuation
        a = seq[-2] if len(seq) > 1 else seq[-1]; b = seq[-1]
        def turn(k):
            q = mains[k] if key(mains[k][0]) == key(b) else mains[k][::-1]
            c = q[1] if len(q) > 1 else q[0]
            h1 = math.atan2(b[0] - a[0], b[1] - a[1]); h2 = math.atan2(c[0] - b[0], c[1] - b[1])
            return abs((h2 - h1 + math.pi) % (2 * math.pi) - math.pi)
        k = min(nxt, key=turn)
        if turn(k) > 1.2: break
        q = mains[k] if key(mains[k][0]) == key(seq[-1]) else mains[k][::-1]
        seq += q[1:]; used.add(k)
    return seq
def length(seq):
    return sum(math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 107000) for a, b in zip(seq, seq[1:]))
routes = []
starts = sorted(range(len(mains)), key=lambda i: -len(ends[key(mains[i][0])]) == 1)
for i in range(len(mains)):
    if i in used: continue
    for rev in (False, True):
        e = key(mains[i][-1] if rev else mains[i][0])
        if len(ends[e]) == 1:   # a free end: start here
            routes.append(walk(i, rev)); break
for i in range(len(mains)):
    if i not in used: routes.append(walk(i, False))
# join routes end to end where they meet (a junction splits them)
routes = [r for r in routes if length(r) > 3000]
routes.sort(key=length, reverse=True)
stations = [{'n': n['tags'].get('name'), 'p': r6(n)} for n in nodes if n['tags'].get('name')]
j2 = json.load(open(src2, encoding='utf-8'))
for e in j2['elements']:
    nm = e['tags'].get('name')
    if nm and e['tags'].get('railway') == 'station': stations.append({'n': nm, 'p': [round(e['center']['lat'], 6), round(e['center']['lon'], 6)]})
houses = [[round(e['center']['lat'], 6), round(e['center']['lon'], 6)] for e in j2['elements'] if e['tags'].get('building') == 'train_station']
res = {'credit': 'Railways: OpenStreetMap contributors (ODbL)', 'tracks': tracks, 'routes': routes, 'stations': stations, 'houses': houses}
json.dump(res, open(out, 'w', encoding='utf-8'), separators=(',', ':'))
print(len(tracks), 'tracks;', len(routes), 'routes', [round(length(r) / 1000, 1) for r in routes], len(stations), 'stations')
for r in routes: print(' from', r[0], 'to', r[-1])
