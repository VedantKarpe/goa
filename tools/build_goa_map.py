"""Map pictures of Goa for the minimap, the big map and the far land.

    python tools/build_goa_map.py      # -> web/public/data/goa/map.jpg + map.json, and web/public/data/goa/map/rRcC.jpg

- map.jpg: all of Goa on the shared grid (pieces drawn at the home map's scale tile exactly), 40 m a pixel: the big map
  pulled right out, and the far land seen from the plane. map.json {x0, y0, px, w, h}: x0, y0 the home map's tile
  coordinates of its top-left corner, px map tiles per pixel.
- map/rRcC.jpg: each piece on its own at 10 m a pixel (2 a tile), as sharp as the minimap of the piece you are on: the
  ground, water, houses and every road at its width. The minimap shows the pieces round yours with these.
"""
import json, pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'web' / 'public' / 'data'
T = 20
PX = 2   # tiles (20 m) a pixel in map.jpg: 40 m
S = 2    # pixels a tile in a piece's picture: 10 m
COL = {'G': (92, 122, 64), 'F': (61, 107, 56), 'M': (42, 74, 48), 'W': (43, 106, 138), 'R': (138, 132, 120), 'L': (154, 146, 132), 'P': (138, 160, 80), 'S': (216, 198, 144), 'B': (216, 198, 144)}
WATER, HOUSE, ROAD = (43, 106, 138), (201, 184, 154), (236, 228, 207)
idx = json.loads((D / 'goa' / 'index.json').read_text(encoding='utf-8'))
W, H = idx[0]['W'], idx[0]['H']
rs = [p['r'] for p in idx]; cs = [p['c'] for p in idx]
x0, y0 = min(cs) * W, -max(rs) * H                      # home tiles of the top-left corner
img = Image.new('RGB', ((max(cs) - min(cs) + 1) * W // PX, (max(rs) - min(rs) + 1) * H // PX), (10, 16, 32))
draw = ImageDraw.Draw(img)
(D / 'goa' / 'map').mkdir(exist_ok=True)
for p in idx:
    f = D / 'panjim.json' if p['key'] == 'r0c0' else D / 'goa' / f"{p['key']}.json"
    d = json.loads(f.read_text(encoding='utf-8'))
    # the piece on its own, sharp
    pc = Image.new('RGB', (d['W'] * S, d['H'] * S)); pd = ImageDraw.Draw(pc)
    for y in range(d['H']):
        row = d['rows'][y]
        for x in range(d['W']): pd.rectangle([x * S, y * S, x * S + S - 1, y * S + S - 1], fill=COL.get(row[x], COL['G']))
    pp = lambda f: [(f[i] * S, f[i + 1] * S) for i in range(0, len(f) - 1, 2)]
    for w in d.get('water', []):
        q = pp(w)
        if len(q) > 2: pd.polygon(q, fill=WATER)
    for b in d['b']:
        q = pp(b[0])
        if len(q) > 2: pd.polygon(q, fill=HOUSE)
    for r in d['r']:
        q = pp(r[0])
        if len(q) > 1: pd.line(q, fill=ROAD, width=max(1, round(r[1] * 1.5 / T * S)))
    pc.save(D / 'goa' / 'map' / f"{p['key']}.jpg", quality=78, optimize=True)
    # and into the picture of all of Goa (only the bigger roads, a pixel wide: at 40 m a lane would be a smear)
    ox, oy = p['c'] * W - x0, -p['r'] * H - y0          # the piece's corner in picture tiles
    for y in range(0, d['H'], PX):
        row = d['rows'][y]
        for x in range(0, d['W'], PX): img.putpixel(((ox + x) // PX, (oy + y) // PX), COL.get(row[x], COL['G']))
    pts = lambda f: [((ox + f[i]) / PX, (oy + f[i + 1]) / PX) for i in range(0, len(f) - 1, 2)]
    for w in d.get('water', []):
        q = pts(w)
        if len(q) > 2: draw.polygon(q, fill=WATER)
    for r in d['r']:
        if r[1] < 8: continue
        q = pts(r[0])
        if len(q) > 1: draw.line(q, fill=ROAD, width=1)
    print(p['key'], 'drawn')
img.save(D / 'goa' / 'map.jpg', quality=82, optimize=True)
(D / 'goa' / 'map.json').write_text(json.dumps({'x0': x0, 'y0': y0, 'px': PX, 'w': img.width, 'h': img.height}), encoding='utf-8')
sz = sum(f.stat().st_size for f in (D / 'goa' / 'map').glob('*.jpg'))
print(img.size, round((D / 'goa' / 'map.jpg').stat().st_size / 1e6, 2), 'MB; pieces', round(sz / 1e6, 1), 'MB')
