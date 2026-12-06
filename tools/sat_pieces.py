"""Cut the Goa Sentinel-2 mosaic into one ground-colour image per game piece (10 m a pixel), in each piece's own
map projection (x = (lon - clon) * kx + W*T/2, z = (clat - lat) * ky + H*T/2). Usage: mosaic.jpg data_dir out_dir"""
import json, sys, os, numpy as np
from PIL import Image
from pyproj import Transformer

Image.MAX_IMAGE_PIXELS = None
mos_path, data_dir, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
meta = json.load(open(mos_path + '.json'))
mos = np.asarray(Image.open(mos_path).convert('RGB')).astype(np.float32)
MH, MW = mos.shape[:2]
tr = Transformer.from_crs('EPSG:4326', 'EPSG:32643', always_xy=True)
T, RES = 20.0, 10.0
os.makedirs(out_dir, exist_ok=True)

files = [('r0c0', os.path.join(data_dir, 'panjim.json'))] + [(f[:-5], os.path.join(data_dir, 'goa', f)) for f in sorted(os.listdir(os.path.join(data_dir, 'goa'))) if f.startswith('r') and f.endswith('.json')]
for key, path in files:
    d = json.load(open(path, encoding='utf-8'))
    clat, clon = d['centre']; W, H = d['W'], d['H']
    kx = 111320 * np.cos(np.radians(d.get('kxLat', clat))); ky = 110540
    nx, nz = int(W * T / RES), int(H * T / RES)
    xs = (np.arange(nx) + 0.5) * RES; zs = (np.arange(nz) + 0.5) * RES
    X, Z = np.meshgrid(xs, zs)
    lon = clon + (X - W * T / 2) / kx; lat = clat - (Z - H * T / 2) / ky
    ux, uy = tr.transform(lon, lat)
    fx = (ux - meta['x0']) / RES - 0.5; fy = (meta['y1'] - uy) / RES - 0.5
    x0 = np.clip(np.floor(fx).astype(int), 0, MW - 2); y0 = np.clip(np.floor(fy).astype(int), 0, MH - 2)
    u = np.clip(fx - x0, 0, 1)[..., None]; v = np.clip(fy - y0, 0, 1)[..., None]
    c = (mos[y0, x0] * (1 - u) + mos[y0, x0 + 1] * u) * (1 - v) + (mos[y0 + 1, x0] * (1 - u) + mos[y0 + 1, x0 + 1] * u) * v
    Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(os.path.join(out_dir, key + '.jpg'), quality=82, optimize=True)
    print(key, nx, nz, os.path.getsize(os.path.join(out_dir, key + '.jpg')) // 1024, 'KB')
