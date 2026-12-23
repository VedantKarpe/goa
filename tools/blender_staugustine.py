"""St Augustine's tower and the ruins round it (church and convent of Our Lady of Grace, Monte Santo, Old Goa), for the 3D game.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_staugustine.py

writes web/public/models/staugustine.glb.  Metres, x east, y north, z up; origin 15.500509, 73.906358 (the middle of the tower on
the map), z = 0 the ground at the walls.  Every wall goes 4 m below it.

Where the sizes come from
- Plan of the ruins: OpenStreetMap, the `building: ruins` ways, used as they are.
- The tower's height, 46 m to the tip of its one pinnacle: the published figure (Wikipedia, Goa Tourism, the map's own tag).
- The tower's width, 13.6 m: cameras were fitted to the user's photographs 1, 2 and 3 together, against the paths and walls on the
  map. With the width left free they give 13.4 to 13.6 m and a last cornice 42.4 to 43 m up, which with the pinnacle makes the
  published 46 m. The map's outline is only 10.7 m wide (a tower that wide would be 36 m high in the same photographs), so the tower
  here is wider than its outline by 1.45 m on each side, centred on the outline's front and at its angle.
- The cornices (13.4, 21.6, 29.2, 36.4, 42.7 m), openings, pilasters, the broken edge, plaster: measured on photograph 2, the first
  storey checked on photograph 1, the north side on photograph 3.
- The tower's depth, 14 m: photograph 3, give or take a metre and a half.
- Heights of the ruined walls: photograph 2 for the front of the convent (4.4 m, then 1.8 m), the two stumps at the chancel (10 and
  11.4 m) and the thin pier on the west wing (11 m).
Guesses, on no photograph we trust: the tower's west and south sides and its inside, the height of all the other walls (1.5 to 3.5 m).
The carved stones lie in the right beds, but which stone lies where is illustrative.
"""
import bpy, math, pathlib, json, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
random.seed(1602)
RED, REDD, REDL, CORE = '#ac5f41', '#80432f', '#c47c56', '#8f5038'          # laterite: common, dark, light, the torn inside of a wall
TAN = '#b9a17d'
SALMON, CREAM, GREY, LEDGE = '#dda981', '#dac7a1', '#9b8a72', '#66544a'     # old plaster low down, high up, stained; the blackened cornices
TOP, BASALT, BASALT2, KERB, GREEN = '#74503e', '#4a4643', '#726b61', '#8e4a35', '#66793a'
parts = {}


def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look along `want` (one direction, or one a face), or away from the point `mid`."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        d = (c - Vector(mid)) if mid is not None else Vector(want[k] if isinstance(want, list) else want)
        n = len(V); way = f if nrm.dot(d) >= 0 else f[::-1]; V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))


def noise(x, y, seed=0):
    """Smooth, 0 to 1, about one bump a unit."""
    def r(i, j): return random.Random(i * 73856093 ^ j * 19349663 ^ seed * 83492791).random()
    i, j = math.floor(x), math.floor(y); a, b = x - i, y - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    return (r(i, j) * (1 - a) + r(i + 1, j) * a) * (1 - b) + (r(i, j + 1) * (1 - a) + r(i + 1, j + 1) * a) * b


# ============ the tower ============
# s along the front, + north, 0 the middle of its windows; n out of the front (east); h up
CX, CY = 7.7, .5; NS, NN = Vector((-.2249, .9744)), Vector((.9744, .2249))
def T(s, n, h): return (CX + NS.x * s + NN.x * n, CY + NS.y * s + NN.y * n, h)
def TD(s, n, h=0.): return (NS.x * s + NN.x * n, NS.y * s + NN.y * n, h)
HALF, DEEP = 6.8, 14.
F = [0, 13.4, 21.6, 29.2, 36.4, 42.7]                       # the tops of the cornices
IN = [0, .2, .42, .64, .86]                                 # each storey stands a little further in than the one below
PIL, PW = .24, 1.75                                         # pilasters: how far they stand out, how wide


def tbox(col, s0, s1, n0, n1, h0, h1, no=''):
    p = [T(s, n, h) for h in (h0, h1) for n in (n0, n1) for s in (s0, s1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'w': (0, 4, 5, 1), 'e': (2, 3, 7, 6), 's': (0, 2, 6, 4), 'n': (1, 5, 7, 3)}
    add(col, p, [q for k, q in f.items() if k not in no], mid=T((s0 + s1) / 2, (n0 + n1) / 2, (h0 + h1) / 2))


def relief(P, D, a0, a1, h0, h1, nc, nr, depth, colour, keep, thick, ends='LRT', hid=lambda i: False):
    """A wall of stone courses: a grid of blocks along a, up h, each with its own depth and colour, those that fell away left out.
    `hid`: the blocks whose inner side is buried in the wall round the corner.
    P(a, d, h) gives a point, D(a, d, h) a direction, d out of the wall; blocks of one colour and depth in a course are one face."""
    A = [a0 + (a1 - a0) * i / nc for i in range(nc + 1)]; H = [h0 + (h1 - h0) * j / nr for j in range(nr + 1)]
    on = [[keep((A[i] + A[i + 1]) / 2, (H[j] + H[j + 1]) / 2, j) for i in range(nc)] for j in range(nr)]
    dp = [[depth((A[i] + A[i + 1]) / 2, (H[j] + H[j + 1]) / 2, i, j) if on[j][i] else None for i in range(nc)] for j in range(nr)]
    cl = [[colour((A[i] + A[i + 1]) / 2, (H[j] + H[j + 1]) / 2, dp[j][i]) if on[j][i] else None for i in range(nc)] for j in range(nr)]
    def runs(j, key):
        i = 0
        while i < nc:
            if not on[j][i]: i += 1; continue
            k = i
            while k + 1 < nc and on[j][k + 1] and key(k + 1) == key(i): k += 1
            yield i, k + 1; i = k + 1
    for j in range(nr):
        for i, k in runs(j, lambda i: (dp[j][i], cl[j][i])):
            d = dp[j][i]; add(cl[j][i], [P(A[i], d, H[j]), P(A[k], d, H[j]), P(A[k], d, H[j + 1]), P(A[i], d, H[j + 1])], [(0, 1, 2, 3)], D(0, 1, 0))
        for i, k in runs(j, lambda i: hid(i) or inner(A[i], H[j])):
            if not hid(i): add(inner(A[i], H[j]), [P(A[i], -thick, H[j]), P(A[k], -thick, H[j]), P(A[k], -thick, H[j + 1]), P(A[i], -thick, H[j + 1])], [(0, 1, 2, 3)], D(0, -1, 0))
        for i in range(nc):
            if not on[j][i]: continue
            d = dp[j][i]
            for di, dj, e in ((-1, 0, 'L'), (1, 0, 'R'), (0, 1, 'T'), (0, -1, 'B')):
                x, y = i + di, j + dj; inside = 0 <= x < nc and 0 <= y < nr
                if inside and on[y][x]:
                    lo = dp[y][x]
                    if lo >= d - 1e-6: continue
                elif inside or e in ends: lo = -thick
                else: continue
                deep = lo == -thick; c = (TOP if e == 'T' else CORE) if deep else cl[j][i]
                if di: a = A[i + (di > 0)]; q = [P(a, lo, H[j]), P(a, d, H[j]), P(a, d, H[j + 1]), P(a, lo, H[j + 1])]
                else: h = H[j + (dj > 0)]; q = [P(A[i], lo, h), P(A[i + 1], lo, h), P(A[i + 1], d, h), P(A[i], d, h)]
                add(c, q, [(0, 1, 2, 3)], D(di, 0, dj))


def archplate(P, D, a0, a1, h0, h1, a, w, sill, crown, d1, d0, col, inner, n=10):
    """A piece of wall a0..a1, h0..h1 with a round-headed opening right through it, from d0 (the inside) to d1."""
    r = w / 2; o = [(a0, h0), (a1, h0), (a1, h1), (a0, h1)]; i = [(a - r, sill)] + [(a - r * math.cos(k / n * math.pi), crown - r + r * math.sin(k / n * math.pi)) for k in range(n + 1)] + [(a + r, sill)]
    flat = o + i; tri = tessellate_polygon([[Vector((x, y, 0)) for x, y in l] for l in (o, i)])
    add(col, [P(x, d1, y) for x, y in flat], tri, D(0, 1, 0)); add(inner, [P(x, d0, y) for x, y in flat], tri, D(0, -1, 0))
    m = len(i); vs = [P(x, d, y) for d in (d0, d1) for x, y in i]
    add(inner, vs, [(k, (k + 1) % m, m + (k + 1) % m, m + k) for k in range(m)], [D(a - (i[k][0] + i[(k + 1) % m][0]) / 2, 0, (sill + crown) / 2 - (i[k][1] + i[(k + 1) % m][1]) / 2) for k in range(m)])


def inner(a, h): v = noise(a * .5, h * .9, 88); return REDD if v < .3 else RED if v > .66 else CORE
rows = [27, 16, 15, 14, 13]; cols = [21, 21, 20, 20, 19]; thickn = [2.2, 2.0, 1.7, 1.5, 1.3]
jag = [(noise(k * .37, 0, 77) - .5) * 1.1 + random.uniform(-.12, .12) for k in range(200)]      # the raggedness of a broken edge, course by course
def edge(h):
    """Where the front is broken off, on the south (photograph 2)."""
    for (h0, a), (h1, b) in zip(BRK, BRK[1:]):
        if h <= h1: return a + (b - a) * (h - h0) / (h1 - h0)
    return BRK[-1][1]
BRK = [(-5, -6.8), (10.6, -6.8), (11.8, -5.6), (13.0, -4.8), (15.2, -4.7), (15.21, -4.1), (20.2, -4.0), (20.21, -1.7), (22, -1.5), (29.2, -1.35), (35.6, -1.5), (36.4, -.9), (36.41, .5), (39.5, .75), (39.6, 1.0), (43, 1.1)]
def stone(a, h, seed):
    v = noise(a * .9, h * 1.6, seed); return REDD if v < .27 else REDL if v > .72 else RED

for st in range(5):
    h0, h1 = F[st], F[st + 1]; hf = HALF - IN[st]; nr, nc = rows[st], cols[st]; th = thickn[st]; b0 = h0 if st else -4.
    if not st: nr += 4
    cut = {1: (-1.0, 1.0, .3, 3.9), 3: (-1.0, 1.0, .3, 3.0)}.get(st)
    # ---- the front (east): d from the plane of the wall, its north end shared with the north side's pilaster ----
    a0, a1 = -hf, hf + PIL; da = (a1 - a0) / nc; dh = (h1 - b0) / nr
    if cut:       # the opening's piece of wall takes up whole blocks
        ci0, ci1 = round((cut[0] - a0) / da), round((cut[1] - a0) / da); cj0, cj1 = max(1, round(cut[2] / dh)), round(cut[3] / dh)
        ca = (a0 + ci0 * da, a0 + ci1 * da, b0 + cj0 * dh, b0 + cj1 * dh)
    def keep(a, h, j):
        if cut and ca[0] < a < ca[1] and ca[2] < h < ca[3]: return False
        return a > edge(h) + (jag[(st * 31 + j) % 200] if h > 9.5 else 0) * (1 if st < 3 else .7) - .1
    def torn(a, h): return a < (-4.35 if st == 0 else -1.75 if st == 1 else -99) + jag[int(h * 2) % 200] * .5
    def pil(a): return a > a1 - PW
    def depth(a, h, i, j):
        if torn(a, h): return -.45 - .15 * round(random.random() * 2.4)
        if st == 0 and abs(a) < .34 and 6.5 < h < 7.1: return -1.1                                    # the hole in the first storey
        if st == 0 and scar(a, h): return -.2
        if pil(a): return PIL if i == nc - 1 or noise(a, h * .7, 5) > .2 or st > 2 else PIL - .1
        if st > 2: return 0. if noise(a * .8, h * .8, 9) > .12 else -.08
        v = noise(a * 1.1, h * 1.3, 3 + st); return -.2 if v < .13 else -.09 if v < .34 else 0.
    def scar(a, h): return abs(a) < 2.3 and abs(h - 10.9 + abs(a) * .75) < .3                          # the mark of a lost pediment
    def colour(a, h, d):
        if st == 0 and (d == -1.1 or scar(a, h)): return REDD
        w = noise(a * .7, h * .7, 21) - .5; k = noise(a * 1.3, h * 1.1, 33)
        if torn(a, h): return CORE if k > .45 else REDD if k < .25 else RED
        if st == 0:
            lim = 3.3 if h > 8 else 3.7 if h > 6.2 else 4.8
            if 4.4 < h < 11.8 and a + w * 1.6 > lim and not (pil(a) and h > 8.2 and a > 6.3 and h < 11): return SALMON
            if 2.4 < h < 3.9 and -.6 + w * 3 < a < 4.9: return SALMON
            if h > 12.2 and a > 3: return SALMON
        if st == 1:
            if a + w * 1.5 > (2.0 if h < 17.5 else 3.7) and 15.3 < h: return SALMON
            if h > 20.5 and a > .8: return CREAM
        if st == 2:
            if h > 27.7 and pil(a): return CREAM
            if k > .74 and a > 0: return SALMON
        v = noise(a * 1.5, h * .35, 34)
        if st == 3: return (GREY if v > .42 else TAN) if (h > 33.9 + w * 4 and a < 4.7) or v < .2 else TAN if v < .42 else CREAM
        if st == 4: return TAN if v > .5 or (pil(a) and v > .3) else GREY
        return stone(a, h, 40 + st)
    E = lambda a, d, h: T(a, d - IN[st], h); ED = lambda a, d, h: TD(a, d, h)
    relief(E, ED, a0, a1, b0, h1, nc, nr, depth, colour, keep, th, 'LTB' if st else 'LT', lambda i: i == nc - 1)
    if st == 1: archplate(E, ED, *ca, 0, 1.25, ca[2] + .12, 17.05, 0, -th, RED, CORE)
    if st == 3:
        archplate(E, ED, *ca, 0, 1.1, ca[2] + .1, 31.95, .0, -th, CREAM, GREY)
        for s in (-1.02, 1.02): tbox(CREAM, s - .27, s + .27, -IN[3], -IN[3] + .16, 29.3, 32.75, 'wb')       # its frame and pediment
        tbox(CREAM, -1.4, 1.4, -IN[3], -IN[3] + .2, 32.4, 32.95, 'w'); tbox(LEDGE, -1.6, 1.65, -IN[3], -IN[3] + .36, 32.95, 33.12, 'w')
        for q, dd, cc in (([(-1.6, 33.12), (1.65, 33.12), (0, 34.25)], .34, LEDGE), ([(-1.05, 33.2), (1.05, 33.2), (0, 33.95)], .4, CREAM)):
            v = [T(s, -IN[3] + n, h) for n in (0, dd) for s, h in q]; add(cc, v, [(3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], mid=T(0, -IN[3], 33.4))
    # ---- the north side, whole: t from the north-east corner back to the west ----
    nn = 20; t1 = DEEP - IN[st] * 2 + PIL * 2; N = lambda a, d, h: T(HALF - IN[st] + d, PIL - IN[st] - a, h); ND = lambda a, d, h: TD(d, -a, h); m = t1 / 2
    dt = t1 / nn; ncut = (8 * dt, 12 * dt, b0 + dh, b0 + 9 * dh) if st == 4 else None
    def npil(a): return a < PW or a > t1 - PW
    def nkeep(a, h, j):
        if ncut and ncut[0] < a < ncut[1] and ncut[2] < h < ncut[3]: return False
        return not (st == 1 and abs(a - m + .1) < .55 + .2 * (j % 2) and 14.9 < h < 16.9)
    def ndepth(a, h, i, j):
        if npil(a): return PIL if i in (0, nn - 1) or noise(a, h * .7, 6) > .2 or st > 2 else PIL - .1
        if st > 2: return 0.
        v = noise(a * 1.1, h * 1.3, 13 + st); return -.2 if v < .1 else -.09 if v < .32 else 0.
    def ncolour(a, h, d):
        w = noise(a * .6, h * .7, 61) - .5; k = noise(a * 1.2, h, 63)
        if st == 0: return SALMON if a < 1.1 + w and 3 < h < 12 else stone(a, h, 71)
        if st == 1: return CREAM if a < PW and k > .3 else SALMON if h > 20 and k > .5 else stone(a, h, 72)
        if st == 2: return GREY if npil(a) and k > .35 else stone(a, h, 73)
        v = noise(a * 1.5, h * .35, 64)
        if st == 3: return GREY if npil(a) or h > 33.2 + w * 3.5 - (0 if a < t1 * .6 else -1.5) else TAN if v < .4 else CREAM
        return TAN if v > .72 else GREY
    relief(N, ND, 0, t1, b0, h1, nn, nr, ndepth, ncolour, nkeep, th, 'T', lambda i: i in (0, nn - 1))
    if ncut: archplate(N, ND, *ncut, m, 1.7, ncut[2] + .05, ncut[3] - .3, 0, -th, GREY, GREY)
    # ---- the west side: a broken return of the wall (no photograph) ----
    w1 = [5.2, 4.2, 3.6, 3.2, 2.8][st]; wc = 5; Q = lambda a, d, h: T(HALF - IN[st] + PIL - a, PIL - IN[st] - t1 - d + PIL, h); QD = lambda a, d, h: TD(-a, -d, h)
    relief(Q, QD, 0, w1, b0, h1, wc, nr // 2, lambda a, h, i, j: PIL if i < 2 else 0 if random.random() > .3 else -.1, lambda a, h, d: GREY if st > 2 else stone(a, h, 81), lambda a, h, j: a < w1 * (.72 + .3 * noise(h * .8, 0, 90)) or a < 1.2, th, 'RTB' if st else 'RT', lambda i: i == 0)
    # ---- the cornice: three steps, along what is left of the front, right round the north ----
    if st < 4: es = edge(h1 - .2) + .15 if st != 1 else -1.5
    else: es = 1.2
    if st == 0: es = -4.3
    for dv, a, b, c in ((.55, h1 - .2, h1, LEDGE), (.36, h1 - .44, h1 - .2, LEDGE), (.18, h1 - .7, h1 - .44, CREAM if st > 1 else SALMON)):
        o = PIL + dv - IN[st]; x = HALF + o; wb = PIL - IN[st] - t1 + PIL * 0 - dv
        k = es; pieces = []
        while k < x - .01:                                  # in lengths, the edges nibbled
            q = min(x, k + random.uniform(1.6, 3.2)); q = x if x - q < 1 else q; pieces.append((k, q)); k = q
        for (p, q) in pieces: tbox(c, p, q, -th * .5 - IN[st], o - (random.choice((0, .06, .12)) if q < x and st < 4 else 0), a, b)
        tbox(c, HALF - IN[st] - th * .5, x, wb, -th * .5 - IN[st], a, b, 'e')
        tbox(c, HALF - IN[st] - 2.2, HALF - IN[st] - th * .5, wb, wb + dv + .5, a, b)
    if st in (0, 1, 2, 3, 4):                               # the pilaster's capital, a second band below the cornice
        z = h1 - 1.35; o = PIL + .12 - IN[st]; c = CREAM if st > 1 else SALMON
        tbox(c, a1 - PW - .1, HALF + o, o - .5, o, z, z + .2); tbox(c, HALF - .2 - IN[st], HALF + o, PIL - PW - IN[st] - .1, o - .5, z, z + .2, 'e')
tbox(REDD, 4.9, HALF + .42, -1.9, .42, -4, 1.0, 'b'); tbox(RED, -4.35, 4.9, -1, .14, -4, .9, 'b'); tbox(REDD, HALF, HALF + .16, -DEEP - .1, -1.9, -4, .9, 'b')      # the plinth
# ---- the south side: only a low torn stump of the front's return (no photograph shows more) ----
SP = lambda a, d, h: T(-HALF - d, -a, h); SD = lambda a, d, h: TD(-d, -a, h)
relief(SP, SD, 2.2, 9.2, -4, 10, 9, 22, lambda a, h, i, j: -.15 * round(random.random() * 2), lambda a, h, d: CORE if d < -.2 else stone(a, h, 95), lambda a, h, j: h < 10.2 - (a - 2.2) * 1.45 + jag[j], 1.9, 'RT')
# ---- the top: what is left of the balustrade, and one pinnacle, on the north-east corner ----
z = F[5]; o = PIL - IN[4]; X = HALF + o; W0 = o - (DEEP - IN[4] * 2 + PIL * 2)
def rail(horizontal, a, b):
    """A length of balustrade: on the front from s = a to b, or on the north from n = a to b."""
    L = b - a; n = round(L / .46)
    def bx(c, p, q, r, h0, h1, no=''): tbox(c, p, q, o - .28 - r, o - .28 + r, h0, h1, no) if horizontal else tbox(c, X - .28 - r, X - .28 + r, p, q, h0, h1, no)
    bx(GREY, a, b, .26, z, z + .5, 'b'); bx(LEDGE, a, b, .2, z + 1.36, z + 1.56)
    for k in range(n): c = a + (k + .5) * L / n; bx(GREY, c - .1, c + .1, .1, z + .5, z + 1.36, 'bt')
rail(True, 1.35, X - 1.15); rail(False, W0 + .8, o - 1.15)
tbox(GREY, X - .85, X, W0, W0 + .85, z, z + 1.62, 'b')
def pin(r, h0, h1, r1=None, c=CREAM):
    r1 = r if r1 is None else r1; m = (X - .56, o - .56); p = [T(m[0] + a * q, m[1] + b * q, h) for q, h in ((r, h0), (r1, h1)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    add(c, p, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (0, 1, 2, 3)], mid=T(*m, (h0 + h1) / 2))
pin(.56, z, z + 1.65, c=GREY); pin(.66, z + 1.65, z + 1.82, c=LEDGE); pin(.42, z + 1.82, z + 2.6, .36); pin(.46, z + 2.6, z + 2.74, c=LEDGE); pin(.3, z + 2.74, z + 3.05, .12, GREY); pin(.13, z + 3.05, z + 3.3, .03, LEDGE)
# ---- the pair of basalt columns of the great door, still standing against the torn edge (photographs 1 and 2) ----
def drum(col, base, top, r, flutes=10, cap=True, ends=BASALT2):
    """A length of column from one point to another, fluted."""
    b, t = Vector(base), Vector(top); w = (t - b).normalized(); u = w.orthogonal().normalized(); v = w.cross(u); n = flutes * 2 if flutes else 8; vs = []
    for p in (b, t):
        for k in range(n): q = k / n * 2 * math.pi; rr = r * (1 if k % 2 or not flutes else .88); vs.append(tuple(p + u * rr * math.cos(q) + v * rr * math.sin(q)))
    m = tuple((b + t) / 2); add(col, vs, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], mid=m)
    if cap: add(ends, vs, [tuple(range(n, 2 * n)), tuple(range(n))], mid=m)
tbox(CORE, -8.7, -6.8, -1.6, -.3, -4, 1.1, 'b'); tbox(BASALT2, -8.6, -6.85, -.75, .25, -4, .7, 'b'); tbox(GREY, -8.45, -7.0, -.62, .12, .7, 2.0, 'b'); tbox(BASALT, -8.6, -6.85, -.72, .22, 2.0, 2.25)
for s in (-7.28, -8.12): drum(BASALT, T(s, -.25, 2.25), T(s, -.25, 6.1 - (s < -8) * .35), .33)

# ============ the ruins, on their mapped outlines ============
OUT = {'254': [[-6.7, -70.3], [1.7, -68.6], [0.2, -61.2], [-8.6, -62.9], [-8.8, -61.6], [3.0, -59.2], [4.6, -67.2], [6.1, -66.8], [6.6, -69.0], [-6.4, -71.6]],
 '255': [[-21.8, -73.3], [-9.7, -70.9], [-9.5, -72.2], [-21.6, -74.6]], '256': [[10.5, -71.6], [11.8, -71.3], [14.4, -84.2], [13.2, -84.5]],
 '257': [[-13.2, -118.6], [-12.5, -118.5], [-12.9, -116.6], [-11.6, -116.4], [-11.2, -118.2], [-6.7, -117.3], [-8.2, -109.5], [-13.1, -110.5], [-12.3, -114.4], [-13.4, -114.6], [-14.2, -110.7], [-14.7, -110.8], [-15.0, -109.7], [13.5, -104.0], [13.7, -105.1], [-6.7, -109.2], [-5.3, -117.0], [-4.6, -116.9], [-4.3, -118.0], [-12.9, -119.7]],
 '258': [[-4.2, -123.7], [-14.8, -125.8], [-16.1, -120.3], [-19.0, -120.9], [-18.5, -123.7], [-22.4, -124.5], [-23.0, -121.7], [-25.4, -122.2], [-42.7, -37.1], [-41.1, -36.8], [-33.1, -75.8], [-25.6, -74.3], [-27.0, -67.4], [-33.7, -68.7], [-34.0, -67.1], [-28.1, -65.9], [-32.4, -44.6], [-30.9, -44.3], [-26.6, -65.6], [-25.7, -65.4], [-23.6, -76.0], [-24.5, -76.2], [-21.0, -93.3], [-22.6, -93.6], [-26.1, -76.5], [-32.7, -77.8], [-24.0, -120.7], [-22.4, -120.4], [-21.8, -123.4], [-19.4, -122.9], [-20.0, -120.0], [-17.2, -119.4], [-17.6, -117.6], [-16.4, -117.4], [-16.1, -119.2], [-15.5, -119.1], [-14.1, -124.9], [-4.3, -123.0]],
 '259': [[9.8, -23.7], [2.3, -25.2], [3.7, -32.0], [-29.0, -38.6], [-29.4, -36.9], [1.1, -30.8], [-0.3, -23.9], [12.5, -21.3], [12.9, -23.0], [11.5, -23.3], [29.4, -111.2], [4.6, -116.2], [7.3, -129.3], [9.1, -128.9], [11.6, -141.1], [-24.7, -148.4], [-20.2, -170.7], [-23.3, -171.4], [-23.5, -170.1], [-21.8, -169.8], [-26.3, -147.7], [-7.6, -143.9], [-8.2, -141.1], [-11.5, -141.7], [-11.8, -140.3], [-8.4, -139.6], [-10.8, -127.9], [-10.1, -127.7], [-6.8, -143.7], [10.2, -140.3], [8.2, -130.1], [5.9, -130.5], [3.0, -116.5], [-2.7, -117.6], [-2.9, -116.5], [18.6, -112.2], [13.4, -86.9], [14.8, -86.6], [20.0, -111.9], [27.5, -110.4]],
 '260': [[-22.0, -95.8], [-20.4, -95.5], [-16.4, -115.0], [-18.0, -115.3]], '261': [[-30.9, -39.0], [-31.9, -39.2], [-31.3, -42.0], [-32.9, -42.3], [-33.5, -39.5], [-37.7, -40.4], [-40.3, -27.8], [-38.8, -27.5], [-36.6, -38.4], [-31.4, -37.3]],
 '262': [[-43.0, -29.3], [-42.6, -31.4], [-55.3, -33.9], [-55.7, -31.9]],
 '263': [[-7.3, 1.0], [-7.0, -.4], [-13.1, -1.7], [-42.7, -7.8], [-40.5, -18.4], [-55.8, -21.6], [-55.3, -24.1], [-56.9, -24.5], [-57.9, -19.5], [-42.6, -16.3], [-44.6, -6.8], [-13.4, -0.3]]}      # (its east end carried on to the tower)
COURT = [[[12.6, -100.0], [-14.3, -105.4], [-19.8, -78.4], [7.1, -73.0]], [[-27.3, -42.2], [-1.7, -37.1], [2.1, -55.4], [-23.5, -60.6]]]
bump = lambda d, w: max(0., 1 - abs(d) / w)
def along(p, a, b):
    a, b, p = Vector(a), Vector(b), Vector(p); d = (b - a).normalized(); return (p - a).dot(d), abs((p - a).cross(d))
def height(w, x, y):
    """How high a wall still stands at a point: what photograph 2 shows, elsewhere a low broken wall."""
    n = noise(x * .33, y * .33, 7); f = noise(x * 1.1, y * 1.1, 8); h = 1.5 + 1.9 * n
    if w == '259':
        t, off = along((x, y), (12.9, -23.), (29.4, -111.2))
        if off < 2 and t < 86: h = 4.3 if t < 11.5 else 1.8 + .3 * n if t < 34 else 1.2 + 1.2 * n
        elif y > -31 and x < 12.6 and x > -.5: h = 3.4 + n
        elif y > -39.5 and x < 4: h = 3.2 + 4.6 * min(1, max(0, (3.7 - x) / 26)) - 2.2 * (n < .35)          # the church's south wall, raking up to the chancel
    if w == '261': h = 10.6 - 1.6 * bump(y + 28, 2.2) + .6 * n if y > -39.2 and x < -35.6 else 7.6 - (x + 36) * .7
    if w == '263':
        h = 1.7 + .7 * n
        if x < -39.5: h = max(3.5 + 2 * n, 14.5 - 2.2 * math.hypot(x + 41.5, y + 17.6)); h = min(h, 11.6)
        if x < -46: h = 5.5 + 2.5 * n
    if w == '262': h = 3 + 2 * n
    if w == '258' and off_west(x, y) < 2:
        h = 2.6 + 1.6 * n + max(3.2 * bump(y + 57, 5), 0); h = 11. if abs(y + 57) < 1.05 else h
    return max(.5, h + (f - .5) * min(1.3, h * .35))
off_west = lambda x, y: along((x, y), (-42.7, -37.1), (-25.4, -122.2))[1]
GAPS = [((12.9, -23.), (29.4, -111.2), 1.5, 3.2, 3.4), ((12.9, -23.), (29.4, -111.2), 4.8, 7.2, 3.5)]            # the two doorways in the convent's front: from, to, lintel
def clip(poly, a, b, c):
    """The part of a polygon where a x + b y <= c."""
    o = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        u, v = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if u <= 0: o.append(p)
        if (u < 0 < v) or (v < 0 < u): k = u / (u - v); o.append((p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k))
    return o
def area(q): return sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))) / 2
AX, AY = Vector((.982, .189)), Vector((-.189, .982)); CELL = 1.45          # the convent's own directions
def ruin(w, ring):
    """The mapped outline cut into blocks a stride long, each broken off at its own height, in courses of .4 m."""
    if area(ring) < 0: ring = ring[::-1]
    ring = [tuple(p) for p in ring]; web = [[ring[k] for k in tr] for tr in tessellate_polygon([[Vector((*p, 0)) for p in ring]])]; U = lambda p: (AX.x * p[0] + AX.y * p[1], AY.x * p[0] + AY.y * p[1]); us = [U(p) for p in ring]; cells = {}
    I = [math.floor(f(q[k] for q in us) / CELL) for f, k in ((min, 0), (max, 0), (min, 1), (max, 1))]
    for i in range(I[0], I[1] + 1):
        strip = clip(clip(ring, -AX.x, -AX.y, -i * CELL), AX.x, AX.y, (i + 1) * CELL)
        if len(strip) < 3: continue
        for j in range(I[2], I[3] + 1):
            c = clip(clip(strip, -AY.x, -AY.y, -j * CELL), AY.x, AY.y, (j + 1) * CELL)
            if len(c) > 2 and abs(area(c)) > .002: cells[i, j] = c
    H = {}
    for (i, j), c in cells.items():
        x, y = sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c); h = height(w, x, y)
        if w == '259':
            for g0, g1, t0, t1, _ in GAPS:
                t, off = along((x, y), g0, g1)
                if off < 2 and t0 < t < t1: h = .15
        if w == '261' and math.dist((x, y), ARCH[0]) < 2.1: h = .15
        H[i, j] = max(.15, round((h + random.uniform(-.25, .25) * (h > 1)) / .4) * .4)
    for (i, j), c in cells.items():
        h = H[i, j]; x, y = c[0]; n = len(c)
        k1 = noise(x * .6 + 3, y * .6, 50); col = REDD if k1 < .3 else REDL if k1 > .7 else RED; pale = noise(x * .25, y * .25, 51) > .68; other = RED if col != RED else CORE
        def face(p, q, lo, out):
            if lo >= h - .01 or math.dist(p, q) < .01: return
            m = h * (.4 + .25 * noise(x, y, 52)); bands = [(lo, m, GREY if pale else col), (m, h, other)] if h > 2.6 and lo < m else [(lo, h, other if h > 2.6 else col)]
            for z0, z1, cc in bands: add(cc, [(*p, z0), (*q, z0), (*q, z1), (*p, z1)], [(0, 1, 2, 3)], (*out, 0))
        for p, q in zip(c, c[1:] + c[:1]):                   # the mapped outline itself, down into the ground
            up, uq = U(p), U(q)
            if not any(abs(up[k] - g * CELL) < 1e-6 and abs(uq[k] - g * CELL) < 1e-6 for k, g in ((0, i), (0, i + 1), (1, j), (1, j + 1))): face(p, q, -4., (q[1] - p[1], p[0] - q[0]))
        for k, g, sg, nb in ((0, i, -1, (i - 1, j)), (0, i + 1, 1, (i + 1, j)), (1, j, -1, (i, j - 1)), (1, j + 1, 1, (i, j + 1))):      # and the cuts: only what stands above the next block
            lo_, hi_ = (j if k == 0 else i) * CELL, ((j if k == 0 else i) + 1) * CELL; cr = []
            for p, q in zip(us, us[1:] + us[:1]):
                if (p[k] < g * CELL) != (q[k] < g * CELL): cr.append(p[1 - k] + (q[1 - k] - p[1 - k]) * (g * CELL - p[k]) / (q[k] - p[k]))
            cr.sort()
            for s0, s1 in zip(cr[::2], cr[1::2]):
                s0, s1 = max(s0, lo_), min(s1, hi_)
                if s1 - s0 < .01: continue
                pt = [AX * g * CELL + AY * s if k == 0 else AX * s + AY * g * CELL for s in (s0, s1)]; face(tuple(pt[0]), tuple(pt[1]), H.get(nb, -4.), (AX if k == 0 else AY) * sg)
        c2 = [p for p, q in zip(c, c[1:] + c[:1]) if math.dist(p, q) > .01]; m = len(c2); tops = [c2]
        if any((c2[a][0] - c2[a - 1][0]) * (c2[(a + 1) % m][1] - c2[a][1]) - (c2[a][1] - c2[a - 1][1]) * (c2[(a + 1) % m][0] - c2[a][0]) < -1e-6 for a in range(m)):       # a corner of the wall: its exact pieces
            tops = []
            for tr in web:
                for a, b, d in ((-AX.x, -AX.y, -i * CELL), (AX.x, AX.y, (i + 1) * CELL), (-AY.x, -AY.y, -j * CELL), (AY.x, AY.y, (j + 1) * CELL)): tr = clip(tr, a, b, d) if tr else tr
                if len(tr) > 2 and abs(area(tr)) > 1e-4: tops.append(tr)
        for tp in tops:
            if len(tp) > 2: add(TOP if (i * 7 + j * 3) % 5 else CORE, [(*p, h) for p in tp], [tuple(range(len(tp)))], (0, 0, 1))
ARCH = ((-37.6, -33.2), (-36.6 + 40.3, -38.4 + 27.8))       # the arch in the chancel's south stump: its middle, its wall's direction
for w, ring in OUT.items(): ruin(w, ring)
def beam(col, a, b, wide, h0, h1, no=''):
    """A block lying from a to b on the plan."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = Vector((-d.y, d.x)) * wide / 2; p = [(*(q + e), h) for h in (h0, h1) for q, e in ((a, -s), (b, -s), (b, s), (a, s))]; m = (a + b) / 2
    add(col, p, [f for k, f in {'b': (0, 1, 2, 3), 't': (4, 5, 6, 7), '1': (0, 1, 5, 4), '2': (1, 2, 6, 5), '3': (2, 3, 7, 6), '4': (3, 0, 4, 7)}.items() if k not in no], mid=(m.x, m.y, (h0 + h1) / 2))
for g0, g1, t0, t1, lin_ in GAPS:
    d = (Vector(g1) - Vector(g0)).normalized(); c = [Vector(g0) + d * t + Vector((d.y, -d.x)) * 1.55 for t in (t0 - .25, t1 + .25)]; beam(REDD, c[0], c[1], 1.4, lin_, 4.15)
# the arch that still stands in the chancel's south stump
ad = Vector(ARCH[1]).normalized(); ao = Vector((ad.y, -ad.x)); ao = ao if ao.x > 0 else -ao
archplate(lambda a, d, h: (*(Vector(ARCH[0]) + ad * a + ao * d), h), lambda a, d, h: (*(ad * a + ao * d), h), -3.1, 3.1, -4, 7.4, 0, 2.7, .1, 4.9, .62, -.62, RED, CORE)
for k in range(5):                                      # its broken top
    p = Vector(ARCH[0]) + ad * (-3.1 + k * 1.24); q = p + ad * 1.24; beam(REDD if k % 2 else RED, p, q, 1.32, 7.35, 7.8 + [1.6, .8, .4, 0, .9][k], 'b')
drum(GREY, (-39.9, -17.4, -1), (-39.9, -17.4, 6.2), .36, 0)                     # the pale half-column on the north stump (photograph 3)
for q in COURT:                                                                # the two courts: only their low edge, .5 m
    for a, b in zip(q, q[1:] + q[:1]): beam(CORE, a, b, .8, -4, .45 + random.random() * .15, 'b')

# ============ the carved stones, laid out in their beds before the tower ============
def lerp(a, b, t): return Vector((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
def kerb(pts, closed=True):
    for k, (a, b) in enumerate(zip(pts, pts[1:] + (pts[:1] if closed else []))): beam(KERB, a, b, .26, -1., .2 + .02 * (k % 3), 'b')
def slab(p, a, l, w, h, tilt, lean, col):
    """A dressed block at p, turned by a, leaning; its foot in the ground."""
    ca, sa, ct, stt, cl_, sl = math.cos(a), math.sin(a), math.cos(tilt), math.sin(tilt), math.cos(lean), math.sin(lean); vs = []
    for z in (-.35, h):
        for x, y in ((-l / 2, -w / 2), (l / 2, -w / 2), (l / 2, w / 2), (-l / 2, w / 2)):
            if z > 0: x, y, z = x * random.uniform(.8, 1.02), y * random.uniform(.8, 1.02), h * random.uniform(.82, 1.06)
            x1, z1 = x * ct + z * stt, -x * stt + z * ct; y1, z1 = y * cl_ + z1 * sl, -y * sl + z1 * cl_; vs.append((p.x + x1 * ca - y1 * sa, p.y + x1 * sa + y1 * ca, z1)); z = -.35 if z < 0 else h
    c = [sum(v[i] for v in vs) / 8 for i in range(3)]; add(col, vs, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mid=c)
def stones(a, b, half, n, avoid=()):
    L = math.dist(a, b); d = (Vector(b) - Vector(a)).normalized(); s = Vector((-d.y, d.x)); base = math.atan2(d.y, d.x)
    for k in range(n):
        p = lerp(a, b, (k + .3 + .4 * random.random()) / n) + s * random.uniform(-half, half) * .8
        if any(math.dist(p, c) < r for c, r in avoid): continue
        r = random.random(); an = base + random.choice((0, math.pi / 2)) + random.uniform(-.35, .35); c = BASALT if random.random() < .72 else BASALT2
        if r < .4: slab(p, an, random.uniform(.45, .8), random.uniform(.4, .6), random.uniform(.6, 1.3), random.uniform(-.12, .12), random.uniform(-.12, .12), c)      # standing
        elif r < .8: slab(p, an, random.uniform(1.1, 2.1), random.uniform(.6, 1.), random.uniform(.35, .65), random.uniform(-.18, .18), random.uniform(-.1, .1), c)      # lying
        else:
            q = Vector((math.cos(an), math.sin(an))) * random.uniform(.55, .95); r0 = random.uniform(.36, .5)
            if random.random() < .35: drum(c, (p.x, p.y, -.2), (p.x + .1, p.y + .08, random.uniform(.9, 1.4)), r0)
            else: drum(c, (p.x - q.x, p.y - q.y, r0 * .75), (p.x + q.x, p.y + q.y, r0 * .85), r0)
mid0, mid1 = (24.4, -2.65), (44.4, -.3); U = (Vector(mid1) - Vector(mid0)).normalized(); S = Vector((-U.y, U.x))
end = [Vector(mid0) + U * (-2.1 * math.sin(k / 8 * math.pi)) * .9 + S * 2.35 * math.cos(k / 8 * math.pi) for k in range(9)]
kerb([Vector(mid1) + S * 2.35, *end, Vector(mid1) - S * 2.35])
rings = [Vector(mid0) + U * 3.4, Vector(mid0) + U * 9.4]                         # two round beds in it (photograph 3)
for c in rings: kerb([c + Vector((math.cos(k / 14 * 2 * math.pi), math.sin(k / 14 * 2 * math.pi))) * 1.75 for k in range(14)])
for c in rings:
    for k in range(9): a = (k + .5) / 9 * 2 * math.pi; slab(c + Vector((math.cos(a), math.sin(a))) * 1.25, a, .4, .55, random.uniform(.3, .75), random.uniform(-.1, .1), 0, BASALT)
stones(Vector(mid0) + S * 1.1, Vector(mid1) + S * 1.1, 1.0, 30, [(c, 2.3) for c in rings]); stones(Vector(mid0) - S * 1.1, Vector(mid1) - S * 1.1, 1.0, 30, [(c, 2.3) for c in rings])
for a, b, half, n in (((22.6, 4.3), (44.2, 5.95), .85, 30), ((24.6, -8.8), (42.2, -6.7), .85, 25), ((17.4, 4.6), (18.9, -2.9), .8, 10)):
    d = (Vector(b) - Vector(a)).normalized(); s = Vector((-d.y, d.x)) * (half + .2); kerb([Vector(a) - s - d * .5, Vector(b) - s + d * .5, Vector(b) + s + d * .5, Vector(a) + s - d * .5]); stones(a, b, half, n)
stones((9.6, -9.6), (12.0, -17.), .8, 8)                                          # and a few against the church's front
# ---- small bushes that have taken root on the ledges ----
def tuft(p, r):
    vs = [p] + [(p[0] + r * math.cos(k / 5 * 6.283), p[1] + r * math.sin(k / 5 * 6.283), p[2] + r * .7) for k in range(5)] + [(p[0], p[1], p[2] + r * 1.3)]
    add(GREEN, vs, [(0, 1 + k, 1 + (k + 1) % 5) for k in range(5)] + [(6, 1 + k, 1 + (k + 1) % 5) for k in range(5)], mid=(p[0], p[1], p[2] + r * .65))
for s, n, h, r in ((1.2, -.3, F[3], .42), (.75, -.25, F[3], .3), (1.9, -.35, F[3], .3), (-1.0, -.9, F[4], .4), (3.2, -.72, 38.9, .3), (-3.2, -.9, 20.1, .4), (-5.6, -1, 11.6, .35)): tuft(T(s, n, h), r)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; top = 0
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []
    for f in fs:                         # corners shared: a much smaller file
        g = []
        for i in f:
            k = tuple(round(x, 3) for x in vs[i])
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.update(); tris += sum(len(f) - 2 for f in f2); top = max(top, max(v[2] for v in vs2))
    m = bpy.data.materials.new(col); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .9; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'staugustine.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('ST AUGUSTINE', tris, 'triangles', out.stat().st_size // 1024, 'KB', 'top', round(top, 2), 'm', len(parts), 'colours')
