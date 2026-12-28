# The rider seen from outside: a MakeHuman (CC0) young man in a T-shirt and denim shorts, sat on the scooter just as the game sits him
# (rider-pose.json: the game's own joints, x forward, y up, z right), the cloth let fall in that pose.
# blender -b -P rider.py -- <out folder>   (BLENDER_USER_RESOURCES as in run.sh); then python rider_pack.py <out folder> <models folder>
import bpy, bmesh, sys, os, math, json, time
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
out = sys.argv[-1]; U = L.get_user_data(''); A = lambda *p: os.path.join(U, *p); S = bpy.context.scene; Mx = Matrix
for o in list(S.objects): bpy.data.objects.remove(o)
m = T.get_default_macro_info_dict(); m.update(gender=1.0, age=.42, muscle=.5, weight=.45, height=.5, proportions=.6); m['race'].update(asian=.3, caucasian=.5, african=.2)
body = H.create_human(scale=.1, macro_detail_dict=m); rig = H.add_builtin_rig(body, 'default'); B, P = rig.data.bones, rig.pose.bones; items = []
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def add(kind, name, sub):
    o = H.add_mhclo_asset(A(kind, name, name + '.mhclo'), body, asset_type={'clothes': 'Clothes', 'eyes': 'Eyes', 'eyebrows': 'Eyebrows'}[kind], subdiv_levels=sub, material_type='MAKESKIN'); o['kind'] = kind; items.append(o)
    for x in [x for x in o.modifiers if x.type == 'SUBSURF']: o.modifiers.remove(x)
    if sub: o.modifiers.new('sub', 'SUBSURF').levels = sub
    return o
J = lambda n: B[n].head_local.copy(); hip, knee = J('upperleg01.L').z, J('lowerleg01.L').z; shou, elbow, wrist = J('upperarm01.L'), J('lowerarm01.L'), J('wrist.L'); ua = (elbow - shou).normalized(); mir = lambda c: Vector((abs(c.x), c.y, c.z))
masks = [x for x in body.modifiers if x.type == 'MASK']
for x in masks: x.show_viewport = False
bpy.context.view_layer.update(); e = body.evaluated_get(bpy.context.evaluated_depsgraph_get()); co = [v.co.copy() for v in e.to_mesh().vertices]
gi = {g.name: g.index for g in body.vertex_groups}; bs = {v.index for v in body.data.vertices if any(g.group == gi['body'] and g.weight > .5 for g in v.groups)}; tall = max(co[i].z for i in bs) - min(co[i].z for i in bs); print('tall', tall, flush=True)
for x in masks: x.show_viewport = True
# ---- the clothes: one piece of an outfit each, sleeves and legs cut short
def pieces(o):
    b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); seen = {}
    for f0 in b.faces:
        if f0 in seen: continue
        st, comp = [f0], [f0]; seen[f0] = 0
        while st:
            for ed in st.pop().edges:
                for g in ed.link_faces:
                    if g not in seen: seen[g] = 0; comp.append(g); st.append(g)
        z = [v.co.z for f in comp for v in f.verts]; k = 2 if max(z) < .2 else 1 if min(z) < knee - .1 else 0
        for f in comp: seen[f] = k
    if o['name'].endswith('01'):
        uv = b.loops.layers.uv.active; r = []
        for f in b.faces: u = sum(l[uv].uv.x for l in f.loops) / len(f.loops) * 600; v = 600 - sum(l[uv].uv.y for l in f.loops) / len(f.loops) * 600; r.append(1 if 216 < u < 427 else 2 if (u < 186 and v < 186) or (430 < u < 528 and v < 118) else 0)
        r = [1 if k != 1 and .16 < f.calc_center_median().z < hip - .12 else k for f, k in zip(b.faces, r)]
    else: r = [seen[f] for f in b.faces]
    b.free(); return r
def piece(name, want, cut, flat, kind):
    o = add('clothes', name, 0); o['name'] = name; o['kind'] = kind; pt = pieces(o); b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f, k in zip(b.faces, pt) if k != want or cut(f.calc_center_median())], context='FACES')
    for v in b.verts:
        if v.is_boundary: flat(v)
    b.to_mesh(o.data); b.free(); return o
sl = shou + (elbow - shou) * .86; sc = knee + .035
def fsl(v):
    q = mir(v.co); d = (q - sl).dot(ua)
    if q.x > .2 and v.co.z > hip + .1 and abs(d) < .035: q -= ua * d; v.co = Vector((math.copysign(q.x, v.co.x), q.y, q.z))
def fsh(v):
    if abs(v.co.z - sc) < .04: v.co.z = sc
shirt = piece('male_casualsuit06', 0, lambda c: (lambda q: q.x > .2 and c.z > hip + .1 and (q - sl).dot(ua) > 0)(mir(c)), fsl, 'shirt'); shorts = piece('male_casualsuit01', 1, lambda c: c.z < sc, fsh, 'shorts')
shoes = add('clothes', 'shoes05', 0); shoes['kind'] = 'shoes'; add('eyes', 'high-poly', 0); add('eyebrows', 'eyebrow001', 0)
ks = shou + (elbow - shou) * .4   # skin shows again where the cloth was cut away
for g in body.vertex_groups:
    if not g.name.startswith('Delete'): continue
    for q in bs:
        a = mir(co[q])
        if (a.x > .2 and co[q].z > hip + .1 and (a - ks).dot(ua) > 0) or (.12 < co[q].z < sc + .2): 
            try: g.remove([q])
            except RuntimeError: pass
# ---- the pose. Game to here: forward is -y, right is -x
G = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rider-pose.json'))); k = tall / 1.70; hipm = (J('upperleg01.L') + J('upperleg01.R')) / 2; R0 = Vector(G['thighL'][12:15]); R0.z = 0
C = Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))); to = lambda p: hipm + C @ (Vector(p) - R0) * k; at = lambda n: to(G[n][12:15]); ax = lambda n, i: (C @ Vector(G[n][i * 4:i * 4 + 3])).normalized()
def spin(b, rot): bpy.context.view_layer.update(); p = P[b]; h = p.head.copy(); p.matrix = Mx.Translation(h) @ rot.to_4x4() @ Mx.Translation(-h) @ p.matrix; bpy.context.view_layer.update()
turn = lambda b, a, d: spin(b, Mx.Rotation(math.radians(d), 3, a))
def aim(b, child, target): bpy.context.view_layer.update(); spin(b, (P[child].head - P[b].head).rotation_difference(target - P[b].head).to_matrix())
def two(a, b, c, target, pole):   # a bent limb whose end comes to the target
    bpy.context.view_layer.update(); s = P[a].head.copy(); la, lb = (B[b].head_local - B[a].head_local).length, (B[c].head_local - B[b].head_local).length; d = target - s; D = min(d.length, la + lb - .002); d.normalize(); q = (la * la + D * D - lb * lb) / (2 * la * D); n = (pole - d * pole.dot(d)).normalized(); mid = s + d * la * q + n * la * math.sqrt(max(0, 1 - q * q)); aim(a, b, mid); aim(b, c, s + d * D); print(a, 'reach', round((target - s).length / (la + lb), 3))
def key(f):
    for p in P: p.keyframe_insert('rotation_quaternion' if p.rotation_mode == 'QUATERNION' else 'rotation_euler', frame=f); p.keyframe_insert('location', frame=f)
key(1); X = Vector((1, 0, 0))
turn('spine05', X, -7); turn('spine03', X, 8); turn('spine02', X, 8); turn('spine01', X, 5); turn('neck01', X, 4); turn('head', X, -14)   # a rider's round back, the chin up
for s, n, q in (('.L', 'L', 1), ('.R', 'R', -1)):
    two('upperleg01' + s, 'lowerleg01' + s, 'foot' + s, at('foot' + n), C @ Vector((.5, 1, -q * .16))); f = P['foot' + s]; toe = B['toe1-1' + s].head_local - B['foot' + s].head_local; aim('foot' + s, 'toe1-1' + s, f.head + C @ Vector((.98, 0, -q * .12)) * math.hypot(toe.x, toe.y) + Vector((0, 0, toe.z)))
    turn('clavicle' + s, 'Z', -q * 7); two('upperarm01' + s, 'lowerarm01' + s, 'wrist' + s, at('hand' + n), C @ Vector((-.35, -1, -q * .75)))
    # the hand as it holds the grip: thumb side, elbow side, palm
    W, f2, f5 = (B[x + s].head_local for x in ('wrist', 'finger2-1', 'finger5-1')); up = (B['lowerarm01' + s].head_local - W).normalized(); x = f2 - f5; x = (x - up * x.dot(up)).normalized(); rest = Mx((x, up, x.cross(up))).transposed(); want = Mx([ax('hand' + n, i) for i in range(3)]).transposed()   # (the third is the palm on the left, the back of the hand on the right)
    def cur(b): bpy.context.view_layer.update(); return (P[b].matrix.to_3x3() @ B[b].matrix_local.to_3x3().inverted())
    d = want @ rest.inverted() @ cur('wrist' + s).inverted(); axis = (P['wrist' + s].head - P['lowerarm01' + s].head).normalized(); dq = d.to_quaternion(); tw = 2 * math.atan2(Vector((dq.x, dq.y, dq.z)).dot(axis), dq.w); tw = (tw + math.pi) % (2 * math.pi) - math.pi; print('twist', n, round(math.degrees(tw)))
    spin('lowerarm01' + s, Mx.Rotation(tw * .3, 3, axis)); spin('lowerarm02' + s, Mx.Rotation(tw * .45, 3, axis)); spin('wrist' + s, want @ rest.inverted() @ cur('wrist' + s).inverted())
    for a, d2 in ((2, -7), (3, -1), (4, 5), (5, 12)): turn(f'finger{a}-1{s}', ax('hand' + n, 2), d2)
    for a, c in {2: (52, 74, 38), 3: (56, 78, 40), 4: (60, 78, 42), 5: (64, 74, 42)}.items():
        for j, d3 in enumerate(c): turn(f'finger{a}-{j + 1}{s}', ax('hand' + n, 0), -q * d3)
    for b, u, d4 in (('finger1-1', 1, -14), ('finger1-2', 0, 22), ('finger1-3', 0, 34)): turn(b + s, ax('hand' + n, u), d4 * q)
key(30); S.frame_start = 1; QUICK = 'QUICK' in os.environ; LAST = 30 if QUICK else 55
print('shoulder', [round(q, 3) for q in (P['upperarm01.L'].head - at('upL')) / k], 'head', [round(q, 3) for q in (P['head'].head - at('head')) / k])
# ---- the shirt falls: the body it falls on, then the cloth
fa = {g.index for g in body.vertex_groups if g.name.startswith(('finger', 'metacarpal', 'wrist'))}; faces = [tuple(p.vertices) for p in body.data.polygons if all(q in bs for q in p.vertices) and not any(sum(g.weight for g in body.data.vertices[q].groups if g.group in fa) > .4 for q in p.vertices)]
used = sorted({q for f in faces for q in f}); mp = {q: n for n, q in enumerate(used)}; me = bpy.data.meshes.new('hit'); me.from_pydata([co[q] for q in used], [], [[mp[q] for q in f] for f in faces]); hit = bpy.data.objects.new('hit', me); S.collection.objects.link(hit)
for g in body.vertex_groups: hit.vertex_groups.new(name=g.name)
for n, q in enumerate(used):
    for g in body.data.vertices[q].groups: hit.vertex_groups[g.group].add([n], g.weight, 'REPLACE')
sh = [v.co.copy() for v in shorts.data.vertices]; top = max(c.z for c in sh)   # the shirt hangs outside the shorts, so the body it falls on is fuller there
b = bmesh.new(); b.from_mesh(me); low = [v for v in b.verts if sc < v.co.z < top - .02 and abs(v.co.x) < .3 and not v.is_boundary]   # no crease for the hem to catch in
for _ in range(25): bmesh.ops.smooth_vert(b, verts=low, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
b.normal_update(); out_ = [(v, v.co + v.normal * (.024 * min(1, max(0, (top + .03 - v.co.z) / .04)))) for v in b.verts if v.co.z > sc and v.co.z < top + .03 and abs(v.co.x) < .3]
for v, c in out_: v.co = c
b.to_mesh(me); b.free()
hit.modifiers.new('a', 'ARMATURE').object = rig; hit.modifiers.new('c', 'COLLISION'); hit.collision.thickness_outer = .004; hit.collision.cloth_friction = 3
def fine(o, cuts):   # smaller faces, so that folds can form
    act(o); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.subdivide_edges(b, edges=b.edges[:], cuts=cuts, use_grid_fill=True, smooth=.6); b.to_mesh(o.data); b.free()
def fall(o, pinned, stiff, bend, grow):
    if QUICK: return
    pin = o.vertex_groups.new(name='pin')
    for v in o.data.vertices: pin.add([v.index], pinned(v.co), 'REPLACE')
    c = o.modifiers.new('cloth', 'CLOTH'); q = c.settings; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1; q.quality = 5; q.mass = .15; q.tension_stiffness = q.compression_stiffness = stiff; q.shear_stiffness = stiff / 2; q.bending_stiffness = bend; q.air_damping = 1; q.shrink_min = -grow; c.collision_settings.collision_quality = 2; c.collision_settings.distance_min = .003; c.collision_settings.use_self_collision = False; c.collision_settings.self_distance_min = .002; c.point_cache.frame_start = 1; c.point_cache.frame_end = LAST
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a)))); nz = J('neck01').z
fine(shirt, 2); fall(shirt, lambda c: max(sm(nz - .05, nz - .01, c.z) * sm(.14, .09, abs(c.x)), 0), 10, .14, .015)
t = time.time()
for f in ([LAST] if QUICK else range(1, LAST + 1)):
    S.frame_set(f); bpy.context.evaluated_depsgraph_get()
    if f % 10 == 0: print('frame', f, round(time.time() - t, 1), flush=True)
print('sim', round(time.time() - t, 1))
q = shorts.modifiers.new('t', 'SOLIDIFY'); q.thickness = .003; q.offset = 1; shorts.modifiers.new('s', 'SUBSURF').levels = 1; shorts.modifiers.new('d', 'DECIMATE').ratio = .35; shirt.modifiers.new('s', 'SMOOTH').iterations = 2; q = shirt.modifiers.new('d', 'DECIMATE'); q.ratio = .4
body['kind'] = 'skin'
# ---- written down in the game's own measure, each corner tied to the game's joints
JN = ['root', 'spine', 'head', 'upR', 'foreR', 'handR', 'upL', 'foreL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']
def joint(n):
    s = 'L' if n.endswith('.L') else 'R'
    for a, b in (('upperarm', 'up'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('finger', 'hand'), ('metacarpal', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'foot')):
        if n.startswith(a): return JN.index(b + s)
    if n.startswith(('spine03', 'spine02', 'spine01', 'clavicle', 'shoulder', 'breast')): return 1
    if n in ('root', 'spine05', 'spine04') or n.startswith('pelvis'): return 0
    return 1 if n == 'neck01' else 2
import numpy as np
names = {b.name for b in B}; inv = np.array(C.transposed()); hm, r0 = np.array(hipm), np.array(R0); dg = bpy.context.evaluated_depsgraph_get(); parts = {}; print('writing', round(time.time() - t, 1), flush=True)
def got(c, name, n, kind='f4'): a = np.empty(len(c) * n, kind); c.foreach_get(name, a); return a.reshape(-1, n) if n > 1 else a
for o in [body] + items:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); me.transform(o.matrix_world); me.calc_loop_triangles(); vg = np.full(len(o.vertex_groups) + 1, -1)
    for g in o.vertex_groups:
        if g.name in names: vg[g.index] = joint(g.name)
    V, N = got(me.vertices, 'co', 3), got(me.vertices, 'normal', 3); Wt = np.zeros((len(V), len(JN)))
    for v in me.vertices:
        for g in v.groups:
            if vg[g.group] >= 0: Wt[v.index, vg[g.group]] += g.weight
    Wt[Wt.sum(1) == 0, 2 if o['kind'] in ('eyes', 'eyebrows') else 0] = 1; ji = np.argsort(-Wt, 1)[:, :4]; jw = np.take_along_axis(Wt, ji, 1); jw /= jw.sum(1, keepdims=True); tl = got(me.loop_triangles, 'loops', 3, 'i4').ravel(); lv = got(me.loops, 'vertex_index', 1, 'i4')[tl]; uv = got(me.uv_layers.active.data, 'uv', 2)[tl]
    _, first, idx = np.unique(np.concatenate([lv[:, None], np.round(uv * 1e4).astype('i4')], 1), axis=0, return_index=True, return_inverse=True); q = lv[first]
    if o is body:   # where his hair starts: known by the body's own corners
        sg = gi['scalp']; hair = np.array([sum(g.weight for g in v.groups if g.group == sg) for v in me.vertices], 'f4')[q]
    parts[o['kind']] = dict(p=((V[q] - hm) @ inv.T / k + r0).ravel(), n=(N[q] @ inv.T).ravel(), uv=uv[first].ravel(), j=ji[q].ravel(), w=jw[q].ravel(), i=idx.ravel()); print('PART', o['kind'], len(q), 'corners', len(idx) // 3, 'faces', round(time.time() - t, 1), flush=True)
hd = parts['skin']['p'].reshape(-1, 3)[parts['skin']['j'][::4] == 2]; print('HEAD', np.round([hd.min(0), hd.max(0)], 3).tolist())
parts['skin']['s'] = hair
np.savez(out + '/rider.npz', **{a + '_' + b: c for a, d in parts.items() for b, c in d.items()}); json.dump({'joints': JN, 'bind': [G[n] for n in JN]}, open(out + '/rider.json', 'w'))
# ---- a look
from bpy import data as D
def paint(o, c): x = D.materials.new('m'); x.use_nodes = True; x.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); x.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; o.data.materials.clear(); o.data.materials.append(x); [setattr(p, 'use_smooth', True) or setattr(p, 'material_index', 0) for p in o.data.polygons]
hit.hide_render = True
for o in [body] + items: paint(o, {'shirt': (.6, .36, .06), 'shorts': (.05, .09, .17), 'shoes': (.7, .7, .68)}.get(o['kind'], (.38, .2, .12)))
S.world = S.world or D.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .85, 1); l = D.objects.new('l', D.lights.new('l', 'SUN')); l.data.energy = 3; l.rotation_euler = (.9, .3, 2.2); S.collection.objects.link(l)
cm = D.objects.new('c', D.cameras.new('c')); S.collection.objects.link(cm); S.camera = cm; S.render.engine = 'CYCLES'; S.cycles.samples = 6; S.cycles.use_denoising = True; S.render.resolution_x = 520; S.render.resolution_y = 640; cm.data.lens = 70; c0 = hipm + Vector((0, -.1, .1))
for n, v in (('back', (0, 1, .25)), ('side', (-1, .1, .1)), ('qb', (.7, .8, .35)), ('front', (.5, -1, .2))): cm.location = c0 + Vector(v).normalized() * 3.1; cm.rotation_euler = (c0 - cm.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'{out}/{n}.png'; bpy.ops.render.render(write_still=True)
