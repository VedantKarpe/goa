"""What is really built, place by place, for the map home's dev view (web/src/home/dev.ts, ?dev).

    python tools/build_status.py

Worked out from the game's own data, never typed in by opinion, so run it again after building a place:
  hand  a scene or model made for that very place (web/src/areas, the landmark models in panjim.json's `lm`)
  form  a building there drawn in its proper kind of shape (tools/civic_tags.py: temple, church, fort, market...)
Neither: only what the map gives (land, water, roads, plain houses). Writes web/public/data/status.json."""
import glob, json, math, os, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent; W = R / 'web'; D = W / 'public/data'
src = lambda f: (W / 'src/areas' / f).read_text('utf8')
hand = []                                                                   # (lat, lon, metres round it, what)
i = src('beachSpot.ts'); 
for n, la, lo in re.findall(r"\['([A-Z][a-z]+)', (1[45]\.\d+), (7[34]\.\d+), '(?:north|south)'\]", i): hand.append((float(la), float(lo), 700, f'{n} beach: shacks, sunbeds, people'))
for k, la, lo in re.findall(r"(\w+): \[(15\.\d+), (73\.\d+), \d+, \[", src('oldgoaSpot.ts')): hand.append((float(la), float(lo), 60, 'Old Goa scene'))
la, lo = re.search(r"TS_ORIGIN: \[number, number\] = \[([\d.]+), ([\d.]+)\]", src('tambdiSurlaSpot.ts')).groups(); hand.append((float(la), float(lo), 250, 'Tambdi Surla temple scene'))
la, lo = re.search(r"FALLS: \[number, number\] = \[([\d.]+), ([\d.]+)\]", src('dudhsagar.ts')).groups(); hand.append((float(la), float(lo), 400, 'Dudhsagar scene: falls, bridge, trains, people'))
for part in re.split(r"\n  \{ id: '", src('museumsSpot.ts'))[1:]:
    m = re.search(r"at: \[([\d.]+), ([\d.]+)\]", part)
    if 'blocks: []' not in part.split('\n')[0]: hand.append((float(m[1]), float(m[2]), 60, 'Museum building'))
geo = {}
def grid(d):
    la, lo = d['centre']; return la, lo, 111320 * math.cos(math.radians(d.get('kxLat', la))), 110540
def load(key):
    if key not in geo: geo[key] = json.loads(next(q for q in (D / 'panjim.json' if not key else D / f'goa/{key}.json', D / f'maps/{key}.json') if q.exists()).read_text('utf8'))
    return geo[key]
home = load(''); la0, lo0, kx, ky = grid(home); t = home['tile']; ll = lambda x, z: (la0 - (z - home['H'] * t / 2) / ky, lo0 + (x - home['W'] * t / 2) / kx)   # metres on Panjim's map
for l in home['lm']: hand.append((*ll(l['at'][0][0] * t, l['at'][0][1] * t), 60, 'Landmark model: ' + l['name']))
c = re.search(r"circle: \{ x: (\d+), z: (\d+) \}", src('donapaulaLand.ts')); hand.append((*ll(int(c[1]), int(c[2])), 700, 'Dona Paula scene'))
mir = next((p for p in home['places'] if p[0] == 'Miramar'), None)
if mir: hand.append((*ll(mir[1] * t, mir[2] * t), 500, 'Miramar scene'))
FORM = {'temples': ('temple',), 'faith': ('church', 'chapel', 'mosque'), 'forts': ('fort',), 'markets': ('market',), 'museums': ('civic', 'church')}
out, tally = {}, {}
for f in sorted(glob.glob(str(D / 'themes/*.json'))):
    th = json.load(open(f, encoding='utf8'))
    for p in th['places']:
        la, lo = p['at']; dist = lambda h: math.hypot((h[0] - la) * 110540, (h[1] - lo) * 111320 * math.cos(math.radians(la)))
        near = sorted((h for h in hand if dist(h) <= h[2]), key=dist); rec = {}
        if th['theme'] != 'beaches': near = [h for h in near if ' beach:' not in h[3]]
        if th['theme'] != 'museums': near = [h for h in near if h[3] != 'Museum building']
        if near: rec['hand'] = near[0][3]
        key = p.get('map') or ''; d = load(key); a, o, kx2, ky2 = grid(d); x, z = (lo - o) * kx2 + d['W'] * d['tile'] / 2, (a - la) * ky2 + d['H'] * d['tile'] / 2; best = None
        for b in d['b']:
            g = b[5] if len(b) > 5 else None
            if not isinstance(g, list) or g[0] not in FORM.get(th['theme'], ()): continue
            v = b[0]; q = math.hypot(sum(v[0::2]) / (len(v) // 2) * d['tile'] - x, sum(v[1::2]) / (len(v) // 2) * d['tile'] - z)
            if q < max(60, p.get('r', 0)) and (not best or q < best[0]): best = (q, g[0])
        if best: rec['form'] = best[1]
        out[p['id']] = rec; k = 'hand' if near else 'form' if best else 'plain'; tally.setdefault(th['theme'], {}).setdefault(k, 0); tally[th['theme']][k] += 1
(D / 'status.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), 'utf8'); print(len(hand), 'hand-made spots;', len(out), 'places'); [print(k, v) for k, v in tally.items()]
print([(k, v['hand']) for k, v in out.items() if 'hand' in v])
