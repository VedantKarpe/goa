"""Coconut palm (Cocos nucifera), the tree of Goa: in every village, along every road, over every beach.

    python assets/plants/coconut/fronds.py
    "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --python assets/plants/coconut/build.py -- --export

One palm, used for every coconut palm in the game (the game turns, sizes and tints each copy, so no two stand alike).
What a Goan coconut palm looks like: a slender grey trunk 12-18 m tall, ringed with leaf scars, swollen a little at the
foot, leaning and curving up towards the light; at the top a round crown of 20-30 long arching fronds, the young ones
standing up, the old ones drooping, one or two dead and brown hanging against the trunk; the leaflets hang from each
side of a frond's midrib in a shallow V, so a frond seen end-on is a roof; a bunch of green and yellow coconuts under
the crown.

Writes 3 detail levels: web/public/models/coconut_v0_l<lod>.glb (lod 2 up close, 1 some way off, 0 far). The trunk and
nuts are painted per vertex. The fronds are cards cut out of fronds.png (run fronds.py first), exported without the
image: the game loads it once as models/coconut_fronds.webp. Leans along +x.
"""
import bpy, math, random, sys, pathlib
from mathutils import Vector

HERE = pathlib.Path(__file__).resolve().parent if '__file__' in globals() else pathlib.Path(r'C:\Users\Vedant\AppData\Roaming\Claude\scratch-workspaces\8334cfac-8b25-471b-9b15-5a890fab10fa\06a36cf6-d85a-45f4-9bd3-f88f13d44693\scratch-2026-11-07-9988ed\rakhondar\assets\plants\coconut')
ROOT = HERE.parent.parent.parent


def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


BARK = lin('#8e877c'); BARK2 = lin('#7d766b'); SHAFT = lin('#6f6650')     # grey trunk, its rings; the crown's base browner
GREEN = [lin('#4c7026'), lin('#587d2c'), lin('#446524')]                     # the fronds: a deep, slightly yellow green
YOUNG = lin('#7d9036')                                                       # new fronds, paler
DEAD = lin('#8c6c3c')                                                        # the dead ones, brown
NUTS = [lin('#6f7d2a'), lin('#7d8a2e'), lin('#b88a30')]                      # green coconuts, and a ripe yellow one


class Mesh:
    """Vertices, faces and a colour per face, gathered for one palm."""
    def __init__(self): self.v, self.f, self.c = [], [], []
    def add(self, verts, faces, col):
        o = len(self.v); self.v += verts
        for fc in faces:
            self.f.append(tuple(i + o for i in fc)); self.c.append(col(fc) if callable(col) else col)


def tube(m, pts, radii, sides, col):
    """A tube along a list of points, its rings facing along the line; col(ring) gives each ring band's colour."""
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
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))
    m.add(verts, faces, lambda fc: col(min(len(rings) - 2, fc[0] // sides)))


def ball(m, c, r, col, sub):
    """A coconut: a squashed ball (an octahedron, refined `sub` times)."""
    v = [Vector(p) for p in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
    f = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
    for _ in range(sub):
        nf = []; cache = {}
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: cache[k] = len(v); v.append((v[a] + v[b]).normalized())
            return cache[k]
        for a, b, cc in f:
            ab, bc, ca = mid(a, b), mid(b, cc), mid(cc, a); nf += [(a, ab, ca), (ab, b, bc), (ca, bc, cc), (ab, bc, ca)]
        f = nf
    m.add([tuple(c + Vector((p.x * r, p.y * r, p.z * r * 1.15))) for p in v], f, col)


class Cards:
    """The frond cards: strips along each frond's midrib, cut out of the frond texture. Two-sided (each face twice, back
    to back, with the same normals, so both sides light alike)."""
    def __init__(self): self.v, self.uv, self.c, self.n, self.f = [], [], [], [], []

    def strip(self, rib, edge, us, nrms, col):
        """A strip from the midrib points to the outer edge points; u along the frond, v 1 at the midrib, 0 outside."""
        o = len(self.v)
        for p, q, u, nr in zip(rib, edge, us, nrms):
            self.v += [tuple(p), tuple(q)]; self.uv += [(u, 1.0), (u, 0.0)]; self.n += [tuple(nr), tuple(nr)]
            self.c += [[x * 1.06 for x in col], [x * 0.78 for x in col]]          # lit along the rib, darker at the leaflet tips
        for i in range(len(rib) - 1):
            a, b, c, d = o + 2 * i, o + 2 * i + 2, o + 2 * i + 3, o + 2 * i + 1
            self.f += [(a, b, c, d), (d, c, b, a)]


def palm(lod):
    """The palm: returns the wood (trunk and nuts, painted) and the frond cards (textured)."""
    rnd = random.Random(7)
    H = 13.0
    segs = {2: 22, 1: 10, 0: 5}[lod]; sides = {2: 9, 1: 6, 0: 4}[lod]
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append(Vector((1.9 * t ** 1.5 - 0.5 * t ** 3, 0.12 * math.sin(t * 4.0), H * t)))   # leaning out, then curving up to the light
    radii = []
    for i in range(segs + 1):
        t = i / segs
        radii.append(0.21 + 0.06 * (1 - t) + 0.12 * max(0, 1 - t * 9) ** 2 + (0.03 if t > 0.94 else 0))   # swollen foot, slender, the crown shaft a little thicker
    ringed = lambda r: SHAFT if r >= segs - 1 else (BARK if r % 2 else BARK2)
    m = Mesh(); tube(m, pts, radii, sides, ringed); cards = Cards()
    top = pts[-1]; trunk_dir = (pts[-1] - pts[-2]).normalized()

    nf = {2: 34, 1: 22, 0: 14}[lod]; ns = {2: 8, 1: 4, 0: 3}[lod]
    for k in range(nf):
        a = k * 2.39996 + rnd.random() * 0.3                    # round the crown (golden angle)
        age = k / (nf - 1)                                       # 0 the newest (up), 1 the oldest (drooping)
        dead = lod and k >= nf - (2 if lod == 2 else 1)
        e0 = math.radians(62 - 85 * age ** 0.9 + rnd.uniform(-6, 6)) if not dead else math.radians(-55 - 15 * rnd.random())
        L = (5.2 + 0.8 * rnd.random()) * (0.75 if age < 0.12 else 1.0)
        bend = math.radians(55 + 25 * age) if not dead else math.radians(15)   # how far the tip drops below its start
        out = Vector((math.cos(a), math.sin(a), 0))
        base = top + out * 0.25 + Vector((0, 0, -0.2 - 0.6 * age))
        rib, tang = [], []
        p = base.copy()
        for i in range(ns + 1):
            t = i / ns
            e = e0 - bend * t ** 1.4
            d = (out * math.cos(e) + Vector((0, 0, math.sin(e)))).normalized()
            if i: p = p + d * (L / ns)
            rib.append(p.copy()); tang.append(d)
        side = Vector((-math.sin(a), math.cos(a), 0))           # across the frond
        col = DEAD if dead else (YOUNG if age < 0.12 else [c * (0.92 + 0.16 * rnd.random()) for c in rnd.choice(GREEN)])
        us = [i / ns for i in range(ns + 1)]
        reach = 1.35 if not dead else 0.6                         # (the dead ones hang folded, narrow)
        v_ang = math.radians(32 if not dead else 70)              # the leaflets hang below the rib: a shallow V
        for sgn in (1, -1):
            edge, nrms = [], []
            for p_, d in zip(rib, tang):
                up = side.cross(d).normalized()
                if up.z < 0: up = -up
                w = reach * (0.35 + 0.65 * min(1, (us[len(edge)] - 0.08) / 0.25)) if us[len(edge)] > 0.08 else 0.25   # narrow over the bare stalk
                edge.append(p_ + (side * sgn * math.cos(v_ang) - up * math.sin(v_ang)) * w)
                nrms.append((up * 0.6 + out * 0.5 + side * sgn * 0.2).normalized())   # shaded as a roof over the crown, not edge-on
            cards.strip(rib, edge, us, nrms, col)
    # the coconuts, in a bunch under the crown
    if lod:
        for k in range({2: 9, 1: 5}[lod]):
            a = k * 2.39996; r = 0.32 + 0.12 * (k % 3)
            c = top + Vector((math.cos(a) * r, math.sin(a) * r, -0.55 - 0.18 * (k % 4)))
            ball(m, c, 0.15, NUTS[2] if k % 4 == 3 else NUTS[k % 2], 1 if lod == 2 else 0)
    return m, cards


def wood_object(m, name):
    me = bpy.data.meshes.new(name); me.from_pydata(m.v, [], m.f)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly in me.polygons:
        c = m.c[poly.index]
        for li in poly.loop_indices: ca.data[li].color = (c[0], c[1], c[2], 1.0)
    me.validate(); me.shade_smooth(); me.update()
    mat = bpy.data.materials.get('coconut') or bpy.data.materials.new('coconut'); mat.use_nodes = True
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
    mat = bpy.data.materials.get('coconut_fronds')
    if not mat:
        mat = bpy.data.materials.new('coconut_fronds'); mat.use_nodes = True
        nt = mat.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(str(HERE / 'fronds.png'), check_existing=True)
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mul.inputs[6]); nt.links.new(vc.outputs['Color'], mul.inputs[7])
        nt.links.new(mul.outputs[2], b.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
        b.inputs['Roughness'].default_value = 0.8
        try: mat.surface_render_method = 'DITHERED'
        except Exception: pass
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def build(export=False):
    for o in list(bpy.data.objects):
        if o.name.startswith('COCO_'): bpy.data.objects.remove(o, do_unlink=True)
    out = ROOT / 'web' / 'public' / 'models'
    made = []
    for lod in (2, 1, 0):
        m, cd = palm(lod)
        ob = wood_object(m, f'COCO_l{lod}'); oc = card_object(cd, f'COCO_l{lod}_fronds'); oc.parent = ob
        ob.location = (lod * -14.0, 0, 0)
        made.append((ob, lod, len(m.f), len(cd.f)))
    print('COCONUT', [(o.name, w, c) for o, l, w, c in made])
    if export:
        props = bpy.ops.export_scene.gltf.get_rna_type().properties
        vc = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in props else {}
        for ob, lod, w, c in made:
            loc = ob.location.copy(); ob.location = (0, 0, 0)
            for o in bpy.data.objects: o.select_set(o == ob or o.parent == ob)
            bpy.ops.export_scene.gltf(filepath=str(out / f'coconut_v0_l{lod}.glb'), export_format='GLB', use_selection=True, export_yup=True, export_image_format='NONE', export_texcoords=True, **vc)
            ob.location = loc
        print('EXPORTED coconut x', len(made))
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)


build('--export' in sys.argv or globals().get('TS_EXPORT', False))
