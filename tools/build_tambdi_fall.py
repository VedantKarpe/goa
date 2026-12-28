"""The Tambdi Surla waterfall: a gorge in steps cut into the game's hillside, its broken rock, and where the water runs.

    python tools/build_tambdi_fall.py [preview.png]     writes web/public/data/goa/tambdifall{.json,.bin,-face.bin,-rock.webp,-water.webp}

Where things come from:
- the place: OpenStreetMap node 4389545889 (15.4217996 N, 74.2658419 E); its stream and the trail that ends beside it
- the hill: the game's own ground (Copernicus GLO-30, 40 m), data/tambdi/ground4.json. It drops about 100 m along the stream here
- the shape: the user's monsoon photograph, taken from the foot on the left bank: narrow steps high up in the mist, two
  strands that meet at a lip, one wide main chute, two thinner strands over a dark ledge on the left, a bare shoulder of
  rock on the right with a thread beside it, brown boulders below on the left, and blocks standing in the foot of the chute
- estimates: every height and width below. They are read off the photograph by eye against the hill's slope; nobody has
  published a measured height for this fall, so the game does not state one.

Frame: s metres downstream of the node, t metres to the right looking up at the fall, y metres up.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'web/public/data/goa'
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
rng = np.random.default_rng(7)
def curve(p): a = np.array(sorted(p), float); f = PchipInterpolator(a[:, 0], a[:, 1]); return lambda s: f(np.clip(s, a[0, 0], a[-1, 0]))

# ---- noise that repeats the same everywhere
def h2(i, j, k=0.0): v = np.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - np.floor(v)
def vn(x, y, k=0.0):
    i, j = np.floor(x), np.floor(y); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    return (h2(i, j, k) * (1 - u) + h2(i + 1, j, k) * u) * (1 - v) + (h2(i, j + 1, k) * (1 - u) + h2(i + 1, j + 1, k) * u) * v
def blocks(x, y, k=0.0):
    """Broken rock: which block a point is in (its own random height, tilt x, tilt y), and how far from the joint."""
    i0, j0 = np.floor(x), np.floor(y); d1 = np.full(x.shape, 9.); d2 = d1.copy(); hi = np.zeros(x.shape); ex = hi.copy(); ey = hi.copy(); cx = hi.copy(); cy = hi.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = i0 + a, j0 + b; px, py = i + 0.15 + 0.7 * h2(i, j, k), j + 0.15 + 0.7 * h2(i, j, k + 5); d = np.maximum(abs(x - px), abs(y - py) * 0.95) + 0.15 * np.hypot(x - px, y - py)
            n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); d1 = np.where(n, d, d1)
            hi = np.where(n, h2(i, j, k + 9), hi); ex = np.where(n, h2(i, j, k + 11) - .5, ex); ey = np.where(n, h2(i, j, k + 13) - .5, ey); cx = np.where(n, px, cx); cy = np.where(n, py, cy)
    return hi + ex * (x - cx) + ey * (y - cy), d2 - d1

# ---- the long profiles: down the middle, down the left (the ledge, then the boulder slope), down the right (the shoulder)
MID = curve([(-200,497),(-172,488),(-150,481),(-130,476.5),(-111,473),(-105,463.5),(-87,459),(-80,445.5),(-67,441.5),(-60,427.5),(-50,424),(-43,410.5),(-34,407),(-28,393),(-20,390),(-14,376.5),(-6,374),(-3,372.8),(2,366.5),(8,357.5),(14,348),(18,343.6),(30,341.4),(40,339.4),(55,335.5),(70,330.6),(90,322.5),(110,314.5),(130,302.4),(150,295.8),(170,287.8),(190,283.5),(215,275.9)])
LEFT = curve([(-20,391),(-14,379),(-6,371.5),(-2,368.2),(1,367.2),(3,365.5),(7,356.6),(12,354.4),(20,352),(35,349.8),(46,349.4),(58,349.2),(66,345.5),(80,335),(100,325),(130,309)])
RIGHT = curve([(-20,396),(-14,386),(-6,381),(3,378),(9,373.5),(15,362),(21,351.5),(28,347.5),(45,344.5),(70,337),(100,325),(130,310)])
g = json.loads((ROOT / 'data/tambdi/ground4.json').read_text()); G = np.array(g['rows'])
natural = lambda s, t: map_coordinates(G, [(s - g['s0']) / g['step'], (t - g['t0']) / g['step']], order=1, mode='nearest')
BED = curve([(-200,5),(-140,6),(-105,7),(-60,8),(-20,8.5),(-6,9),(6,8.6),(18,8.2),(30,8.2),(45,6.5),(70,5.5),(150,5)])      # half the bed's width
TC = curve([(-200,0),(-130,2),(-105,-1),(-80,2),(-60,-1),(-43,2.5),(-28,0),(-14,1),(-3,0),(10,.5),(20,1),(34,1.5),(50,3),(75,0),(125,2),(155,-1),(185,-7),(212,-13)])   # the water's middle

def ground(s, t):
    """The hillside the player walks on: the three profiles side by side, then up the gorge's sides to the plain hill."""
    s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float)); n = natural(s, t); m, tc, w = MID(s), TC(s), BED(s); q = t - tc
    wob = (vn(s * .11, t * .05, 3) - .5) * 5 + (vn(s * .31, t * .1, 4) - .5) * 2.2
    on = ss(-26, -10, s) * (1 - ss(84, 112, s))                                  # where the left ledge and the right shoulder are
    a, b = np.maximum(0, -q - w + 1 + wob * .4), np.maximum(0, q - w + 1 + wob * .4)
    side = lambda d: 1.15 * d - .35 * np.maximum(0, d - 9)
    yl = LEFT(s) * on + (m + 1.5) * (1 - on); yr = RIGHT(s) * on + (m + 1.5) * (1 - on)
    y = m + (np.maximum(yl, m) - m) * ss(.2, 4.5, a) + (np.maximum(yr, m) - m) * ss(.2, 7.5, b)
    y = np.maximum(y, m + side(np.maximum(0, a - 14 * on - 1)) * (a > 0)); y = np.maximum(y, m + side(np.maximum(0, b - 9 * on - 1)) * (b > 0))
    lift = np.maximum(0, m + 9 - n) * (1 - ss(18, 62, abs(q)))                   # the steps stand proud of the 40 m heights here and there: the banks come up with them
    hill = np.maximum(n + lift, n); k = ss(w + 13 + 6 * on, w + 30 + 6 * on, abs(q)); y = np.minimum(y, np.maximum(hill, m + 2)) * (1 - k) + hill * k
    e = np.minimum(ss(-200, -172, s), 1 - ss(200, 216, s)) * (1 - ss(58, 78, abs(t))); return n + (y - n) * e

def rockness(s, t):   # 1 on bare rock (drawn by the fall's own mesh), 0 in the forest
    q = t - TC(s); w = BED(s); on = ss(-22, -6, s) * (1 - ss(40, 62, s)); wob = (vn(s * .16, t * .16, 21) - .5) * 7 + (vn(s * .5, t * .5, 22) - .5) * 2.5
    L, R = w + 3.0 + 11.5 * on * ss(-3, 8, s), w + 3.0 + 5.0 * on
    return (1 - ss(-1.5, 1.5, -q - L + wob)) * (1 - ss(-1.5, 1.5, q - R + wob)) * ss(-186, -172, s) * (1 - ss(200, 212, s))

# ---- the boulders: s, t, size (half its width), how flat, tint (0 brown, 1 grey, 2 wet black)
B = [(22,-9.5,2.6,.8,2),(27,-15,2.6,.7,0),(20,-19,2.3,.75,0),(14,-15.5,1.8,.8,1),(33,-19,2.8,.6,0),(31,-12,2.2,.7,1),(37,-15,1.9,.6,0),(41,-10,1.7,.65,0),(41,-22,1.8,.7,1),(26,-22.5,2.6,.7,0),(25,-12,1.5,.8,0),(17,-12.5,1.6,.8,2),(35,-9.5,1.5,.7,1),(47,-7,1.3,.7,1),
     (19,7,3.4,.95,2),(24,10.5,2.8,.8,2),(17,1.5,1.7,.8,2),(28,5,2.0,.7,2),(33,11,3.0,.7,1),(39,8,2.4,.7,1),(45,12,2.7,.65,0),(37,-3,1.7,.6,2),(44,1,1.5,.6,2),(52,8,2.2,.7,1),(51,-3,1.3,.6,1),(58,3,1.8,.6,1),(60,10,2.0,.7,0),(64,-5,2.1,.7,0),(70,5,1.9,.6,1),(75,-4,2.2,.7,1),(82,4,2.0,.6,0),(88,-3,1.6,.6,1),(95,3,2.0,.7,1),(102,-4,1.8,.6,0)]
B = [(s, t, r * (.74 if s > 25 and t < -8 else 1), f, c) for s, t, r, f, c in B] + [(29.5,-17.5,1.3,.8,1),(35.5,-12,1.2,.8,0),(38.5,-18.5,1.4,.75,1),(30,-9,1.1,.8,0),(43.5,-14,1.0,.8,0),(36,-21.5,1.3,.8,1),(24,-18.5,1.4,.8,0),(43,-18.5,.9,.8,1)]
for k in range(46):   # smaller ones between them, down the left slope and along the stream
    a, b, c = rng.random(3); s = 9 + a * 44 if k < 30 else 30 + a * 78; t = TC(s) + (-(BED(s) + 1) - b * 14 if k < 30 else (b - .5) * 2 * (BED(s) + 3)); B.append((round(float(s), 1), round(float(t), 1), round(.45 + 1.1 * c * c, 2), .7, int(rng.integers(0, 2))))

# ---- the fine face: columns across (t), rows along the slope's own length (v), so upright rock is as finely drawn as flat
sf = np.linspace(-186, 212, 7961); vf = np.concatenate([[0], np.cumsum(np.hypot(np.diff(sf), np.diff(MID(sf))))]); LEN = vf[-1]
W, H = 512, 2048; T0, T1 = -32., 32.
tt = T0 + (np.arange(W) + .5) / W * (T1 - T0); vv = (np.arange(H) + .5) / H * LEN; S = np.interp(vv, vf, sf); TT, SS = np.meshgrid(tt, S); VV = np.repeat(vv[:, None], W, 1)
px, py = (T1 - T0) / W, LEN / H; print('length', round(LEN), 'm; pixel', round(px, 3), 'x', round(py, 3))
steep = np.gradient(MID(sf), sf); STEEP = np.interp(S, sf, -steep)[:, None] * np.ones((1, W))

# relief, metres out of the slope: courses of broken blocks (the ledges lie level), finer blocks on them, joints
warp = (vn(TT * .12, VV * .12, 31) - .5) * 5; bx, by = TT + warp * .5, VV + warp
A, ja = blocks(bx / 5.2, by / 3.4, 1.); C, jc = blocks(bx / 2.1 + 7, by / 1.25, 2.); D, jd = blocks(bx / .85, by / .5 + 3, 3.)
R = (A - .5) * 2.0 + (C - .5) * .85 + (D - .5) * .3 - .5 * (1 - ss(0, .12, ja)) - .22 * (1 - ss(0, .16, jc)) + (vn(TT * .9, VV * .9, 5) - .5) * .25
YB = ground(SS, TT); lean = np.gradient(YB, axis=1) / px; WS = ss(.7, 1.7, abs(gaussian_filter(lean, (2, 4))))                      # on the gorge's side walls the courses lie level too
wx, wy = SS + TT * .35 + warp * .5, YB + warp * .4; A2, j2 = blocks(wx / 4.6, wy / 2.9, 41.); C2, k2 = blocks(wx / 1.9 + 3, wy / 1.05, 42.)
R2 = (A2 - .5) * 2.4 + (C2 - .5) * 1.0 - .7 * (1 - ss(0, .14, j2)) - .3 * (1 - ss(0, .18, k2)); R = R * (1 - WS) + R2 * WS
flat = 1 - ss(.25, .8, STEEP); R *= 1 - .45 * flat
q = TT - TC(S)[:, None]; inbed = 1 - ss(.55, 1.05, abs(q) / BED(S)[:, None]); R -= inbed * (.55 + .25 * R)      # worn smoother and lower where the water runs
bump = np.zeros_like(R)
for (s, t, r, f, _) in B: d = np.hypot((SS - s) / r, (TT - t) / r); bump = np.maximum(bump, r * f * 1.5 * np.sqrt(np.clip(1 - d * d, 0, 1)))

for s, t, r in [(24.5, -.2, 4.4), (27.5, 4.6, 3.6)]: bump = np.maximum(bump, 4.5 * np.sqrt(np.clip(1 - ((SS - s) / r) ** 2 - ((TT - t) / r) ** 2, 0, 1)))   # the tall dark rock in the foot of the chute (tambdiFall.ts, boulders)
# the water: many drops run down it, each held to its strand and pushed aside by the rock and the boulders
# strand: how much, its start (s), then (s, middle, half its width)
ST = [(1.0, [(-186,0,3.5),(-130,2,4),(-111,1,3.5),(-105,-1,3),(-87,-4.0,2.0),(-80,-4.8,1.5),(-60,-5.4,1.5),(-43,-4.0,1.8),(-28,-2.2,2.0),(-20,-1.6,2.3),(-14,-2.0,2.6),(-6,-2.6,3.0),(-3,-2.6,3.2),(4,-2.2,3.5),(12,-1.7,2.7),(18,-2.2,2.2),(24,-2.6,2.2),(30,-1.6,3.0),(45,1.5,5),(70,1,4),(118,1,3.8),(155,-1,3.8),(185,-7,3.8),(212,-13,3.8)]),
      (.85, [(-105,0,3),(-87,4.0,1.9),(-80,5.0,1.4),(-60,5.0,1.5),(-43,5.4,1.7),(-28,3.4,1.9),(-14,2.6,2.0),(-6,2.9,2.2),(-3,3.0,2.5),(6,2.2,2.7),(14,.1,2.5),(20,-1.0,2.3),(30,-.6,3.2),(45,2,5),(70,1,4),(118,1,3.8),(155,-1,3.8),(185,-7,3.8),(212,-13,3.8)]),
      (.020, [(-10,-2.2,1),(-4,-8.6,1.2),(1,-10.0,1.3),(7,-10.2,1.5),(12,-10.2,2.0),(20,-6,3),(30,0,5),(45,1,5)]),
      (.015, [(-10,-2.6,1),(-5,-12.5,1.2),(1,-16.2,1.0),(7,-16.8,1.2),(11,-16.6,1.9),(18,-13,1.7),(27,-6.5,2.2),(38,0,4)]),
      (.05, [(-2,5.6,1.2),(5,5.4,1.4),(9,6.2,1.7),(14,7.2,2.2),(19,7.4,2.6),(24,6.4,3.0),(30,3.5,3),(38,3,4)])]
acc = np.zeros((H, W)); GX = np.gradient(gaussian_filter(R + bump * 1.6, 1.2), axis=1) / px; sec = np.zeros(H)
for amt, pts in ST:
    p = np.array(pts, float); r0, r1 = np.searchsorted(S, p[0, 0]), min(H - 1, np.searchsorted(S, p[-1, 0])); mid = PchipInterpolator(p[:, 0], p[:, 1]); hw = PchipInterpolator(p[:, 0], p[:, 2])
    n = int(9000 * amt); u = np.clip(rng.normal(0, .5, n), -1.1, 1.1); x = mid(S[r0]) + u * hw(S[r0]); vx = np.zeros(n); wgt = rng.uniform(.4, 1.6, n)
    for r in range(r0, r1):
        i = np.clip(((x - T0) / px).astype(int), 1, W - 2); want = mid(S[r]) + u * hw(S[r])
        vx += (-GX[r, i] * .55 - vx * .30 + (want - x) * .13 + rng.normal(0, .05, n)) * 1.0; vx = np.clip(vx, -1.2, 1.2); x = x + vx * py
        f = min(1, (r - r0) / 12, (r1 - r) / 60); np.add.at(acc[r], np.clip(((x - T0) / px).astype(int), 0, W - 1), wgt * f)
acc *= 1 - ss(0, 1.2, TT - 6.6 - 3.4 * ss(7, 17, SS)) * ss(-6, -2, SS) * (1 - ss(24, 31, SS))      # the bare shoulder on the right stays bare: no stray drops hang on its wall
dens = gaussian_filter(acc, (2.2, .75)); water = 1 - np.exp(-dens / 7.5)                 # 0..1, how thickly it covers the rock
thread = np.clip(gaussian_filter(acc, (3.0, .35)) - gaussian_filter(acc, (3.0, 2.2)), 0, None); water = np.clip(water + .25 * (1 - np.exp(-thread / 6)), 0, 1)
splash = gaussian_filter(water, (6, 5)); water = np.maximum(water, np.clip(splash * flat * .85 * (1 - ss(.75, 1.05, abs(q) / BED(S)[:, None])) - .12, 0, 1) * (.55 + .45 * vn(TT * 1.3, VV * 1.3, 8)))   # where it lands it spreads white
skirt = gaussian_filter(water, (5, 7)) * 1.1 * (1 - ss(0, 1.2, TT - 6.6 - 3.4 * ss(7, 17, SS)) * ss(-6, -2, SS) * (1 - ss(24, 31, SS))); water *= 1 - .9 * ss(.9, 2.4, bump * (SS > 19) * (SS < 32) * (abs(TT - 1.5) < 8) * (bump > .1)); water = np.maximum(water, np.minimum(skirt, .33) * ss(.05, .3, skirt))   # beside the thick water it runs thin over the rock, in lace
wetness = np.clip(gaussian_filter(water, (14, 7)) * 2.2 + .35 * vn(TT * .2, VV * .06, 9), 0, 1)
rk = rockness(SS, TT)

# seconds the water takes to get to each row: quick where it is steep
speed = gaussian_filter1d(np.interp(S, sf, 4.6 + 3.8 * ss(.3, 1.8, -steep)), 10); sec = np.cumsum(py / speed)
sx, sy = np.gradient(R, axis=1) / px, np.gradient(R, axis=0) / py; e8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
shade = ss(-.6, .5, R - gaussian_filter(R, 9)); tone = np.clip(.5 * vn(TT * .13, VV * .05, 14) + .3 * (A * (1 - WS) + A2 * WS) + .2 * (C * (1 - WS) + C2 * WS), 0, 1)
Image.fromarray(np.dstack([e8(.5 + sx / 5), e8(.5 + sy / 5), e8(shade)])).save(OUT / 'tambdifall-rock.webp', quality=52, method=6)
Image.fromarray(np.dstack([e8(water), e8(wetness), e8(tone)])).save(OUT / 'tambdifall-water.webp', quality=88, method=6)

# ---- the mesh: heights and how far each point leans out of the slope, on a grid of columns and rows of its own
NT, NV = 84, 560; mt = np.linspace(T0, T1, NT); mv = np.linspace(0, LEN, NV); ms = np.interp(mv, vf, sf); MT, MS = np.meshgrid(mt, ms)
Rm = map_coordinates(gaussian_filter(R, (1.0, 1.2)), [mv[:, None] / py - .5 + 0 * MT, (MT - T0) / px - .5], order=1, mode='nearest'); st = np.interp(ms, sf, -steep)[:, None]
rm = rockness(MS, MT); Rm = Rm * ss(0, .6, rm) - 1.2 * (1 - ss(0.02, .5, rm)); base = ground(MS, MT); lt = np.clip(np.gradient(gaussian_filter1d(base, 1, axis=1), axis=1) / ((T1 - T0) / (NT - 1)), -3, 3); L = np.sqrt(1 + st * st + lt * lt); my, md, mr = base + Rm / L, Rm * st / L, -Rm * lt / L   # along the slope's normal: up, out downstream, and across
face = (np.round((my - 200) * 100).astype('<u2').tobytes() + np.clip(np.round(md * 40) + 128, 0, 255).astype(np.uint8).tobytes() + np.clip(np.round(mr * 40) + 128, 0, 255).astype(np.uint8).tobytes() + e8(rm).tobytes()); (OUT / 'tambdifall-face.bin').write_bytes(face)

# ---- the ground, every 2 m
gs, gt = np.arange(-200, 218, 2.), np.arange(-80, 82, 2.); GT, GS = np.meshgrid(gt, gs); gy = ground(GS, GT); gr = rockness(GS, GT)
wet = (abs(GT - TC(GS)) < BED(GS) * .8) & (GS < 212) & (GS > -186)
(OUT / 'tambdifall.bin').write_bytes(np.round((gy - 200) * 100).astype('<u2').tobytes() + e8(gr).tobytes() + wet.astype(np.uint8).tobytes())
def mark(s, t): return [s, t, round(float(ground([s], [t])[0]), 2)]
meta = dict(at=[15.4217996, 74.2658419], up=[.848, .530], h0=200, s0=-200, t0=-80, step=2, ns=len(gs), nt=len(gt), face=dict(t0=T0, t1=T1, nt=NT, nv=NV, len=round(LEN, 2), s=[round(float(a), 2) for a in ms], sec=[round(float(a), 2) for a in np.interp(mv, vv, sec)], mid=[round(float(a), 2) for a in TC(ms)], wide=[round(float(a), 2) for a in BED(ms)]),
            boulders=[[*b[:2], *b[2:]] for b in B], stand=mark(52, -16))
(OUT / 'tambdifall.json').write_text(json.dumps(meta, separators=(',', ':')))
for f in sorted(OUT.glob('tambdifall*')): print(f.name, f.stat().st_size)
if len(sys.argv) > 1:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(1, 4, figsize=(20, 14)); ax[0].imshow(water, cmap='gray', aspect=py / px); ax[1].imshow(R, aspect=py / px); c = ax[2].contourf(gt, gs, gy, levels=60); ax[2].contour(gt, gs, gr, levels=[.5], colors='w'); ax[2].invert_yaxis(); ax[2].set_aspect('equal')
    for s in (-90, -40, -3, 5, 12, 20, 35, 52, 80): ax[3].plot(gt, ground(s, gt), label=s)
    ax[3].legend(); plt.tight_layout(); plt.savefig(sys.argv[1], dpi=60)
