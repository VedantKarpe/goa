"""Fort Aguada, the lower fort at Sinquerim: the round bastion in the sea, its causeway and the long shore walls.

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python tools/blender_aguadalower.py

writes web/public/models/aguadalower.glb.   Metres: x east, y north, z up. x = y = 0 is 15.4985139, 73.7663641 (the round
bastion's map point); z = 0 is SEA LEVEL, not the ground.

Where the sizes come from
  plan      OpenStreetMap way 156595303 (place-book/outlines/aguada-lower.json), used as it is. Its 14 points round the
            bastion lie on a circle of 12.1 m about (-1.7, -1.5), to 0.4 m: that circle is used.
  heights   cameras fitted to the user's photographs 1, 2 and 10 together (1 to 2 pixels off): above the water, the
            bastion's rim 6.6 m, the causeway's walls 5.7 (west) and 6.9 (east), the wall at the inner bend 6.5, at the west
            corner 8.0, the end bastion about 11. The tide in the pictures is not known: all may be a metre out.
            (Guide books say 'walls 5 m high'. No survey was found.)
  batter    the rim is 8% narrower than the foot, photographs 9 and 10.
  the pit   its floor from the shadow in photograph 2: 4 m under the rim.
Guessed: wall thickness of the parapets, the steps and ramp inside the bastion (half ruined and in shade in the pictures),
the landward faces, the east wall beyond x = 60 (its walk climbs to stay on the game's ground).
"""
import bpy, math, pathlib, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = pathlib.Path(__file__).resolve().parent.parent
random.seed(11)
L1, L2, L3, L4 = '#6c3e29', '#643825', '#73442d', '#5b3120'          # laterite, four close tones
WET, WET2 = '#41271a', '#4b2c1d'                                     # and where the sea and the damp reach
TOP, WALK, EARTH, DARK = '#87502f', '#b4642f', '#bd6d35', '#231710'  # wall tops, the red walk, the pit's floor, openings
DEEP = -4.
parts = {}


def add(col, verts, faces, want):
    """Faces turned to look along `want` (one direction, or one a face)."""
    V, F = parts.setdefault(col, ([], [])); q = [Vector(v) for v in verts]
    for k, f in enumerate(faces):
        nrm = Vector((0, 0, 0)); c = sum((q[i] for i in f), Vector((0, 0, 0))) / len(f)
        for i in range(len(f)): nrm += (q[f[i - 1]] - c).cross(q[f[i]] - c)
        way = f if nrm.dot(Vector(want[k] if isinstance(want, list) else want)) >= 0 else f[::-1]
        n = len(V); V.extend(verts[i] for i in way); F.append(tuple(range(n, n + len(way))))


def stone(z):
    if z < .7: return WET
    if z < 1.7: return random.choice((WET2, WET2, L4, WET))
    return random.choice((L1, L1, L2, L2, L3, L4))


def courses(b0, b1, t0, t1, want, row=.95, run=(2.4, 5.2), tone=stone, n=None):
    """A wall face from its foot b0-b1 to its top t0-t1, laid in courses of close tones."""
    b0, b1, t0, t1 = map(Vector, (b0, b1, t0, t1)); n = n or max(1, round((t0.z + t1.z - b0.z - b1.z) / 2 / row)); L = (b1 - b0).length
    for j in range(n):
        v0, v1 = j / n, (j + 1) / n; a = 0.
        while a < 1 - 1e-6:
            e = a + random.uniform(*run) / max(L, .01); e = 1. if e > 1 - 1.2 / max(L, .01) else e
            p = [b0.lerp(b1, u).lerp(t0.lerp(t1, u), v) for u, v in ((a, v0), (e, v0), (e, v1), (a, v1))]
            add(tone(sum(q.z for q in p) / 4), [tuple(q) for q in p], [(0, 1, 2, 3)], want); a = e


def flat(col, loop, up=1): add(col, loop, tessellate_polygon([[Vector((p[0], p[1], 0)) for p in loop]]), (0, 0, up))
def quad(col, a, b, c, d, want): add(col, [tuple(a), tuple(b), tuple(c), tuple(d)], [(0, 1, 2, 3)], want)


CX, CY, R0 = -1.7, -1.5, 12.1                         # the round bastion's middle and foot
# ============ the causeway, the shore walls and the end bastion: one platform on the map's outline ============
# point, walk height, and the parapet over the walk on the edge that starts there (going round with the land... clockwise from the bastion)
W0, WJ = 5.5, 6.4
pts = [  # x, y, walk, parapet on the edge to the next point
    (7.45, -5.55, W0, .35), (13.4, -12.8, 5.7, .35), (24.4, -25.3, 6., .35), (34.9, -36.5, WJ, .35), (39.4, -39.7, WJ, .35),
    (50.8, -36.2, 6.4, .35), (86., -26.1, 6.5, .35), (121.3, -16., 6.7, .35), (152., -7.2, 7.4, .35), (182.8, 1.6, 9., .35),
    (192.1, -6.9, 9., .3), (147.1, -18., 7.4, .3), (101., -29.3, 6.5, .3), (72., -37.7, 6.4, .3), (44.3, -45.7, WJ, .3),
    (36.7, -49.3, WJ, 1.3), (29.4, -58.7, 6.3, 1.4), (9.5, -82.3, 6.2, 1.4), (-1.5, -95.3, 6.1, 1.4), (-10., -103.2, 6.1, 1.4), (-18.3, -106.8, 6.1, 1.4), (-26., -105.6, 6.1, 1.5), (-71., -92., 6.6, 1.5),
    (-116.8, -78.2, 7.3, .9), (-138.3, -93.8, 8.4, .9), (-146.9, -100., 9.3, .9), (-144.4, -104.2, 9.6, .9), (-155.9, -112.2, 9.7, .9), (-161.4, -110.7, 9.7, .9), (-164.9, -106.4, 9.7, .9), (-167.5, -102.7, 9.7, .9),
    (-163.9, -95.6, 9.7, .9), (-159.8, -92.8, 9.7, .9), (-156.3, -91.2, 9.6, .9), (-150., -96.4, 9.3, .7), (-133., -84.2, 8.3, .7), (-116.7, -72.5, 7.3, .65), (-107.5, -77.6, 7.2, .6), (-66., -89.3, 6.6, .5), (-25.9, -100.7, 6.1, .5),
    (-20.3, -100.8, 6.1, .5), (-13.5, -98.9, 6.1, .5), (-1.7, -87.3, 6.15, .5), (18.7, -62., 6.3, .5), (31.5, -44.7, WJ, .8), (30.3, -40.4, 6.35, 1.2), (16.9, -26.2, 6., 1.2), (1.75, -11.05, W0, 1.2)]
NP = len(pts); Q = [Vector((p[0], p[1])) for p in pts]; cw = sum(Q[i - 1].cross(Q[i]) for i in range(NP)) < 0
def inset(d):
    """The outline moved in by d, its corners mitred."""
    out = []
    for i in range(NP):
        a, b = (Q[i] - Q[i - 1]).normalized(), (Q[(i + 1) % NP] - Q[i]).normalized(); na, nb = ((Vector((e.y, -e.x)) if cw else Vector((-e.y, e.x))) for e in (a, b))
        m = na + nb; out.append(Q[i] + m * (d / max(.55, 1 + na.dot(nb))))
    return out
BAT, TH = .75, .75
foot, top, inn = inset(-.4), inset(BAT), inset(BAT + TH)     # at -4 m the battered face is a little outside the map's line
# ============ the round bastion ============
RIM, RING, PIT = 6.7, 5.5, 2.8                       # the parapet's top, the ring walk, the sunken floor
RT, PW, RI = 11.1, 10.2, 8.2                         # radii: rim outside, parapet inside, the pit
to = lambda q: math.atan2(q.y - CY, q.x - CX)
GAP0, GAP1, RAMP = to(inn[-1]), to(inn[0]), math.radians(-108)      # the way in from the causeway; the ramp's top
P = lambda r, a, z: (CX + r * math.cos(a), CY + r * math.sin(a), z)
D = lambda a, s=1, z=0: (s * math.cos(a), s * math.sin(a), z)
rad = lambda z: R0 + (RT - R0) * z / RIM             # the battered face
N = 48
def sill(a):                                          # how far out the causeway's walk ends, looking along a
    p, q, d = inn[0] - Vector((CX, CY)), inn[-1] - inn[0], Vector((math.cos(a), math.sin(a))); return p.cross(q) / d.cross(q)
A = [GAP1 + (2 * math.pi + GAP0 - GAP1) * k / 42 for k in range(43)] + [GAP0 + (GAP1 - GAP0) * k / 6 for k in range(1, 6)]
def pit_top(a):                                       # the ring walk; on the south-west it is a ramp down into the pit
    a = (a - GAP1) % (2 * math.pi) + GAP1; r0 = RAMP + 2 * math.pi; r1 = GAP0 + 2 * math.pi - .1
    return RING if a <= r0 else max(PIT, RING + (PIT - RING) * (a - r0) / (r1 - r0))
rows = [DEEP, -.6, .1, .8, 1.5, 2.2, 2.9, 3.6, 4.3, 5., 5.65, 5.87, RIM]
for k in range(N):
    a, b = A[k], A[(k + 1) % N]; b = b if b > a else b + 2 * math.pi; m = (a + b) / 2; way_in = k >= 42; d = D(m)
    for j in range(len(rows) - 1):
        z0, z1 = rows[j], rows[j + 1]
        if j == 10 and way_in: continue
        if j == 10:                                   # the string course
            r0, r1 = rad(z0) + .14, rad(z1) + .14
            add(TOP, [P(r0, a, z0), P(r0, b, z0), P(r1, b, z1), P(r1, a, z1), P(rad(z0), a, z0), P(rad(z0), b, z0), P(rad(z1), b, z1), P(rad(z1), a, z1)], [(0, 1, 2, 3), (0, 1, 5, 4), (3, 2, 6, 7)], [d, (0, 0, -1), (0, 0, 1)])
        elif not (way_in and z0 >= 5): add(stone((z0 + z1) / 2), [P(rad(z0), a, z0), P(rad(z0), b, z0), P(rad(z1), b, z1), P(rad(z1), a, z1)], [(0, 1, 2, 3)], d)
    if way_in:                                        # the landing at the causeway's end
        quad(WALK, P(RI, a, RING), P(RI, b, RING), P(sill(b), b, RING), P(sill(a), a, RING), (0, 0, 1)); courses(P(RI, a, PIT), P(RI, b, PIT), P(RI, a, RING), P(RI, b, RING), D(m, -1), n=3); continue
    ha, hb = pit_top(a), pit_top(b)
    quad(TOP, P(PW, a, RIM), P(PW, b, RIM), P(RT, b, RIM), P(RT, a, RIM), (0, 0, 1))
    for q in range(3 if min(ha, hb) < RING - .3 else 2):
        n = 3 if min(ha, hb) < RING - .3 else 2; f = lambda h: h + (RIM - h) * q / n; g = lambda h: h + (RIM - h) * (q + 1) / n
        quad(random.choice((L1, L2, L4)), P(PW, a, f(ha)), P(PW, b, f(hb)), P(PW, b, g(hb)), P(PW, a, g(ha)), D(m, -1))
    quad(WALK, P(RI, a, ha), P(RI, b, hb), P(PW, b, hb), P(PW, a, ha), (0, 0, 1))
    if max(ha, hb) > PIT + .05:
        for q in range(3): f = lambda h, q: PIT + (h - PIT) * q / 3; quad(random.choice((L1, L2, L4, WET2)), P(RI, a, f(ha, q)), P(RI, b, f(hb, q)), P(RI, b, f(hb, q + 1)), P(RI, a, f(ha, q + 1)), D(m, -1))
for a, s in ((GAP0, 1), (GAP1, -1)):                  # the parapet's two ends, beside the way in
    quad(L2, P(PW, a, PIT if s > 0 else RING), P(RT + .1, a, PIT if s > 0 else RING), P(RT, a, RIM), P(PW, a, RIM), D(a + s * math.pi / 2))
quad(L4, P(RI, GAP0, PIT), P(PW, GAP0, PIT), P(PW, GAP0, RING), P(RI, GAP0, RING), D(GAP0 - math.pi / 2))     # the landing's side, at the ramp's foot
flat(EARTH, [P(RI, a, PIT) for a in A])
# steps from the landing down to the floor
a = math.radians(-40); t = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-t.y, t.x, 0)); c = Vector((CX, CY, 0)); n = 9; dh = (RING - PIT) / n
for k in range(n - 1):
    z = RING - (k + 1) * dh; r1, r0 = RI + .12 - k * .38, RI + .12 - (k + 1) * .38
    p = [c + t * r1 - s * 1.35, c + t * r1 + s * 1.35, c + t * r0 + s * 1.35, c + t * r0 - s * 1.35]; up = lambda q, h: (q.x, q.y, h)
    quad(TOP, *[up(q, z) for q in p], (0, 0, 1)); quad(L2, up(p[3], PIT), up(p[2], PIT), up(p[2], z), up(p[3], z), -t)
    quad(L4, up(p[0], PIT), up(p[3], PIT), up(p[3], z), up(p[0], z), -s); quad(L4, up(p[1], PIT), up(p[2], PIT), up(p[2], z), up(p[1], z), s)
# the small arched doorway in the pit's east wall (photograph 2)
a = math.radians(-12); t = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-t.y, t.x, 0)); q = c + t * (RI - .12)
arch = [(-.65, 0), (.65, 0)] + [(.65 * math.cos(k / 6 * math.pi), 1.35 + .65 * math.sin(k / 6 * math.pi)) for k in range(7)]
add(DARK, [tuple(q + s * u + Vector((0, 0, PIT + h + .02))) for u, h in arch], [tuple(range(len(arch)))], -t)

for i in range(NP - 1):                              # (the last edge is the way into the bastion)
    j = i + 1; e = Q[j] - Q[i]; o = Vector((-e.y, e.x, 0)) if cw else Vector((e.y, -e.x, 0)); hi, hj, p = pts[i][2], pts[j][2], pts[i][3]; ti, tj = hi + p, hj + p
    courses((*foot[i], DEEP), (*foot[j], DEEP), (*top[i], hi), (*top[j], hj), o, n=10)
    if p > .8: courses((*top[i], hi), (*top[j], hj), (*top[i], ti), (*top[j], tj), o, n=1)
    else: courses((*top[i], hi), (*top[j], hj), (*top[i], ti), (*top[j], tj), o, n=1, run=(5, 9))
    quad(TOP, (*top[i], ti), (*top[j], tj), (*inn[j], tj), (*inn[i], ti), (0, 0, 1))
    if p > .8: courses((*inn[i], hi), (*inn[j], hj), (*inn[i], ti), (*inn[j], tj), -o, n=1)
    else: quad(L1, (*inn[i], hi), (*inn[j], hj), (*inn[j], tj), (*inn[i], ti), -o)
    for q, w, t2, s in ((i, i - 1, ti, -1), (j, j, tj, 1)):  # where the parapet steps up or down, or ends
        lo = pts[q][2] + (pts[w][3] if 0 <= w < NP - 1 else 0)
        if t2 > lo + .02: quad(L2, (*top[q], lo), (*inn[q], lo), (*inn[q], t2), (*top[q], t2), e.normalized().to_3d() * s)
# the walk, in cross strips so that it follows its slopes
flat_loop = [(*inn[i], pts[i][2]) for i in range(NP)]
flat(WALK, flat_loop)
# the piece of parapet still standing at full height on the causeway's east side (photographs 2 and 10)
a, b = top[1], top[2]; e = (b - a).normalized(); nn = (inn[1] - top[1]).normalized(); u0, u1 = (a + e * 4.), (a + e * 9.); z = 6.05
q = [u0, u1, u1 + nn * TH, u0 + nn * TH]; hs = [z + 1.15, z + 1.3, z + 1.3, z + 1.15]; lo, hi = [(*v, z) for v in q], [(*v, h) for v, h in zip(q, hs)]
add(L1, lo + hi, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], [(-nn).to_3d(), e.to_3d(), nn.to_3d(), (-e).to_3d()]); add(TOP, hi, [(0, 1, 2, 3)], (0, 0, 1))
# merlons on the end bastion, seen in photograph 10 as a row of notches
for i in range(28, 35):
    a, b = top[i], top[i + 1]; L = (b - a).length; e = (b - a) / L; m = max(1, int(L / 2.6)); nn = (Vector((e.y, -e.x)) if cw else Vector((-e.y, e.x)))
    for k in range(m):
        u = (k + .5) / m * L; z = pts[i][2] + pts[i][3]; q = [a + e * (u - .65), a + e * (u + .65), a + e * (u + .65) + nn * TH, a + e * (u - .65) + nn * TH]
        lo, hi = [(*v, z) for v in q], [(*v, z + .55) for v in q]
        add(L3, lo + hi, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], [(-nn).to_3d(), e.to_3d(), nn.to_3d(), (-e).to_3d()]); add(TOP, hi, [(0, 1, 2, 3)], (0, 0, 1))

# ============ one mesh for each colour, out as a .glb ============
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def lin(h): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c], 1)
tris = 0; zs = []
for col, (vs, fs) in parts.items():
    ids = {}; vs2 = []; f2 = []                      # corners shared: a much smaller file
    for f in fs:
        g = []
        for i in f:
            k = tuple(round(x, 3) for x in vs[i])
            if k not in ids: ids[k] = len(vs2); vs2.append(k)
            if ids[k] not in g: g.append(ids[k])
        if len(g) > 2: f2.append(g)
    me = bpy.data.meshes.new(col); me.from_pydata(vs2, [], f2); me.update(); tris += sum(len(f) - 2 for f in f2); zs += [v[2] for v in vs2]
    m = bpy.data.materials.new(col); m.use_nodes = True; b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = .9; m.use_backface_culling = True
    me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new(col, me))
out = ROOT / 'web' / 'public' / 'models' / 'aguadalower.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_normals=False)
print('AGUADA LOWER', tris, 'triangles', out.stat().st_size // 1024, 'KB, z', min(zs), 'to', max(zs))
