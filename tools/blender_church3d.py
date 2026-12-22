"""Our Lady of the Immaculate Conception, Panjim, for the 3D game: the front, the nave and the zig-zag stairway.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_church3d.py

writes web/public/models/church.glb. (tools/blender_church.py is the older one, still used for the 2D mock's sprite.)

Where the sizes come from: the user's photographs. A camera was fitted to the drone picture (4 pixels off on average) and
its scale set by the stairway in OpenStreetMap (ways 406018257 to 406018262: four pairs of flights 12, 17, 23 and 30 m
west of the front, 26 to 28 m wide). That makes the front 13.9 m wide (15 with its cornices; the map's outline, drawn
from the roofs, says 16) and the stairway 31 m wide, falling 10 m. Behind the front (nave, chapel) only the roofs show
in the pictures: those are to the map's outline, their heights estimated.

Metres. In here: u along the front (+ south), v out from the front toward the square (west), h up from the terrace.
The walking heights H(u, v) are repeated in web/src/world/churchSteps.ts: change both together.
"""
import bpy, math, pathlib
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
FX, AY = -19.2, -2.0                       # the front's plane and the axis, from the map point (Blender x east, y north)
W = lambda u, v, h: (FX - v, AY - u, h)
WHITE, CREAM, SHADE, TILE, RED, REDD = '#f6f4ee', '#e9e3d4', '#dcd8ce', '#9a4a30', '#8c1f22', '#5e1417'
STONE, RISER, LATER, DARK, BRONZE, BLUE, SKYB = '#a98a74', '#5e4738', '#86604c', '#1d1a1c', '#6f6a58', '#1d6fc0', '#9fc7dc'
GREEN, GREEN2, GOLD, BLACK, SKIN = '#3d6b2a', '#5a8a35', '#c9a24a', '#17171a', '#e8c9ac'
parts = {}


def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look the right way: along `want` (one direction, or one a face), or away from the point `mid`;
    with neither, both sides are drawn."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        d = (c - Vector(mid)) if mid is not None else None if want is None else Vector(want[k] if isinstance(want, list) else want)
        if d is None: V, F = parts.setdefault(col + '*', ([], []))      # (kept apart: its two sides share their corners)
        for way in ((f, f[::-1]) if d is None else (f if nrm.dot(d) >= 0 else f[::-1],)):
            n = len(V); V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))
def D(u, v, h): return (-v, -u, h)          # a direction, as W gives a point


def box(col, u0, u1, v0, v1, h0, h1, no=''):
    """`no`: faces left out, as they never show (b bottom, t top, i the inner side toward the church)."""
    p = [W(u, v, h) for h in (h0, h1) for v in (v0, v1) for u in (u0, u1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'i': (0, 4, 5, 1), 'o': (2, 3, 7, 6), 'l': (0, 2, 6, 4), 'r': (1, 5, 7, 3)}
    add(col, p, [q for k, q in f.items() if k not in no], mid=W((u0 + u1) / 2, (v0 + v1) / 2, (h0 + h1) / 2))


def plate(col, outer, holes=(), v0=0., v1=.5, inner=None, plane='u', back=True):
    """A slab cut to an outline (points along, up) with openings right through it. plane 'u': facing the square, v0 to v1;
    plane 'v': a side wall, its points (v, h), from u = v0 to v1. `inner`: the openings' own colour."""
    pt = (lambda a, h, d: W(a, d, h)) if plane == 'u' else (lambda a, h, d: W(d, a, h))
    area = lambda q: sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))
    outer = list(outer) if area(outer) > 0 else list(outer)[::-1]; hs = [list(h) if area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [outer, *hs]; flat = [q for l in loops for q in l]; tri = tessellate_polygon([[Vector((a, h, 0)) for a, h in l] for l in loops])
    dr = (lambda a, h, d: D(a, d, h)) if plane == 'u' else (lambda a, h, d: D(d, a, h))
    add(col, [pt(a, h, v1) for a, h in flat], tri, dr(0, 0, 1))
    if back: add(col, [pt(a, h, v0) for a, h in flat], tri, dr(0, 0, -1))
    for k, l in enumerate(loops):
        n = len(l); vs = [pt(a, h, v) for v in (v0, v1) for a, h in l]
        add(inner if k and inner else col, vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [dr(l[(i + 1) % n][1] - l[i][1], l[i][0] - l[(i + 1) % n][0], 0) for i in range(n)])


def lathe(col, u, v, h, prof, n=10):
    """A turned shape: prof = [(radius, height above h), ...]."""
    vs, fs = [], []
    for r, z in prof:
        for k in range(n): a = k / n * 2 * math.pi; vs.append(W(u + r * math.cos(a), v + r * math.sin(a), h + z))
    for j in range(len(prof) - 1):
        for k in range(n): q = (k + 1) % n; fs.append((j * n + k, j * n + q, (j + 1) * n + q, (j + 1) * n + k))
    fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n))); add(col, vs, fs, mid=W(u, v, h + sum(p[1] for p in prof) / len(prof)))


def arch(u, w, h0, spring, n=10):
    return [(u - w / 2, h0), (u + w / 2, h0)] + [(u + w / 2 * math.cos(k / n * math.pi), spring + w / 2 * math.sin(k / n * math.pi)) for k in range(n + 1)]
rect = lambda u, w, h0, h1: [(u - w / 2, h0), (u + w / 2, h0), (u + w / 2, h1), (u - w / 2, h1)]
def cornice(u0, u1, h, v=0., d=.32, back=-.2, ret=True):
    """A moulded ledge in three steps, its top at h."""
    for dv, a, b in ((d, h - .13, h), (d * .66, h - .27, h - .13), (d * .33, h - .44, h - .27)):
        e = dv if ret else 0; box(WHITE, u0 - e, u1 + e, back, v + dv, a, b)
def urn(u, v, h, s=1.):
    box(WHITE, u - .17 * s, u + .17 * s, v - .17 * s, v + .17 * s, h, h + .2 * s, 'b')
    lathe(WHITE, u, v, h + .2 * s, [(.08 * s, 0), (.1 * s, .08 * s), (.21 * s, .26 * s), (.2 * s, .42 * s), (.09 * s, .58 * s), (.1 * s, .64 * s), (.02 * s, .92 * s)], 8)
def pediment(u, w, h, v):
    plate(WHITE, [(u - w / 2, h), (u + w / 2, h), (u, h + w * .33)], v0=v - .1, v1=v + .12, back=False); box(WHITE, u - w / 2 - .08, u + w / 2 + .08, v - .1, v + .18, h - .12, h)

# ============ the front ============
C1, C2, LEDGE, C3, HALF, TW = 4.8, 9.3, 10.2, 13.6, 6.95, 3.3
door, win = arch(0, 2.05, .4, 2.35, 14), arch(0, 1.4, 6.15, 7.4, 12)
sides = (-1, 1)
low = [rect(s * 3.1, .95, .4, 2.35) for s in sides] + [arch(s * 5.4, .42, 1.25, 2.0, 6) for s in sides]
mid = [rect(s * 3.05, .92, 6.15, 7.45) for s in sides] + [rect(s * 5.5, .88, 6.15, 7.45) for s in sides]
plate(WHITE, [(-HALF, 0), (HALF, 0), (HALF, C2), (-HALF, C2)], [door, win, *low, *mid], -.75, 0., CREAM)
# doors and shutters, set back in their openings: red boards with a darker frame and middle line
def leaf(o, v):
    plate(RED, o, v0=v - .06, v1=v, back=False); us = [p[0] for p in o]; hs = [p[1] for p in o]; u0, u1, h0, h1 = min(us), max(us), min(hs), max(hs)
    box(REDD, (u0 + u1) / 2 - .035, (u0 + u1) / 2 + .035, v, v + .035, h0, h1 - .02, 'i')
    k = h0 + .28
    while k < h1 - .25: box(REDD, u0 + .06, u1 - .06, v, v + .02, k, k + .045, 'i'); k += .42
for o in (door, win, *low[:2], *mid): leaf(o, -.32)
for o in low[2:]: plate(SKYB, o, v0=-.5, v1=-.4, back=False)
for s in sides: lathe(CREAM, s * 5.4, -.2, 1.25, [(.12, 0), (.13, .3), (.08, .55), (.09, .68), (.02, .78)], 7)   # the saints in the small niches
for a in (6.62, 4.42, 2.02):      # pilasters, on both storeys, the lower ones on pedestals
    for s in sides:
        box(WHITE, s * a - .24, s * a + .24, 0, .17, 0, C1 - .4, 'bi'); box(WHITE, s * a - .32, s * a + .32, 0, .26, 0, .95, 'bi'); box(WHITE, s * a - .3, s * a + .3, 0, .24, C1 - .72, C1 - .42, 'i')
        box(WHITE, s * a - .22, s * a + .22, 0, .16, C1, C2 - .4, 'bi'); box(WHITE, s * a - .3, s * a + .3, 0, .24, C1, C1 + 1.05, 'bi'); box(WHITE, s * a - .28, s * a + .28, 0, .22, C2 - .72, C2 - .42, 'i')
        box(WHITE, s * a - .26, s * a + .26, 0, .2, C2, LEDGE, 'bi')
for s in sides:
    for a in (3.1, 5.4): pediment(s * a, 1.35, 2.85, .02)
    for a in (3.05, 5.5): pediment(s * a, 1.3, 7.72, .02)
def ring(o, w, d, h0):            # the moulding round an arch
    c = [p for p in o if p[1] > h0]; u = 0; out = [((p[0]) * (1 + w / (max(q[0] for q in o))), p[1] + (w if abs(p[0]) < .01 else w * max(0, (p[1] - min(q[1] for q in c)) / (max(q[1] for q in c) - min(q[1] for q in c) + 1e-6)))) for p in c]
    b = min(q[1] for q in o); poly = [(out[0][0], b)] + out + [(out[-1][0], b)] + [(c[-1][0], b)] + c[::-1] + [(c[0][0], b)]
    plate(WHITE, poly, v0=-.05, v1=d, back=False)
ring(door, .24, .12, 2.3); ring(win, .2, .1, 7.35)
for u0, u1 in ((-6.3, -4.75), (-4.1, -2.35), (-1.65, 1.65), (2.35, 4.1), (4.75, 6.3)):      # the little balustrade under each upper window
    n = max(3, round((u1 - u0) / .3)); box(WHITE, u0, u1, 0, .1, C1 + .85, C1 + 1.02, 'i'); box(SHADE, u0, u1, .0, .02, C1 + .12, C1 + .85, 'i')
    for k in range(n): c = u0 + (k + .5) * (u1 - u0) / n; box(WHITE, c - .055, c + .055, 0, .09, C1 + .08, C1 + .86, 'bti')
cornice(-HALF, HALF, C1); cornice(-HALF, HALF, C2, d=.4)
# the ledge over the second cornice
box(WHITE, -HALF, HALF, -.75, .06, C2, LEDGE, 'b')
box(WHITE, -HALF - .06, HALF + .06, -.75, .12, LEDGE - .08, LEDGE + .04)
# the middle: Our Lady's niche, then the great bell under its curved gable and the cross
niche = arch(0, .84, 11.15, 12.35, 10)
plate(WHITE, [(-2.28, LEDGE), (2.28, LEDGE), (2.28, C3), (-2.28, C3)], [niche], -.75, .05, SKYB)
plate(SKYB, niche, v0=-.6, v1=-.45, back=False); lathe('#dfe9ee', 0, -.2, 11.15, [(.2, 0), (.21, .35), (.13, .75), (.14, .9), (.1, 1.02), (.02, 1.15)], 8)
box(WHITE, -.62, .62, 0, .24, 10.98, 11.12); box(BLUE, -.5, .5, .05, .12, 10.62, 10.78, 'i')
for s in sides: box(WHITE, s * 1.95 - .24, s * 1.95 + .24, 0, .2, LEDGE, C3 - .4, 'bi'); box(WHITE, s * 1.95 - .3, s * 1.95 + .3, 0, .26, C3 - .72, C3 - .4, 'i')
ring(niche, .15, .13, 12.3); cornice(-2.28, 2.28, C3, .05, .3, -.75)
bell = arch(0, 1.75, C3 + .12, 15.95, 14)
G0 = 16.3                          # where the bell stage's own cornice sits
prof = [(1.95, G0), (1.86, G0 + .34), (1.62, G0 + .52), (1.32, G0 + .72), (1.06, G0 + 1.02), (.9, G0 + 1.4), (.82, G0 + 1.72)]
plate(WHITE, [(-1.86, C3), (1.86, C3), (1.86, G0 - .02)] + prof + [(-a, b) for a, b in prof[::-1]] + [(-1.86, G0 - .02)], [bell], -.7, .05, CREAM)
ring(bell, .16, .14, 15.9)
for s in sides:
    box(WHITE, s * 1.5 - .3, s * 1.5 + .3, 0, .2, C3, G0 - .3, 'bi'); box(WHITE, s * 1.52 - .48, s * 1.52 + .48, -.8, .34, G0 - .3, G0 - .1); lathe(WHITE, s * 1.78, -.3, G0 - .1, [(.2, 0), (.26, .16), (.2, .36), (.05, .5)], 8)
    for j in range(len(prof) - 1):   # the raised edge of the gable
        (a, b), (c, d) = prof[j], prof[j + 1]; add(WHITE, [W(s * a, .05, b), W(s * c, .05, d), W(s * (a - .16), .16, b - .06), W(s * (c - .14), .16, d - .1), W(s * a, .16, b), W(s * c, .16, d)], [(0, 1, 5, 4), (4, 5, 3, 2)], [D(s, 0, 1), D(0, 1, 0)])
box(WHITE, -1.0, 1.0, -.85, .22, G0 + 1.72, G0 + 1.9); box(WHITE, -.66, .66, -.7, .06, G0 + 1.9, G0 + 2.5); box(WHITE, -.8, .8, -.8, .16, G0 + 2.5, G0 + 2.62)
for s in sides: lathe(WHITE, s * .82, -.32, G0 + 1.9, [(.16, 0), (.2, .12), (.04, .42)], 7)
lathe(WHITE, 0, -.32, G0 + 2.62, [(.48, 0), (.5, .1), (.3, .28), (.36, .5), (.42, .72), (.34, .95), (.16, 1.1), (.18, 1.18), (.05, 1.26)], 10)
top = G0 + 3.86
box(CREAM, -.065, .065, -.385, -.255, top - .05, top + 1.25); box(CREAM, -.42, .42, -.385, -.255, top + .68, top + .82)
for a, b in ((0, 1.28), (.45, .75), (-.45, .75)): box(CREAM, a - .11, a + .11, -.4, -.24, top + b - .11, top + b + .11)
def bellAt(u, v, h, r):           # hung from a red beam
    lathe(BRONZE, u, v, h, [(r, 0), (r * .93, r * .12), (r * .74, r * .5), (r * .6, r * 1.05), (r * .5, r * 1.35), (r * .2, r * 1.5)], 12); lathe(DARK, u, v, h + .02, [(r * .8, .0), (.01, .01)], 8)
    lathe(DARK, u, v, h - r * .2, [(.05, 0), (.09, .08), (.03, .2), (.03, r)], 6)
bellAt(0, -.32, 14.25, .66); box(RED, -.86, .86, -.45, -.2, 15.3, 15.55); box(RED, -.3, .3, -.4, -.24, 15.22, 15.95)
# ---- the two towers: open belfries with a balustrade and four urns on top ----
for s in sides:
    a, b = sorted((s * HALF, s * (HALF - TW))); m = (a + b) / 2; o = arch(m, .95, LEDGE + .1, 12.1, 10); back = -TW
    box(WHITE, a, b, back, -.7, 0, LEDGE, 'b')                                     # its body behind the front
    plate(WHITE, [(a, LEDGE), (b, LEDGE), (b, C3), (a, C3)], [o], -.35, .03, CREAM)
    plate(WHITE, [(a, LEDGE), (b, LEDGE), (b, C3), (a, C3)], [o], back, back + .35, CREAM)
    os = [(v - m + (back + 0.03) / 2, h) for v, h in o]
    for d0 in (a, b - .35): plate(WHITE, [(back + .35, LEDGE), (-.35, LEDGE), (-.35, C3), (back + .35, C3)], [os], d0, d0 + .35, CREAM, 'v')
    box(SHADE, a + .3, b - .3, back + .3, -.3, C3 - .2, C3 - .1)
    for e in (a + .24, b - .24):
        box(WHITE, e - .24, e + .24, .02, .17, LEDGE, C3 - .4, 'bi'); box(WHITE, e - .29, e + .29, .02, .22, C3 - .72, C3 - .4, 'i')
    for v in (-.3, back + .3):
        q = s * (HALF + .13); box(WHITE, min(q, s * HALF), max(q, s * HALF), v - .24, v + .24, LEDGE, C3 - .4, 'b')
    for dv, h0, h1 in ((.36, C3 - .13, C3), (.24, C3 - .27, C3 - .13), (.12, C3 - .44, C3 - .27)): box(WHITE, a - dv, b + dv, back - dv, .03 + dv, h0, h1)
    bellAt(m, back / 2, 11.05, .4); box(RED, a + .3, b - .3, back / 2 - .08, back / 2 + .08, 11.75, 11.92)
    for (p, q, r, t) in ((a, b, -.13, .05), (a, b, back - .05, back + .13), (a - .05, a + .13, back, 0), (b - .13, b + .05, back, 0)):
        box(WHITE, p, q, r, t, C3, C3 + .14, 'b'); box(WHITE, p, q, r, t, C3 + .86, C3 + 1.02); L = max(q - p, t - r); n = 8
        for k in range(1, n):
            c = k / n * L; (cu, cv) = (p + c, (r + t) / 2) if q - p > 1 else ((p + q) / 2, r + c)
            box(WHITE, cu - .065, cu + .065, cv - .065, cv + .065, C3 + .14, C3 + .86, 'bt')
            lathe(WHITE, cu, cv, C3 + 1.02, [(.085, 0), (.06, .12), (.01, .24)], 4)
    for cu in (a + .06, b - .06):
        for cv in (-.05, back + .05): box(WHITE, cu - .2, cu + .2, cv - .2, cv + .2, C3, C3 + 1.1, 'b'); urn(cu, cv, C3 + 1.1, 1.05)
    # the scrolls that step down from the middle to the towers
    i0, i1 = 2.28, HALF - TW; cv = [(i0, 12.75), (i0 + .16, 12.6), (i0 + .2, 12.25), (i0 + .42, 12.1), (i0 + .48, 11.7), (i0 + .72, 11.5), (i0 + .84, 11.2), (i1, 11.05)]
    pts = [(s * i0, LEDGE)] + [(s * x, y) for x, y in cv] + [(s * i1, LEDGE)]; plate(WHITE, pts, v0=-.6, v1=-.05)
    plate(CREAM, [(s * (i0 + .62) + .3 * math.cos(k / 12 * 2 * math.pi), 10.72 + .3 * math.sin(k / 12 * 2 * math.pi)) for k in range(12)], v0=-.05, v1=.05, back=False)
# the three broad steps at the doors, their corners cut
for k in range(3):
    w, d, h = 4.75 - k * .32, 2.5 - k * .36, .14 * (k + 1); c = .9
    P = [(-w, 0), (-w, d - c), (-w + c, d), (w - c, d), (w, d - c), (w, 0)]; n = len(P)
    add(CREAM, [W(a, b, h) for a, b in P], [tuple(range(n))], (0, 0, 1)); add(SHADE, [W(a, b, z) for z in (h - .14, h) for a, b in P], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], mid=W(0, 0, h - .07))

# ============ behind the front: the nave under its long tiled roof, a chapel on the south, a low aisle on the north ============
NU, EAVE, RIDGE, VB = 6.1, 8.7, 13.1, -41.6
box(WHITE, -NU, NU, VB, -.7, 0, EAVE, 'b')
def gable(u0, u1, v0, v1, e, r, over=.45, hip=0.):
    """A tiled roof, its ridge running east to west, the back end hipped."""
    m = (u0 + u1) / 2; k = (r - e) / ((u1 - u0) / 2); a, b, z = u0 - over, u1 + over, e - over * k; vb = v0 - (over if hip else 0)
    P = [W(a, v1, z), W(b, v1, z), W(m, v1, r), W(a, vb, z), W(b, vb, z), W(m, v0 + hip, r)]
    add(TILE, P, [(0, 2, 5, 3), (2, 1, 4, 5), (3, 5, 4)], (0, 0, 1)); add(SHADE, [(x, y, h - .14) for x, y, h in P], [(3, 5, 2, 0), (5, 4, 1, 2), (4, 5, 3)], (0, 0, -1))
    n = len(P); add(SHADE, P + [(x, y, h - .14) for x, y, h in P], [(0, 3, 3 + n, n), (4, 1, 1 + n, 4 + n), (3, 4, 4 + n, 3 + n)], mid=W(m, (v0 + v1) / 2, z))
    for (q, w) in ((P[2], P[5]), (P[5], P[3]), (P[5], P[4])):       # the ridge tiles, bedded in lime
        d = Vector(w) - Vector(q); s_ = Vector((-d.y, d.x, 0)).normalized() * .15; up = Vector((0, 0, .12)); q, w = Vector(q), Vector(w)
        add('#b9795c', [tuple(x) for x in (q - s_, q + up, q + s_, w - s_, w + up, w + s_)], [(0, 1, 4, 3), (1, 2, 5, 4)], (0, 0, 1))
gable(-NU, NU, VB, -.7, EAVE, RIDGE, hip=5.)
for s in sides:
    for k in range(6):
        v = -6.5 - k * 6.2; e = s * NU
        box(WHITE, *sorted((e, e + s * .3)), v + 2.6, v + 3.2, 0, EAVE - .3, 'b'); box(CREAM, *sorted((e, e + s * .1)), v - .85, v + .85, 4.55, 7.15); box(RED, *sorted((e, e + s * .14)), v - .62, v + .62, 4.8, 6.9)
    box(WHITE, *sorted((s * NU, s * (NU + .25))), VB, -3.4, EAVE - .45, EAVE - .1)
# the chapel (its ridge runs north to south) and the aisle's lean-to
def cross(u0, u1, v0, v1, e, r):
    m = (v0 + v1) / 2; box(WHITE, min(u0, u1), max(u0, u1), v0, v1, 0, e, 'b'); s = 1 if u1 > u0 else -1; o = .4; k = (r - e) / ((v1 - v0) / 2); z = e - o * k; q = u1 + s * o
    P = [W(u0 - s * 4, v0 - o, z), W(u0 - s * 4, v1 + o, z), W(u0 - s * 4, m, r), W(q, v0 - o, z), W(q, v1 + o, z), W(q - s * 1.8, m, r)]
    f = [(1, 4, 5, 2), (3, 0, 2, 5), (4, 3, 5)]; add(TILE, P, f, (0, 0, 1)); add(SHADE, [(a, b, c - .13) for a, b, c in P], f, (0, 0, -1))
    box(RED, *sorted((u1, u1 + s * .06)), m - .5, m + .5, 2.2, 4.0)
cross(NU, 9.6, -21, -13.5, 6.0, 9.0)
box(WHITE, -8.7, -NU, -30, -4.2, 0, 4.2, 'b'); add(TILE, [W(-9.1, -3.9, 4.0), W(-9.1, -30.3, 4.0), W(-NU, -30.3, 6.1), W(-NU, -3.9, 6.1)], [(0, 1, 2, 3)], (0, 0, 1)); add(SHADE, [W(-9.1, -3.9, 3.9), W(-9.1, -30.3, 3.9), W(-NU, -30.3, 6.0), W(-NU, -3.9, 6.0)], [(3, 2, 1, 0)], (0, 0, -1))
for v in (-8, -14, -20, -26): box(RED, -8.76, -8.7, v - .5, v + .5, 1.4, 3.0)
# the raking buttress at the north tower's foot
plate(WHITE, [(-4.6, 0), (-3.0, 0), (-3.0, 2.6), (-3.3, 2.6)], v0=-8.6, v1=-6.95, plane='v')

# ============ the terrace and the zig-zag stairway ============
L = [0, -3.0, -5.7, -8.1, -10.1]; V = [9.25, 15., 20.5, 27.4, 35.7]; IN, OUT, EDGE, FOOT, VF = 3.8, 9.4, 15.5, -11.3, 54.   # (FOOT: the road; VF: where the lowest terrace ends)
def H(u, v):
    a = abs(u)
    if v < V[0]: return 0
    for k in range(4):
        if v < V[k + 1]:
            hi, lo = L[k], L[k + 1]; t = min(1, max(0, (a - IN) / (OUT - IN))); return lo + (hi - lo) * t if k % 2 == 0 else hi + (lo - hi) * t
    return L[4]
def floor(u0, u1, v0, v1, h): add(STONE, [W(u0, v0, h), W(u1, v0, h), W(u1, v1, h), W(u0, v1, h)], [(3, 2, 1, 0)], (0, 0, 1))
floor(-EDGE, EDGE, -12, V[0], 0); floor(-EDGE, EDGE, V[4], VF, L[4])
for k in range(4):
    v0, v1 = V[k], V[k + 1]; inner, outer = (L[k + 1], L[k]) if k % 2 == 0 else (L[k], L[k + 1])
    floor(-IN, IN, v0, v1, inner); [floor(*sorted((s * OUT, s * EDGE)), v0, v1, outer) for s in sides]
    n = round(abs(outer - inner) / .165); st = (OUT - IN) / n; dh = (outer - inner) / n
    for s in sides:
        for j in range(n):            # real steps: the tread j is at the height reached so far
            a, b = IN + j * st, IN + (j + 1) * st; h = inner + dh * (j + (1 if dh > 0 else 0)); g = h - dh if dh > 0 else h + dh; e = a if dh > 0 else b
            floor(*sorted((s * a, s * b)), v0, v1, h)
            q = [W(s * e, v0, min(h, g)), W(s * e, v1, min(h, g)), W(s * e, v1, max(h, g)), W(s * e, v0, max(h, g))]
            add(RISER, q, [(0, 1, 2, 3)], D(-s if dh > 0 else s, 0, 0))
PARA = .95
def parapet(us, v, low=None):
    """A white wall along v, from the flight below to a pierced railing over the flight above, following it up and down."""
    up, dn = (lambda u: H(u, v - .01)), (lambda u: H(u, v + .01)); a, b = us[0], us[-1]; T = .22
    plate(WHITE, [(a, dn(a) - .35), *[(u, dn(u) - .35) for u in (low or us)[1:-1]], (b, dn(b) - .35), *[(u, up(u) + .3) for u in us[::-1]]], v0=v - T, v1=v + T)
    # the railing: lozenges cut through it, a coping on top
    n = max(2, round((b - a) / .62)); holes = []
    for k in range(n):
        c = a + (k + .5) * (b - a) / n; w = .2
        if min(abs(c - u) for u in us) < .3: continue
        y = up(c) + .56; g = (up(c + .1) - up(c - .1)) / .2; holes.append([(c - w, y - g * w), (c, y - .2), (c + w, y + g * w), (c, y + .2)])
    plate(WHITE, [(a, up(a) + .3), *[(u, up(u) + .3) for u in us[1:-1]], (b, up(b) + .3), *[(u, up(u) + PARA - .1) for u in us[::-1]]], holes, v - .11, v + .11, SHADE)
    for p, q in zip(us, us[1:]):
        add(WHITE, [W(p, v - .2, up(p) + PARA), W(q, v - .2, up(q) + PARA), W(q, v + .2, up(q) + PARA), W(p, v + .2, up(p) + PARA), W(p, v - .2, up(p) + PARA - .13), W(q, v - .2, up(q) + PARA - .13), W(q, v + .2, up(q) + PARA - .13), W(p, v + .2, up(p) + PARA - .13)], [(3, 2, 1, 0), (7, 6, 2, 3), (0, 1, 5, 4), (4, 5, 6, 7)], [(0, 0, 1), D(0, 1, 0), D(0, -1, 0), (0, 0, -1)])
        add(WHITE, [W(p, v - .26, up(p) + .3), W(q, v - .26, up(q) + .3), W(q, v + .26, up(q) + .3), W(p, v + .26, up(p) + .3), W(p, v - .26, up(p) + .18), W(q, v - .26, up(q) + .18), W(q, v + .26, up(q) + .18), W(p, v + .26, up(p) + .18)], [(3, 2, 1, 0), (7, 6, 2, 3), (0, 1, 5, 4), (4, 5, 6, 7)], [(0, 0, 1), D(0, 1, 0), D(0, -1, 0), (0, 0, -1)])
    for u in us:                      # a post with an urn where it turns, and at each end
        h = up(u); box(WHITE, u - .27, u + .27, v - .27, v + .27, min(h, dn(u)) - .3, h + PARA + .12, 'b'); box(WHITE, u - .34, u + .34, v - .34, v + .34, h + PARA + .06, h + PARA + .16); urn(u, v, h + PARA + .16, 1.15)
parapet([-OUT, 0, OUT], V[0], [-OUT, -IN, IN, OUT]); parapet([-OUT, -IN, 0, IN, OUT], V[2]); parapet([-OUT, -IN, 0, IN, OUT], V[4])
for k in (1, 3):
    for s in sides: parapet(sorted((s * IN, s * OUT, s * (EDGE - .2))), V[k])
# the outer walls: brown laterite under a white coping, down to the ground
DEEP = -12.6
for s in sides:
    lv = [(-12, V[1], 0), (V[1], V[3], L[2]), (V[3], VF, L[4])]
    for v0, v1, h in lv:
        q = sorted((s * (EDGE - .4), s * EDGE)); box(LATER, *q, v0, v1, DEEP, h + .55, 'b'); q = sorted((s * (EDGE - .48), s * (EDGE + .08))); box(WHITE, *q, v0, v1, h + .55, h + .72)
        n = max(1, round((v1 - v0) / 7))
        for k in range(n + 1): v = min(v1 - .3, max(v0 + .3, v0 + (v1 - v0) * k / n)); box(WHITE, s * (EDGE - .2) - .26, s * (EDGE - .2) + .26, v - .26, v + .26, h, h + .95, 'b'); lathe(WHITE, s * (EDGE - .2), v, h + .95, [(.12, 0), (.2, .14), (.2, .28), (.03, .44)], 7)
box(LATER, -EDGE, EDGE, -12.4, -12, DEEP, .0); box(LATER, -9.6, 10.2, VB - 1.2, -12.4, DEEP, -.02); box(STONE, -9.6, 10.2, VB - 1.2, -12.4, -.03, 0, 'b')
for s in sides: q = sorted((s * 9.6, s * (EDGE - .2))); box(WHITE, *q, -12.4, -12.1, 0, .72, 'b')
box(WHITE, 14.6, 15.4, -9.4, -8.6, 0, 3.0, 'b'); box(WHITE, 14.45, 15.55, -9.55, -8.45, 3.0, 3.15); urn(15, -9, 3.15, 1.7)      # the tall post at the terrace's south-east corner
# the lowest terrace's front: a white railing with ways through at both ends, and broad laterite steps down to the road
n = 8; d = (L[4] - FOOT + .25) / n
for k in range(n):
    h = L[4] - k * d; v = VF + k * .34
    if k: add(STONE, [W(-EDGE, v - .34, h), W(EDGE, v - .34, h), W(EDGE, v, h), W(-EDGE, v, h)], [(3, 2, 1, 0)], (0, 0, 1))
    add(LATER, [W(-EDGE, v, h - d), W(EDGE, v, h - d), W(EDGE, v, h), W(-EDGE, v, h)], [(0, 1, 2, 3)], D(0, 1, 0))
for s in sides: q = sorted((s * (EDGE - .4), s * EDGE)); plate(LATER, [(VF, DEEP), (VF + n * .34, DEEP), (VF + n * .34, L[4] - n * d + .3), (VF, L[4] + .4)], v0=q[0], v1=q[1], plane='v')
GATE = 11.6
for h0, h1 in ((.12, .2), (.95, 1.03)): box(WHITE, -GATE, GATE, VF - .75, VF - .69, L[4] + h0, L[4] + h1)
for k in range(94): u = -GATE + k * GATE * 2 / 93; box(WHITE, u - .02, u + .02, VF - .74, VF - .7, L[4], L[4] + 1.0, 'bt')
for k in range(6): u = -GATE + k * GATE * 2 / 5; box(WHITE, u - .16, u + .16, VF - .88, VF - .56, L[4], L[4] + 1.25, 'b'); lathe(WHITE, u, VF - .72, L[4] + 1.25, [(.08, 0), (.17, .13), (.03, .32)], 7)
# ---- Our Lady on her pedestal, the blue balcony round it ----
sv = V[2] + .75; h1 = L[1]
def ngon(col, r, h0, h1, n=8, v=sv, cap=True, r1=None):
    r1 = r if r1 is None else r1; A = [(k + .5) / n * 2 * math.pi for k in range(n)]; vs = [W(r * math.cos(a), v + r * math.sin(a), h0) for a in A] + [W(r1 * math.cos(a), v + r1 * math.sin(a), h1) for a in A]
    fs = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + ([tuple(range(n, 2 * n))] if cap else [])
    add(col, vs, fs, mid=W(0, v, (h0 + h1) / 2)) if cap else add(col, vs, fs)
ngon(WHITE, 1.05, L[3], L[1] - .5); ngon(WHITE, 1.05, L[1] - .9, L[1] - .15, r1=1.75); ngon(BLUE, 1.75, L[1] - .15, L[1] + .95, cap=False); ngon(BLUE, 1.86, L[1] + .9, L[1] + 1.02, cap=False); ngon(WHITE, 1.84, L[1] - .2, L[1] - .08); ngon(GREEN, 1.6, L[1] - .1, L[1] + .25)
for k in range(8): a = k / 8 * 2 * math.pi; lathe('#dbe7f2', 1.66 * math.cos(a), sv + 1.66 * math.sin(a), L[1] + .28, [(.16, 0), (.2, .22), (.16, .46)], 5)
S0 = L[1]
for r, a, b in ((.85, 0, .35), (.74, .35, .5), (.62, .5, 2.35), (.74, 2.35, 2.48), (.86, 2.48, 2.62), (.66, 2.62, 2.85)): box(WHITE, -r, r, sv - r, sv + r, S0 + a, S0 + b)
for a, b, c, e in ((-.36, .36, .62, .66),): box(CREAM, a, b, sv + c, sv + e, S0 + .85, S0 + 2.0, 'i')
z = S0 + 2.85
lathe(SKYB, 0, sv, z, [(.34, 0), (.32, .12), (.3, .16)], 9); lathe('#eef2f4', 0, sv, z + .16, [(.31, 0), (.27, .45), (.2, .85), (.24, 1.15), (.17, 1.32), (.07, 1.38)], 9); lathe(SKIN, 0, sv + .02, z + 1.5, [(.05, 0), (.11, .07), (.11, .18), (.03, .27)], 8)
for s in sides: add(BLUE, [W(s * .1, sv - .05, z + 1.72), W(s * .34, sv + .02, z + 1.3), W(s * .4, sv + .06, z + .35), W(0, sv - .34, z + .2), W(0, sv - .2, z + 1.82)], [(0, 1, 2, 3, 4)]); add('#eef2f4', [W(s * .06, sv + .2, z + 1.05), W(s * .3, sv + .08, z + 1.22), W(s * .24, sv + .05, z + 1.0)], [(0, 1, 2)])
for k in range(12):
    a, b = (q / 12 * 2 * math.pi for q in (k, k + 1)); r = .3; add(GOLD, [W(r * math.cos(a), sv - .06, z + 1.68 + r * math.sin(a)), W(r * math.cos(b), sv - .06, z + 1.68 + r * math.sin(b)), W(.25 * math.cos(b), sv - .06, z + 1.68 + .25 * math.sin(b)), W(.25 * math.cos(a), sv - .06, z + 1.68 + .25 * math.sin(a))], [(0, 1, 2, 3)])
ngon(WHITE, 2.2, L[3], L[3] + .3, v=sv + .7); ngon(GREEN, 2.0, L[3] + .28, L[3] + .4, v=sv + .7)          # the planter at its foot, a white fence round it
for k in range(24):
    a = k / 24 * 2 * math.pi; u, v = 2.1 * math.cos(a), sv + .7 + 2.1 * math.sin(a)
    if v > V[2] + .4: box(WHITE, u - .035, u + .035, v - .035, v + .035, L[3] + .3, L[3] + .95, 'b')
ngon(WHITE, 2.14, L[3] + .82, L[3] + .9, v=sv + .7, cap=False)
# ---- the black cross and the flower pots on the lowest wall, the small blue bowl under them ----
cv, ch = V[4], L[3] + PARA + .16
box(WHITE, -.5, .5, cv - .4, cv + .4, L[3], ch + .1); box(BLACK, -.07, .07, cv - .07, cv + .07, ch, ch + 1.9); box(BLACK, -.5, .5, cv - .07, cv + .07, ch + 1.2, ch + 1.34)
for k in range(9):
    u = -3.2 + k * .8
    if abs(u) < .6: continue
    lathe('#a5502f', u, cv, L[3] + PARA, [(.1, 0), (.16, .24), (.17, .28)], 7); lathe(GREEN2 if k % 2 else GREEN, u, cv, L[3] + PARA + .25, [(.1, 0), (.24, .18), (.2, .4), (.04, .58)], 6)
lathe(BLUE, 0, cv + .3, L[3] - .9, [(.06, 0), (.3, .22), (.46, .5), (.5, .62)], 10)
# ---- bushes along the terrace's railing and at the door ----
import random; random.seed(7)
def bush(u, v, h, r):
    for k in range(3): a = random.random() * 6.28; q = r * .45; lathe(GREEN if k % 2 else GREEN2, u + q * math.cos(a), v + q * math.sin(a), h, [(r * .45, 0), (r * .72, r * .35), (r * .6, r * .8), (r * .2, r * 1.1)], 6)
for k in range(15):
    if k not in (5, 9): bush(-8.6 + k * 1.22, V[0] - .75, 0, .42 + random.random() * .22)
bush(-5.9, 1.0, 0, .75)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0
for col, (vs, fs) in parts.items():
    if col[-1] != '*':               # corners shared: a much smaller file
        ids = {}; vs2 = []; f2 = []
        for f in fs:
            g = []
            for i in f:
                k = tuple(round(x, 4) for x in vs[i])
                if k not in ids: ids[k] = len(vs2); vs2.append(k)
                if ids[k] not in g: g.append(ids[k])
            if len(g) > 2: f2.append(g)
        vs, fs = vs2, f2
    me = bpy.data.meshes.new(col); me.from_pydata(vs, [], fs); me.update(); tris += sum(len(f) - 2 for f in fs)
    col = col[:7]; m = bpy.data.materials.get(col) or bpy.data.materials.new(col); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .85; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'church.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('CHURCH', tris, 'triangles', out.stat().st_size // 1024, 'KB')
