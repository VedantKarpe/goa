"""Real building heights for every piece of Goa, from Google's Open Buildings 2.5D Temporal dataset (2023; CC BY 4.0;
https://sites.research.google/gr/open-buildings/temporal). For each building in a piece's map file, the measured heights
under its own outline are read (the 3.5 m level of the 0.5 m rasters; the data's own detail is about 4 m), the roof's
height taken as a high percentile of them, and the building's storeys set from it (STOREY m each, as the game draws
them). Buildings with no measurement keep what they had. The piece files are patched in place (they are in git).

Also, with a Sentinel-2 mosaic (tools/sat_mosaic.py), each building of 150 m2 or more gets its roof as seen from space:
'tile' (red Mangalore tiles), 'flat' (grey or white concrete) or 'tarp' (a blue monsoon tarpaulin), where it is clear.
Each building record then reads [outline, storeys, kind, area, guessed, civic record, height m | null, roof | null].

usage: python tools/building_heights.py web/public/data goa_tiles.json [mosaic.jpg] [--dry]
goa_tiles.json: [[gs://... url, x0, y1], ...] the tiles over Goa (from the bucket's v1/manifests/*_EPSG_32643_2023_06_30.json)
"""
import json, sys, os, time
import numpy as np, rasterio
from matplotlib.path import Path
from pyproj import Transformer

T, STOREY, LEVEL = 20.0, 3.4, 3571          # tile metres; metres a storey as drawn; overview size read (3.5 m pixels)
data_dir, tiles_path = sys.argv[1], sys.argv[2]
dry = '--dry' in sys.argv
mosaic = next((a for a in sys.argv[3:] if a.endswith('.jpg')), None)
tiles = [(u.replace('gs://', 'https://storage.googleapis.com/'), x0, y1) for u, x0, y1 in json.load(open(tiles_path))]
TS = 12500.0
tr = Transformer.from_crs('EPSG:4326', 'EPSG:32643', always_xy=True)

pieces = [('r0c0', os.path.join(data_dir, 'panjim.json'))] + [(f[:-5], os.path.join(data_dir, 'goa', f)) for f in sorted(os.listdir(os.path.join(data_dir, 'goa'))) if f.startswith('r') and f.endswith('.json')]
docs, jobs = {}, {}            # jobs: tile index -> [(piece key, building index, utm polygon)]
for key, path in pieces:
    d = json.load(open(path, encoding='utf-8')); docs[key] = (path, d)
    clat, clon = d['centre']; W, H = d['W'], d['H']
    kx = 111320 * np.cos(np.radians(d.get('kxLat', clat))); ky = 110540
    for bi, b in enumerate(d['b']):
        f = np.asarray(b[0], dtype=np.float64).reshape(-1, 2) * T
        lon = clon + (f[:, 0] - W * T / 2) / kx; lat = clat - (f[:, 1] - H * T / 2) / ky
        ux, uy = tr.transform(lon, lat)
        cx, cy = float(np.mean(ux)), float(np.mean(uy))
        # the first tile that holds the whole building (tiles of neighbouring cells overlap)
        for ti, (u, x0, y1) in enumerate(tiles):
            if ux.min() > x0 + 2 and ux.max() < x0 + TS - 2 and uy.max() < y1 - 2 and uy.min() > y1 - TS + 2:
                jobs.setdefault(ti, []).append((key, bi, np.stack([ux, uy], 1))); break
print(sum(len(v) for v in jobs.values()), 'buildings in', len(jobs), 'tiles', flush=True)

res = (TS / LEVEL)
stats = {'measured': 0, 'none': 0, 'changed': 0}
hist = {}
t0 = time.time()
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MULTIRANGE='YES', GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES'):
    for n, (ti, blist) in enumerate(sorted(jobs.items())):
        u, x0, y1 = tiles[ti]
        for attempt in range(3):
            try:
                with rasterio.open(u) as s: a = s.read(2, out_shape=(LEVEL, LEVEL))
                break
            except Exception as e:
                print('retry', u, e, flush=True); time.sleep(3)
        else:
            continue
        a = np.where(a < 0, 0, a)
        for key, bi, poly in blist:
            px = (poly[:, 0] - x0) / res; py = (y1 - poly[:, 1]) / res
            i0, i1 = max(0, int(px.min())), min(LEVEL - 1, int(np.ceil(px.max())))
            j0, j1 = max(0, int(py.min())), min(LEVEL - 1, int(np.ceil(py.max())))
            sub = a[j0:j1 + 1, i0:i1 + 1]
            jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
            inside = Path(np.stack([px, py], 1)).contains_points(np.stack([ii.ravel() + 0.5, jj.ravel() + 0.5], 1)).reshape(sub.shape)
            if not inside.any():   # smaller than a pixel: the pixel under its middle
                inside = np.zeros_like(sub, dtype=bool); inside[min(sub.shape[0] - 1, int(py.mean()) - j0), min(sub.shape[1] - 1, int(px.mean()) - i0)] = True
            v = sub[inside]; v = v[v > 0.5]
            path, d = docs[key]; b = d['b'][bi]
            if v.size == 0: stats['none'] += 1; continue
            h = float(np.percentile(v, 80))
            st = int(max(1, min(45, round(h / STOREY))))
            stats['measured'] += 1; hist[st] = hist.get(st, 0) + 1
            if st != b[1]: stats['changed'] += 1
            b[1] = st
            while len(b) < 7: b.append(None)
            if b[4]: b[4] = 0              # measured, not guessed
            b[6] = round(h, 1)             # the measured height, metres (the game draws this, whatever its size)
        print(f'{n + 1}/{len(jobs)} tiles, {time.time() - t0:.0f}s', flush=True)

print(stats); print('storeys', sorted(hist.items()))

# the roofs, from the satellite (10 m a pixel: only buildings of 150 m2 or more, and only where the colour is clear)
if mosaic:
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    meta = json.load(open(mosaic + '.json'))
    img = np.asarray(Image.open(mosaic).convert('RGB')).astype(np.float32); MH, MW = img.shape[:2]
    roofs = {'tile': 0, 'flat': 0, 'tarp': 0, 'unclear': 0}
    for key, (path, d) in docs.items():
        clat, clon = d['centre']; W, H = d['W'], d['H']
        kx = 111320 * np.cos(np.radians(d.get('kxLat', clat))); ky = 110540
        for b in d['b']:
            if (b[3] or 0) < 150: continue
            f = np.asarray(b[0], dtype=np.float64).reshape(-1, 2) * T
            lon = clon + (f[:, 0] - W * T / 2) / kx; lat = clat - (f[:, 1] - H * T / 2) / ky
            ux, uy = tr.transform(lon, lat)
            px = (ux - meta['x0']) / 10 - 0.5; py = (meta['y1'] - uy) / 10 - 0.5
            i0, i1 = max(0, int(np.floor(px.min()))), min(MW - 1, int(np.ceil(px.max())))
            j0, j1 = max(0, int(np.floor(py.min()))), min(MH - 1, int(np.ceil(py.max())))
            if i0 > i1 or j0 > j1: continue          # past the picture's edge
            jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
            inside = Path(np.stack([px, py], 1)).contains_points(np.stack([ii.ravel(), jj.ravel()], 1)).reshape(jj.shape)
            if not inside.any(): continue
            c = img[j0:j1 + 1, i0:i1 + 1][inside].mean(0); r, g, bb = c; lum = (r + g + bb) / 3
            if g > r * 1.02 and g > bb * 1.1: roof = None                     # trees over it: can't tell
            elif r > g * 1.22 and r > bb * 1.3 and r > 70: roof = 'tile'
            elif bb > r * 1.12 and bb > g * 1.02: roof = 'tarp'
            elif lum > 95 and max(r, g, bb) - min(r, g, bb) < 28: roof = 'flat'
            else: roof = None
            while len(b) < 8: b.append(None)
            b[7] = roof; roofs[roof or 'unclear'] += 1
    print('roofs', roofs)
if not dry:
    for key, (path, d) in docs.items():
        with open(path, 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print('written')
