# A light copy of each person: fewer triangles, smaller pictures. blender -b -P slim.py -- <in dir> <out dir> <numbers...>
import bpy,sys,os
import numpy as np
a=sys.argv[sys.argv.index('--')+1:]; src,dst=a[:2]
MAX=dict(skin=8000,shirt=3000,trousers=3000,kurti=4500,frock=4500,saree=4500,pallu=2500,blouse=1800,leggings=1500,own=5000,shoes=1800,straps=900,sandals=1200,soles=300,eyes=400,tache=350,bun=1200,cap=1200,bindi=40,phone=12)
PIX=dict(skin=1024,eyes=256,hair=512,plait=512,eyebrows=256,eyelashes=256)
for n in a[2:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/p{n}.glb',merge_vertices=True); was=now=0
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        k=o.active_material.name.split('_')[1].split('.')[0]; o.data.calc_loop_triangles(); t=len(o.data.loop_triangles); was+=t; m=MAX.get(k)
        if m and t>m*1.1:
            bpy.context.view_layer.objects.active=o; q=o.modifiers.new('d','DECIMATE'); q.ratio=m/t; q.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
        o.data.calc_loop_triangles(); now+=len(o.data.loop_triangles)
        for nd in o.active_material.node_tree.nodes:
            if nd.type!='TEX_IMAGE' or not nd.image: continue
            im=nd.image; s=PIX.get(k,512 if k!='own' else 768)
            if n=='13' and k=='own' and not im.get('clean'): # the maker's emblem off the shirt
                w,h=im.size; p=np.empty(w*h*4,'f'); im.pixels.foreach_get(p); p=p.reshape(h,w,4); r,g,b=p[...,0],p[...,1],p[...,2]; blue=(b>r*1.6)&(b>.35); med=np.median(p[blue][:,:3],0); np.save(dst+'/own.npy',p[::4,::4,:3])
                import json; box=json.loads(os.environ.get('LOGO','[]'))
                for x0,y0,x1,y1 in box:
                    R=p[int((1-y1)*h):int((1-y0)*h),int(x0*w):int(x1*w)]; bad=~((R[...,2]>R[...,0]*1.9)&(R[...,2]>.3)); 
                    for _ in range(5): bad=bad|np.roll(bad,1,0)|np.roll(bad,-1,0)|np.roll(bad,1,1)|np.roll(bad,-1,1)
                    R[bad,:3]=np.median(R[~bad][:,:3],0)
                im.pixels.foreach_set(p.ravel()); im['clean']=1
            if im.size[0]>s: im.scale(s,s)

    bpy.ops.export_scene.gltf(filepath=f'{dst}/s{n}.glb',export_format='GLB',export_animations=False,export_apply=True,export_image_format='AUTO'); print('SLIM',n,was,'->',now,os.path.getsize(f'{dst}/s{n}.glb')//1000,'kB')
