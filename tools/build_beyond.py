"""The land past Goa's border on the map home: the neighbours, dark and with their names (web/src/home/relief.ts and mlmap.ts lay it over the two maps).

    python tools/build_beyond.py

The real hills of Maharashtra and Karnataka (Copernicus GLO-30, data/copdem: the tiles are there already), without their
colours: dark, with fine height lines, as on a chart nobody has filled in. It starts at Goa's own border (tools/goa_talukas.json)
with a soft, uneven edge, is clear over Goa and the sea, and runs out into one plain colour.
Writes web/public/data/goa/beyond.webp (and beyond-lo.webp for phones), over X0..X1 by Z0..Z1 km on the home's picture."""
import json, pathlib, numpy as np, tifffile
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
ROOT = pathlib.Path(__file__).resolve().parent.parent; G = ROOT / 'web/public/data/goa'
X0, X1, Z0, Z1, KM = -40, 150, -70, 170, 0.1                         # km on the picture, km a pixel
PLAIN = np.array([30, 43, 56.])                                      # (relief.ts and mlmap.ts fill the rest with the same)
idx = json.loads((G / 'index.json').read_text('utf8')); mp = json.loads((G / 'map.json').read_text('utf8'))
at = {p['key']: p for p in idx}; h = at['r0c0']; W, H = h['W'], h['H']; la0, lo0 = h['centre']
dlon = (at['r0c1']['centre'][1] - lo0) / W; dlat = (la0 - at['r-1c0']['centre'][0]) / H
lat = lambda z: la0 - (z * 50 + mp['y0'] - H / 2) * dlat
lon = lambda x: lo0 + (x * 50 + mp['x0'] - W / 2) * dlon
w, hh = round((X1 - X0) / KM), round((Z1 - Z0) / KM); xs = X0 + (np.arange(w) + .5) * KM; zs = Z0 + (np.arange(hh) + .5) * KM
m = lambda a: np.log(np.tan(np.pi / 4 + np.radians(a) / 2)); mt, mb = m(lat(Z0)), m(lat(Z1)); my = mt + (np.arange(hh) + .5) / hh * (mb - mt)   # rows as a web map spaces them
LA = np.degrees(2 * np.arctan(np.exp(my)) - np.pi / 2); zs = Z0 + (LA - lat(Z0)) / (lat(Z1) - lat(Z0)) * (Z1 - Z0); row = lambda z: (m(lat(z)) - mt) / (mb - mt) * hh
print('bend', (row(50.) / hh - 0.5) * 4)                             # (relief.ts: how far the rows are from evenly spaced)
LO = lon(xs); dem = np.zeros((hh, w), np.float32); have = np.zeros((hh, w), bool)
for f in (ROOT / 'data/copdem').glob('*.tif'):
    n, e = int(f.name.split('_N')[1][:2]), int(f.name.split('_E')[1][:3]); a = nd.uniform_filter(tifffile.imread(f).astype(np.float32), 3)
    r, c = np.where((LA >= n) & (LA < n + 1))[0], np.where((LO >= e) & (LO < e + 1))[0]
    if not len(r) or not len(c): continue
    rr = np.clip(((n + 1 - LA[r]) * a.shape[0]).astype(int), 0, a.shape[0] - 1); cc = np.clip(((LO[c] - e) * a.shape[1]).astype(int), 0, a.shape[1] - 1)
    dem[np.ix_(r, c)] = a[np.ix_(rr, cc)]; have[np.ix_(r, c)] = True
# land: the sea is the flat 0 joined to the west (rivers stay land)
flat = nd.binary_opening(dem < 0.6, iterations=3) | ((dem < 0.6) & (xs[None] < 5)); lab, _ = nd.label(flat); sea = lab == lab[hh // 2, 5]; assert lab[hh // 2, 5]
land = nd.gaussian_filter((~sea).astype(np.float32), 0.8)
# Goa itself, out of the talukas
im = Image.new('L', (w, hh)); d = ImageDraw.Draw(im); tal = json.loads((ROOT / 'tools/goa_talukas.json').read_text('utf8'))
def rings(o):
    if isinstance(o, dict): o = list(o.values())
    if isinstance(o, list):
        if len(o) > 3 and all(isinstance(p, list) and len(p) == 2 and all(isinstance(v, (int, float)) for v in p) for p in o): yield o
        else:
            for v in o: yield from rings(v)
n = 0
for ring in rings(tal):
    if ring[0][0] > 50: ring = [(b, a) for a, b in ring]
    d.polygon([((((b - lo0) / dlon + W / 2 - mp['x0']) / 50 - X0) / KM, row(((la0 - a) / dlat + H / 2 - mp['y0']) / 50)) for a, b in ring], fill=255); n += 1
goa = nd.binary_fill_holes(nd.binary_closing(np.asarray(im) > 0, iterations=30))      # (with its river mouths)
isl, _ = nd.label(~sea); big = np.bincount(isl.ravel()); big[0] = 0; small = (~sea) & (isl != big.argmax()); goa |= nd.binary_dilation(small, iterations=5) & (nd.distance_transform_edt(~goa) * KM < 12)   # and its islands
print(n, 'rings; Goa', round(goa.sum() * KM * KM), 'km2')
out = nd.distance_transform_edt(~goa) * KM - nd.distance_transform_edt(goa) * KM      # km past the border
rng = np.random.default_rng(3); noise = sum(nd.zoom(rng.standard_normal((hh // s + 2, w // s + 2)), s, order=1)[:hh, :w] * q for s, q in ((40, .5), (16, .3), (6, .2)))
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
alpha = ss(0.2, 3, out + noise * 1.1) * land
# the light on the hills, height by height, and lines every 100 m
s = nd.gaussian_filter(dem, 1.6); gy, gx = np.gradient(s, KM * 1000); lit = np.clip((-gx * -.62 - gy * -.62) * 3.2 * -1, -1, 1)
wide = nd.gaussian_filter(dem, 3); q = wide / 100; g = np.hypot(*np.gradient(q)); line = np.clip(1.1 - np.abs(q - np.round(q)) / np.maximum(g, 1e-4), 0, 1) * (np.round(q) >= 1) * np.clip((0.55 - g) / 0.3, 0, 1)
base = PLAIN[None, None] * (1 + 0.62 * lit[..., None]) + np.array([10, 13, 15.]) * np.clip(dem / 900, 0, 1)[..., None]
col = base + np.array([64, 86, 98.]) * (line * 0.5)[..., None]
# running out into the plain colour (and where there are no heights)
X, Z = np.meshgrid(xs, zs); rim = np.minimum.reduce([(X1 - X), (Z - Z0), (Z1 - Z)]); hold = nd.gaussian_filter(have.astype(np.float32), 12)
k = (ss(2, 45, rim) * np.clip(hold * 2 - 1, 0, 1))[..., None]; col = PLAIN * (1 - k) + col * k
# the lettering, wide apart as on an old chart
f = ImageFont.truetype('georgia.ttf', 46); ink = Image.new('L', (w, hh)); d = ImageDraw.Draw(ink)
for word, x, z, turn in (('MAHARASHTRA', 41, -10, 0), ('KARNATAKA', 107, 50, -82), ('KARNATAKA', 96, 113, 0)):   # (the two meet at Goa's north-east corner, about 72, 3)
    t = Image.new('L', (640, 80)); q = ImageDraw.Draw(t); px = 10
    for ch in word: q.text((px, 10), ch, font=f, fill=255); px += q.textlength(ch, font=f) + 17
    t = t.crop((0, 0, int(px), 80)).rotate(turn, expand=True, resample=Image.BICUBIC); ink.paste(t, (int((x - X0) / KM - t.width / 2), int(row(z) - t.height / 2)), t)
col = col + (np.array([150, 172, 182.]) - col) * (np.asarray(ink) / 255 * 0.62)[..., None]
img = Image.fromarray(np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')
for name, kk, ql in (('beyond', 1, 60), ('beyond-lo', 0.54, 55)):
    i = img.resize((round(w * kk), round(hh * kk)), Image.LANCZOS) if kk != 1 else img; f = G / f'{name}.webp'; i.save(f, quality=ql, method=6, alpha_quality=80); print(name, i.size, f.stat().st_size)
