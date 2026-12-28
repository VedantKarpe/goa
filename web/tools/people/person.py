import bpy,sys,os,math,bmesh
from mathutils import Vector,Matrix
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
who,out=sys.argv[sys.argv.index('--')+1:][:2]; U=L.get_user_data(''); A=lambda *p:os.path.join(U,*p)
S=bpy.context.scene
for o in list(S.objects): bpy.data.objects.remove(o)
W=who=='woman'
m=T.get_default_macro_info_dict(); m.update(gender=0.0 if W else 1.0,age=0.56 if W else 0.6,muscle=0.42 if W else 0.5,weight=0.56 if W else 0.6,height=0.47 if W else 0.5,proportions=0.55); m['race'].update(asian=0.22,caucasian=0.56,african=0.22)
body=H.create_human(scale=0.1,macro_detail_dict=m); body.name=who
import glob as G
for nm,wt in (('mouth-corner-puller',.42),('eye-left-slit',.12),('eye-right-slit',.12)):
    fs=[f for f in G.glob(L.get_mpfb_data('expressions')+'/**/*'+nm+'*',recursive=True)]+[f for f in G.glob(L.get_mpfb_data('targets')+'/**/*'+nm+'*',recursive=True)]
    fs=[f for f in fs if 'target' in f]; print('EXPR',nm,len(fs))
    if fs: T.load_target(body,fs[0],weight=wt,name=nm)
rig=H.add_builtin_rig(body,'default')
def add(kind,name,sub=1):
    f=A(kind,name,name+'.mhclo'); t={'clothes':'Clothes','hair':'Hair','eyes':'Eyes','eyebrows':'Eyebrows','eyelashes':'Eyelashes'}[kind]
    o=H.add_mhclo_asset(f,body,asset_type=t,subdiv_levels=sub,material_type='MAKESKIN'); o['kind']=kind; return o
items=[add('eyes','high-poly',0),add('eyebrows','eyebrow010' if W else 'eyebrow001',0),add('eyelashes','eyelashes01' if W else 'eyelashes02',0),add('hair','braid01' if W else 'short04',0)]
if not W: items+=[add('clothes','male_casualsuit03',1),add('clothes','shoes04',1)]
print('MODS',[(x.name,x.type) for x in body.modifiers])
def coords(o):
    d=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(d); me=e.to_mesh(); r=[o.matrix_world@v.co for v in me.vertices]; e.to_mesh_clear(); return r
gi={g.name:g.index for g in body.vertex_groups}
def group(n): i=gi[n]; return {v.index for v in body.data.vertices if any(g.group==i and g.weight>.5 for g in v.groups)}
hide=[x for x in body.modifiers if x.type=='MASK']
def new(name,co,faces):
    me=bpy.data.meshes.new(name); used=sorted({i for f in faces for i in f}); mp={i:k for k,i in enumerate(used)}; me.from_pydata([co[i] for i in used],[],[[mp[i] for i in f] for f in faces]); o=bpy.data.objects.new(name,me); S.collection.objects.link(o); return o,used
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
if W:
    for x in hide: x.show_viewport=False
    bpy.context.view_layer.update(); co=coords(body); 
    for x in hide: x.show_viewport=True
    ti,sk=group('helper-tights'),group('helper-skirt'); F=[tuple(p.vertices) for p in body.data.polygons]; TF=[f for f in F if all(i in ti for i in f)]; SF=[f for f in F if all(i in sk for i in f)]
    zz=lambda s:(min(co[i].z for i in s),max(co[i].z for i in s)); print('tights',zz(ti),'skirt',zz(sk),'height',max(co[i].z for i in group('body')))
    bn=rig.data.bones; elbow=bn['lowerarm01.L'].head_local; wrist=bn['wrist.L'].head_local; hip=bn['upperleg01.L'].head_local.z; neck=bn['neck01'].head_local; knee=bn['lowerleg01.L'].head_local.z; print('hip',hip,'knee',knee,'elbow',elbow,'neck',neck)
    ax=(wrist-elbow).normalized(); cut=elbow+ax*0.05
    def keep(f):
        c=sum((co[i] for i in f),Vector())/len(f); q=Vector((abs(c.x),c.y,c.z)); return c.z>hip-0.06 and (q-cut).dot(ax)<0
    top,_=new('top',co,[f for f in TF if keep(f)]); hem=knee+0.02; bot,_=new('bot',co,[f for f in SF if sum(co[i].z for i in f)/len(f)<hip+0.13 and sum(co[i].z for i in f)/len(f)>hem-0.03])
    for o,off in((top,0.014),(bot,0.02)):
        b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.normal_update()
        for v in b.verts: v.co+=v.normal*(off+(max(0,hip+.05-v.co.z)*.07 if o is bot else 0))
        bmesh.ops.holes_fill(b,edges=[e for e in b.edges if e.is_boundary],sides=0); bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>4]); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free()
    act(top); bot.select_set(True); bpy.ops.object.join(); k=top; k.name='kurti'
    r=k.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=0.0085; bpy.ops.object.modifier_apply(modifier='r')
    b=bmesh.new(); b.from_mesh(k.data); b.normal_update(); zb=min(v.co.z for v in b.verts); dead=[]
    for f in b.faces:
        c=f.calc_center_median(); q=Vector((abs(c.x),c.y,c.z)); n=f.normal; nq=Vector((n.x*(1 if c.x>0 else -1),n.y,n.z))
        if c.z<zb+0.016 or (q-cut).dot(ax)>-0.004 and q.x>0.2 and nq.dot(ax)>0.3 or (q-cut).dot(ax)>0.012 and q.x>0.2: dead.append(f)
        elif Vector((c.x,(c.y-neck.y+0.012)*0.86)).length<0.082 and c.z>neck.z-0.075-0.05*max(0,-(c.y-neck.y))/0.08: dead.append(f)
        elif c.z<hip-0.03 and abs(n.x)>0.8 and abs(c.y-(neck.y+0.01))<0.006: dead.append(f)
    bmesh.ops.delete(b,geom=dead,context='FACES'); 
    left=set(b.verts); parts=[]
    while left:
        st=[left.pop()]; pt=list(st)
        while st:
            for e in st.pop().link_edges:
                for v in e.verts:
                    if v in left: left.remove(v); st.append(v); pt.append(v)
        parts.append(pt)
    parts.sort(key=len,reverse=True); print('parts',[len(p) for p in parts][:6]); bmesh.ops.delete(b,geom=[v for p in parts[1:] for v in p],context='VERTS')
    for _ in range(14):
        mv={v:sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),Vector())/max(1,sum(e.is_boundary for e in v.link_edges)) for v in b.verts if v.is_boundary}
        for v,c in mv.items(): v.co=v.co.lerp(c,.5)
    b.to_mesh(k.data); b.free(); act(k); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.vertices_smooth(factor=0.5,repeat=4); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth(); print('kurti',len(k.data.vertices)); k['kind']='kurti'; items.append(k)
    lg,used=new('leggings',co,[f for f in TF if hip+0.08>sum(co[i].z for i in f)/len(f)>0.1]); lg['kind']='leggings'
    b=bmesh.new(); b.from_mesh(lg.data); b.normal_update()
    for v in b.verts: v.co+=v.normal*(0.0035 if v.co.z<knee+.06 else 0.0008)
    b.to_mesh(lg.data); b.free()
    for g in body.vertex_groups: lg.vertex_groups.new(name=g.name)
    for n,i in enumerate(used):
        for g in body.data.vertices[i].groups: lg.vertex_groups[g.group].add([n],g.weight,'REPLACE')
    a=lg.modifiers.new('a','ARMATURE'); a.object=rig; s=lg.modifiers.new('s','SUBSURF'); s.levels=2; act(lg); bpy.ops.object.shade_smooth(); items.append(lg)
if W: # flat sandals: a sole under each foot, two straps cut from the foot's own skin
    bs=group('body'); toe=min(co[i].y for i in bs if co[i].z<.05 and abs(co[i].x)<.25); heel=max(co[i].y for i in bs if co[i].z<.05 and abs(co[i].x)<.25); ln=heel-toe; BF=[f for f in F if all(i in bs for i in f)]
    def fr(f): return (sum(co[i].y for i in f)/len(f)-toe)/ln
    fc=[f for f in BF if max(co[i].z for i in f)<.12]
    st,used=new('straps',co,[f for f in fc if (0.24<fr(f)-abs(0)<0.40 or 0.60<fr(f)<0.68) and sum(co[i].z for i in f)/len(f)>.008]); st['kind']='sandals'
    b=bmesh.new(); b.from_mesh(st.data); b.normal_update()
    for v in b.verts: v.co+=v.normal*0.003
    b.to_mesh(st.data); b.free()
    for g in body.vertex_groups: st.vertex_groups.new(name=g.name)
    for n,i in enumerate(used):
        for g in body.data.vertices[i].groups: st.vertex_groups[g.group].add([n],g.weight,'REPLACE')
    a=st.modifiers.new('a','ARMATURE'); a.object=rig; q=st.modifiers.new('q','SOLIDIFY'); q.thickness=.002; q.offset=1; u=st.modifiers.new('s','SUBSURF'); u.levels=1; items.append(st)
    b=bmesh.new(); dl=b.verts.layers.deform.verify(); so=bpy.data.meshes.new('sole'); sole=bpy.data.objects.new('sole',so); S.collection.objects.link(sole); sole['kind']='soles'
    for g in ('foot.L','foot.R'): sole.vertex_groups.new(name=g)
    zf=min(co[i].z for i in bs)
    for si in (1,-1):
        rows=[]
        for q2 in range(15):
            y=toe-.006+(ln+.012)*q2/14; xs=[co[i].x for i in bs if co[i].x*si>0 and co[i].z<zf+.045 and abs(co[i].y-y)<ln/11]; a0,a1=(min(xs)-.004,max(xs)+.004); mid=(a0+a1)/2; k2=.55 if q2 in(0,14) else .86 if q2 in(1,13) else 1; row=[]
            for zz2 in (zf+.003,zf-.011):
                for x in (a0,mid,a1): v=b.verts.new((mid+(x-mid)*k2,y,zz2)); v[dl][0 if si>0 else 1]=1; row.append(v)
            rows.append(row)
        for A2,B2 in zip(rows,rows[1:]):
            for c in ((0,1),(1,2),(2,5),(5,4),(4,3),(3,0)): b.faces.new((A2[c[0]],A2[c[1]],B2[c[1]],B2[c[0]]))
        for R2 in (rows[0],rows[-1]): b.faces.new((R2[0],R2[1],R2[4],R2[3])); b.faces.new((R2[1],R2[2],R2[5],R2[4]))
    bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(so); b.free(); a=sole.modifiers.new('a','ARMATURE'); a.object=rig; items.append(sole)
# the walk
act(rig); P=rig.pose.bones; S.frame_start=1; S.frame_end=95
def turn(bone,axis,deg):
    bpy.context.view_layer.update(); p=P[bone]; h=p.matrix.translation.copy(); p.matrix=Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,axis)@Matrix.Translation(-h)@p.matrix
for p in P: p.keyframe_insert('rotation_quaternion' if p.rotation_mode=='QUATERNION' else 'rotation_euler',frame=1); p.keyframe_insert('location',frame=1)
for s,q in(('.L',1),('.R',-1)):
    a=rig.data.bones['upperarm01'+s]; d=(rig.data.bones['lowerarm01'+s].head_local-a.head_local).normalized(); ang=math.degrees(math.atan2(-d.z,abs(d.x))); down=(80 if W else 78)-ang
    turn('upperarm01'+s,'Y',q*down); turn('upperarm01'+s,'X',q*(16 if W else 20)); turn('lowerarm01'+s,'X',(20 if q<0 else 30))
f=1 if W else 1.35
turn('upperleg01.L','X',-15*f); turn('lowerleg01.L','X',4); turn('foot.L','X',6*f); turn('upperleg01.R','X',10*f); turn('lowerleg01.R','X',16*f); turn('foot.R','X',9*f)
for n in('spine03',): turn(n,'Z',4)
turn('head','X',3)
for x in ['finger%d-%d%s'%(i,j,s) for i in(2,3,4,5) for j in(1,2,3) for s in('.L','.R')]:
    if x in P: turn(x,'Y',(1 if x.endswith('.L') else -1)*(17+3*int(x[6])))
for p in P: p.keyframe_insert('rotation_quaternion' if p.rotation_mode=='QUATERNION' else 'rotation_euler',frame=30); p.keyframe_insert('location',frame=30)
if W:
    c=body.modifiers.new('hit','COLLISION'); body.collision.thickness_outer=0.006; body.collision.cloth_friction=8
    from mathutils.kdtree import KDTree
    S.frame_set(1); bc=[body.matrix_world@v.co for v in (body.data.shape_keys and body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data or body.data).vertices]; bc=co; bs=sorted(group('body')|ti); kd=KDTree(len(bs))
    for n,i in enumerate(bs): kd.insert(co[i],n)
    kd.balance()
    for g in body.vertex_groups: k.vertex_groups.new(name=g.name)
    pin=k.vertex_groups.new(name='pin')
    for v in k.data.vertices:
        _,n,_=kd.find(v.co)
        for g in body.data.vertices[bs[n]].groups: k.vertex_groups[g.group].add([v.index],g.weight,'REPLACE')
        t2=min(1,max(0,(v.co.z-(neck.z-.115))/.05)); dn=abs(v.co.x); w2=t2*min(1,max(0,(.17-dn)/.04))
        if dn>.2 and v.co.z>hip+.15: w2=max(w2,.3)
        if w2>0: pin.add([v.index],w2,'REPLACE')
    a=k.modifiers.new('a','ARMATURE'); a.object=rig
    c=k.modifiers.new('cloth','CLOTH'); c.settings.vertex_group_mass='pin'; c.settings.pin_stiffness=1; q=c.settings; q.quality=5; q.mass=0.18; q.tension_stiffness=14; q.compression_stiffness=14; q.shear_stiffness=6; q.bending_stiffness=0.12; q.air_damping=1.5; c.collision_settings.collision_quality=3; c.collision_settings.distance_min=0.003; c.collision_settings.use_self_collision=False; c.point_cache.frame_start=1; c.point_cache.frame_end=95
import time; t=time.time()
for fr in range(1,(66 if W else 30)+1): S.frame_set(fr); bpy.context.evaluated_depsgraph_get()
print('sim',round(time.time()-t,1))
# still copies
for o in items:
    for x in o.modifiers:
        if x.type=='SUBSURF' and o['kind']=='clothes': x.levels=max(1,x.render_levels)
dg=bpy.context.evaluated_depsgraph_get(); body['kind']='skin'; done=[]
bsub=body.modifiers.new('sub','SUBSURF'); bsub.levels=1
dg=bpy.context.evaluated_depsgraph_get()
for o in [body]+items:
    e=o.evaluated_get(dg); me=bpy.data.meshes.new_from_object(e,depsgraph=dg); me.transform(o.matrix_world); n=bpy.data.objects.new(who+'_'+o['kind']+('_'+o.name.split('.')[-1] if o['kind']=='clothes' else ''),me); n['kind']=o['kind']; S.collection.objects.link(n); done.append(n); print(n.name,len(me.polygons),[l.name for l in me.uv_layers],[x.name for x in me.materials])
if W: # bindi, on the skin between the brows
    br=[o for o in done if o['kind']=='eyebrows'][0]; z0=sum(v.co.z for v in br.data.vertices)/len(br.data.vertices)+.013; sk1=done[0]; bpy.context.view_layer.update(); hit,p1,n1,_=sk1.ray_cast(Vector((0,-1,z0)),Vector((0,1,0))); bpy.ops.mesh.primitive_uv_sphere_add(radius=.0036,segments=16,ring_count=8); bd=bpy.context.object; me=bd.data; me.transform(Matrix.Translation(p1)@n1.to_track_quat('Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((1,1,.25,1))); bd['kind']='bindi'; bd.name='woman_bindi'; done.append(bd); print('bindi',hit,p1)
lo=min(v.co.z for o in done for v in o.data.vertices); print('low',lo,'top',max(v.co.z for o in done for v in o.data.vertices))
for o in done:
    for v in o.data.vertices: v.co.z-=lo
for o in list(S.objects):
    if o not in done: bpy.data.objects.remove(o)
# plain materials
def mat(name,img=None,col=(1,1,1),rough=.6,alpha=False):
    x=bpy.data.materials.new(who+'_'+name); x.use_nodes=True; nt=x.node_tree; p=nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=rough; p.inputs['Base Color'].default_value=(*col,1)
    if img:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img); nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
    return x
import glob
def dif(kind,name): 
    d=A(kind,name); fs=[f for f in glob.glob(d+'/*.mhmat')]; tx=[l.split(None,1)[1].strip() for l in open(fs[0]) if l.startswith('diffuseTexture')]; p=os.path.normpath(os.path.join(d,tx[0])); return p if os.path.exists(p) else os.path.join(d,os.path.basename(tx[0]))
eye=os.path.dirname(out)+'/eyes_dark.png'
for o in done:
    kd=o['kind']; me=o.data; me.materials.clear()
    if kd=='skin': x=mat('skin',os.path.dirname(out)+'/skin_'+who+'.jpg',rough=.55)
    elif kd=='eyes': x=mat('eyes',eye,rough=.1,alpha=True)
    elif kd=='eyebrows': x=mat('eyebrows',dif('eyebrows','eyebrow010' if W else 'eyebrow001'),alpha=True)
    elif kd=='eyelashes': x=mat('eyelashes',dif('eyelashes','eyelashes01' if W else 'eyelashes02'),alpha=True)
    elif kd=='hair': x=mat('hair',dif('hair','braid01' if W else 'short04'),rough=.45,alpha=True)
    elif kd=='kurti': x=mat('kurti',col=(.3,.02,.05),rough=.9)
    elif kd=='bindi': x=mat('bindi',col=(.35,.005,.01),rough=.5)
    elif kd in('sandals','soles'): x=mat(kd,col=(.09,.04,.02),rough=.7)
    elif kd=='leggings': x=mat('leggings',col=(.6,.52,.36),rough=.9)
    else: n='shoes04' if 'shoes' in o.name else 'male_casualsuit03'; x=mat(n,dif('clothes',n),rough=.85)
    me.materials.append(x)
    for p in me.polygons: p.material_index=0; p.use_smooth=True
bpy.ops.wm.save_as_mainfile(filepath=out+'.blend')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=out+'.glb',export_format='GLB',use_selection=True,export_image_format='AUTO',export_apply=False,export_animations=False)
# look
w=S.world or bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.7,.85,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=3; l.rotation_euler=(.9,.2,-.6); S.collection.objects.link(l)
cm=bpy.data.objects.new('c',bpy.data.cameras.new('c')); S.collection.objects.link(cm); S.camera=cm; S.render.engine='CYCLES'; S.cycles.samples=12; S.cycles.use_denoising=True; S.render.resolution_x=500; S.render.resolution_y=900
def shot(n,p,t,lens): cm.location=p; cm.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); cm.data.lens=lens; S.render.filepath=out+n; bpy.ops.render.render(write_still=True)
shot('_a.png',(1.4,-4,1.4),(0,0,.86),60); shot('_b.png',(-2,3.6,1.4),(0,0,.86),60); S.render.resolution_y=560; shot('_c.png',(.35,-1.2,1.6),(0,-.05,1.5 if W else 1.6),65)
