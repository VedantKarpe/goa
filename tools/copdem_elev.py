"""Ground heights from Copernicus GLO-30 (30 m, free for any use) instead of SRTM, in the format the map tools read.

    python tools/copdem_elev.py NAME SOUTH WEST NORTH EAST

Downloads the 1-degree Copernicus tiles the rectangle needs into data/copdem/ (once), samples them at their own
1 arc-second spacing, takes a 3 x 3 median (Copernicus is a surface model: the median takes most single roofs and tree
tops back down to the ground) and writes data/NAME.elev.json (rows south to north), keeping any old one as
NAME.srtm.elev.json. Elevation: Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH
2014-2018, provided under COPERNICUS by the European Union and ESA.
"""
import json, math, pathlib, subprocess, sys
import numpy as np, tifffile

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
name, s, w, n, e = sys.argv[1], *map(float, sys.argv[2:6])
(DATA / 'copdem').mkdir(exist_ok=True)
tiles = {}
def tile(la, lo):
    k = (math.floor(la), math.floor(lo))
    if k not in tiles:
        t = f'Copernicus_DSM_COG_10_N{k[0]:02d}_00_E{k[1]:03d}_00_DEM'
        f = DATA / 'copdem' / f'{t}.tif'
        if not f.exists():
            r = subprocess.run(['curl', '-s', '-f', '-o', str(f), f'https://copernicus-dem-30m.s3.amazonaws.com/{t}/{t}.tif'])
            if r.returncode: f.unlink(missing_ok=True)
        tiles[k] = tifffile.imread(f) if f.exists() else np.zeros((3601, 3601), np.float32)   # no tile: all sea
    return tiles[k], k
S = 1 / 3600
nx, ny = int(round((e - w) / S)) + 1, int(round((n - s) / S)) + 1
g = np.zeros((ny, nx), np.float32)
for j in range(ny):
    la = s + (n - s) * j / (ny - 1)
    for i in range(nx):
        lo = w + (e - w) * i / (nx - 1)
        a, (k0, k1) = tile(la, lo)
        r, c = (k0 + 1 - la) * 3600, (lo - k1) * 3600          # row 0 is the tile's north edge
        r0, c0 = min(a.shape[0] - 2, int(r)), min(a.shape[1] - 2, int(c)); tr, tc = r - r0, c - c0
        g[j, i] = (a[r0, c0] * (1 - tc) + a[r0, c0 + 1] * tc) * (1 - tr) + (a[r0 + 1, c0] * (1 - tc) + a[r0 + 1, c0 + 1] * tc) * tr
pad = np.pad(g, 1, mode='edge')
g = np.median(np.stack([pad[1 + dy:1 + dy + ny, 1 + dx:1 + dx + nx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]), axis=0)
g = np.maximum(g, 0)
out = DATA / f'{name}.elev.json'; old = DATA / f'{name}.srtm.elev.json'
if out.exists() and not old.exists(): out.rename(old)
out.write_text(json.dumps({'bbox': [s, n, w, e], 'nx': nx, 'ny': ny, 'elev': [round(float(v), 1) for v in g.ravel()], 'src': 'copernicus-glo30'}), encoding='utf-8')
print(f'{nx}x{ny} heights (max {g.max():.0f} m) -> {out.name}')
