"""The Old Secretariat (Adil Shah's palace) on Panjim's riverfront and the Abbe Faria statue beside it, for the 3D game.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_secretariat3d.py

writes web/public/models/secretariat.glb. (tools/blender_secretariat.py is the older one, still used for the 2D sprite.)
Metres; Blender x = east, y = north, z = up; the origin is the outline's centre, 15.50067 N 73.83003 E, z = 0 the ground.

Where the sizes come from
- Plan: OpenStreetMap way 405523397 (its lines are the roofs' edges: its long north line is the verandah's roof edge).
- River side: cameras were fitted to the user's photographs 1 (dusk, from the river) and 3 (from the road) together,
  1 to 3 pixels off on most of some sixty points, the scale set by the outline's 60.2 m north line. Measured that way: the columns'
  places, the walls' steps, every window and door, verandah ceiling 3.5, rail 5.0, cornice 10.2 (10.7 where the wall
  steps back, for the roof is one slope), ridge 18.65 m. The west wall stands where photograph 1 has it, its roof's edge
  0.9 m past the mapped one.
- The verandah turns the north-east corner on a slant (photographs 1 and 3): the map's small notch there is under it.
- Town (south) side, west block, the south-west notch with its small verandah, the statue: no user's photograph shows
  them well. Checked against freely licensed pictures on Wikimedia Commons ('Adil Shah Palace, Panaji 02' to '05',
  'Abbe Faria.jpg', by Joegoauk Goa, CC BY-SA 2.0; 'AbaDeFaria.JPG', CC BY-SA 3.0; a public domain postcard,
  'Adil Shah Palace, c. 1930s'). Looked at only, nothing of them is in the model. Heights there by proportion: +-0.3 m.
- From the picture labelled 1970s (altered by computer): only the west block's second hipped roof running north to south,
  and the statue's plinth being about 1.3 times the figure's height. The figure is 10 feet (Punekar News).
- Guesses: the roofs behind the front slopes (valleys between the wings; there may be a court), the windows of the
  slanted north-east wall, all of the east end (kept plain: no picture shows it).

In here: s along the river front from the verandah's east corner column toward the west, n out toward the river, h up.
"""
import bpy, math, pathlib, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
WHITE, SHADE, OCHRE, GOLD, TILE, TILE2, RIDGE = '#f1f0ea', '#d5d3cc', '#d9b04a', '#c98f2c', '#533c36', '#80533f', '#6c5048'
IRON, STONE, STONED, DOOR, DOORD, GLASS, BAR, LAMP = '#2f3641', '#8b8c84', '#6b6d66', '#8a4326', '#64301b', '#2b2f36', '#9a9d9c', '#ffe2a8'
BOARD, AWN, BRONZE, PLINTH = '#e6dfcf', '#b5623c', '#3b3a35', '#ece6d8'
# ============ the frame of the river front, and the helpers ============
B, A = Vector((17.9, 23.8, 0)), Vector((-41.3, 12.7, 0))
S_ = (A - B).normalized(); N_ = Vector((S_.y, -S_.x, 0)); UP = Vector((0, 0, 1))
ORG = B + S_ * .6 - N_ * .6                       # the corner column, 0.6 inside the roof's corner
FR = [ORG, S_, N_]                               # the frame in use: origin, along, out
parts = {}
P2 = lambda s, n: ORG + S_ * s + N_ * n
def W(u, v, h): return tuple(FR[0] + FR[1] * u + FR[2] * v + UP * h)
def D(u, v, h): return tuple(FR[1] * u + FR[2] * v + UP * h)
def river(): FR[:] = [ORG, S_, N_]
def wallframe(a, b, inside):
    """Work on the wall from a to b (s, n): u from a, v outward (away from the point `inside`). Returns its length."""
    p, q, c = P2(*a), P2(*b), P2(*inside); d = (q - p).normalized(); o = Vector((d.y, -d.x, 0))
    if (c - p).dot(o) > 0: o = -o
    FR[:] = [p, d, o]; return (q - p).length


def add(col, verts, faces, want=None, mid=None):
    """Faces turned to look along `want` (one direction, or one a face) or away from `mid`; with neither, both sides drawn."""
    q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        d = (c - Vector(mid)) if mid is not None else None if want is None else Vector(want[k] if isinstance(want, list) else want)
        for way, key in ((f, col + '*'), (f[::-1], col + '~')) if d is None else ((f if nrm.dot(d) >= 0 else f[::-1], col),):
            V, F = parts.setdefault(key, ([], [])); n = len(V); V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))   # (the two sides in meshes of their own: the exporter drops one of a shared pair)
def box(col, u0, u1, v0, v1, h0, h1, no=''):
    """`no`: faces left out, as they never show (b bottom, t top, i the inner side, o the outer, l, r the ends)."""
    p = [W(u, v, h) for h in (h0, h1) for v in (v0, v1) for u in (u0, u1)]
    f = {'b': (0, 1, 3, 2), 't': (4, 6, 7, 5), 'i': (0, 4, 5, 1), 'o': (2, 3, 7, 6), 'l': (0, 2, 6, 4), 'r': (1, 5, 7, 3)}
    add(col, p, [q for k, q in f.items() if k not in no], mid=W((u0 + u1) / 2, (v0 + v1) / 2, (h0 + h1) / 2))
def plate(col, outer, holes=(), v0=0., v1=.5, inner=None, back=False, edge=True):
    """A slab in the wall's plane cut to an outline (points along, up), with openings through it; `inner`: their colour."""
    area = lambda q: sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))
    outer = list(outer) if area(outer) > 0 else list(outer)[::-1]; hs = [list(h) if area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [outer, *hs]; flat = [q for l in loops for q in l]; tri = tessellate_polygon([[Vector((a, h, 0)) for a, h in l] for l in loops])
    add(col, [W(a, v1, h) for a, h in flat], tri, D(0, 1, 0))
    if back: add(col, [W(a, v0, h) for a, h in flat], tri, D(0, -1, 0))
    for k, l in enumerate(loops):
        if not k and not edge: continue
        n = len(l); vs = [W(a, v, h) for v in (v0, v1) for a, h in l]
        add(inner if k and inner else col, vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [D(l[(i + 1) % n][1] - l[i][1], 0, l[i][0] - l[(i + 1) % n][0]) for i in range(n)])
def quad(col, u0, u1, h0, h1, v): add(col, [W(u0, v, h0), W(u1, v, h0), W(u1, v, h1), W(u0, v, h1)], [(0, 1, 2, 3)], D(0, 1, 0))
def lathe(col, u, v, h, prof, n=8, su=1., sv=1., cap=True):
    vs = []
    for r, z in prof:
        for k in range(n): a = (k + .5) / n * 2 * math.pi; vs.append(W(u + r * su * math.cos(a), v + r * sv * math.sin(a), h + z))
    axis = Vector(W(u, v, 0))
    for j in range(len(prof) - 1):
        ring = vs[j * n:(j + 2) * n]; fc = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]; lean = (prof[j][0] - prof[j + 1][0]) * .5
        out_ = [(Vector(ring[g[0]]) + Vector(ring[g[1]])) / 2 - axis for g in fc]; add(col, ring, fc, [(o.x, o.y, lean) for o in out_])
    if cap: add(col, vs[-n:], [tuple(range(n))], (0, 0, 1))
def tube(col, pts, n=7):
    """A limb through points (position, radius); round, closed at both ends."""
    rings = []
    for i, (p, r) in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized(); a = d.cross(UP if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
        ru, rv = r if isinstance(r, tuple) else (r, r); rings.append([p + a * ru * math.cos(k / n * 2 * math.pi) + b * rv * math.sin(k / n * 2 * math.pi) for k in range(n)])
    for i in range(len(rings) - 1):
        add(col, [tuple(x) for x in rings[i] + rings[i + 1]], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], mid=tuple((pts[i][0] + pts[i + 1][0]) / 2))
    for i, j in ((0, 1), (-1, -2)): add(col, [tuple(x) for x in rings[i]], [tuple(range(n))], tuple(pts[i][0] - pts[j][0]))
rect = lambda u, w, h0, h1: [(u - w / 2, h0), (u + w / 2, h0), (u + w / 2, h1), (u - w / 2, h1)]
arch = lambda u, w, h0, sp, n=10: [(u - w / 2, h0), (u + w / 2, h0)] + [(u + w / 2 * math.cos(k / n * math.pi), sp + w / 2 * math.sin(k / n * math.pi)) for k in range(n + 1)]

# ============ sizes ============
NP, NR, NF, DEEP = -4.9, -5.72, .72, -4.          # the wall, the wall where it steps back, the forward columns, the foundations
WALLS = [(-.5, 8.1, NP), (8.1, 20.7, NR), (20.7, 32.26, NP), (32.26, 45.38, NR), (45.38, 59.9, NP)]
K, E1 = (-9.35, -11.6), (-15.2, -12.95)           # the slanted wall's end, the north-east corner
F1, G1, H1 = (-17.35, -36.7), (50.33, -37.5), (51.85, -12.6)     # the south-east, south-west corners, and the notch
CEIL, FLOOR, RAIL, EAVE, TOP, UPH = 3.5, 3.93, 5.04, 6.72, 9.02, .54    # verandah: underside, floor, rail; lean-to's edge and top; how much higher where it steps back
INSIDE = (20, -20)

# ============ windows and doors ============
def panes(u, w, h0, h1, v, rows, solid=0.):
    """A white two-leaved sash over dark glass, its foot solid."""
    quad(GLASS, u - w / 2, u + w / 2, h0 + solid, h1, v)
    if solid: quad(SHADE, u - w / 2, u + w / 2, h0, h0 + solid, v + .03)
    for a, b in ((-w / 2, -w / 2 + .09), (-.07, .07), (w / 2 - .09, w / 2)): quad(WHITE, u + a, u + b, h0, h1, v + .06)
    for k in range(rows + 1): y = h0 + solid + (h1 - h0 - solid) * k / rows; quad(WHITE, u - w / 2, u + w / 2, max(h0, y - .04), min(h1, y + .04), v + .055)
def grille(u, w, h0, h1, v):
    quad(GLASS, u - w / 2, u + w / 2, h0, h1, v); n = max(3, round(w / .24))
    for k in range(1, n): x = u - w / 2 + w * k / n; quad(BAR, x - .018, x + .018, h0, h1, v + .08)
    for t in (.12, .5, .88): y = h0 + (h1 - h0) * t; quad(BAR, u - w / 2, u + w / 2, y - .018, y + .018, v + .085)
def surround(col, u, w, h0, h1, ow, oh0, oh1, d=.07):
    plate(col, rect(u, w, h0, h1), [rect(u, ow, oh0, oh1)], v0=0, v1=d)
def quoins(u, w, h0, h1, ow, oh0, oh1):
    """The rusticated frames beside the great door: blocks long and short, a keystone."""
    n = 8; q = []; dh = (h1 - h0) / n
    for k in range(n): x = w / 2 - (.12 if k % 2 else 0); q += [(x, h0 + k * dh), (x, h0 + (k + 1) * dh)]
    plate(OCHRE, [(u + x, h) for x, h in q] + [(u - x, h) for x, h in q[::-1]], [rect(u, ow, oh0, oh1)], v0=0, v1=.07)
    plate(OCHRE, [(u - .11, oh1 + .02), (u + .11, oh1 + .02), (u + .17, h1 + .05), (u - .17, h1 + .05)], v0=.0, v1=.12)
def body(L, top, holes, u0=0.): plate(WHITE, [(u0, DEEP), (L, DEEP), (L, top), (u0, top)], holes, v0=-.24, v1=0, inner=SHADE, edge=False)
def band(u0, u1, skip=(), h=.62):
    x = u0
    for a, b in sorted(skip) + [(u1, u1)]:
        if a - x > .02: box(OCHRE, x, a, 0, .06, DEEP, h, 'bi')
        x = b
def cornice(u0, u1, top, e0=0, e1=0, back=0.):
    """The deep yellow cornice in four steps, a white frieze, a thin yellow line. e0, e1: 1 an outer corner, -1 an inner one."""
    for d, a, b in ((.52, .0, .13), (.4, .13, .25), (.24, .25, .4), (.12, .4, .52)): box(OCHRE, u0 - d * e0, u1 + d * e1, back, d, top - b, top - a, 'i')
    box(OCHRE, u0 - .07 * e0, u1 + .07 * e1, back, .07, top - .92, top - .82, 'i')

# ============ the river front ============
UPW = {0: [2.18, 5.3], 1: [9.3, 11.63, 14.22, 16.82, 19.3], 2: [23.38, 26.41, 29.45], 3: [33.45, 35.53, 38.15, 40.8, 43.4], 4: [48.1, 51.18, 56.4]}
GRD = {0: [2.25, 5.34], 1: [9.1, 11.65, 16.94, 19.5], 2: [23.6, 26.6, 29.62], 3: [35.64, 38.29, 40.85, 43.42], 4: [48.25]}
GDOOR = {3: [(33.5, .95)], 4: [(51.1, 1.45), (56.45, 1.5)]}
river()
for i, (s0, s1, n) in enumerate(WALLS):
    FR[0] = ORG + N_ * n; back = n == NR; top = 10.2 + (UPH if back else 0); holes = []; skip = []
    uw, fw = (1.42, 2.22) if i == 0 else (1.08, 1.95)
    for u in UPW[i]: holes.append(rect(u, uw, FLOOR, 7.08)); surround(GOLD, u, fw, FLOOR, 7.4, uw, FLOOR, 7.08); box(GOLD, u - fw / 2 - .06, u + fw / 2 + .06, 0, .13, 7.3, 7.46, 'i'); panes(u, uw, FLOOR, 7.08, -.2, 3, .95)
    for u in GRD[i]:
        if i == 1: o = (.95, .88, 2.77); quoins(u, 1.75, .6, 3.12, *o)
        else: o = (1.2, .8, 2.45) if i == 0 else (1.08, .97, 2.58); surround(OCHRE, u, 1.94 if i == 0 else 1.78, .6, 2.82 if i == 0 else 2.92, *o); box(OCHRE, u - .97, u + .97, 0, .12, .66, .76, 'i')
        holes.append(rect(u, *o)); grille(u, *o, -.2)
    for u, w in GDOOR.get(i, []):
        holes.append(rect(u, w - .5, 0, 2.5)); surround(OCHRE, u, w, 0, 2.86, w - .5, 0, 2.5); panes(u, w - .5, 0, 2.5, -.2, 4, .5); skip.append((u - w / 2, u + w / 2))
    if i == 1:                                       # the great door in its grey stone frame, the pale board over it
        c = 14.28; holes.append(rect(c, 1.5, 0, 2.8)); skip.append((c - 1.6, c + 1.6))
        plate(STONE, [(c - 1.6, 0), (c + 1.6, 0), (c + 1.6, CEIL + .2), (c - 1.6, CEIL + .2)], [rect(c, 1.5, 0, 2.8)], v0=-.24, v1=.1)
        for sg in (-1, 1):
            x = c + sg * 1.3; box(STONE, x - .24, x + .24, .1, .22, 0, 2.95, 'bi'); box(STONED, x - .3, x + .3, .1, .28, 2.95, 3.08, 'i'); box(STONED, x - .3, x + .3, .1, .28, 0, .3, 'bi')
            for k in range(1, 7): quad(STONED, x - .24, x + .24, .3 + k * .37, .32 + k * .37, .225 + .03)
        box(STONED, c - 1.68, c + 1.68, .1, .34, 3.44, 3.62, 'i'); box(BOARD, c - 1.1, c + 1.1, .1, .2, 3.02, 3.4, 'i')
        plate(STONED, [(c - .14, 2.8), (c + .14, 2.8), (c + .2, 3.0), (c - .2, 3.0)], v0=.1, v1=.16)
        quad(DOOR, c - .75, c + .75, 0, 2.8, -.18); box(DOORD, c - .03, c + .03, -.18, -.1, 0, 2.8, 'bi')
        for sg in (-1, 1):
            for k in range(3): x, y = c + sg * .39, .5 + k * .92; box(DOORD, x - .25, x + .25, -.18, -.12, y - .3, y + .3, 'i'); box(DOOR, x - .17, x + .17, -.12, -.06, y - .2, y + .2, 'i')
    plate(WHITE, [(s0, DEEP), (s1, DEEP), (s1, top), (s0, top)], holes, v0=-.24, v1=0, inner=SHADE, edge=False)
    band(s0 + (0 if back else -.06), s1 + (0 if back else .06), skip)
    # the cornice: whole where the wall stands forward (it turns back at the ends), between the ends where it steps back
    cornice(s0, s1, top, *((0, 0) if back else (1, 1)), back=0 if back else NR - NP)
    if i in (0, 4):
        for x in (s0 + .3, s1 - .3) if i == 0 else (s0 + .3, 53.9, s1 - .3): box(OCHRE, x - .26, x + .26, 0, .1, 9.05, 9.7, 'i'); box(OCHRE, x - .32, x + .32, 0, .17, 9.05, 9.17, 'i')
    if not back:
        for a, sg in ((s0, -1), (s1, 1)):            # the short returns of the forward walls
            if a not in (-.5, 59.9): add(WHITE, [W(a, 0, DEEP), W(a, NR - NP, DEEP), W(a, NR - NP, 10.75), W(a, 0, 10.2)], [(0, 1, 2, 3)], D(sg, 0, 0)); box(OCHRE, a, a + sg * .06, NR - NP, .06, DEEP, .62, 'b') if sg > 0 else box(OCHRE, a - .06, a, NR - NP, .06, DEEP, .62, 'b')

# ============ the other walls ============
def plainwall(a, b, top=10.2, e0=1, e1=1, base=True, holes=(), skip=(), inside=INSIDE):
    L = wallframe(a, b, inside); body(L, top, holes)
    if base: band(-.06 * e0, L + .06 * e1, skip)
    cornice(0, L, top, e0, e1); return L
# the slanted north-east wall, under the verandah's turn (its windows: places estimated), and the short blank one after it
L = wallframe((-.5, NP), K, INSIDE); hs = []
for t in (.22, .5, .78):
    u = L * t; hs += [rect(u, 1.08, FLOOR, 7.08), rect(u, 1.08, .97, 2.58)]; surround(GOLD, u, 1.95, FLOOR, 7.4, 1.08, FLOOR, 7.08); panes(u, 1.08, FLOOR, 7.08, -.2, 3, .95); surround(OCHRE, u, 1.78, .6, 2.92, 1.08, .97, 2.58); grille(u, 1.08, .97, 2.58, -.2)
plainwall((-.5, NP), K, e0=.4, e1=-.2, holes=hs)
L = wallframe(K, E1, INSIDE); o = rect(L * .62, 1.08, 4.75, 7.08); surround(GOLD, L * .62, 1.95, 4.5, 7.4, 1.08, 4.75, 7.08); panes(L * .62, 1.08, 4.75, 7.08, -.2, 3); plainwall(K, E1, e0=-.2, e1=.8, holes=[o])
plainwall(E1, F1, e0=.8)                             # the east end: no picture of it, plain
# the west end of the river wing: three low windows and a wide one above (the old postcard; trees hide it now)
L = wallframe((59.9, NP), (59.9, H1[1]), INSIDE); hs = []
for u in (1.7, 3.85, 6.0): hs.append(rect(u, 1.08, .97, 2.58)); surround(OCHRE, u, 1.78, .6, 2.92, 1.08, .97, 2.58); grille(u, 1.08, .97, 2.58, -.2)
hs.append(rect(3.0, 3.7, 4.95, 7.08)); surround(GOLD, 3.0, 4.4, 4.65, 7.4, 3.7, 4.95, 7.08); [panes(3.0 + (k - .5) * 1.85, 1.85, 4.95, 7.08, -.2, 3) for k in (0, 1)]
plainwall((59.9, NP), (59.9, H1[1]), holes=hs)
plainwall((59.9, H1[1]), H1, e1=0, inside=(55, -8))

# ---- the town side: balconied windows under little tiled hoods, plain barred ones below ----
def hood(u, w=2.5):
    h1, h0, d = 8.42, 7.92, .85; a, b = u - w / 2, u + w / 2
    add(AWN, [W(a, 0, h1), W(b, 0, h1), W(b, d, h0), W(a, d, h0)], [(0, 1, 2, 3)], (0, 0, 1)); add(SHADE, [W(a, 0, h1 - .1), W(b, 0, h1 - .1), W(b, d, h0 - .1), W(a, d, h0 - .1)], [(0, 1, 2, 3)], (0, 0, -1))
    quad(AWN, a, b, h0 - .1, h0, d)
    n = 9; c = (b - a - .1) / n
    add(WHITE, [W(a + .05, d - .06, h0 - .1), W(b - .05, d - .06, h0 - .1), W(b - .05, d - .06, h0 - .22), W(a + .05, d - .06, h0 - .22)] + [W(a + .05 + (k + j) * c, d - .06, h0 - (.34 if j == .5 else .22)) for k in range(n) for j in (0, .5, 1)], [(0, 1, 2, 3)] + [(4 + k * 3, 5 + k * 3, 6 + k * 3) for k in range(n)], D(0, 1, 0))
    for x in (a + .12, b - .12): add(WHITE, [W(x, 0, h1 - .12), W(x, d - .08, h0 - .1), W(x, 0, h0 - .75)], [(0, 1, 2)])
def balcony(u, w=2.3, d=.62):
    z = 4.12
    for k, (q, a, b) in enumerate(((0, -.14, 0), (.12, -.32, -.14), (.28, -.5, -.32))): box(OCHRE, u - w / 2 + q, u + w / 2 - q, 0, d - q, z + a, z + b, 'i')
    for x in (u - w / 2 + .05, u + w / 2 - .05): box(WHITE, x - .05, x + .05, d - .11, d - .01, z, z + 1.08, 'b')
    box(WHITE, u - w / 2, u + w / 2, d - .1, d - .02, z + 1.0, z + 1.08, '')
    for a, b in ((u - w / 2 + .02, u - w / 2 + .08), (u + w / 2 - .08, u + w / 2 - .02)): box(WHITE, a, b, 0, d - .1, z + 1.0, z + 1.08, 'i')
    railing((u - w / 2 + .1, d - .06), (u + w / 2 - .1, d - .06), z, z + 1.0, .23, False); [railing((x, 0), (x, d - .1), z, z + 1.0, .23, False) for x in (u - w / 2 + .05, u + w / 2 - .05)]
def railing(a, b, h0, h1, gap, cross=True):
    """The cast-iron pattern: tall loops above and below a row of small lozenges. Thin flat bars seen from both sides."""
    a, b = Vector((*a, 0)), Vector((*b, 0)); L = (b - a).length; d = (b - a) / L; n = max(2, round(L / gap)); g = L / n; H = h1 - h0; t = .014
    def bar(x0, y0, x1, y1, t=t):
        k = Vector((x1 - x0, y1 - y0, 0)).normalized(); o = Vector((-k.y, k.x, 0)) * t; q = [(x0 + o.x, y0 + o.y), (x1 + o.x, y1 + o.y), (x1 - o.x, y1 - o.y), (x0 - o.x, y0 - o.y)]
        add(IRON, [W(*(a + d * x)[:2], h0 + y) for x, y in q], [(0, 1, 2, 3)])
    lo, m0, m1, hi = .06 * H, .42 * H, .6 * H, .96 * H
    for y in (lo, hi): bar(0, y, L, y, .02)
    for k in range(n):
        x = (k + .5) * g; bar(x, lo, x, m0); bar(x, m1, x, hi)
        if k < n - 1:
            if cross or k % 2: bar(x, m0, x + g, m1)
            if cross or not k % 2: bar(x, m1, x + g, m0)
def townwindow(u, lower=True):
    hood(u); balcony(u); panes(u, 1.3, 4.14, 7.65, -.2, 4, .55); o = [rect(u, 1.3, 4.14, 7.65)]
    if lower: grille(u, 1.4, 1.35, 2.65, -.2); o.append(rect(u, 1.4, 1.35, 2.65))
    return o
L = wallframe(G1, F1, INSIDE); sl = L / 20; hs = []
for k in range(20):
    u = (k + .5) * sl
    if k != 9: hs += townwindow(u)
c = 9.5 * sl; gate = arch(c, 1.8, 0, 2.6, 12); oval = [(c + .46 * math.cos(q / 14 * 2 * math.pi), 7.15 + .8 * math.sin(q / 14 * 2 * math.pi)) for q in range(14)]
plainwall(G1, F1, holes=hs + [gate, oval], skip=[(c - 1.95, c + 1.95)])
# the stone gate: a round-headed frame between two columns, a pale medal over the arch, the oval window in its yellow blocks
top_ = [(c + 1.75 * math.cos(q / 14 * math.pi), 4.05 + 1.85 * math.sin(q / 14 * math.pi)) for q in range(15)]
plate(STONE, [(c - 1.75, 0), (c + 1.75, 0)] + top_, [gate], v0=-.24, v1=.12, inner=STONED)
o2 = [(c + 1.95 * math.cos(q / 14 * math.pi), 4.0 + 2.05 * math.sin(q / 14 * math.pi)) for q in range(15)]; add(STONED, [W(x, .3, y) for x, y in o2] + [W(x, .3, y) for x, y in top_] + [W(x, 0, y) for x, y in o2] + [W(x, .12, y) for x, y in top_], [(i, i + 1, 16 + i, 15 + i) for i in range(14)] + [(i, i + 1, 31 + i, 30 + i) for i in range(14)] + [(15 + i, 16 + i, 46 + i, 45 + i) for i in range(14)], [D(0, 1, 0)] * 14 + [D(math.cos((q + .5) / 14 * math.pi), 0, math.sin((q + .5) / 14 * math.pi)) for q in range(14)] + [D(-math.cos((q + .5) / 14 * math.pi), 0, -math.sin((q + .5) / 14 * math.pi)) for q in range(14)])
for sg in (-1, 1):
    x = c + sg * 1.45; lathe(STONE, x, .3, .5, [(.24, 0), (.22, .1), (.2, 2.6), (.22, 2.65), (.3, 2.95)], 8); box(STONED, x - .36, x + .36, 0, .64, DEEP, .5, 'bi'); box(STONED, x - .4, x + .4, 0, .68, 3.45, 3.75, 'i')
lathe_c = [(c + .48 * math.cos(q / 14 * 2 * math.pi), 4.75 + .48 * math.sin(q / 14 * 2 * math.pi)) for q in range(14)]; plate(BOARD, lathe_c, v0=.12, v1=.2)
plate(DOORD, gate, v0=-.3, v1=-.22, edge=False)
blk = []
for k in range(8): x = 1.05 if k % 2 else .86; blk += [(x, 5.95 + k * .34), (x, 5.95 + (k + 1) * .34)]
plate(OCHRE, [(c + x, h) for x, h in blk] + [(c - x, h) for x, h in blk[::-1]], [oval], v0=0, v1=.1)
plate(GLASS, oval, v0=-.3, v1=-.2, edge=False)
for q in range(6): a = q / 6 * math.pi; x, y = .46 * math.cos(a), .8 * math.sin(a); r = Vector((-y, x, 0)).normalized() * .025; add(WHITE, [W(c + x + r.x, -.14, 7.15 + y + r.y), W(c - x + r.x, -.14, 7.15 - y + r.y), W(c - x - r.x, -.14, 7.15 - y - r.y), W(c + x - r.x, -.14, 7.15 + y - r.y)], [(0, 1, 2, 3)], D(0, 1, 0))
# the west block's own west face, the same windows
L = wallframe((H1[0] - .21, -15.7), G1, INSIDE); hs = []
for k in range(6): hs += townwindow((k + .5) * L / 6)
plainwall(H1, G1, e0=0, holes=[[(u + (Vector(P2(H1[0] - .21, -15.7)) - Vector(P2(*H1))).length, h) for u, h in q] for q in hs])

# ============ the roofs: planes, the lowest of a group is its hipped roof, the highest of the groups shows ============
EH, NE, SLOPE, RN, RH = 10.2, NP + .65, None, -17.45, 18.65
SLOPE = (RH - EH) / (NE - RN)
def pl(p, q, z, pitch, inside):                       # a slope rising from the edge p-q at height z
    dx, dy = q[0] - p[0], q[1] - p[1]; l = math.hypot(dx, dy); a, b = -dy / l, dx / l
    if (inside[0] - p[0]) * a + (inside[1] - p[1]) * b < 0: a, b = -a, -b
    return (a * pitch, b * pitch, z - pitch * (a * p[0] + b * p[1]))
def pl3(p, q, r):
    n = (Vector(q) - Vector(p)).cross(Vector(r) - Vector(p)); return (-n.x / n.z, -n.y / n.z, p[2] + (n.x * p[0] + n.y * p[1]) / n.z)
ev = lambda P, s, n: P[0] * s + P[1] * n + P[2]
cE, cW, RL, RR = (-1.1, NE), (60.5, NE), (10.45, RN, RH), (47.8, RN, RH)
KE, EE, FE, GE, HE, NS = (-9.6, -10.95), (-15.95, -12.4), (-17.92, -37.24), (50.91, -38.07), (52.41, -15.71), -13.2
north = pl((0, NE), (10, NE), EH, SLOPE, INSIDE); south = pl((0, 2 * RN - NE), (10, 2 * RN - NE), EH, SLOPE, INSIDE)
east = pl3((*cE, EH), (cE[0], cE[1] - 5, EH), RL); slant = pl(cE, KE, EH, .37, INSIDE)      # (east: steep, for photograph 3 shows nothing of it over the hip)
west = pl3((*cW, EH), (cW[0], cW[1] - 5, EH), RR); steep = pl3((*cW, EH), RR, (*HE, EH))
sedge, wedge, eedge = pl(GE, FE, EH, .65, INSIDE), pl(HE, GE, EH, .65, INSIDE), pl(EE, FE, EH, .4, INSIDE)
GROUPS = [
    [north, south, east, steep],                                                     # the great roof over the river wing
    [north, west, pl((55, NS), (59, NS), EH, .65, (55, -5)), pl((40, -5), (40, -15), EH, .65, (50, -10))],                                                    # its west end
    [north, wedge, sedge, pl((38.4, -30), (38.4, -20), EH, .65, (45, -25))],                                      # the west block, north to south
    [wedge, sedge, pl((23.5, -30), (23.5, -20), EH, .65, (30, -25)), pl((20, -22), (30, -22), EH, .65, (25, -30))],   # and along the street
    [sedge, wedge, eedge, pl((0, -30.2), (10, -30.2), EH, .65, (0, -35))],                                        # the low range with the gate
    [sedge, pl((-3.9, -30), (-3.9, -20), EH, .65, (4, -25)), pl((12.7, -30), (12.7, -20), EH, .65, (4, -25)), north, east],   # the wing east of the gate
    [eedge, sedge, pl(KE, EE, EH, .4, INSIDE), pl((-1.1, -30), (-1.1, -20), EH, .4, (-8, -25))],                   # the east wing
    [slant, (-slant[0], -slant[1], 2 * (EH + .37 * 7.8) - slant[2]), eedge, north]]    # the roof behind the slanted wall, its ridge level (photograph 1)
hgt = lambda s, n: max(min(ev(P, s, n) for P in g) for g in GROUPS)
j = .6
FOOT = [cE, (8.1 + j, NE), (8.1 + j, NR + .65), (20.7 - j, NR + .65), (20.7 - j, NE), (32.26 + j, NE), (32.26 + j, NR + .65), (45.38 - j, NR + .65), (45.38 - j, NE), cW, (60.5, NS), (HE[0], NS), HE, GE, FE, EE, KE]
def clip(poly, a, b, c):                              # keep a s + b n + c >= 0
    out = []
    for i in range(len(poly)):
        p, q = poly[i - 1], poly[i]; u, v = a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c
        if (u >= 0) != (v >= 0): t = u / (u - v); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        if v >= 0: out.append(q)
    return out
area2 = lambda p: abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) if len(p) > 2 else 0
CH = [[(-20, -40), (62, -40), (62, 0), (-20, 0)]]
# the footprint in upright strips between its corners' s: convex pieces
xs = sorted({round(p[0], 4) for p in FOOT}); strips = []
for a, b in zip(xs, xs[1:]):
    if b - a < 1e-3: continue
    m = (a + b) / 2; cr = []
    for i in range(len(FOOT)):
        p, q = FOOT[i - 1], FOOT[i]
        if (p[0] - m) * (q[0] - m) < 0: f = lambda x, p=p, q=q: p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); cr.append((f(m), f(a), f(b)))
    cr.sort(); strips += [[(a, lo[1]), (b, lo[2]), (b, hi[2]), (a, hi[1])] for lo, hi in zip(cr[::2], cr[1::2])]
river(); roof = []
for gi, g in enumerate(GROUPS):
    for pi, P in enumerate(g):
        todo = strips
        for Q in g[:pi] + g[pi + 1:]: todo = [clip(t, Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]) for t in todo]; todo = [t for t in todo if area2(t) > 1e-3]
        for gj, h in enumerate(GROUPS):               # cut away where another group stands higher
            if gj == gi: continue
            nxt = []
            for t in todo:
                rest = t
                for Q in h:
                    e = 1e-5 if gj < gi else -1e-5; k = (Q[0] - P[0], Q[1] - P[1], Q[2] - P[2] + e)
                    if abs(k[0]) + abs(k[1]) < 1e-7: 
                        if k[2] >= 0: continue
                        nxt.append(rest); rest = []; break
                    low = clip(rest, -k[0], -k[1], -k[2])
                    if area2(low) > 1e-3: nxt.append(low)
                    rest = clip(rest, *k)
                    if area2(rest) < 1e-3: rest = []; break
            todo = nxt
        for t in todo: roof.append((t, P)); add(TILE, [W(s, n, ev(P, s, n)) for s, n in t], [tuple(range(len(t)))], (0, 0, 1))
# the eaves: a tile's thickness all round, its underside, and tiles hung upright where the great roof ends above the notch
TURN = 1 if sum(FOOT[i - 1][0] * FOOT[i][1] - FOOT[i][0] * FOOT[i - 1][1] for i in range(len(FOOT))) > 0 else -1
for i in range(len(FOOT)):
    p, q = FOOT[i - 1], FOOT[i]; l = math.dist(p, q); m = max(1, round(l / .5)) if {p[1], q[1]} <= {NS, HE[1]} and p[0] > 50 and q[0] > 50 else 1; o = Vector((q[1] - p[1], p[0] - q[0], 0)) / l * TURN      # (outward)
    for k in range(m):
        a, b = [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in (k / m, (k + 1) / m)]; za, zb = (hgt(x - o.x * 1e-4, y - o.y * 1e-4) for x, y in (a, b))
        dr = tuple(S_ * o.x + N_ * o.y); add(RIDGE, [W(*a, za - .13), W(*b, zb - .13), W(*b, zb), W(*a, za)], [(0, 1, 2, 3)], dr)
        a2, b2 = [(x - o.x * .3, y - o.y * .3) for x, y in (a, b)]; add(RIDGE, [W(*a, za - .13), W(*b, zb - .13), W(*b2, zb - .13), W(*a2, za - .13)], [(0, 1, 2, 3)], (0, 0, -1))
        if max(za, zb) > EH + .02 and m > 1: add(TILE, [W(*a, EH - .1), W(*b, EH - .1), W(*b, zb - .1), W(*a, za - .1)], [(0, 1, 2, 3)], dr)
# ridge and hip tiles, found where two slopes of one roof meet and show
def ridgeline(a, b, col=RIDGE, w=.17, up=.13):
    a, b = Vector(a), Vector(b); d = (b - a); s = Vector((-d.y, d.x, 0)).normalized() * w; z = Vector((0, 0, up)); k = Vector((0, 0, .06))
    add(col, [tuple(x) for x in (a - s - k, a + z, a + s - k, b - s - k, b + z, b + s - k)], [(0, 1, 4, 3), (1, 2, 5, 4), (0, 1, 2), (3, 4, 5)], [(0, 0, 1), (0, 0, 1), tuple(-d), tuple(d)])
def infoot(s, n):
    c = False
    for i in range(len(FOOT)):
        p, q = FOOT[i - 1], FOOT[i]
        if (p[1] > n) != (q[1] > n) and s < p[0] + (q[0] - p[0]) * (n - p[1]) / (q[1] - p[1]): c = not c
    return c
seen = set()
for g in GROUPS:
    for i in range(len(g)):
        for k in range(i):
            a, b, c0 = g[i][0] - g[k][0], g[i][1] - g[k][1], g[i][2] - g[k][2]; l = math.hypot(a, b)
            if l < 1e-6: continue
            p0 = (-a * c0 / l / l, -b * c0 / l / l); d = (-b / l, a / l); run = None; T = -90.
            while T < 90.05:
                s, n = p0[0] + d[0] * T, p0[1] + d[1] * T; z = ev(g[i], s, n); ok = infoot(s, n) and abs(min(ev(P, s, n) for P in g) - z) < 1e-3 and hgt(s, n) - z < 1e-3 and hgt(s + a / l * .2, n + b / l * .2) + hgt(s - a / l * .2, n - b / l * .2) < 2 * z - .02
                if ok and run is None: run = T
                if not ok and run is not None:
                    e = T - .1
                    if e - run > .5:
                        q = [(p0[0] + d[0] * x, p0[1] + d[1] * x) for x in (run, e)]; key = tuple(round(v) for v in (*q[0], *q[1]))
                        if key not in seen and tuple(key[2:] + key[:2]) not in seen: seen.add(key); ridgeline(*[W(*x, ev(g[i], *x)) for x in q])
                    run = None
                T += .1

# ============ the verandah ============
dx, dn = -.797, -.604; ox, on = -.604, .797           # along and out from the slanted part
SL = lambda t, o: (dx * t + ox * o, dn * t + on * o)
END, OV = 13.1, .55
s0, s1, f0, f1 = 0., 59.3, 17.95, 32.5
corner = lambda o: ((on * o - o) / .604, o)           # where the slanted edge meets the straight one, o out from the columns
def slab(pts, z0, z1, top, side, under=None):
    n = len(pts); up = [W(s, y, z1) for s, y in pts]; dnw = [W(s, y, z0) for s, y in pts]; c = W(sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n, (z0 + z1) / 2)
    tri = tessellate_polygon([[Vector((s, y, 0)) for s, y in pts]]); add(top, up, tri, (0, 0, 1)); add(under or side, dnw, tri, (0, 0, -1)); return
floor_ = [corner(.1), (s1, .1), (s1, NR), (-.5, NR), (-.5, NP), K, SL(END, .1)]
slab(floor_, CEIL + .22, FLOOR, SHADE, SHADE, WHITE); slab([(f0, 0), (f1, 0), (f1, NF + .1), (f0, NF + .1)], CEIL + .3, FLOOR + .1, SHADE, SHADE, WHITE)
def edge(a, b, out, dz=0.):
    """The balcony's edge: a white beam, over it the saw-toothed board."""
    L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); at = lambda t, o, h: W(a[0] + d[0] * t + out[0] * o, a[1] + d[1] * t + out[1] * o, h + dz); w = tuple(S_ * out[0] + N_ * out[1])
    add(WHITE, [at(0, 0, CEIL), at(L, 0, CEIL), at(L, 0, FLOOR), at(0, 0, FLOOR)], [(0, 1, 2, 3)], w); add(SHADE, [at(0, 0, CEIL), at(L, 0, CEIL), at(L, -.22, CEIL), at(0, -.22, CEIL)], [(0, 1, 2, 3)], (0, 0, -1)); add(SHADE, [at(0, -.22, CEIL), at(L, -.22, CEIL), at(L, -.22, FLOOR - .1), at(0, -.22, FLOOR - .1)], [(0, 1, 2, 3)], tuple(-x for x in w))
    m = max(2, round(L / .23)); g = L / m; q = [at(0, .09, FLOOR + .04), at(L, .09, FLOOR + .04), at(L, .09, FLOOR - .12), at(0, .09, FLOOR - .12)]
    add(WHITE, q + [at(k * g / 2, .09, FLOOR - (.26 if k % 2 else .12)) for k in range(2 * m + 1)], [(0, 1, 2, 3)] + [(4 + 2 * k, 5 + 2 * k, 6 + 2 * k) for k in range(m)], w)
    add(WHITE, [at(0, .09, FLOOR + .04), at(L, .09, FLOOR + .04), at(L, -.02, FLOOR + .04), at(0, -.02, FLOOR + .04)], [(0, 1, 2, 3)], (0, 0, 1))
def rail(a, b, dz=0.):
    L = math.dist(a, b); railing(a, b, FLOOR + dz, RAIL - .05 + dz, .22); d = Vector((b[0] - a[0], b[1] - a[1], 0)) / L; o = Vector((-d.y, d.x, 0)) * .05; a, b = Vector((*a, 0)), Vector((*b, 0))
    q = [W(*p[:2], RAIL + dz + z) for z in (-.06, .02) for p in (a - o, b - o, b + o, a + o)]; add(WHITE, q, [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (0, 1, 2, 3)], mid=W(*((a + b) / 2)[:2], RAIL + dz - .02))
out = (0, 1); sl = (ox, on)
edge(corner(.1), (f0, .1), out); edge((f1, .1), (s1, .1), out); edge((f0, NF + .1), (f1, NF + .1), out, .1); edge(corner(.1), SL(END, .1), sl); edge((f0, .1), (f0, NF + .1), (-1, 0), .1); edge((f1, .1), (f1, NF + .1), (1, 0), .1); edge((s1, .1), (s1, NP), (1, 0)); edge(SL(END, .1), SL(END, -4.2), (dx, dn))
rail((0, 0), (f0, 0)); rail((f1, 0), (s1 - .1, 0)); rail((f0 + .1, NF), (f1 - .1, NF), .1); rail((f0 + .1, 0), (f0 + .1, NF), .1); rail((f1 - .1, 0), (f1 - .1, NF), .1); rail((0, 0), SL(END - .1, 0)); rail((s1 - .1, 0), (s1 - .1, NP)); rail(SL(END - .1, 0), SL(END - .1, -4.1))
# columns: cast iron, fluted looks left out; stout below on stone blocks, slender above with pierced brackets
def column(s, n, dz=0., low=True, d=(1, 0)):
    if low:
        FR[0] = ORG
        q = [(.23, .12), (.23, .24), (.19, .28), (.2, .42), (.155, .5), (.125, CEIL - .38 + dz), (.15, CEIL - .36 + dz), (.15, CEIL - .3 + dz), (.13, CEIL - .28 + dz), (.21, CEIL - .1 + dz)]
        lathe(IRON, s, n, 0, q, 8, cap=False); box(IRON, s - .25, s + .25, n - .25, n + .25, CEIL - .1 + dz, CEIL + dz, 't'); box(IRON, s - .26, s + .26, n - .26, n + .26, 0, .12, 'b'); box(STONE, s - .42, s + .42, n - .42, n + .42, DEEP, .05, 'b')
    top = EAVE - .32 + dz; box(IRON, s - .065, s + .065, n - .065, n + .065, FLOOR + dz, top + .1, 'bt'); lathe(IRON, s, n, top - .62, [(.06, 0), (.13, .1), (.13, .34), (.07, .42)], 6, cap=False)
    for sg in (-1, 1):                                # the brackets: a curved outer line, a hole in the middle
        o = [(0, -.5), (.12, -.42), (.24, -.27), (.34, -.12), (.4, 0), (0, 0)]; hole = [(.08, -.3), (.2, -.1), (.08, -.08)]
        pts = [Vector((x, z, 0)) for x, z in o]; hp = [Vector((x, z, 0)) for x, z in hole[::-1]]; tri = tessellate_polygon([pts, hp]); fl = pts + hp
        add(IRON, [W(s + d[0] * sg * v.x, n + d[1] * sg * v.x, top + .1 + v.y) for v in fl], tri)
river()
for s in (0, 4.39, 8.74, 13.1, 17.51, 34.87, 39.31, 43.91, 48.71, 54.13, 58.95): column(s, 0)
for s in (18.37, 22.86, 27.55, 32.06): column(s, NF, .1)
for s in (21.4, 25.9, 30.37): column(s, 0, .1, low=s == 30.37)
for t in (4., 7.3, 10.6, 12.85): column(*SL(t, 0), d=(dx, dn))
# the lean-to: one slope along the front, a higher one over the forward part, a hip at the slanted corner
LT = lambda n: EAVE + (TOP - EAVE) * (OV - n) / (OV - NP); FT = lambda n: EAVE + .16 + (TOP + .1 - EAVE - .16) * (NF + OV - n) / (NF + OV - NP)
def slope(pts, thick=.12, under=True):
    tri = tessellate_polygon([[Vector((s, n, 0)) for s, n, h in pts]]); add(TILE, [W(*p) for p in pts], tri, (0, 0, 1))
    if under: add(WHITE, [W(s, n, h - thick) for s, n, h in pts], tri, (0, 0, -1))
cc = corner(OV); hipt = (-.5, NP, TOP)
slope([(*cc, EAVE), (f0, OV, EAVE), (f0, NR, LT(NR)), (8.1, NR, LT(NR)), (8.1, NP, TOP), hipt])
slope([(f1, OV, EAVE), (s1 + .25, OV, EAVE), (s1 + .25, NP, TOP), (45.38, NP, TOP), (45.38, NR, LT(NR)), (f1, NR, LT(NR))])
slope([(f0 - .1, NF + OV, FT(NF + OV)), (f1 + .1, NF + OV, FT(NF + OV)), (f1 + .1, NR, FT(NR)), (32.26, NR, FT(NR)), (32.26, NP, FT(NP)), (20.7, NP, FT(NP)), (20.7, NR, FT(NR)), (f0 - .1, NR, FT(NR))])
e1 = SL(END + .5, OV); slope([(*cc, EAVE), hipt, (*K, TOP), (*e1, EAVE)])
ridgeline(W(*cc, EAVE + .02), W(*hipt[:2], TOP + .02))
for x, sg in ((f0 - .1, -1), (f1 + .1, 1)):           # the forward roof's two ends: white saw-toothed boards, the east one's edge in new orange tiles
    pts = [(NF + OV, FT(NF + OV)), (NP, FT(NP)), (NR, FT(NR))]; add(WHITE, [W(x, NF + OV, FT(NF + OV) - .02), W(x, NR, FT(NR) - .02), W(x, NR, LT(NR) - .1), W(x, OV, EAVE - .3), W(x, NF + OV, EAVE - .1)], [(0, 1, 2, 3, 4)], tuple(S_ * sg))
    ridgeline(W(x - sg * .2, NF + OV, FT(NF + OV) + .03), W(x - sg * .2, NP, FT(NP) + .03), AWN if sg < 0 else RIDGE, .3, .1)
for pts in ([(s1 + .25, OV, EAVE), (s1 + .25, NP, TOP), (s1 + .25, NP, EAVE - .1), (s1 + .25, OV, EAVE - .1)], [(*e1, EAVE), (*K, TOP), (*K, EAVE - .1), (*e1, EAVE - .1)]): add(WHITE, [W(*p) for p in pts], [(0, 1, 2, 3)])
def gutter(a, b, h, out):
    L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); at = lambda t, o, z: W(a[0] + d[0] * t + out[0] * o, a[1] + d[1] * t + out[1] * o, z)
    add(IRON, [at(t, o, z) for z in (h - .27, h - .02) for o in (-.12, .04) for t in (0, L)], [(0, 1, 3, 2), (2, 3, 7, 6), (0, 1, 5, 4)], [(0, 0, -1), tuple(S_ * out[0] + N_ * out[1]), tuple(-(S_ * out[0] + N_ * out[1]))])
gutter(cc, (f0 - .1, OV), EAVE, out); gutter((f1 + .1, OV), (s1 + .25, OV), EAVE, out); gutter((f0 - .1, NF + OV), (f1 + .1, NF + OV), FT(NF + OV), out); gutter(cc, e1, EAVE, sl)
# the small verandah in the south-west notch
n0, n1, sa, sb = H1[1], -15.2, 52.0, 59.9
slab([(sa, n0), (sb, n0), (sb, n1), (sa, n1)], CEIL + .22, FLOOR, SHADE, SHADE, WHITE); edge((sa, n1 - .05), (sb, n1 - .05), (0, -1)); edge((sb, n1 - .05), (sb, n0), (1, 0)); rail((sa, n1), (sb - .1, n1)); rail((sb - .1, n1), (sb - .1, n0))
for s in (55.6, 59.6): column(s, n1)
q = [(sa, n0, TOP), (sb + .25, n0, TOP), (sb + .25, n1 - .5, EAVE), (sa, n1 - .5, EAVE)]; slope(q); gutter((sa, n1 - .5), (sb + .25, n1 - .5), EAVE, (0, -1)); add(WHITE, [W(sb + .25, n0, TOP), W(sb + .25, n1 - .5, EAVE), W(sb + .25, n0, EAVE)], [(0, 1, 2)])
# lamps under the ceilings of both levels: their colour is used for nothing else, so the game can light them
def lamp(s, n, h): box(LAMP, s - .16, s + .16, n - .16, n + .16, h - .1, h, 't')
for k in range(13):
    s = 2.2 + k * 4.55; fwd = f0 < s < f1
    for n, h in ((-2.4, CEIL + .22), (-2.0, (FT if fwd else LT)(-2.0) - .3)): lamp(s, n, h)
for t in (3., 7., 11.): lamp(*SL(t, -1.9), CEIL + .22); lamp(*SL(t, -1.6), 7.25)
# single tiles replaced over the years: paler ones scattered in drifts over the front slopes, as in the photographs
random.seed(4)
def patch(P, s, n, h=None):
    g = math.hypot(P[0], P[1]); ux, un = -P[1] / g, P[0] / g; dxs, dns = P[0] / g, P[1] / g; w, t = random.uniform(.15, .45), .14; q = [(s + ux * a + dxs * b, n + un * a + dns * b) for a, b in ((-w, -t), (w, -t), (w, t), (-w, t))]
    if h is None and not all(infoot(*x) and abs(hgt(*x) - ev(P, *x)) < 1e-3 for x in q): return
    add(TILE2, [W(*x, ev(P, *x) + .06) for x in q], [(0, 1, 2, 3)], (0, 0, 1))
for P, box_, m in ((north, (4, 56, -16.5, -5.5), 34), (sedge, (-14, 48, -37, -31), 26), (wedge, (43, 51, -34, -18), 6), (slant, (-8, 0, -13, -7), 5)):
    for _ in range(m):
        cx, cn = random.uniform(*box_[:2]), random.uniform(*box_[2:])
        for _ in range(9): patch(P, cx + random.gauss(0, 1.5), cn + random.gauss(0, .8))
lean = (0, -(TOP - EAVE) / (OV - NP), EAVE + (TOP - EAVE) * OV / (OV - NP))
for _ in range(60):
    s, n = random.choice((random.uniform(1, 17), random.uniform(33.5, 58))), random.uniform(-4.2, .2); patch(lean, s, n, 1)

# ============ the Abbe Faria statue, west of the palace: he stands facing east, hands stretched over the reclining woman ============
FR[:] = [Vector((-63.5, 7.7, 0)), Vector((1, 0, 0)), Vector((0, 1, 0))]
for r, a, b, col in ((1.55, DEEP, .55, STONE), (1.42, .55, .78, OCHRE), (1.3, .78, 1.0, PLINTH), (1.14, 1.0, 2.75, PLINTH), (1.24, 2.75, 2.95, OCHRE), (1.06, 2.95, 3.45, PLINTH), (1.2, 3.45, 3.68, PLINTH), (1.26, 3.68, 3.95, OCHRE)): box(col, -r, r, -r * .86, r * .86, a, b, 'b')
for sg in (-1, 1): box(OCHRE, -.8, .8, *sorted((sg * 1.14 * .86, sg * (1.14 * .86 + .06))), 1.25, 2.5, 'b'); box(OCHRE, *sorted((sg * 1.14, sg * 1.2)), -.65, .65, 1.25, 2.5, 'b')
Z0 = 3.95; box(BRONZE, -1.16, 1.16, -.98, .98, Z0, Z0 + .07, 'b'); Z0 += .07
X = lambda x, y, z: FR[0] + Vector((x, y, Z0 + z))
def loft(rings, n=10, col=BRONZE):
    """Ovals one over the other, (x, y, z, half-width along x, along y): a robe, a body."""
    R = [[X(x + a * math.cos(k / n * 2 * math.pi), y + b * math.sin(k / n * 2 * math.pi), z) for k in range(n)] for x, y, z, a, b in rings]
    for i in range(len(R) - 1): add(col, [tuple(v) for v in R[i] + R[i + 1]], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], mid=tuple((sum(R[i], Vector()) + sum(R[i + 1], Vector())) / (2 * n)))
    add(col, [tuple(v) for v in R[-1]], [tuple(range(n))], (0, 0, 1))
MX, MY = -.5, .3
loft([(MX - .12, MY, 0, .62, .5), (MX - .08, MY, .35, .5, .44), (MX - .02, MY, .95, .37, .37), (MX + .02, MY, 1.45, .32, .36), (MX + .05, MY, 1.9, .33, .43), (MX + .07, MY, 2.22, .3, .47), (MX + .1, MY, 2.4, .22, .36), (MX + .13, MY, 2.5, .13, .15)], 12)   # the robe, spreading at the hem
loft([(MX - .5, MY, .12, .32, .5), (MX - .33, MY, .9, .24, .46), (MX - .2, MY, 1.7, .2, .5), (MX - .06, MY, 2.3, .22, .5)], 9)      # the cape down his back
loft([(MX + .1, MY, 2.36, .26, .3), (MX + .12, MY, 2.52, .24, .25)], 8)                                                            # its collar
tube(BRONZE, [(X(MX + .13, MY, 2.42), .1), (X(MX + .17, MY, 2.6), .1)])
loft([(MX + .2, MY, 2.54, .09, .09), (MX + .21, MY, 2.62, .15, .13), (MX + .2, MY, 2.76, .18, .15), (MX + .17, MY, 2.9, .18, .155), (MX + .14, MY, 3.0, .13, .12), (MX + .12, MY, 3.05, .05, .05)], 9)   # the head, bent forward
loft([(MX + .02, MY, 2.52, .1, .17), (MX + .03, MY, 2.7, .14, .19), (MX + .06, MY, 2.92, .13, .17), (MX + .1, MY, 3.02, .06, .08)], 8)      # hair to the collar
for y, z, x1 in ((-.42, 1.68, 1.1), (.4, 1.95, 1.22)):                                                                                # the arms and open hands
    tube(BRONZE, [(X(MX + .04, MY + y * .95, 2.26), .16), (X(MX + .22, MY + y * 1.25, 1.9), .17), (X(MX + .62, MY + y * .95, (1.9 + z) / 2), .13), (X(MX + .86, MY + y * .8, z + .03), .1)])
    tube(BRONZE, [(X(MX + .84, MY + y * .8, z + .02), (.07, .06)), (X(MX + .98, MY + y * .75, z + .03), (.1, .04)), (X(MX + x1 + .06, MY + y * .7, z - .03), (.07, .025))], 6)
    tube(BRONZE, [(X(MX + .28, MY + y * 1.2, 1.82), (.1, .16)), (X(MX + .1, MY + y * 1.15, 1.2), (.06, .14)), (X(MX - .1, MY + y * 1.1, .7), (.03, .08))], 6)       # the cape hanging from the arm
# the woman: skirts over the plinth's west and south edge, her body raised, the head thrown back to the east
tube(BRONZE, [(X(-1.12, -.74, .12), (.24, .1)), (X(-.8, -.72, .24), (.32, .24)), (X(-.3, -.6, .3), (.34, .28)), (X(.15, -.5, .3), (.33, .27)), (X(.42, -.42, .42), (.27, .22))], 9)
tube(BRONZE, [(X(.22, -.45, .28), (.27, .25)), (X(.5, -.38, .55), (.23, .2)), (X(.78, -.3, .82), (.32, .21)), (X(.95, -.26, .98), (.27, .16)), (X(1.05, -.24, 1.1), (.09, .09))], 9)
tube(BRONZE, [(X(1.03, -.24, 1.06), .085), (X(1.14, -.22, 1.24), .08)])
loft([(1.16, -.22, 1.16, .1, .09), (1.17, -.22, 1.24, .17, .14), (1.17, -.22, 1.36, .19, .15), (1.15, -.22, 1.47, .14, .12), (1.13, -.22, 1.52, .05, .05)], 9); loft([(1.36, -.22, 1.14, .06, .06), (1.38, -.22, 1.22, .11, .1), (1.37, -.22, 1.32, .06, .06)], 7)      # head and knot of hair
tube(BRONZE, [(X(.8, -.6, .85), .11), (X(.45, -.85, .5), .1), (X(-.1, -.9, .3), .065), (X(-.3, -.92, .2), (.07, .03))], 6); tube(BRONZE, [(X(.72, -.1, .85), .1), (X(.3, -.2, .75), .085), (X(-.12, -.42, .72), .06), (X(-.3, -.5, .62), (.07, .03))], 6)
for y in (-.8, -.98): tube(BRONZE, [(X(-1.0, y + .12, .08), .08), (X(-1.2, y + .1, .08), (.09, .06)), (X(-1.38, y + .09, .12), (.05, .03))], 6)

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; per = {}
for col, (vs, fs) in parts.items():
    if not fs: continue
    if col[-1] not in '*~':
        ids = {}; vs2 = []; f2 = []
        for f in fs:
            g = []
            for i in f:
                k = tuple(round(x, 4) for x in vs[i])
                if k not in ids: ids[k] = len(vs2); vs2.append(k)
                if ids[k] not in g: g.append(ids[k])
            if len(g) > 2: f2.append(g)
        vs, fs = vs2, f2
    me = bpy.data.meshes.new(col); me.from_pydata(vs, [], fs); me.update(); t = sum(len(f) - 2 for f in fs); tris += t; per[col] = t
    col = col[:7]; m = bpy.data.materials.get(col) or bpy.data.materials.new(col); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .85; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'secretariat.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('SECRETARIAT', tris, 'triangles', out.stat().st_size // 1024, 'KB', dict(sorted(per.items(), key=lambda x: -x[1])))
