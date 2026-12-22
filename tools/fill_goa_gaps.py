"""Fill the empty grid cells of the all-Goa pictures from real data, and write the relief for the map home.

    python tools/fill_goa_gaps.py      # after build_goa_map.py and goa_sat.py

map.jpg and sat.jpg are drawn piece by piece, so the grid cells with no piece (the open sea west of the coast and below
Colva, the land past Goa's border in the north-east and south-east) were left black. They are painted here from the
elevation grid already used for the far horizon (web/public/data/horizon.json, Copernicus DEM / SRTM): height 0 is sea,
the rest is land coloured by its height. Land outside Goa is drawn in plain colours by height, a little muted, so Goa stands out.
Nothing is invented: no roads, houses or water bodies are drawn in those cells, only sea and bare relief.

(The map home's relief.png is now written by tools/build_home_dem.py, from Copernicus 30 m.) Formerly: the heights over the whole picture's extent (8 picture pixels = 320 m a pixel), grey
0-255 = 0-1040 m, for the gently 3D map home (web/src/home/).
"""
import json, math, pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'web' / 'public' / 'data'
G = D / 'goa'
idx = json.loads((G / 'index.json').read_text(encoding='utf-8'))
mp = json.loads((G / 'map.json').read_text(encoding='utf-8'))
dem = json.loads((D / 'horizon.json').read_text(encoding='utf-8'))
W, H = idx[0]['W'], idx[0]['H']
home = next(p for p in idx if p['key'] == 'r0c0')
lat0, lon0 = home['centre']
nb = {(p['r'], p['c']): p for p in idx}
# degrees a home tile, from the grid of piece centres
dlon = (next(p for p in idx if p['r'] == 0 and p['c'] == 1)['centre'][1] - lon0) / W
dlat = (lat0 - next(p for p in idx if p['r'] == -1 and p['c'] == 0)['centre'][0]) / H
X0, Y0, PX = mp['x0'], mp['y0'], mp['px']
nx, ny, hs = dem['nx'], dem['ny'], dem['h']
dlo, dla = (dem['e'] - dem['w']) / (nx - 1), (dem['n'] - dem['s']) / (ny - 1)


def height(lat, lon):
    fi, fj = (lon - dem['w']) / dlo, (lat - dem['s']) / dla
    i, j = int(math.floor(fi)), int(math.floor(fj))
    if i < 0 or j < 0 or i >= nx - 1 or j >= ny - 1: return 0.0
    a, b = fi - i, fj - j
    h = lambda ii, jj: hs[jj * nx + ii]
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b


def latlon(tx, ty):   # home tiles -> lat, lon
    return lat0 - (ty - H / 2) * dlat, lon0 + (tx - W / 2) * dlon


def cell(tx, ty):     # home tiles -> (r, c)
    return -math.floor(ty / H), math.floor(tx / W)


SEA = (43, 106, 138)
LAND = [(0, (92, 122, 64)), (80, (74, 114, 60)), (300, (61, 107, 56)), (700, (55, 96, 52)), (1100, (70, 92, 60))]
MUTE = 0.2


def land_rgb(h):
    for (h0, c0), (h1, c1) in zip(LAND, LAND[1:]):
        if h <= h1:
            t = max(0.0, (h - h0) / (h1 - h0))
            return tuple(c0[k] + (c1[k] - c0[k]) * t for k in range(3))
    return LAND[-1][1]


def fill(img, sea_rgb, land_fn, name, holes=False):
    px = img.load(); n = 0
    for py in range(img.height):
        for qx in range(img.width):
            tx, ty = X0 + qx * PX + PX / 2, Y0 + py * PX + PX / 2
            if cell(tx, ty) in nb and not (holes and sum(px[qx, py]) < 24): continue
            lat, lon = latlon(tx, ty); h = height(lat, lon)
            if h < 0.5: px[qx, py] = sea_rgb
            else:
                # plain colour by height: the map home lights the real relief itself, and the pieces' pictures have no
                # shading baked in either (shaded, these cells stood out as boxes)
                px[qx, py] = tuple(int(max(0, min(255, v))) for v in land_fn(h, 1.0))
            n += 1
    print(name, n, 'pixels filled')


def muted(rgb, shade):
    g = sum(rgb) / 3
    return [(rgb[k] * (1 - MUTE) + g * MUTE) * shade for k in range(3)]


m = Image.open(G / 'map.jpg').convert('RGB')
fill(m, SEA, lambda h, s: muted(land_rgb(h), s), 'map.jpg')
m.save(G / 'map.jpg', quality=82, optimize=True)

# the satellite picture: its own sea and land colours, taken from pieces next to the gaps (open sea off Vasco and Colva,
# forest in the east); and any pixel the satellite pictures never covered (black, in the east) is filled too
sat = Image.open(G / 'sat.jpg').convert('RGB')
ref = Image.open(G / 'map.jpg').convert('RGB')
sp, rp = sat.load(), ref.load()
sea, land = [0, 0, 0, 0], [0, 0, 0, 0]
for py in range(0, sat.height, 4):
    for qx in range(0, sat.width, 4):
        tx, ty = X0 + qx * PX, Y0 + py * PX
        if cell(tx, ty) not in ((-1, 0), (-2, 0), (-3, 1), (-1, 3), (-2, 3)): continue
        c = sp[qx, py]
        if sum(c) < 30: continue
        acc = sea if rp[qx, py] == SEA or sum(abs(rp[qx, py][k] - SEA[k]) for k in range(3)) < 12 else land
        for k in range(3): acc[k] += c[k]
        acc[3] += 1
SEA_S = tuple(int(sea[k] / max(1, sea[3])) for k in range(3))
LAND_S = [land[k] / max(1, land[3]) for k in range(3)]
print('sat sea', SEA_S, 'land', [round(v) for v in LAND_S])
fill(sat, SEA_S, lambda h, s: muted([LAND_S[k] * (1.05 - min(h, 900) / 3000) for k in range(3)], s), 'sat.jpg', holes=True)
sat.save(G / 'sat.jpg', quality=80, optimize=True)

# (the map home's relief and hillshade come from Copernicus 30 m: tools/build_home_dem.py)

# small copies for the map home's first seconds (the full pictures follow): a third of the size each way
for f in ('map', 'sat'):
    im = Image.open(G / f'{f}.jpg'); lo = im.resize((im.width // 3, im.height // 3), Image.LANCZOS)
    lo.save(G / f'{f}-lo.jpg', quality=72, optimize=True)
    print(f'{f}-lo.jpg', lo.size, (G / f'{f}-lo.jpg').stat().st_size // 1024, 'kB')
