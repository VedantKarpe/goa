"""Sentinel-2 L2A true colour (TCI, 10 m) of Goa, 7 Feb 2026, four MGRS tiles -> one mosaic in UTM 43N.
Reads only the windows over Goa from the cloud-optimised GeoTIFFs (Earth Search / AWS open data).
Contains modified Copernicus Sentinel data 2026."""
import json, sys, numpy as np, rasterio
from rasterio.windows import from_bounds
from pyproj import Transformer
from PIL import Image

items = json.load(open(sys.argv[1]))
out = sys.argv[2]
want = [it for it in items if '_20260207_' in it['id']]
tr = Transformer.from_crs('EPSG:4326', 'EPSG:32643', always_xy=True)
xs, ys = zip(*[tr.transform(lo, la) for lo, la in [(73.65, 14.86), (74.36, 14.86), (73.65, 15.84), (74.36, 15.84)]])
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
x0, y1 = np.floor(x0 / 10) * 10, np.ceil(y1 / 10) * 10
W, H = int((x1 - x0) / 10) + 1, int((y1 - y0) / 10) + 1
print('mosaic', W, H, x0, y1)
mos = np.zeros((H, W, 3), np.uint8)
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES', GDAL_HTTP_MULTIRANGE='YES', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
    for it in want:
        href = it['assets']['visual']['href']
        with rasterio.open(href) as src:
            b = src.bounds
            ix0, iy1, ix1, iy0 = max(b.left, x0), min(b.top, y1), min(b.right, x1), max(b.bottom, y0)
            if ix0 >= ix1 or iy0 >= iy1: continue
            win = from_bounds(ix0, iy0, ix1, iy1, src.transform).round_offsets().round_lengths()
            a = src.read(window=win)            # (3, h, w)
            a = np.transpose(a, (1, 2, 0))
            ox, oy = int(round((ix0 - x0) / 10)), int(round((y1 - iy1) / 10))
            h, w = a.shape[:2]; h = min(h, H - oy); w = min(w, W - ox)
            dst = mos[oy:oy + h, ox:ox + w]; srcv = a[:h, :w]
            empty = dst.sum(axis=2) == 0
            dst[empty] = srcv[empty]
            print(it['id'], a.shape, 'filled', int(empty.sum()))
Image.fromarray(mos).save(out, quality=92)
json.dump({'x0': x0, 'y1': y1, 'res': 10, 'W': W, 'H': H, 'crs': 'EPSG:32643'}, open(out + '.json', 'w'))
print('saved')
