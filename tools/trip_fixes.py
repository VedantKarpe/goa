"""Hand fixes for day-trip maps, where the map data is coarse (run by tools/build_trip.sh after building NAME).
Selaulim: open the lake up to the round spillway (it stands in the water, measured on satellite imagery); the lake at
its real level (`wl`, metres above the sea: the game draws it as its water level, so the valley below the dam lies
20-30 m lower); only the lake stays water (the river, canal and streams below it become channels drawn on the ground,
`streams`, from OpenStreetMap's waterway lines); and the earth dam's bank (`crest`: its road, height and slope)."""
import json, math, sys
name = sys.argv[1]; f = f'web/public/data/maps/{name}.json'
d = json.load(open(f, encoding='utf-8'))
if name == 'selaulim':
    T = d['tile']; clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(clat)); ky = 110540
    w = lambda la, lo: ((lo - clon) * kx + d['W'] * T / 2, (clat - la) * ky + d['H'] * T / 2)
    jx, jz = w(15.212669, 74.178743); ex, ez = w(15.212576, 74.179119); L = math.hypot(ex - jx, ez - jz); ux, uz = (ex - jx) / L, (ez - jz) / L
    rows = [list(r) for r in d['rows']]
    for y in range(int(ez / T) - 8, int(ez / T) + 9):
        for x in range(int(ex / T) - 8, int(ex / T) + 9):
            cx, cz = (x + .5) * T, (y + .5) * T
            if math.hypot(cx - ex, cz - ez) < 130 and (cx - jx) * ux + (cz - jz) * uz > 8: rows[y][x] = 'W'
    W, H, eg, ew, el = d['W'], d['H'], d['eg'], d['ew'], d['elev']
    raw = lambda x, y: el[(y // eg) * ew + x // eg]
    from shapely.geometry import Polygon, LineString, Point
    dam = d['dams'][0]; dpoly = Polygon([(dam[i], dam[i + 1]) for i in range(0, len(dam), 2)]).buffer(0)
    near_dam = dpoly.buffer(1.0)
    for y in range(H):
        for x in range(W):
            if rows[y][x] == 'W' and near_dam.contains(Point(x + .5, y + .5)) and math.hypot((x + .5) * T - ex, (y + .5) * T - ez) > 40: rows[y][x] = 'G'
    # the lake: every water tile joined to the water at the spillway (not crossing the dam), or at the lake's height
    sx, sy = int(ex / T) + 3, int(ez / T)
    while rows[sy][sx] != 'W': sx += 1
    lake, todo = {(sx, sy)}, [(sx, sy)]
    while todo:
        x, y = todo.pop()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in lake and rows[ny][nx] == 'W': lake.add((nx, ny)); todo.append((nx, ny))
    gone = 0
    for y in range(H):
        for x in range(W):
            if rows[y][x] == 'W' and (x, y) not in lake and (not 34 <= raw(x, y) <= 50 or dpoly.distance(Point(x + .5, y + .5)) < 30):
                rows[y][x] = 'G'; gone += 1   # roads cut the lake's arms off: those stay (but not the river just below the dam)
    lv = sorted(raw(x, y) for x, y in lake if 36 <= raw(x, y) <= 46)
    # the mapped water areas: keep only the lake's (a river's area below the dam would make it water again)
    def lakeish(f):
        pg = Polygon([(f[i], f[i + 1]) for i in range(0, len(f), 2)]).buffer(0); x0, y0, x1, y1 = pg.bounds; n = k = 0
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                if 0 <= x < W and 0 <= y < H and pg.contains(Point(x + .5, y + .5)): n += 1; k += rows[y][x] == 'W'
        return n == 0 or k / n > 0.5
    before = len(d['water']); d['water'] = [f for f in d['water'] if len(f) >= 6 and lakeish(f)]
    def off_dam(f):   # the lake's outline must not reach over the dam's bank
        g = Polygon([(f[i], f[i + 1]) for i in range(0, len(f), 2)]).buffer(0).difference(dpoly.buffer(0.3))
        g = max(getattr(g, 'geoms', [g]), key=lambda q: q.area)
        return [round(v, 2) for c in g.exterior.coords for v in c] if not g.is_empty else None
    d['water'] = [g for g in (off_dam(f) for f in d['water']) if g]
    print(f'{before - len(d["water"])} water areas below the lake dropped')
    d['wl'] = lv[len(lv) // 2]
    els = json.load(open(f'data/{name}.osm.json', encoding='utf-8'))['elements']
    tl = lambda la, lo: [round((lo - clon) * kx / T + W / 2, 2), round((clat - la) * ky / T + H / 2, 2)]
    WW = {'river': 10, 'canal': 6, 'stream': 3, 'ditch': 1.5}
    d['streams'] = [[[v for q in e['geometry'] if q for v in tl(q['lat'], q['lon'])], WW[e['tags']['waterway']]] for e in els
                    if e.get('tags', {}).get('waterway') in WW and e.get('geometry')]
    # the dam's crest: the outline's edge on the lake's side (the road runs along it), from one end of the dam to the other
    ring = [(dam[k], dam[k + 1]) for k in range(0, len(dam), 2)]
    if ring[0] == ring[-1]: ring = ring[:-1]
    ia, ib = max(((a, b) for a in range(len(ring)) for b in range(len(ring))), key=lambda ab: math.dist(ring[ab[0]], ring[ab[1]]))
    ia, ib = min(ia, ib), max(ia, ib)
    sides = [ring[ia:ib + 1], ring[ib:] + ring[:ia + 1]]
    wet = lambda side: sum(rows[int(y + oy)][int(x + ox)] == 'W' for x, y in side for ox in (-2, 0, 2) for oy in (-2, 0, 2) if 0 <= int(y + oy) < H and 0 <= int(x + ox) < W) / len(side)
    seg = LineString(max(sides, key=wet))
    d['crest'] = {'p': [round(v, 2) for c in seg.coords for v in c], 'top': 4.5, 'slope': 0.34, 'poly': dam}
    print(f'{name}: lake {len(lake)} tiles at {d["wl"]} m, {gone} other water tiles made land, {len(d["streams"])} channels, crest {seg.length * T:.0f} m')
    d['rows'] = [''.join(r) for r in rows]
json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
