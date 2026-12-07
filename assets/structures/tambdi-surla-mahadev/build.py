"""Mahadev temple, Tambdi Surla (12th-13th c., Kadamba, black basalt), built in Blender from a script.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python assets/structures/tambdi-surla-mahadev/build.py -- --export
    (or run inside a live Blender: exec(open(path).read()))

Plan from OpenStreetMap way 1209242185 (the temple's outline, about 13 m long, axis turned 21.9 deg north of east):
the sanctum (garbhagriha) with its three-tier stepped tower (shikhara, the top unfinished) at the west end, the
vestibule (antarala) and the open pillared Nandi hall (mandapa) at the east end, entered from the east, north and
south over steps, under a low hipped roof of stone slabs. Heights are not published anywhere: taken from the
proportions in the reference photographs (a seated man on the hall's ledge for scale). See README.md.

Metres. Blender x = along the temple's axis towards the entrance (east), y = to its left (north), z = up; the root
empty turns it onto the real axis. Origin = the outline's centre (15.439049 N, 74.252560 E), on the ground.
"""
import bpy, math, random, sys, pathlib

HERE = pathlib.Path(__file__).resolve().parent if '__file__' in globals() else pathlib.Path(r'C:\Users\Vedant\AppData\Roaming\Claude\scratch-workspaces\8334cfac-8b25-471b-9b15-5a890fab10fa\06a36cf6-d85a-45f4-9bd3-f88f13d44693\scratch-2026-11-07-9988ed\rakhondar\assets\structures\tambdi-surla-mahadev')
ROOT = HERE.parent.parent.parent
NAME = 'tambdisurla'
AXIS_DEG = 21.9
rnd = random.Random(7)

# ---------------------------------------------------------------- materials (flat colours: the game paints each one)
COLS = {
    'basalt': '#56585b',        # the dark grey-black stone of the walls
    'basalt_lichen': '#5e625e', # some blocks greener, weathered
    'basalt_top': '#9c9e9e',    # every upward face: the pale weathered tops of the courses (as in the photos)
    'roof': '#8a8c8c',          # the hall's slab roof, bleached
    'roof_top': '#9c9e9e',
    'seam': '#5a5d60',          # joints between roof slabs
    'dark': '#18191a',          # openings, the sanctum's door, niches
    'figure': '#7c7a74',        # reliefs in the niches
    'paving': '#9a978f',        # the stone apron round the temple
    'paving_top': '#a9a69e',
}


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1)


def material(n):
    m = bpy.data.materials.get('ts_' + n) or bpy.data.materials.new('ts_' + n)
    m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(COLS[n]); b.inputs['Roughness'].default_value = 0.95
    m.diffuse_color = srgb(COLS[n])
    attr = next((x for x in m.node_tree.nodes if x.type == 'VERTEX_COLOR'), None) or m.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'; m.node_tree.links.new(attr.outputs['Color'], b.inputs['Base Color'])
    return m


# ---------------------------------------------------------------- a geometry accumulator: one mesh per material
G = {}   # material -> (verts, faces, face colours)
_tint = [1.0]   # this block's own shade (set by each primitive: every stone a little different)

STONE = {'basalt', 'basalt_lichen', 'basalt_top', 'figure'}
LICHEN = (0.62, 0.63, 0.60)   # the pale grey-white lichen patches of the photos (linear)
MOSS = (0.10, 0.12, 0.07)     # the monsoon's dark green-black stain low on the walls


def _noise(x, y, z, s):
    """A smooth-ish value 0..1 from sines (no textures: the colour is painted per face)."""
    return 0.5 + 0.25 * math.sin(x * 1.7 / s + 1.3 * math.sin(z * 0.9 / s)) * math.cos(y * 1.3 / s + 0.7 * math.sin(x * 0.6 / s))                + 0.25 * math.sin(z * 2.1 / s + y * 0.8 / s + 2.0)


def paint(mat, cx, cy, cz, nz):
    """A face's colour: its material, this block's shade, lichen patches higher up and on the tops, the monsoon
    stain low down, and the faces looking down darker."""
    c = list(srgb(COLS[mat])[:3])
    if mat in STONE or mat in ('roof', 'roof_top', 'seam'):
        t = _tint[0]; c = [v * t for v in c]
        lich = _noise(cx * 1.3 + cz, cy * 1.3 - cz * 0.7, cz * 2.5, 0.35) - (0.52 if mat in ('basalt_top', 'roof', 'roof_top') else 0.62) + 0.06 * cz / 8
        if lich > 0.0: k = min(0.55, lich * 2.5); c = [a * (1 - k) + b * k for a, b in zip(c, LICHEN)]
        if mat in STONE and cz < 1.4:   # the plinth: wet half the year
            k = 0.45 * (1 - cz / 1.4) * (0.6 + 0.8 * _noise(cy, cx, cz, 0.5)); c = [a * (1 - k) + b * k for a, b in zip(c, MOSS)]
        if nz < -0.5: c = [v * 0.55 for v in c]
    elif mat in ('paving', 'paving_top'):
        k = 0.85 + 0.3 * _noise(cx, cy, 0, 1.5) * _tint[0]; c = [v * k for v in c]
    return tuple(max(0.0, min(1.0, v)) for v in c) + (1.0,)


def _add(mat, verts, faces):
    v, f, cl = G.setdefault(mat, ([], [], []))
    o = len(v); v.extend(verts)
    for fc in faces:
        f.append(tuple(i + o for i in fc))
        pts = [verts[i] for i in fc]; n = len(pts)
        cx, cy, cz = (sum(p[k] for p in pts) / n for k in range(3))
        a, b, c = pts[0], pts[1], pts[2]
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]; vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nzz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx; L = math.sqrt(nx * nx + ny * ny + nzz * nzz) or 1
        cl.append(paint(mat, cx, cy, cz, nzz / L))


def stone():
    return 'basalt_lichen' if rnd.random() < 0.22 else 'basalt'


TOPS = {'basalt': 'basalt_top', 'basalt_lichen': 'basalt_top', 'roof': 'roof_top', 'paving': 'paving_top', 'figure': 'basalt_top'}


def frustum(cx, cy, z0, bx, by, h, tx=None, ty=None, mat=None, sx=0.0):
    """A box from z0 to z0+h, half sizes bx,by at the bottom and tx,ty at the top (a box when equal). Its top face
    takes the material's weathered colour. sx shifts the top along x (a sloped front)."""
    mat = mat or stone(); tx = bx if tx is None else tx; ty = by if ty is None else ty
    _tint[0] = 0.72 + 0.56 * rnd.random()
    z1 = z0 + h
    v = [(cx - bx, cy - by, z0), (cx + bx, cy - by, z0), (cx + bx, cy + by, z0), (cx - bx, cy + by, z0),
         (cx - tx + sx, cy - ty, z1), (cx + tx + sx, cy - ty, z1), (cx + tx + sx, cy + ty, z1), (cx - tx + sx, cy + ty, z1)]
    sides = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    _add(mat, v, sides + [(3, 2, 1, 0)])
    _add(TOPS.get(mat, mat), [v[4], v[5], v[6], v[7]], [(0, 1, 2, 3)])


def box(cx, cy, z0, bx, by, h, mat=None):
    frustum(cx, cy, z0, bx, by, h, mat=mat)


def boxx(x0, x1, y0, y1, z0, z1, mat=None):
    box((x0 + x1) / 2, (y0 + y1) / 2, z0, (x1 - x0) / 2, (y1 - y0) / 2, z1 - z0, mat)


def prism(cx, cy, z0, r, h, n=8, r1=None, mat=None):
    mat = mat or stone(); r1 = r if r1 is None else r1
    _tint[0] = 0.72 + 0.56 * rnd.random()
    v = []; a0 = math.pi / n
    for i in range(n):
        a = a0 + 2 * math.pi * i / n; v.append((cx + r * math.cos(a), cy + r * math.sin(a), z0))
    for i in range(n):
        a = a0 + 2 * math.pi * i / n; v.append((cx + r1 * math.cos(a), cy + r1 * math.sin(a), z0 + h))
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(reversed(range(n)))]
    _add(mat, v, f)
    _add(TOPS.get(mat, mat), v[n:], [tuple(range(n))])


def quad(mat, a, b, c, d):
    _tint[0] = 1.0; _add(mat, [a, b, c, d], [(0, 1, 2, 3)])


# ---------------------------------------------------------------- the plan
GX0, GX1, GH = -6.9, -2.1, 2.4        # sanctum: x from GX0 to GX1, half width GH (4.8 m square)
GC = (GX0 + GX1) / 2
AX0, AX1, AH = GX1, -0.4, 1.75       # vestibule
MX0, MX1, MH = AX1, 7.2, 3.5         # hall platform (the photos: about one and a half times the sanctum's length)
MC = (MX0 + MX1) / 2
PL = 1.0                             # the plinth's height (sanctum); the hall's floor is a little lower
FL = 0.92
WALL_TOP = 3.4


def adhisthana(x0, x1, y0, y1, top, skip=()):
    """The moulded plinth: bands stepping in and out, as Kadamba temples have (upana, jagati, kumuda, kantha, pattika).
    skip: x or y spans left open for steps, as ('y', a, b) on the east face etc. (handled by the caller's steps)."""
    k = top / 1.0
    bands = [(0.0, 0.14, 0.32), (0.14, 0.36, 0.22), (0.36, 0.50, 0.14), (0.50, 0.58, 0.20), (0.58, 0.70, 0.04),
             (0.70, 0.84, 0.18), (0.84, 1.0, 0.08)]
    m = stone()
    for z0, z1, o in bands:
        boxx(x0 - o, x1 + o, y0 - o, y1 + o, z0 * k, z1 * k, m)


def pilasters_x(x0, x1, y, side, z0, z1, every=0.55, w=0.12, out=0.05):
    """Thin pilaster strips up a wall that runs along x at y (side = +1 north face, -1 south face)."""
    n = max(2, int((x1 - x0) / every))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        boxx(x - w, x + w, y - (out if side < 0 else 0) - 0.02 * (side < 0), y + (out if side > 0 else 0), z0, z1)


def pilasters_y(y0, y1, x, side, z0, z1, every=0.55, w=0.12, out=0.05):
    n = max(2, int((y1 - y0) / every))
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        boxx(x - (out if side < 0 else 0), x + (out if side > 0 else 0), y - w, y + w, z0, z1)


def kuta(cx, cy, z0, s, mat=None):
    """A miniature shrine (aedicule) of the tower: a little body, a projecting cornice, a stepped top and a knob."""
    m = mat or stone()
    # eight hundred years of weather: each a little off true, some worn lower, some with the top gone
    s *= 0.9 + 0.2 * rnd.random(); cx += (rnd.random() - 0.5) * 0.06; cy += (rnd.random() - 0.5) * 0.06
    worn = rnd.random()
    box(cx, cy, z0, s * 0.42, s * 0.42, s * 0.55, m)
    box(cx, cy, z0 + s * 0.55, s * 0.55, s * 0.55, s * 0.12, m)
    if worn < 0.12: return                                   # broken off above the cornice
    box(cx, cy, z0 + s * 0.67, s * 0.40, s * 0.40, s * 0.14, m)
    box(cx, cy, z0 + s * 0.81, s * 0.28, s * 0.28, s * 0.12, m)
    if worn < 0.35: return                                   # the finial gone
    box(cx, cy, z0 + s * 0.93, s * 0.14, s * 0.14, s * 0.14, m)


def shala(cx, cy, z0, w, d, along_x, mat=None):
    """The wider miniature shrine in the middle of each face of a tier (wagon roof, stepped)."""
    m = mat or stone(); hx, hy = (w, d) if along_x else (d, w)
    box(cx, cy, z0, hx * 0.9, hy * 0.9, 0.38, m)
    box(cx, cy, z0 + 0.38, hx * 1.05, hy * 1.05, 0.1, m)
    for i, s in enumerate((0.85, 0.65, 0.45)):
        if along_x: box(cx, cy, z0 + 0.48 + i * 0.11, hx * s, hy * 0.75, 0.11, m)
        else: box(cx, cy, z0 + 0.48 + i * 0.11, hx * 0.75, hy * s, 0.11, m)


def niche(cx, cy, z0, w, h, face, figure=True):
    """A shallow niche on a face (face: 'n','s','e','w'): a dark recess with a frame, and a relief in it."""
    t = 0.06
    if face in 'ns':
        sg = 1 if face == 'n' else -1
        boxx(cx - w / 2 - 0.08, cx + w / 2 + 0.08, cy - (0.07 if sg < 0 else 0), cy + (0.07 if sg > 0 else 0), z0 - 0.08, z0 + h + 0.12)
        boxx(cx - w / 2, cx + w / 2, cy + sg * 0.07 - t / 2, cy + sg * 0.07 + t / 2, z0, z0 + h, 'dark')
        if figure: boxx(cx - w * 0.22, cx + w * 0.22, cy + sg * 0.1 - 0.04, cy + sg * 0.1 + 0.04, z0 + 0.05, z0 + h * 0.8, 'figure')
    else:
        sg = 1 if face == 'e' else -1
        boxx(cx - (0.07 if sg < 0 else 0), cx + (0.07 if sg > 0 else 0), cy - w / 2 - 0.08, cy + w / 2 + 0.08, z0 - 0.08, z0 + h + 0.12)
        boxx(cx + sg * 0.07 - t / 2, cx + sg * 0.07 + t / 2, cy - w / 2, cy + w / 2, z0, z0 + h, 'dark')
        if figure: boxx(cx + sg * 0.1 - 0.04, cx + sg * 0.1 + 0.04, cy - w * 0.22, cy + w * 0.22, z0 + 0.05, z0 + h * 0.8, 'figure')


def ring_blocks(cx, cy, z0, hx, hy, size, h, gap):
    """A row of upright blocks round a course's edge (the castellated rows of the tower in the close-up photo)."""
    for sx, n in ((hx, max(2, int(2 * hx / gap))),):
        for i in range(n + 1):
            x = cx - hx + 2 * hx * i / n
            box(x, cy - hy, z0, size, size, h); box(x, cy + hy, z0, size, size, h)
    n = max(2, int(2 * hy / gap))
    for i in range(1, n):
        y = cy - hy + 2 * hy * i / n
        box(cx - hx, y, z0, size, size, h); box(cx + hx, y, z0, size, size, h)


# ---------------------------------------------------------------- the sanctum and its tower
def sanctum():
    adhisthana(GX0, GX1, -GH, GH, PL)
    # walls: the core, a central projection (bhadra) on the three free faces, pilasters, a niche in each bhadra
    boxx(GX0, GX1, -GH, GH, PL, WALL_TOP)
    b = 0.8   # half width of the bhadra
    boxx(GX0 - 0.18, GX0, -b, b, PL, WALL_TOP)
    boxx(GC - b, GC + b, GH, GH + 0.18, PL, WALL_TOP); boxx(GC - b, GC + b, -GH - 0.18, -GH, PL, WALL_TOP)
    # the corners stepped back (karna) shown by a second set of strips
    for sy in (-1, 1):
        pilasters_x(GX0 + 0.15, GC - b - 0.1, sy * GH, sy, PL + 0.25, WALL_TOP - 0.2, every=0.42)
        pilasters_x(GC + b + 0.1, GX1 - 0.15, sy * GH, sy, PL + 0.25, WALL_TOP - 0.2, every=0.42)
    pilasters_y(-GH + 0.15, -b - 0.1, GX0, -1, PL + 0.25, WALL_TOP - 0.2, every=0.42)
    pilasters_y(b + 0.1, GH - 0.15, GX0, -1, PL + 0.25, WALL_TOP - 0.2, every=0.42)
    # a band low on the wall and one under the cornice, all round
    for z0, z1, o in ((PL, PL + 0.22, 0.1), (WALL_TOP - 0.22, WALL_TOP, 0.08)):
        boxx(GX0 - o - 0.18, GX1, -GH - o, GH + o, z0, z1)
    niche(GC, GH + 0.18, PL + 0.6, 0.7, 1.15, 'n'); niche(GC, -GH - 0.18, PL + 0.6, 0.7, 1.15, 's')
    niche(GX0 - 0.18, 0, PL + 0.6, 0.7, 1.15, 'w')
    # the cornice (kapota): a deep overhanging slab with a row of blocks under it
    boxx(GX0 - 0.45, GX1, -GH - 0.45, GH + 0.45, WALL_TOP, WALL_TOP + 0.12)
    boxx(GX0 - 0.55, GX1, -GH - 0.55, GH + 0.55, WALL_TOP + 0.12, WALL_TOP + 0.28)
    boxx(GX0 - 0.35, GX1, -GH - 0.35, GH + 0.35, WALL_TOP + 0.28, WALL_TOP + 0.4)
    for i in range(14):
        x = GX0 - 0.3 + (GX1 - GX0 + 0.3) * i / 13
        for sy in (-1, 1): box(x, sy * (GH + 0.3), WALL_TOP - 0.18, 0.09, 0.1, 0.18)
    for i in range(1, 12):
        y = -GH - 0.3 + (2 * GH + 0.6) * i / 12
        box(GX0 - 0.3, y, WALL_TOP - 0.18, 0.1, 0.09, 0.18)

    # the tower: three tiers, each a band of wall, slab courses stepping out and in, a castellated row, and miniature
    # shrines at the corners and the middle of each face; the top was never finished (or was taken down)
    z = WALL_TOP + 0.4
    for k, (hh, wall_h) in enumerate(((2.25, 0.55), (1.75, 0.48), (1.28, 0.42))):
        cx = GC
        box(cx, 0, z, hh - 0.15, hh - 0.15, wall_h)                                       # the tier's wall
        for sy in (-1, 1): pilasters_x(cx - hh + 0.3, cx + hh - 0.3, sy * (hh - 0.15), sy, z + 0.05, z + wall_h - 0.05, every=0.38, w=0.08)
        for sx in (-1, 1): pilasters_y(-hh + 0.3, hh - 0.3, cx + sx * (hh - 0.15), sx, z + 0.05, z + wall_h - 0.05, every=0.38, w=0.08)
        z += wall_h
        for o, t in ((0.0, 0.1), (0.18, 0.12), (0.05, 0.08), (0.28, 0.14), (0.1, 0.08)):   # the slab courses
            box(cx, 0, z, hh + o, hh + o, t); z += t
        ring_blocks(cx, 0, z, hh + 0.05, hh + 0.05, 0.1, 0.22, 0.42); box(cx, 0, z, hh - 0.05, hh - 0.05, 0.22)
        z += 0.22
        box(cx, 0, z, hh + 0.12, hh + 0.12, 0.08); z += 0.08
        # miniature shrines on this tier's ledge, standing against the next tier
        s = 0.75 - 0.12 * k
        for sx in (-1, 1):
            for sy in (-1, 1): kuta(cx + sx * (hh - s * 0.35), sy * (hh - s * 0.35), z, s)
        for sy in (-1, 1): shala(cx, sy * (hh - 0.2), z, 0.55 - 0.08 * k, 0.28, True)
        shala(cx - hh + 0.2, 0, z, 0.55 - 0.08 * k, 0.28, False)
        if k < 2:   # a deity in a niche on the front of each middle shrine (the close-up photo), a face of glory over it
            nw, nh = 0.42 - 0.08 * k, 0.34 - 0.04 * k
            for sy, f in ((1, 'n'), (-1, 's')):
                niche(cx, sy * (hh - 0.2 + 0.28 * 0.9), z + 0.02, nw, nh, f)
                box(cx, sy * (hh - 0.2 + 0.28 * 0.9 + 0.05), z + 0.5, 0.1, 0.05, 0.14, 'figure')
            niche(cx - hh + 0.2 - 0.28 * 0.9, 0, z + 0.02, nw, nh, 'w')
            box(cx - hh + 0.2 - 0.28 * 0.9 - 0.05, 0, z + 0.5, 0.05, 0.1, 0.14, 'figure')
        # between them, smaller kutas
        for f in (-0.5, 0.5):
            for sy in (-1, 1): kuta(cx + f * hh, sy * (hh - 0.18), z, s * 0.55)
            kuta(cx - hh + 0.18, f * hh, z, s * 0.55)
    # the unfinished top: a few slabs and a low square block
    for hh, t in ((1.05, 0.14), (0.9, 0.12), (0.95, 0.1), (0.7, 0.18), (0.55, 0.12)):
        box(GC, 0, z, hh, hh, t); z += t
    box(GC + 0.1, 0.05, z, 0.42, 0.38, 0.22)
    return z


def sukanasa(ztop):
    """The tower's front over the vestibule: a projecting face, its courses following the tiers, with a niche of
    Shiva and a kirtimukha (the face of glory) above it."""
    x0, x1 = GX1 - 0.3, GX1 + 0.85
    z = WALL_TOP + 0.4
    for k, h in enumerate((1.0, 0.85, 0.7)):
        boxx(x0, x1 - 0.2 * k, -0.95 + 0.1 * k, 0.95 - 0.1 * k, z, z + h - 0.25)
        boxx(x0, x1 - 0.2 * k + 0.12, -1.05 + 0.1 * k, 1.05 - 0.1 * k, z + h - 0.25, z + h - 0.1)
        boxx(x0, x1 - 0.2 * k + 0.05, -0.98 + 0.1 * k, 0.98 - 0.1 * k, z + h - 0.1, z + h)
        z += h
    # the niche with the figure and the face above it, on the front of the first stage
    niche(x1 + 0.02, 0, WALL_TOP + 0.75, 0.7, 0.85, 'e')
    box(x1 + 0.05, 0, WALL_TOP + 1.7, 0.12, 0.32, 0.38, 'figure')


# ---------------------------------------------------------------- the vestibule
def vestibule():
    adhisthana(AX0, AX1, -AH, AH, PL)
    boxx(AX0, AX1, -AH, AH, PL, WALL_TOP)
    for sy in (-1, 1): pilasters_x(AX0 + 0.2, AX1 - 0.2, sy * AH, sy, PL + 0.25, WALL_TOP - 0.2, every=0.45)
    for z0, z1, o in ((PL, PL + 0.22, 0.1), (WALL_TOP - 0.22, WALL_TOP, 0.08)):
        boxx(AX0, AX1, -AH - o, AH + o, z0, z1)
    boxx(AX0, AX1, -AH - 0.4, AH + 0.4, WALL_TOP, WALL_TOP + 0.12)
    boxx(AX0, AX1, -AH - 0.5, AH + 0.5, WALL_TOP + 0.12, WALL_TOP + 0.28)
    boxx(AX0, AX1, -AH - 0.3, AH + 0.3, WALL_TOP + 0.28, WALL_TOP + 0.4)
    # the doorway into the sanctum, seen through the hall: a dark opening in a stepped frame
    for o, mat in ((0.62, None), (0.5, None), (0.42, 'dark')):
        boxx(AX1, AX1 + (0.05 if mat is None else 0.06), -o, o, FL + 0.05, FL + 2.0 + (o - 0.42) * 0.6, mat)


# ---------------------------------------------------------------- the hall
def column(x, y, z0, z1, big=False):
    """A lathe-turned basalt column: square foot, octagonal shaft, turned rings and a square block, bracket capital."""
    s = 1.25 if big else 1.0; h = z1 - z0
    m = stone()
    box(x, y, z0, 0.2 * s, 0.2 * s, h * 0.2, m)
    box(x, y, z0 + h * 0.2, 0.17 * s, 0.17 * s, h * 0.06, m)
    prism(x, y, z0 + h * 0.26, 0.16 * s, h * 0.18, 8, mat=m)
    prism(x, y, z0 + h * 0.44, 0.2 * s, h * 0.07, 12, 0.22 * s, mat=m)
    prism(x, y, z0 + h * 0.51, 0.22 * s, h * 0.06, 12, 0.18 * s, mat=m)
    prism(x, y, z0 + h * 0.57, 0.15 * s, h * 0.13, 8, mat=m)
    box(x, y, z0 + h * 0.70, 0.18 * s, 0.18 * s, h * 0.13, m)
    prism(x, y, z0 + h * 0.83, 0.13 * s, h * 0.06, 8, 0.18 * s, mat=m)
    box(x, y, z0 + h * 0.89, 0.34 * s, 0.13 * s, h * 0.11, m)       # the bracket, both ways
    box(x, y, z0 + h * 0.89, 0.13 * s, 0.34 * s, h * 0.11, m)


EOPEN = 0.95           # half width of the east entrance
NOPEN = (2.85, 4.45)   # the north and south entrances, from x to x


def hall():
    # the platform, its moulded plinth, and the steps on three sides
    adhisthana(MX0, MX1, -MH, MH, FL)
    boxx(MX0, MX1, -MH, MH, FL - 0.06, FL, 'paving')
    def steps(axis, at, half, sign):
        n = 4
        for i in range(n):
            zt = FL * (n - i) / (n + 1) + 0.02
            if axis == 'x':   # steps going out east
                boxx(MX1 + 0.32 * i, MX1 + 0.32 * (i + 1), at - half, at + half, 0, zt)
            else:
                y0 = sign * (MH + 0.32 * i); y1 = sign * (MH + 0.32 * (i + 1))
                boxx(at - half, at + half, min(y0, y1), max(y0, y1), 0, zt)
        # balustrade blocks at the sides of the steps (elephant-trunk rails in the real thing)
        for s in (-1, 1):
            if axis == 'x': frustum(MX1 + 0.65, at + s * (half + 0.13), 0, 0.68, 0.13, FL + 0.5, 0.2, 0.12, sx=-0.45)
            else: boxx(at + s * (half + 0.0) - 0.13, at + s * (half + 0.0) + 0.13, min(sign * MH, sign * (MH + 1.2)), max(sign * MH, sign * (MH + 1.2)), 0, FL * 0.6)
    steps('x', 0, EOPEN, 1)
    steps('y', sum(NOPEN) / 2, (NOPEN[1] - NOPEN[0]) / 2 - 0.05, 1)
    steps('y', sum(NOPEN) / 2, (NOPEN[1] - NOPEN[0]) / 2 - 0.05, -1)

    # the seat-back parapet (kakshasana) round the edge, open at the three entrances, carved in panels
    zt = FL + 0.62
    def parapet_x(x0, x1, y, sg):   # along x on the north (sg=1) or south face
        if x1 - x0 < 0.05: return
        frustum((x0 + x1) / 2, y - sg * 0.15, FL, (x1 - x0) / 2, 0.15, 0.62, (x1 - x0) / 2, 0.11)
        boxx(x0, x1, y - sg * 0.32 - 0.0 if sg > 0 else y - 0.02, y + 0.02 if sg > 0 else y + 0.32, zt, zt + 0.08)
        n = max(1, int((x1 - x0) / 0.5))
        for i in range(n):
            a = x0 + (x1 - x0) * (i + 0.15) / n; b = x0 + (x1 - x0) * (i + 0.85) / n
            boxx(a, b, y - 0.01 if sg > 0 else y - 0.02, y + 0.02 if sg > 0 else y + 0.01, FL + 0.12, FL + 0.5, 'basalt_lichen' if i % 2 else 'basalt')
    def parapet_y(y0, y1, x):
        if y1 - y0 < 0.05: return
        box(x - 0.15, (y0 + y1) / 2, FL, 0.15, (y1 - y0) / 2, 0.62)
        boxx(x - 0.32, x + 0.02, y0, y1, zt, zt + 0.08)
        n = max(1, int((y1 - y0) / 0.5))
        for i in range(n):
            a = y0 + (y1 - y0) * (i + 0.15) / n; b = y0 + (y1 - y0) * (i + 0.85) / n
            boxx(x - 0.01, x + 0.02, a, b, FL + 0.12, FL + 0.5, 'basalt_lichen' if i % 2 else 'basalt')
    for sg in (-1, 1):
        parapet_x(MX0 + 0.05, NOPEN[0], sg * MH, sg); parapet_x(NOPEN[1], MX1, sg * MH, sg)
    parapet_y(-MH, -EOPEN, MX1); parapet_y(EOPEN, MH, MX1)

    # columns: on the parapet round the edge, and four big ones on the floor in the middle
    ztop = 3.15   # (the north-side photo: the columns about as tall as the plinth and parapet together)
    xs = [MX0 + 0.25, 1.35, NOPEN[0] - 0.05, NOPEN[1] + 0.05, 5.85, MX1 - 0.2]   # six down each side, as in the photos
    for x in xs:
        for sg in (-1, 1): column(x, sg * (MH - 0.17), zt + 0.08, ztop)
    for y in (-MH + 0.17, -EOPEN - 0.05, EOPEN + 0.05, MH - 0.17):
        column(MX1 - 0.17, y, zt + 0.08, ztop)
    for x in (NOPEN[0] - 0.05, NOPEN[1] + 0.05):
        for y in (-1.15, 1.15): column(x, y, FL, ztop, big=True)
    # beams over the columns, and the ceiling slab
    for sg in (-1, 1): boxx(MX0, MX1, sg * (MH - 0.17) - 0.17, sg * (MH - 0.17) + 0.17, ztop, ztop + 0.26)
    boxx(MX1 - 0.34, MX1, -MH, MH, ztop, ztop + 0.26)
    for x in (NOPEN[0] - 0.05, NOPEN[1] + 0.05): boxx(x - 0.17, x + 0.17, -MH, MH, ztop, ztop + 0.26)
    for y in (-1.15, 1.15): boxx(MX0, MX1, y - 0.16, y + 0.16, ztop, ztop + 0.26)
    boxx(MX0, MX1 + 0.1, -MH - 0.1, MH + 0.1, ztop + 0.26, ztop + 0.4)
    # the Nandi on its pedestal in the middle of the hall (the head is broken off)
    nx = (NOPEN[0] + NOPEN[1]) / 2
    box(nx, 0, FL, 0.6, 0.38, 0.28)
    box(nx, 0, FL + 0.28, 0.48, 0.25, 0.36); box(nx + 0.1, 0, FL + 0.64, 0.14, 0.16, 0.14)
    return ztop + 0.4


def hall_roof(z0):
    """The low hipped roof of long stone slabs over the hall, its ridge running back to the vestibule, slab joints
    showing as ribs, and a thick edge (the photos: pale, weathered, cracked slabs)."""
    E = 0.55                                    # how far the eaves stand out
    x0, x1, h = MX0, MX1 + E, MH + E
    rx1, rh = MX1 - 2.6, 1.05                   # the ridge: from the vestibule to here, this high above the eaves
    zr = z0 + 0.18 + rh
    # the thick edge all round
    boxx(x0, x1, -h, h, z0, z0 + 0.18, 'roof')
    zb = z0 + 0.18
    A, B, C, D = (x0, -h, zb), (x1, -h, zb), (x1, h, zb), (x0, h, zb)
    R0, R1 = (x0, 0, zr), (rx1, 0, zr)
    quad('roof', A, B, R1, R0)                  # the south slope
    quad('roof', C, D, R0, R1)                  # the north slope
    _add('roof', [B, C, R1], [(0, 1, 2)])       # the east hip
    # slab joints: thin ribs down each slope every 0.7 m, and along the hips and the ridge
    def lerp(p, q, t): return tuple(p[i] + (q[i] - p[i]) * t for i in range(3))
    def rib(p, q, w=0.05, up=0.03):
        dx, dy = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L * w, dx / L * w
        v = [(p[0] + nx, p[1] + ny, p[2] + 0.005), (p[0] - nx, p[1] - ny, p[2] + 0.005), (q[0] - nx, q[1] - ny, q[2] + 0.005), (q[0] + nx, q[1] + ny, q[2] + 0.005)]
        vt = [(a, b, c + up) for a, b, c in v]
        _add('seam', v + vt, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    n = int((rx1 - x0) / 0.7)
    for i in range(1, n + 1):
        x = x0 + (rx1 - x0) * i / n
        rib((x, -h, zb), (x, 0, zr)); rib((x, h, zb), (x, 0, zr))
    for i in range(1, 6):   # on the east hip, fanning
        t = i / 6; p = lerp(B, C, t); rib(p, R1)
    rib(R0, R1, 0.09, 0.06); rib(B, R1, 0.08, 0.05); rib(C, R1, 0.08, 0.05)
    # a few slabs cracked and sunk a little: patches of a darker tone
    for _ in range(9):
        t, s = rnd.random() * 0.8 + 0.1, rnd.random() * 0.7 + 0.15
        side = rnd.choice((-1, 1)); x = x0 + (rx1 - x0) * t; p = lerp((x, side * h, zb), (x, 0, zr), s); q = lerp((x + 0.6, side * h, zb), (x + 0.6, 0, zr), s)
        rib(p, q, 0.25, 0.01)


def apron():
    """The stone paving round the temple (the photos: a margin of grey slabs, then the hedge)."""
    boxx(GX0 - 2.6, MX1 + 3.0, -MH - 2.6, MH + 2.6, -1.5, 0.14, 'paving')   # (deep: it stands on uneven ground)


def build():
    for o in list(bpy.data.objects):
        if o.name.startswith('TS_') or o.name == NAME: bpy.data.objects.remove(o, do_unlink=True)
    G.clear()
    apron(); top = sanctum(); sukanasa(top); vestibule(); z = hall(); hall_roof(z)
    root = bpy.data.objects.new(NAME, None); bpy.context.scene.collection.objects.link(root)
    root.rotation_euler = (0, 0, math.radians(AXIS_DEG))
    tris = 0
    for mname, (v, f, cl) in G.items():
        me = bpy.data.meshes.new('TS_' + mname); me.from_pydata(v, [], f)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices: ca.data[li].color = cl[poly.index]
        me.validate(); me.update()
        me.materials.append(material(mname))
        ob = bpy.data.objects.new('TS_' + mname, me); bpy.context.scene.collection.objects.link(ob); ob.parent = root
        tris += sum(len(p) - 2 for p in f)
    print('TAMBDI SURLA built:', len(G), 'materials,', tris, 'triangles, top of tower', round(top, 2), 'm')
    return root


def _vc_args():
    """The exporter's switch for vertex colours (its name changed between Blender versions)."""
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if 'export_vertex_color' in props: return {'export_vertex_color': 'ACTIVE'}
    if 'export_colors' in props: return {'export_colors': True}
    return {}


VC = {}


def export(root):
    VC.update(_vc_args())
    out = ROOT / 'web' / 'public' / 'models'; out.mkdir(parents=True, exist_ok=True)
    for o in bpy.data.objects: o.select_set(o == root or o.parent == root)
    bpy.ops.export_scene.gltf(filepath=str(out / f'{NAME}.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, **VC)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / f'{NAME}.blend'), copy=True)
    print('EXPORTED', out / f'{NAME}.glb')


root = build()
if '--export' in sys.argv or globals().get('TS_EXPORT'): export(root)
