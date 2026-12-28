import bpy,sys,os,math,bmesh,random,glob,time
from mathutils import Vector,Matrix,noise
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
i,out=int(sys.argv[sys.argv.index('--')+1]),sys.argv[-1]; base=os.path.dirname(os.path.dirname(out)); U=L.get_user_data(''); A=lambda *p:os.path.join(U,*p)
C={0:dict(age=.58,weight=.55,hair='short04',suit='male_casualsuit03',legs='male_casualsuit01',half=1,feet='shoes04',tache=1,pose='walk',step=1.3),
 3:dict(age=.42,weight=.45,hair='short02',suit='male_casualsuit06',legs='male_casualsuit01',shorts=1,pose='walk',step=1.2),
 4:dict(age=.72,weight=.8,muscle=.4,hair='short04',suit='male_casualsuit01',half=1,feet='shoes04',tache=1,pose='talk'),
 5:dict(age=.45,weight=.5,hair='short01',suit='male_casualsuit06',legs='male_casualsuit01',feet='shoes05',pose='phone'),
 7:dict(age=.74,weight=.62,hair='short04',suit='male_casualsuit01',half=1,cap=1,tache=1,pose='stand'),
 9:dict(age=.5,weight=.55,hair='short01',suit='male_casualsuit06',legs='male_casualsuit01',feet='shoes05',tache=1,pose='walk',step=1.35),
 1:dict(w=1,age=.52,weight=.53,hair='braid',dress='kurti',pose='walk',step=1),
 2:dict(w=1,age=.74,weight=.66,hair='bun',dress='saree',pose='walk',step=.6),
 6:dict(w=1,age=.6,weight=.64,hair='bun',dress='kurti',pose='stand'),
 8:dict(w=1,age=.42,weight=.48,hair='braid',dress='frock',pose='walk',step=.9),
 10:dict(age=.25,weight=.45,hair='short02',suit='male_casualsuit01',half=1,shorts=1,feet='shoes04',pose='walk',step=1.1),
 11:dict(w=1,age=.9,weight=.6,hair='bun',dress='saree',pose='walk',step=.45),
 12:dict(w=1,age=.47,weight=.42,hair='braid',dress='kurti',pose='walk',step=1.1),
 13:dict(w=1,age=.4,weight=.45,hair='braid',own='female_casualsuit01',feet='shoes05',pose='phone'),
 14:dict(age=.92,weight=.55,hair='short04',suit='male_casualsuit01',half=1,pose='walk',step=.7),
 15:dict(age=.44,weight=.6,muscle=.6,hair='short02',suit='male_casualsuit06',legs='male_casualsuit01',feet='shoes05',pose='talk'),
 16:dict(age=.62,weight=.75,hair='short04',suit='male_casualsuit01',feet='shoes04',tache=1,pose='walk',step=1.1),
 17:dict(w=1,age=.63,weight=.72,hair='bun',dress='frock',pose='stand')}[i]
W='w' in C; dress=C.get('dress'); rnd=random.Random(i*7+3); S=bpy.context.scene
for o in list(S.objects): bpy.data.objects.remove(o)
m=T.get_default_macro_info_dict(); m.update(gender=0.0 if W else 1.0,age=C['age'],muscle=C.get('muscle',.45),weight=C['weight'],height=(.45 if W else .48)+rnd.uniform(-.05,.05),proportions=.55); a0=rnd.uniform(.12,.28); m['race'].update(asian=a0,african=.24,caucasian=1-a0-.24)
body=H.create_human(scale=0.1,macro_detail_dict=m); body.name='p%d'%i
def target(f,w):
    n=os.path.basename(f).split('.')[0]; T.load_target(body,f,weight=w,name=n)
TD=L.get_mpfb_data('targets')
for nm,wt in (('mouth-corner-puller',.42 if i in(1,3,5,8) else .25),('eye-left-slit',.1),('eye-right-slit',.1)): target(glob.glob(TD+'/expression/units/caucasian/'+nm+'.target.gz')[0],wt)
for part,n in (('nose',3),('mouth',2),('chin',2),('head',1),('forehead',1),('eyebrows',1)): # a face of their own
    fs=sorted(f for f in glob.glob(TD+'/'+part+'/*.target.gz') if not os.path.basename(f).startswith(('l-','r-')) and not any(q in f for q in('trans','age','fat','cleft','square','angle')))
    for f in rnd.sample(fs,min(n,len(fs))): target(f,rnd.uniform(.15,.42))
rig=H.add_builtin_rig(body,'default'); items=[]
def add(kind,name,sub=1):
    o=H.add_mhclo_asset(A(kind,name,name+'.mhclo'),body,asset_type={'clothes':'Clothes','hair':'Hair','eyes':'Eyes','eyebrows':'Eyebrows','eyelashes':'Eyelashes'}[kind],subdiv_levels=sub,material_type='MAKESKIN'); o['kind']=kind; items.append(o)
    for x in o.modifiers:
        if x.type=='SUBSURF': x.levels=x.render_levels
    return o
def coords(o):
    d=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(d); me=e.to_mesh(); r=[o.matrix_world@v.co for v in me.vertices]; e.to_mesh_clear(); return r
masks=[x for x in body.modifiers if x.type=='MASK']
for x in masks: x.show_viewport=False
bpy.context.view_layer.update(); co=coords(body)
for x in masks: x.show_viewport=True
gi={g.name:g.index for g in body.vertex_groups}
def group(n): k=gi[n]; return {v.index for v in body.data.vertices if any(g.group==k and g.weight>.5 for g in v.groups)}
F=[tuple(p.vertices) for p in body.data.polygons]; bs,ti,sk,lips,scalp=(group(n) for n in('body','helper-tights','helper-skirt','lips','scalp')); BF=[f for f in F if all(q in bs for q in f)]; TF=[f for f in F if all(q in ti for q in f)]; SF=[f for f in F if all(q in sk for q in f)]
cen=lambda f: sum((co[q] for q in f),Vector())/len(f)
B=rig.data.bones; J=lambda n: B[n].head_local.copy(); elbow,wrist,shou,neck=J('lowerarm01.L'),J('wrist.L'),J('upperarm01.L'),J('neck01'); hip,knee=J('upperleg01.L').z,J('lowerleg01.L').z
mir=lambda c: Vector((abs(c.x),c.y,c.z)); ua=(elbow-shou).normalized(); la=(wrist-elbow).normalized()
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def new(name,faces):
    me=bpy.data.meshes.new(name); used=sorted({q for f in faces for q in f}); mp={q:k for k,q in enumerate(used)}; me.from_pydata([co[q] for q in used],[],[[mp[q] for q in f] for f in faces]); o=bpy.data.objects.new(name,me); S.collection.objects.link(o); return o,used
def inflate(o,fn):
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.normal_update(); c=[v.co+v.normal*fn(v.co) for v in b.verts]
    for v,q in zip(b.verts,c): v.co=q
    b.to_mesh(o.data); b.free()
def follow(o,used=None,only=None):
    for g in body.vertex_groups: o.vertex_groups.new(name=g.name)
    if only: o.vertex_groups[only].add(range(len(o.data.vertices)),1,'REPLACE')
    else:
        if used is None:
            bb=sorted(bs|ti); kd=KDTree(len(bb))
            for n,q in enumerate(bb): kd.insert(co[q],n)
            kd.balance(); used=[bb[kd.find(v.co)[1]] for v in o.data.vertices]
        for n,q in enumerate(used):
            for g in body.data.vertices[q].groups: o.vertex_groups[g.group].add([n],g.weight,'REPLACE')
    a=o.modifiers.new('a','ARMATURE'); a.object=rig
def layer(name,faces,off,kind,sub=1,thick=0):
    o,u=new(name,faces); inflate(o,off if callable(off) else lambda c:off); follow(o,u); 
    if thick: q=o.modifiers.new('t','SOLIDIFY'); q.thickness=thick; q.offset=1
    if sub: o.modifiers.new('s','SUBSURF').levels=sub
    o['kind']=kind; items.append(o); return o
def cutfaces(o,test):
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[f for f in b.faces if test(o.matrix_world@f.calc_center_median())],context='FACES'); b.to_mesh(o.data); b.free()
def solidmesh(name,verts,faces,kind,only='head'):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); o=bpy.data.objects.new(name,me); S.collection.objects.link(o); follow(o,only=only); o['kind']=kind; items.append(o); return o
add('eyes','high-poly',0); eb='eyebrow010' if W else ('eyebrow001','eyebrow002','eyebrow003')[i%3]; el='eyelashes01' if W else 'eyelashes02'; add('eyebrows',eb,0); add('eyelashes',el,0)
sz0,sy1=min(co[q].z for q in scalp),max(co[q].y for q in scalp); top=max(co[q].z for q in scalp); hp=[C['hair']]
if W:
    cap=add('hair','ponytail01',0); cutfaces(cap,lambda c:c.y>sy1+.013 or c.z<sz0-.004); hp=['ponytail01']
    if C['hair']=='braid': br=add('hair','braid01',0); br['kind']='plait'; hp.append('braid01'); cutfaces(br,lambda c:not(c.z<sz0+.03 and abs(c.x)<.05 and c.y>sy1-.055))
    else: # a coiled bun low on the back of the head
        vs,fs=[],[]; n=150; k=10; zc=sz0+.075; yb=max(co[q].y for q in scalp if abs(co[q].z-zc)<.02)
        for a in range(n):
            t=a/(n-1); an=t*math.pi*5.2; R=.036*(1-t)**.75+.002; c=Vector((math.cos(an)*R,yb+.004+.03*t**.8,zc+math.sin(an)*R)); rr=.0165*(1-.25*t); rad=Vector((math.cos(an),0,math.sin(an)))
            for q in range(k): x=q/k*2*math.pi; vs.append(c+rad*math.cos(x)*rr+Vector((0,1,0))*math.sin(x)*rr)
        fs=[(a*k+q,a*k+(q+1)%k,(a+1)*k+(q+1)%k,(a+1)*k+q) for a in range(n-1) for q in range(k)]; solidmesh('bun',vs,fs,'bun')
else:
    h=add('hair',C['hair'],0)
    if 'cap' in C: cutfaces(h,lambda c:c.z>top-.055+(c.y)*.0)
# ---- what the men wear
def parts(o,one=False): # which piece a face belongs to: 0 shirt, 1 trousers, 2 other
    b=bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); seen={}; 
    for f0 in b.faces:
        if f0 in seen: continue
        st=[f0]; seen[f0]=0; comp=[f0]
        while st:
            for e in st.pop().edges:
                for g in e.link_faces:
                    if g not in seen: seen[g]=0; comp.append(g); st.append(g)
        z=[v.co.z for f in comp for v in f.verts]; lo,hi=min(z),max(z); k=2 if hi<.2 else 1 if lo<knee-.1 else 0
        for f in comp: seen[f]=k
    r=[seen[f] for f in b.faces]
    if one: # this outfit is one joined piece: tell its parts by where they lie in the picture
        uv=b.loops.layers.uv.active; r=[]
        for f in b.faces:
            u=sum(l[uv].uv.x for l in f.loops)/len(f.loops)*600; v=600-sum(l[uv].uv.y for l in f.loops)/len(f.loops)*600; r.append(1 if 216<u<427 else 2 if (u<186 and v<186) or (430<u<528 and v<118) else 0)
    r=[1 if k!=1 and .16<f.calc_center_median().z<hip-.12 else k for f,k in zip(b.faces,r)]; b.free(); return r
def piece(name,want,cut=None,kind='shirt',flat=None):
    o=add('clothes',name,0); pt=parts(o,name.endswith('01')); b=bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); bmesh.ops.delete(b,geom=[f for f,k in zip(b.faces,pt) if k!=want or cut and cut(f.calc_center_median())],context='FACES'); 
    if flat: # the cut edge, made straight
        for v in b.verts:
            if v.is_boundary: flat(v)
    print(name,want,len(b.faces),'of',len(pt)); b.to_mesh(o.data); b.free(); o['kind']=kind
    for x in [x for x in o.modifiers if x.type=='SUBSURF']: o.modifiers.remove(x)
    
    if i==0 and want==0: q=o.modifiers.new('d','DISPLACE'); q.strength=.007; q.mid_level=0
    q=o.modifiers.new('t','SOLIDIFY'); q.thickness=.0022; q.offset=0; o.modifiers.new('sub','SUBSURF').levels=1; return o
bare=set()
if not W:
    sl=shou+(elbow-shou)*.8; past=lambda c:(lambda q:q.x>.2 and c.z>hip+.1 and (q-sl).dot(ua)>0)(mir(c)); sc=knee+.03
    def fsl(v):
        q=mir(v.co); d=(q-sl).dot(ua)
        if q.x>.2 and v.co.z>hip+.1 and abs(d)<.035: q-=ua*d; v.co=Vector((math.copysign(q.x,v.co.x),q.y,q.z))
    def fsh(v):
        if abs(v.co.z-sc)<.04: v.co.z=sc
    piece(C['suit'],0,past if 'half' in C else None,flat=fsl if 'half' in C else None); piece(C.get('legs',C['suit']),1,(lambda c:c.z<sc) if 'shorts' in C else None,'trousers',fsh if 'shorts' in C else None)
    if 'feet' in C: sh=add('clothes',C['feet'],1); sh['kind']='shoes'; cutfaces(sh,lambda c:c.z>.13)
    # skin shows again where the cloth was cut away
    ks=shou+(elbow-shou)*(.68 if 'half' in C else .5); 
    for g in body.vertex_groups:
        if not g.name.startswith('Delete'): continue
        for q in bs:
            c=co[q]; a=mir(c)
            if (a.x>.2 and c.z>hip+.1 and (a-ks).dot(ua)>0) or ('shorts' in C and c.z<sc+.05) or c.z<.1 and 'feet' not in C and 'shoes' not in g.name:
                try: g.remove([q])
                except RuntimeError: pass
lz=max(co[q].z for q in lips); ly=min(co[q].y for q in lips)
if 'tache' in C:
    fs=[f for f in BF if (lambda c:abs(c.x)<.031 and lz-.0005-abs(c.x)*.22<c.z<lz+.0125-abs(c.x)*.25 and c.y<ly+.03)(cen(f))]; print('tache',len(fs))
    o,u=new('tache',fs); follow(o,u); o.modifiers.move(0,0); q=o.modifiers.new('s','SUBSURF'); q.levels=3; act(o); bpy.ops.object.modifier_move_to_index(modifier='s',index=0); bpy.ops.object.modifier_apply(modifier='s')
    b=bmesh.new(); b.from_mesh(o.data); b.normal_update(); e={v for v in b.verts if v.is_boundary}; dp={v:0 for v in e}; fr=list(e)
    for r in range(1,5):
        fr=[w for v in fr for w in (x.other_vert(v) for x in v.link_edges) if w not in dp and not dp.update({w:r})]
    mv=[(v,v.co+v.normal*(.0003+.0004*min(dp.get(v,5),5)+.0008*noise.noise(Vector((v.co.x*1500,v.co.z*250,i))))) for v in b.verts]
    for v,c in mv: v.co=c
    b.to_mesh(o.data); b.free(); o['kind']='tache'; items.append(o)
if 'cap' in C:
    z0=top-.08; fs=[f for f in BF if max(co[q].z for q in f)>z0-.03]; c,u=new('cap',fs); inflate(c,lambda v:.0115+.004*min(1,max(0,(v.z-z0)/.06))); b=bmesh.new(); b.from_mesh(c.data); bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(0,0,z0),plane_no=(0,-.1,1),clear_inner=True)
    for _ in range(3): bmesh.ops.smooth_vert(b,verts=[v for v in b.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bmesh.ops.subdivide_edges(b,edges=b.edges[:],cuts=3,use_grid_fill=True); bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>4])
    for _ in range(10): bmesh.ops.smooth_vert(b,verts=[v for v in b.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    b.normal_update(); tp=max(b.verts,key=lambda v:v.co.z).co.copy(); ym=(min(v.co.y for v in b.verts)+max(v.co.y for v in b.verts))/2; mv=[] # six panels, their seams, a button
    for v in b.verts:
        a=math.atan2(v.co.x,-(v.co.y-ym)); d=abs((a/(math.pi/3)+.5)%1-.5)*math.pi/3*Vector((v.co.x,v.co.y-ym)).length; mv.append((v,v.co-v.normal*.0022*math.exp(-(d/.0028)**2)-Vector((0,0,.006*max(0,(v.co.z-z0)/(tp.z-z0))))))
    for v,c0 in mv: v.co=c0
    bmesh.ops.create_uvsphere(b,u_segments=12,v_segments=8,radius=.007,matrix=Matrix.Translation((0,ym,tp.z-.006))); b.normal_update(); CT=BVHTree.FromBMesh(b); b.to_mesh(c.data); b.free(); follow(c,only='head'); c['kind']='cap'; items.append(c); q=c.modifiers.new('t','SOLIDIFY'); q.thickness=.0025; q.offset=1; c.modifiers.new('s','SUBSURF').levels=1
    vs,fs2=[],[]; n=18; hw=.066
    for r in range(6):
        for a in range(n+1): t=(a/n-.5)*2; x=t*hw; h=CT.ray_cast(Vector((x,-2,z0+.012)),Vector((0,1,0)))[0]; y0=h.y+.004 if h else 0; vs.append((x,y0-(r/5)*.1*(1-abs(t)**2.6),z0+.008-(r/5)*.016*(1-abs(t)**2)-.010*t*t))
    fs2=[(r*(n+1)+a,r*(n+1)+a+1,(r+1)*(n+1)+a+1,(r+1)*(n+1)+a) for r in range(5) for a in range(n)]; v=solidmesh('visor',vs,fs2,'cap'); q=v.modifiers.new('t','SOLIDIFY'); q.thickness=.003; v.modifiers.new('s','SUBSURF').levels=1
# ---- sandals
if W and C.get('own'): # an outfit worn as it comes
    add('clothes',C['own'],1)['kind']='own'; sh=add('clothes',C['feet'],1); sh['kind']='shoes'; cutfaces(sh,lambda c:c.z>.13)
if 'feet' not in C:
    low=[co[q] for q in bs if co[q].z<.05 and abs(co[q].x)<.25]; toe,heel=min(c.y for c in low),max(c.y for c in low); ln=heel-toe; fr=lambda f:(cen(f).y-toe)/ln; layer('straps',[f for f in BF if max(co[q].z for q in f)<.12 and (.24<fr(f)<.40 or W and .60<fr(f)<.68) and cen(f).z>.008],.003,'sandals',1,.002)
    zf=min(co[q].z for q in bs); b=bmesh.new(); dl=b.verts.layers.deform.verify(); so=bpy.data.meshes.new('sole'); sole=bpy.data.objects.new('sole',so); S.collection.objects.link(sole); sole['kind']='soles'
    for g in ('foot.L','foot.R'): sole.vertex_groups.new(name=g)
    for si in (1,-1):
        rows=[]
        for q2 in range(15):
            y=toe-.006+(ln+.012)*q2/14; xs=[co[q].x for q in bs if co[q].x*si>0 and co[q].z<zf+.045 and abs(co[q].y-y)<ln/11]; l0,l1=min(xs)-.004,max(xs)+.004; md=(l0+l1)/2; k2=.55 if q2 in(0,14) else .86 if q2 in(1,13) else 1; row=[]
            for z in (zf+.003,zf-.011):
                for x in (l0,md,l1): v=b.verts.new((md+(x-md)*k2,y,z)); v[dl][0 if si>0 else 1]=1; row.append(v)
            rows.append(row)
        for A2,B2 in zip(rows,rows[1:]):
            for c in ((0,1),(1,2),(2,5),(5,4),(4,3),(3,0)): b.faces.new((A2[c[0]],A2[c[1]],B2[c[1]],B2[c[0]]))
        for R2 in (rows[0],rows[-1]): b.faces.new((R2[0],R2[1],R2[4],R2[3])); b.faces.new((R2[1],R2[2],R2[5],R2[4]))
    bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(so); b.free(); sole.modifiers.new('a','ARMATURE').object=rig; items.append(sole)
# ---- what the women wear
cloth=None
if dress in('kurti','frock'):
    kn=dress=='kurti'; cut=elbow+la*.05 if kn else shou+(elbow-shou)*.62; ax=la if kn else ua; hem=knee+(.02 if kn else .055); arm=lambda c:mir(c).x>.19 and c.z>hip+.1
    tp,_=new('top',[f for f in TF if cen(f).z>hip-.06 and not(arm(cen(f)) and (mir(cen(f))-cut).dot(ax)>=0)]); bt,_=new('bot',[f for f in SF if hem-.03<cen(f).z<hip+.13])
    for o,off,fl in((tp,.014,0),(bt,.02,.07 if kn else .3)):
        inflate(o,lambda c:off+max(0,hip+.05-c.z)*fl); b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.holes_fill(b,edges=[e for e in b.edges if e.is_boundary],sides=0); bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>4]); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(o.data); b.free()
    act(tp); bt.select_set(True); bpy.ops.object.join(); k=tp; r=k.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.0088; bpy.ops.object.modifier_apply(modifier='r'); b=bmesh.new(); b.from_mesh(k.data); b.normal_update(); zb=min(v.co.z for v in b.verts); dead=[]
    for f in b.faces:
        c=f.calc_center_median(); q=mir(c); n=f.normal; nq=Vector((n.x*(1 if c.x>0 else -1),n.y,n.z)); s=(q-cut).dot(ax)
        if c.z<zb+.016 or arm(c) and (s>-.004 and nq.dot(ax)>.3 or s>.012): dead.append(f)
        elif Vector((c.x,(c.y-neck.y+.012)*.86)).length<.08 and c.z>neck.z-.075-.05*max(0,-(c.y-neck.y))/.08: dead.append(f)
        elif kn and c.z<hip-.03 and abs(n.x)>.8 and abs(c.y-(neck.y+.01))<.006: dead.append(f)
    bmesh.ops.delete(b,geom=dead,context='FACES'); left=set(b.verts); pp=[]
    while left:
        st=[left.pop()]; pt=list(st)
        while st:
            for e in st.pop().link_edges:
                for v in e.verts:
                    if v in left: left.remove(v); st.append(v); pt.append(v)
        pp.append(pt)
    pp.sort(key=len,reverse=True); print('pieces',[len(p) for p in pp][:5]); bmesh.ops.delete(b,geom=[v for p in pp[1:] for v in p],context='VERTS')
    for _ in range(14):
        mv={v:sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),Vector())/max(1,sum(e.is_boundary for e in v.link_edges)) for v in b.verts if v.is_boundary}
        for v,c in mv.items(): v.co=v.co.lerp(c,.5)
    b.to_mesh(k.data); b.free(); act(k); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.vertices_smooth(factor=.5,repeat=4); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT'); k['kind']=dress; items.append(k); cloth=k
    if kn: layer('leggings',[f for f in TF if hip+.08>cen(f).z>.1],lambda c:.0035 if c.z<knee+.06 else .0008,'leggings',2)
if dress=='saree':
    ub=neck.z-.27; mid=shou+(elbow-shou)*.55; bl=layer('blouse',[f for f in TF if cen(f).z>ub and not(mir(cen(f)).x>.17 and (mir(cen(f))-mid).dot(ua)>0) and not Vector((cen(f).x,(cen(f).y-neck.y+.012)*.86)).length<.076],.005,'blouse',2,.002)
    b=bmesh.new(); b.from_mesh(bl.data)
    for _ in range(10):
        mv={v:sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),Vector())/2 for v in b.verts if sum(e.is_boundary for e in v.link_edges)==2}
        for v,c in mv.items(): v.co=v.co.lerp(c,.5)
    b.to_mesh(bl.data); b.free()
    wz=hip+.135; k,_=new('skirt',[f for f in SF if .1<cen(f).z<wz]); b=bmesh.new(); b.from_mesh(k.data); bmesh.ops.subdivide_edges(b,edges=b.edges,cuts=3,use_grid_fill=True); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.normal_update(); zl=min(v.co.z for v in b.verts); mv=[]
    for v in b.verts:
        dn=min(1,max(0,(wz-v.co.z)/(wz-zl))); fr2=max(0,1-abs(v.co.x-.01)/.1) if v.co.y<neck.y else 0; an=math.atan2(v.co.x,-(v.co.y-neck.y)); mv.append((v,v.co+v.normal*(.009+.022*dn+min(1,fr2*2)*(.003+.013*dn)*math.sin(v.co.x*230)+(1-min(1,fr2*2))*.009*dn*math.sin(an*7+v.co.z*3))))
    for v,c in mv: v.co=c
    for v in b.verts: v.co.z=wz-(wz-v.co.z)*((wz-.045)/(wz-zl)) if zl>.045 else v.co.z
    uv=b.loops.layers.uv.new('uv'); zl=min(v.co.z for v in b.verts)
    for f in b.faces:
        for lp in f.loops: c=lp.vert.co; an=math.atan2(c.x,-(c.y-neck.y)); fa=math.atan2(f.calc_center_median().x,-(f.calc_center_median().y-neck.y)); an=an+(2*math.pi if an-fa<-3 else -2*math.pi if an-fa>3 else 0); lp[uv].uv=(an*.2,(c.z-zl))
    b.to_mesh(k.data); b.free(); k['kind']='saree'; items.append(k); cloth=k
# ---- the pose
act(rig); P=rig.pose.bones; END=30; LAST=66 if W else 30; S.frame_start=1; S.frame_end=LAST; Mx=Matrix
def turn(bone,axis,deg):
    bpy.context.view_layer.update(); p=P[bone]; h=p.matrix.translation.copy(); p.matrix=Mx.Translation(h)@Mx.Rotation(math.radians(deg),4,axis)@Mx.Translation(-h)@p.matrix
def key(fr):
    for p in P: p.keyframe_insert('rotation_quaternion' if p.rotation_mode=='QUATERNION' else 'rotation_euler',frame=fr); p.keyframe_insert('location',frame=fr)
key(1); po=C['pose']; f=C.get('step',0); wk=po=='walk'
for s,q in(('.L',1),('.R',-1)):
    d=(B['lowerarm01'+s].head_local-B['upperarm01'+s].head_local).normalized(); turn('upperarm01'+s,'Y',q*((80 if W else 77 if i==4 else 79)-math.degrees(math.atan2(-d.z,abs(d.x)))))
    busy=q<0 and po in('phone','talk'); sw=(15 if W else 19)*f*q if wk else 3; turn('upperarm01'+s,'X',-(28 if po=='phone' else 14) if busy else sw)
    turn('lowerarm01'+s,'X',(-62 if po=='phone' else -34) if busy else (20 if q<0 else 30) if wk else 30)
    if busy: turn('lowerarm01'+s,'Z',28 if po=='phone' else 12)
    for x in ['finger%d-%d%s'%(a,j,s) for a in(2,3,4,5) for j in(1,2,3)]:
        if x in P and not busy: turn(x,'Y',q*(17+3*int(x[6])))
if wk: turn('upperleg01.L','X',-15*f); turn('lowerleg01.L','X',4); turn('foot.L','X',6*f); turn('upperleg01.R','X',10*f); turn('lowerleg01.R','X',16*f); turn('foot.R','X',9*f); turn('spine03','Z',4)
else: turn('upperleg01.L','Y',7); turn('upperleg01.R','Y',-6); turn('foot.L','Y',-7); turn('foot.R','Y',6); turn('spine03','Y',2.5); turn('spine01','Y',-2.5)
turn('head','X',20 if po=='phone' else 3); turn('head','Z',{4:-12,7:9,6:14,9:-6}.get(i,0)); key(END)
for a in bpy.data.actions: pass
if cloth:
    fa={g.index for g in body.vertex_groups if g.name.startswith(('lowerarm','wrist','finger','metacarpal'))}; hd2={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in fa)>.4}; ht,u=new('hit',[f for f in BF if not any(q in hd2 for q in f)]); print('hands off',len(hd2)); follow(ht,u); ht.modifiers.new('hit','COLLISION'); ht.collision.thickness_outer=.006; ht.collision.cloth_friction=8; k=cloth; follow(k); pin=k.vertex_groups.new(name='pin')
    for v in k.data.vertices:
        if dress=='saree': w2=min(1,max(0,(v.co.z-(wz-.07))/.04))
        else:
            dn=abs(v.co.x); w2=min(1,max(0,(v.co.z-(neck.z-.115))/.05))*min(1,max(0,(.17-dn)/.04)); 
            if dn>.2 and v.co.z>hip+.15: w2=max(w2,.3)
        if w2>0: pin.add([v.index],w2,'REPLACE')
    c=k.modifiers.new('cloth','CLOTH'); q=c.settings; q.vertex_group_mass='pin'; q.pin_stiffness=1; q.quality=5; q.mass=.18; q.tension_stiffness=q.compression_stiffness=14; q.shear_stiffness=6; q.bending_stiffness=.5 if dress=='saree' else .12; q.air_damping=1.5; c.collision_settings.collision_quality=3; c.collision_settings.distance_min=.003; c.point_cache.frame_start=1; c.point_cache.frame_end=LAST
t=time.time()
for fr in range(1,LAST+1): S.frame_set(fr); bpy.context.evaluated_depsgraph_get()
print('sim',round(time.time()-t,1)); body.modifiers.new('sub','SUBSURF').levels=1; body['kind']='skin'; done=[]; dg=bpy.context.evaluated_depsgraph_get()
def keep(me,kind): n=bpy.data.objects.new('p%d_%s'%(i,kind),me); n['kind']=kind; S.collection.objects.link(n); done.append(n); return n
for o in [body]+items: me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg); me.transform(o.matrix_world); keep(me,o['kind'])
D=lambda k:[o for o in done if o['kind']==k]; tree=lambda os: BVHTree.FromPolygons(*(lambda V,P2:(V,P2))(*__import__('functools').reduce(lambda a,o:(a[0]+[v.co.copy() for v in o.data.vertices],a[1]+[tuple(q+len(a[0]) for q in p.vertices) for p in o.data.polygons]),os,([],[]))))
if dress in('kurti','frock'): # clean hems, never inside the skin
    ko=D(dress)[0]; TR=tree([done[0]]); b=bmesh.new(); b.from_mesh(ko.data); dp={v:0 for v in b.verts if v.is_boundary}; fr=list(dp)
    for r in range(1,6):
        nx=[]
        for v in fr:
            for e in v.link_edges:
                o=e.other_vert(v)
                if o not in dp: dp[o]=r; nx.append(o)
        fr=nx
    for _ in range(40):
        mv={}
        for v,r in dp.items():
            es=[e for e in v.link_edges if r or e.is_boundary]
            if es and not(r==0 and len(es)!=2): mv[v]=v.co.lerp(sum((e.other_vert(v).co for e in es),Vector())/len(es),.5*(1-r/6))
        for v,c in mv.items(): v.co=c
    for v in dp:
        p,n,_,d=TR.find_nearest(v.co)
        if p and (v.co-p).dot(n)<.006 and d<.03: v.co=p+n*.006
    b.to_mesh(ko.data); b.free(); ko.modifiers.new('s','SOLIDIFY').thickness=.0018
if dress=='saree': # the end of the cloth: across the front, over the left shoulder, down the back
    vv,pp2=[],[]
    for o in (D('skin')[0],D('blouse')[0],D('saree')[0]): # the trunk alone: no arms, no head
        n0=len(vv); vv+=[v.co.copy() for v in o.data.vertices]; pp2+=[tuple(q+n0 for q in p.vertices) for p in o.data.polygons if o['kind']=='saree' or abs(p.center.x)<.178 and p.center.z<P['neck01'].head.z+.035]
    TR=BVHTree.FromPolygons(vv,pp2); sh=P['upperarm01.L'].head; sx=sh.x*.62; nr=46; nc=26; G=[]; topz=TR.ray_cast(Vector((sx,sh.y,3)),Vector((0,0,-1)))[0].z; up=22
    for r in range(nr):
        row=[]
        for c in range(nc):
            v=c/(nc-1)-.5
            if r<up: t=r/(up-1); cx=-.03+(sx+.03)*t**1.15; cz=wz-.05+(topz-.035-wz+.05)*t; wd=.26-.12*t; dx,dz=1,-.35*math.sin(math.pi*t); x,z=cx+dx*v*wd,cz+dz*v*wd; h=TR.ray_cast(Vector((x,-2,z)),Vector((0,1,0)))[0]; y=h.y if h and h.y<sh.y+.06 else TR.find_nearest(Vector((x,sh.y-.04,z)))[0].y; row.append(Vector((x,y-.009,z)))
            elif r<up+5: t=(r-up+1)/6; x=sx+v*.14; an=math.pi*t; h=TR.ray_cast(Vector((x,sh.y,3)),Vector((0,0,-1)))[0]; row.append(Vector((x,sh.y-math.cos(an)*.055,(h.z if h else topz)+.008-(1-math.sin(an))*.022)))
            else: t=(r-up-5)/(nr-up-6); x=sx-.012*t+v*(.14+.07*t); z=topz-.03-t*.56; h=TR.ray_cast(Vector((x,2,z)),Vector((0,-1,0)))[0]; y=h.y+.01 if h else -9; pr=G[-1][c].y if r>up+5 else y; row.append(Vector((x,max(y,pr-.0025),z)))
        G.append(row)
    for _ in range(18): G=[[G[r][c] if r in(0,nr-1) else G[r][c].lerp((G[r-1][c]+G[r+1][c]+G[r][max(0,c-1)]+G[r][min(nc-1,c+1)])/4,.5) for c in range(nc)] for r in range(nr)]
    vs=[]
    for r in range(nr):
        for c in range(nc):
            p=G[r][c]; n=((G[min(nr-1,r+1)][c]-G[max(0,r-1)][c]).cross(G[r][min(nc-1,c+1)]-G[r][max(0,c-1)])).normalized(); hh=TR.find_nearest(p); 
            if (n.dot(hh[1])<0): n=-n
            q=p+n*(.005+.005*math.sin(c/(nc-1)*math.pi*9)); h2=TR.find_nearest(q)
            if (q-h2[0]).dot(h2[1])<.005: q=h2[0]+h2[1]*.006
            if 2<r<up:
                hh=TR.ray_cast(Vector((q.x,-2,q.z)),Vector((0,1,0)))[0]
                if hh and hh.y<sh.y+.05: q.y=min(q.y,hh.y-.007-.004*(1+math.sin(c/(nc-1)*math.pi*9)))
            if r<3: q=h2[0]+h2[1]*(-.012,-.002,.005)[r]
            vs.append(q)
    me=bpy.data.meshes.new('pallu'); me.from_pydata(vs,[],[(r*nc+c,r*nc+c+1,(r+1)*nc+c+1,(r+1)*nc+c) for r in range(nr-1) for c in range(nc-1)]); u=me.uv_layers.new(name='uv')
    for lp in me.loops: q=lp.vertex_index; u.data[lp.index].uv=((q%nc)/(nc-1),(q//nc)/(nr-1))
    o=keep(me,'pallu'); o.modifiers.new('t','SOLIDIFY').thickness=.0018; o.modifiers.new('s','SUBSURF').levels=1; D('saree')[0].modifiers.new('t','SOLIDIFY').thickness=.0018
if W and i not in(8,13,17):
    lpz=P['head'].head.z; br=D('eyebrows')[0]; z0=sum(v.co.z for v in br.data.vertices)/len(br.data.vertices)+.004; hit,p1,n1,_=(lambda r:(r[0] is not None,)+tuple(r[:3]))(tree([done[0]]).ray_cast(Vector((sum(v.co.x for v in br.data.vertices)/len(br.data.vertices),-1,z0)),Vector((0,1,0)))); bpy.ops.mesh.primitive_uv_sphere_add(radius=.0042,segments=16,ring_count=8); bd=bpy.context.object; me=bd.data; me.transform(Matrix.Translation(p1)@n1.to_track_quat('Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((1,1,.25,1))); bpy.data.objects.remove(bd); keep(me,'bindi')
if po=='phone':
    w0,f1=P['wrist.R'].head.copy(),P['finger3-1.R'].head.copy(); dr=(f1-w0).normalized(); hd=P['head'].tail; bpy.ops.mesh.primitive_cube_add(size=1); q=bpy.context.object; me=q.data; c=f1+dr*.02; look=(hd-c).normalized(); xx=dr.cross(look).normalized(); lk=xx.cross(dr); me.transform(Matrix.Translation(c+lk*.022)@Matrix((xx,dr,lk)).transposed().to_4x4()@Matrix.Diagonal((.073,.152,.009,1))); bpy.data.objects.remove(q); keep(me,'phone')
lo=min(v.co.z for o in done for v in o.data.vertices); print('low',lo)
for o in done:
    for v in o.data.vertices: v.co.z-=lo
for o in list(S.objects):
    if o not in done: bpy.data.objects.remove(o)
def dif(kind,name):
    d=A(kind,name); tx=[l.split(None,1)[1].strip() for l in open(glob.glob(d+'/*.mhmat')[0]) if l.startswith('diffuseTexture')]; p=os.path.normpath(os.path.join(d,tx[0])); return p if os.path.exists(p) else os.path.join(d,os.path.basename(tx[0]))
tx=lambda n: base+'/tx/%s.jpg'%n
def mat(name,img=None,col=(1,1,1),rough=.6,alpha=False,shrink=0):
    x=bpy.data.materials.new('p%d_%s'%(i,name)); x.use_nodes=True; nt=x.node_tree; p=nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=rough; p.inputs['Base Color'].default_value=(*col,1)
    if img:
        t=nt.nodes.new('ShaderNodeTexImage'); im=t.image=bpy.data.images.load(img)
        if shrink and im.size[0]>shrink: im.scale(shrink,shrink)
        nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
    return x
hc=0
for o in done:
    k=o['kind']
    if k=='skin': x=mat(k,tx('skin%d'%i),rough=.6)
    elif k=='eyes': x=mat(k,base+'/eyes_dark.png',rough=.1,alpha=True,shrink=512)
    elif k in('eyebrows','eyelashes'): x=mat(k,dif(k,eb if k=='eyebrows' else el),alpha=True,shrink=512)
    elif k in('hair','plait'): x=mat(k,base+'/tx/hair_%s.png'%('braid01' if k=='plait' else hp[0]),rough=.5,alpha=True,shrink=1024)
    elif k=='shirt': x=mat(k,tx('shirt%d'%i),rough=.9)
    elif k=='trousers': x=mat(k,tx('low%d'%i),rough=.9)
    elif k=='own': x=mat(k,dif('clothes',C['own']),rough=.9,shrink=1024)
    elif k=='shoes': x=mat(k,dif('clothes',C['feet']),rough=.7,shrink=1024)
    else: x=mat(k,col={'tache':(.012,.009,.008),'bun':(.012,.009,.008),'cap':(.17,.018,.02),'sandals':(.09,.04,.02),'soles':(.07,.035,.02),'bindi':(.35,.005,.01),'phone':(.01,.01,.012),'leggings':(.6,.52,.36) if i==1 else (.03,.03,.035),'blouse':(.02,.12,.06),'saree':(.55,.16,.03),'pallu':(.55,.16,.03),'frock':(.6,.35,.05),'kurti':(.3,.02,.05) if i==1 else (.02,.18,.2)}.get(k,(.5,.5,.5)),rough=.3 if k=='phone' else .85)
    o.data.materials.clear(); o.data.materials.append(x)
    for p in o.data.polygons: p.material_index=0; p.use_smooth=k!='phone'
bpy.ops.wm.save_as_mainfile(filepath=out+'.blend'); bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=out+'.glb',export_format='GLB',use_selection=True,export_animations=False,export_apply=True)
w=S.world or bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.7,.85,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=3; l.rotation_euler=(.9,.2,-.6); S.collection.objects.link(l); cm=bpy.data.objects.new('c',bpy.data.cameras.new('c')); S.collection.objects.link(cm); S.camera=cm; S.render.engine='CYCLES'; S.cycles.samples=10; S.cycles.use_denoising=True; S.render.resolution_x=380; S.render.resolution_y=720; hd=max(v.co.z for v in done[0].data.vertices)
def shot(n,p,t,lens): cm.location=p; cm.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); cm.data.lens=lens; S.render.filepath=out+n; bpy.ops.render.render(write_still=True)
shot('_a.png',(1.2,-4,1.3),(0,0,.86),72); shot('_b.png',(-2,3.5,1.3),(0,0,.86),72); S.render.resolution_y=380; shot('_c.png',(.3,-1.2,hd-.05),(0,-.05,hd-.13),85)
if W: S.render.resolution_y=560; shot('_d.png',(.7,-2.6,.75),(0,0,.72),100); print('DONE',i)
