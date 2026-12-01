"""The land and sea far around the map, for the game's horizon: Goa, the Arabian Sea and the Western Ghats, from the
Copernicus heights, on a coarse grid.

    python tools/build_horizon.py

Downloads the 1-degree Copernicus tiles it needs into data/copdem/ (once; a tile that is all sea has none) and writes
web/public/data/horizon.json: {s, w, n, e, nx, ny, h} with h the heights (metres, rows south to north) on a grid of
STEP degrees, each the highest point of its cell's middle (so hills keep their shape), 0 over the sea.
Elevation: Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under
COPERNICUS by the European Union and ESA.
"""
import json, math, pathlib, subprocess
import numpy as np, tifffile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'; (DATA / 'copdem').mkdir(exist_ok=True)
S, W, N, E, STEP = 14.55, 72.95, 16.35, 74.99, 0.0055   # about 600 m

tiles = {}
def tile(la, lo):
    if (la, lo) in tiles: return tiles[(la, lo)]
    t = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'; f = DATA / 'copdem' / f'{t}.tif'
    if not f.exists():
        r = subprocess.run(['curl', '-s', '-f', '-o', str(f), f'https://copernicus-dem-30m.s3.amazonaws.com/{t}/{t}.tif'])
        if r.returncode: f.unlink(missing_ok=True); tiles[(la, lo)] = None; return None
        print('downloaded', f.name)
    a = tifffile.imread(f).astype(np.float32); tiles[(la, lo)] = a; return a

nx, ny = int(round((E - W) / STEP)) + 1, int(round((N - S) / STEP)) + 1
h = np.zeros((ny, nx), np.float32)
for j in range(ny):
    la = S + j * STEP
    for i in range(nx):
        lo = W + i * STEP
        t = tile(math.floor(la), math.floor(lo))
        if t is None: continue
        rows, cols = t.shape
        # the cell's middle third, in the tile's pixels (row 0 is the tile's north edge)
        fy, fx = (math.floor(la) + 1 - la) * (rows - 1), (lo - math.floor(lo)) * (cols - 1)
        r = max(1, int(STEP / 3 * (rows - 1))); c = max(1, int(STEP / 3 * (cols - 1)))
        y0, y1, x0, x1 = max(0, int(fy) - r), min(rows, int(fy) + r + 1), max(0, int(fx) - c), min(cols, int(fx) + c + 1)
        block = t[y0:y1, x0:x1]
        # sea where most of the cell is sea (Copernicus has small bumps over the water, which read as beaches)
        h[j, i] = 0.0 if not block.size or (block <= 1.5).mean() > 0.35 else float(np.percentile(block, 85))
h = np.clip(h, 0, None)
out = ROOT / 'web' / 'public' / 'data' / 'horizon.json'
out.write_text(json.dumps({'s': S, 'w': W, 'n': N, 'e': E, 'nx': nx, 'ny': ny, 'h': [int(round(v)) for v in h.ravel()]}, separators=(',', ':')), encoding='utf-8')
print(f'{nx} x {ny} heights, highest {h.max():.0f} m -> {out.relative_to(ROOT)} ({out.stat().st_size / 1e3:.0f} kB)')
