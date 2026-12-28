import bpy,bmesh,sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
out=sys.argv[-1]; k=bpy.data.objects['woman_kurti']; sk=bpy.data.objects['woman_skin']; T=BVHTree.FromPolygons([v.co.copy() for v in sk.data.vertices],[tuple(p.vertices) for p in sk.data.polygons])
b=bmesh.new(); b.from_mesh(k.data); b.verts.ensure_lookup_table()
edge={v:0 for v in b.verts if v.is_boundary}; fr=list(edge)
for r in range(1,6):
    nx=[]
    for v in fr:
        for e in v.link_edges:
            o=e.other_vert(v)
            if o not in edge: edge[o]=r; nx.append(o)
    fr=nx
for it in range(40):
    mv={}
    for v,r in edge.items():
        es=[e for e in v.link_edges if r or e.is_boundary]
        if es and not(r==0 and len(es)!=2): mv[v]=v.co.lerp(sum((e.other_vert(v).co for e in es),Vector())/len(es),.5*(1-r/6))
    for v,c in mv.items(): v.co=c
for v in edge: # never inside the skin
    p,n,_,d=T.find_nearest(v.co)
    if p and (v.co-p).dot(n)<.006 and d<.03: v.co=p+n*.006
b.to_mesh(k.data); b.free()
m=k.modifiers.new('s','SOLIDIFY'); m.thickness=.0018; m.offset=-1; m.use_rim=True
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type=='MESH' and 'kind' in o: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',use_selection=True,export_animations=False,export_apply=True)
