"""Ground heights from CartoDEM v3 (ISRO / NRSC, Bhuvan; 30 m), in the same format as tools/copdem_elev.py, so a piece
can be built from either and the two compared.

    python tools/cartodem_elev.py NAME SOUTH WEST NORTH EAST [--out FILE]

Reads the GeoTIFF tiles saved by hand in data/cartodem/ (Bhuvan needs a sign-in, so they cannot be fetched here). Each
tile places itself from its own GeoTIFF tags, whatever its size or name. It samples at 1 arc-second, fills any gap
(no tile, or the tile's no-data value) from Copernicus (data/copdem/), takes the same 3 x 3 median as copdem_elev.py
(CartoDEM is also a surface model, from Cartosat-1 stereo images: trees and roofs are partly in it), and writes
data/NAME.elev.json (or --out). Elevation: CartoDEM v3 (c) NRSC/ISRO, from Bhuvan.
"""
import json, math, pathlib, sys
import numpy as np, tifffile

ROOT = pathlib.Path(__file__).resolve().parent.parent; DATA = ROOT / 'data'
args = [a for a in sys.argv[1:] if not a.startswith('--')]
name, s, w, n, e = args[0], *map(float, args[1:5])
out = pathlib.Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else DATA / f'{name}.elev.json'

class Tile:
    """One GeoTIFF: its heights and where they sit (top-left corner and the step of a pixel, in degrees)."""
    def __init__(self, f: pathlib.Path):
        with tifffile.TiffFile(f) as t:
            p = t.pages[0]; tags = p.tags
            self.a = p.asarray().astype(np.float32)
            if self.a.ndim > 2: self.a = self.a[..., 0]
            sc = tags['ModelPixelScaleTag'].value; tp = tags['ModelTiepointTag'].value
            self.dx, self.dy = sc[0], sc[1]
            self.x0, self.y0 = tp[3] - tp[0] * self.dx, tp[4] + tp[1] * self.dy       # lon, lat of pixel (0, 0)'s corner
            nd = tags.get('GDAL_NODATA'); self.nodata = float(nd.value.strip('\x00')) if nd else -32768.0
            geo = tags.get('GeoKeyDirectoryTag'); keys = geo.value if geo else ()
            self.point = 1025 in keys and keys[list(keys).index(1025) + 3] == 2 if geo else False   # RasterPixelIsPoint
        if self.point: self.x0 -= self.dx / 2; self.y0 += self.dy / 2
        self.h, self.w = self.a.shape
    def at(self, la: float, lo: float):
        c, r = (lo - self.x0) / self.dx - 0.5, (self.y0 - la) / self.dy - 0.5    # pixel centres
        if c < 0 or r < 0 or c > self.w - 1 or r > self.h - 1: return None
        c0, r0 = min(self.w - 2, int(c)), min(self.h - 2, int(r)); tc, tr = c - c0, r - r0
        q = self.a[r0:r0 + 2, c0:c0 + 2]
        if (q <= self.nodata + 1).any() or (q < -500).any(): return None
        return float((q[0, 0] * (1 - tc) + q[0, 1] * tc) * (1 - tr) + (q[1, 0] * (1 - tc) + q[1, 1] * tc) * tr)

tiles = [Tile(f) for f in sorted((DATA / 'cartodem').glob('*.tif*'))]
if not tiles: sys.exit('No CartoDEM tiles in data/cartodem/ (download them from Bhuvan first)')
cop = {}
def copernicus(la, lo):   # the gaps: Copernicus, as copdem_elev.py reads it (no tile there: sea)
    k = (math.floor(la), math.floor(lo))
    if k not in cop:
        f = DATA / 'copdem' / f'Copernicus_DSM_COG_10_N{k[0]:02d}_00_E{k[1]:03d}_00_DEM.tif'
        cop[k] = tifffile.imread(f) if f.exists() else None
    a = cop[k]
    if a is None: return 0.0
    r, c = (k[0] + 1 - la) * 3600, (lo - k[1]) * 3600
    return float(a[min(a.shape[0] - 1, int(r)), min(a.shape[1] - 1, int(c))])

S = 1 / 3600
nx, ny = int(round((e - w) / S)) + 1, int(round((n - s) / S)) + 1
g = np.zeros((ny, nx), np.float32); gaps = 0
for j in range(ny):
    la = s + (n - s) * j / (ny - 1)
    for i in range(nx):
        lo = w + (e - w) * i / (nx - 1)
        v = next((h for t in tiles if (h := t.at(la, lo)) is not None), None)
        if v is None: v = copernicus(la, lo); gaps += 1
        g[j, i] = v
pad = np.pad(g, 1, mode='edge')
g = np.median(np.stack([pad[1 + dy:1 + dy + ny, 1 + dx:1 + dx + nx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]), axis=0)
g = np.maximum(g, 0)
out.write_text(json.dumps({'bbox': [s, n, w, e], 'nx': nx, 'ny': ny, 'elev': [round(float(v), 1) for v in g.ravel()], 'src': 'cartodem-v3'}), encoding='utf-8')
print(f'{nx}x{ny} heights (max {g.max():.0f} m, {100 * gaps / (nx * ny):.1f}% filled from Copernicus) -> {out.name}')
