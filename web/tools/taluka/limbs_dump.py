# each person's points with how much each follows the thighs, shins and arms, and where the joints are (as posed)
import bpy,sys,numpy as np,re
out=sys.argv[-1]; i=int(re.search(r'p(\d+)\.blend',bpy.data.filepath).group(1)); D={}; J={}
def limb(n):
    s=0 if n.endswith('.L') else 1 if n.endswith('.R') else -1
    if s<0: return -1
    b=n[:-2]
    if re.match(r'upperleg',b): return s
    if re.match(r'(lowerleg|foot|toe)',b): return 2+s
    if re.match(r'upperarm',b): return 4+s
    if re.match(r'(lowerarm|wrist|metacarpal|finger)',b): return 6+s
    return -1
acc={k:[0,np.zeros(3)] for k in range(20)}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    me=o.data; n=len(me.vertices); co=np.empty(n*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); M=np.array(o.matrix_world); co=co@M[:3,:3].T+M[:3,3]
    W=np.zeros((n,8)); T=np.zeros(n); L=[limb(g.name) for g in o.vertex_groups]
    for v in me.vertices:
        for g in v.groups:
            if g.group<len(L):
                T[v.index]+=g.weight
                if L[g.group]>=0: W[v.index,L[g.group]]+=g.weight
    W/=np.maximum(T,1e-6)[:,None]; D[o.name]=np.concatenate([co,W],1).astype(np.float32)
    if o.name.endswith('_skin'): S=(co,W); G=[g.name for g in o.vertex_groups]
co,W=S
def mid(a): w=np.minimum(a[0],a[1]); return (co*w[:,None]).sum(0)/w.sum() if w.sum()>0 else np.zeros(3)
for s in (0,1):
    J['knee%d'%s]=mid((W[:,s],W[:,2+s])); up=W[:,s]>.5; J['thigh%d'%s]=(co[up]).mean(0); J['shoulder%d'%s]=mid((W[:,4+s],1-W[:,4+s]-W[:,6+s])); J['elbow%d'%s]=mid((W[:,4+s],W[:,6+s])); J['hip%d'%s]=mid((W[:,s],1-W[:,s]-W[:,2+s])); lo=W[:,2+s]>.9; c=co[lo]; J['ankle%d'%s]=c[c[:,2]<c[:,2].min()+.12].mean(0) if lo.any() else np.zeros(3)
print('P',i,{k:[round(float(x),3) for x in v] for k,v in J.items()}, [g for g in G if g.endswith('.L')][:14] if i==1 else '')
np.savez(f'{out}/p{i}.npz',**{'m_'+k:v for k,v in D.items()},**{'j_'+k:v for k,v in J.items()})
