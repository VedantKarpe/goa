"""All of Goa from space, on the same grid as the all-Goa map picture (data/goa/map.jpg): each piece's own Sentinel-2
picture (web/public/data/sat/<key>.jpg, 10 m a pixel, from sat_pieces.py) shrunk to the map's 40 m a pixel and laid in
its place. The far land is drawn with it from the plane, so past the pieces round you Goa keeps its satellite colours
(dark Ghats forest, red laterite, the Bicholim mines) instead of the flat map paint. Black where there is no piece.

  python tools/goa_sat.py        -> web/public/data/goa/sat.jpg
"""
import json, os
from PIL import Image
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, '..', 'web', 'public', 'data')

m = json.load(open(os.path.join(PUB, 'goa', 'map.json')))
idx = json.load(open(os.path.join(PUB, 'goa', 'index.json'), encoding='utf8'))
out = Image.new('RGB', (m['w'], m['h']), (0, 0, 0))
n = 0
for p in idx:
    f = os.path.join(PUB, 'sat', p['key'] + '.jpg')
    if not os.path.exists(f):
        print('no satellite picture for', p['key']); continue
    W, H = p.get('W', 948), p.get('H', 640)
    x = (p['c'] * W - m['x0']) // m['px']; y = (-p['r'] * H - m['y0']) // m['px']
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.int16)
    # where the satellite scene ran out, its last column was smeared to the edge in stripes: blank those (black = none)
    d = np.abs(np.diff(a, axis=1)).mean(axis=(0, 2))            # how much each column differs from the next
    k = len(d)
    while k > 0 and d[k - 1] < 0.6: k -= 1
    if k < len(d) - 2: a[:, k + 1:] = 0; print(p['key'], 'blanked', len(d) - k, 'smeared columns')
    im = Image.fromarray(a.astype(np.uint8)).resize((W // m['px'], H // m['px']), Image.LANCZOS)
    out.paste(im, (x, y)); n += 1
out.save(os.path.join(PUB, 'goa', 'sat.jpg'), quality=80, optimize=True)
print(n, 'pieces ->', os.path.getsize(os.path.join(PUB, 'goa', 'sat.jpg')) // 1024, 'kB')
