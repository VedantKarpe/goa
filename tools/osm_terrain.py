"""What OpenStreetMap says about the shape of the ground, carried into a built map (the heights themselves are
Copernicus'): roads that are not bridges after all (bridge=no), roads in tunnels longer than 150 m (left out: they run
under the hill, not over it; a short underpass stays), roads on embankments or in cuttings (the ground under them is levelled to a raised or a sunken line),
cliffs (kept steep: the shore's gentle slope stops at them) and hilltops with their surveyed heights (ele).

    python tools/osm_terrain.py NAME      NAME: a piece (r1c0, from data/goa/NAME.osm.json.gz) or goa3 (the home map)

A road in the map is matched to its OpenStreetMap way by its two ends. Run it again at any time: it recomputes all of
this from the download, so nothing is applied twice.
"""
import gzip, json, math, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BRIDGE, EMB, CUT = 1, 16, 32

def load(n):
    src = ROOT / 'data' / ('goa3.osm.json' if n == 'goa3' else f'goa/{n}.osm.json.gz')
    raw = gzip.open(src, 'rb').read() if src.suffix == '.gz' else src.read_bytes()
    return json.loads(raw)['elements']

def main(n):
    f = ROOT / 'web' / 'public' / 'data' / ('panjim.json' if n == 'goa3' else f'goa/{n}.json')
    d = json.loads(f.read_text(encoding='utf-8')); els = load(n)
    clat, clon = d['centre']; kx = 111320 * math.cos(math.radians(d.get('kxLat') or clat)) / d['tile']; ky = 110540 / d['tile']
    ox, oy = 0, 0   # (the map's own frame: as civic_tags.py places things)
    tile = lambda la, lo: ((lo - clon) * kx + d['W'] / 2, (clat - la) * ky + d['H'] / 2)
    # the map's roads and paths by their ends (rounded to a tenth of a tile; either way round)
    def ends(fl): return (round(fl[0], 1), round(fl[1], 1)), (round(fl[-2], 1), round(fl[-1], 1))
    def index(lst):
        ix = {}
        for i, e in enumerate(lst):
            a, b = ends(e[0]); ix.setdefault((a, b), []).append(i); ix.setdefault((b, a), []).append(i)
        return ix
    rix, pix = index(d['r']), index(d['p'])
    def near(ix, a, b):   # allow the rounding to land either side of a tenth
        for dx in (0, -0.1, 0.1):
            for dy in (0, -0.1, 0.1):
                k = ((round(a[0] + dx, 1), round(a[1] + dy, 1)), (round(b[0] + dx, 1), round(b[1] + dy, 1)))
                if k in ix: return ix[k]
        return []
    drop_r, drop_p, n_nb = set(), set(), 0
    for e in els:
        t = e.get('tags', {}); hw = t.get('highway')
        if not hw or e['type'] != 'way' or not e.get('geometry'): continue
        g = [p for p in e['geometry'] if p]
        if len(g) < 2: continue
        a, b = tile(g[0]['lat'], g[0]['lon']), tile(g[-1]['lat'], g[-1]['lon'])
        a, b = (a[0] + ox, a[1] + oy), (b[0] + ox, b[1] + oy)
        L = sum(math.hypot((q['lon'] - p['lon']) * kx * d['tile'], (q['lat'] - p['lat']) * ky * d['tile']) for p, q in zip(g, g[1:]))
        tun = t.get('tunnel') == 'yes' and L > 150   # through a hill (a short underpass stays: it joins the roads either side)
        for i in near(rix, a, b):
            r = d['r'][i]
            if tun: drop_r.add(i); continue
            fl = r[2]
            if t.get('bridge') in ('no', 'false', '0') and fl & BRIDGE: fl &= ~BRIDGE; n_nb += 1
            fl = (fl & ~(EMB | CUT)) | (EMB if t.get('embankment') in ('yes', 'both', 'left', 'right') else 0) | (CUT if t.get('cutting') in ('yes', 'both', 'left', 'right') else 0)
            r[2] = fl
        if tun:
            for i in near(pix, a, b): drop_p.add(i)
    d['r'] = [r for i, r in enumerate(d['r']) if i not in drop_r]
    d['p'] = [p for i, p in enumerate(d['p']) if i not in drop_p]
    # cliffs (lines, tiles) and surveyed hilltops (x, y tiles, height m)
    inmap = lambda x, y: -2 <= x - ox <= d['W'] + 2 and -2 <= y - oy <= d['H'] + 2
    cliffs, peaks = [], []
    for e in els:
        t = e.get('tags', {})
        if t.get('natural') == 'cliff' and e['type'] == 'way' and e.get('geometry'):
            pts = [tile(p['lat'], p['lon']) for p in e['geometry'] if p]
            pts = [(x + ox, y + oy) for x, y in pts]
            if len(pts) > 1 and any(inmap(x, y) for x, y in pts): cliffs.append([round(v, 2) for q in pts for v in q])
        if t.get('natural') in ('peak', 'hill') and e['type'] == 'node' and t.get('ele'):
            try: ele = float(str(t['ele']).replace('m', '').strip())
            except ValueError: continue
            x, y = tile(e['lat'], e['lon']); x, y = x + ox, y + oy
            if inmap(x, y) and 0 < ele < 1500: peaks.append([round(x, 2), round(y, 2), round(ele, 1)])
    d['cliff'] = cliffs; d['peaks'] = peaks
    f.write_text(json.dumps(d, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    em = sum(1 for r in d['r'] if r[2] & EMB); cu = sum(1 for r in d['r'] if r[2] & CUT)
    print(f'{n}: {len(drop_r)} tunnel roads and {len(drop_p)} paths left out, {n_nb} wrongly marked bridges fixed, {em} on embankments, {cu} in cuttings, {len(cliffs)} cliffs, {len(peaks)} surveyed hilltops')

if __name__ == '__main__':
    for n in sys.argv[1:]: main(n)
