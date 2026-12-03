"""Carry OpenStreetMap's tags for the public buildings into a built map: what each one is (church, chapel, temple,
mosque, fort, government, market, school, college, hospital, station), its levels, height, roof shape and (for the
public ones) its name, so the game can give it its real form instead of a plain house.

    python tools/civic_tags.py NAME [--json FILE]     NAME: a piece (r1c0, read from data/goa/NAME.osm.json.gz) or goa3
                                                    (the home map, web/public/data/panjim.json, from data/goa3.osm.json)

A building in the map's `b` list gets a sixth field: [class, levels, height m, roof shape, name, main, type]
  class   '' (only its tags carried: height / roof), church, chapel, temple, mosque, fort, civic, market, school, college,
          hospital, station
  main    1: the building itself is tagged (or the biggest of a tagged campus), 0: one of the other halls on that campus
  type    its OpenStreetMap building type when that means a flat concrete roof in Goa (apartments, commercial, hotel...), else ''
The tags may sit on the building's own outline, on a point inside it (a church mapped as a pin on a traced footprint),
or on the grounds around it (a school's campus). A fort's walls are added as their own entry: its outline, class fort.
Run it again at any time: what it wrote before is replaced.
"""
import gzip, json, math, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

WORSHIP_NAMES = re.compile(r'\b(Mandir|Temple|Devasthan|Devalaya|Saunsthan|Sansthan|Math)\b', re.I)
CHAPEL_NAMES = re.compile(r'\b(Chapel|Capela|Cross)\b', re.I)
NAMED_CLASSES = {'church', 'chapel', 'temple', 'mosque', 'fort', 'civic', 'station', 'market'}   # names kept only for these (no business names)


def cls_of(t: dict) -> str:
    b, a, nm, rel = t.get('building', ''), t.get('amenity', ''), t.get('name', ''), t.get('religion', '')
    if t.get('historic') in ('fort', 'castle') or b in ('fort', 'castle'): return 'fort'
    worship = a == 'place_of_worship' or b in ('church', 'chapel', 'cathedral', 'basilica', 'temple', 'mosque', 'shrine')
    if worship:
        if b == 'mosque' or rel == 'muslim' or 'Masjid' in nm or 'Mosque' in nm: return 'mosque'
        if b in ('temple', 'shrine') or rel in ('hindu', 'jain', 'buddhist') or WORSHIP_NAMES.search(nm): return 'temple'
        if b == 'chapel' or CHAPEL_NAMES.search(nm): return 'chapel'
        return 'church'
    if a == 'marketplace' or b == 'market' or (nm and re.search(r'\bMarket\b', nm) and b in ('retail', 'yes', 'commercial')): return 'market'
    if a == 'hospital' or b == 'hospital': return 'hospital'
    if a in ('college', 'university') or b in ('college', 'university'): return 'college'
    if a in ('school', 'kindergarten') or b in ('school', 'kindergarten'): return 'school'
    if b == 'train_station' or t.get('railway') == 'station' or a == 'bus_station' or t.get('public_transport') == 'station' or b == 'transportation': return 'station'
    if (b in ('government', 'civic', 'public') or t.get('office') == 'government' or t.get('government')
            or a in ('townhall', 'courthouse', 'police', 'post_office', 'fire_station', 'library', 'community_centre', 'arts_centre', 'theatre')):
        return 'civic'
    return ''


def num(v):
    try: return float(str(v).replace('m', '').strip())
    except (TypeError, ValueError): return 0.0


def rings(e):
    """The element's closed outlines as lists of (lat, lon) (outer ones only)."""
    if e['type'] == 'way':
        g = [(p['lat'], p['lon']) for p in e.get('geometry') or [] if p]
        return [g] if len(g) > 2 else []
    if e['type'] == 'relation':
        segs = [[(p['lat'], p['lon']) for p in m.get('geometry') or [] if p] for m in e.get('members', []) if m.get('role') in ('outer', '') and m.get('type') == 'way']
        segs = [s for s in segs if len(s) > 1]
        out = []
        while segs:   # chain the outer ways into rings
            r = segs.pop(0)
            grown = True
            while grown and r[0] != r[-1]:
                grown = False
                for i, s in enumerate(segs):
                    if s[0] == r[-1]: r += s[1:]
                    elif s[-1] == r[-1]: r += s[::-1][1:]
                    elif s[-1] == r[0]: r = s[:-1] + r
                    elif s[0] == r[0]: r = s[::-1][:-1] + r
                    else: continue
                    segs.pop(i); grown = True; break
            if len(r) > 3: out.append(r)
        return out
    return []


def inpoly(p, x, y):
    c = False
    for i in range(len(p)):
        (ax, ay), (bx, by) = p[i], p[i - 1]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: c = not c
    return c


def annotate(d: dict, els: list) -> dict:
    clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(d.get('kxLat') or clat)) / d['tile']; ky = 110540 / d['tile']
    tile = lambda la, lo: ((lo - clon) * kx + d['W'] / 2, (clat - la) * ky + d['H'] / 2)
    # forget what a previous run wrote
    d['b'] = [e[:4] for e in d['b'] if not (len(e) > 5 and e[5] and e[5][0] == 'fort' and e[5][5] == 2)]
    B = d['b']
    polys = [[(e[0][i], e[0][i + 1]) for i in range(0, len(e[0]), 2)] for e in B]
    G, C = {}, 3   # a grid of 3-tile cells over each outline's box
    box = []
    for k, p in enumerate(polys):
        xs, ys = [q[0] for q in p], [q[1] for q in p]
        box.append((min(xs), min(ys), max(xs), max(ys)))
        for gx in range(int(min(xs) // C), int(max(xs) // C) + 1):
            for gy in range(int(min(ys) // C), int(max(ys) // C) + 1): G.setdefault((gx, gy), []).append(k)
    def at(x, y):   # the outline round a point (or the nearest within 0.75 tile = 15 m)
        best, bd = None, 0.75
        for k in G.get((int(x // C), int(y // C)), []):
            if inpoly(polys[k], x, y): return k
            p = polys[k]; cx, cy = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)
            if math.hypot(cx - x, cy - y) < bd: best, bd = k, math.hypot(cx - x, cy - y)
        return best
    def inside(ring):   # outlines whose middle is inside a ring
        xs, ys = [q[0] for q in ring], [q[1] for q in ring]
        seen = set()
        for gx in range(int(min(xs) // C), int(max(xs) // C) + 1):
            for gy in range(int(min(ys) // C), int(max(ys) // C) + 1):
                for k in G.get((gx, gy), []):
                    if k in seen: continue
                    seen.add(k); p = polys[k]
                    if inpoly(ring, sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)): yield k
    rec = {}   # building index -> record
    # building types that in Goa are nearly always flat concrete (RCC) roofs: kept as the record's 7th field
    FLAT_TYPES = {'apartments', 'commercial', 'retail', 'office', 'hotel', 'industrial', 'school', 'hospital', 'warehouse', 'university', 'college', 'public', 'government', 'civic', 'dormitory', 'supermarket'}
    RANK = {'fort': 0, 'church': 1, 'temple': 1, 'mosque': 1, 'chapel': 2, 'civic': 3, 'station': 3, 'market': 3, 'hospital': 4, 'college': 4, 'school': 5, '': 9}
    def put(k, cls, t, main):
        if k is None: return
        bt = t.get('building', '') if t.get('building', '') in FLAT_TYPES else ''
        old = rec.get(k)
        if old and (RANK[old[0]], -old[5]) <= (RANK[cls], -main) and not (old[0] == cls and main > old[5]):
            # keep the stronger claim, but let the building's own tags fill in what it lacks
            if not old[1] and num(t.get('building:levels')): old[1] = num(t.get('building:levels'))
            if not old[2] and num(t.get('height') or t.get('building:height')): old[2] = num(t.get('height') or t.get('building:height'))
            if not old[3] and t.get('roof:shape'): old[3] = t['roof:shape']
            if bt and not old[6]: old[6] = bt
            return
        nm = t.get('name', '') if cls in NAMED_CLASSES else ''
        rec[k] = [cls, num(t.get('building:levels')), round(num(t.get('height') or t.get('building:height')), 1), t.get('roof:shape', ''), nm, main, bt]
    forts = []
    # 1. outlines tagged themselves; 2. points inside an outline; 3. grounds around outlines (campuses, temple yards)
    for e in els:
        t = e.get('tags') or {}
        if not t: continue
        cls = cls_of(t)
        if e['type'] == 'node':
            if cls and cls != 'fort': put(at(*tile(e['lat'], e['lon'])), cls, t, 1)
            continue
        rs = rings(e)
        if not rs: continue
        rt = [[tile(la, lo) for la, lo in r] for r in rs]
        if cls == 'fort':
            for r in rt:
                if len(r) > 3 and any(0 <= x < d['W'] and 0 <= y < d['H'] for x, y in r):
                    forts.append((r, t))
            continue
        if 'building' in t and t['building'] != 'no':
            if not cls and not (t.get('roof:shape') or t.get('height') or t.get('building:height') or t.get('building:levels') or t['building'] in FLAT_TYPES): continue
            r = rt[0]; cx, cy = sum(q[0] for q in r) / len(r), sum(q[1] for q in r) / len(r)
            put(at(cx, cy), cls, t, 1)
        elif cls:
            for r in rt:
                ks = list(inside(r))
                if not ks: continue
                big = max(ks, key=lambda k: B[k][3])
                for k in ks:
                    if k == big: put(k, cls, t, 1)
                    elif B[k][3] >= 120 and cls not in ('church', 'chapel', 'temple', 'mosque'): put(k, cls, dict(t, name=''), 0)
    for k, r in rec.items():
        B[k] = B[k][:4] + [0, r]
    kept = []   # a fort mapped twice (its way and its relation): one set of walls
    for r, t in forts:
        cx, cy = sum(q[0] for q in r) / len(r), sum(q[1] for q in r) / len(r)
        ar = abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1])))
        if not any(math.hypot(cx - k[0], cy - k[1]) < 4 and 0.5 < ar / k[2] < 2 for k in kept): kept.append((cx, cy, ar, r, t))
    for *_, r, t in kept:
        a = abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]))) / 2 * d['tile'] ** 2
        if r[0] == r[-1]: r = r[:-1]
        B.append([[round(v, 3) for q in r for v in q], 0, 0, round(a), 0, ['fort', 0, num(t.get('height')), '', t.get('name', ''), 2, '']])
    return d


if __name__ == '__main__':
    n = sys.argv[1]
    src = ROOT / 'data' / ('goa3.osm.json' if n == 'goa3' else f'goa/{n}.osm.json.gz')
    els = json.load(gzip.open(src) if src.suffix == '.gz' else open(src, encoding='utf-8'))['elements']
    f = pathlib.Path(sys.argv[sys.argv.index('--json') + 1]) if '--json' in sys.argv else ROOT / 'web' / 'public' / 'data' / ('panjim.json' if n == 'goa3' else f'goa/{n}.json')
    d = annotate(json.loads(f.read_text(encoding='utf-8')), els)
    f.write_text(json.dumps(d, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    from collections import Counter
    got = [e[5] for e in d['b'] if len(e) > 5]
    print(n, dict(Counter(r[0] or 'tags' for r in got if r[5])), 'named:', [r[4] for r in got if r[4]][:8])
