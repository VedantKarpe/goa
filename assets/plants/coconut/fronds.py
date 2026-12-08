"""The coconut palm's frond texture: one side of a frond, the midrib along the top edge and the leaflets hanging from it,
cut out against transparent (the gaps between them).

    python assets/plants/coconut/fronds.py

Writes assets/plants/coconut/fronds.png (1024 x 256, RGBA), which build.py puts on the frond cards, and
web/public/models/coconut_fronds.webp, the copy the game loads. Grey, not green: the cards' own vertex colours give the
green (and the brown of the dead fronds), so one texture serves the whole crown.

Left of the image is the frond's base (a bare stalk for the first part), right its tip. Each leaflet leaves the midrib
at about 40 degrees towards the tip and droops a little; they are longest a third of the way out and short at the tip,
narrow, pointed, with a paler midline, and a few are split or torn, as on real palms.
"""
import math, random, pathlib
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
W, H, K = 1024, 256, 3                       # drawn 3x larger, then scaled down, for soft edges
rnd = random.Random(11)
img = Image.new('LA', (W * K, H * K), (0, 0))
d = ImageDraw.Draw(img)
top = 6 * K                                   # the midrib, along the top

BARE = 0.14                                   # the stalk: no leaflets on the first part
n = 74
for i in range(n):
    t = BARE + (1 - BARE) * (i + rnd.random() * 0.6) / n          # where along the frond (0 base, 1 tip)
    x0 = t * W * K
    # length: grows from the base, longest a third of the way, short at the tip (the frond's leaf outline)
    s = (t - BARE) / (1 - BARE)
    L = (0.35 + 0.65 * math.sin(math.pi * min(1, s * 1.25) ** 0.8)) * (1 - 0.55 * s ** 2) * H * K * 1.28
    L *= 0.9 + 0.2 * rnd.random()
    ang = math.radians(42 + 10 * rnd.random() + 8 * s)          # away from the midrib, towards the tip
    droop = 0.10 + 0.10 * rnd.random()                           # (radians over its length: a gentle curve, not a hook)
    wid = (8.5 + 3.0 * rnd.random()) * K * (1 - 0.35 * s)
    g = int(178 + 60 * rnd.random())
    torn = rnd.random() < 0.12
    pts_l, pts_r, mid = [], [], []
    steps = 16
    for k in range(steps + 1):
        u = k / steps
        a = ang + droop * u * u                                  # bending down a little towards its tip
        px = x0 + math.cos(a) * L * u
        py = top + math.sin(a) * L * u * 1.0
        w = wid * (math.sin(math.pi * min(1, u * 1.15)) ** 0.6 if u < 0.95 else 0.05)   # narrow at the base, widest a third out, pointed
        nx, ny = -math.sin(a), math.cos(a)
        pts_l.append((px + nx * w / 2, py + ny * w / 2)); pts_r.append((px - nx * w / 2, py - ny * w / 2)); mid.append((px, py))
    if torn:   # split along part of its length: two thinner strips
        cut = rnd.randint(6, 12)
        d.polygon(pts_l[:cut] + [mid[cut]] + pts_r[:cut][::-1], fill=(g, 255))
        d.polygon([mid[cut]] + pts_l[cut + 1:] + [m for m in mid[cut + 1:]][::-1], fill=(g, 255))
        d.polygon([mid[cut]] + pts_r[cut + 1:] + [m for m in mid[cut + 1:]][::-1], fill=(int(g * 0.94), 255))
    else:
        d.polygon(pts_l + pts_r[::-1], fill=(g, 255))
    d.line(mid[:-2], fill=(min(255, g + 22), 255), width=max(1, K))   # its paler midline

# the midrib itself: thick at the base, thin at the tip, pale yellow-grey
for k in range(200):
    u0, u1 = k / 200, (k + 1) / 200
    w = (14 * (1 - u0) + 3) * K / 3
    d.line([(u0 * W * K, top), (u1 * W * K, top)], fill=(215, 255), width=int(w * 2))

img = img.filter(ImageFilter.GaussianBlur(K * 0.35)).resize((W, H), Image.LANCZOS)
lum, a = img.split()
a = a.point(lambda v: 255 if v > 110 else int(v * 1.6))           # firm edges for the cut-out
out = Image.merge('RGBA', (lum, lum, lum, a)); out.save(HERE / 'fronds.png')
out.resize((512, 128), Image.LANCZOS).save(HERE.parent.parent.parent / 'web' / 'public' / 'models' / 'coconut_fronds.webp', quality=82)   # what the game loads (named after the cards' material)
print('fronds.png', W, H)
