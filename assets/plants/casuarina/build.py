"""Casuarina (Casuarina equisetifolia), the tree of the South Goa beach belts (Betalbatim, Colva, Majorda...).

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python assets/plants/casuarina/build.py -- --export
    (or in a live Blender: exec(open(path).read()) with TS_EXPORT = True)

From the user's photos (refs in assets/structures/betalbatim-beach/refs): very tall and thin, 13-18 m; every trunk
bent inland by the sea wind, more towards the top; bare for more than half its height; the crown uneven flat pads
of fine grey-olive needles at different heights, ragged at the edges, with wisps hanging under them.

Writes VARIANTS x 3 detail levels: web/public/models/casuarina_v<k>_l<lod>.glb (lod 2 up close, 1 some way off,
0 far). Painted per vertex (no textures). Leans along +x; the game turns each one to lean inland.
"""
import bpy, bmesh, math, random, sys, pathlib
from mathutils import Vector, noise

HERE = pathlib.Path(__file__).resolve().parent if '__file__' in globals() else pathlib.Path(r'C:\Users\Vedant\AppData\Roaming\Claude\scratch-workspaces\8334cfac-8b25-471b-9b15-5a890fab10fa\06a36cf6-d85a-45f4-9bd3-f88f13d44693\scratch-2026-11-07-9988ed\rakhondar\assets\plants\casuarina')
ROOT = HERE.parent.parent.parent
VARIANTS = 3


def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


BARK = lin('#5a4c42'); BARK2 = lin('#4a3e36')
NEEDLES = [lin('#8a9866'), lin('#95a271'), lin('#7c8a5c')]   # grey-olive, as the photos (not leaf green)


class Mesh:
    """Vertices, faces and a colour per face, gathered for one tree."""
    def __init__(self): self.v, self.f, self.c, self.n = [], [], [], []
    def add(self, verts, faces, col, normals=None):
        """normals: one per vertex (foliage: pointing out from the clump's centre, so it shades soft and round
        instead of showing every facet); None = Blender's own smooth normals (the bark)."""
        o = len(self.v); self.v += verts; self.n += normals or [(0.0, 0.0, 0.0)] * len(verts)
        for fc in faces:
            self.f.append(tuple(i + o for i in fc))
            self.c.append(col(fc, verts) if callable(col) else col)


def tube(m, pts, radii, sides, col):
    """A tube along a list of points (the trunk, a branch), its rings facing along the line."""
    rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a).normalized()
        rings.append([p + (a * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * radii[i] for k in range(sides)])
    verts = [tuple(v) for r in rings for v in r]; faces = []
    for i in range(len(rings) - 1):
        for k in range(sides):
            a0, a1 = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a0, a1, a1 + sides, a0 + sides))
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))   # the top closed
    m.add(verts, faces, lambda fc, vs: BARK if (fc[0] // sides) % 2 else BARK2)


def soft_normal(p, c, r):
    """The normal of a foliage point: away from the clump's centre (squashed, so tops face up), as if it were a ball."""
    d = Vector(((p[0] - c.x) / 1.2, (p[1] - c.y) / 1.2, (p[2] - c.z) / 0.5 + r * 0.25))
    return tuple(d.normalized()) if d.length > 1e-6 else (0.0, 0.0, 1.0)


def pad(m, c, r, lod, rnd, flat=0.42, sub=1, strands=None):
    """A clump of needles: a soft flattened dome, lobed at the edge, with fine strands of needles hanging from its rim
    and underside (the casuarina's drooping branchlets). Shaded as a ball, so it reads soft, not faceted."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    seed = Vector((rnd.random() * 50, rnd.random() * 50, rnd.random() * 50))
    out = []
    for v in bm.verts:
        p = v.co.copy()
        k = 1.0 + 0.32 * noise.noise(p * 1.6 + seed)          # gently lobed, no spikes
        x, y, z = p.x * k * r * 1.2, p.y * k * r * 1.2, p.z * k * r * flat
        if p.z < 0: z *= 0.6 + 0.8 * max(0.0, noise.noise(p * 2.2 + seed * 2) + 0.3)   # an uneven, hanging underside
        out.append((c.x + x, c.y + y, c.z + z))
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    shade = rnd.choice(NEEDLES)
    def col(fc, vs):
        zc = sum(vs[i][2] for i in fc) / len(fc) - c.z
        t = 0.8 + 0.28 * max(-1, min(1, zc / (r * 0.4)))            # lighter on top, darker beneath
        j = 0.94 + 0.12 * rnd.random()
        return [shade[0] * t * j, shade[1] * t * j, shade[2] * t * j]
    m.add(out, faces, col, [soft_normal(q, c, r) for q in out])
    # the strands: thin three-sided spindles hanging from the rim and the underside, a little splayed
    ns = strands if strands is not None else {2: int(15 * r), 1: int(5 * r), 0: 0}[lod]
    for _ in range(ns):
        a = rnd.random() * math.tau; e = 0.55 + 0.5 * rnd.random()           # how far out under the clump
        top = Vector((c.x + math.cos(a) * r * 1.15 * e, c.y + math.sin(a) * r * 1.15 * e, c.z - r * 0.1))
        L = (0.5 + 0.7 * rnd.random()) * (0.7 + 0.5 * r); w = 0.07 + 0.06 * rnd.random()
        tip = top + Vector((math.cos(a) * L * 0.3 + 0.15, math.sin(a) * L * 0.3, -L))
        mid = top.lerp(tip, 0.35)
        ring = [mid + Vector((math.cos(a + q) * w, math.sin(a + q) * w, 0)) for q in (0, 2.094, 4.189)]
        vs = [tuple(top)] + [tuple(v) for v in ring] + [tuple(tip)]
        fs = [(0, 2, 1), (0, 3, 2), (0, 1, 3), (1, 2, 4), (2, 3, 4), (3, 1, 4)]
        dark = [shade[0] * 0.78, shade[1] * 0.78, shade[2] * 0.78]
        m.add(vs, fs, dark, [soft_normal(q, c, r) for q in vs])


def tree(variant, lod):
    """One casuarina. From the photos: a slender trunk bent inland, often forking into two or three leaders at about
    half its height; bare below; the crown an open, see-through oval of many small loose tufts on up-reaching
    branches (not stacked discs), sky showing through it."""
    rnd = random.Random(100 + variant)            # the same tree at every detail level
    H = 13.5 + 4.0 * rnd.random()
    bend = 0.35 + 0.3 * rnd.random()                # how far the wind has bent it
    forks = [1, 2, 3][variant % 3]                  # leaders: one, two or three
    segs = {2: 8, 1: 5, 0: 3}[lod]; sides = {2: 7, 1: 5, 0: 4}[lod]
    m = Mesh()

    def stem(base, length, lean0, bend, side, r0, n):
        """A bent stem from base: its points along it, and their radii."""
        pts, p = [base], base.copy()
        for i in range(1, n + 1):
            t = i / n; lean = lean0 + bend * t ** 1.5
            p = p + Vector((math.sin(lean) * math.cos(side), math.sin(lean) * math.sin(side), math.cos(lean))) * (length / n)
            pts.append(p)
        return pts, [r0 * (1 - 0.8 * i / n) + 0.03 for i in range(n + 1)]

    def at(pts, t):
        f = t * (len(pts) - 1); i = min(len(pts) - 2, int(f)); return pts[i].lerp(pts[i + 1], f - i)

    trunk, radii = stem(Vector((0, 0, 0)), H, 0.1, bend, 0.0, 0.2, segs)
    leaders = [(trunk, 0.0)]
    if forks > 1 and lod:
        tf = 0.48 + 0.1 * rnd.random()
        trunk, radii = stem(Vector((0, 0, 0)), H, 0.1, bend, 0.0, 0.2, segs)
        for k in range(forks - 1):
            side = (1 if k == 0 else -1) * (0.9 + 0.6 * rnd.random())
            lp, lr = stem(at(trunk, tf), H * (1 - tf) * (0.8 + 0.2 * rnd.random()), 0.25 + 0.2 * rnd.random(), bend * 0.7, side, 0.12, max(2, segs // 2))
            tube(m, lp, lr, max(3, sides - 2), None); leaders.append((lp, tf))
    tube(m, trunk, radii, sides, None)

    # the crown: small loose tufts on branches reaching up and out, along the top part of every leader
    rb = random.Random(200 + variant)
    if lod == 0:   # far off: a few big soft tufts make the crown's outline
        for t, dx, dy, r in ((1.0, 0.2, 0.0, 1.9), (0.82, 0.9, 0.7, 1.6), (0.8, -0.3, -0.9, 1.5), (0.66, 0.6, -0.2, 1.4)):
            pad(m, at(trunk, t) + Vector((dx, dy, 0)), r, 0, rb, flat=0.7, sub=0, strands=0)
        return m
    per = {2: 19, 1: 8}[lod] // len(leaders) + {2: 3, 1: 1}[lod]
    for lp, t0 in leaders:
        c0 = max(t0 + 0.05, 0.55) if t0 == 0 else 0.35
        for k in range(per):
            t = c0 + (1 - c0) * rb.random() ** 0.7
            u = (t - c0) / (1 - c0)                      # 0 at the crown's foot, 1 at its top
            a = rb.random() * math.tau; up = 0.35 + 0.55 * rb.random()
            L = (0.7 + 1.6 * rb.random()) * (0.55 + 0.9 * math.sin(math.pi * min(1, u * 0.85 + 0.15)))   # an oval crown
            b0 = at(lp, t)
            b1 = b0 + Vector((math.cos(a) * math.cos(up) * L + 0.25, math.sin(a) * math.cos(up) * L, math.sin(up) * L))
            if L > 1.0: tube(m, [b0, b0.lerp(b1, 0.5) + Vector((0, 0, 0.1)), b1], [0.06, 0.045, 0.03], 4 if lod == 2 else 3, None)
            r = 0.55 + 0.55 * rb.random()
            pad(m, b1, r, lod, rb, flat=0.62, sub=1 if (lod == 2 and r > 0.6) else 0, strands=(int(4 * r) if lod == 2 else 0))
            if lod == 2 and rb.random() < 0.4:            # a second, smaller tuft part-way out
                pad(m, b0.lerp(b1, 0.55) + Vector((0, 0, -0.15)), r * 0.65, lod, rb, flat=0.62, sub=0, strands=2)
        pad(m, lp[-1] + Vector((0.1, 0, 0.1)), 0.7 + 0.3 * rb.random(), lod, rb, flat=0.65, sub=1 if lod == 2 else 0, strands=4 if lod == 2 else 0)
    return m


def to_object(m, name):
    me = bpy.data.meshes.new(name); me.from_pydata(m.v, [], m.f)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly in me.polygons:
        c = m.c[poly.index]
        for li in poly.loop_indices: ca.data[li].color = (c[0], c[1], c[2], 1.0)
    me.validate(); me.shade_smooth()   # soft, like the game's other trees (not faceted)
    me.normals_split_custom_set_from_vertices(m.n)   # the foliage shaded as round clumps (zero = Blender's own, the bark)
    me.update()
    mat = bpy.data.materials.get('casuarina') or bpy.data.materials.new('casuarina'); mat.use_nodes = True
    b = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = next((n for n in mat.node_tree.nodes if n.type == 'VERTEX_COLOR'), None) or mat.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'; mat.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.9
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def build(export=False):
    for o in list(bpy.data.objects):
        if o.name.startswith('CAS_'): bpy.data.objects.remove(o, do_unlink=True)
    out = ROOT / 'web' / 'public' / 'models'
    made = []
    for v in range(VARIANTS):
        for lod in (2, 1, 0):
            m = tree(v, lod)
            ob = to_object(m, f'CAS_v{v}_l{lod}')
            ob.location = (v * 12.0, lod * -14.0, 0)                 # laid out side by side to look at
            made.append((ob, v, lod, len(m.f)))
    print('CASUARINA', [(o.name, n) for o, v, l, n in made])
    if export:
        props = bpy.ops.export_scene.gltf.get_rna_type().properties
        vc = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in props else {}
        for ob, v, lod, n in made:
            loc = ob.location.copy(); ob.location = (0, 0, 0)
            for o in bpy.data.objects: o.select_set(o == ob)
            bpy.ops.export_scene.gltf(filepath=str(out / f'casuarina_v{v}_l{lod}.glb'), export_format='GLB', use_selection=True, export_yup=True, **vc)
            ob.location = loc
        print('EXPORTED casuarina x', len(made))
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)


build('--export' in sys.argv or globals().get('TS_EXPORT', False))
