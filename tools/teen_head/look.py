from scipy.interpolate import LinearNDInterpolator
rng=np.random.default_rng(7)
ss=lambda x:(lambda q:q*q*(3-2*q))(np.clip(x,0,1))
def mix(a,b,k): k=np.asarray(k)[...,None]; return a*(1-k)+b*k
g3=lambda c,s:np.exp(-(((P-np.array(c))/np.array(s))**2).sum(1)/2)
both=lambda c,s:np.maximum(g3(c,s),g3([c[0],c[1],-c[2]],s))
# normals and how hollow the surface is, for soft shade in the folds
T0=tri(F); N=np.zeros_like(P); fn=np.cross(P[T0[:,1]]-P[T0[:,0]],P[T0[:,2]]-P[T0[:,0]])
for k in range(3): np.add.at(N,T0[:,k],fn)
N/=np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]
ed=np.unique(np.sort(np.concatenate([F[:,[k,(k+1)%4]] for k in range(4)]),1),axis=0); hol=np.zeros(len(P)); cnt=np.zeros(len(P))
dv=P[ed[:,1]]-P[ed[:,0]]; L=np.linalg.norm(dv,axis=1)+1e-9
np.add.at(hol,ed[:,0],(dv*N[ed[:,0]]).sum(1)/L); np.add.at(hol,ed[:,1],(-dv*N[ed[:,1]]).sum(1)/L); np.add.at(cnt,ed.ravel(),1); hol/=np.maximum(cnt,1)
for _ in range(2):
    a=np.zeros(len(P)); np.add.at(a,ed[:,0],hol[ed[:,1]]); np.add.at(a,ed[:,1],hol[ed[:,0]]); hol=.5*hol+.5*a/np.maximum(cnt,1)
# --- skin
E=np.array([.0700,.0016,.0280]); mo=P[np.concatenate([lipU,lipL])].mean(0); no=P[target('nose-point-up')[0]].mean(0); print('mouth',mo,'nose',no)
HAIR=lin(0x1c1410)
col=mix(col,lin(0xb87a52),.55*g3([.085,.055,0],[.05,.03,.035]))                      # light on the forehead
col=mix(col,lin(0xb5674a),.42*both([.066,-.028,.042],[.03,.016,.018]))               # cheeks
col=mix(col,lin(0xb1664a),.35*g3(no,[.012,.012,.012])); col=mix(col,lin(0xad6350),.35*both([-.005,-.012,.078],[.02,.03,.012]))
col=mix(col,lin(0x8a5338),.40*both([.075,.008,.028],[.02,.0065,.017]))               # the lids
col=mix(col,lin(0x7e4a33),np.clip(hol*2.2,0,.55))
for ids,tg in ((lipU,'mouth-upperlip-volume-incr'),(lipL,'mouth-lowerlip-volume-incr')):
    i,d=target(tg); w=np.zeros(len(P)); w[i]=np.linalg.norm(d,axis=1); w/=w.max(); col=mix(col,lin((0x8f4c40 if ids is lipU else 0xa35a4e) if WOMAN else 0x91533f if ids is lipU else 0xa2624c),(.85 if WOMAN else .8)*ss((w-LIPT[0])/(LIPT[1]-LIPT[0]))) if (LIPT:=(.26,.50) if WOMAN else (.12,.45)) else 0; rough[w>.3]=.45
rim=wall.copy(); u_=np.zeros(len(P),bool); u_[f[seen[f].any(1)].ravel()]=True; rim&=u_; col[rim]=lin(0x5a2f24); print('lip line',rim.sum())
# --- the hairline, by the angle round from the front
C=np.array([-.004,.018,0]); az=np.degrees(np.arctan2(np.abs(P[:,2]),P[:,0]-C[0]))
HX=[0,20,38,50,60,70,79,84,92,104,113,122,135,155,180]; HY=[.0735,.074,.069,.056,.038,.018,-.008,-.012,-.004,-.004,-.012,-.032,-.052,-.060,-.062]
hl=lambda a:np.interp(a,HX,HY)
d=P[:,1]-hl(az); sk=np.arange(len(P)); onhead=(P[:,1]>-.09)
ear=np.zeros(len(P),bool); ear[np.unique(f[(np.abs(V0[f].mean(1)[:,0])>.80)&(V0[f].mean(1)[:,1]<7.29)&(V0[f].mean(1)[:,1]>6.6)&(V0[f].mean(1)[:,2]<.6)&(V0[f].mean(1)[:,2]>-.45)])]=True
# the sides and back are clippered: skin at the ears and nape, darkening upwards to the top
lo=np.interp(az,[60,85,115,150,180],[-.006,.000,-.012,-.044,-.050]); hi=np.interp(az,[60,85,115,150,180],[.044,.040,.038,.022,.016]); fade=ss((P[:,1]-lo)/(hi-lo))**1.15
if WOMAN: fade=np.ones(len(P))   # (her hair is long: no clippered sides)
col=mix(col,HAIR,np.where(ear,0,np.where(az>44,.95*np.minimum(ss((d+.003)/.009),fade),.92*ss((d+.001)/.008))))
Fb=F[~(P[F][...,1]>.098).all(1)]
if WOMAN: Fb=BOY['Fb']
T=tri(Fb); allP=[P];allC=[col];allR=[rough];allT=[T]; n=len(P)
def more(p,c,t,r=.6):
    global n
    p=np.asarray(p,float); allP.append(p); allC.append(np.tile(c,(len(p),1)) if np.ndim(c)==1 else np.asarray(c)); allR.append(np.full(len(p),r)); allT.append(np.asarray(t)+n); n+=len(p)
def grid(p,c,r=.8):
    p=np.asarray(p);a,b=p.shape[:2]; i=np.arange(a*b).reshape(a,b); q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4); return p.reshape(-1,3),np.asarray(c).reshape(-1,3),tri(q),r
# --- eyes
for g in ('helper-l-eye','helper-r-eye'):
    e=P[np.unique(np.array(G[g]))]; ce=(e.min(0)+e.max(0))/2; R=(e.max(0)-e.min(0))[1:].mean()/2; s=np.sign(ce[2]); fwd=np.array([1,-.02,s*.03])
    if WOMAN: q_=np.linalg.norm(P-ce,axis=1); col[:]=mix(col,lin(0x20130f),np.where(q_<R*1.02,.75,0)*ss((P[:,0]-ce[0])/.004)*(P[:,1]>ce[1]+.0015)); col[:]=mix(col,lin(0x7a4636),.35*np.exp(-((q_-R*1.22)/(R*.12))**2)*(P[:,1]>ce[1]))   # kajal along the lids
    fwd/=np.linalg.norm(fwd); up=np.array([0,1,0.]); side=np.cross(fwd,up); side/=np.linalg.norm(side); up=np.cross(side,fwd)
    rings=[(0,0x070504),(11.5,0x070504),(12.5,0x5f3820),(22,0x74472a),(29,0x432615),(34,0x1c100a),(36,0xb8aca2),(40,0xe8e0d6),(60,0xe6dbd0),(86,0xc9a898)]; J=20; p=[];cc=[];t=[]
    for k,(a,h) in enumerate(rings):
        a=np.radians(a)
        for j in range(J):
            q=j/J*2*np.pi; p.append(ce+R*.985*(np.cos(a)*fwd+np.sin(a)*(np.cos(q)*side+np.sin(q)*up))); hh=R*np.sin(a)*np.sin(q); shade=1-.5*ss((hh-.001)/.005); low=1+(.35 if 2<=k<=4 else 0)*ss(-np.sin(q)); cc.append(np.minimum(255,lin(h)*shade*low))
        if k: t+=[[(k-1)*J+j,k*J+j,k*J+(j+1)%J] for j in range(J)]+[[(k-1)*J+j,k*J+(j+1)%J,(k-1)*J+(j+1)%J] for j in range(J)]
    more(p,np.array(cc),t,.12)
    a=ce+R*1.0*fwd; hc=a+.0036*up+.0030*side; ring=[hc+.0014*(np.cos(q)*side+np.sin(q)*up)-.0003*fwd for q in np.linspace(0,2*np.pi,8,endpoint=False)]; more([hc]+ring,lin(0xffffff),[[0,1+j,1+(j+1)%8] for j in range(8)],.1)
    # lashes: the upper ones, kept short, as a dark edge to the lid
    for nm,k in ((g.replace('-eye','-eyelashes-2'),.62 if WOMAN else .42),(g.replace('-eye','-eyelashes-1'),.12)):
        qs=np.array(G[nm]); u=np.unique(qs); X=P.copy(); dist=np.linalg.norm(P[u]-ce,axis=1); root=u[dist<np.percentile(dist,52)]; tr=cKDTree(P[root]); dd,ii=tr.query(P[u]); X[u]=P[root][ii]+(P[u]-P[root][ii])*k+(P[u]-ce)/np.linalg.norm(P[u]-ce,axis=1)[:,None]*.0002
        r_=np.full(len(V0),-1); r_[u]=np.arange(len(u)); more(X[u],lin(0x1d130e if k>.2 else 0x6b4231),r_[tri(qs)],.7)
# --- brows, fading into the skin at their edges
fr=(P[:,0]>.03)&np.isin(sk,np.unique(F)); X_=LinearNDInterpolator(P[fr][:,[1,2]],P[fr][:,0]); 
for s in (1,-1):
    u=np.linspace(0,1,17); zc=.0115+u*.0365; yc=np.interp(u,[0,.2,.62,1],[.0190,.0200,.0235,.0172]); yc=np.convolve(np.pad(yc,2,mode='edge'),[.1,.2,.4,.2,.1],'valid'); h=np.interp(u,[0,.1,.5,.8,1],[.0032,.0042,.0037,.0024,.0006])
    if WOMAN: h=h*.60; yc=yc+.0022+np.interp(u,[0,.3,.66,1],[-.0004,.0008,.0014,-.0004]); zc=.0125+u*.0365
    gp=[];gc=[]
    for v,k in ((-1.35,.12),(-.7,.8),(0,.97),(.65,.85),(1.35,.12)):
        y=yc+v*h; z=s*(zc+v*h*.25); w=k*ss((u+.03)/.2)*np.interp(u,[.85,1],[1,.5])*(.88+.12*np.sin(u*46+v*2)); x=X_(y,z)-.0005+.0016*w; gp.append(np.stack([x,y,z],1)); under=col[cKDTree(P[fr]).query(gp[-1])[1]] if 0 else col[np.where(fr)[0][cKDTree(P[fr]).query(gp[-1])[1]]]; gc.append(mix(under,lin(0x23170f),w))
    gp=np.array(gp); gc=np.array(gc); more(*grid(gp if s<0 else gp[::-1],gc if s<0 else gc[::-1],.85)[:3],.85)
part('bare',np.concatenate(allP),np.concatenate(allC),np.concatenate(allR),np.concatenate(allT))
mv=np.linalg.norm(Q-P,axis=1)>1e-5; part('lids',Q,col,rough,tri(F[mv[F].any(1)]))
exec(open(os.path.join(HERE,'hair.py')).read())
