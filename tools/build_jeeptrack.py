"""The jeep road from Collem to Dudhsagar, from OpenStreetMap: from the jeep stand by the ticket counter in the village,
over the river at the sanctuary's gate, 10 km through the forest to the stand below the falls. Every place where the
track meets a river or a stream is a ford (they share a point on the map, or cross). Writes
web/public/data/goa/jeeptrack.json, in latitude and longitude."""
import gzip, heapq, json, math
KX = 111320 * math.cos(math.radians(15.36)); KY = 110540
D = {}
for k in ('r-2c3', 'r-2c2', 'r-1c2', 'r-1c3'):
    for e in json.load(gzip.open(f'data/goa/{k}.osm.json.gz', 'rt', encoding='utf8'))['elements']: D[(e['type'], e['id'])] = e
key = lambda p: (round(p['lat'], 7), round(p['lon'], 7))
dist = lambda a, b: math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX)
TRACK, FALLS_STAND = 48197787, 461135502
road = {}   # every road's points, joined where they share one
for e in D.values():
    if e['type'] != 'way' or (e.get('tags') or {}).get('highway') in (None, 'footway', 'path', 'steps'): continue
    g = [key(p) for p in e.get('geometry') or [] if p]
    for a, b in zip(g, g[1:]): road.setdefault(a, {})[b] = road.setdefault(b, {})[a] = dist(a, b)
stand = next(e for e in D.values() if (e.get('tags') or {}).get('name') == 'Jeep stand- to waterfall')
s0 = key(stand if 'lat' in stand else stand['geometry'][0])
T = [key(p) for p in D[('way', TRACK)]['geometry']]   # from the falls to the village
start = min(road, key=lambda q: dist(q, s0)); goal = T[-1]
Q, seen, prev = [(0, start)], {}, {}
while Q:   # the shortest way by road from the village's stand to the track's end
    c, n = heapq.heappop(Q)
    if n in seen: continue
    seen[n] = c
    if n == goal: break
    for m, l in road[n].items():
        if m not in seen and c + l < prev.get(m, (1e18,))[0]: prev[m] = (c + l, n); heapq.heappush(Q, (c + l, m))
way = [goal]
while way[-1] != start: way.append(prev[way[-1]][1])
line = [q for q in way[::-1]] + T[::-1][1:]
S = [0]
for a, b in zip(line, line[1:]): S.append(S[-1] + dist(a, b))
def cross(a, b, c, e):
    f = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    d1, d2, d3, d4 = f(a, b, c), f(a, b, e), f(c, e, a), f(c, e, b)
    if d1 * d2 < 0 and d3 * d4 < 0: return d3 / (d3 - d4)
fords = []
for e in D.values():
    t = e.get('tags') or {}
    if e['type'] != 'way' or t.get('waterway') not in ('river', 'stream'): continue
    g = [key(p) for p in e.get('geometry') or [] if p]
    for i, (a, b) in enumerate(zip(line, line[1:])):
        hit = [(S[i], a)] if a in g else []
        for c, f in zip(g, g[1:]):
            u = cross(a, b, c, f)
            if u is not None: hit.append((S[i] + (S[i + 1] - S[i]) * u, (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)))
        for s, p in hit:
            if any(abs(s - q['s']) < 25 for q in fords): continue
            near = sorted(range(len(g)), key=lambda k: dist(g[k], p))[0]
            # the stream for 70 m either way, cut to length
            def walk(step):
                out, left, at, k = [], 70, p, near + (0 if dist(g[near], p) > 1 and ((near + step) < 0 or near + step >= len(g) or dist(g[near], g[min(max(near + step, 0), len(g) - 1)]) < dist(p, g[min(max(near + step, 0), len(g) - 1)])) else step)
                while left > 0 and 0 <= k < len(g):
                    l = dist(at, g[k])
                    if l > left: u = left / l; out.append((at[0] + (g[k][0] - at[0]) * u, at[1] + (g[k][1] - at[1]) * u)); break
                    if l > .5: out.append(g[k])
                    left -= l; at = g[k]; k += step
                return out
            fords.append(dict(s=round(s, 1), kind=t['waterway'], line=[[round(v, 7) for v in q] for q in walk(-1)[::-1] + [p] + walk(1)]))
fords.sort(key=lambda f: f['s'])
park = [key(p) for p in D[('way', FALLS_STAND)]['geometry']]
out = dict(line=[list(q) for q in line], fords=fords, stand=list(s0), park=[list(q) for q in park])
json.dump(out, open('web/public/data/goa/jeeptrack.json', 'w'), separators=(',', ':'))
print('ride', round(S[-1]), 'm,', len(line), 'points; way to the track', round(seen[goal]), 'm; fords', [(f['s'], f['kind'], len(f['line'])) for f in fords])
W = lambda q: (round((q[1] - 73.833079) * 111320 * math.cos(math.radians(15.504804)) + 9480 - 56880), round((15.504804 - q[0]) * KY + 6400 - 25600))
print('start', [W(q) for q in line[:12]], 'park', [W(q) for q in park]); print([[W(q) for q in f['line']] for f in fords])
