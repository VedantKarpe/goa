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


def pad(m, c, r, lod, rnd):
    """A clump of needles: a soft flattened dome, lobed at the edge, with fine strands of needles hanging from its rim
    and underside (the casuarina's drooping branchlets). Shaded as a ball, so it reads soft, not faceted."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    seed = Vector((rnd.random() * 50, rnd.random() * 50, rnd.random() * 50))
    out = []
    for v in bm.verts:
        p = v.co.copy()
        k = 1.0 + 0.32 * noise.noise(p * 1.6 + seed)          # gently lobed, no spikes
        x, y, z = p.x * k * r * 1.2, p.y * k * r * 1.2, p.z * k * r * 0.42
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
    ns = {2: int(15 * r), 1: int(5 * r), 0: 0}[lod]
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
    rnd = random.Random(100 + variant)            # the same tree at every detail level
    H = 13.5 + 4.0 * rnd.random()
    bend = 0.4 + 0.3 * rnd.random()                 # how far the wind has bent it (the photos: well over)
    wob = rnd.random() * 6
    segs = {2: 9, 1: 5, 0: 3}[lod]; sides = {2: 7, 1: 5, 0: 4}[lod]
    pts, x, z = [], 0.0, 0.0
    for i in range(segs + 1):
        t = i / segs
        lean = 0.12 + bend * t ** 1.5
        pts.append(Vector((x, 0.25 * math.sin(t * 3 + wob) * t, z)))
        h = H / segs; x += math.sin(lean) * h; z += math.cos(lean) * h
    radii = [0.2 * (1 - 0.8 * i / segs) + 0.03 for i in range(segs + 1)]
    m = Mesh(); tube(m, pts, radii, sides, None)

    def on_trunk(t):
        f = t * segs; i = min(segs - 1, int(f)); r = f - i
        return pts[i].lerp(pts[i + 1], r)

    # branches up the top part, each ending in a pad; uneven heights and sides
    nb = {2: 11, 1: 6, 0: 0}[lod]
    rb = random.Random(200 + variant)
    for k in range(nb):
        t = 0.52 + 0.45 * rb.random()
        a = rb.random() * math.tau; L = 1.4 + 2.4 * rb.random() * (1.15 - t); up = 0.05 + 0.4 * rb.random()
        b0 = on_trunk(t)
        b1 = b0 + Vector((math.cos(a) * math.cos(up) * L + 0.35, math.sin(a) * math.cos(up) * L, math.sin(up) * L))
        mid = b0.lerp(b1, 0.5) + Vector((0, 0, 0.15))
        tube(m, [b0, mid, b1], [0.07, 0.05, 0.03], 4 if lod == 2 else 3, None)
        pad(m, b1, 0.8 + 0.8 * rb.random(), lod, rb)
    # the crown's top pad; far off, two big pads stand for the whole crown
    top = pts[-1]
    if lod == 0:
        pad(m, top + Vector((0.2, 0, -0.2)), 2.3, lod, rb)
        pad(m, on_trunk(0.75) + Vector((0.6, 0.3, 0)), 2.1, lod, rb)
    else:
        pad(m, top + Vector((0.2, 0, 0.1)), 1.4 + 0.5 * rb.random(), lod, rb)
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
