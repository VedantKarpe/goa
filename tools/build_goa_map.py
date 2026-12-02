"""One map picture of all of Goa for the minimap and the big map: every piece's ground (fields, forest, water, sand),
its water and its main roads, laid out on the shared grid (pieces drawn at the home map's scale tile exactly).

    python tools/build_goa_map.py      # -> web/public/data/goa/map.jpg and map.json {x0, y0, px} (tiles, tiles a pixel)

x0, y0: the home map's tile coordinates of the picture's top-left corner; px: map tiles per picture pixel.
"""
import json, pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'web' / 'public' / 'data'
PX = 2   # tiles (20 m) a pixel: 40 m
COL = {'G': (92, 122, 64), 'F': (61, 107, 56), 'M': (42, 74, 48), 'W': (43, 106, 138), 'R': (138, 132, 120), 'L': (154, 146, 132), 'P': (138, 160, 80), 'S': (216, 198, 144), 'B': (216, 198, 144)}
idx = json.loads((D / 'goa' / 'index.json').read_text(encoding='utf-8'))
W, H = idx[0]['W'], idx[0]['H']
rs = [p['r'] for p in idx]; cs = [p['c'] for p in idx]
x0, y0 = min(cs) * W, -max(rs) * H                      # home tiles of the top-left corner
img = Image.new('RGB', ((max(cs) - min(cs) + 1) * W // PX, (max(rs) - min(rs) + 1) * H // PX), (10, 16, 32))
draw = ImageDraw.Draw(img)
for p in idx:
    f = D / 'panjim.json' if p['key'] == 'r0c0' else D / 'goa' / f"{p['key']}.json"
    d = json.loads(f.read_text(encoding='utf-8'))
    ox, oy = p['c'] * W - x0, -p['r'] * H - y0          # the piece's corner in picture tiles
    for y in range(0, d['H'], PX):
        row = d['rows'][y]
        for x in range(0, d['W'], PX): img.putpixel(((ox + x) // PX, (oy + y) // PX), COL.get(row[x], (92, 122, 64)))
    pts = lambda f: [((ox + f[i]) / PX, (oy + f[i + 1]) / PX) for i in range(0, len(f) - 1, 2)]
    for w in d.get('water', []):
        q = pts(w)
        if len(q) > 2: draw.polygon(q, fill=(43, 106, 138))
    for r in d['r']:
        if r[1] < 6: continue                            # the bigger roads only (lanes would be a blur at 40 m)
        q = pts(r[0])
        if len(q) > 1: draw.line(q, fill=(236, 228, 207), width=2 if r[1] >= 10 else 1)
    print(p['key'], 'drawn')
img.save(D / 'goa' / 'map.jpg', quality=82, optimize=True)
(D / 'goa' / 'map.json').write_text(json.dumps({'x0': x0, 'y0': y0, 'px': PX, 'w': img.width, 'h': img.height}), encoding='utf-8')
print(img.size, round((D / 'goa' / 'map.jpg').stat().st_size / 1e6, 2), 'MB')
