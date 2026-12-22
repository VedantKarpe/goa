"""Where the sea is, for the ripples and surf on the map home (web/src/home/sea.ts).
Reads the home's own picture (web/public/data/goa/map.jpg, 94.8 x 102.4 km) and, past it, the real coast (the heights in
data/copdem, as build_beyond.py does); writes sea.webp over BOX (sea.ts has the same): red = how far out
from the shore (the square root of it: 0 at the shore, 255 at 16 km or more), green = sea or not. Rivers and lakes are left out.
And waves.webp: a patch of wind-blown sea that repeats without a seam (waves of many lengths, most of them running with the
wind), red and green = how it slopes east and south, blue = its height."""
import json, pathlib, numpy as np, os, tifffile
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
G = os.path.join(os.path.dirname(__file__), '../web/public/data/goa/'); W, H = 948, 1024          # 100 m a pixel
a = np.asarray(Image.open(G + 'map.jpg').convert('RGB').resize((W, H), Image.BOX)).astype(int)
wet = a[..., 2] > a[..., 1] + 12
lab, _ = nd.label(nd.binary_opening(wet, nd.generate_binary_structure(2, 1), iterations=7)); keep = lab == lab[H // 2, 5]; assert lab[H // 2, 5]
sea = nd.binary_fill_holes(nd.binary_dilation(keep, iterations=7) & wet) & wet
# past the picture: the flat 0 of the heights, joined to the open sea
BOX = (-40, 96, -70, 170); KM = 0.125; w, h = round((BOX[1] - BOX[0]) / KM), round((BOX[3] - BOX[2]) / KM)
X, Z = BOX[0] + (np.arange(w) + .5) * KM, BOX[2] + (np.arange(h) + .5) * KM
mp = json.load(open(G + 'map.json')); at = {p['key']: p for p in json.load(open(G + 'index.json', encoding='utf8'))}; o0 = at['r0c0']; tw, th = o0['W'], o0['H']; la0, lo0 = o0['centre']
LA = la0 - (Z * 50 + mp['y0'] - th / 2) * (la0 - at['r-1c0']['centre'][0]) / th; LO = lo0 + (X * 50 + mp['x0'] - tw / 2) * (at['r0c1']['centre'][1] - lo0) / tw
dem = np.zeros((h, w), np.float32)
for f in pathlib.Path(os.path.dirname(__file__), '../data/copdem').glob('*.tif'):
    n, e = int(f.name.split('_N')[1][:2]), int(f.name.split('_E')[1][:3]); r, c = np.where((LA >= n) & (LA < n + 1))[0], np.where((LO >= e) & (LO < e + 1))[0]
    if len(r) and len(c): t = nd.uniform_filter(tifffile.imread(f).astype(np.float32), 3); dem[np.ix_(r, c)] = t[np.ix_(np.clip(((n + 1 - LA[r]) * t.shape[0]).astype(int), 0, t.shape[0] - 1), np.clip(((LO[c] - e) * t.shape[1]).astype(int), 0, t.shape[1] - 1))]
big = nd.binary_opening(dem < 0.6, iterations=3) | ((dem < 0.6) & (X[None] < 5)); lab, _ = nd.label(big); big = lab == lab[h // 2, 5]; assert big[h // 2, 5]
inx, inz = (X > 0) & (X < 94.8), (Z > 0) & (Z < 102.4); big[np.ix_(inz, inx)] = sea[np.ix_(np.clip((Z[inz] * 10).astype(int), 0, H - 1), np.clip((X[inx] * 10).astype(int), 0, W - 1))]
far = nd.distance_transform_edt(np.pad(big, 80, mode='edge'))[80:-80, 80:-80] * KM
o = np.zeros((h, w, 3), np.uint8); o[..., 0] = np.sqrt(np.clip(far / 16, 0, 1)) * 255; o[..., 1] = nd.gaussian_filter(big * 255., 0.7)
Image.fromarray(o).save(G + 'sea.webp', quality=88, method=6); print('sea %.0f%%' % (big.mean() * 100), o.shape, os.path.getsize(G + 'sea.webp'), 'bytes')

N = 256; rng = np.random.default_rng(4); f = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(f, f); k = np.hypot(kx, ky); k[0, 0] = 1
way = np.abs(kx * 0.95 + ky * 0.31) / k                                  # waves from the west-south-west, some across
amp = np.exp(-(9 / k) ** 2) * k ** -2.4 * (0.12 + way ** 3) * (k < 70); amp[0, 0] = 0
spec = np.fft.fft2(rng.standard_normal((N, N))) * amp; h, sx, sy = (np.real(np.fft.ifft2(q)) for q in (spec, spec * 1j * kx, spec * 1j * ky))
s = max(sx.std(), sy.std()); enc = lambda v, d: np.clip(127.5 + v / d * 127.5, 0, 255).astype(np.uint8)
Image.fromarray(np.dstack([enc(sx, s * 3.2), enc(sy, s * 3.2), enc(h, h.std() * 3)])).save(G + 'waves.webp', quality=90, method=6); print(os.path.getsize(G + 'waves.webp'), 'bytes')
