"""Mahadev temple, Tambdi Surla (Kadamba, about the 13th century), built in Blender from a script, stone by stone.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python assets/structures/tambdi-surla-mahadev/build.py -- --export

Plan from OpenStreetMap way 1209242185 (the temple's outline, about 13 m long, axis turned 21.9 deg north of east): the
sanctum (garbhagriha) with its two-tiered tower (vimana) and crown at the west end, the vestibule (antarala) with the
tower's front (sukanasa) over it, and the open pillared hall (mandapa) at the east end, entered from the east, north and
south, under a low hipped roof of long stone slabs. No survey is published: heights and shapes are taken from the
proportions in photographs (Wikimedia Commons; see README.md for whose). They were looked at, never copied into the model.

Every course is a ring of separate slabs, each a little off true, some broken, each with its own shade; the finer grain,
lichen and streaks are drawn by the game (web/src/areas/tambdisurla.ts).

Metres. Blender x = along the temple's axis towards the entrance (east), y = to its left (north), z = up; the root
turns it onto the real axis. Origin = the outline's centre (15.439049 N, 74.252560 E), on the ground.
"""
import bpy, json, math, random, struct, sys, pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
NAME, AXIS_DEG = 'tambdisurla', 21.9
rnd = random.Random(13)
U = rnd.uniform

# ---------------------------------------------------------------- colours (linear light)
TOWER = (0.050, 0.049, 0.048)     # the tower and mouldings: nearly black, weathered
WALL = (0.105, 0.101, 0.096)      # the plain walls: paler grey, washed by the rain
ROOF = (0.165, 0.150, 0.132)      # the hall's roof slabs: grey-brown, bleached
SEAT = (0.120, 0.114, 0.106)      # the seat wall and the hall's plinth
COL = (0.080, 0.077, 0.074)       # the columns
DARK = (0.006, 0.006, 0.006)      # behind the joints, openings
CARVE = (0.130, 0.126, 0.118)     # carved panels and figures, worn paler
PAVE = (0.360, 0.255, 0.205)      # the paving round the temple: pinkish slabs
LICHEN = (0.30, 0.30, 0.275)
MOSS = (0.035, 0.045, 0.020)

V, F, C = [], [], []              # the whole model: vertices, faces (3 or 4 corners), a colour for each face
_dim = [1.0]                      # shade for what stands inside the hall


def noise(x, y, z):
    return 0.5 + 0.25 * math.sin(x * 2.9 + 1.3 * math.sin(z * 2.1)) * math.cos(y * 2.3 + 0.7 * math.sin(x * 1.1)) + 0.25 * math.sin(z * 3.7 + y * 1.9 + x * 0.8)


def face(pts, col, tint=1.0):
    n = len(V); V.extend(pts); F.append(tuple(range(n, n + len(pts))))
    a, b, c = pts[0], pts[1], pts[2]
    u = [b[i] - a[i] for i in range(3)]; v = [c[i] - a[i] for i in range(3)]
    nz = u[0] * v[1] - u[1] * v[0]; L = math.sqrt((u[1] * v[2] - u[2] * v[1]) ** 2 + (u[2] * v[0] - u[0] * v[2]) ** 2 + nz * nz) or 1; nz /= L
    cx, cy, cz = (sum(p[i] for p in pts) / len(pts) for i in range(3))
    k = [x * tint * _dim[0] for x in col]
    if col not in (DARK, PAVE):
        if nz > 0.5:      # what faces the sky has gone pale with lichen, in patches
            m = max(0.0, min(0.6, 0.18 + 0.75 * (noise(cx * 1.7, cy * 1.7, cz) - 0.35))) * (0.35 if col is ROOF else 1) * _dim[0]; k = [a * (1 - m) + b * m for a, b in zip(k, LICHEN)]
        elif nz < -0.5: k = [a * 0.45 for a in k]
        if cz < 1.0:      # the foot of the plinth, damp half the year
            m = 0.5 * (1 - cz) * noise(cy, cx, cz * 3); k = [a * (1 - m) + b * m for a, b in zip(k, MOSS)]
    C.append(tuple(max(0.0, min(1.0, x)) for x in k))


def tone(): return 0.68 + 0.64 * rnd.random()


def hexa(b, t, col, tint=None, skip=()):
    """A block from its bottom corners and its top corners (4 each, anticlockwise from above). skip: 'b', 't' or side 0-3."""
    s = tone() if tint is None else tint
    if 'b' not in skip: face([b[3], b[2], b[1], b[0]], col, s)
    if 't' not in skip: face(list(t), col, s)
    for i in range(4):
        if i not in skip: j = (i + 1) % 4; face([b[i], b[j], t[j], t[i]], col, s)


def box(x0, x1, y0, y1, z0, z1, col, tint=None, skip=(), j=0.0, top=0.0):
    """A box; j: each corner this much off true; top: how far the top draws in."""
    q = lambda x, y, z: (x + U(-j, j), y + U(-j, j), z + U(-j, j) * 0.6)
    hexa([q(x0, y0, z0), q(x1, y0, z0), q(x1, y1, z0), q(x0, y1, z0)], [q(x0 + top, y0 + top, z1), q(x1 - top, y0 + top, z1), q(x1 - top, y1 - top, z1), q(x0 + top, y1 - top, z1)], col, tint, skip)


# ---------------------------------------------------------------- rings of slabs round an outline
def rect(x0, x1, y0, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def ratha(cx, H, s=1.0):
    """The sanctum's stepped plan: each face comes forward twice towards its middle (H: half width at the middle)."""
    c, m, a, b = H - 0.32 * s, H - 0.16 * s, (H - 0.32 * s) * 0.70, (H - 0.32 * s) * 0.38
    side = [(-c, -c), (-a, -c), (-a, -m), (-b, -m), (-b, -H), (b, -H), (b, -m), (a, -m), (a, -c)]
    out = []
    for _ in range(4): out += [(cx + x, y) for x, y in side]; side = [(-y, x) for x, y in side]
    return out


def grow(P, o):
    """The outline moved out by o (its edges all run along x or y)."""
    n, out = len(P), []
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = P[i - 1], P[i], P[(i + 1) % n]
        la, lb = math.hypot(bx - ax, by - ay), math.hypot(cx - bx, cy - by)
        n1, n2 = ((by - ay) / la, -(bx - ax) / la), ((cy - by) / lb, -(cx - bx) / lb)
        out.append((bx + o * (n1[0] + n2[0]), by + o * (n1[1] + n2[1])) if abs(n1[0] * n2[0] + n1[1] * n2[1]) < 0.5 else (bx + o * n1[0], by + o * n1[1]))
    return out


def ring(P, z0, z1, o0, o1, col=TOWER, long=0.8, j=0.02, broken=0.05, deep=0.3, keep=None, bottom=True):
    """One course: slabs laid round outline P from z0 to z1, their face o0 out at the bottom and o1 at the top.
    keep(x, y): only the slabs whose middle passes (openings; what is hidden in the next room is left out)."""
    B, Tt, I = grow(P, o0), grow(P, o1), grow(P, min(o0, o1) - deep)
    for i in range(len(P)):
        k = (i + 1) % len(P); L = math.hypot(B[k][0] - B[i][0], B[k][1] - B[i][1])
        if L < 0.02: continue
        n = max(1, round(L / (long * U(0.75, 1.3)))); cut = [0.0] + sorted((m + U(-0.22, 0.22)) / n for m in range(1, n)) + [1.0]
        nx, ny = (B[k][1] - B[i][1]) / L, -(B[k][0] - B[i][0]) / L
        at = lambda Q, t, d: (Q[i][0] + (Q[k][0] - Q[i][0]) * t + nx * d, Q[i][1] + (Q[k][1] - Q[i][1]) * t + ny * d)
        for a, b in zip(cut, cut[1:]):
            m = at(B, (a + b) / 2, 0)
            if keep and not keep(*m): continue
            g = min(0.012 / L, (b - a) * 0.1); a0, b0 = a + (g if a > 0 else 0), b - (g if b < 1 else 0)
            d = U(-j, j); u, w = z1 + U(-j, j) * 0.55, z0 + U(-j, j) * 0.3; tip = U(-j, j) * 0.4
            if rnd.random() < broken: d -= U(0.05, 0.14)
            p = lambda Q, t, dd, z: (*at(Q, t, dd), z)
            hexa([p(B, a0, d, w), p(B, b0, d, w), p(I, b0, 0, w), p(I, a0, 0, w)], [p(Tt, a0, d, u - tip), p(Tt, b0, d, u + tip), p(I, b0, 0, u), p(I, a0, 0, u)], col, None, (2,) if bottom else (2, 'b'))


def core(P, z0, z1, o):
    """The dark mass behind the slabs: what shows in the joints."""
    Q = grow(P, o); n = len(Q)
    for i in range(n): a, b = Q[i], Q[(i + 1) % n]; face([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], DARK)
    xs, ys = [q[0] for q in Q], [q[1] for q in Q]
    face([(min(xs), min(ys), z1), (max(xs), min(ys), z1), (max(xs), max(ys), z1), (min(xs), max(ys), z1)], TOWER, 0.6) if len(Q) == 4 else face([(*q, z1) for q in Q[::9]], TOWER, 0.6)


def teeth(P, z, h, o, w=0.13, gap=0.25, col=TOWER, keep=None):
    """A row of small upright blocks standing close together round a course (the tower's castellated bands)."""
    Q = grow(P, o)
    for i in range(len(Q)):
        a, b = Q[i], Q[(i + 1) % len(Q)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.12: continue
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; n = max(1, round(L / gap))
        for k in range(n):
            t = (k + 0.5) * L / n; x, y = a[0] + ux * t, a[1] + uy * t
            if keep and not keep(x, y) or rnd.random() < 0.04: continue
            hw, d, hh = w * U(0.42, 0.55), U(-0.02, 0.03), h * U(0.86, 1.02)
            q = lambda s, e, zz: (x + ux * s + uy * e, y + uy * s - ux * e, zz)
            hexa([q(-hw, d, z), q(hw, d, z), q(hw, -0.12, z), q(-hw, -0.12, z)], [q(-hw, d, z + hh), q(hw, d, z + hh), q(hw, -0.12, z + hh), q(-hw, -0.12, z + hh)], col, None, ('b', 2))


def kapota(P, z, h, o, **k):   # an eave: a slab whose face slopes back up from a sharp overhanging edge
    ring(P, z, z + h * 0.5, o - 0.07, o, **k); ring(P, z + h * 0.5, z + h, o - 0.02, o - 0.14, bottom=False, **k)


# ---------------------------------------------------------------- carved things
def spin(x, y, prof, col, n=8, turn=0.0):
    """Turned stone: a ring of faces through each (z, r)."""
    s = tone(); P = [[(x + r * math.cos(turn + 2 * math.pi * i / n), y + r * math.sin(turn + 2 * math.pi * i / n), z) for i in range(n)] for z, r in prof]
    for a, b in zip(P, P[1:]):
        for i in range(n): k = (i + 1) % n; face([a[i], a[k], b[k], b[i]], col, s)


def frame(cx, cy, d):
    """Points from (right, out, up) on a wall facing d ('n', 's', 'e', 'w')."""
    ox, oy = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}[d]
    return lambda r, o, z: (cx + ox * o - oy * r, cy + oy * o + ox * r, z)


def slab_on(q, r0, r1, o0, o1, z0, z1, col, tint=None, top=0.0, skip=('b',)):
    hexa([q(r0, o1, z0), q(r1, o1, z0), q(r1, o0, z0), q(r0, o0, z0)][::1], [q(r0 + top, o1, z1), q(r1 - top, o1, z1), q(r1 - top, o0, z1), q(r0 + top, o0, z1)], col, tint, skip)


def stele(cx, cy, z, w, h, d, figure=True):
    """A carved panel standing against the tower: a frame on a ledge, a pointed arch, a god seated in it, the face of
    glory over it."""
    q = frame(cx, cy, d); a = w / 2
    slab_on(q, -a * 1.35, a * 1.35, -0.2, 0.16, z, z + h * 0.09, TOWER)
    slab_on(q, -a, a, -0.2, 0.06, z + h * 0.09, z + h * 0.80, CARVE, 0.5)
    slab_on(q, -a * 0.8, a * 0.8, -0.2, 0.06, z + h * 0.80, z + h * 0.90, CARVE, 0.55, a * 0.22)
    slab_on(q, -a * 0.34, a * 0.34, -0.2, 0.08, z + h * 0.86, z + h * 1.04, CARVE, 0.7, a * 0.1)
    if not figure: return
    for s in (-1, 1):                                                                    # the arch's two posts
        r = sorted((s * a * 0.98, s * a * 0.72)); slab_on(q, r[0], r[1], 0.04, 0.12, z + h * 0.09, z + h * 0.56, CARVE, 0.7)
    N = 7; R0, R1 = a * 0.98, a * 0.70                                                    # and its curve
    for i in range(N):
        t0, t1 = math.pi * i / N, math.pi * (i + 1) / N; e = lambda R, t: (R * math.cos(t), z + h * 0.56 + R * math.sin(t) * 0.92)
        p0, p1, p2, p3 = e(R0, t0), e(R0, t1), e(R1, t1), e(R1, t0)
        face([q(p[0], 0.12, p[1]) for p in (p0, p1, p2, p3)][::1], CARVE, U(0.55, 0.85))
        face([q(p3[0], 0.12, p3[1]), q(p2[0], 0.12, p2[1]), q(p2[0], 0.05, p2[1]), q(p3[0], 0.05, p3[1])], CARVE, 0.5)
    face([q(-R1, 0.065, z + h * 0.1), q(R1, 0.065, z + h * 0.1), q(R1, 0.065, z + h * 0.56), q(R1 * 0.7, 0.065, z + h * 0.70), q(0, 0.065, z + h * 0.78), q(-R1 * 0.7, 0.065, z + h * 0.70), q(-R1, 0.065, z + h * 0.56)], TOWER, 0.35)
    def lump(r, zz, rr, rz, o=0.07, col=CARVE, t=1.0):                                    # (a flattened knob: eight faces to a point)
        c = q(r, o + rr * 0.75, zz); E = [q(r + rr * math.cos(k * math.pi / 3), o, zz + rz * math.sin(k * math.pi / 3)) for k in range(6)]
        for k in range(6): face([E[k], E[(k + 1) % 6], c], col, t * (0.8 + 0.06 * k))
    u = h * 0.1
    lump(0, z + h * 0.40, a * 0.27, u * 1.5); lump(0, z + h * 0.59, a * 0.17, u * 0.8); lump(0, z + h * 0.67, a * 0.10, u * 0.6)   # body, head, crown
    lump(-a * 0.30, z + h * 0.20, a * 0.34, u * 0.65); lump(a * 0.30, z + h * 0.20, a * 0.34, u * 0.65)                              # crossed legs
    for s in (-1, 1): lump(s * a * 0.36, z + h * 0.45, a * 0.13, u * 0.9); lump(s * a * 0.50, z + h * 0.57, a * 0.09, u * 0.7)         # four arms


def kuta(x, y, z, s):
    """A small stepped shrine on a ledge: body, eaves, a worn top."""
    j = 0.02
    box(x - s * .40, x + s * .40, y - s * .40, y + s * .40, z, z + s * .34, TOWER, j=j, skip=('b',))
    box(x - s * .55, x + s * .55, y - s * .55, y + s * .55, z + s * .34, z + s * .50, TOWER, j=j, top=s * .10)
    if rnd.random() < 0.12: return
    box(x - s * .36, x + s * .36, y - s * .36, y + s * .36, z + s * .50, z + s * .66, TOWER, j=j, skip=('b',))
    if rnd.random() < 0.25: return
    box(x - s * .42, x + s * .42, y - s * .42, y + s * .42, z + s * .66, z + s * .92, TOWER, j=j, top=s * .22)


def upright(cx, cy, z, w, h, d):
    """A plain standing slab on a ledge (many of the tower's panels are blank or worn smooth)."""
    q = frame(cx, cy, d); a = w / 2; slab_on(q, -a, a, -0.16, U(0.03, 0.10), z, z + h * U(0.85, 1.1), CARVE, U(0.45, 0.95), a * U(0, 0.3))


def pilaster(cx, cy, d, z0, z1, w=0.2, out=0.075):
    """A flat pillar on the wall: foot, shaft with a square block half way, rings, capital."""
    q = frame(cx, cy, d); a = w / 2; h = z1 - z0; t = U(0.85, 1.25)
    for f0, f1, k, o in ((0, .09, 1.35, 1.5), (.09, .13, 1.1, 1.2), (.13, .46, .86, .9), (.46, .60, 1.12, 1.25), (.60, .78, .86, .9), (.78, .82, 1.15, 1.35), (.82, .86, .8, .8), (.86, .91, 1.25, 1.5), (.91, 1, 1.6, 1.8)):
        slab_on(q, -a * k, a * k, -0.02, out * o, z0 + h * f0, z0 + h * f1, WALL, t * U(0.9, 1.1), 0, ('b', 2) if o < 1.1 else (2,))


def masonry(P, z0, z1, keep=None):
    """The plain wall: uneven courses of dressed blocks, washed grey, their joints dark."""
    z, hs = z0, []
    while z < z1 - 0.2: h = U(0.30, 0.50); hs.append(h); z += h
    k = (z1 - z0) / sum(hs); z = z0
    for h in hs: ring(P, z + 0.006, z + h * k - 0.006, 0, 0, col=WALL, long=0.62, j=0.016, broken=0, deep=0.1, keep=keep, bottom=False); z += h * k


# ---------------------------------------------------------------- the plan
SX0, SX1 = -6.75, -2.15                   # the sanctum: 4.6 m each way at its middle faces
SC, SH = (SX0 + SX1) / 2, (SX1 - SX0) / 2
AX0, AX1, AH = SX1 - 0.35, 0.5, 1.75      # the vestibule
MX0, MX1, MH = AX1, 6.7, 3.5              # the hall
PL, FL, WT = 1.0, 0.92, 3.38              # tops of the plinths, and of the walls
LEDGE = 4.50                              # the first ledge of the tower


def plinth(P, keep=None):
    """The moulded base: a broad foot, a sharp keel, a dark hollow, a cap."""
    k = dict(keep=keep, long=1.0)
    core(P, 0, PL, 0.0)
    ring(P, 0.00, 0.20, 0.34, 0.31, **k); ring(P, 0.20, 0.34, 0.27, 0.12, **k)
    ring(P, 0.38, 0.49, 0.16, 0.36, **k); ring(P, 0.49, 0.58, 0.36, 0.14, **k)
    ring(P, 0.58, 0.70, 0.07, 0.07, **k)
    ring(P, 0.70, 0.82, 0.22, 0.27, **k); ring(P, 0.82, 1.00, 0.12, 0.05, **k)


def cornice(P, z, keep=None):
    """From the wall's top to the first ledge: eaves, a band of blocks, eaves, a band of blocks."""
    k = dict(keep=keep)
    core(P, z - 0.02, LEDGE - 0.03, -0.03)
    ring(P, z, z + 0.10, 0.04, 0.13, **k); kapota(P, z + 0.10, 0.17, 0.38, **k); ring(P, z + 0.27, z + 0.34, 0.09, 0.09, **k)
    teeth(P, z + 0.34, 0.17, 0.22, keep=keep); ring(P, z + 0.51, z + 0.59, 0.20, 0.28, **k)
    kapota(P, z + 0.59, 0.16, 0.42, **k); ring(P, z + 0.75, z + 0.81, 0.08, 0.08, **k)
    teeth(P, z + 0.81, 0.20, 0.24, keep=keep); ring(P, z + 1.01, LEDGE, 0.24, 0.30, **k)


def tier(P, z, wall):
    """A storey of the tower, from its ledge up: a wall, a slab, a band of blocks, eaves, a band of blocks, a slab.
    Returns its top."""
    zz = z + wall + 0.10 + 0.20 + 0.16 + 0.07 + 0.19 + 0.10
    core(P, z, zz - 0.03, -0.05)
    ring(P, z, z + wall * 0.5, 0, 0, long=0.5); ring(P, z + wall * 0.5, z + wall, 0.03, 0.03, long=0.5); z += wall
    ring(P, z, z + 0.10, 0.12, 0.17); z += 0.10; teeth(P, z, 0.20, 0.13, 0.15, 0.24); z += 0.20
    kapota(P, z, 0.16, 0.23); z += 0.16; ring(P, z, z + 0.07, 0.02, 0.02); z += 0.07
    teeth(P, z, 0.19, 0.11, 0.15, 0.24); z += 0.19; ring(P, z, z + 0.10, 0.13, 0.16); z += 0.10
    return z


def ledge(cx, z, H, up, s, w, h, east=True):
    """What stands on a ledge of the tower: a carved panel in the middle of each face, blank slabs beside it, small shrines
    at the corners. H: half width of the ledge; up: of the storey behind."""
    c = H - 0.32
    for sx in (-1, 1):
        for sy in (-1, 1): kuta(cx + sx * (c - s * 0.35), sy * (c - s * 0.35), z, s * U(0.92, 1.08))
    for d in 'nsw' + ('e' if east else ''):
        ox, oy = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}[d]; r = up + 0.20
        stele(cx + ox * r, oy * r, z, w, h, d)
        for t in (-1, 1):
            a, b = t * (w / 2 + 0.20), t * c * 0.60
            upright(cx + ox * (r + 0.02) - oy * a, oy * (r + 0.02) + ox * a, z, 0.16, h * 0.62, d)
            m = c - s * 0.42; kuta(cx + ox * m - oy * b, oy * m + ox * b, z, s * 0.62)


def sanctum():
    P = ratha(SC, SH); free = lambda x, y: not (x > SX1 - 0.4 and abs(y) < AH - 0.05)
    plinth(P, free); core(P, PL, WT, -0.05)
    ring(P, PL, PL + 0.13, 0.07, 0.05, col=WALL, keep=free); masonry(P, PL + 0.13, WT - 0.34, free)
    ring(P, WT - 0.34, WT - 0.18, 0.02, 0.05, col=WALL, keep=free); ring(P, WT - 0.18, WT, 0.08, 0.02, col=WALL, keep=free)
    c, m = SH - 0.32, SH - 0.16
    for d in 'nsw':                       # the pillars that mark each step of the wall
        ox, oy = {'n': (0, 1), 's': (0, -1), 'w': (-1, 0)}[d]
        for r, o in ((c - 0.13, c), (c * 0.70 + 0.12, c), (c * 0.70 - 0.13, m), (c * 0.38 + 0.12, m), (c * 0.38 - 0.13, SH)):
            for t in (-1, 1):
                x, y = SC + ox * o - oy * r * t, oy * o + ox * r * t
                if free(x, y): pilaster(x, y, d, PL + 0.13, WT - 0.30)
    cornice(P, WT, free)
    H1, H2, H3 = 1.76, 1.40, 1.10
    ledge(SC, LEDGE, SH + 0.14, H1, 0.66, 0.66, 1.12, False)
    z = tier(ratha(SC, H1, 0.8), LEDGE, 0.50)
    ledge(SC, z, H1 + 0.16, H2, 0.54, 0.50, 0.86)
    z = tier(ratha(SC, H2, 0.62), z, 0.42)
    # the crown: a last low storey with blank panels, and a broad flattened top, some of its stones gone
    P3 = ratha(SC, H3, 0.4); core(P3, z, z + 0.86, -0.08)
    for d in 'nsew':
        ox, oy = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}[d]; upright(SC + ox * (H3 + 0.16), oy * (H3 + 0.16), z, 0.36, 0.66, d)
        for t in (-1, 1): upright(SC + ox * H3 - oy * t * 0.72, oy * H3 + ox * t * 0.72, z, 0.16, 0.34, d)
    ring(P3, z, z + 0.24, 0, 0); kapota(P3, z + 0.24, 0.15, 0.17); ring(P3, z + 0.39, z + 0.46, 0, 0); ring(P3, z + 0.46, z + 0.58, 0.10, 0.17)
    ring(P3, z + 0.58, z + 0.88, 0.10, -0.24, deep=0.4, broken=0.12); z += 0.88
    for h, r in ((0.13, 0.80), (0.11, 0.66), (0.13, 0.72)):
        ring(rect(SC - r, SC + r, -r, r), z, z + h, 0, 0.02, deep=r * 0.98, broken=0.15); z += h
    box(SC - 0.42, SC + 0.30, -0.36, 0.40, z, z + 0.17, TOWER, j=0.03); box(SC - 0.1, SC + 0.34, -0.25, 0.2, z + 0.17, z + 0.29, TOWER, j=0.03)
    return z + 0.29


def vestibule():
    P = rect(AX0, AX1, -AH, AH); side = lambda x, y: abs(y) > AH - 0.1 and x > SX1 - 0.25
    plinth(P, side); core(P, PL, WT, -0.05)
    ring(P, PL, PL + 0.13, 0.07, 0.05, col=WALL, keep=side); masonry(P, PL + 0.13, WT - 0.34, side)
    ring(P, WT - 0.34, WT - 0.18, 0.02, 0.05, col=WALL, keep=side); ring(P, WT - 0.18, WT, 0.08, 0.02, col=WALL, keep=side)
    for sy, d in ((1, 'n'), (-1, 's')):
        pilaster(AX1 - 0.16, sy * AH, d, PL + 0.13, WT - 0.30, 0.26); pilaster(SX1 + 0.42, sy * AH, d, PL + 0.13, WT - 0.30)
        q = frame((SX1 + AX1) / 2 + 0.12, sy * AH, d)                     # a carved band across the wall
        slab_on(q, -0.98, 0.98, 0, 0.06, 2.42, 2.70, CARVE, 0.8)
        for i in range(12): r = -0.9 + i * 0.1636; p = [q(r + dx, 0.066, 2.56 + dz) for dx, dz in ((-.065, 0), (0, -.09), (.065, 0), (0, .09))]; m = q(r, 0.10, 2.56); [face([p[k], p[(k + 1) % 4], m], CARVE, 1.35) for k in range(4)]
    out = lambda x, y: x > SX1 - 0.25
    cornice(P, WT, out)
    # the tower's front over it: lower, long, square, under one flat cover
    Q = rect(AX0 - 0.3, AX1 - 0.22, -1.12, 1.12); z = LEDGE
    for sy in (-1, 1):
        for x in (SX1 + 0.45, SX1 + 1.25, AX1 - 0.12): kuta(x, sy * (AH - 0.12), z, 0.42)
        upright(SX1 + 0.85, sy * 1.45, z, 0.3, 0.5, 'n' if sy > 0 else 's')
    core(Q, z, z + 1.50, -0.05); keep = lambda x, y: x > SX1 + 0.1
    ring(Q, z, z + 0.24, 0, 0, keep=keep); ring(Q, z + 0.24, z + 0.46, 0.03, 0.03, keep=keep); kapota(Q, z + 0.46, 0.15, 0.20, keep=keep)
    ring(Q, z + 0.61, z + 0.67, 0.02, 0.02, keep=keep); teeth(Q, z + 0.67, 0.17, 0.12, keep=keep); ring(Q, z + 0.84, z + 0.93, 0.14, 0.2, keep=keep)
    ring(Q, z + 0.93, z + 1.18, 0.02, 0.02, keep=keep); kapota(Q, z + 1.18, 0.14, 0.18, keep=keep); ring(Q, z + 1.32, z + 1.50, 0.06, 0.12, deep=1.05, long=1.1, keep=keep, broken=0.12)
    stele(AX1 - 0.18, 0, z + 0.02, 0.62, 1.0, 'e')
    # the doorway into the dark, in a stepped frame, with a pierced stone screen each side
    _dim[0] = 0.6
    for o, w, z1 in ((0.05, 0.95, 2.75), (0.09, 0.78, 2.62), (0.13, 0.62, 2.5)): box(AX1, AX1 + o, -w, w, FL, z1, COL, 1.0, ('b', 3))
    box(AX1 + 0.13, AX1 + 0.14, -0.42, 0.42, FL + 0.08, 2.3, DARK, 1)
    for sy in (-1, 1):
        for i in range(4):
            for k in range(2): y, zz = sy * (1.1 + k * 0.26), 1.2 + i * 0.34; box(AX1, AX1 + 0.05, y - 0.08, y + 0.08, zz, zz + 0.2, DARK, 1, ('b', 't', 3))
    _dim[0] = 1.0


# ---------------------------------------------------------------- the hall
TOP = 3.02                                 # the columns' tops
SEATZ = 1.50                               # the seat's top
OPEN_E, OPEN_N = 0.85, (0.95, 2.35)        # half width of the east entrance; where the north and south ones lie, near the vestibule


def column(x, y, z0, z1, k=1.0):
    """A stout column, turned on a lathe: square foot, rings, a square block, rings, a wide round capital, a cross of brackets."""
    h = z1 - z0; a = 0.27 * k; t = tone()
    box(x - a, x + a, y - a, y + a, z0, z0 + h * .10, COL, t, ('b',))
    spin(x, y, [(z0 + h * f, r * k) for f, r in ((.10, .20), (.14, .27), (.18, .27), (.20, .20), (.24, .20), (.26, .25), (.30, .25), (.33, .18), (.38, .22), (.40, .19))], COL, 10)
    b = 0.225 * k; box(x - b, x + b, y - b, y + b, z0 + h * .39, z0 + h * .60, COL, t * 1.15)
    spin(x, y, [(z0 + h * f, r * k) for f, r in ((.60, .18), (.63, .24), (.66, .24), (.68, .16), (.72, .17), (.75, .27), (.78, .28), (.80, .19), (.82, .20), (.88, .33), (.90, .33))], COL, 10)
    c, e = 0.15 * k, 0.42 * k
    for u, v in ((e, c), (c, e)): hexa([(x - u * .72, y - v, z0 + h * .90), (x + u * .72, y - v, z0 + h * .90), (x + u * .72, y + v, z0 + h * .90), (x - u * .72, y + v, z0 + h * .90)], [(x - u, y - v, z1), (x + u, y - v, z1), (x + u, y + v, z1), (x - u, y + v, z1)], COL, t)


def beads(q, r0, r1, z, h):
    """A band of small carved lozenges along the seat's wall."""
    n = max(1, round((r1 - r0) / 0.17))
    for i in range(n):
        r = r0 + (r1 - r0) * (i + 0.5) / n; p = [q(r + dx, 0.012, z + dz) for dx, dz in ((-.06, 0), (0, -h / 2), (.06, 0), (0, h / 2))]; m = q(r, 0.05, z); s = U(0.9, 1.4)
        for k in range(4): face([p[k], p[(k + 1) % 4], m], CARVE, s * (0.75 + 0.2 * k))


def hall():
    P = rect(MX0, MX1, -MH, MH)
    gap = lambda x, y: x > MX0 + 0.1 and not (x > MX1 - 0.1 and abs(y) < OPEN_E) and not (abs(y) > MH - 0.1 and OPEN_N[0] < x < OPEN_N[1])
    fr = lambda x, y: x > MX0 + 0.05
    core(P, 0, FL - 0.02, -0.02)
    kw = dict(col=SEAT, keep=fr, long=1.1)
    ring(P, 0.00, 0.20, 0.40, 0.37, **kw); ring(P, 0.20, 0.33, 0.33, 0.18, **kw); ring(P, 0.36, 0.47, 0.20, 0.38, **kw)
    ring(P, 0.47, 0.56, 0.38, 0.16, **kw); ring(P, 0.56, 0.66, 0.08, 0.08, **kw); ring(P, 0.66, 0.78, 0.26, 0.31, **kw); ring(P, 0.78, FL, 0.20, 0.14, **kw)
    _dim[0] = 0.6; box(MX0, MX1, -MH, MH, FL - 0.05, FL, SEAT, 0.8, ('b',)); _dim[0] = 1.0
    # the low seat all round, open at the three entrances: a carved wall under a broad, uneven slab
    runs = [('e', MX1, 0, OPEN_E, MH), ('e', MX1, 0, -MH, -OPEN_E)] + [(d, 0, s * MH, *sorted((-s * OPEN_N[1], -s * MX1))) for d, s in (('n', 1), ('s', -1))]
    for d, cx, cy, r0, r1 in runs:
        q = frame(cx, cy, d)
        m = max(1, round((r1 - r0) / 1.1))
        for i in range(m):
            a, b = r0 + (r1 - r0) * i / m, r0 + (r1 - r0) * (i + 1) / m
            slab_on(q, a + 0.008, b - 0.008, -0.45, 0.0, FL, SEATZ - 0.11, SEAT, U(0.6, 0.85))
        slab_on(q, r0, r1, -0.02, 0.05, FL, FL + 0.08, SEAT, 1.0)
        beads(q, r0 + 0.12, r1 - 0.12, FL + 0.27, 0.24)
        slab_on(q, r0, r1, -0.02, 0.06, SEATZ - 0.18, SEATZ - 0.11, SEAT, 1.0)
        m = max(1, round((r1 - r0) / 1.4))
        for i in range(m):
            a, b = r0 + (r1 - r0) * i / m - (0.06 if i == 0 else 0), r0 + (r1 - r0) * (i + 1) / m + (0.06 if i == m - 1 else 0); o, z = 0.13 + U(-.035, .035), SEATZ + U(-.015, .015)
            slab_on(q, a + 0.01, b - 0.01, -0.56, o, SEATZ - 0.11, z, SEAT, U(0.95, 1.4), 0, ())
    # the steps, a block each side of them
    def steps(d, at, half):
        q = frame(MX1, at, d) if d == 'e' else frame(at, MH if d == 'n' else -MH, d)
        for i in range(4): slab_on(q, -half, half, 0, 0.40 + 0.30 * (4 - i) - 0.02, 0 if i == 0 else i * FL / 4.6, (i + 1) * FL / 4.6, SEAT, U(0.8, 1.3))
        for s in (-1, 1): r = sorted((s * half, s * (half + 0.24))); slab_on(q, *r, 0, 1.15, 0, 0.42, SEAT, U(0.8, 1.1)); slab_on(q, *r, 0, 0.75, 0.42, 0.80, SEAT, U(0.8, 1.1))
    steps('e', 0, OPEN_E - 0.05)
    for d in 'ns': steps(d, sum(OPEN_N) / 2, (OPEN_N[1] - OPEN_N[0]) / 2 - 0.05)
    # columns: on the seat round the edge, four taller ones inside carrying the middle of the roof
    e = 0.30; xs, ys = (OPEN_N[1] + 0.35, (OPEN_N[1] + 0.35 + MX1 - e) / 2, MX1 - e), (-MH + e, -1.25, 1.25, MH - e)
    for x in xs:
        for y in (ys[0], ys[3]): column(x, y, SEATZ, TOP)
    for y in ys[1:3]: column(MX1 - e, y, SEATZ, TOP)
    _dim[0] = 0.55
    for x in (2.35, 4.55):
        for y in ys[1:3]: column(x, y, FL, TOP, 1.12)
    for y in (ys[0], ys[3]): box(MX0, MX0 + 0.22, y - 0.22, y + 0.22, FL, TOP + 0.3, COL)       # half pillars against the vestibule
    for y in ys: box(MX0, MX1 - 0.1, y - 0.17, y + 0.17, TOP, TOP + 0.24, COL)
    for x in (2.35, 4.55, MX1 - e): box(x - 0.17, x + 0.17, -MH + 0.13, MH - 0.13, TOP - 0.002, TOP + 0.235, COL)
    box(MX0, MX1, -MH, MH, TOP + 0.24, TOP + 0.3, COL, 0.5, ('t',))
    # the lotus ceiling between the four middle columns: eight-pointed flowers round a large one
    for x, y, r in [(3.45, 0, 0.42)] + [(3.45 + 0.78 * math.cos(k * math.pi / 4), 0.78 * math.sin(k * math.pi / 4), 0.24) for k in range(8)]:
        z = TOP + 0.235; p = [(x + (r if i % 2 else r * 0.72) * math.cos(i * math.pi / 8), y + (r if i % 2 else r * 0.72) * math.sin(i * math.pi / 8), z - 0.02) for i in range(16)]
        for i in range(16): face([p[(i + 1) % 16], p[i], (x, y, z - 0.12)], CARVE, 1.6 + 0.3 * (i % 2))
    # the Nandi on its low block in the middle, its head lost
    box(2.95, 3.95, -0.36, 0.36, FL, FL + 0.24, COL, 1.2, ('b',))
    box(3.0, 3.85, -0.24, 0.24, FL + 0.24, FL + 0.56, COL, 1.5, ('b',), 0, 0.07); box(3.02, 3.36, -0.16, 0.16, FL + 0.54, FL + 0.74, COL, 1.5, ('b',), 0, 0.06)
    _dim[0] = 1.0


def roof():
    """The hall's roof: long heavy slabs laid from the ridge to deep eaves, side by side down the north and south, fanning
    out round the two east corners; uneven edges, cracks, and a cover stone along the ridge and the hips."""
    E, z0, up, th = 0.66, 3.17, 1.32, 0.13; X0, X1, H = MX0 - 0.25, MX1 + E, MH + E; R = (X1 - H * 0.72, 0, z0 + up)       # R: where ridge and hips meet
    def slab(t0, t1, e0, e1):
        """One slab: its two top corners, its two eave corners. Broken across once or twice; every piece sits a little differently."""
        s = U(0.72, 1.3); lift = U(-.02, .03); over = U(-.10, .07); f = [0.0, U(.35, .65), 1.0] if rnd.random() < 0.65 else [0.0, U(.25, .4), U(.6, .8), 1.0]
        at = lambda a, b, t: tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
        ln = lambda a, b: math.dist(a, b)
        for k, (a, b) in enumerate(zip(f, f[1:])):
            last = b == 1.0; b2 = b + (over / 4.2 if last else -0.004); d = lift + U(-.014, .014); g = 0.008
            tl, tr, bl, br = at(t0, e0, a), at(t1, e1, a), at(t0, e0, b2), at(t1, e1, b2)
            if last: j = U(-.03, .03) / 4.2; bl, br = at(t0, e0, b2 + j), at(t1, e1, b2 - j)
            def inn(p, q): L = ln(p, q); return p if L < 0.05 else at(p, q, g / L)
            tl, tr, bl, br = inn(tl, tr), inn(tr, tl), inn(bl, br), inn(br, bl); u = lambda p, dz: (p[0], p[1], p[2] + dz)
            top, bot = [u(p, d) for p in (bl, br, tr, tl)], [u(p, d - th) for p in (bl, br, tr, tl)]
            if (top[1][0] - top[0][0]) * (top[2][1] - top[0][1]) - (top[1][1] - top[0][1]) * (top[2][0] - top[0][0]) < 0: top, bot = [top[1], top[0], top[3], top[2]], [bot[1], bot[0], bot[3], bot[2]]
            sh = s * U(0.9, 1.1); three = ln(top[2], top[3]) < 0.03
            face(top[:3] if three else top, ROOF, sh)
            face((bot[:3] if three else bot)[::-1], ROOF, 0.35)
            for i in range(3 if three else 4):
                m = (i + 1) % (3 if three else 4)
                if last and i == 0 or i in (1, 3): face([bot[i], bot[m], top[m], top[i]], ROOF, sh * 0.8)
    def cuts(a, b, w): n = max(1, round(abs(b - a) / w)); return [a + (b - a) * (i + (U(-.2, .2) if 0 < i < n else 0)) / n for i in range(n + 1)]
    for s in (-1, 1):
        c = cuts(X0, R[0], 0.62)
        for a, b in zip(c, c[1:]): slab((a, 0, R[2]), (b, 0, R[2]), (a, s * H, z0), (b, s * H, z0))
        c = cuts(R[0], X1, 0.62)
        for a, b in zip(c, c[1:]): slab(R, R, (a, s * H, z0), (b, s * H, z0))
    c = cuts(-H, H, 0.66)
    for a, b in zip(c, c[1:]): slab(R, R, (X1, a, z0), (X1, b, z0))
    # the cover stones
    def cover(p, q, w, n):
        L = math.hypot(q[0] - p[0], q[1] - p[1]); nx, ny = -(q[1] - p[1]) / L, (q[0] - p[0]) / L
        for i in range(n):
            a, b = i / n + 0.004, (i + 1) / n - 0.004; A, B = ([p[k] + (q[k] - p[k]) * t for k in range(3)] for t in (a, b)); d = 0.05 + U(-.01, .02); v = w * U(0.85, 1.15)
            lo = [(A[0] - nx * v, A[1] - ny * v, A[2] - 0.05), (B[0] - nx * v, B[1] - ny * v, B[2] - 0.05), (B[0] + nx * v, B[1] + ny * v, B[2] - 0.05), (A[0] + nx * v, A[1] + ny * v, A[2] - 0.05)]
            k = 0.55; hi = [(A[0] - nx * v * k, A[1] - ny * v * k, A[2] + d), (B[0] - nx * v * k, B[1] - ny * v * k, B[2] + d), (B[0] + nx * v * k, B[1] + ny * v * k, B[2] + d), (A[0] + nx * v * k, A[1] + ny * v * k, A[2] + d)]
            hexa(lo, hi, ROOF, U(0.75, 1.15), ('b',))
    cover((X0, 0, R[2]), R, 0.20, 4)
    for s in (-1, 1): cover(R, (X1 - 0.02, s * (H - 0.02), z0), 0.17, 4)


def apron():
    """The paving round the temple: pinkish slabs (deep at the edges: it stands on uneven ground)."""
    x0, x1, y0, y1 = -9.5, 10.2, -6.1, 6.1
    box(x0, x1, y0, y1, -1.5, 0.05, PAVE, 0.45, ('b',))
    y = y0
    while y < y1 - 0.05:
        h = min(U(0.7, 1.0), y1 - y); h = y1 - y if y1 - y - h < 0.35 else h; x = x0
        while x < x1 - 0.05:
            w = min(U(0.9, 1.6), x1 - x); w = x1 - x if x1 - x - w < 0.45 else w
            if not (SX0 + .3 < x and x + w < MX1 - .2 and abs(y + h / 2) < 1.6):
                z = 0.075 + U(-.008, .008); face([(x + .012, y + .012, z), (x + w - .012, y + .012, z), (x + w - .012, y + h - .012, z), (x + .012, y + h - .012, z)], PAVE, U(0.72, 1.12))
            x += w
        y += h


def build():
    for f in (V, F, C): f.clear()
    apron(); top = sanctum(); vestibule(); hall(); roof()
    tris = sum(len(f) - 2 for f in F); print('TAMBDI SURLA:', len(F), 'faces,', tris, 'triangles, top of the tower', round(top, 2), 'm')
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    root = bpy.data.objects.new(NAME, None); bpy.context.scene.collection.objects.link(root); root.rotation_euler = (0, 0, math.radians(AXIS_DEG))
    me = bpy.data.meshes.new('TS_stone'); me.from_pydata(V, [], F)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        for li in p.loop_indices: ca.data[li].color = (*C[p.index], 1)
    m = bpy.data.materials.new('ts_stone'); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = 0.95
    a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color']); me.materials.append(m)
    ob = bpy.data.objects.new('TS_stone', me); bpy.context.scene.collection.objects.link(ob); ob.parent = root


def export():
    """Written by hand: positions, a byte a colour, and the faces; no normals (every face is flat, the game works them out),
    the numbers cut to a millimetre or so, so that they pack small. Blender's own exporter made it four times the size."""
    ca, sa = math.cos(math.radians(AXIS_DEG)), math.sin(math.radians(AXIS_DEG)); cut = lambda v: round(v * 512) / 512
    pos, col, idx = bytearray(), bytearray(), bytearray(); lo, hi, n, ni = [1e9] * 3, [-1e9] * 3, 0, 0
    for f, c in zip(F, C):
        for i in f:
            x, y, z = V[i]; p = (cut(x * ca - y * sa), cut(z), cut(-(x * sa + y * ca)))
            pos += struct.pack('<3f', *p); lo = [min(a, b) for a, b in zip(lo, p)]; hi = [max(a, b) for a, b in zip(hi, p)]
            col += bytes(min(255, max(0, round(v * 255 * 2))) for v in c) + b'\xff'      # (doubled: the stone is dark, a byte would be too coarse; the game halves it)
        for k in range(1, len(f) - 1): idx += struct.pack('<3I', n, n + k, n + k + 1); ni += 3
        n += len(f)
    bufs, off, views = bytes(pos) + bytes(col) + bytes(idx), 0, []
    for b, t in ((pos, 34962), (col, 34962), (idx, 34963)): views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': t}); off += len(b)
    j = {'asset': {'version': '2.0', 'generator': 'tambdi-surla-mahadev/build.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': NAME, 'mesh': 0}],
         'materials': [{'name': 'ts_stone', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.95}}],
         'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1}, 'indices': 2, 'material': 0}]}], 'buffers': [{'byteLength': len(bufs)}], 'bufferViews': views,
         'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': lo, 'max': hi}, {'bufferView': 1, 'componentType': 5121, 'normalized': True, 'count': n, 'type': 'VEC4'}, {'bufferView': 2, 'componentType': 5125, 'count': ni, 'type': 'SCALAR'}]}
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    out = ROOT / 'web' / 'public' / 'models' / f'{NAME}.glb'
    out.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bufs)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bufs), b'BIN\0') + bufs)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / f'{NAME}.blend'), copy=True, compress=True)
    print('EXPORTED', out, out.stat().st_size)


build()
if '--export' in sys.argv: export()
