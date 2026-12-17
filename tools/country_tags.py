"""The Goan countryside from OpenStreetMap, carried into a built map (the user's photos, 17 Dec 2026):

  salt  salt pans (landuse=salt_pond: Agarvado, Pernem, Ribandar, Batim): outlines, tiles
  farm  fields up on the land, away from the khazans (landuse=farmland/paddy/meadow, crop=rice, standing above the
        tidal flats): [outline, kind], kind 1 vegetable plots in raised rows, 2 hill paddy
  brook streams in the woods (waterway=stream with forest round most of its line): lines, tiles
  p     each footpath's flags gain 4 for a track (highway=track) and 8 for an earth path (highway=path), matched to
        its OpenStreetMap way by its two ends, as tools/osm_terrain.py does

    python tools/country_tags.py NAME     NAME: a piece (r1c0, from data/goa/NAME.osm.json.gz) or goa3 (the home map)

Nothing is invented: only what the download has. Run it again at any time: it recomputes all of this from the download.
"""
import gzip, json, math, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TRACK, PATH = 4, 8
KHAZAN_M = 12.0  # a field whose ground stands under this (m) is on the flats: a khazan or valley paddy, drawn as one already
TIDAL_M = 20.0   # ... or under this within 300 m of mangroves or the sea (the khazans' bunds hold the tide back)

def load(n):
    src = ROOT / 'data' / ('goa3.osm.json' if n == 'goa3' else f'goa/{n}.osm.json.gz')
    raw = gzip.open(src, 'rb').read() if src.suffix == '.gz' else src.read_bytes()
    return json.loads(raw)['elements']

def rings(e):
    """The outer rings of a way or multipolygon, as lists of (lat, lon)."""
    if e['type'] == 'way':
        g = [(p['lat'], p['lon']) for p in e.get('geometry') or [] if p]
        return [g] if len(g) >= 4 and g[0] == g[-1] else []
    parts = [[(p['lat'], p['lon']) for p in m.get('geometry') or [] if p] for m in e.get('members', []) if m.get('role') in ('outer', '') and m.get('type') == 'way']
    parts = [p for p in parts if len(p) >= 2]; out = []
    while parts:
        ring = parts.pop(0); grown = True
        while grown and ring[0] != ring[-1]:
            grown = False
            for i, p in enumerate(parts):
                if p[0] == ring[-1]: ring += p[1:]
                elif p[-1] == ring[-1]: ring += p[-2::-1]
                elif p[-1] == ring[0]: ring = p[:-1] + ring
                elif p[0] == ring[0]: ring = p[:0:-1] + ring
                else: continue
                parts.pop(i); grown = True; break
        if len(ring) >= 4 and ring[0] == ring[-1]: out.append(ring)
    return out

def main(n):
    f = ROOT / 'web' / 'public' / 'data' / ('panjim.json' if n == 'goa3' else f'goa/{n}.json')
    d = json.loads(f.read_text(encoding='utf-8')); els = load(n)
    W, H = d['W'], d['H']
    clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(d.get('kxLat') or clat)) / d['tile']; ky = 110540 / d['tile']
    tile = lambda la, lo: ((lo - clon) * kx + W / 2, (clat - la) * ky + H / 2)
    flat = lambda q: [round(v, 2) for x, y in q for v in (x, y)]
    inside = lambda q: any(0 <= x < W and 0 <= y < H for x, y in q)
    eg, ew, eh, ev = d['eg'], d['ew'], d['eh'], d['elev']
    def height(x, y):
        i = max(0, min(ew - 1, round(x / eg))); j = max(0, min(eh - 1, round(y / eg))); return ev[j * ew + i]
    rows = d['rows']
    def woods(x, y):   # forest on the map within a tile or two
        for b in range(-2, 3):
            for a in range(-2, 3):
                i, j = int(x) + a, int(y) + b
                if 0 <= i < W and 0 <= j < H and rows[j][i] == 'F': return True
        return False

    def tidal(x, y):   # mangroves or the sea within 300 m
        for b in range(-15, 16, 3):
            for a in range(-15, 16, 3):
                i, j = int(x) + a, int(y) + b
                if 0 <= i < W and 0 <= j < H and rows[j][i] in 'MS': return True
        return False

    salt, farm, brook = [], [], []
    for e in els:
        t = e.get('tags', {})
        if t.get('landuse') == 'salt_pond':
            for r in rings(e):
                q = [tile(*p) for p in r]
                if inside(q): salt.append(flat(q))
        elif (t.get('landuse') in ('farmland', 'paddy', 'meadow') or t.get('crop') == 'rice') and t.get('wetland') != 'mangrove' and t.get('natural') != 'wetland':
            for r in rings(e):
                q = [tile(*p) for p in r]
                if not inside(q): continue
                # standing above the tidal flats: the ground at its corners and middle (the survey's heights)
                cx = sum(x for x, y in q) / len(q); cy = sum(y for x, y in q) / len(q)
                hs = sorted([height(cx, cy)] + [height(x, y) for x, y in q[::max(1, len(q) // 8)]])
                hm = hs[len(hs) // 2]
                if hm < KHAZAN_M or (hm < TIDAL_M and tidal(cx, cy)): continue
                area = abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(q, q[1:]))) / 2 * d['tile'] ** 2
                crop = t.get('crop', '')
                # rice where OpenStreetMap says so; otherwise the big fields in the valleys are paddy and the small plots by
                # the houses vegetables (the user's photos: hill paddy in Sattari and Sanguem, kitchen plots in red soil)
                kind = 2 if 'rice' in crop or t.get('landuse') == 'paddy' else 1 if crop and crop != 'rice' else (2 if area > 6000 else 1)
                farm.append([flat(q), kind])
        elif t.get('waterway') == 'stream' and e['type'] == 'way':
            q = [tile(p['lat'], p['lon']) for p in e.get('geometry') or [] if p]
            if len(q) < 2 or not inside(q): continue
            if sum(woods(x, y) for x, y in q) >= len(q) * 0.5: brook.append(flat(q))
    d['salt'], d['farm'], d['brook'] = salt, farm, brook

    # the footpaths' kinds (strip the old bits first: re-runnable)
    def ends(fl): return (round(fl[0], 1), round(fl[1], 1)), (round(fl[-2], 1), round(fl[-1], 1))
    ix = {}
    for i, e in enumerate(d['p']):
        e[1] &= ~(TRACK | PATH)
        a, b = ends(e[0]); ix.setdefault((a, b), []).append(i); ix.setdefault((b, a), []).append(i)
    def near(a, b):
        for dx in (0, -0.1, 0.1):
            for dy in (0, -0.1, 0.1):
                k = ((round(a[0] + dx, 1), round(a[1] + dy, 1)), (round(b[0] + dx, 1), round(b[1] + dy, 1)))
                if k in ix: return ix[k]
        return []
    nt = npth = 0
    for e in els:
        hw = e.get('tags', {}).get('highway')
        if hw not in ('track', 'path') or e['type'] != 'way': continue
        g = [p for p in e.get('geometry') or [] if p]
        if len(g) < 2: continue
        for i in near(tile(g[0]['lat'], g[0]['lon']), tile(g[-1]['lat'], g[-1]['lon'])):
            d['p'][i][1] |= TRACK if hw == 'track' else PATH
            if hw == 'track': nt += 1
            else: npth += 1
    f.write_text(json.dumps(d, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    print(f'{n}: {len(salt)} salt pans, {len(farm)} upland fields ({sum(k == 2 for _, k in farm)} paddy), {len(brook)} woodland streams, {nt} tracks, {npth} earth paths')

if __name__ == '__main__':
    for n in sys.argv[1:]: main(n)
