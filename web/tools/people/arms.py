# The rider's own forearm and hand, closed round a handlebar: a MakeHuman (CC0) body, its left arm from the elbow down.
# blender -b -P arms.py -- <young male skin picture> <out folder>   (BLENDER_USER_RESOURCES as in run.sh)
# Written with the wrist at 0: y up towards the elbow, x the thumb's side, the palm facing +z (the game mirrors it for the right hand).
import bpy, bmesh, sys, math, os
from mathutils import Matrix, Vector
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
skin, out = sys.argv[sys.argv.index('--') + 1:][:2]; S = bpy.context.scene
for o in list(S.objects): bpy.data.objects.remove(o)
m = T.get_default_macro_info_dict(); m.update(gender=1.0, age=.42, muscle=.5, weight=.45, height=.5, proportions=.6); m['race'].update(asian=.3, caucasian=.5, african=.2)
body = H.create_human(scale=.1, macro_detail_dict=m); rig = H.add_builtin_rig(body, 'default'); B, P = rig.data.bones, rig.pose.bones; s = '.L'
E, W = B['lowerarm01' + s].head_local.copy(), B['wrist' + s].head_local.copy(); up = (E - W).normalized()
f2, f5, f3 = (B[f'finger{k}-1{s}'].head_local for k in (2, 5, 3)); x = (f2 - f5); x = (x - up * x.dot(up)).normalized(); z = x.cross(up)
print('fore', (E - W).length, 'palm', (f3 - W).length, 'thumb side', [round((f - W).dot(a), 3) for f in (f2, f5, B['finger1-1' + s].head_local) for a in (x, up, z)])
def turn(b, axis, deg):   # about its own near end, round an axis of the arm's frame
    p = P[b]; bpy.context.view_layer.update(); h = p.head.copy(); p.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h) @ p.matrix; bpy.context.view_layer.update()
hand = (f3 - W).normalized(); turn('wrist' + s, x, math.degrees(math.atan2(hand.dot(z), -hand.dot(up))) if '--flat' in sys.argv else 0)
for k, d in eval(os.environ.get('CLOSE', '((2, -7), (3, -1), (4, 5), (5, 12))')): turn(f'finger{k}-1{s}', z, d)   # fingers side by side
C = eval(os.environ.get('CURL', '{2:(52,74,38),3:(56,78,40),4:(60,78,42),5:(64,74,42)}')); sg = float(os.environ.get('SIGN', '-1'))
for k, a in C.items():
    for j, d in enumerate(a): turn(f'finger{k}-{j + 1}{s}', x, sg * d)
for b, ax, d in eval(os.environ.get('THUMB', "[('finger1-1', 'y', -14), ('finger1-2', 'x', 22), ('finger1-3', 'x', 34)]")): turn(b + s, {'x': x, 'y': up, 'z': z}[ax], d)
for q in body.modifiers:
    if q.type == 'MASK': q.show_viewport = q.show_render = True
sub = body.modifiers.new('fine', 'SUBSURF'); sub.levels = sub.render_levels = 1
d = bpy.context.evaluated_depsgraph_get(); e = body.evaluated_get(d); me = bpy.data.meshes.new_from_object(e); k = .245 / (E - W).length
o = bpy.data.objects.new('arm', me); S.collection.objects.link(o)
want = {g.index for g in body.vertex_groups if g.name.endswith(s) and g.name.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal'))}; b = bmesh.new(); b.from_mesh(me); dl = b.verts.layers.deform.active
bmesh.ops.delete(b, geom=[v for v in b.verts if sum(w for g, w in v[dl].items() if g in want) < .35], context='VERTS')
M = Matrix((x, up, z)).to_4x4() @ Matrix.Translation(-W); b.transform(Matrix.Scale(k, 4) @ M)
b.normal_update(); b.to_mesh(me); b.free(); me.materials.clear(); mat = bpy.data.materials.new('skin'); mat.use_nodes = True; me.materials.append(mat)
for p in me.polygons: p.material_index = 0; p.use_smooth = True
im = mat.node_tree.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(skin); bs = mat.node_tree.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .5; mat.node_tree.links.new(im.outputs[0], bs.inputs['Base Color'])
co = [v.co for v in me.vertices]; print('ARM', len(co), [round(f(c[i] for c in co), 3) for i in range(3) for f in (min, max)], 'uv', [round(f(u.uv[i] for u in me.uv_layers[0].data), 3) for i in range(2) for f in (min, max)], im.image.size[:])
import json; tri = []; uv = {}; pos, tex, idx = [], [], []; me.calc_loop_triangles()
for t in me.loop_triangles:
    for l in t.loops:
        v = me.loops[l].vertex_index; u = me.uv_layers[0].data[l].uv; key = (v, round(u.x, 5), round(u.y, 5))
        if key not in uv: uv[key] = len(pos) // 3; pos += [round(q, 5) for q in me.vertices[v].co]; tex += [round(u.x, 5), round(u.y, 5)]
        idx.append(uv[key])
json.dump({'p': pos, 'uv': tex, 'i': idx, 'j': {f'{a}{n}': [round(q, 4) for q in (M @ P[f'finger{a}-{n}{s}'].head) * k] for a in (1, 2, 3, 4, 5) for n in (1, 2, 3)}}, open(out + '/arm.json', 'w'))
import struct, gzip; from array import array   # places to 1/30,000 of a metre x 3, pictures' corners, then the triangles
open(out + '/rider-arm.binz', 'wb').write(gzip.compress(struct.pack('<2I', len(pos) // 3, len(idx)) + array('h', [round(q * 30000) for q in pos]).tobytes() + (b'' if len(pos) % 2 == 0 else b'\0\0') + array('H', [round(q * 65535) for q in tex]).tobytes() + array('H', idx).tobytes(), 9, mtime=0))
for q in list(S.objects):
    if q is not o: bpy.data.objects.remove(q)
bar = bpy.ops.mesh.primitive_cylinder_add(radius=.0165, depth=.13, location=eval(os.environ.get('BAR', '(0,-.082,.03)')), rotation=(0, math.pi / 2, 0))
S.render.engine = 'BLENDER_EEVEE'; S.render.resolution_x = S.render.resolution_y = 560; S.world = S.world or bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .7, 1)
bpy.ops.object.light_add(type='SUN', rotation=(.6, .5, 0)); bpy.context.object.data.energy = 3
bpy.ops.object.camera_add(); cam = bpy.context.object; S.camera = cam; cam.data.lens = 70
for n, frm in (('back', (.12, .1, -.5)), ('side', (.52, 0, .05)), ('palm', (.1, -.1, .52)), ('front', (.1, -.55, .1))):
    c = Vector((0, -.05, .01)); cam.location = c + Vector(frm); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'{out}/{n}.png'; bpy.ops.render.render(write_still=True)
