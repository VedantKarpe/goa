"""The Basilica of Bom Jesus, Old Goa, for the 3D game: the church, its tower, and the Professed House beside it.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_bomjesus.py

writes web/public/models/bomjesus.glb. Blender x = east, y = north, z = up, metres; the origin is 15.50091, 73.91165
(place-book/outlines/bom-jesus.json) at ground level.

In here: s along the church from its west front (+ east), t across it from the north wall (+ north), h up. The church
stands 16.1 degrees off the axes, as OpenStreetMap relation 3569663 draws it.

Where the sizes come from
- Plan: the OpenStreetMap outline. Front 22.6 m wide (published: 75 ft = 22.9 m).
- Heights, bays, windows, buttresses, tower, roofs: measured in the user's photographs 1, 2 and 3. One camera was fitted
  to each, all three together, on the outline's corners; they agree to a pixel or two (about 0.5 m). Photograph 2 turned
  out to be squashed to 79 % of its height. Cornices 8.8, 14.5 and 19.3 m; nave ridge 26.2; tower's cornice 34.4, its
  urns 36.4; the front gable's peak 27.7. The published height of the front, 78.5 ft (23.9 m), is lower than the nave's
  own ridge measures in the photographs, so the photographs were followed.
- The buttresses are not in the map's outline: they reach 8 m out, as far as the low block with the lean-to roof.
- The west front is in NO photograph supplied. Written sources only: three storeys and three bays divided by laterite
  pilasters, the rest in dark Bassein basalt (Sahapedia, after P. Varela Gomes); a main door and two smaller ones, each
  with Corinthian columns carrying a pediment (goa.gov.in); three large windows over them and three round ones above
  (Herald Goa); a gable with a rectangular tablet bearing IHS. The tablet's size, its urns and the wall behind it are
  measured from the back in photographs 1 to 3. The openings' exact sizes and places on the front are estimates.
- Also estimates: the Professed House's inner and south ranges (outline real, heights as its north side), every south side.
"""
import bpy, math, pathlib, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
A0 = (-29.9, 15.8); TH = math.radians(-16.088); CO, SI = math.cos(TH), math.sin(TH)      # the front's north corner, from the outline
W = lambda s, t, h: (A0[0] + s * CO - t * SI, A0[1] + s * SI + t * CO, h)
LAT, LATP, LATL, STAIN, DARK = '#8b5642', '#7d4b3b', '#a26d54', '#5c4136', '#453834'     # laterite: wall, pilaster, the paler low block, stained, blackened ledges
TILE, RIDGE, LIME, BASALT, BASL = '#5d534f', '#766a63', '#97897c', '#5a514a', '#7a6e64'
WHITE, CREAM, SHADE, FRAME, GLASS, WOOD, HOLE = '#f0ede4', '#e6d6ae', '#d5cfc2', '#6b4639', '#2b2f36', '#4a2e22', '#191616'
DEEP = -4.
parts = {}; random.seed(5)


def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look along `want` (one direction, or one a face), or away from the point `mid`."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        d = (c - Vector(mid)) if mid is not None else Vector(want[k] if isinstance(want, list) else want)
        way = f if nrm.dot(d) >= 0 else f[::-1]; n = len(V); V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))


class Wall:
    """A wall seen from outside: a along it from (s, t) in the direction e, d out of it along n, h up."""
    def __init__(w, s, t, e, n): w.s, w.t, w.e, w.n = s, t, e, n
    def p(w, a, d, h): return W(w.s + a * w.e[0] + d * w.n[0], w.t + a * w.e[1] + d * w.n[1], h)
    def v(w, a, d, h): x, y = a * w.e[0] + d * w.n[0], a * w.e[1] + d * w.n[1]; return (x * CO - y * SI, x * SI + y * CO, h)
G = Wall(0, 0, (1, 0), (0, 1))              # the plain (s, t) frame, for whatever is not on a wall


def box(w, col, a0, a1, d0, d1, h0, h1, no=''):
    """`no`: faces left out as they never show (b bottom, t top, i inner, o outer, l, r ends)."""
    p = [w.p(a, d, h) for h in (h0, h1) for d in (d0, d1) for a in (a0, a1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'i': (0, 4, 5, 1), 'o': (2, 3, 7, 6), 'l': (0, 2, 6, 4), 'r': (1, 5, 7, 3)}
    add(col, p, [q for k, q in f.items() if k not in no], mid=w.p((a0 + a1) / 2, (d0 + d1) / 2, (h0 + h1) / 2))


def plate(w, col, outer, holes=(), d0=0., d1=.5, inner=None, back=False):
    """A slab cut to an outline of (a, h) points, with openings right through it."""
    area = lambda q: sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))
    outer = list(outer) if area(outer) > 0 else list(outer)[::-1]; hs = [list(h) if area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [outer, *hs]; flat = [q for l in loops for q in l]; tri = tessellate_polygon([[Vector((a, h, 0)) for a, h in l] for l in loops])
    add(col, [w.p(a, d1, h) for a, h in flat], tri, w.v(0, 1, 0))
    if back: add(col, [w.p(a, d0, h) for a, h in flat], tri, w.v(0, -1, 0))
    for k, l in enumerate(loops):
        n = len(l); vs = [w.p(a, d, h) for d in (d0, d1) for a, h in l]
        add(inner if k and inner else col, vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [w.v(l[(i + 1) % n][1] - l[i][1], 0, l[i][0] - l[(i + 1) % n][0]) for i in range(n)])


def lathe(w, col, a, d, h, prof, n=8):
    vs, fs = [], []
    for r, z in prof:
        for k in range(n): q = k / n * 2 * math.pi; vs.append(w.p(a + r * math.cos(q), d + r * math.sin(q), h + z))
    for j in range(len(prof) - 1):
        for k in range(n): q = (k + 1) % n; fs.append((j * n + k, j * n + q, (j + 1) * n + q, (j + 1) * n + k))
    fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n))); add(col, vs, fs, mid=w.p(a, d, h + sum(p[1] for p in prof) / len(prof)))


rect = lambda a, wd, h0, h1: [(a - wd / 2, h0), (a + wd / 2, h0), (a + wd / 2, h1), (a - wd / 2, h1)]
def arch(a, wd, h0, top, n=10): r = wd / 2; return [(a - r, h0), (a + r, h0)] + [(a + r * math.cos(k / n * math.pi), top - r + r * math.sin(k / n * math.pi)) for k in range(n + 1)]
def oval(a, h, rx, ry, n=16, e=1.): return [(a + rx * math.copysign(abs(math.cos(k / n * 2 * math.pi)) ** e, math.cos(k / n * 2 * math.pi)), h + ry * math.copysign(abs(math.sin(k / n * 2 * math.pi)) ** e, math.sin(k / n * 2 * math.pi))) for k in range(n)]


def cornice(w, a0, a1, h, l=1, r=1, d=.46, col=DARK, low=LAT):
    """A moulded ledge, blackened on top, its top at h; l, r: 1 to go round an outer corner, 0 to stop."""
    for dv, x, y, c in ((d, h - .16, h, col), (d * .68, h - .34, h - .16, col), (d * .36, h - .56, h - .34, low)): box(w, c, a0 - dv * l, a1 + dv * r, 0, dv, x, y, 'i')
    box(w, low, a0 - .1 * l, a1 + .1 * r, 0, .1, h - 1.22, h - 1.08, 'i')


def pilaster(w, a, h0, h1, wd=1.0, d=.2, col=LATP, base=.5):
    """A flat pilaster from h0 up into the ledge whose top is at h1; its foot and head stand out, and the ledge breaks forward over it."""
    box(w, col, a - wd / 2, a + wd / 2, 0, d, h0, h1 - .3, 'bit'); box(w, col, a - wd / 2 - .1, a + wd / 2 + .1, 0, d + .1, h0, h0 + base, 'bi')
    if random.random() < .6: box(w, STAIN, a - wd / 2 - .05, a + wd / 2 + .05, 0, d + .06, h1 - random.uniform(1.8, 3.2), h1 - 1.34, 'it')      # rain-blackened under its head
    box(w, col, a - wd / 2 - .1, a + wd / 2 + .1, 0, d + .1, h1 - 1.34, h1 - 1.06, 'i'); box(w, DARK, a - wd / 2 - .16, a + wd / 2 + .16, 0, .46 + d * .7, h1 - .3, h1 + .01, 'i')


def ped(w, a, wd, h, rise=.62, d=.26, col=DARK, fill=LATP):
    """A small pediment: a sill and two sloping ledges round a plain field."""
    r = wd / 2; box(w, col, a - r - .08, a + r + .08, 0, d, h, h + .13, 'i'); plate(w, fill, [(a - r, h + .13), (a + r, h + .13), (a, h + rise)], d0=0, d1=.08)
    for q in (-1, 1): plate(w, col, [(a + q * (r + .12), h + .1), (a + q * (r + .12), h + .25), (a, h + rise + .17), (a, h + rise)], d0=0, d1=d)


def surround(w, a, wd, h0, h1, f=.2, d=.12, col=LATP, sill=True):
    for q in (-1, 1): box(w, col, *sorted((a + q * wd / 2, a + q * (wd / 2 + f))), 0, d, h0, h1, 'ib')
    box(w, col, a - wd / 2 - f, a + wd / 2 + f, 0, d, h1, h1 + f, 'i')
    if sill: box(w, col, a - wd / 2 - f - .06, a + wd / 2 + f + .06, 0, d + .08, h0 - .16, h0, 'i')


def blind(w, a, wd, h0, h1, p=True):           # a blank panel in a raised frame under a pediment
    surround(w, a, wd, h0, h1, .16, .1)
    if p: ped(w, a, wd + .7, h1 + .32)
def pane(w, o, d=-.38, col=GLASS): plate(w, col, o, d0=d - .05, d1=d)
def bars(w, a, wd, h0, h1, n=4, d=-.14):
    for k in range(1, n): x = a - wd / 2 + wd * k / n; box(w, FRAME, x - .025, x + .025, d - .05, d, h0, h1, 'btilr')
    for k in (1, 2): y = h0 + (h1 - h0) * k / 3; box(w, FRAME, a - wd / 2, a + wd / 2, d - .06, d - .01, y - .03, y + .03, 'ilr')


def stain(w, a0, a1, h, most=1.9, col=STAIN):
    """Rain-blackening running down from under a ledge."""
    n = max(2, round((a1 - a0) / .55)); low = [(a0 + (a1 - a0) * k / n, h - random.uniform(.25, 1.) ** 2 * most) for k in range(n + 1)]
    plate(w, col, [(a0, h), (a1, h)] + low[::-1], d0=0, d1=.05)


def urn(w, a, d, h, s=1.):
    box(w, DARK, a - .3 * s, a + .3 * s, d - .3 * s, d + .3 * s, h, h + .14 * s, 'b')
    lathe(w, DARK, a, d, h + .14 * s, [(.13 * s, 0), (.1 * s, .16 * s), (.3 * s, .34 * s), (.36 * s, .52 * s), (.27 * s, .72 * s), (.06 * s, .84 * s)], 8)


def balustrade(w, a0, a1, h, posts, d=-.02, tall=.86, col=DARK, urns=True):
    """Between a0 and a1, on the ledge at h; `posts`: where the pedestals with their urns stand."""
    box(w, col, a0, a1, d - .2, d + .14, h, h + .14, 'b'); box(w, col, a0, a1, d - .2, d + .16, h + tall - .15, h + tall)
    n = round((a1 - a0) / .46)
    for k in range(n):
        x = a0 + (k + .5) * (a1 - a0) / n
        if min([abs(x - p) for p in posts] or [9]) > .42: box(w, LIME, x - .085, x + .085, d - .11, d + .06, h + .14, h + tall - .15, 'bt')
    for p in posts:
        box(w, col, p - .33, p + .33, d - .34, d + .3, h, h + tall + .08, 'b')
        if urns: urn(w, p, d - .02, h + tall + .08)


def sheet(col, pts, thick=.16, soffit=DARK):
    """A roof slope through (s, t, h) points, with its underside and edges."""
    n = len(pts); P = [W(*p) for p in pts]; Q = [(x, y, z - thick) for x, y, z in P]
    add(col, P, [tuple(range(n))], (0, 0, 1)); add(soffit, Q, [tuple(range(n))], (0, 0, -1))
    m = sum((Vector(p) for p in P), Vector((0, 0, 0))) / n; add(soffit, P + Q, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mid=tuple(m))
def cap(p, q, wd=.2, col=RIDGE):             # ridge tiles
    p, q = Vector(W(*p)), Vector(W(*q)); d = q - p; s = Vector((-d.y, d.x, 0)).normalized() * wd; u = Vector((0, 0, .1)); s1, s2 = s - Vector((0, 0, wd)), s + Vector((0, 0, wd)); add(col, [tuple(x) for x in (p - s2, p + u, p + s1, q - s2, q + u, q + s1)], [(0, 1, 4, 3), (1, 2, 5, 4)], (0, 0, 1))


def hip(s0, s1, t0, t1, eave, ridge, along='s', over=.5, ends=(1, 1), col=TILE, run=(0, 0)):
    """A tiled roof over a rectangle. `ends`: 1 hipped, 0 left as a gable (where it runs into something
    taller); `run`: how much further each end runs, into the next roof."""
    if along == 't': c0, c1, m0, m1 = t0, t1, s0, s1; P = lambda c, m, h: (m, c, h)
    else: c0, c1, m0, m1 = s0, s1, t0, t1; P = lambda c, m, h: (c, m, h)
    half = (m1 - m0) / 2; k = (ridge - eave) / half; z = eave - over * k; mid = (m0 + m1) / 2
    a, b = c0 - over * ends[0] - run[0], c1 + over * ends[1] + run[1]; ra, rb = c0 + half * ends[0] - run[0], c1 - half * ends[1] + run[1]; lo, hi = m0 - over, m1 + over
    if ra > rb: ra = rb = (ra + rb) / 2
    sheet(col, [P(a, lo, z), P(b, lo, z), P(rb, mid, ridge), P(ra, mid, ridge)]); sheet(col, [P(a, hi, z), P(b, hi, z), P(rb, mid, ridge), P(ra, mid, ridge)])
    if ends[0]: sheet(col, [P(a, lo, z), P(a, hi, z), P(ra, mid, ridge)])
    if ends[1]: sheet(col, [P(b, lo, z), P(b, hi, z), P(rb, mid, ridge)])
    if rb - ra > .1: cap(P(ra, mid, ridge), P(rb, mid, ridge))
    for e, x, r in ((ends[0], a, ra), (ends[1], b, rb)):
        if e: cap(P(x, lo, z), P(r, mid, ridge), .16); cap(P(x, hi, z), P(r, mid, ridge), .16)


C1, C2, C3 = 8.8, 14.5, 19.3                 # the three ledges that run right round the church
WB, TN = -22.6, 3.5                          # the nave's south wall; how far the transept comes out
S1, S2, S3 = 38.6, 48.3, 63.8                # the transept from S1 to S2, the choir behind it to S3
RT, RH = -11.3, 26.2                         # the nave's ridge

# ============ the nave's north side ============
N = Wall(0, 0, (1, 0), (0, 1)); PIL = [.62, 6.2, 11.7, 17.2, 22.7, 27.9, 33.2]; BAYS = [8.95, 14.45, 19.95, 25.3, 30.9, 36.1]
wins2 = [3.5, 9.3, 14.6, 20.2, 25.4, 31., 36.3]; low = [(14., 2.4, 3.2, 5.5), (25.4, 1.35, 2.8, 5.7), (31., 1.35, 2.8, 5.7), (36.2, 1.35, 2.8, 5.7)]
DOOR = arch(20., 2.3, 0, 5.4, 12)
holes = [oval(b, 16.8, .92, .69, 14, .7) for b in BAYS] + [rect(a, 1.15, 9.95, 13.1) for a in wins2] + [rect(a, w, x, y) for a, w, x, y in low] + [DOOR]
plate(N, LAT, [(0, DEEP), (S1, DEEP), (S1, C3), (0, C3)], holes, -.7, 0., STAIN)
for o in holes[:-1]: pane(N, o)
for b in BAYS: plate(N, LATP, oval(b, 16.8, 1.2, .94, 14, .7), [oval(b, 16.8, .92, .69, 14, .7)], 0, .14)
for a in wins2: surround(N, a, 1.15, 9.95, 13.1)
for a, w, x, y in low: surround(N, a, w, x, y); bars(N, a, w, x, y, 7 if w > 2 else 4); (ped(N, a, w + .9, y + .4) if w < 2 else None)
pane(N, DOOR, -.5, WOOD); plate(N, LATP, [(18.45, 0), (18.85, 0)] + arch(20., 2.3, 0, 5.4, 12)[:1:-1] + [(21.15, 0), (21.55, 0)] + [(20 + 1.55 * math.cos(k / 12 * math.pi), 4.25 + 1.55 * math.sin(k / 12 * math.pi)) for k in range(13)], d0=0, d1=.16)
ped(N, 20., 3.6, 6.35, .8, .34)
for a in PIL: pilaster(N, a, 0, C1); pilaster(N, a, C1, C2); pilaster(N, a, C2, C3)
for h, l in ((C1, 1), (C2, 1), (C3, 1)): cornice(N, 0, S1, h, l, 0)
for h, m in ((C1, 1.8), (C2, 1.6), (C3, 1.3)):
    for a, b in zip(PIL, PIL[1:] + [S1]): stain(N, a + .62, b - .62 if b < S1 else b, h - 1.22, m * .55)
balustrade(N, 0, S1, C3, PIL)
# ---- the three great sloping buttresses (put up in the 19th century) ----
PROF = [(0, 12.9), (2.2, 12.75), (3.6, 12.4), (4.8, 11.7), (5.9, 10.75), (6.9, 9.9), (7.7, 9.45), (8.05, 9.4)]
for a in (6.4, 17.3, 28.4):
    B = Wall(a - .95, 0, (0, 1), (-1, 0)); w = 1.9          # its side, along t
    plate(B, STAIN, [(0, DEEP), (8.05, DEEP), (8.05, 9.2)] + [(t, h - .15) for t, h in PROF[::-1]], d0=-w, d1=0, back=True)
    for (p, x), (q, y) in zip(PROF, PROF[1:]):
        v = [B.p(p, .12, x), B.p(q, .12, y), B.p(q, -w - .12, y), B.p(p, -w - .12, x)]; v += [(i, j, k - .24) for i, j, k in v]
        add(LIME, v, [(0, 1, 2, 3)], (0, 0, 1)); add(LIME, v, [(0, 1, 5, 4), (3, 2, 6, 7), (4, 5, 6, 7)], [B.v(0, 1, 0), B.v(0, -1, 0), (0, 0, -1)])
    box(B, LIME, 7.9, 8.2, -w - .12, .12, 9.16, 9.4, 'i'); box(G, STAIN, a - 1.12, a + 1.12, 6.6, 8.35, DEEP, 6.5, 'b'); box(G, DARK, a - 1.24, a + 1.24, 6.5, 8.48, 6.5, 6.72)

# ============ the transept and the low block in front of it ============
T = Wall(S1, TN, (1, 0), (0, 1)); L = S2 - S1
plate(T, LAT, [(0, DEEP), (L, DEEP), (L, C3), (0, C3)], d0=-.6, d1=0.); cornice(T, 0, L, C3, 1, 1)
for a in (2.45, 7.2): blind(T, a, 2.6, 15.6, 17.45)
for a in (.55, 4.85, L - .55): pilaster(T, a, C2, C3)
for a, b in ((1.1, 4.2), (5.5, 8.6)): stain(T, a, b, C3 - 1.22, .5)
balustrade(T, 0, L, C3, [.33, 4.85, L - .33])
for s, e in ((S2, 1), (S1, -1)):             # its two sides
    R = Wall(s, TN, (0, -1), (e, 0)); D = TN + 4.3 if e > 0 else TN
    plate(R, LAT, [(0, DEEP), (D, DEEP), (D, C3), (0, C3)], d0=-.6, d1=0.)
    for h in ((C1, C2, C3) if e > 0 else (C2, C3)): cornice(R, 0, D, h, 1 if h == C3 else 0, 0); stain(R, .2, D - .2, h - 1.22, .8)
    balustrade(R, 0, D, C3, [], tall=.86)
    if e > 0:
        for lo, hi in ((0, C1), (C1, C2), (C2, C3)):
            for a in (.5, 4.7): pilaster(R, a, lo, hi, .8)
            blind(R, 2.6, 1.3, lo + (2.9 if lo == 0 else 1.1), hi - 2.35)
LT = Wall(S1, 7.7, (1, 0), (0, 1)); EV, TOP = 14.3, 17.4
o = rect(4.9, 1.35, 3.1, 5.4); plate(LT, LATL, [(0, DEEP), (L, DEEP), (L, EV), (0, EV)], [o], -.6, 0., STAIN); pane(LT, o); surround(LT, 4.9, 1.35, 3.1, 5.4); ped(LT, 4.9, 2.1, 5.8, .5, col=LATP); ped(LT, 4.9, 1.9, 12.0, .55)
cornice(LT, 0, L, C1, 1, 1, d=.34, low=LATL)
for a in (.42, L - .42): box(LT, LATP, a - .42, a + .42, 0, .12, 0, C1 - .5, 'bi'); box(LT, LATP, a - .5, a + .5, 0, .2, C1 - 1.5, C1 - 1.2, 'i')
box(LT, DARK, 0, L, 0, .22, EV - .34, EV - .1, 'i')
SCR = [(0, 17.8), (.8, 17.7), (1.4, 17.3), (1.9, 16.7), (2.5, 16.1), (3.1, 15.6)]
for s, e in ((S2, 1), (S1, -1)):
    R = Wall(s, TN, (0, 1), (e, 0)); plate(R, LAT, [(0, DEEP), (4.2, DEEP), (4.2, EV - .2)] + [(3.1, 15.1)] + [(a, h - .1) for a, h in SCR[::-1]], d0=-.75, d1=0, back=True)
    cornice(R, 0, 4.2, C1, 0, 0, d=.34); box(R, DARK, 0, 4.2, 0, .24, EV - .3, EV, 'i')
    for (p, x), (q, y) in zip(SCR, SCR[1:]):
        v = [R.p(p, .1, x), R.p(q, .1, y), R.p(q, -.85, y), R.p(p, -.85, x)]; v += [(i, j, k - .2) for i, j, k in v]
        add(LIME, v, [(0, 1, 2, 3)], (0, 0, 1)); add(LIME, v, [(0, 1, 5, 4), (3, 2, 6, 7), (4, 5, 6, 7)], [R.v(0, 1, 0), R.v(0, -1, 0), (0, 0, -1)])
    if e > 0:
        blind(R, 2.1, 1.5, 2.6, 5.7); blind(R, 2.1, 1.5, C1 + 1.2, 12.1)
        for a in (.42, 3.78): box(R, LATP, a - .38, a + .38, 0, .14, 0, C1 - .5, 'bi'); box(R, LATP, a - .38, a + .38, 0, .14, C1, EV - .3, 'bi')
sheet(TILE, [(S1 - .3, TN, TOP), (S2 + .3, TN, TOP), (S2 + .3, 8.15, EV - .1), (S1 - .3, 8.15, EV - .1)])
sl = (TOP - EV + .1) / (8.15 - TN); v = [W(s, t, TOP - (t - TN) * sl + z) for z in (.2, 0) for s, t in ((43.2, TN), (44., TN), (44., 6.1), (43.2, 6.1))]; add(LIME, v, [(0, 1, 2, 3)], (0, 0, 1)); add(LIME, v, [(0, 3, 7, 4), (1, 2, 6, 5), (3, 2, 6, 7)], mid=W(43.6, 4.8, 15.9))

# ============ the choir block behind, with its own balustrade ============
K = Wall(S2, -4.3, (1, 0), (0, 1)); LK = S3 - S2; PK = [.5, 3.75, 7.35, 11.05, LK - .55]; KB = [2.1, 5.55, 9.0, 12.95]
kw = [rect(a, 1.3, 8.95 if up else 2.8, 10.9 if up else 5.4) for a in (KB[0], KB[2] - .35) for up in (0, 1)]
plate(K, LAT, [(0, DEEP), (LK, DEEP), (LK, C3), (0, C3)], kw, -.7, 0., STAIN)
for o in kw: pane(K, o)
for j, a in enumerate(KB):
    a = a - .35 if j == 2 else a; blind(K, a, 1.7, 15.7, 17.1)
    if j % 2: blind(K, a, 1.7, 2.8, 5.8); blind(K, a, 1.7, 9.6, 11.6)
    else: surround(K, a, 1.3, 2.8, 5.4); bars(K, a, 1.3, 2.8, 5.4); ped(K, a, 2.4, 6.1); surround(K, a, 1.3, 9.0, 10.9, sill=False); ped(K, a, 2.4, 11.9)
E = Wall(S3, -4.3, (0, -1), (1, 0)); LE = 14.4; PE = [.55, 3.6, 7.2, 10.8, LE - .55]
plate(E, LAT, [(0, DEEP), (LE, DEEP), (LE, C3), (0, C3)], d0=-.6, d1=0.)
for a, b in zip(PE, PE[1:]):
    for lo, hi in ((2.8, 5.8), (9.8, 11.6), (15.7, 17.1)): blind(E, (a + b) / 2, 1.3, lo, hi)
Z = Wall(S3, -18.7, (-1, 0), (0, -1)); plate(Z, LAT, [(0, DEEP), (7.6, DEEP), (7.6, C3), (0, C3)], d0=-.6, d1=0.)
for w, ps, l, r in ((K, PK, 0, 1), (E, PE, 1, 1), (Z, [.55], 1, 0)):
    ln = {K: LK, E: LE, Z: 7.4}[w]
    for lo, hi in ((0, C1), (C1, C2), (C2, C3)):
        if w is K:                          # (its lower ledge is cut by the two upper windows)
            for a, b in ((0, KB[0] - .9), (KB[0] + .9, KB[2] - 1.25), (KB[2] + .55, ln)) if hi == C1 else ((0, ln),): cornice(w, a, b, hi, 0, 1 if b == ln else 0)
        else: cornice(w, 0, ln, hi, l, r)
        for j, a in enumerate(ps): pilaster(w, a, lo, hi, 1.05, col=STAIN if w is K and (j == 1 or j == 3 and hi == C3) else LATP)
        if w is not Z: [stain(w, a + .65, b - .65, hi - 1.22, .8) for a, b in zip(ps, ps[1:])]
    balustrade(w, 0, ln, C3, [min(max(p, .33), ln - .33) for p in ps if not (w is E and p in (PE[0], PE[-1]))])
box(G, DARK, S2, S3, -18.7, -4.3, C3 - .3, C3 - .02, 'b')
# its roof: a ridge running back from the nave's gable, hipped at the east end
for t0, t1 in ((-5.0, RT - .2), (-18.0, RT - .2)): sheet(TILE, [(S2 - .4, t0, 19.45), (63.1, t0, 19.45), (56.9, t1, 24.5), (S2 - .4, t1, 24.5)])
sheet(TILE, [(63.1, -5., 19.45), (63.1, -18., 19.45), (56.9, RT - .2, 24.5)]); cap((S2, RT - .2, 24.5), (56.9, RT - .2, 24.5)); [cap((63.1, t, 19.45), (56.9, RT - .2, 24.5), .16) for t in (-5., -18.)]

# ============ the nave's roof, and the gable that ends it over the choir ============
RW = 2.6
sheet(TILE, [(RW, -.75, 19.5), (S1, -.75, 19.5), (S1, RT, RH), (RW, RT, RH)]); sheet(TILE, [(S1, 2.8, 19.75), (S2 - .1, 2.8, 19.75), (S2 - .1, RT, RH), (S1, RT, RH)]); sheet(TILE, [(RW, WB - .6, 18.95), (S2 - .1, WB - .6, 18.95), (S2 - .1, RT, RH), (RW, RT, RH)])
cap((RW, RT, RH), (S2 - .1, RT, RH), .28)
add(LATP, [W(S1, -.75, 19.4), W(S1, 2.8, 19.6), W(S1, 2.8, 19.25), W(S1, -.75, 19.25)], [(0, 1, 2, 3)], G.v(-1, 0, 0)); add(LATP, [W(S1, -.75, 19.5), W(S1, 2.8, 19.7), W(S1, RT, RH)], [(0, 1, 2)], G.v(-1, 0, 0))
Q = Wall(S2 - .5, 0, (0, 1), (1, 0)); plate(Q, LATL, [(WB, 16.), (2.8, 16.), (2.8, 19.55), (RT, RH - .2), (WB, 19.05)], d0=-.4, d1=0)
for t, h in ((2.8, 19.75), (WB - .6, 18.95)):   # the lime edge down each side of that gable
    v = [W(s, a, b + z) for z in (.16, -.1) for s, a, b in ((S2 - .5, t, h), (S2 + .1, t, h), (S2 + .1, RT, RH), (S2 - .5, RT, RH))]; add(LIME, v, [(0, 1, 2, 3), (1, 2, 6, 5), (4, 5, 6, 7)], [(0, 0, 1), G.v(1, 0, 0), (0, 0, -1)])
U = Wall(0, WB, (1, 0), (0, -1)); plate(U, LAT, [(0, DEEP), (S2, DEEP), (S2, 18.9), (0, 18.9)], d0=-.6, d1=0); box(U, DARK, 0, S2, 0, .3, 18.4, 18.75, 'i')      # the south wall: in no photograph, plain

# ============ the bell tower ============
X0, X1, Y0, Y1, TB, TT = 46.0, 56.1, -27.8, -18.6, 27.6, 34.4; mx, my = (X0 + X1) / 2, (Y0 + Y1) / 2
for w, ln, seen in ((Wall(X0, Y1, (1, 0), (0, 1)), X1 - X0, 'N'), (Wall(X1, Y1, (0, -1), (1, 0)), Y1 - Y0, 'E'), (Wall(X0, Y1, (0, -1), (-1, 0)), Y1 - Y0, 'W'), (Wall(X0, Y0, (1, 0), (0, -1)), X1 - X0, 'S')):
    m = ln / 2; hs = [arch(m, 1.0, 28.2, 32.6)] if seen != 'S' else []
    if seen == 'N': hs.append(rect(m, 1.0, 24.0, 25.9))
    plate(w, LATP, [(0, DEEP), (ln, DEEP), (ln, TT), (0, TT)], hs, -.8, 0., STAIN); [pane(w, o, -.7, HOLE) for o in hs]
    for a in (.4, ln - .4): box(w, LAT, a - .4, a + .4, 0, .1, 19., TT - .5, 'bi')
    for h, d in ((TB, .32), (TT, .5)): box(w, DARK, -d, ln + d, 0, d, h - .2, h, 'i'); box(w, DARK, -d * .55, ln + d * .55, 0, d * .55, h - .42, h - .2, 'i')
    if hs: plate(w, LAT, arch(m, 1.4, 28.2, 32.8), [arch(m, 1.0, 28.21, 32.6)], 0, .07)
    balustrade(w, 0, ln, TT, [.33, ln / 3, ln * 2 / 3, ln - .33] if seen in 'NS' else [ln / 3, ln * 2 / 3], tall=1.0)
box(G, DARK, X0, X1, Y0, Y1, TT - .3, TT - .02, 'b')

# ============ the sacristy wing, running south from the tower ============
V0, V1, VS, VN = 44.3, 59.6, -63.3, -25.2; VE = 14.4
F = Wall(V1, VN, (0, -1), (1, 0)); LV = VN - VS; vw = [rect(a, 1.2, 7.8, 10.6) for a in (10.4, 22.2)] + [rect(a, 1.2, 2.9, 5.2) for a in (14.6, 21.5)]
plate(F, LAT, [(0, DEEP), (LV, DEEP), (LV, VE), (0, VE)], vw, -.6, 0., STAIN); [pane(F, o) for o in vw]; [surround(F, (o[0][0] + o[1][0]) / 2, 1.2, o[0][1], o[2][1]) for o in vw]
box(F, DARK, 0, LV, 0, .28, VE - .45, VE - .1, 'i'); box(F, DARK, 0, LV, 0, .2, 7.0, 7.25, 'i'); stain(F, 0, LV, VE - .45, 1.4); stain(F, 0, LV, 7.0, 1.4)
box(G, LAT, V0, V1 - .6, VS, VN, DEEP, VE, 'tb'); box(G, LAT, V1 - .6, V1, VS, VN, DEEP, VE, 'tblr'); box(G, LAT, 47.3, 55.8, -65.9, VS, DEEP, 6., 'bo'); sheet(TILE, [(46.9, VS, 7.3), (56.2, VS, 7.3), (56.2, -66.3, 5.9), (46.9, -66.3, 5.9)])
hip(V0, V1, VS, VN, VE, 20.5, 't', ends=(1, 1))

# ============ the Professed House: white, three storeys, tiled ============
PE_, PR = 16.4, 20.8
def house(col, s0, s1, t0, t1, no=''): box(G, col, s0, s1, t0, t1, DEEP, PE_, 'bt' + no)
def rows(w, at, col=FRAME, lev=((2.2, 4.4), (7.7, 9.9), (12.7, 14.8))):
    """Its windows: brown wooden frames round dark panes."""
    for a in at:
        for x, y in lev: box(w, col, a - .78, a + .78, 0, .06, x - .14, y + .14, 'i'); box(w, GLASS, a - .6, a + .6, 0, .12, x, y, 'i'); box(w, col, a - .04, a + .04, .1, .17, x, y, 'ibt')
run = lambda a, b, step=3.55: [a + (b - a) * (k + .5) / max(1, round((b - a) / step)) for k in range(max(1, round((b - a) / step)))]
house(WHITE, -19.7, 0, -43., -22.5); hip(-19.7, 0, -43., -22.5, PE_, PR, 's', ends=(1, 0)); plate(Wall(0, 0, (0, 1), (1, 0)), WHITE, [(-43., PE_), (-22.6, PE_), (-32.75, PR - .2)], d0=-.3, d1=0)
house(CREAM, -55.6, -19.7, -43., -31.1); hip(-55.6, -19.7, -43., -31.1, PE_ - .2, 20.3, 's', ends=(1, 0), run=(0, 7))
house(CREAM, -55.6, -44.2, -73.2, -43.); hip(-55.6, -44.2, -73.2, -43., PE_ - .2, 20.1, 't', ends=(1, 0), run=(0, 5.7))
for a, b, c, d in ((-44.2, -39.7, -56.2, -51.6), (-44.2, -37.8, -48.2, -43.)): box(G, CREAM, a, b, c, d, DEEP, 7.6, 'b'); hip(a, b, c, d, 7.6, 9.2, over=.3, ends=(0, 1))
box(G, WHITE, -11.1, -.4, -45.1, -43., DEEP, 15.2, 'bt'); sheet(TILE, [(-11.5, -42.9, 16.3), (0, -42.9, 16.3), (0, -45.6, 15.1), (-11.5, -45.6, 15.1)])
house(WHITE, 0, 11.4, -45.4, WB); hip(0, 11.4, -45.4, WB, PE_, 20.2, 't', ends=(0, 0), run=(6, 0))
box(G, WHITE, 11.4, 33.7, -30.9, WB, DEEP, 15.2, 'bt'); sheet(TILE, [(11.4, WB, 18.2), (33.7, WB, 18.2), (33.7, -31.4, 15.1), (11.4, -31.4, 15.1)])
house(WHITE, 33.7, V0, -49.6, WB); hip(33.7, V0, -49.6, WB, PE_, 20., 't', ends=(0, 0)); plate(Wall(33.7, -49.6, (1, 0), (0, -1)), WHITE, [(0, PE_), (10.6, PE_), (5.3, 19.8)], d0=-.3, d1=0)
house(WHITE, -.5, 39.4, -60.4, -45.4); hip(-.5, 39.4, -60.4, -45.4, PE_, 21., 's')
north = Wall(-19.7, -22.5, (1, 0), (0, 1)); rows(north, [1.7, 4.9, 8.2, 11.5, 14.8, 18.1])
nb = Wall(-55.6, -31.1, (1, 0), (0, 1)); rows(nb, [2.2, 5.7, 14.6, 19.1, 23.6, 28.1, 32.6])
for x, y in ((2.2, 8.4), (9.4, 14.6)): o = arch(10.3, 1.7, x, y, 8); plate(nb, FRAME, arch(10.3, 2.1, x - .1, y + .2, 8), d0=0, d1=.06); plate(nb, GLASS, o, d0=0, d1=.12)      # the tall arched bay (photograph 1)
# sides no photograph shows: the same plain windows, nothing more
rows(Wall(-19.7, -22.5, (0, -1), (-1, 0)), run(.6, 8.2)); rows(Wall(-55.6, -31.1, (0, -1), (-1, 0)), run(1, 41, 4.4)); rows(Wall(-.5, -60.4, (1, 0), (0, -1)), run(1, 39, 4.4)); rows(Wall(-19.7 - 18, -43., (1, 0), (0, -1)), run(.6, 25.6, 4.4))
for w, ln in ((north, 19.7), (nb, 35.9), (Wall(-19.7, -22.5, (0, -1), (-1, 0)), 8.6)): box(w, SHADE, 0, ln, 0, .16, PE_ - .75, PE_ - .5, 'i')

# ============ the west front (from written sources: see the top) ============
FR = Wall(0, 0, (0, -1), (-1, 0)); FW = -WB; M = FW / 2; FP = [.75, 7.35, FW - 7.35, FW - .75]; FB = [4.05, M, FW - 4.05]
doors = [arch(FB[0], 1.9, 0, 4.0), arch(M, 2.6, 0, 5.2, 12), arch(FB[2], 1.9, 0, 4.0)]
big = [rect(a, w, 10.1, 13.0) for a, w in zip(FB, (1.9, 2.3, 1.9))]; rnd = [oval(a, 16.75, .95, .95, 18) for a in FB]
plate(FR, BASALT, [(0, DEEP), (FW, DEEP), (FW, C3), (0, C3)], doors + big + rnd, -.8, 0., BASL)
for o, a, w, h in zip(doors, FB, (1.9, 2.6, 1.9), (4.0, 5.2, 4.0)):
    pane(FR, o, -.5, WOOD); box(FR, FRAME, a - .04, a + .04, -.5, -.42, 0, h - .1, 'ib')
    for k in range(1, 5): box(FR, FRAME, a - w / 2 + .1, a + w / 2 - .1, -.5, -.44, k * .8 - .05, k * .8 + .05, 'ilr')
    top = h + .55; c = w / 2 + .62
    for q in (-1, 1):                         # a Corinthian column on its pedestal, each side
        x = a + q * c; box(FR, BASL, x - .36, x + .36, 0, .78, 0, .95, 'bi'); box(FR, BASL, x - .42, x + .42, 0, .84, .95, 1.07, 'i')
        lathe(FR, BASL, x, .42, 1.07, [(.3, 0), (.3, .1), (.23, .18), (.24, 1.2), (.2, top - 1.72), (.24, top - 1.66), (.2, top - 1.6), (.26, top - 1.3), (.36, top - 1.07)], 10); box(FR, BASL, x - .36, x + .36, 0, .78, top, top + .12, 'i')
    box(FR, BASL, a - c - .4, a + c + .4, 0, .8, top + .12, top + .55, 'i'); ped(FR, a, 2 * c + 1.0, top + .55, 1.15, .95, BASL, BASALT)
    plate(FR, BASL, arch(a, w + .5, 0, h + .25, 12), [arch(a, w, .01, h, 12)], 0, .1)
for o, a, w in zip(big, FB, (1.9, 2.3, 1.9)):
    pane(FR, o); box(FR, FRAME, a - .05, a + .05, -.38, -.3, 10.1, 13., 'ibt'); box(FR, FRAME, a - w / 2, a + w / 2, -.38, -.3, 11.95, 12.05, 'ilr'); surround(FR, a, w, 10.1, 13., .3, .16, BASL); box(FR, BASL, a - w / 2 - .5, a + w / 2 + .5, 0, .3, 13.3, 13.45, 'i')
for o, a in zip(rnd, FB): pane(FR, o); plate(FR, BASL, oval(a, 16.75, 1.4, 1.4, 18), [oval(a, 16.75, .95, .95, 18)], 0, .18)
for h in (C1, C2, C3): cornice(FR, 0, FW, h, 1, 1, d=.52, col=DARK, low=BASL)
for lo, hi in ((0, C1), (C1, C2), (C2, C3)):
    for a in FP: pilaster(FR, a, lo, hi, 1.4, .26, LAT, .9 if lo == 0 else .5)
# ---- the gable: the tall sloping wall behind, the tablet with the Jesuits' IHS before it ----
GW = Wall(RW - .9, 0, (0, -1), (-1, 0)); PK_ = 27.7
plate(GW, LAT, [(.3, C3 - .3), (FW - .3, C3 - .3), (FW - .3, 19.75), (M, PK_), (.3, 19.75)], d0=-.9, d1=0, back=True)
for q in (-1, 1):
    a = M + q * (M - .1); v = [GW.p(x, d, h) for h_ in (.2, 0) for x, d, h in ((a, .14, 19.6 + h_), (a, -1.04, 19.6 + h_), (M, -1.04, PK_ + h_), (M, .14, PK_ + h_))]; add(DARK, v, [(0, 1, 2, 3), (0, 3, 7, 4), (1, 2, 6, 5), (4, 5, 6, 7)], [(0, 0, 1), GW.v(0, 1, 0), GW.v(0, -1, 0), (0, 0, -1)])
T0, T1, TH_ = 6.0, FW - 6.0, 25.9
box(FR, BASALT, T0, T1, -1.75, 0, C3, TH_, 'b'); box(FR, LATP, T0 - .06, T1 + .06, -1.75, -.5, C3, TH_ - .7, 'bot')
for d, x, y in ((.42, TH_ - .18, TH_), (.26, TH_ - .4, TH_ - .18), (.12, TH_ - .75, TH_ - .4)): box(FR, DARK if d > .2 else BASL, T0 - d, T1 + d, -1.8, d, x, y, 'i')
for a in (T0 + .65, T1 - .65): box(FR, LAT, a - .6, a + .6, 0, .2, C3, TH_ - .75, 'bi'); box(FR, LAT, a - .68, a + .68, 0, .28, C3, C3 + .5, 'bi'); box(FR, LAT, a - .68, a + .68, 0, .28, TH_ - 1.15, TH_ - .8, 'i')
surround(FR, M, 6.0, 20.35, 24.35, .28, .16, BASL); CH = 22.4
plate(FR, BASL, oval(M, CH, 2.25, 1.7, 24), [oval(M, CH, 1.95, 1.42, 24)], 0, .2); plate(FR, BASALT, oval(M, CH, 1.95, 1.42, 24), d0=0, d1=.06)
def bar(a0, a1, h0, h1): box(FR, LIME, M + a0, M + a1, .05, .18, CH + h0, CH + h1, 'i')
bar(-1.17, -.97, -.6, .6); bar(-.42, -.24, -.6, .6); bar(.24, .42, -.6, .6); bar(-.24, .24, -.09, .09)                       # I H
for x in ((.78, 1.32, .44, .6), (.78, .95, 0, .44), (.78, 1.32, -.08, .08), (1.15, 1.32, -.44, 0), (.78, 1.32, -.6, -.44)): bar(*x)      # S
for a in (T0 + .4, T1 - .4):
    for d in (-.1, -1.45): box(FR, DARK, a - .32, a + .32, d - .32, d + .32, TH_, TH_ + .45, 'b'); urn(FR, a, d, TH_ + .45, .95)
box(FR, DARK, M - .5, M + .5, -1.3, -.3, TH_, 28.0, 'b'); box(FR, DARK, M - .62, M + .62, -1.42, -.18, 28.0, 28.2); urn(FR, M, -.8, 28.2, 1.2)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; hi = 0
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []               # corners shared: a much smaller file
    for f in fs:
        g = []
        for i in f:
            k = tuple(round(x, 3) for x in vs[i])
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.update(); tris += sum(len(f) - 2 for f in f2); hi = max(hi, max(v[2] for v in vs2))
    m = bpy.data.materials.new(col); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .9; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'bomjesus.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('BOMJESUS', tris, 'triangles', out.stat().st_size // 1024, 'KB', 'height', round(hi, 2), len(parts), 'colours')
