"""The Sé Cathedral of St Catherine, Old Goa, for the 3D game.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_secathedral.py

writes web/public/models/secathedral.glb.

Where the sizes come from. The plan: OpenStreetMap way 201243945 (place-book/outlines/se-cathedral.json), turned 17.5
degrees. The heights: cameras were fitted, all together, to three of the user's photographs (2, 3 and 4) and three freely
licensed ones on Wikimedia Commons used only to measure and look at (the front: "Facade of Se Cathedral, Old Goa, Goa";
from the south-east: "Goa vecchia, cattedrale della sé, esterno 02"; from the south-west: "Se Cathedral Goa, outside view").
The map's plan was held to about 0.7 m, the heights were left free; the points land 1 to 3 pixels off. So measured:
front's gable 34.6 m to its tip (published: 35 m, 115 ft; it was not used in the fit), tower 39.9 m to its top cornice and
41.2 to the railing, lower ledge 9.8, main cornice 19.2, chancel and transept cornice 18.4, their roofs' ridge 25, the
chapels' eaves 8.5, the south block's 9.4. Doors, windows, niche, pilasters: read off the same cameras, to 0.1 or 0.2 m.

The map has the north transept wrong (it gives most of it to the palace next door, way 201244223): photograph 3 shows it the
mirror of the south one, and so it is here. The palace itself, and the small tiled block between the two, are left out.

A guess, or not seen in a photograph: the lower walls of the chancel's and the transept's north sides (kept plain), the
north wing's height (its roof shows in photograph 3, its walls do not), the south chapels' wall behind the south block (kept
plain), the tower's north and west lower walls, the ornament of the side doors' round tops (left plain), the depth of every recess, the roofs' slopes inside the railings (to about 0.5 m).

Metres. In here: a = along the church toward the front (east), b = across it (+ north), h up; turned to the map at the end.
"""
import bpy, math, pathlib
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
TURN = math.radians(17.5)
WHITE, CREAM, SHADE, GREY, BALL, COPE = '#f6f4ee', '#ebe7dc', '#dcd8ce', '#8b877e', '#aaa59a', '#cdc8bc'
TILE, TILE2, RIDGE = '#764733', '#614739', '#a87660'
STONE, STONED, RED, REDD, DARK, BRONZE, GLASS = '#8d6b59', '#6b5145', '#6a2a2c', '#4f1f22', '#1d1a1c', '#8a8574', '#2b2f36'
DEEP = -4.0
parts = {}


# ============ helpers (after tools/blender_church3d.py) ============
def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look along `want` (one direction, or one a face), or away from the point `mid`."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        if nrm.length < 1e-7: continue
        d = (c - Vector(mid)) if mid is not None else Vector(want[k] if isinstance(want, list) else want)
        way = f if nrm.dot(d) >= 0 else f[::-1]
        n = len(V); V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))


class Face:
    """A wall to draw on: u along it (a or b, as the plan has it), v out from it, h up."""
    def __init__(s, side, at): s.side, s.at = side, at
    def __call__(s, u, v, h): return {'E': (s.at + v, u, h), 'W': (s.at - v, u, h), 'N': (u, s.at + v, h), 'S': (u, s.at - v, h)}[s.side]
    def d(s, u, v, h): p, o = s(u, v, h), s(0, 0, 0); return tuple(x - y for x, y in zip(p, o))


def fbox(F, col, u0, u1, v0, v1, h0, h1, no=''):
    """`no`: faces left out, as they never show (b bottom, t top, i the inner side toward the wall)."""
    u0, u1 = min(u0, u1), max(u0, u1); p = [F(u, v, h) for h in (h0, h1) for v in (v0, v1) for u in (u0, u1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'i': (0, 4, 5, 1), 'o': (2, 3, 7, 6), 'l': (0, 2, 6, 4), 'r': (1, 5, 7, 3)}
    add(col, p, [q for k, q in f.items() if k not in no], mid=F((u0 + u1) / 2, (v0 + v1) / 2, (h0 + h1) / 2))
PLAN = Face('N', 0.)
def box(col, a0, a1, b0, b1, h0, h1, no=''): fbox(PLAN, col, a0, a1, min(b0, b1), max(b0, b1), h0, h1, no)


def plate(F, col, outer, holes=(), v0=0., v1=.5, back=False, edge=True, inner=None):
    """A slab cut to an outline (points u, h) with openings through it, from v0 to its face at v1."""
    area = lambda q: sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))
    outer = list(outer) if area(outer) > 0 else list(outer)[::-1]; hs = [list(h) if area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [outer, *hs]; flat = [q for l in loops for q in l]; tri = tessellate_polygon([[Vector((u, h, 0)) for u, h in l] for l in loops])
    add(col, [F(u, v1, h) for u, h in flat], tri, F.d(0, 1, 0))
    if back: add(col, [F(u, v0, h) for u, h in flat], tri, F.d(0, -1, 0))
    for k, l in enumerate(loops):
        if k == 0 and not edge: continue
        n = len(l); vs = [F(u, v, h) for v in (v0, v1) for u, h in l]
        add(inner if k and inner else col, vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [F.d(l[(i + 1) % n][1] - l[i][1], 0, l[i][0] - l[(i + 1) % n][0]) for i in range(n)])


def lathe(col, a, b, h, prof, n=10):
    """A turned shape: prof = [(radius, height above h), ...]."""
    vs, fs = [], []
    for r, z in prof:
        for k in range(n): t = (k + .5) / n * 2 * math.pi; vs.append((a + r * math.cos(t), b + r * math.sin(t), h + z))
    for j in range(len(prof) - 1):
        for k in range(n): q = (k + 1) % n; fs.append((j * n + k, j * n + q, (j + 1) * n + q, (j + 1) * n + k))
    fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n))); add(col, vs, fs, mid=(a, b, h + sum(p[1] for p in prof) / len(prof)))


def arch(u, w, h0, top, n=8):
    s = top - w / 2; return [(u - w / 2, h0), (u + w / 2, h0)] + [(u + w / 2 * math.cos(k / n * math.pi), s + w / 2 * math.sin(k / n * math.pi)) for k in range(n + 1)]
rect = lambda u, w, h0, h1: [(u - w / 2, h0), (u + w / 2, h0), (u + w / 2, h1), (u - w / 2, h1)]
oval = lambda u, h, ru, rh, n=16: [(u + ru * math.cos(k / n * 2 * math.pi), h + rh * math.sin(k / n * 2 * math.pi)) for k in range(n)]


def wall(F, outer, wins=(), col=WHITE, blind=(), deep=.4):
    """A wall's face, its windows set back in it: dark panes behind red bars. `blind`: openings walled up, only a shallow panel."""
    if isinstance(outer, tuple): outer = [(outer[0], outer[2]), (outer[1], outer[2]), (outer[1], outer[3]), (outer[0], outer[3])]
    plate(F, col, outer, [*wins, *blind], -deep, 0., edge=False, inner=CREAM)
    for o in wins: pane(F, o, -deep + .08)
    for o in blind: plate(F, CREAM, o, v0=-.2, v1=-.14, edge=False)
def pane(F, o, v, bars=True):
    plate(F, GLASS, o, v0=v - .1, v1=v, edge=False)
    if not bars: return
    us, hs = [p[0] for p in o], [p[1] for p in o]; u0, u1, h0, h1 = min(us), max(us), min(hs), max(hs); w, t = u1 - u0, .06
    top = h1 - w * .36 if len(o) > 4 else h1
    for u in ([u0 + w / 3, u0 + 2 * w / 3] if w > 1.3 else [(u0 + u1) / 2]): fbox(F, RED, u - t / 2, u + t / 2, v, v + .06, h0, top + (0 if len(o) == 4 else w * .3), 'bti')
    n = max(2, round((top - h0) / .8))
    for k in range(1, n + (len(o) > 4)): h = h0 + (top - h0) * k / n; fbox(F, RED, u0, u1, v, v + .06, h - t / 2, h + t / 2, 'ilr')


def cornice(F, u0, u1, h, d=.6, t=1.3, e0=1, e1=1, top=GREY, v=0.):
    """A moulded ledge, its weathered top at h: `d` the reach, `t` the depth of its mouldings, e0/e1: whether it turns the corner."""
    for dv, x, y, c in ((d, h - .16, h, top), (d * .72, h - .4, h - .16, WHITE), (d * .42, h - .62, h - .4, WHITE)) + (((d * .25, h - t, h - t + .16, WHITE),) if t > .9 else ()):
        fbox(F, c, u0 - (dv if e0 else 0), u1 + (dv if e1 else 0), v - .02, v + dv, x, y, 'i')
def pilaster(F, u0, u1, h0, h1, d=.18, cap=True, base=True):
    fbox(F, WHITE, u0, u1, 0, d, h0, h1, 'bi' + 't' * (not cap))
    if cap: fbox(F, WHITE, u0 - .1, u1 + .1, 0, d + .1, h1 - .5, h1 - .32, 'i'); fbox(F, WHITE, u0 - .14, u1 + .14, 0, d + .14, h1 - .2, h1, 'i')
    if base: fbox(F, WHITE, u0 - .1, u1 + .1, 0, d + .1, h0, h0 + .5, 'bi')


def pediment(F, u, w, h, rise, col=WHITE, d=.3, top=GREY):
    """A little gable over a window: its raised edge, the field behind, the weathered top."""
    s = w / 2; k = .2
    plate(F, col, [(u - s, h), (u + s, h), (u, h + rise)], [[(u - s + .55, h + k), (u + s - .55, h + k), (u, h + rise - .3)]] if w > 1.6 else [], -.02, d)
    if w > 1.6: plate(F, col, [(u - s + .5, h + k - .05), (u + s - .5, h + k - .05), (u, h + rise - .25)], v0=0, v1=.08, edge=False)
    for q in (-1, 1):
        A, B = (u + q * (s + .1), h), (u, h + rise + .02); add(top, [F(*p) for p in ((A[0], 0, A[1]), (A[0], d + .07, A[1]), (B[0], d + .07, B[1]), (B[0], 0, B[1]), (A[0], 0, A[1] + .1), (A[0], d + .07, A[1] + .1), (B[0], d + .07, B[1] + .1), (B[0], 0, B[1] + .1))],
            [(4, 5, 6, 7), (1, 2, 6, 5), (0, 1, 5, 4)], [F.d(q * rise, 0, s), F.d(0, 1, 0), F.d(q, 0, 0)])
def surround(F, u, w, h0, h1, tip, col=WHITE, top=GREY):
    """The white frame of the side windows: strips, a lintel, brackets and the little gable, its point at `tip`."""
    s = w / 2 + .14
    for q in (-1, 1): fbox(F, col, u + q * s, u + q * (s + .34), 0, .1, h0, h1 + .5, 'bi'); fbox(F, col, u + q * (s - .02), u + q * (s + .42), 0, .24, h1 + .3, h1 + .62, 'i')
    fbox(F, col, u - s - .34, u + s + .34, 0, .14, h1 + .62, h1 + .86, 'i'); r = min(1.0, tip - h1 - .95); pediment(F, u, w + 1.9, tip - r, r, col, .32, top)
def panel(F, u, w, h0, h1):
    """The frame of the lower windows: strips, a flat hood on top, a sill."""
    s = w / 2 + .12
    for q in (-1, 1): fbox(F, WHITE, u + q * s, u + q * (s + .3), 0, .09, h0 - .1, h1 + .1, 'bi')
    fbox(F, WHITE, u - s - .3, u + s + .3, 0, .09, h1 + .1, h1 + .34, 'i'); fbox(F, SHADE, u - s - .62, u + s + .62, 0, .3, h1 + .95, h1 + 1.12, 'i'); fbox(F, WHITE, u - s - .5, u + s + .5, 0, .16, h1 + .72, h1 + .95, 'i')
    fbox(F, SHADE, u - s - .5, u + s + .5, 0, .24, h0 - .42, h0 - .26, 'i')


def ball(a, b, h, s=1., post=.9, w=.42):
    """The stone balls along the roof edges, each on its post."""
    box(WHITE, a - w, a + w, b - w, b + w, h, h + post, 'b'); box(GREY, a - w - .1, a + w + .1, b - w - .1, b + w + .1, h + post, h + post + .13)
    lathe(BALL, a, b, h + post + .13, [(.24 * s, 0), (.16 * s, .14 * s), (.17 * s, .24 * s), (.36 * s, .4 * s), (.45 * s, .66 * s), (.36 * s, .94 * s), (.08 * s, 1.1 * s)], 8)
def balustrade(p, q, h, posts=(), H=1.55, th=.17, n0=.44, end=True):
    """A railing from p to q (points a, b; along one of the axes), its foot at h. `posts`: where the balls stand, in metres from p."""
    L = math.dist(p, q); along = abs(q[0] - p[0]) > abs(q[1] - p[1]); s = (1 if q[0] + q[1] > p[0] + p[1] else -1)
    def bx(c, x0, x1, t, h0, h1, no=''):
        if along: box(c, *sorted((p[0] + s * x0, p[0] + s * x1)), p[1] - t, p[1] + t, h0, h1, no)
        else: box(c, p[0] - t, p[0] + t, *sorted((p[1] + s * x0, p[1] + s * x1)), h0, h1, no)
    bx(WHITE, 0, L, th + .1, h - .35, h + .16, 'b'); bx(CREAM, 0, L, th + .06, h + H - .24, h + H - .08); bx(GREY, 0, L, th + .13, h + H - .08, h + H)
    n = round(L / n0)
    for k in range(n):
        x = (k + .5) * L / n
        if all(abs(x - y) > .5 for y in posts): bx(CREAM, x - .1, x + .1, .1, h + .16, h + H - .24, 'bt')
    for x in posts: ball(p[0] + (s * x if along else 0), p[1] + (0 if along else s * x), h - .1, 1., H + .22)


def slope(col, pts, t=.16, under=SHADE):
    """One slope of a tiled roof (its corners in order), with its thickness and the boards beneath."""
    lo = [(a, b, h - t) for a, b, h in pts]; n = len(pts); m = [sum(p[i] for p in pts) / n for i in range(3)]; m[2] -= t / 2
    add(col, pts, [tuple(range(n))], (0, 0, 1)); add(under, lo, [tuple(range(n))], (0, 0, -1))
    vs = [*pts, *lo]; fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    ws = []
    for i in range(n): j = (i + 1) % n; e = Vector(pts[j]) - Vector(pts[i]); o = Vector((e.y, -e.x, 0)); c = (Vector(pts[i]) + Vector(pts[j])) / 2 - Vector(m); ws.append(tuple(o if o.dot(c) >= 0 else -o))
    add(under, vs, fs, ws)
def ridge(p, q, w=.2, col=RIDGE):
    """The ridge tiles, bedded in lime."""
    d = Vector(q) - Vector(p); s = Vector((-d.y, d.x, 0)).normalized() * w; up = Vector((0, 0, .15)); p, q = Vector(p), Vector(q)
    add(col, [tuple(x) for x in (p - s, p + up, p + s, q - s, q + up, q + s)], [(0, 1, 4, 3), (1, 2, 5, 4)], [tuple(up * 2 - s), tuple(up * 2 + s)])


def offset(line, t):
    """A falling line of points moved out by t, square to itself: the top of a coping laid along it."""
    out = []
    for i, (x, y) in enumerate(line):
        (x0, y0), (x1, y1) = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]; L = math.hypot(x1 - x0, y1 - y0); out.append((x + (y0 - y1) / L * t, y + (x1 - x0) / L * t))
    return out


# ============ the front ============
FA, H1, H2, AX = 15.4, 9.85, 19.3, .9               # the front's plane; its two ledges; its middle (b)
E = Face('E', FA); HW = 16.4; S0, N0 = AX - HW, AX + HW; sides = (-1, 1); BAY = 10.45
def stone_frame(o_u, w, h0, h1, wide, tall):         # the brown stone round a window or door
    for q in sides: fbox(E, STONE, o_u + q * w / 2, o_u + q * (w / 2 + wide), -.02, .2, h0, h1 + tall, 'bi')
    fbox(E, STONE, o_u - w / 2, o_u + w / 2, -.02, .2, h1, h1 + tall, 'i')
door, side_doors = arch(AX, 3.5, .15, 6.65, 14), [rect(AX + s * BAY, 2.25, .15, 5.0) for s in sides]
swin, cwin = [rect(AX + s * BAY, 1.8, 10.25, 13.6) for s in sides], rect(AX, 2.1, 10.3, 14.35)
eyes = [oval(AX + s * (BAY + .1), 16.75, .55, .48) for s in sides]
plate(E, WHITE, [(S0, DEEP), (N0, DEEP), (N0, H2), (S0, H2)], [door, *side_doors, *swin, cwin, *eyes], -.6, 0., inner=STONED)
box(WHITE, FA - 1.5, FA - .6, S0, N0, DEEP, H2 - .05, 'b')
for o in (*swin, cwin): pane(E, o, -.4)
for o in eyes: plate(E, GLASS, o, v0=-.5, v1=-.4, edge=False)
for s in sides: plate(E, WHITE, oval(AX + s * (BAY + .1), 16.75, .85, .76), [oval(AX + s * (BAY + .1), 16.75, .55, .48)], -.02, .09)
for o in (door, *side_doors):                       # the doors: dark red leaves, boarded
    plate(E, RED, o, v0=-.6, v1=-.5, edge=False); us, hs = [p[0] for p in o], [p[1] for p in o]; u0, u1, h1 = min(us), max(us), max(hs) - (1.75 if o is door else 0)
    for u in ((u0 + u1) / 2,): fbox(E, REDD, u - .05, u + .05, -.5, -.43, .15, h1, 'bi')
    for k in range(1, 5): h = .15 + (h1 - .15) * k / 5; fbox(E, REDD, u0, u1, -.5, -.45, h - .04, h + .04, 'ilr')
box(DARK, FA - .45, FA - .38, AX - .75, AX + .75, .15, 3.3, 'b')     # the wicket, standing open
# ---- the great door: paired Corinthian columns on pedestals, the entablature, a shell, four balls
for q in sides:
    fbox(E, STONE, AX + q * 1.75, AX + q * 2.05, -.02, .22, 0, 6.7, 'bi'); fbox(E, STONE, AX + q * 2.0, AX + q * 3.85, 0, .25, 0, 7.3, 'bi')
    fbox(E, STONE, AX + q * 2.1, AX + q * 3.9, 0, 1.05, 0, 2.05, 'bi'); fbox(E, STONED, AX + q * 2.02, AX + q * 3.98, 0, 1.13, 2.05, 2.28, 'i'); fbox(E, STONED, AX + q * 2.02, AX + q * 3.98, 0, 1.13, 0, .3, 'bi')
    for c in (2.53, 3.47):
        lathe(STONE, FA + .66, AX + q * c, 2.28, [(.36, 0), (.36, .14), (.27, .24), (.27, 1.6), (.23, 4.2), (.27, 4.28), (.25, 4.4), (.4, 4.95), (.42, 5.07)], 10)
        ball(FA + .55, AX + q * (c + .05), 8.74, .62, .45, .26)
ring = arch(AX, 4.1, 0, 7.0, 14)[2:]; ring2 = arch(AX, 3.5, 0, 6.65, 14)[2:]
plate(E, STONE, [(AX + 2.05, 6.65 - 1.75), *ring[1:-1], (AX - 2.05, 6.65 - 1.75), *ring2[::-1]], v0=-.02, v1=.22)
sp = [(AX + 2.05, 7.35), (AX - 2.05, 7.35), (AX - 2.05, 4.95), *ring[::-1][1:-1], (AX + 2.05, 4.95)]; plate(E, STONE, sp, v0=-.02, v1=.12, edge=False)
fbox(E, STONE, AX - 3.9, AX + 3.9, 0, 1.0, 7.33, 7.6, 'i'); fbox(E, STONED, AX - 3.85, AX + 3.85, 0, .92, 7.6, 8.3, 'i'); fbox(E, STONE, AX - 4.05, AX + 4.05, 0, 1.2, 8.3, 8.55, 'i'); fbox(E, GREY, AX - 4.2, AX + 4.2, 0, 1.35, 8.55, 8.74, 'i')
def fan(u, h, ru, rh, v, n=10, ribs=True):           # the half-round top of a door: a shell with its ribs over the great one, plain at the sides
    pts = [(u + ru * math.cos(k / n * math.pi), h + rh * math.sin(k / n * math.pi)) for k in range(n + 1)]; plate(E, STONE, pts, v0=-.02, v1=v)
    for k in range(1, n if ribs else 1):
        t = k / n * math.pi; c, s_ = math.cos(t), math.sin(t); w = .07
        P = [(u + ru * r * c + x * s_, h + rh * r * s_ - x * c) for r, x in ((.3, -w), (.93, -w), (.93, w), (.3, w))]; plate(E, STONED, P, v0=v - .02, v1=v + .07)
fan(AX, 8.74, 2.25, 1.28, .5); fbox(E, STONE, AX - 1.05, AX + 1.05, -.38, .2, 9.7, 10.34, 'bi')
# ---- the side doors: a brown frame, a ledge, a round top between two spikes
for s in sides:
    u = AX + s * BAY; stone_frame(u, 2.25, 0, 5.0, .55, .75)
    for q in sides: fbox(E, STONED, u + q * 1.2, u + q * 1.98, 0, .5, 0, 1.55, 'bi'); fbox(E, STONE, u + q * 1.72, u + q * 2.0, 0, .3, 1.55, 5.75, 'bi'); lathe(STONE, FA + .3, u + q * 1.72, 6.32, [(.2, 0), (.2, .28), (.13, .34), (.05, 1.25), (.09, 1.33), (.02, 1.5)], 6)
    fbox(E, STONE, u - 1.95, u + 1.95, 0, .42, 5.75, 6.1, 'i'); fbox(E, GREY, u - 2.25, u + 2.25, 0, .62, 6.1, 6.32, 'i'); fan(u, 6.32, 1.35, 1.5, .26, 10, False); plate(E, STONED, [(u + 1.0 * math.cos(k / 10 * math.pi), 6.36 + 1.12 * math.sin(k / 10 * math.pi)) for k in range(11)], v0=.2, v1=.33); lathe(STONE, FA + .15, u, 7.8, [(.16, 0), (.24, .25), (.2, .5), (.04, .66)], 7)
# ---- the windows over them
for s in sides:
    u = AX + s * BAY; stone_frame(u, 1.8, 10.0, 13.6, .37, .5)
    for q in sides: fbox(E, STONED, u + q * 1.2, u + q * 1.62, 0, .3, 13.5, 14.35, 'i')
    pediment(E, u, 3.5, 14.3, 1.2, STONE, .5)
stone_frame(AX, 2.1, 9.95, 14.35, .9, .7); [fbox(E, STONED, AX + q * 1.35, AX + q * 1.7, .18, .27, 10.4, 14.2, 'i') for q in sides]
fbox(E, STONED, AX - 2.05, AX + 2.05, 0, .36, 15.0, 15.2, 'i'); pediment(E, AX, 4.4, 15.2, 1.25, STONE, .55); lathe(STONE, FA + .25, AX, 16.4, [(.2, 0), (.34, .22), (.3, .42), (.05, .62)], 8)
# ---- pilasters and ledges: the ledges step out over the pilasters
PIL = [(u0, u1) for q in sides for u0, u1 in (tuple(sorted((AX + q * 6.0, AX + q * 7.45))), tuple(sorted((AX + q * 13.6, AX + q * 14.75))), tuple(sorted((AX + q * 15.0, AX + q * HW))))]
for u0, u1 in PIL:
    for h0, h1 in ((0, H1 - 1.2), (H1, H2 - 1.25)): pilaster(E, u0, u1, h0, h1, .45)
STEP = [tuple(sorted((AX + q * x, AX + q * y))) for q in sides for x, y in ((5.9, 7.55), (13.5, HW))]
for h, t in ((H1, 1.15), (H2, 1.25)):
    cornice(E, S0, N0, h, .55, t)
    for u0, u1 in STEP: cornice(E, u0, u1, h + .003, .6, t, v=.42)
    for u0, u1 in STEP: fbox(E, WHITE, u0 + .02, u1 - .02, 0, .52, h - t, h - .1, 'i')
# ---- above: the parapet, the hollow curves up to the middle, the gable
GH, GE, GT, PT = 7.55, 29.9, 34.35, 22.1
curve = [(7.55, 27.3), (7.72, 26.1), (8.1, 25.2), (8.75, 24.3), (9.6, 23.5), (10.6, 22.9), (11.8, 22.5), (12.8, 22.4)]
half = [(HW, H2 - .1), (HW, PT + .9), (HW - .15, PT + .9), (HW - .15, PT), (13.45, PT), (13.45, 22.4)]
top = [(AX + u, h) for u, h in [(HW, H2 - .1), (HW, PT + .55), (13.4, PT + .55), *curve[::-1], (GH, GE), (0, GT)]] + [(AX - u, h) for u, h in [(GH, GE), *curve, (13.4, PT + .55), (HW, PT + .55), (HW, H2 - .1)]]
niche, eye = arch(AX, 1.3, 22.35, 25.1, 10), oval(AX, 20.8, .92, .68)
plate(E, WHITE, top, [niche, eye], -.55, 0., inner=CREAM); plate(E, WHITE, top, v0=-1.5, v1=-.55, back=True)
plate(E, GLASS, eye, v0=-.4, v1=-.3, edge=False); plate(E, WHITE, oval(AX, 20.8, 1.3, 1.02), [eye], -.02, .1)
for q in sides:                                      # the curves' stained edge
    up = offset(curve, .14)
    for (x, y), (x2, y2), o1, o2 in zip(curve, curve[1:], up, up[1:]):
        add(GREY, [E(AX + q * a, v, h) for a, h in ((x, y), (x2, y2), o1, o2) for v in (-1.58, .12)], [(4, 5, 7, 6), (1, 3, 7, 5), (0, 2, 6, 4)], [E.d(q * (y - y2), 0, x2 - x), E.d(0, 1, 0), E.d(0, -1, 0)])
    fbox(E, GREY, AX + q * 12.8, AX + q * (HW + .12), -1.6, .14, PT + .5, PT + .68); fbox(E, WHITE, AX + q * 13.5, AX + q * HW, 0, .42, H2, PT + .5, 'bi'); fbox(E, GREY, AX + q * 13.4, AX + q * (HW + .14), 0, .55, PT + .5, PT + .69, 'i')
    fbox(E, WHITE, AX + q * 6.0, AX + q * 7.45, 0, .3, H2, PT - .15, 'bi'); pilaster(E, *sorted((AX + q * 6.05, AX + q * 7.45)), PT + .05, GE - 1.95, .3)
    for u in (14.35, 15.85): lathe(BALL, FA + .1, AX + q * u, PT + .69, [(.38, 0), (.38, .22), (.3, .3), (.36, .5), (.13, 2.0), (.1, 2.05), (.24, 2.25), (.24, 2.45), (.05, 2.62)], 6)
    ball(FA - .7, AX + q * 6.75, 30.4, 1.2, 2.15, .48)
cornice(E, AX - GH, AX + GH, PT, .28, .5, 0, 0, SHADE); cornice(E, AX - GH, AX + GH, 28.75, .3, .5); cornice(E, AX - GH, AX + GH, GE, .75, 1.0)
for q in sides: fbox(E, WHITE, AX + q * 5.95, AX + q * 7.55, 0, .42, GE - 1.9, GE - .5, 'i')
def rake(F, m, w, e, tip, v0, v1, t=.26, col=COPE):  # the sloping stone coping of a gable
    for q in sides:
        P = [F(m + q * w, v, e + d) for d in (0, t) for v in (v0, v1)] + [F(m, v, tip + d) for d in (0, t) for v in (v0, v1)]
        n = (q * (tip - e), 0, w); add(col, P, [(2, 3, 7, 6), (1, 3, 7, 5), (0, 2, 6, 4), (0, 1, 3, 2), (0, 1, 5, 4)], [F.d(*n), F.d(0, 1, 0), F.d(0, -1, 0), F.d(q, 0, 0), F.d(-n[0], 0, -w)])
rake(E, AX, 8.35, GE - .05, 34.6, -1.75, .75); rake(E, AX, 7.4, GE + .02, 34.0, -.1, .4, .22, WHITE)
plate(E, WHITE, oval(AX, 32.0, 1.45, 1.35, 20), [oval(AX, 32.0, 1.1, 1.02, 20)], -.02, .12); plate(E, CREAM, oval(AX, 32.0, .5, .6, 10), v0=-.02, v1=.08)
# St Catherine in her niche
plate(E, STONED, niche, v0=-.6, v1=-.5, edge=False); lathe(STONE, FA - .22, AX, 22.35, [(.34, 0), (.34, .16), (.26, .2), (.3, .5), (.2, 1.25), (.27, 1.6), (.1, 1.85), (.15, 1.98), (.15, 2.14), (.04, 2.28)], 8)
for q in sides: fbox(E, STONE, AX + q * .65, AX + q * 1.2, -.02, .22, 22.12, 25.55, 'bi')
plate(E, STONE, [(AX - .65, 25.55), (AX + .65, 25.55), *arch(AX, 1.3, 22.35, 25.1, 10)[2:]], v0=-.02, v1=.2); fbox(E, STONED, AX - 1.32, AX + 1.32, 0, .34, 25.45, 25.65, 'i'); pediment(E, AX, 3.0, 25.65, 1.0, STONE, .42, STONED)
# the cross on the gable's tip
box(CREAM, FA - 1.15, FA - .25, AX - .5, AX + .5, 34.3, 36.2, 'b'); box(GREY, FA - 1.35, FA - .05, AX - .72, AX + .72, 36.2, 36.42); lathe(BALL, FA - .7, AX, 36.42, [(.62, 0), (.36, .5), (.28, .9), (.12, 1.3)], 4)
box(GREY, FA - .75, FA - .65, AX - .05, AX + .05, 37.6, 39.0); box(GREY, FA - .75, FA - .65, AX - .5, AX + .5, 38.45, 38.56)
# two low steps at the doors
for u, w in ((AX, 4.6), (AX - BAY, 2.4), (AX + BAY, 2.4)): fbox(E, STONED, u - w, u + w, 0, 1.6, DEEP, .15, 'bi')

# ============ the tower, at the south corner ============
TA0, TA1, TB0, TB1 = 5.3, 15.2, -21.0, -12.6; C1, C2, C3 = 19.0, 29.45, 39.9; STR = 9.65
T = {'E': Face('E', TA1), 'W': Face('W', TA0), 'S': Face('S', TB0), 'N': Face('N', TB1)}
span = {'E': (TB0, TB1), 'W': (TB0, TB1), 'S': (TA0, TA1), 'N': (TA0, TA1)}; TM = (TB0 + TB1) / 2; TC = 10.25
bell = arch(TM, 1.85, 32.4, 36.85, 10); three = [arch(TC, 1.7, 32.5, 37.15, 10)] + [arch(TC + q * 2.4, .9, 32.5, 36.85) for q in sides]
wall(T['S'], (*span['S'], DEEP, C3), [*three, rect(TC, 1.3, 20.4, 23.4), rect(8.1, 1.15, 9.9, 11.5)])
wall(T['N'], (*span['N'], 17.5, C3), three, blind=[arch(TC, 3.0, 20.5, 24.8)])
wall(T['W'], (*span['W'], DEEP, C3), [bell], blind=[rect(TM, 1.6, 20.3, 23.6)])
f = T['E']; LW = -17.75; low, lwin, big = rect(-16.8, 1.1, 2.75, 4.4), rect(LW, 1.25, 9.95, 11.9), rect(TM, 2.0, 20.75, 25.4)
plate(f, WHITE, [(TB0, DEEP), (TB1, DEEP), (TB1, C3), (TB0, C3)], [low, lwin, big, bell], -.5, 0., edge=False, inner=CREAM)
for o in (low, lwin, big): pane(f, o, -.35)
plate(f, DARK, arch(TM, 2.1, 32.3, 37, 10), v0=-1.8, v1=-1.7, edge=False); plate(f, SHADE, arch(TM, 2.1, 32.3, 37, 10), [bell], -1.8, -.5)     # the open belfry
lathe(BRONZE, TA1 - .55, TM, 32.75, [(.74, 0), (.66, .16), (.5, .7), (.44, 1.3), (.36, 1.62), (.12, 1.8)], 12); fbox(f, RED, TM - .42, TM + .42, -.75, -.35, 34.5, 35.5); fbox(f, RED, TM - .26, TM + .26, -.75, -.35, 35.5, 36.2, 'b')      # the bell's wooden head
for k in 'ESWN':
    f, (u0, u1) = T[k], span[k]; m = (u0 + u1) / 2
    if k in 'ESW': cornice(f, u0, u1, C1, .65, 1.2)
    cornice(f, u0, u1, C2, .65, 1.1); cornice(f, u0, u1, C3, .7, 1.6); fbox(f, WHITE, u0 - .1, u1 + .1, 0, .16, C3 - 2.0, C3 - 1.75, 'i')
    for x, y in ((u0, u0 + 1.25), (u1 - 1.25, u1)): pilaster(f, x, y, C2, C3 - 2.0, .14, base=False); pilaster(f, x, y, C1, C2 - 1.1, .12, False, False)
    fbox(f, WHITE, u0 - .16, u1 + .16, 0, .3, 32.05, 32.3, 'i'); fbox(f, GREY, m - 1.3, m + 1.3, 0, .42, 32.2, 32.38, 'i')
    o = arch(m, 1.85 if k in 'EW' else 1.7, 32.4, 36.85 if k in 'EW' else 37.15, 10); r = max(p[0] for p in o) - m; g = arch(m, 2 * r + .56, 32.4, max(p[1] for p in o) + .28, 10); plate(f, WHITE, [g[1], *g[3:-1], g[0], o[0], *o[2:-1][::-1], o[1]], v0=-.02, v1=.1)
    for x in ((TC - 1.55, TC + 1.55) if k in 'SN' else (TM - 2.05, TM + 2.05)): fbox(f, WHITE, x - .22, x + .22, 0, .1, C1 if k != 'N' else C1 + 5, C3 - 2.0, 'bi')
    for x, w in ((-2.4, .9), (0, .9), (2.4, .9)) if k in 'SN' else ((-1.3, .45), (0, 1.1), (1.3, .45)): plate(f, SHADE, rect(m + x, w, 26.4, 27.7), v0=0, v1=.06)       # the row of small panels under the ledge
    if k in 'ESW': cornice(f, u0, u1, STR, .28, .5)
S_ = T['S']; surround(S_, TC, 1.3, 20.4, 23.4, 25.5); surround(S_, 8.1, 1.15, 9.9, 11.5, 13.2); surround(T['W'], TM, 1.6, 20.3, 23.6, 25.5); surround(T['E'], LW, 1.25, 9.95, 11.9, 13.55)
for q in sides: fbox(T['E'], WHITE, TM + q * 1.15, TM + q * 1.6, 0, .16, 20.0, 24.3, 'bi'); fbox(T['E'], GREY, TM + q * 1.05, TM + q * 1.95, 0, .4, 24.3, 24.6, 'i')      # what is left of a gable, cut by the big window
fbox(T['E'], GREY, -17.7, -15.9, 0, .32, 5.0, 5.2, 'i'); fbox(T['E'], WHITE, -17.55, -16.05, 0, .1, 4.45, 4.7, 'i')
def courses(F, u0, u1, h0, h1, skip=(), n=8):        # the grooved stone courses low on the towers
    d = (h1 - h0) / n
    for k in range(n):
        a, b = h0 + k * d, h0 + (k + 1) * d - .1; cut = [(x, y) for x, y, p, q in skip if p < b and q > a]
        for x, y in ([(u0, cut[0][0]), (cut[0][1], u1)] if cut else [(u0, u1)]): fbox(F, WHITE, x, y, 0, .07, a, b, 'i')
courses(T['E'], TB0, -15.5, 3.1, 7.2, [(-17.6, -16.0, 2.6, 5.3)]); courses(T['S'], TA0, TA1, 3.1, 7.2)
for k in 'ES': fbox(T[k], WHITE, span[k][0] - .22, span[k][1], 0, .22, 2.45, 2.7, 'i')
i = .25; P = [(TA0 + i, TB0 + i), (TA1 - i, TB0 + i), (TA1 - i, TB1 - i), (TA0 + i, TB1 - i)]
for k in range(4):                                   # the railing on top, its balls two and two at the corners
    p, q = P[k], P[(k + 1) % 4]; L = math.dist(p, q); balustrade(p, q, C3, (), 1.35, .16, .42)
    s = [(y - x) / L for x, y in zip(p, q)]
    for x in (1.55, L - 1.55): ball(p[0] + s[0] * x, p[1] + s[1] * x, C3, .85, 1.42, .3)
for a, b in P: box(CREAM, a - .36, a + .36, b - .36, b + .36, C3, C3 + 1.5, 'b')
a0, a1, b0, b1 = TA0 + .9, TA1 - .9, TB0 + .9, TB1 - .9; box(SHADE, TA0 + .3, TA1 - .3, TB0 + .3, TB1 - .3, C3 - .1, C3 + .05, 'b'); c = ((a0 + a1) / 2, (b0 + b1) / 2, 41.5); Q = [(a0, b0, 40.2), (a1, b0, 40.2), (a1, b1, 40.2), (a0, b1, 40.2)]
for k in range(4): slope(TILE, [Q[k], Q[(k + 1) % 4], c], .12)

# ============ the stump of the north tower, fallen in 1776, under a lean-to roof ============
NA0, NA1, NB = 5.1, 13.8, 23.2; f = Face('E', NA1); NI = 15.6; k_ = (18.7 - 15.0) / (NB - NI)
hi, lo = rect(20.35, 1.05, 10.2, 11.9), rect(19.5, 1.05, 2.4, 4.2)
wall(f, [(N0 - .5, DEEP), (NB, DEEP), (NB, 15.3), (22.6, 15.6), (N0 - .5, 18.9)], [hi, lo]); surround(f, 20.35, 1.05, 10.2, 11.9, 13.9); cornice(f, N0, NB, 9.5, .32, .6, 0, 1); courses(f, N0, NB, 3.0, 7.2, [(18.7, 20.3, 2.3, 5.2)])
fbox(f, GREY, 18.7, 20.3, 0, .3, 5.0, 5.2, 'i'); fbox(f, WHITE, N0, NB + .22, 0, .22, 2.1, 2.35, 'i')
plate(f, GREY, [(N0 - .5, 18.9), (22.6, 15.6), (NB + .05, 15.3), (NB + .05, 14.9), (N0 - .5, 18.2)], v0=-.62, v1=.1, back=True)             # its broken, stained edge
f = Face('N', NB); wall(f, (NA0, NA1, DEEP, 15.0), [rect(a, .85, 10.4, 11.4) for a in (7.7, 10.5)]); cornice(f, NA0, NA1, 9.5, .32, .6)
wall(Face('W', NA0), [(NI, DEEP), (NB, DEEP), (NB, 15.0), (NI, 18.7)]); cornice(Face('W', NA0), NI + 1.2, NB, 9.5, .32, .6, 0, 1)
slope(TILE2, [(NA0 - .2, NI - .4, 18.7 + .4 * k_), (NA1 - .55, NI - .4, 18.7 + .4 * k_), (NA1 - .55, NB + .4, 15.05 - .4 * k_), (NA0 - .2, NB + .4, 15.05 - .4 * k_)])

# ============ behind the front: nave, aisles and chapels ============
M, KE, XE, XW, XM = 1.35, 3.2, -28.7, -46.9, -37.8    # the church's middle (b); the chapels' east end; the transept's east and west walls, its middle
CH, RT = 18.4, 25.0; NW, AW, BAL = 15.5, 19.25, 18.75   # cornice; ridges; from the middle to the railing and to the wall with the arches; the railing's foot
for q in sides:                                      # the great roof over nave and aisles, up to the crossing
    slope(TILE, [(FA - 1.45, M + q * (NW - .35), 18.35), (FA - 1.45, M, RT), (XM, M, RT), (XM, M + q * (NW - .35), 18.35)])
    box(RIDGE, XE, FA - 1.5, *sorted((M + q * (NW - .75), M + q * (NW - .1))), 18.2, 18.42, 'b')      # the lime gutter behind the railing
ridge((FA - 1.5, M, RT), (XM, M, RT))
bays = [(-.7, 6.2), (-8.85, 6.7), (-17.15, 6.7), (-24.95, 6.2)]; fly = [-4.6, -13.1, -21.2]
for q, name, end in ((1, 'N', KE), (-1, 'S', TA0)):
    f = Face(name, M + q * AW); cx = (.6, 0, 0, 0) if q < 0 else (0, 0, 0, 0)
    big = [arch(u + c, w, 11.4, 15.75, 12) for (u, w), c in zip(bays, cx)]
    plate(f, WHITE, [(XE, 8.0), (end, 8.0), (end, 17.35), (XE, 17.35)], big, -1.5, 0., edge=False, inner=CREAM)
    for (u, w), c in zip(bays, cx):                  # deep arches, each with a round-headed window at the back
        o = arch(u + c, 1.6, 12.2, 14.7); plate(f, CREAM, [(u + c - w / 2 - .1, 11.3), (u + c + w / 2 + .1, 11.3), (u + c + w / 2 + .1, 15.9), (u + c - w / 2 - .1, 15.9)], [o], -1.9, -1.5, edge=False); pane(f, o, -1.8)
    slope(TILE2, [(XE, M + q * (NW + .1), 18.45), (end + .12, M + q * (NW + .1), 18.45), (end + .12, M + q * (AW + .75), 17.3), (XE, M + q * (AW + .75), 17.3)], .2, RED)
    balustrade((end, M + q * NW), (XE, M + q * NW), BAL, [.6, 8.4, 16.2, 24.0, end - XE - .6] if q > 0 else [8.3, 16.6, 25.0])
    out = [(XE, 25.3), (KE, 25.3)] if q > 0 else [(XE, -22.8), (-4.3, -22.8), (-4.3, -21.2), (TA0, -21.2)]
    for k in range(0, len(out), 2):                  # (a roof's end stands a hand out from the wall)  the chapels' outer wall under a lean-to roof
        (x0, b), (x1, _) = out[k:k + 2]; g = Face(name, b); wins = [rect(a, .85, 3.1, 4.3) for a in (1.4, -3.8, -7.0, -11.1, -15.0, -19.1, -23.1, -27.4)] if q > 0 else []
        wall(g, (x0, x1, DEEP, 8.55), wins, deep=.3); fbox(g, WHITE, x0, x1, 0, .22, 7.85, 8.1, 'i'); r = (11.75 - 8.6) / (25.3 - M - AW)
        slope(TILE2, [(x0, M + q * AW, 8.6 + r * (abs(b - M) - AW)), (x1 + .22, M + q * AW, 8.6 + r * (abs(b - M) - AW)), (x1 + .22, b + q * .4, 8.6 - r * .4), (x0, b + q * .4, 8.6 - r * .4)])
        for a in fly:
            if x0 < a < x1:
                e = abs(b - M) - AW; pl = Face('E', a - .45); y = lambda d: M + q * (AW + d); T_ = [(0, 15.9), (.55, 15.6), (1.0, 13.9), (e * .5, 12.0), (e * .8, 10.3), (e, 9.3), (e + .15, 8.2)]
                plate(pl, WHITE, [(y(0), 8.0), *[(y(d), h) for d, h in T_], (y(e), 8.0)], v0=0, v1=.9, back=True)
                up = offset(T_, .14)
                for (d, h), (d2, h2), o1, o2 in zip(T_, T_[1:], up, up[1:]): add(COPE, [(a + s * .52, y(x), z) for x, z in ((d, h), (d2, h2), o1, o2) for s in (-1, 1)], [(4, 5, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], [(0, q * (h - h2), d2 - d), (-1, 0, 0), (1, 0, 0)])
    if q > 0:
        for a in fly: fbox(g, SHADE, a - .06, a + .06, .02, .14, 0, 7.85, 'i')      # rain pipes
# the slot between the north chapels and the stump: the nave's own wall at its back, the chapels' end wall
wall(Face('N', 16.4), (KE, NA0, DEEP, 18.5)); wall(Face('E', KE), [(16.4, DEEP), (25.3, DEEP), (25.3, 8.35), (M + AW, 11.5), (M + AW, 17.4), (16.4, 18.4)])
box(TILE2, KE - .1, NA0, 15.6, 16.7, 18.3, 18.5)
wall(Face('E', -4.3), (-22.8, -21.2, DEEP, 8.55))

# ============ the transept ============
XS, XN = -23.3, 26.0; CS, CN, CW, CM = -8.8, 11.6, -69.6, 1.4; MID = 9.7
def gable(F, m, w, tip, eye_r, ring_r, blind=False, wall_h=None, wins=(), blinds=()):
    """A gable end: the wall, a cornice, the triangle with its round window, a coping, the ball at the tip."""
    o = oval(m, 20.75, eye_r, eye_r, 16); wall(F, (m - w, m + w, DEEP, CH), wins, blind=blinds)
    plate(F, WHITE, [(m - w, CH), (m + w, CH), (m, tip - .2)], [] if blind else [o], -.55, 0., inner=CREAM); plate(F, WHITE, [(m - w, CH), (m + w, CH), (m, tip - .2)], v0=-.95, v1=-.55, back=True)
    if not blind: plate(F, GLASS, o, v0=-.45, v1=-.35, edge=False)
    plate(F, WHITE, oval(m, 20.75, ring_r, ring_r, 20), [oval(m, 20.75, ring_r - .3, ring_r - .3, 20)] if blind else [o], -.02, .1)
    cornice(F, m - w, m + w, CH, .6, 1.9); rake(F, m, w + .6, CH - .02, tip, -1.05, .6); a, b, _ = F(m, -.45, 0); ball(a, b, tip - .1, 1.15, 1.35, .5)
def corner_pil(F, u, q, h1=MID):                     # the doubled pilasters at a corner, u its edge, q the way in; two storeys
    for x, y in ((0, 1.05), (1.3, 2.3)):
        for h0, ht in ((0, MID - .75), (MID, CH - 1.9)): pilaster(F, *sorted((u + q * x, u + q * y)), h0, ht, .16)
def mid_pil(F, u, w=1.0):
    for h0, ht in ((0, MID - .75), (MID, CH - 1.9)): pilaster(F, u - w / 2, u + w / 2, h0, ht, .14)
HT = (XE - XW) / 2; f = Face('S', XS); W3 = [XM - 4.2, XM, XM + 4.0]
gable(f, XM, HT, 25.6, .95, 1.6, wins=[*[arch(u, 1.5, 9.95, 12.5) for u in W3]], blinds=[rect(-33.85, 2.3, 4.0, 7.4), rect(-42.15, 1.3, 0, 3.05)])
for u in W3: surround(f, u, 1.5, 9.95, 12.2, 14.65)
plate(f, RED, rect(-42.15, 1.3, 0, 3.05), v0=-.14, v1=-.08, edge=False); corner_pil(f, XW, 1); pilaster(f, XE - 1.2, XE, 0, MID - .75, .16); pilaster(f, XE - 1.2, XE, MID, CH - 1.9, .16); pilaster(f, -37.2, -36.0, 3.1, MID - .75, .16)
cornice(f, XW, XE, MID, .32, .75); fbox(f, SHADE, -37.4, -30.0, 0, .5, 2.75, 3.0, 'i'); surround(f, -33.85, 2.3, 4.0, 7.3, 9.05)
f = Face('N', XN); gable(f, XM, HT, 25.6, .85, 1.25)
f = Face('W', XW); w1, w2 = arch(-16.6, 1.6, 9.95, 12.5), arch(-10.6, 1.3, 9.95, 12.4)
wall(f, (XS, CS, DEEP, CH), [w1, w2], blind=[rect(-16.6, 1.6, 3.9, 7.1), rect(-10.7, 1.3, 3.9, 7.1)]); wall(f, (CN, XN, DEEP, CH))
surround(f, -16.6, 1.6, 9.95, 12.2, 14.7); surround(f, -10.7, 1.1, 9.95, 12.1, 14.4); panel(f, -16.6, 1.6, 3.9, 7.1); panel(f, -10.7, 1.2, 3.9, 7.1); corner_pil(f, XS, 1); mid_pil(f, -13.0)
cornice(f, XS, CS, MID, .32, .75, 1, 0); cornice(f, XS, CS, CH, .6, 1.9, 1, 0); cornice(f, CN, XN, CH, .6, 1.9, 0, 1)
f = Face('E', XE); wall(f, (XS, M - NW + .3, DEEP, CH)); wall(f, (M + NW - .3, XN, DEEP, CH)); cornice(f, XS, M - NW, CH, .6, 1.0, 1, 0); cornice(f, M + NW, XN, CH, .6, 1.0, 0, 1); pilaster(f, XS, XS + 1.1, MID, CH - 1.9, .16)
for q, b in ((-1, XS), (1, XN)):
    for a in (XW + .1, XE - .1):
        i = (CS if q < 0 else CN) if a < XM else M + q * NW; L = abs(b - q * .9 - i); balustrade((a, i), (a, b - q * .9), BAL, [L * .5, L - .5] if L > 9 else [L - .5])
for q in sides: slope(TILE, [(XM + q * (HT - .4), XS + .9, 18.45), (XM, XS + .9, RT), (XM, XN - .9, RT), (XM + q * (HT - .4), XN - .9, 18.45)])
ridge((XM, XS + .9, RT), (XM, XN - .9, RT))

# ============ the chancel ============
WA = [-65.4, -59.95, -54.5, -49.1]; PA = [-62.35, -56.8, -51.4]; f = Face('S', CS); LO = [rect(u, 1.6, 4.0, 7.1) for u in WA]
wall(f, (CW, XW, DEEP, CH), [*[arch(u, 1.6, 9.95, 12.5) for u in WA], LO[0], LO[2], LO[3]], blind=[LO[1]])
for u in WA: surround(f, u, 1.6, 9.95, 12.2, 14.65); panel(f, u, 1.6, 4.0, 7.1)
corner_pil(f, CW, 1); [mid_pil(f, u) for u in PA]; cornice(f, CW, XW, MID, .32, .75, 1, 0); cornice(f, CW, XW, CH, .6, 1.9, 1, 0)
f = Face('N', CN); wall(f, (CW, XW, DEEP, CH), [arch(u, 1.6, 9.95, 12.5) for u in WA[:3]]); [surround(f, u, 1.6, 9.95, 12.2, 14.3) for u in WA[:3]]; cornice(f, CW, XW, CH, .6, .8, 1, 0)
HC = (CN - CS) / 2; f = Face('W', CW); UP = [CM - 4.9, CM + 4.9]
gable(f, CM, HC, 25.7, .9, 1.45, True, wins=[arch(u, 1.6, 9.95, 12.5) for u in UP], blinds=[rect(u, 1.6, 4.0, 7.1) for u in UP])
for u in UP: surround(f, u, 1.6, 9.95, 12.2, 14.65); panel(f, u, 1.6, 4.0, 7.1)
corner_pil(f, CS, 1); corner_pil(f, CN, -1); cornice(f, CS, CN, MID, .32, .75)
for q in sides:
    slope(TILE, [(XM, CM + q * (HC - .4), 18.45), (XM, CM, RT), (CW + .9, CM, RT), (CW + .9, CM + q * (HC - .4), 18.45)])
    b = CM + q * (HC - .1); balustrade((CW + .9, b), (XW, b), BAL, [.45, *[u - CW - .9 for u in PA], XW - CW - 1.5])
ridge((XM, CM, RT), (CW + .9, CM, RT))

# ============ the tiled block on the south: a hipped half and a gabled half ============
B0, B1, BD, BS, BN, BE = -32.3, -11.9, -21.9, -38.0, -26.9, 9.4
f = Face('W', B0); wall(f, (BS, BN, DEEP, BE), [rect(-32.2, 1.0, 6.05, 8.1)], deep=.3); plate(f, CREAM, rect(-32.2, 1.5, 4.2, 5.2), v0=0, v1=.06)
f = Face('S', BS); G = (BD + B1) / 2; eyes = [oval(-27.9, 7.05, .75, .85, 12), oval(G, 7.2, .75, .85, 12)]
wall(f, [(B0, DEEP), (B1, DEEP), (B1, BE), (G, 12.95), (BD, BE), (B0, BE)], [rect(-19.2, 1.05, 2.55, 4.75), rect(-15.5, 1.05, 2.55, 4.75), *eyes], blind=[rect(-29.75, 1.35, 2.35, 4.85), rect(-26.1, 1.35, 2.35, 4.85)], deep=.3)
for o, u in zip(eyes, (-27.9, G)): plate(f, WHITE, oval(u, sum(p[1] for p in o) / 12, 1.0, 1.12, 12), [o], -.02, .08)
for u in (B0 + .3, BD, B1 - .3): fbox(f, WHITE, u - .3, u + .3, 0, .14, 0, BE - .1, 'bi')
fbox(f, WHITE, BD, B1, 0, .22, BE - .25, BE, 'i'); fbox(f, WHITE, B0, B1, 0, .1, 1.7, 1.85, 'i')
wall(Face('E', B1), (BS, -21.6, DEEP, BE)); wall(Face('N', BN), (B0, -22.4, DEEP, BE)); wall(Face('W', -22.4), (BN, -22.6, DEEP, BE)); fbox(Face('W', B0), WHITE, BS, BS + .6, 0, .14, 0, BE - .1, 'bi')
o, BR = .55, 13.1; A, C, N_, S1, AM = B0 - o, BD, BN + o, BS - o, (B0 + BD) / 2; ez = BE - .3
slope(TILE, [(A, S1, ez), (A, N_, ez), (AM, -31.6, BR), (AM, -33.4, BR)], .18, RED); slope(TILE, [(A, S1, ez), (AM, -33.4, BR), (C + .3, S1, ez)], .18, RED)
slope(TILE, [(A, N_, ez), (AM, -31.6, BR), (C + .3, N_, ez)], .18, RED); slope(TILE, [(C + .3, S1, ez), (AM, -33.4, BR), (AM, -31.6, BR), (C + .3, N_, ez)], .18, RED)
for q in sides: slope(TILE, [(G + q * (B1 - G + .55), BS - .75, ez), (G, BS - .75, BR), (G, -22.4, BR), (G + q * (B1 - G + .55), -22.4, ez)], .22, RED)
ridge((G, BS - .75, BR), (G, -22.4, BR)); ridge((AM, -33.4, BR), (AM, -31.6, BR)); [ridge((AM, y, BR), (x, z, ez)) for y, x, z in ((-33.4, A, S1), (-31.6, A, N_))]
# the step in the wall between this block and the transept, as the map has it
box(WHITE, XE, -22.4, -24.2, -22.8, DEEP, 5.2, 'b')

# ============ the low north wing behind the chancel (its roof is in photograph 3, its walls are not) ============
Y0, Y1, X0, X1 = CN, 35.6, -62.0, -51.9
for q, F in ((-1, Face('W', X0)), (1, Face('E', X1))): wall(F, (Y0, Y1, DEEP, 6.3)); slope(TILE2, [((X0 + X1) / 2 + q * 5.5, Y0, 6.0), ((X0 + X1) / 2, Y0, 9.0), ((X0 + X1) / 2, Y1 + .4, 9.0), ((X0 + X1) / 2 + q * 5.5, Y1 + .4, 6.0)])
wall(Face('N', Y1), [(X0, DEEP), (X1, DEEP), (X1, 6.3), ((X0 + X1) / 2, 8.9), (X0, 6.3)]); ridge(((X0 + X1) / 2, Y0, 9.0), ((X0 + X1) / 2, Y1 + .4, 9.0))

# ============ one mesh for each colour, turned to the map, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; ct, st = math.cos(TURN), math.sin(TURN); high = 0
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []                      # corners shared: a much smaller file
    for f in fs:
        g = []
        for i in f:
            a, b, h = vs[i]; k = (round(a * ct - b * st, 3), round(a * st + b * ct, 3), round(h, 3)); high = max(high, h)
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.validate(); me.update(); tris += sum(len(f.vertices) - 2 for f in me.polygons)
    m = bpy.data.materials.new(col); m.use_nodes = True; n = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); n.inputs['Base Color'].default_value = lin(col); n.inputs['Roughness'].default_value = .85; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me)); print(col, sum(len(f) - 2 for f in f2))
out = ROOT / 'web' / 'public' / 'models' / 'secathedral.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('SE CATHEDRAL', tris, 'triangles', out.stat().st_size // 1024, 'KB', 'top', round(high, 1), 'm')
