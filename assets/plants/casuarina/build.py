"""Casuarina (Casuarina equisetifolia), the tree of the South Goa beach belts (Betalbatim, Colva, Majorda...).

    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python assets/plants/casuarina/build.py -- --export
    (or in a live Blender: exec(open(path).read()) with TS_EXPORT = True)

One tree, used for every casuarina in the game (the game turns, sizes, tints and leans each copy, so the belt doesn't
repeat). From the user's photos (Dec 2026; the beach refs in assets/structures/betalbatim-beach/refs, and a close
view inside a belt): a tall, nearly straight trunk, pale grey-brown with peeling bark, bare for half its height; long
thin branches angled up and out from the top half; from them soft drooping curtains of fine bright needles, which
run together into one canopy overhead.

Writes 3 detail levels: web/public/models/casuarina_v0_l<lod>.glb (lod 2 up close, 1 some way off, 0 far). The wood is
painted per vertex. The needles are cards cut out of needles.png (run needles.py first), exported without the image:
the game loads it once as models/casuarina_needles.webp. Leans a little along +x; the game turns each one inland.
"""
import bpy, bmesh, math, random, sys, pathlib
from mathutils import Vector, noise

HERE = pathlib.Path(__file__).resolve().parent if '__file__' in globals() else pathlib.Path(r'C:\Users\Vedant\AppData\Roaming\Claude\scratch-workspaces\8334cfac-8b25-471b-9b15-5a890fab10fa\06a36cf6-d85a-45f4-9bd3-f88f13d44693\scratch-2026-11-07-9988ed\rakhondar\assets\plants\casuarina')
ROOT = HERE.parent.parent.parent
VARIANTS = 1


def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


BARK = lin('#aaa294'); BARK2 = lin('#a09888')     # pale grey-brown, peeling
NEEDLES = [lin('#6f9846'), lin('#7ea552'), lin('#638a3e')]   # the fine needles: a fresh, slightly yellow green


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


class Cards:
    """The needle cards: flat panels with the needle texture (needles.png), cut out where it is clear. Each card is two-
    sided (its faces twice, back to back, with the same normals, so both sides light alike)."""
    def __init__(self): self.v, self.uv, self.c, self.n, self.f = [], [], [], [], []

    def quad(self, tl, tr, h, u0, u1, nrm, shade, flare):
        """A card hanging from the line tl-tr, h deep; its bottom pushed out by flare (a vector)."""
        up = Vector((0, 0, 0.12 * h)); tl = tl + up; tr = tr + up          # the top of the image (sprigs) stands over the branch
        bl = tl + Vector((0, 0, -h * 1.12)) + flare; br = tr + Vector((0, 0, -h * 1.12)) + flare
        o = len(self.v)
        for p, uv, k in ((tl, (u0, 1), 1.08), (tr, (u1, 1), 1.08), (br, (u1, 0), 0.7), (bl, (u0, 0), 0.7)):   # lit on top, darker below
            self.v.append(tuple(p)); self.uv.append(uv); self.n.append(tuple(nrm)); self.c.append([shade[0] * k, shade[1] * k, shade[2] * k])
        self.f += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 1, o)]


def tree(variant, lod):
    """The casuarina: a tall trunk, nearly straight, leaning a little; long thin branches from its top half, angled up
    and out and arching over at the ends; from each, needle cards hanging like a curtain, and a few at the top.
    Returns the wood (painted) and the cards (textured)."""
    rnd = random.Random(100 + variant)
    H = 15.0
    segs = {2: 8, 1: 5, 0: 3}[lod]; sides = {2: 8, 1: 5, 0: 4}[lod]
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append(Vector((0.9 * t ** 1.6 + 0.12 * math.sin(t * 5.0), 0.15 * math.sin(t * 3.7 + 1.0) * t, H * t)))
    radii = [0.26 * (1 - 0.75 * i / segs) + 0.03 for i in range(segs + 1)]
    m = Mesh(); tube(m, pts, radii, sides, None); cards = Cards()

    def at(t):
        f = t * segs; i = min(segs - 1, int(f)); return pts[i].lerp(pts[i + 1], f - i)

    def hang(b0, b1, tip, rb, n_cards):
        """Cards hanging from a branch: one along it, and crossing ones, so it looks full from every side."""
        mid = b0.lerp(tip, 0.55); axis = Vector((mid.x - at(0.75).x, mid.y - at(0.75).y, 0))
        out_ = axis.normalized() if axis.length > 1e-3 else Vector((1, 0, 0))
        nrm = (out_ * 0.8 + Vector((0, 0, 0.6))).normalized()
        shade = rb.choice(NEEDLES); j = 0.92 + 0.16 * rb.random(); shade = [c * j for c in shade]
        h = 1.6 + 1.0 * rb.random()
        a = b0.lerp(b1, 0.15)   # hung from the branch as it bends: up to its high point, then over to the tip
        cards.quad(a, b1, h, 0, 1, nrm, shade, out_ * 0.3); cards.quad(b1, tip, h * 1.1, 1, 0, nrm, shade, out_ * 0.45)   # (each card one whole rounded tuft)
        d = tip - a; across = Vector((-d.y, d.x, 0)).normalized() * (d.length * 0.45)
        for k in range(1, n_cards):
            c = a.lerp(tip, 0.35 + 0.4 * k / n_cards) + Vector((0, 0, 0.15))
            f = k % 2; cards.quad(c - across, c + across, h * 0.85, f, 1 - f, nrm, shade, out_ * 0.3)

    rb = random.Random(300 + variant)
    nb = {2: 22, 1: 18, 0: 11}[lod]   # (further off, as many branches: the crown stays full; the far ones have no wood)
    for k in range(nb):
        t = 0.5 + 0.48 * (k + rb.random() * 0.8) / nb          # up the top half, spaced
        a = k * 2.39996 + rb.random() * 0.6                     # round the trunk (golden angle)
        up = 0.3 + 0.4 * rb.random()                            # angled up and out
        L = (2.6 + 2.0 * rb.random()) * (1.3 - 0.65 * (t - 0.5) / 0.5)
        b0 = at(t)
        b1 = b0 + Vector((math.cos(a) * math.cos(up), math.sin(a) * math.cos(up), math.sin(up))) * L
        tip = b1 + Vector((math.cos(a) * 0.6, math.sin(a) * 0.6, -0.5))     # the end arching over
        if lod: tube(m, [b0, b0.lerp(b1, 0.25), b0.lerp(b1, 0.5)], [0.08, 0.06, 0.035], 4 if lod == 2 else 3, None)   # only the inner part shows: further out it is lost in the needles
        hang(b0, b1, tip, rb, {2: 3, 1: 2, 0: 2}[lod])
    top = pts[-1]
    for k in range(3):                                           # the leader's own tuft: cards in a star
        a = k * math.pi / 3; d = Vector((math.cos(a), math.sin(a), 0)) * 1.1
        cards.quad(top - d + Vector((0.2, 0, 0.9)), top + d + Vector((0.2, 0, 0.9)), 2.2, 0, 1, (0, 0, 1), NEEDLES[1], Vector((0, 0, 0)))
    return m, cards


def wood_object(m, name):
    me = bpy.data.meshes.new(name); me.from_pydata(m.v, [], m.f)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly in me.polygons:
        c = m.c[poly.index]
        for li in poly.loop_indices: ca.data[li].color = (c[0], c[1], c[2], 1.0)
    me.validate(); me.shade_smooth(); me.update()
    mat = bpy.data.materials.get('casuarina') or bpy.data.materials.new('casuarina'); mat.use_nodes = True
    b = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = next((n for n in mat.node_tree.nodes if n.type == 'VERTEX_COLOR'), None) or mat.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'; mat.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.9
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def card_object(cd, name):
    me = bpy.data.meshes.new(name); me.from_pydata(cd.v, [], cd.f)
    uv = me.uv_layers.new(name='UV'); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index; uv.data[li].uv = cd.uv[vi]; c = cd.c[vi]
            ca.data[li].color = (c[0], c[1], c[2], 1.0)
    me.validate(); me.shade_smooth(); me.normals_split_custom_set_from_vertices(cd.n); me.update()
    mat = bpy.data.materials.get('casuarina_needles')
    if not mat:
        mat = bpy.data.materials.new('casuarina_needles'); mat.use_nodes = True
        nt = mat.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(HERE / 'needles.png'), check_existing=True)
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mul.inputs[6]); nt.links.new(vc.outputs['Color'], mul.inputs[7])
        nt.links.new(mul.outputs[2], b.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
        b.inputs['Roughness'].default_value = 0.9
        try: mat.surface_render_method = 'DITHERED'
        except Exception: pass
    mat.node_tree.nodes['Image Texture'].image.reload()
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
            m, cd = tree(v, lod)
            ob = wood_object(m, f'CAS_v{v}_l{lod}'); oc = card_object(cd, f'CAS_v{v}_l{lod}_needles'); oc.parent = ob
            ob.location = (v * 12.0, lod * -14.0, 0)                 # laid out side by side to look at
            made.append((ob, v, lod, len(m.f) + len(cd.f)))
    print('CASUARINA', [(o.name, n) for o, v, l, n in made])
    if export:
        props = bpy.ops.export_scene.gltf.get_rna_type().properties
        vc = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in props else {}
        for ob, v, lod, n in made:
            loc = ob.location.copy(); ob.location = (0, 0, 0)
            for o in bpy.data.objects: o.select_set(o == ob or o.parent == ob)
            bpy.ops.export_scene.gltf(filepath=str(out / f'casuarina_v{v}_l{lod}.glb'), export_format='GLB', use_selection=True, export_yup=True, export_image_format='NONE', export_texcoords=True, **vc)   # (the needle texture ships once, as models/casuarina_needles.webp)
            ob.location = loc
        print('EXPORTED casuarina x', len(made))
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)


build('--export' in sys.argv or globals().get('TS_EXPORT', False))
