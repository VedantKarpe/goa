"""Step 2 of the street things, in Blender: each model (or one of the plants in it) thinned to a number of faces.
blender -b --factory-startup -P tools/street/thin.py -- <folder of models> <sheet folder>   (reads want.json there, writes thin.json)"""
import bpy, json, re, sys
R, O = sys.argv[sys.argv.index('--') + 1:][:2]; want = json.load(open(f'{O}/want.json')); out = {}; now = None
for k, rx, n in sorted(want):
    if k != now: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{R}/{k}/{k}.gltf', merge_vertices=True); now = k; src = [o for o in bpy.data.objects if o.type == 'MESH']; full = {o.name: o.data for o in src}; base = [m.name for m in bpy.data.materials]; mats = [m['name'] for m in json.load(open(f'{R}/{k}/{k}.gltf'))['materials']]
    pick = [o for o in src if re.search(rx or '.', o.name) and (not rx or rx == 'rust' or 'rust' not in o.name)]; assert pick, (k, rx, [o.name for o in src]); P, N, U, I, M = [], [], [], [], []; total = sum(sum(len(p.vertices) - 2 for p in full[o.name].polygons) for o in pick); one = rx.startswith('_')
    for o in pick:
        o.data = full[o.name].copy(); o.modifiers.clear(); w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 0.0002; t = o.modifiers.new('t', 'TRIANGULATE')
        if total > n: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / total; d.use_collapse_triangulate = True
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); uv = me.uv_layers.active.data; X = o.matrix_world.copy(); seen = {}
        if one: X.translation = (0, 0, 0)
        nm = X.to_3x3().inverted().transposed(); me.calc_loop_triangles()
        for tr in me.loop_triangles:
            for li in tr.loops:
                l = me.loops[li]; u = uv[li].uv; v = X @ me.vertices[l.vertex_index].co; q = (nm @ me.corner_normals[li].vector).normalized(); key = (l.vertex_index, round(u[0], 4), round(u[1], 4), round(q[0], 1), round(q[1], 1), round(q[2], 1), tr.material_index); i = seen.get(key)
                if i is None: i = seen[key] = len(P) // 3; P += [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]; N += [round(q.x, 3), round(q.z, 3), round(-q.y, 3)]; U += [round(u[0], 5), round(1 - u[1], 5)]; M.append(mats.index(re.sub(r'\.\d+$', '', me.materials[tr.material_index].name)))
                I.append(i)
        ev.to_mesh_clear()
    out[f'{k}|{rx}|{n}'] = dict(P=P, N=N, U=U, I=I, M=M); print('THIN', k, rx, total, '->', len(I) // 3)
json.dump(out, open(f'{O}/thin.json', 'w'))
