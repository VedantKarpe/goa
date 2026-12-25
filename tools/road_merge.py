"""Bring a built map's streets up to date from every open map there is (first for Panjim, the home map):

  1. today's OpenStreetMap: streets and footpaths added, changed or removed since the map was built;
  2. TomTom's streets, given to Overture Maps: the small lanes OpenStreetMap has not got. One is taken only if it joins a
     street we have, passes through no house and no water, and is not there already as a footpath;
  3. the buildings' own outlines: how wide a street can be is the space between the walls along it. A street without a
     mapped width gets its kind's usual width where the space is there, never more than fits.

    python tools/road_merge.py fetch      download the roads of the area (OpenStreetMap by Overpass, TomTom's by Overture)
    python tools/road_merge.py            merge them into web/public/data/panjim.json (run it again at any time)
    python tools/road_merge.py margao [fetch]   the same for another town (TOWNS below), into its piece of Goa
    python tools/road_merge.py piece r1c0        the same for a whole piece of Goa (r0c0: Panjim's), from the roads of all Goa
                                                 (tools/fetch_goa_roads.py). Outside the towns a street is only made wider
                                                 where houses or walls line it: open fields say nothing of a road's width

Map data (c) OpenStreetMap contributors (ODbL); Overture Maps Foundation, TomTom (ODbL).
"""
import gzip, json, math, pathlib, sys
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT, OLD = ROOT / 'web/public/data/panjim.json', ROOT / 'data/goa3.osm.json'
OSM, OV = ROOT / 'data/roads/goa3.osm-roads.json', ROOT / 'data/roads/goa3.overture-roads.json'
TOWNS = {'margao': ('r-2c1', (15.245, 73.93, 15.305, 73.99))}   # its piece of Goa, and south, west, north, east
AREA = (15.455, 73.795, 15.512, 73.86)   # south, west, north, east: Panjim, Miramar, Santa Inez, Altinho, Taleigao's edge, Ribandar's road
RELEASE = '2026-11-18.0'
TOWN = next((a for a in sys.argv[1:] if a in TOWNS), None)
DLAT, DLON, DONE = 0.115795, 0.176752, [AREA, TOWNS['margao'][1]]   # a piece's size in degrees (tools/fetch_goa.py); the towns done first, whose streets keep the plainer rule
PIECES = json.loads((ROOT / 'web/public/data/goa/index.json').read_text(encoding='utf-8'))
def goa_bounds(): la, lo = [p['centre'][0] for p in PIECES], [p['centre'][1] for p in PIECES]; return min(la) - DLAT / 2, min(lo) - DLON / 2, max(la) + DLAT / 2, max(lo) + DLON / 2
WHOLE = sys.argv[sys.argv.index('piece') + 1] if 'piece' in sys.argv[1:] else None
if WHOLE:
    la, lo = next(p['centre'] for p in PIECES if p['key'] == WHOLE); AREA = (la - DLAT / 2, lo - DLON / 2, la + DLAT / 2, lo + DLON / 2)
    if WHOLE != 'r0c0': OUT, OLD = ROOT / f'web/public/data/goa/{WHOLE}.json', ROOT / f'data/goa/{WHOLE}.osm.json.gz'
    OSM, OV = ROOT / 'data/roads/goa.osm-roads.json.gz', ROOT / 'data/roads/goa.overture-roads.json.gz'
def load(p): return json.loads(gzip.decompress(p.read_bytes()) if p.suffix == '.gz' else p.read_text(encoding='utf-8'))
if TOWN:
    PIECE, AREA = TOWNS[TOWN]
    OUT, OLD = ROOT / f'web/public/data/goa/{PIECE}.json', ROOT / f'data/goa/{PIECE}.osm.json.gz'
    OSM, OV = ROOT / f'data/roads/{TOWN}.osm-roads.json', ROOT / f'data/roads/{TOWN}.overture-roads.json'
KINDS = ['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']
WIDE = {'trunk': 16, 'trunk_link': 8, 'primary': 12, 'primary_link': 7, 'secondary': 10, 'secondary_link': 6, 'tertiary': 8, 'tertiary_link': 5, 'unclassified': 6, 'residential': 5, 'living_street': 4.5, 'service': 3.5}   # (as tools/mock_real.py)
ROOMY = {'tertiary': 9, 'unclassified': 7, 'residential': 6.5, 'living_street': 5, 'service': 4}   # where the space between the walls allows it
WALKS = ('footway', 'path', 'steps', 'pedestrian', 'track', 'cycleway')


def fetch():
    import urllib.parse, urllib.request
    OSM.parent.mkdir(parents=True, exist_ok=True); s, w, n, e = AREA; b = f'({s},{w},{n},{e})'
    q = f'[out:json][timeout:50];(way["highway"]{b};node["highway"]{b};);out geom;'
    for u in ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(u, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'map-pipeline/1.0'}), timeout=60).read()
            if json.loads(raw)['elements']: OSM.write_bytes(raw); break
        except Exception as err: print('  no answer from', u, err)
    import duckdb
    con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    rows = con.execute(f"""SELECT ST_AsGeoJSON(geometry), class, subclass, names.primary, to_json(width_rules), to_json(road_surface), to_json(road_flags), to_json(level_rules), sources[1].dataset
      FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=transportation/type=segment/*', hive_partitioning=1)
      WHERE subtype='road' AND bbox.xmin<{e} AND bbox.xmax>{w} AND bbox.ymin<{n} AND bbox.ymax>{s}""").fetchall()
    OV.write_text(json.dumps(rows), encoding='utf-8'); print(len(rows), 'Overture road pieces')


def main():
    d = json.loads((pathlib.Path(sys.argv[sys.argv.index('from') + 1]) if 'from' in sys.argv[1:] else OUT).read_text(encoding='utf-8')); W, H, (LAT, LON), T = d['W'], d['H'], d['centre'], d['tile']
    kx, ky = 111320 * math.cos(math.radians(d.get('kxLat', LAT))) / T, 110540 / T
    tile = lambda la, lo: (round((lo - LON) * kx + W / 2, 3), round((LAT - la) * ky + H / 2, 3))
    flat = lambda e: [v for p in e.get('geometry') or [] if p for v in tile(p['lat'], p['lon'])]
    line = lambda f: LineString([(f[i] * T, f[i + 1] * T) for i in range(0, len(f), 2)])
    x0, y0 = tile(AREA[2], AREA[1]); x1, y1 = tile(AREA[0], AREA[3]); area = box(x0 * T, y0 * T, x1 * T, y1 * T)
    if d.get('tt'): d['r'] = d['r'][:-d['tt']]   # (the lanes a run before this one added, and the corners it gave the streets they join)
    given = {tuple(p) for p in d.pop('ttAt', [])}; corners = []
    if given:
        for r in d['r']: r[0] = [v for i in range(0, len(r[0]), 2) if (r[0][i], r[0][i + 1]) not in given for v in r[0][i:i + 2]]

    # 1. OpenStreetMap, then and now
    if not WHOLE: new = load(OSM)
    if WHOLE:   # (what has been fetched so far: the bands of tools/fetch_goa_roads.py, and the towns done first; only what comes into this piece)
        got, at_, bands = {}, '9', sorted((ROOT / 'data/roads/bands').glob('*.json.gz'))
        for f in ('goa3', 'margao'):
            got.update((e['id'], e) for e in load(ROOT / f'data/roads/{f}.osm-roads.json')['elements'] if e['type'] == 'way')
        for f in bands: b = load(f); at_ = min(at_, b['at']); got.update((e['id'], e) for e in b['w'])
        part = len(bands) < 24; new = dict(osm3s=dict(timestamp_osm_base=at_ if bands else '(not fetched)'), elements=list(got.values()))
        S, W_, N, E_ = AREA; new['elements'] = [e for e in new['elements'] if (G := [p for p in e['geometry'] if p]) and min(p['lat'] for p in G) < N and max(p['lat'] for p in G) > S and min(p['lon'] for p in G) < E_ and max(p['lon'] for p in G) > W_]
    now = {e['id']: e for e in new['elements'] if e['type'] == 'way' and 'highway' in e.get('tags', {})}
    was = {e['id']: e for e in load(OLD)['elements'] if e['type'] == 'way' and 'highway' in e.get('tags', {})}
    if WHOLE and part: now = {**was, **now}   # (not all of it is here yet: what is missing counts as unchanged)
    at = {}
    for kind in ('r', 'p'):
        for i, r in enumerate(d[kind]): at[tuple(r[0])] = (kind, i)
    drop, add, n = {'r': set(), 'p': set()}, [], dict(added=0, changed=0, removed=0)
    KEYS = ('highway', 'oneway', 'lanes', 'width', 'bridge', 'junction', 'name', 'area')
    tag = lambda e: tuple(e['tags'].get(k) for k in KEYS)
    for k, e in was.items():
        f = flat(e)
        if len(f) < 4 or not line(f).intersects(area): continue
        g = now.get(k)
        if g and flat(g) == f and tag(g) == tag(e): continue
        here = at.get(tuple(f))
        if not g:
            if here: drop[here[0]].add(here[1]); n['removed'] += 1
        elif here: drop[here[0]].add(here[1]); add.append(g); n['changed'] += 1
    for k, e in now.items():
        if k in was: continue
        f = flat(e)
        if len(f) >= 4 and tuple(f) not in at: add.append(e); n['added'] += 1
    for kind in drop: d[kind] = [r for i, r in enumerate(d[kind]) if i not in drop[kind]]
    nr = np_ = 0
    have = {tuple(r[0]) for r in d['r'] + d['p']}
    for e in add:
        t, f = e['tags'], flat(e); hw = t['highway']
        if tuple(f) in have: continue
        if hw in WIDE:
            nm = t.get('name', '')
            if nm and nm not in d['names']: d['names'].append(nm)
            fl = (1 if t.get('bridge') not in (None, 'no') else 0) | (2 if t.get('junction') in ('roundabout', 'circular') else 0) | (4 if t.get('oneway') == 'yes' else 0)
            d['r'].append([f, WIDE[hw], fl, KINDS.index(hw), d['names'].index(nm) if nm else -1, int(t['lanes']) if str(t.get('lanes', '')).isdigit() else 0]); nr += 1
        elif hw in WALKS and not (t.get('area') == 'yes' and hw == 'pedestrian'):
            d['p'].append([f, (1 if hw == 'steps' else 0) | (2 if t.get('bridge') else 0) | (4 if hw == 'track' else 0) | (8 if hw == 'path' else 0)]); np_ += 1
    print('OpenStreetMap', new['osm3s']['timestamp_osm_base'][:10], n, f'-> {nr} streets and {np_} paths put in')

    houses = [Polygon([(b[0][i] * T, b[0][i + 1] * T) for i in range(0, len(b[0]), 2)]).buffer(0) for b in d['b']]
    near = [h for h in houses if h.intersects(area)]; tree = STRtree(near)
    mapped = {}   # the widths people have measured
    for e in now.values():
        try: w = float(str(e['tags'].get('width', '')).replace('m', '').strip())
        except ValueError: continue
        if 2.5 <= w <= 25: mapped[tuple(flat(e))] = w

    # 3. widths, from the space between the walls
    done = []
    for a in DONE: (u0, v0), (u1, v1) = tile(a[2], a[1]), tile(a[0], a[3]); done.append(box(u0 * T, v0 * T, u1 * T, v1 * T))
    done = unary_union(done); wider = same = 0; HW = {k: i for i, k in enumerate(KINDS)}
    for r in d['r']:
        L = line(r[0]); kind = KINDS[r[3]]
        if not L.intersects(area) or r[2] & 9: continue
        if tuple(r[0]) in mapped: r[1] = mapped[tuple(r[0])]; continue
        r[1] = WIDE[kind]
        if kind not in ROOMY: continue
        both, side, m = [], [], max(2, int(L.length / 5))
        for i in range(m):
            s = (i + 0.5) / m * L.length; p, q = L.interpolate(max(0, s - 0.5)), L.interpolate(min(L.length, s + 0.5)); a = math.atan2(q.y - p.y, q.x - p.x); nx, ny = -math.sin(a), math.cos(a); c = L.interpolate(s); g = []
            for sg in (1, -1):
                ray = LineString([(c.x, c.y), (c.x + nx * sg * 20, c.y + ny * sg * 20)]); k = 20
                for j in tree.query(ray):
                    x = near[j].intersection(ray)
                    if not x.is_empty: k = min(k, x.distance(c))
                g.append(k)
            both.append(sum(g)); side.append(min(g))
        if WHOLE and sum(k < 20 for k in side) < 0.5 * len(side) and not L.intersects(done): same += 1; continue
        both.sort(); side.sort(); room = both[int(len(both) * 0.15)] - 3.4; wall = 2 * (side[int(len(side) * 0.05)] - 1.2)   # (a footpath each side; and never up to a wall)
        w = round(max(WIDE[kind], min(ROOMY[kind], room, wall)) * 2) / 2
        if w > r[1]: wider += 1
        else: same += 1
        r[1] = w
    print(f'widths: {len(mapped)} mapped, {wider} streets have room to be wider, {same} keep their kind\'s narrow width')

    # 2. TomTom's lanes
    ways = [(r, line(r[0])) for r in d['r']]; ways = [x for x in ways if x[1].intersects(area)]
    walks = unary_union([line(p[0]).buffer(5) for p in d['p'] if len(p[0]) >= 4 and line(p[0]).intersects(area)])
    wet = unary_union([Polygon([(w[i] * T, w[i + 1] * T) for i in range(0, len(w), 2)]).buffer(0) for w in d['water'] if len(w) >= 6])
    why = dict(there_already=0, a_footpath=0, joins_nothing=0, through_a_house=0, over_water=0); took = []; metres = 0
    todo, again = [o for o in load(OV) if o[8] == 'TomTom'], []
    if WHOLE: S, W_, N, E_ = AREA; todo = [o for o in todo if (C := json.loads(o[0])['coordinates']) and min(c[1] for c in C) < N and max(c[1] for c in C) > S and min(c[0] for c in C) < E_ and max(c[0] for c in C) > W_]
    def queue():   # (a lane that joins only another new lane waits for it: over the whole of Goa they come in any order)
        n = -1; yield from todo
        while WHOLE and again and n != len(took): n = len(took); L = again[:]; again.clear(); why['joins_nothing'] = 0; yield from L
    for o in queue():
        P = [tuple(v * T for v in tile(b, a)) for a, b in json.loads(o[0])['coordinates']]; L = LineString(P)
        if not L.intersects(area): continue
        t2 = STRtree([w[1] for w in ways]); close = unary_union([ways[k][1].buffer(9) for k in t2.query(L.buffer(10))])
        if L.difference(close).length < 25: why['there_already'] += 1; continue
        if L.intersection(walks).length > 0.6 * L.length: why['a_footpath'] += 1; continue
        joins = []
        for end in (0, -1):
            pt = Point(P[end]); best = min(((ways[k][1].distance(pt), k) for k in t2.query(pt.buffer(14))), default=(99, -1))
            if best[0] < 14: joins.append((end, best[1]))
        if not joins: why['joins_nothing'] += 1; again.append(o); continue
        body = LineString(P)
        if sum(near[k].intersection(body.buffer(1.2)).area for k in tree.query(body.buffer(1.2))) > 4: why['through_a_house'] += 1; continue
        if body.intersection(wet).length > 1: why['over_water'] += 1; continue
        for end, k in joins:   # the lane's end moved onto the street, and the street given a corner there
            r, wl = ways[k]; pt = Point(P[end]); s = wl.project(pt); q = wl.interpolate(s); C = list(wl.coords)
            v = min(range(len(C)), key=lambda i: math.hypot(C[i][0] - q.x, C[i][1] - q.y))
            if math.hypot(C[v][0] - q.x, C[v][1] - q.y) < 2.5: q = Point(C[v])
            else:
                i = next(i for i in range(1, len(C)) if wl.project(Point(C[i])) > s or i == len(C) - 1)
                j = (round(q.x / T, 3), round(q.y / T, 3)); r[0][2 * i:2 * i] = j; corners.append(j); q = Point(j[0] * T, j[1] * T); ways[k] = (r, line(r[0]))
            if math.hypot(P[end][0] - q.x, P[end][1] - q.y) < 4: P[end] = (q.x, q.y)
            elif end == 0: P.insert(0, (q.x, q.y))
            else: P.append((q.x, q.y))
        f = [round(v / T, 3) for p in P for v in p]; r = [f, WIDE['service'], 0, HW['service'], -1, 0]
        took.append(r); ways.append((r, line(f))); metres += line(f).length
    d['r'] += took; d['tt'] = len(took); d['ttAt'] = corners
    print(f'TomTom: {len(took)} lanes added ({metres / 1000:.1f} km); left out: {why}')

    # no house stands in a street: its outline is cut back to the edge (as tools/mock_real.py does when a map is built).
    # Where that would take half the house, the street is squeezed past it instead
    cut = squeezed = 0; left = []; ht = STRtree(houses)
    for r in d['r']:
        L = line(r[0])
        if r[2] & 1 or not L.intersects(area): continue
        for k in ht.query(L.buffer(r[1] / 2)):
            h = houses[k]; rib = L.buffer(r[1] / 2 + 0.3, cap_style='flat')
            if h.intersection(L.buffer(r[1] / 2 - 0.2, cap_style='flat')).area <= 0.5: continue
            q = h.difference(rib)
            if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda g: g.area)
            if q.geom_type == 'Polygon' and q.area >= max(12, 0.5 * h.area):
                q = q.simplify(0.15); C = list(q.exterior.coords)[:-1]; b = d['b'][k]; b[0] = [round(v / T, 3) for p in C for v in p]; b[3] = round(q.area); houses[k] = q; cut += 1; continue
            w = max(2.5 if r[3] > 9 else 0.75 * WIDE[KINDS[r[3]]], math.floor((L.distance(h) - 0.2) * 4) / 2)
            if w < r[1]: r[1] = w; squeezed += 1
            rib = L.buffer(r[1] / 2 + 0.3, cap_style='flat'); q = h.difference(rib)   # (squeezed and still in the way: then the house gives, down to a quarter of it)
            if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda g: g.area)
            if h.intersection(L.buffer(w / 2 - 0.2, cap_style='flat')).area > 3 and q.geom_type == 'Polygon' and q.area >= max(9, 0.25 * h.area):
                q = q.simplify(0.15); C = list(q.exterior.coords)[:-1]; b = d['b'][k]; b[0] = [round(v / T, 3) for p in C for v in p]; b[3] = round(q.area); houses[k] = q; cut += 1; continue
            if h.intersection(L.buffer(w / 2 - 0.2, cap_style='flat')).area > 3: left.append([round(v) for v in h.centroid.coords[0]] + [f'{h.area:.0f} m2', KINDS[r[3]]])
    print(f'houses: {cut} cut back off the streets, {squeezed} streets squeezed past one; still in a street: {len(left)} {left[:8]}')
    out = pathlib.Path(sys.argv[sys.argv.index('to') + 1]) / (OUT.name) if 'to' in sys.argv[1:] else OUT   # (to DIR: a trial, the game's own file left alone)
    out.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')


if __name__ == '__main__':
    fetch() if 'fetch' in sys.argv[1:] else main()
