"""The map home's ground heights, from Copernicus GLO-30 (30 m, free for any use; the same tiles as copdem_elev.py).

    python tools/build_home_dem.py [COPDEM_DIR]      (default data/copdem; missing 1-degree tiles are downloaded there)

Writes, over the all-Goa picture's extent (web/public/data/goa/map.json):
  data/goa/relief.png   heights every 4 picture pixels (160 m), red*256+green = decimetres (0 is sea): the home's 3D sheet
  data/goa/relief-lo.png  every 8 picture pixels (320 m), grey 0-255 = 0-1040 m (4 m steps): for phones, a third the size
  data/goa/shade.jpg    hillshade every 2 picture pixels (80 m), from the 40 m heights: the light on the hills
  data/goa/dem/Z/X/Y.png  web-map terrain tiles (terrarium encoding, 256 px, zoom 6-12) for the MapLibre part of the home,
                        so its 3D terrain is ours, served with the game, and not a third party's
Copernicus is a surface model: a 3 x 3 median takes most single roofs and tree tops back down to the ground. Heights below
0 (sea, the odd hole) are 0. Elevation: Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space
GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
"""
import json, math, pathlib, subprocess, sys
import numpy as np, tifffile
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
G = ROOT / 'web' / 'public' / 'data' / 'goa'
CD = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data' / 'copdem'
CD.mkdir(parents=True, exist_ok=True)

idx = json.loads((G / 'index.json').read_text(encoding='utf-8'))
mp = json.loads((G / 'map.json').read_text(encoding='utf-8'))
W, H = idx[0]['W'], idx[0]['H']
home = next(p for p in idx if p['key'] == 'r0c0')
lat0, lon0 = home['centre']
dlon = (next(p for p in idx if p['r'] == 0 and p['c'] == 1)['centre'][1] - lon0) / W   # degrees a home tile
dlat = (lat0 - next(p for p in idx if p['r'] == -1 and p['c'] == 0)['centre'][0]) / H
X0, Y0, PX = mp['x0'], mp['y0'], mp['px']

# the picture's extent (lat, lon): heights outside it are not needed (and no tile outside it is fetched)
corners = [(lat0 - (y - H / 2) * dlat, lon0 + (x - W / 2) * dlon) for x in (X0, X0 + mp['w'] * PX) for y in (Y0, Y0 + mp['h'] * PX)]
S, N = min(c[0] for c in corners), max(c[0] for c in corners)
Wl, E = min(c[1] for c in corners), max(c[1] for c in corners)
tiles = {}
def tile(la, lo):
    if (la, lo) not in tiles:
        t = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'; f = CD / f'{t}.tif'
        if not f.exists():
            r = subprocess.run(['curl', '-s', '-f', '-o', str(f), f'https://copernicus-dem-30m.s3.amazonaws.com/{t}/{t}.tif'])
            if r.returncode: f.unlink(missing_ok=True)
        tiles[(la, lo)] = tifffile.imread(f).astype(np.float32) if f.exists() else None   # no tile: all sea
    return tiles[(la, lo)]

def sample(lat, lon):
    """Heights (m) at arrays of lat, lon: bilinear in the 1-degree tiles (row 0 is a tile's north edge)."""
    out = np.zeros(lat.shape, np.float32)
    inside = (lat >= S) & (lat <= N) & (lon >= Wl) & (lon <= E)
    fla, flo = np.floor(lat).astype(int), np.floor(lon).astype(int)
    for la, lo in set(zip(fla[inside].tolist(), flo[inside].tolist())):
        a = tile(la, lo)
        if a is None: continue
        m = inside & (fla == la) & (flo == lo); ny, nx = a.shape
        r = (la + 1 - lat[m]) * (ny - 1); c = (lon[m] - lo) * (nx - 1)
        r0 = np.clip(r.astype(int), 0, ny - 2); c0 = np.clip(c.astype(int), 0, nx - 2); tr, tc = r - r0, c - c0
        out[m] = (a[r0, c0] * (1 - tc) + a[r0, c0 + 1] * tc) * (1 - tr) + (a[r0 + 1, c0] * (1 - tc) + a[r0 + 1, c0 + 1] * tc) * tr
    return out

def median3(g):
    p = np.pad(g, 1, mode='edge'); ny, nx = g.shape
    return np.median(np.stack([p[1 + dy:1 + dy + ny, 1 + dx:1 + dx + nx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]), axis=0)

# ── the heights at every picture pixel (40 m) ──────────────────────────────────────────────────────────────────────
ii, jj = np.meshgrid(np.arange(mp['w'] + 1), np.arange(mp['h'] + 1))
tx, ty = X0 + ii * PX, Y0 + jj * PX
lat, lon = lat0 - (ty - H / 2) * dlat, lon0 + (tx - W / 2) * dlon
h40 = np.maximum(0, median3(sample(lat, lon)))
print('heights', h40.shape, 'max', int(h40.max()), 'm')

# relief.png: every 4 picture pixels, decimetres in red (high byte) and green (low byte)
RS = 4
hr = h40[::RS, ::RS]
v = np.clip(np.round(hr * 10), 0, 65535).astype(np.uint16)
rgb = np.zeros(hr.shape + (3,), np.uint8); rgb[..., 0] = v >> 8; rgb[..., 1] = v & 255
Image.fromarray(rgb, 'RGB').save(G / 'relief.png', optimize=True)
print('relief.png', hr.shape[::-1], (G / 'relief.png').stat().st_size // 1024, 'kB')
Image.fromarray(np.clip(np.round(h40[::RS * 2, ::RS * 2] / 1040 * 255), 0, 255).astype(np.uint8), 'L').save(G / 'relief-lo.png', optimize=True)   # (every 8 picture pixels, 320 m, plain grey 0-1040 m: a third the size, for phones)
print('relief-lo.png', (G / 'relief-lo.png').stat().st_size // 1024, 'kB')

# shade.jpg: hillshade at 80 m (the sun from the north-west, high), 128 = flat ground
m40 = PX * 20.0
gy, gx = np.gradient(h40 * 2.0, m40)          # (slopes doubled: the home draws hills taller than life)
nx_, ny_, nz_ = -gx, np.ones_like(gx), -gy   # x east, y up, z south (rows run south)
L = np.array([-0.45, 0.8, -0.35]); L /= np.linalg.norm(L)
lit = (nx_ * L[0] + ny_ * L[1] + nz_ * L[2]) / np.sqrt(nx_ ** 2 + ny_ ** 2 + nz_ ** 2)
flat = L[1]
sh = np.clip(128 + (lit - flat) * 330, 0, 255)
sh = sh[:-1, :-1].reshape(mp['h'] // 2, 2, mp['w'] // 2, 2).mean(axis=(1, 3)) if mp['w'] % 2 == 0 and mp['h'] % 2 == 0 else sh[::2, ::2]
Image.fromarray(sh.astype(np.uint8), 'L').save(G / 'shade.jpg', quality=82, optimize=True)
print('shade.jpg', sh.shape[::-1], (G / 'shade.jpg').stat().st_size // 1024, 'kB')

# ── terrain tiles for MapLibre ─────────────────────────────────────────────────────────────────────────────────────
def tx_of(lo, z): return (lo + 180) / 360 * 2 ** z
def ty_of(la, z): r = math.radians(la); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z
DEM = G / 'dem'; n = 0; size = 0
for z in range(6, 13):   # (zoom 6-7 are a few tiles: the terrain doesn't vanish when all of Goa is in view)
    for X in range(int(tx_of(Wl, z)), int(tx_of(E, z)) + 1):
        for Y in range(int(ty_of(N, z)), int(ty_of(S, z)) + 1):
            px = (np.arange(256) + 0.5) / 256
            lon_t = (X + px) / 2 ** z * 360 - 180
            lat_t = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (Y + px) / 2 ** z))))
            LO, LA = np.meshgrid(lon_t, lat_t)
            hh = sample(LA, LO)
            if z >= 11: hh = median3(hh)
            hh = np.maximum(0, hh)
            vv = hh + 32768.0
            t = np.zeros((256, 256, 3), np.uint8)
            t[..., 0] = np.floor(vv / 256); t[..., 1] = np.floor(vv) % 256; t[..., 2] = np.floor((vv - np.floor(vv)) * 256)
            f = DEM / str(z) / str(X) / f'{Y}.png'; f.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(t, 'RGB').save(f, optimize=True); n += 1; size += f.stat().st_size
print('dem tiles', n, size // 1024, 'kB', f'bounds [{Wl:.4f}, {S:.4f}, {E:.4f}, {N:.4f}]')
(DEM / 'bounds.json').write_text(json.dumps({'bounds': [round(Wl, 5), round(S, 5), round(E, 5), round(N, 5)], 'minzoom': 6, 'maxzoom': 12}), encoding='utf-8')
