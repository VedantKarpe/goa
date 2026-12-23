"""St Cajetan (the Church of Divine Providence), Old Goa, for the 3D game: the church, the Pastoral Institute's wing
that meets it at the front, and the old convent buildings behind.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_stcajetan.py

writes web/public/models/stcajetan.glb. Metres; Blender x = east, y = north, z = up; the origin is 15.505639, 73.915244.
The front faces WEST-SOUTH-WEST (the outline's west side, turned 14.95 degrees), toward the forecourt; the river is north.

Where the sizes come from. A camera was fitted to each of the user's two drone photographs at once, its scale and place
set by OpenStreetMap's outlines (ways 1467001285, 1349252642, 477447701). Most points then agree to 1 pixel in both.
  measured in both photographs: front 27.8 m wide; main cornice 13.6; pediment 18; attic cornice 19.6; turret tips 31.7;
      drum 10.6 across, 11.6 over its pilasters; dome from 26.4; the cross on the lantern 35.0; cross arms' eaves 17.2 and ridges 20.6;
      south wall, its two stepped buttresses and the spur at the front, which end on the outline's south edge
  measured in one photograph: every opening and column of the front, the turrets' and the drum's openings, the wing's bays
  estimated: depths of mouldings and recesses, thickness of buttresses, roofs of the buildings behind (about 1 m)
  the map corrected: the whole wing stands 1.6 m to the north-east of its outline, as both photographs show the front's
      last window and column clear of it and its far corner nearer. The church outline's south-east corner (X 35 to 44)
      is left out: no building shows there. The two long buildings behind are full height only to X 60 and 73, as the
      photographs show; to the end of their outlines (80, 89) they go on as low roofs, whose height is a guess.
  not checked against a photograph: the north and east sides, the chancel, the courtyard. Kept plain, the buttresses on
      the north mirrored from the south because the outline is as wide on that side.
No published heights were found. The ground at the Institute's porch is about 1.5 to 2 m higher than at the church doors.

In here a "frame" is a wall: u along it (to the right for who looks at it), v out of it, h up. Plan positions X (into the
church from the front) and Y (north along the front) are the outline's own, from its corner at -20.4, -25.2.
"""
import bpy, math, pathlib
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
TURN = math.atan2(9.0, 33.7); AX, AY = -20.4, -25.2
CT, ST = math.cos(TURN), math.sin(TURN)
WHITE, SHADE, OLD, MOSS = '#f3f1ea', '#d6d3ca', '#a9a89f', '#56605c'          # lime, lime in recesses, weathered ledges, mossy ledges
STAIN, SLAB, STAINED = '#8d8c85', '#d3cfc4', '#e4ded2'                        # the turrets' dark tops; the buttresses' slabs and their stained sides
TILE, WTILE, RIDGE_, REDTILE = '#8f5f49', '#835f4e', '#a07a66', '#b3706a'
GLASS, WOOD, DOOR, DARK = '#2b2f36', '#74454a', '#7c3c47', '#191719'
DOME, RIB, CAP, TERR = '#cdc8bb', '#99968b', '#b8b0a1', '#bbb09d'
PANEL, SHUT, BASALT = '#c4c0b3', '#b08c87', '#55524d'                          # the Institute's grey bays and rose shutters; the statues
parts = {}; FR = None


def frame(X, Y, deg):
    """The wall whose foot is at plan X, Y and which faces `deg` (180 = the front's way, -90 = south)."""
    global FR; a = math.radians(deg); FR = (X, Y, math.cos(a), math.sin(a))
def D(u, v, h):
    _, _, c, s = FR; x, y = v * c - u * s, v * s + u * c; return (x * CT - y * ST, x * ST + y * CT, h)
def W(u, v, h):
    X, Y, c, s = FR; x, y = X + v * c - u * s, Y + v * s + u * c; return (AX + x * CT - y * ST, AY + x * ST + y * CT, h)


def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look along `want` (one direction, or one a face) or away from the point `mid`."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f); nrm = Vector((0, 0, 0))
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        d = (c - Vector(mid)) if mid is not None else Vector(want[k] if isinstance(want, list) else want)
        w = f if nrm.dot(d) >= 0 else f[::-1]; n = len(V); V.extend(verts[i] for i in w); F.append(tuple(range(n, n + len(w))))
def box(col, u0, u1, v0, v1, h0, h1, no='', top=None):
    """`no`: faces left out as they never show (b bottom, t top, i inner, o outer, l, r). `top`: the top's own colour."""
    u0, u1 = sorted((u0, u1)); v0, v1 = sorted((v0, v1)); p = [W(u, v, h) for h in (h0, h1) for v in (v0, v1) for u in (u0, u1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'i': (0, 4, 5, 1), 'o': (2, 3, 7, 6), 'l': (0, 2, 6, 4), 'r': (1, 5, 7, 3)}
    m = W((u0 + u1) / 2, (v0 + v1) / 2, (h0 + h1) / 2)
    add(col, p, [q for k, q in f.items() if k not in no and not (top and k == 't')], mid=m)
    if top: add(top, p, [f['t']], (0, 0, 1))
def plate(col, outer, holes=(), v0=0., v1=.5, inner=None, plane='u', back=False):
    """A slab cut to an outline (points along, up) with openings through it. plane 'v': a wall across, its points (v, h)."""
    pt = (lambda a, h, d: W(a, d, h)) if plane == 'u' else (lambda a, h, d: W(d, a, h))
    dr = (lambda a, h, d: D(a, d, h)) if plane == 'u' else (lambda a, h, d: D(d, a, h))
    area = lambda q: sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))
    outer = list(outer) if area(outer) > 0 else list(outer)[::-1]; hs = [list(h) if area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [outer, *hs]; flat = [q for l in loops for q in l]; tri = tessellate_polygon([[Vector((a, h, 0)) for a, h in l] for l in loops])
    add(col, [pt(a, h, v1) for a, h in flat], tri, dr(0, 0, 1))
    if back: add(col, [pt(a, h, v0) for a, h in flat], tri, dr(0, 0, -1))
    for k, l in enumerate(loops):
        n = len(l); vs = [pt(a, h, v) for v in (v0, v1) for a, h in l]
        add(inner if k and inner else col, vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [dr(l[(i + 1) % n][1] - l[i][1], l[i][0] - l[(i + 1) % n][0], 0) for i in range(n)])
def face(col, o, v):              # a flat pane in the wall's plane
    add(col, [W(a, v, h) for a, h in o], tessellate_polygon([[Vector((a, h, 0)) for a, h in o]]), D(0, 1, 0))
def lathe(col, u, v, h, prof, n=10, turn=0., cap=True):
    vs, fs = [], []
    for r, z in prof:
        for k in range(n): a = (k + turn) / n * 2 * math.pi; vs.append(W(u + r * math.cos(a), v + r * math.sin(a), h + z))
    want = []
    for j in range(len(prof) - 1):
        (r0, z0), (r1, z1) = prof[j], prof[j + 1]
        for k in range(n):
            q = (k + 1) % n; a = (k + .5 + turn) / n * 2 * math.pi; fs.append((j * n + k, j * n + q, (j + 1) * n + q, (j + 1) * n + k)); want.append(D((z1 - z0) * math.cos(a), (z1 - z0) * math.sin(a), r0 - r1))
    if cap: fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n))); want.append((0, 0, 1))
    add(col, vs, fs, want)


def arch(u, w, h0, spring, n=10, flat=1.):
    return [(u - w / 2, h0), (u + w / 2, h0)] + [(u + w / 2 * math.cos(k / n * math.pi), spring + flat * w / 2 * math.sin(k / n * math.pi)) for k in range(n + 1)]
rect = lambda u, w, h0, h1: [(u - w / 2, h0), (u + w / 2, h0), (u + w / 2, h1), (u - w / 2, h1)]
oval = lambda u, h, a, b, n=14: [(u + a * math.cos(k / n * 2 * math.pi), h + b * math.sin(k / n * 2 * math.pi)) for k in range(n)]
sides = (-1, 1)
def ledge(u0, u1, v, h0, h1, d, top=OLD, ret=True, steps=((1., .0, .34), (.66, .34, .66), (.33, .66, 1.)), back=0.):
    """A moulded cornice from h0 up to h1 standing d out of the wall at v, its top weathered."""
    for i, (k, a, b) in enumerate(steps):
        e = d * k; r = e if ret else 0; H = h1 - h0; box(STAIN if i == 0 else WHITE, u0 - r, u1 + r, v - back, v + e, h1 - b * H, h1 - a * H, 'i' if i == 0 and not back else 'it', top if i == 0 else None)
def hood(kind, u, w, h, v, d=.28):
    """The little pediment over an opening: 't' a triangle, 's' a shallow arc, 'l' a straight ledge."""
    box(WHITE, u - w / 2, u + w / 2, v, v + d * .7, h, h + .14, 'i')
    if kind == 'l': box(WHITE, u - w / 2 - .1, u + w / 2 + .1, v, v + d, h + .14, h + .3, 'i', OLD); return
    o = [(-w / 2 - .08, .14), (w / 2 + .08, .14)]; t = [(w / 2 + .08, .3), (0, .3 + w * .24), (-w / 2 - .08, .3)] if kind == 't' else [((w / 2 + .08) * math.cos(k / 8 * math.pi), .28 + w * .19 * math.sin(k / 8 * math.pi)) for k in range(9)]
    plate(WHITE, [(u + a, h + b) for a, b in o + t], v0=v, v1=v + .1)
    for (a, b), (c, e) in zip(t, t[1:]):        # its raised, weathered edge
        n = 'i'; P = [W(u + x, y, h + z) for y in (v, v + d) for x, z in ((a, b - .1), (c, e - .1), (c, e + .05), (a, b + .05))]
        add(WHITE, P, [(4, 5, 6, 7), (0, 1, 5, 4)], [D(0, 1, 0), (0, 0, -1)]); add(MOSS, P, [(3, 2, 6, 7)], (0, 0, 1))
def frame_round(o, w, d, v, col=WHITE):         # the raised moulding round an opening, its foot left open
    c = [sum(p[i] for p in o) / len(o) for i in (0, 1)]; us = [p[0] for p in o]; hs = [p[1] for p in o]; hu, hh = (max(us) - min(us)) / 2, max(hs) - min(hs); m = (max(us) + min(us)) / 2; b = min(hs)
    out = [(m + (a - m) * (1 + w / hu), b + (h - b) * (1 + w / hh)) for a, h in o]
    n = len(o); f = [(i, (i + 1) % n) for i in range(n) if not (o[i][1] == b and o[(i + 1) % n][1] == b)]
    for i, j in f:
        P = [W(*p, h) for p, h in (((o[i][0], v + d), o[i][1]), ((o[j][0], v + d), o[j][1]), ((out[j][0], v + d), out[j][1]), ((out[i][0], v + d), out[i][1]), ((out[i][0], v), out[i][1]), ((out[j][0], v), out[j][1]))]
        add(col, P, [(0, 1, 2, 3), (3, 2, 5, 4)], [D(0, 1, 0), D(out[i][0] + out[j][0] - 2 * m, 0, out[i][1] + out[j][1] - 2 * (b + hh / 2))])
def sash(o, v, col=WOOD, nu=2, nh=3, t=.07):
    """Dark glass in an opening, behind wooden bars."""
    face(GLASS, o, v); us = [p[0] for p in o]; hs = [p[1] for p in o]; u0, u1, h0, h1 = min(us), max(us), min(hs), max(hs); r = (u1 - u0) / 2; sq = len(o) == 4; sp = h1 if sq else h1 - r
    for k in range(nu + 1):
        u = u0 + t + (u1 - u0 - 2 * t) * k / nu; top = h1 if sq else sp + math.sqrt(max(0, r * r - (abs(u - (u0 + u1) / 2) + t) ** 2)); box(col, u - t, u + t, v, v + .07, h0, top, 'bti')
    for k in range(nh + 1): h = h0 + t + (sp - h0 - 2 * t) * k / nh; box(col, u0, u1, v, v + .08, h - t * .8, h + t * .8, 'ilr')
def rail(u0, u1, v, h0, h1, step=.42, d=.2, ends=True, col=WHITE, top=OLD, w=.13):
    """A balustrade: two rails and its little posts."""
    box(col, u0, u1, v - d / 2, v + d / 2, h0, h0 + .16, 'b'); box(col, u0, u1, v - d / 2 - .04, v + d / 2 + .04, h1 - .17, h1, '', top)
    n = max(2, round((u1 - u0) / step)); q = w / 2
    for k in range(n): c = u0 + (k + .5) * (u1 - u0) / n; box(col, c - q, c + q, v - q, v + q, h0 + .16, h1 - .17, 'bt')
def roof(u0, u1, v0, v1, e, r, axis='u', hips=(1, 1), over=.5, col=TILE, ridge=RIDGE_, walls=True):
    """A tiled roof over a rectangle, eaves at e, ridge at r along `axis`; hips: which ends slope (length = share of the half width)."""
    P0 = (lambda a, b, h: W(a, b, h)) if axis == 'u' else (lambda a, b, h: W(b, a, h))
    a0, a1, b0, b1 = (u0, u1, v0, v1) if axis == 'u' else (v0, v1, u0, u1); half = (b1 - b0) / 2; k = (r - e) / half; z = e - over * k; m = (b0 + b1) / 2
    l0, l1 = (half * x for x in hips); A0, A1 = a0 - over, a1 + over; B0, B1 = b0 - over, b1 + over
    P = [P0(A0, B0, z), P0(A1, B0, z), P0(A1, B1, z), P0(A0, B1, z), P0(a0 + l0 if l0 else A0, m, r), P0(a1 - l1 if l1 else A1, m, r)]
    f = [(0, 1, 5, 4), (3, 2, 5, 4)] + ([(0, 3, 4)] if l0 else []) + ([(1, 2, 5)] if l1 else []); add(col, P, f, (0, 0, 1))
    lo = [(x, y, h - .16) for x, y, h in P[:4]]; add(SHADE, P[:4] + lo, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mid=P0((a0 + a1) / 2, m, z)); add(SHADE, lo, [(0, 1, 2, 3)], (0, 0, -1))
    for hip, a, i, j, t in ((l0, a0, 0, 3, 4), (l1, a1, 1, 2, 5)):
        if not hip and walls: add(WHITE, [P[i], P[j], P[t]], [(0, 1, 2)], mid=P0((a0 + a1) / 2, m, z))
    for q, w in [(P[4], P[5])] + [(P[4], P[i]) for i in (0, 3) if l0] + [(P[5], P[i]) for i in (1, 2) if l1]:
        q, w = Vector(q), Vector(w); d = w - q
        if d.length < .3: continue
        s = Vector((-d.y, d.x, 0)).normalized() * .17; up = Vector((0, 0, .13)); dn = Vector((0, 0, -.03)); add(ridge, [tuple(x) for x in (q - s + dn, q + up, q + s + dn, w - s + dn, w + up, w + s + dn)], [(0, 1, 4, 3), (1, 2, 5, 4)], (0, 0, 1))

DOWN = -4.
YC, HALF = 18.5, 13.9            # the church's axis and half its width
front = lambda: frame(0, YC, 180)
front()
# ============ the front, to its main cornice ============
MID, STEP = 5.95, .4             # the middle stands a little forward
CORN, ARCH_ = 13.6, 11.75
O_WIN, O_DOOR, O_NICHE = (3.95, 8.5, 11.75), 8.5, (3.95, 11.75)
door = rect(0, 2.55, 0, 5.6); cwin = rect(0, 2.15, 9.05, 11.2)
def openings(u): return [rect(u, 1.3 if abs(u) < 11 else 1.12, 9.05, 10.9), oval(u, 6.7, .56, .44)] + ([arch(u, 1.65, 0, 2.55, 12)] if abs(abs(u) - O_DOOR) < .1 else [arch(u, .98, 1.75, 3.2, 10)])
for s in (0, -1, 1):
    v = STEP if s == 0 else 0; cols = (-3.95, 3.95) if s == 0 else (s * 8.5, s * 11.75)
    hs = [o for u in cols for o in openings(u)] + ([door, cwin] if s == 0 else []); a, b = (-MID, MID) if s == 0 else sorted((s * MID, s * HALF))
    plate(WHITE, [(a, DOWN), (b, DOWN), (b, 12.9), (a, 12.9)], hs, -.7, v, SHADE)
    for u in cols:
        w, o, n = openings(u); wide = w[1][0] - w[0][0]; sash(w, v - .32, nu=2, nh=3); face(GLASS, o, v - .4); frame_round(w, .17, .1, v)
        P = [(x, h) for x, h in o]; Q = oval(u, 6.7, .72, .59); k = len(P)         # the oval's flat ring
        add(WHITE, [W(x, v + .07, h) for x, h in P + Q] + [W(x, v, h) for x, h in Q], [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [(k + i, k + (i + 1) % k, 2 * k + (i + 1) % k, 2 * k + i) for i in range(k)], [D(0, 1, 0)] * k + [D(P[i][0] - u, 0, P[i][1] - 6.7) for i in range(k)])
        t = 't' if abs(u) == 8.5 else 's'; hood(t, u, wide + .5, 11.14, v, .24); rail(u - wide / 2 - .5, u + wide / 2 + .5, v + .22, 8.08, 8.82, .3, .16, top=WHITE, w=.12); box(WHITE, u - wide / 2 - .55, u + wide / 2 + .55, v, v + .36, 7.96, 8.1, 'i')
        frame_round(n, .2, .1, v); hood(t, u, 2.25 if t == 't' else 1.95, 4.3, v, .32)
        if t == 't':              # a side door: boards with a middle line
            face(DOOR, n, v - .35); box(WOOD, u - .04, u + .04, v - .35, v - .3, 0, 3.3, 'bi'); [box(WOOD, u - .8, u + .8, v - .35, v - .31, h, h + .07, 'ilr') for h in (.5, 1.5, 2.5)]
        else:                     # a niche with its saint, carved in black stone
            face(SHADE, n, v - .55); box(WHITE, u - .85, u + .85, v, v + .22, 1.52, 1.72, 'i', MOSS)
            lathe(BASALT, u, v - .28, 1.75, [(.24, 0), (.27, .3), (.2, .75), (.25, 1.05), (.1, 1.2), (.13, 1.33), (.1, 1.5), (.02, 1.56)], 7)
box(DARK, -1.02, 1.02, STEP - .75, STEP - .7, 0, 3.55, 'b'); box(DOOR, -1.28, 1.28, STEP - .7, STEP - .42, 3.5, 5.6, 'i')      # the great door, open under its boarded head
for s in sides: box(DOOR, s * 1.02, s * 1.28, STEP - .7, STEP - .42, 0, 3.5, 'bi'); box(WHITE, s * 1.3, s * 1.72, STEP, STEP + .22, 0, 5.75, 'bi')
for h in (4.1, 4.8): box(WOOD, -1.2, 1.2, STEP - .42, STEP - .38, h, h + .08, 'ilr')
box(WHITE, -1.8, 1.8, STEP, STEP + .3, 5.75, 6.0, 'i'); box(WHITE, -1.95, 1.95, STEP, STEP + .42, 6.0, 6.18, 'i', OLD)
sash(cwin, STEP - .32, nu=4, nh=2); frame_round(cwin, .2, .12, STEP); hood('l', 0, 3.3, 11.36, STEP, .3)
for s in sides: box(WHITE, s * 1.35, s * 1.72, STEP, STEP + .16, 8.9, 11.36, 'bi')
rail(-1.98, 1.98, STEP + .3, 8.08, 8.82, .3, .16, top=WHITE, w=.12); box(WHITE, -2.05, 2.05, STEP, STEP + .44, 7.92, 8.1, 'i')

def capital(u, v, w, d, h0, h1):
    """A Corinthian capital, simply: a flaring bell with two rows of leaves under a square slab. v: the wall."""
    H = h1 - h0; box(WHITE, u - w / 2 - .06, u + w / 2 + .06, v, v + d + .06, h0 - .1, h0, 'i')
    def flare(a, b, e0, e1):
        P = [W(u + s * (w / 2 + e), y, h) for h, e in ((a, e0), (b, e1)) for s, y in ((-1, v), (1, v), (1, v + d + e), (-1, v + d + e))]
        add(WHITE, P, [(2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7), (0, 1, 2, 3)], [D(0, 1, 0), D(1, 0, 0), D(-1, 0, 0), (0, 0, -1)])
    flare(h0, h0 + H * .42, .0, .13); flare(h0 + H * .36, h0 + H * .82, .03, .22); n = 4
    for r, (a, e) in enumerate(((h0 + H * .3, .13), (h0 + H * .62, .2))):
        for k in range(n + r): c = u + (k + .5) / (n + r) * w - w / 2; box(WHITE, c - .09, c + .09, v + d + e - .08, v + d + e + .07, a, a + .13, 'i')
    box(WHITE, u - w / 2 - .27, u + w / 2 + .27, v, v + d + .27, h1 - H * .18, h1, 'i')
def column(u, v, r=.6):           # a giant half-column
    box(WHITE, u - .8, u + .8, v, v + .82, DOWN, .38, 'bi'); lathe(WHITE, u, v, .38, [(.78, 0), (.78, .14), (.68, .2), (.72, .34), (r, .42), (r, 3.6), (r * .87, 10.62)], 14, cap=False); capital(u, v, r * 1.6, r * .8, 10.98, ARCH_)
def pilaster(u, v, w=1.2, d=.3):
    box(WHITE, u - w / 2 - .17, u + w / 2 + .17, v, v + d + .17, DOWN, .38, 'bi'); box(WHITE, u - w / 2 - .08, u + w / 2 + .08, v, v + d + .08, .38, .72, 'bi'); box(WHITE, u - w / 2, u + w / 2, v, v + d, .72, 10.92, 'bi'); capital(u, v, w, d, 10.98, ARCH_)
for s in sides:
    for u in (2.65, 5.2): column(s * u, STEP)
    for u in (6.9, 10.15): pilaster(s * u, 0)
    pilaster(s * 13.22, 0, 1.2)
    # the entablature over the sides
    a, b = sorted((s * MID, s * HALF)); box(WHITE, a, b, 0, .36, ARCH_, 12.15, 'i'); box(WHITE, a, b, 0, .44, 12.15, 12.25, 'i', OLD); box(WHITE, a, b, 0, .3, 12.25, 12.75, 'bi')
box(WHITE, -MID, MID, 0, STEP + .62, ARCH_, 12.15, 'i'); box(WHITE, -MID, MID, 0, STEP + .7, 12.15, 12.25, 'i', OLD); box(WHITE, -MID, MID, 0, STEP + .56, 12.25, 12.75, 'bi')
# the cornice, its top a mossy slope back to the attic
def slope(u0, u1, v0, v1, h0, h1, col=MOSS, e0=0., e1=0.):
    P = [W(u0 - e0, v1, h0), W(u1 + e1, v1, h0), W(u1, v0, h1), W(u0, v0, h1)]; add(col, P, [(0, 1, 2, 3)], (0, 0, 1))
for s in sides:
    a, b = sorted((s * MID, s * HALF)); L, R = (0, 1) if s > 0 else (1, 0)
    for d, h0, h1 in ((.5, 12.75, 13.0), (.75, 13.0, 13.25), (1.0, 13.25, 13.45)): box(MOSS if d == 1 else WHITE, a - L * 0 - R * (d - .3) * (s < 0), b + (d - .3) * (s > 0), -.1, d, h0, h1, 'i')
    slope(a, b, -.45, 1.0, 13.45, 14.35, STAIN, e0=.7 * (s < 0), e1=.7 * (s > 0))
for d, h0, h1 in ((.75, 12.75, 13.0), (1.0, 13.0, 13.25), (1.25, 13.25, 13.45)): box(MOSS if d == 1.25 else WHITE, -MID - (d - .55), MID + (d - .55), 0, d, h0, h1, 'i')
slope(-MID, MID, STEP, 1.25, 13.45, 13.6, e0=.7, e1=.7)
# the pediment: its field, the little arched window and the heavy raking edge
PB, PA = 6.65, 17.95; tan = (PA - 13.45) / (PB + .35); pw = arch(0, .95, 14.15, 15.45, 8)
plate(WHITE, [(-PB, 13.45), (PB, 13.45), (0, 13.45 + PB * tan - .2)], [pw], -.4, STEP + .1, SHADE); sash(pw, STEP - .25, nu=2, nh=2, t=.05)
for s in sides:
    for e, t0, t1 in ((1.0, .62, .3), (1.3, .3, 0.)):           # two steps under the tiles, then the slope itself
        A = (s * (PB + .5), 13.35); B = (0, PA); n = (0, 1); P = [W(x, y, h - t) for y in (-.4, e) for (x, h), t in ((A, t0), (B, t0), (B, t1), (A, t1))]
        add(MOSS if e == 1.3 else WHITE, P, [(4, 5, 6, 7), (0, 1, 5, 4)], [D(0, 1, 0), (0, 0, -1)])
    P = [W(s * (PB + .5), y, 13.35) for y in (-.4, 1.3)] + [W(0, y, PA) for y in (-.4, 1.3)]; add(MOSS, P, [(0, 1, 3, 2)], (0, 0, 1)); q = s * (PB + .5); add(WHITE, [W(q, y, h) for y in (-.4, 1.3) for h in (12.95, 13.35)], [(0, 1, 3, 2)], D(s, 0, 0))

# ============ the attic storey and the balustrade over it ============
AF, ATT = -.45, 19.6              # its face, the top of its cornice
wins = [rect(s * 11.8, 1.1, 15.7, 17.25) for s in sides]; rounds = [oval(s * 4.0, 17.2, .42, .42, 12) for s in sides]; blind = [rect(s * 8.5, 1.25, 14.75, 16.95) for s in sides]
plate(WHITE, [(-HALF, 13.2), (HALF, 13.2), (HALF, 19), (-HALF, 19)], wins + rounds + blind, -1.1, AF, SHADE)
for o in wins: sash(o, AF - .28, nu=2, nh=3); frame_round(o, .16, .09, AF); u = (o[0][0] + o[1][0]) / 2; box(WHITE, u - .85, u + .85, AF, AF + .2, 15.5, 15.68, 'i', MOSS)
for o in rounds: face(GLASS, o, AF - .35)
for o in blind: face(WHITE, o, AF - .16); u = (o[0][0] + o[1][0]) / 2; frame_round(o, .14, .08, AF); rail(u - .62, u + .62, AF - .04, 14.95, 15.72, .25, .16, w=.1, top=MOSS)
for s in sides:
    for u, w in ((2.6, 1.15), (6.05, 2.5), (10.15, 1.2), (13.25, 1.25)):
        box(WHITE, s * u - w / 2, s * u + w / 2, AF, AF + .2, 13.7, 17.55, 'bi'); box(WHITE, s * u - w / 2 - .08, s * u + w / 2 + .08, AF, AF + .28, 17.55, 17.8, 'i'); box(STAIN, s * u - w / 2 - .18, s * u + w / 2 + .18, AF, AF + .4, 17.8, 17.95, 'i')
box(WHITE, -HALF, HALF, AF, AF + .12, 18.15, 18.3, 'i')
ledge(-HALF, HALF, AF, 18.75, ATT, .75, MOSS)
box(WHITE, -HALF, HALF, -5.1, -.7, DOWN, 13.3, 'bto'); box(WHITE, -HALF, HALF, -5.1, -1.1, 13.3, ATT, 'bo', OLD)   # the block behind the front, as deep as the turrets
for h0, h1, d in ((19.35, ATT, .5), (19.05, 19.35, .3)):          # its cornice, along the sides
    for s in sides: box(STAIN if h1 == ATT else WHITE, s * HALF, s * (HALF + d), -5.1, AF, h0, h1, '', MOSS if h1 == ATT else None)
for s in sides: box(WHITE, s * HALF, s * (HALF + .12), -5.1, AF, 18.15, 18.3)
RV, RH = AF + .35, 21.05
posts = [-13.6, -9.6, -5.2, 0, 5.2, 9.6, 13.6]
for a, b in zip(posts, posts[1:]): rail(a + .25, b - .25, RV, ATT, RH, .4, .26, top=MOSS, w=.17, col=OLD)
for u in posts: box(OLD, u - .26, u + .26, RV - .22, RV + .22, ATT, RH + .1, 'b', MOSS)
for s in sides:
    frame(2.55, YC - s * HALF, -90 if s > 0 else 90); rail(-2.4, 2.4, -.05, ATT, RH, .4, .26, top=MOSS, w=.17, col=OLD)      # it turns the corner
    front()

# ============ the two square turrets ============
def fourways(X, Y, f):
    for k in range(4): frame(X, Y, 180 + 90 * k); f(k)
TX, TU, TH = 2.55, 12.05, 2.15
for s in sides:
    def side(k):
        o = arch(0, 1.45, 21.45, 23.85, 12); T = TH
        plate(WHITE, [(-T, ATT), (T, ATT), (T, 25.2), (-T, 25.2)], [o], T - .5, T, SHADE); sash(o, T - .3, nu=2, nh=3); frame_round(o, .24, .1, T)
        for q in sides:
            box(WHITE, q * (T - .28) - .28, q * (T - .28) + .28, T, T + .14, ATT, 24.55, 'bi'); box(WHITE, q * (T - .28) - .36, q * (T - .28) + .36, T, T + .24, 24.55, 24.8, 'i', MOSS)
        for d, h0, h1 in ((.12, 25.0, 25.3), (.24, 25.3, 25.55), (.4, 25.55, 25.8)): box(WHITE, -T - d, T + d, 0, T + d, h0, h1, 'i', MOSS if h1 == 25.8 else None)
        # the pediment on each side
        w, a = T + .42, 27.25; plate(WHITE, [(-w, 25.8), (w, 25.8), (0, a - .1)], v0=T - .4, v1=T + .16)
        for q in sides:
            P = [W(x, y, h) for y in (T - .3, T + .42) for x, h in ((q * w, 25.68), (0, a - .1), (0, a + .1), (q * w, 25.9))]; add(STAIN, P, [(4, 5, 6, 7), (0, 1, 5, 4)], [D(0, 1, 0), (0, 0, -1)]); add(MOSS, P, [(3, 2, 6, 7)], (0, 0, 1))
        box(STAIN, -T + .05, T - .05, 0, T - .05, 25.8, 27.35, 'bi'); box(STAIN, -T - .2, T + .2, 0, T + .2, 27.35, 27.6, 'i', MOSS)
        rail(-T + .1, T - .1, T, 27.6, 28.55, .36, .2, top=OLD, w=.14, col=STAIN)
        box(OLD, T - .2, T + .16, T - .2, T + .16, 27.6, 28.7, 'b'); lathe(WHITE, T - .02, T - .02, 28.7, [(.15, 0), (.17, .15), (.03, .85)], 6)
        P = [W(-T + .15, T - .15, 28.25), W(T - .15, T - .15, 28.25), W(0, 0, 31.05)]; add(CAP, P, [(0, 1, 2)], D(0, 1, 1)); box(CAP, -T + .15, T - .15, T - .4, T - .15, 27.6, 28.25, 'bti')
    fourways(TX, YC - s * TU, side); frame(TX, YC - s * TU, 180)
    lathe(CAP, 0, 0, 30.85, [(.2, 0), (.13, .2), (.22, .36), (.18, .56), (.05, .68)], 8); box(RIB, -.04, .04, -.04, .04, 31.4, 31.85, 'b')

# ============ the cross-shaped body ============
frame(0, YC, 180); AR0, AR1, EA, RI, TER = -12.4, -25.4, 17.2, 20.6, 13.5
END = -35.0                       # the far side of the square body
box(WHITE, -HALF, HALF, -29.3, -5.1, DOWN, TER, 'bi', TERR)                      # the aisles, under flat terraces
box(WHITE, -HALF, HALF, END, -29.3, DOWN, 12.2, 'bo')                             # the east pair, a little lower, tiled
for s in sides:
    e = s * HALF
    for d, h0, h1 in ((.55, 13.3, TER + .08), (.35, 13.0, 13.3), (.18, 12.7, 13.0)): box(WHITE, e, e + s * d, -29.4, -5.1 if h1 < 13.4 else -5.1, h0, h1, '', OLD if h1 > 13.4 else None); box(WHITE, e, e + s * d, -5.1, -.0, h0 + 0, h1, '', OLD if h1 > 13.4 else None)
    a, b = sorted((s * 7, e)); roof(a, b, END, -29.3, 12.2, 13.7, 'v', (0, 0), .35)
box(WHITE, -HALF, HALF, AR1, AR0, TER, EA, 'b'); box(WHITE, -7, 7, AR0, -5.1, TER, EA, 'b'); box(WHITE, -7, 7, END, AR1, TER - 1.4, EA, 'b')
roof(-HALF, HALF, AR1, AR0, EA, RI, 'u', (1, 1), .4); roof(-7, 7, AR0 - 6, -5.3, EA, RI, 'v', (0, .84), .4); roof(-7, 7, END, AR1 + 6, EA, RI, 'v', (1, 0), .4)
for s in sides:                   # the eaves' moulding
    e = s * HALF; box(WHITE, e, e + s * .18, AR1 - .1, AR0 + .1, EA - .55, EA - .3, 'b')
# the chancel (its roof just shows behind, its walls do not)
box(WHITE, -6.5, 6.5, -44, END, DOWN, 10.4, 'bo'); roof(-6.5, 6.5, -44, END, 10.4, 13.4, 'v', (1, 0), .4)
# ---- the south side: what the second picture shows; the north is left plain ----
frame(0, YC - HALF, -90)          # u is now X, into the church
def sunk(o, d=.08, col=GLASS): plate(WHITE, [(a, h) for a, h in outset(o, .16)], [o], 0, d + .06, SHADE); face(col, o, .06)
def outset(o, w): us = [p[0] for p in o]; hs = [p[1] for p in o]; m, c = (min(us) + max(us)) / 2, (min(hs) + max(hs)) / 2; r = lambda x, k: (x > k) - (x < k); return [(a + w * (r(round(a, 4), round(m, 4)) if len(o) == 4 else (a - m) / ((max(us) - min(us)) / 2)), h + w * (r(h, c) if len(o) == 4 else (h - c) / ((max(hs) - min(hs)) / 2))) for a, h in o]
for o in (rect(3.6, .75, 9.6, 11.1), rect(9.75, .85, 9.6, 11.1), oval(10, 7.3, .75, .55), rect(8.15, .8, 2.7, 4.8), rect(25.6, .8, 10.6, 12.1), arch(30.5, 1.2, 6.2, 8.6, 8), rect(18, 1.75, 14.1, 16.4)): sunk(o)
frame(12.4, YC - HALF + 4.0, 180); sunk(rect(0, .8, 14.1, 16.1))                                # the arm's small window over the terrace, and its opposite one
frame(12.4, YC + HALF - 5.0, 180); sunk(rect(0, .8, 14.9, 16.5))
# the scrolled wall on the terrace's far end
frame(0, YC - HALF, -90); cv = [(25.4, 17.6), (26.2, 17.7), (26.9, 17.5), (27.6, 17.0), (28.2, 16.3), (28.7, 15.4), (29.1, 14.4), (29.3, TER)]
plate(WHITE, [(25.4, TER), *cv], v0=-1.6, v1=-.05, back=True)
# ---- the stepped buttresses: one at the front's corner, two at the arm's; a pale slab on each slope ----
def buttress(at, t, top, k, far=HALF + 4.6, north=False):
    """at: X of its west face; t: how thick; top: where it leaves the wall; k: (out, height, height after the drop, height at the foot)"""
    frame(0, YC, 180); s = -1 if north else 1; o, h1, h2, h3 = k; E = HALF
    O = [(E - .1, DOWN), (far, DOWN), (far, h3), (E + o, h2), (E + o, h1), (E - .1, top)]
    plate(STAINED if at else WHITE, [(s * a, b) for a, b in O], v0=-at - t, v1=-at, back=True)
    for (a, b), (c, d) in (((E, top), (E + o, h1)), ((E + o, h2), (far, h3))):
        P = [W(s * x, y, h + z) for z in (.02, .2) for x, h in ((a, b), (c + .18, d - .18 * (b - d) / (c - a))) for y in (-at - t - .15, -at + .15)]
        add(SLAB, P, [(4, 5, 7, 6)], (0, 0, 1)); add(SHADE, P, [(0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], [D(-s, 0, 0), D(s, 0, 0), D(0, -1, 0), D(0, 1, 0)])
buttress(0, 2.5, 9.8, (2.65, 7.9, 5.2, 3.3))
for north in (False, True):
    for at in (12.6, 22.7): buttress(at, 1.6, 10.1, (2.1, 8.5, 6.1, 3.9), north=north)

# ============ the drum, the dome and its lantern ============
DX, DY = 19.8, 18.9; R = 5.3; DR0, DR1 = 17.5, 25.0
for k in range(8):
    frame(DX, DY, 180 + 45 * k); c = math.radians(15.8); hw = R * math.sin(c); f = R * math.cos(c); o = arch(0, 1.6, 20.15, 22.6, 12)
    plate(WHITE, [(-hw, DR0), (hw, DR0), (hw, DR1), (-hw, DR1)], [o], f - .5, f, SHADE); sash(o, f - .3, nu=2, nh=3); frame_round(o, .28, .12, f); hood('t' if k % 2 == 0 else 's', 0, 2.3, 23.75, f, .3)
    frame(DX, DY, 180 + 45 * k + 22.5); g = R * math.cos(math.radians(6.7)); w = R * math.sin(math.radians(6.7)) + .02
    face(WHITE, rect(0, 2 * w, DR0, DR1), g)                   # the pier between two windows, with its pair of pilasters
    for s in sides: box(WHITE, s * .37 - .22, s * .37 + .22, g, g + .32, 19.6, 24.15, 'bi'); box(WHITE, s * .37 - .29, s * .37 + .29, g, g + .43, 24.15, 24.5, 'i', OLD)
    box(WHITE, -w - .1, w + .1, g, g + .4, DR0, 19.6, 'bi', OLD)
frame(DX, DY, 180); N = 32
lathe(WHITE, 0, 0, 0, [(5.3, 24.5), (5.6, 24.52), (5.6, 24.9), (5.75, 24.95), (5.75, 25.2), (6.0, 25.25), (6.0, 25.5)], N, cap=False); lathe(MOSS, 0, 0, 0, [(6.0, 25.5), (5.2, 25.56)], N, cap=False)
def ring(r, h0, h1, step, w, posts=8, n=N):   # a round balustrade
    for a, b, d in ((h0, h0 + .14, .11), (h1 - .16, h1, .15)): lathe(WHITE, 0, 0, 0, [(r + d, a), (r + d, b)], n, cap=False); lathe(OLD, 0, 0, 0, [(r + d, b), (r - d, b)], n, cap=False); lathe(WHITE, 0, 0, 0, [(r - d, b), (r - d, a)], n, cap=False)
    m = round(2 * math.pi * r / step)
    for k in range(m): a = 180 + 360 * k / m; frame(DX, DY, a); box(WHITE, -w / 2, w / 2, r - w / 2, r + w / 2, h0 + .14, h1 - .16, 'bt')
    for k in range(posts): frame(DX, DY, 180 + 22.5 + 360 / posts * k); box(WHITE, -.2, .2, r - .18, r + .18, h0, h1 + .1, 'b')
    frame(DX, DY, 180)
ring(5.68, 25.52, 26.35, .5, .17)
prof = [(5.32, 25.55), (5.32, 26.4), (5.14, 27.05), (4.75, 27.75), (4.12, 28.5), (3.42, 29.2), (2.7, 29.85), (2.05, 30.35)]
lathe(DOME, 0, 0, 0, prof, N)
for k in range(8):                # the ribs, over the piers
    frame(DX, DY, 180 + 22.5 + 45 * k); pr = prof[1:]
    for (r0, h0), (r1, h1) in zip(pr, pr[1:]):
        g = lambda r, h, w, e: W(w, r + e * .8, h + e * .6); P = [g(r0, h0, -.17, .13), g(r0, h0, .17, .13), g(r1, h1, .17, .13), g(r1, h1, -.17, .13), g(r0, h0, -.17, -.08), g(r0, h0, .17, -.08), g(r1, h1, .17, -.08), g(r1, h1, -.17, -.08)]
        add(RIB, P, [(0, 1, 2, 3), (0, 3, 7, 4), (1, 2, 6, 5)], [D(0, 1, 1), D(-1, 0, 0), D(1, 0, 0)])
frame(DX, DY, 180); lathe(WHITE, 0, 0, 0, [(2.15, 30.2), (2.25, 30.35), (2.25, 30.5)], 24); ring(2.02, 30.5, 31.15, .42, .12, 8, 24)
lathe(GLASS, 0, 0, 0, [(.86, 30.5), (.86, 32.7)], 16, cap=False)
for k in range(8): frame(DX, DY, 180 + 22.5 + 45 * k); box(WHITE, -.2, .2, .75, 1.2, 30.5, 32.75, 'b'); box(WHITE, -.26, .26, .75, 1.27, 32.45, 32.7)
frame(DX, DY, 180); lathe(WHITE, 0, 0, 0, [(1.2, 32.65), (1.25, 32.8), (1.55, 32.9), (1.55, 33.05), (1.22, 33.1)], 24)
lathe(DOME, 0, 0, 0, [(1.18, 33.05), (1.15, 33.45), (.95, 33.85), (.62, 34.15), (.22, 34.32)], 20); lathe(DOME, 0, 0, 34.28, [(.1, 0), (.17, .1), (.14, .24), (.04, .3)], 8)
box(RIB, -.045, .045, -.045, .045, 34.5, 35.05, 'b'); box(RIB, -.2, .2, -.045, .045, 34.78, 34.88)

# ============ the Institute's wing: two storeys, the front along the forecourt, a leg to the north ============
WY, EV, RD, GF, BAND = 31.2, 9.1, 10.6, 1.6, 5.05        ; WX, WE, LN = -48.4, -38.9, 70.6     # its front's Y, eaves, ridge, the porch floor, the band between the storeys
frame(0, WY, -90); PX, PH = -24.4, 3.55                 # the porch's middle and half width
bays = [-.95 - 2.55 * k for k in range(8)] + [-29.85 - 2.75 * k for k in range(7)]
bays = [b for b in bays if b > PX + PH + .75 or b < PX - PH - .75]
ups = [arch(b, 1.3, 5.75, 7.35, 8) for b in bays]; los = [rect(b, 1.25, 2.25, 4.2) for b in bays]
def bay(b, o, l, v=0.):           # shutters set back in their openings, sills and a head
    face(SHUT, o, v - .18); box(PANEL, b - .03, b + .03, v - .18, v - .14, 5.75, 7.95, 'bti'); box(WHITE, b - .82, b + .82, v, v + .2, 5.55, 5.72, 'i', OLD); frame_round(o, .16, .08, v, PANEL)
    face(SHUT, l, v - .18); box(PANEL, b - .03, b + .03, v - .18, v - .14, 2.25, 4.2, 'bti'); box(PANEL, b - .8, b + .8, v, v + .12, 4.2, 4.42, 'i'); box(PANEL, b - .75, b + .75, v, v + .14, 2.1, 2.25, 'i')
plate(PANEL, [(WX, DOWN), (0, DOWN), (0, EV), (WX, EV)], ups + los, -.3, 0., SHADE)
for b, o, l in zip(bays, ups, los): bay(b, o, l)
piers = [(-.05, .3)] + [((a + b) / 2, .82) for a, b in zip(bays, bays[1:]) if abs(a - b) < 3] + [(PX + PH + .3, .6), (PX - PH - .3, .6), (WX + .3, .6)]
for u, w in piers: box(WHITE, u - w / 2, u + w / 2, 0, .12, DOWN, EV - .35, 'bi')
box(WHITE, WX, 0, 0, .2, BAND, BAND + .28, 'i'); box(WHITE, WX, 0, 0, .16, EV - .5, EV - .2, 'i'); box(WHITE, WX, 0, 0, .14, DOWN, 1.9, 'bi')
frame(0, 0, -90); body = lambda x0, x1, y0, y1, h, no='b': box(WHITE, x0, x1, -y1, -y0, DOWN, h, no)
RF = lambda x0, x1, y0, y1, e, r, ax, hips, **k: roof(x0, x1, -y1, -y0, e, r, 'u' if ax == 'x' else 'v', hips if ax == 'x' else hips[::-1], **k)
body(WX + .3, -.05, WY + .3, 41.4, EV, 'bo'); body(WX + .2, WE, 41.4, LN, EV); body(-28.0, -19.2, 41.4, 48.7, 8.7)
RF(WX, -.1, WY, 41.4, EV, RD, 'x', (1, 0), over=.5, col=WTILE); RF(WX, WE, WY + 5.3, LN, EV, RD - .02, 'y', (0, 1), over=.5, col=WTILE, walls=False); RF(-28.0, -19.2, 37, 48.7, 8.7, 10.6, 'y', (0, 1), col=WTILE, walls=False)
frame(WX, LN, 180)          # the leg's west side: small in one picture, piers with shuttered bays between
n = 12; L = LN - WY; g = L / n
box(PANEL, 0, L, -.3, 0, DOWN, EV, 'bti'); box(WHITE, 0, L, 0, .16, BAND, BAND + .26, 'i')
for k in range(n + 1): u = min(L - .35, max(.35, k * g)); box(WHITE, u - .4, u + .4, 0, .22, DOWN, EV - .1, 'bi')
for k in range(n): u = (k + .5) * g; plate(WHITE, outset(arch(u, 1.3, 5.75, 7.35, 6), .13), [arch(u, 1.3, 5.75, 7.35, 6)], 0, .12, SHADE); face(SHUT, arch(u, 1.3, 5.75, 7.35, 6), .06); box(SHUT, u - .62, u + .62, 0, .06, 2.25, 4.2, 'i')
# ---- the porch bay: three doors under a balcony, three arched windows, a pediment ----
frame(PX, WY - 1.0, -90); v = 0.; P3 = (-2.15, 0, 2.15)
pu = [arch(u, 1.15, 5.5, 7.75, 10) for u in P3]; pd = [rect(u, 1.2, GF, 4.2) for u in P3]
plate(WHITE, [(-PH, DOWN), (PH, DOWN), (PH, 8.9), (-PH, 8.9)], pu + pd, -1.0, 0, SHADE)
for o in pu: sash(o, -.3, '#a04a4a', 2, 4, .05); frame_round(o, .16, .08, 0, PANEL)
for i, o in enumerate(pd): face(DOOR if i == 1 else SHUT, o, -.3); box(PANEL, P3[i] - .03, P3[i] + .03, -.3, -.26, GF, 4.2, 'bti'); frame_round(o, .12, .07, 0, PANEL)
for u in (-3.3, -1.25, -.88, .88, 1.25, 3.3): box(PANEL, u - .14, u + .14, 0, .2, GF, 4.6, 'bi'); box(PANEL, u - .14, u + .14, 0, .2, 5.3, 8.55, 'bi'); box(WHITE, u - .19, u + .19, 0, .26, 8.4, 8.6, 'i')
box(WHITE, -PH - .1, PH + .1, 0, .85, 4.75, 5.0, 'i', OLD); box(PANEL, -PH, PH, 0, .5, 4.6, 4.75, 'i'); rail(-PH - .05, PH + .05, .74, 5.0, 5.95, .33, .16, w=.12, col=PANEL)
for s in sides: box(PANEL, s * (PH - .05), s * (PH + .09), 0, .8, 5.0, 5.95, 'bi')
box(PANEL, -PH - .1, PH + .1, -1, .3, 8.6, 9.0, 'i'); ah = 11.35; plate(PANEL, [(-PH, 9.0), (PH, 9.0), (0, ah - .15)], v0=-.5, v1=.12)
for s in sides:                   # its raking edge, and its own tiles back to the main roof
    Q = [W(x, y, h) for y in (-.4, .42) for x, h in ((s * (PH + .35), 8.82), (0, ah - .05), (0, ah + .15), (s * (PH + .35), 9.02))]; add(WHITE, Q, [(4, 5, 6, 7), (0, 1, 5, 4)], [D(0, 1, 0), (0, 0, -1)]); add(WHITE, Q, [(3, 2, 6, 7)], (0, 0, 1))
    add(WTILE, [W(s * (PH + .35), -.35, 9.04), W(0, -.35, ah + .17), W(0, -4.3, RD + .02), W(s * (PH + .35), -4.3, 9.04)], [(0, 1, 2, 3)], (0, 0, 1))
box(OLD, -PH - .2, PH + .2, 0, 1.1, DOWN, GF, 'bi')
for k in range(1, 8): box(OLD, -1.6, 1.6, 1.0, 1.1 + k * .3, DOWN if k == 7 else GF - .2 * (k + 1), GF - .2 * k, 'bi')      # steps, for where the game's ground is lower than the real one

# ============ the convent behind, plain, to the map's outline ============
frame(0, 0, -90)
def rows(x0, x1, y, deg, hs, n, w=1., H=1.6):    # plain shuttered windows along a wall
    for k in range(n):
        frame(x0 + (x1 - x0) * (k + .5) / n, y + 0, deg) if deg in (-90, 90) else frame(y, x0 + (x1 - x0) * (k + .5) / n, deg)
        for h in hs: box(PANEL, -w / 2 - .12, w / 2 + .12, 0, .06, h - .12, h + H + .12, 'bi'); box(SHUT, -w / 2, w / 2, 0, .11, h, h + H, 'i')
    frame(0, 0, -90)
body(-.2, 13.4, 32.4, 48.1, 6.2); RF(-.2, 13.4, 32.4, 48.1, 6.2, 7.6, 'y', (0, 0), over=.3)      # the low link beside the church
body(-.2, 60.5, 48.1, 57, 8.4); RF(-.2, 60.5, 48.1, 57, 8.4, 11.4, 'x', (1, 1), over=.45)      # (full height to 60 m in both pictures; the map goes on to 80)
body(60.5, 80.6, 48.3, 56.8, 3.4); RF(61, 80.6, 48.3, 56.8, 3.4, 5.4, 'x', (0, 1), over=.35)
body(44.2, 55.2, 25.4, 48.1, 8.0); RF(44.2, 55.2, 25.4, 52, 8.0, 11.0, 'y', (.5, 0), over=.45)
body(52.8, 73, 22.6, 34.1, 8.0); RF(52.8, 73, 22.6, 34.1, 8.0, 11.6, 'x', (0, 1), over=.5, col=REDTILE, ridge='#c98a83')
body(73, 89.2, 21, 33.9, 3.4); RF(73.5, 89.2, 21, 33.9, 3.4, 5.4, 'x', (0, 1), over=.35)
rows(14, 44, 48.1, -90, (5.4,), 7); rows(56, 72.5, 22.6, -90, (1.4, 5.0), 5)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; top = -99
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []          # corners shared: a much smaller file
    for f in fs:
        g = []
        for i in f:
            k = tuple(round(x, 3) for x in vs[i])
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.update(); tris += sum(len(f) - 2 for f in f2); top = max(top, max(v[2] for v in vs2))
    m = bpy.data.materials.new(col); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .85; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me)); print(' ', col, len(f2), 'faces')
out = ROOT / 'web' / 'public' / 'models' / 'stcajetan.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('STCAJETAN', tris, 'triangles', out.stat().st_size // 1024, 'KB', 'top', round(top, 2), 'm')
