import numpy as np, sys, base64, json
from scipy.spatial import cKDTree
from mix import *
import os; HERE=os.path.dirname(os.path.abspath(__file__)); OUT=sys.argv[1]   # web/src/entities/teen-head.ts
V0,G=base(); f=np.array([q for q in G['body'] if len(q)==4])
MIR=cKDTree(V0).query(V0*[-1,1,1])[1]
V=V0.copy(); WOMAN=os.environ.get('WHO')=='woman'   # WHO=woman: a grown woman's face on the very same points; only how far each has moved is written (teen-woman.ts)
def add(n,w,both=False):
    global V
    i,d=target(n); D=np.zeros_like(V0); D[i]=d*w
    if both: E=np.zeros_like(V0); E[MIR]=D*[-1,1,1]; D=D+E
    V=V+D
# who he is: between child and grown, a mixture of regions, so nobody in particular
YOUNG=.40 if WOMAN else .56
for n,w in (('caucasian',.58),('asian',.17),('african',.25)): add(f'{n}-male-young',w*YOUNG)
for n,w in (('caucasian',.78),('asian',.22)): add(f'{n}-male-child',w*(1-YOUNG))
add('universal-male-young-averagemuscle-minweight',.35*YOUNG); add('universal-male-child-averagemuscle-minweight',.35*(1-YOUNG))
TW={'head-oval':.35,'nose-volume-decr':.25,'nose-scale-horiz-decr':.3,'nose-scale-vert-decr':.25,'nose-hump-decr':.6,'nose-point-up':.3,'chin-bones-decr':.3,'mouth-scale-horiz-incr':.15,'mouth-angles-up':.65,'mouth-upperlip-volume-incr':.0,'mouth-lowerlip-volume-incr':.0,'neck-scale-horiz-decr':.45,'neck-scale-depth-decr':.35,'eyebrows-trans-up':.15}
if WOMAN: TW={'head-oval':.75,'nose-volume-decr':.35,'nose-scale-horiz-decr':.45,'nose-scale-vert-decr':-.10,'nose-hump-decr':.6,'nose-point-up':.15,'chin-bones-decr':.7,'chin-width-decr':.55,'chin-triangle':.35,'chin-height-decr':-.35,'mouth-scale-horiz-incr':.05,'mouth-angles-up':.45,'mouth-upperlip-volume-incr':.55,'mouth-lowerlip-volume-incr':.55,'neck-scale-horiz-decr':.8,'neck-scale-depth-decr':.6,'eyebrows-trans-up':.55,'eyebrows-angle-up':.05,'head-fat-incr':.12}
for n,w in TW.items(): add(n,w)
for n,w in {'l-eye-scale-incr':.7,'l-eye-height2-incr':.0,'l-eye-corner2-up':.15}.items(): add(n,w,True)
add('mouth-corner-puller',.32); add('mouth-elevation',.0)
CL=V.copy(); add('eye-left-closure',1,True); SHUT=V; V=CL
if WOMAN: V=V+.17*(SHUT-V)   # (at ease, not staring)
# into the game's frame: x ahead, y up, z to his right, metres; the origin where the old head's was
def frame(P): return np.stack([P[:,2],P[:,1],-P[:,0]],1)
c=V[f].mean(1); eyeL=V[np.unique(np.array(G['helper-l-eye']))]; ey=eyeL[:,1].mean()
top=V[f][...,1].max(); front=V[f][...,2][c[:,1]>ey-1.2]; 
chin=V0[f].mean(1); cand=np.unique(f[(np.abs(chin[:,0])<.15)&(chin[:,2]>1.1)&(chin[:,1]>6)&(chin[:,1]<6.5)]); cy=V[cand][:,1].min()
K=.219/(top-cy); O=np.array([0,(top+cy)/2+.0,0]); hz=V[f[c[:,1]>ey]].reshape(-1,3)[:,2]; O[2]=(hz.max()+hz.min())/2-.02/K*0
print('head height in units',top-cy,'scale',K,'depth',(hz.max()-hz.min())*K,'eye',(ey-O[1])*K)
P=frame((V-O)*K); Q=frame((SHUT-O)*K); B=frame(V0)
yN=(5.93-0)  # neck cut in base height
keep=(V0[f][...,1].min(1)>5.72)
# drop the inside of the mouth
bc=V0[f].mean(1); lipU,_=target('mouth-upperlip-volume-incr'); lipL,_=target('mouth-lowerlip-volume-incr'); wall=np.zeros(len(V0),bool); wall[lipU]=wall[lipL]=True
near=(bc[:,2]<1.35)&(np.abs(bc[:,0])<.12)&(bc[:,1]<6.8)&(bc[:,1]>6.45)&(bc[:,2]>.6); seen=np.zeros(len(V0),bool); seen[f[near].ravel()]=True; seen&=~wall
for _ in range(60):
    q=f[(seen[f]).any(1)&~wall[f].all(1)]; m=seen.copy(); m[q.ravel()]=True; m&=~wall
    if (m==seen).all(): break
    seen=m
inner=seen[f].any(1); print('inside of the mouth',inner.sum(),'reaches',V0[seen].min(0),V0[seen].max(0))
nrm=np.cross(P[f[:,2]]-P[f[:,0]],P[f[:,3]]-P[f[:,1]]); 
F=f[keep&~inner]
# the neck: draw the shoulders in, to a plain column that goes down inside the collar
def neck(P):
    P=P.copy(); k=np.clip((-.100-P[:,1])/.018,0,1); k=k*k*(3-2*k); c=-.018; hx,hz=.054,.049; u,v=(P[:,0]-c)/hx,P[:,2]/hz; r=np.maximum(1,np.hypot(u,v)); P[:,0]+=k*(c+(P[:,0]-c)/r-P[:,0]); P[:,2]+=k*(P[:,2]/r-P[:,2]); return P
P=neck(P); Q=neck(Q); F=F[P[F][...,1].max(1)>-.152]
KEPT=os.path.join(os.environ.get('MAKEHUMAN','makehuman'),'boy.npz'); BOY=np.load(KEPT) if WOMAN else None   # (made by the boy's run: which faces, and where his points are)
if WOMAN: F=BOY['F']
def lin(h): return np.array([(h>>16)&255,(h>>8)&255,h&255],float)
SKIN,LIP=lin(0xa86f49),lin(0x9c5c49)
col=np.tile(SKIN,(len(P),1)); rough=np.full(len(P),.62)
parts={}
def part(name,P,C,R,T):
    u,inv=np.unique(T,return_inverse=True); T=inv.reshape(-1,3); parts[name]=(P[u],C[u],R[u],T); print(name,len(u),'points',len(T),'triangles')
def tri(q): return np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])
exec(open(os.path.join(HERE,'look.py')).read())
if WOMAN:
    p,c,r,t=parts['bare']; u,i=np.unique(t.ravel(),return_index=True); o=u[np.argsort(i)]; p,c=p[o],np.clip(np.round(c[o]/3)*3,0,255); d=np.round((p-BOY['p'])*8000); print('moved at most',np.abs(d).max()/8,'mm'); assert np.abs(d).max()<128
    s=base64.b64encode(d.astype('i1').T.tobytes()+c.astype('u1').T.tobytes()).decode(); open(OUT,'w',newline='').write('// A grown woman\'s face, made by tools/teen_head/bake.py (WHO=woman): how far each point of the boy\'s head has moved (1/8 mm), and its\n// colour. Shapes mixed from MakeHuman (CC0 1.0, public domain). Nobody in particular. Do not edit by hand.\nexport const WOMAN = \''+s+'\';\n'); print(len(s)); sys.exit()
b=b''; idx={}
def pack(a): # differences along each row, zigzag, low bytes then high bytes
    d=np.diff(a.astype(np.int64),axis=1,prepend=0); z=np.where(d<0,-2*d-1,2*d).astype(np.int64); z=((z+0)%65536).astype('<u2'); return (z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes()
def order(p,c,r,t): # points in the order the triangles meet them
    u,i=np.unique(t.ravel(),return_index=True); o=u[np.argsort(i)]; m=np.zeros(len(p),int); m[o]=np.arange(len(o)); return p[o],c[o],r[o],m[t]
for nm,(p,c,r,t) in parts.items():
    p,c,r,t=order(p,c,r,t)
    if nm=='bare': np.savez(KEPT,F=F,Fb=Fb,p=p)
    c=np.clip(np.round(c/3)*3,0,255); r=np.round(np.clip(r,0,1)*20)
    idx[nm]=[len(b),len(p),len(t)]; b+=pack(np.round(p*24000).T)+pack(np.concatenate([c.T,r[None]]))+pack(t.reshape(1,-1))
import gzip; s=base64.b64encode(b).decode(); print('size',len(b),'zipped',len(gzip.compress(b,9)),'as text',len(gzip.compress(s.encode(),9)))
open(OUT,'w').write('// The boy\'s head, made by tools/teen_head/bake.py. Shapes mixed from MakeHuman (CC0 1.0, public domain). Do not edit by hand.\n/** name: [where it starts, points, triangles] */\nexport const PARTS: Record<string, [number, number, number]> = '+json.dumps(idx)+';\nexport const DATA = \''+s+'\';\n')
