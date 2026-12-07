"""The casuarina's needle texture: a curtain of fine drooping branchlets, cut out against transparent (the gaps).

    python assets/plants/casuarina/needles.py

Writes assets/plants/casuarina/needles.png (512 x 512, RGBA), which build.py puts on the needle cards, and
web/public/models/casuarina_needles.webp, the copy the game loads. Grey, not green:
the cards' own vertex colours give the green, so the game can tint each tree. The top of the image hangs from the
branch; the strands fall from it, many short, a few long, each bending a little, with tiny side needles.
"""
import math, random, pathlib
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
S = 512; K = 3                      # drawn 3x larger, then scaled down, for soft edges
rnd = random.Random(7)
img = Image.new('LA', (S * K, S * K), (0, 0))
d = ImageDraw.Draw(img)

for i in range(520):
    u = (rnd.random() + rnd.random() + rnd.random()) / 3      # more strands in the middle: the curtain thins out to the sides
    x = (0.04 + 0.92 * u) * S * K; e = abs(u - 0.5) * 2          # (e: 0 in the middle, 1 at the sides)
    y = (0.1 + 0.25 * e + rnd.uniform(0.0, 0.25) ** 1.6) * S * K                    # most start at the top (the branch)
    length = (0.25 + 0.75 * rnd.random() ** 1.6) * (S * K - y) * 0.98 * (1 - 0.65 * e * e)   # shorter to the sides: a rounded, hanging tuft, not a square
    sway = rnd.uniform(-0.18, 0.18); g = int(190 + 65 * rnd.random() * (1 - y / (S * K)))
    w = max(2, int(K * rnd.uniform(1.0, 2.2)))
    pts = []; n = 14
    for k in range(n + 1):
        t = k / n
        pts.append((x + sway * length * t * t + math.sin(t * 6 + i) * K * 2, y + length * t))
    d.line(pts, fill=(g, 255), width=w, joint='curve')
    for k in range(2, n, 2):                                      # side needles off the strand
        px, py = pts[k]; L = K * rnd.uniform(4, 10)
        for s in (-1, 1):
            d.line([(px, py), (px + s * L * 0.6, py + L)], fill=(int(g * 0.9), 255), width=max(1, w - 1))

for i in range(160):                                              # short sprigs standing up over the branch: a soft top edge
    u = (rnd.random() + rnd.random()) / 2; x = (0.1 + 0.8 * u) * S * K; y = (rnd.uniform(0.1, 0.16) + 0.25 * abs(u - 0.5) * 2) * S * K; L = rnd.uniform(0.04, 0.1) * S * K
    g = int(200 + 55 * rnd.random()); lean = rnd.uniform(-0.5, 0.5)
    d.line([(x, y), (x + lean * L * 0.5, y - L * 0.6), (x + lean * L, y - L)], fill=(g, 255), width=max(2, int(K * 1.3)), joint='curve')

img = img.filter(ImageFilter.GaussianBlur(K * 0.4)).resize((S, S), Image.LANCZOS)
lum, a = img.split()
a = a.point(lambda v: 255 if v > 110 else int(v * 1.6))           # firm edges for the cut-out
out = Image.merge('RGBA', (lum, lum, lum, a)); out.save(HERE / 'needles.png')
out.resize((256, 256), Image.LANCZOS).save(HERE.parent.parent.parent / 'web' / 'public' / 'models' / 'casuarina_needles.webp', quality=80)   # what the game loads (named after the cards' material)
print('needles.png', S)
