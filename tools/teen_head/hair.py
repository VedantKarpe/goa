# a French crop: the top short and rough, combed straight forward to a short level fringe; the sides and back faded (painted in look.py)
allP=[];allC=[];allR=[];allT=[];n=0
u=np.unique(F); u=u[(P[u][:,1]>-.09)&~ear[u]]; D=P[u]-C; Rr=np.linalg.norm(D,axis=1); D/=Rr[:,None]; tree=cKDTree(D)
def rad(d):
    q,i=tree.query(d,6); w=1/(q+1e-3)**2; return (Rr[i]*w).sum(-1)/w.sum(-1)
def azy(d): p=C+d*rad(d)[...,None]; return np.degrees(np.arctan2(np.abs(p[...,2]),p[...,0]-C[0])),p[...,1]
def edge(az): return np.interp(az,[0,20,38,50,60,75,110,140,180],[.0735,.074,.069,.061,.057,.056,.055,.050,.046])
def thick(az,y): over=y-edge(az); return .0012+.0105*ss((over+.001)/np.where(az<50,.014,.034)),ss((over-.004)/.02)
# the body of the hair
A=np.radians(np.linspace(-180,180,49)); rows=11; gp=np.zeros((rows,49,3)); gc=np.zeros((rows,49,3))
for j,a in enumerate(A):
    el=np.radians(np.linspace(-50,89.9,281)); dd=np.stack([np.cos(el)*np.cos(a),np.sin(el),np.cos(el)*np.sin(a)],1); za,yy=azy(dd); k0=np.argmax(yy>edge(za)+.0015*np.sin(j*2.1)+.001*np.sin(j*5.3)); e=el[k0]+(el[-1]-el[k0])*np.linspace(0,1,rows)**1.25; dd=np.stack([np.cos(e)*np.cos(a),np.sin(e),np.cos(e)*np.sin(a)],1); za,yy=azy(dd); t,top=thick(za,yy); t[0]=-.001
    gp[:,j]=C+dd*(rad(dd)+t)[:,None]; gc[:,j]=mix(HAIR*(.85+.25*top[:,None])*(1+.12*np.sin(j*3.7)),col[u[tree.query(dd)[1]]],np.array([.5,.2]+[0]*(rows-2))*(np.abs(np.degrees(a))>60))
more(*grid(gp[::-1],gc[::-1])[:3],.85)
def lock(d0,steps,length,flow,w,lift,droop,shade,blunt=False):
    global n
    d=d0/np.linalg.norm(d0); pts=[];ups=[]; p=None
    for k in range(steps+1):
        t=k/steps; za,yy=azy(d[None]); th,top=thick(za,yy); r=rad(d[None])[0]
        pts.append(C+d*(r+max(th[0],.0045)+lift*np.sin(np.pi*min(1,t*1.15)*.8)+.001)); ups.append(d.copy())
        fl=flow(d,t); fl=fl-d*(fl@d); fl/=np.linalg.norm(fl)+1e-9; d=d+fl*length/steps/r; d/=np.linalg.norm(d)
    pts=np.array(pts); ups=np.array(ups); tan=np.gradient(pts,axis=0); tan/=np.linalg.norm(tan,axis=1)[:,None]; sd=np.cross(ups,tan); sd/=np.linalg.norm(sd,axis=1)[:,None]; m=4; t=np.linspace(0,1,steps+1)
    ww=w*np.interp(t,[0,.3,.65,1],[.6,1,.95,.45] if blunt else [.6,1,.8,.12]); gp=[];gc=[]
    for q in np.linspace(-1,1,m): gp.append(pts+sd*(q*ww)[:,None]+ups*((1-q*q)*ww*.34-.0012*abs(q))[:,None]); gc.append(np.array([lin(0x1a120e)*(1-kk)+lin(0x49352a)*kk for kk in shade*(1-abs(q))**.7*np.interp(t,[0,.25,.6,1],[.1,.75,1,.45])]))
    gp,gc=np.array(gp),np.array(gc); more(*grid(gp,gc)[:3],.7)
def forward(sw):
    # straight forward, turning down over the hairline
    def f(d,t):
        za,yy=azy(d[None]); q=ss((.090-yy[0])/.016)*ss((58-za[0])/12); return (1-q)*np.array([1.0,0,sw-.1*d[2]])+np.array([0,-.35*ss((.075-yy[0])/.02),0])*(za[0]>50)+q*np.array([.1,-1.0,sw*.8])
    return f
ga=np.pi*(3-5**.5); M=440; k=0
for i in range(M):
    y=1-.72*(i+.5)/M; a=i*ga+rng.normal()*.05; c=np.sqrt(max(0,1-y*y)); d=np.array([c*np.cos(a),y,c*np.sin(a)]); za,yy=azy(d[None]); over=yy[0]-edge(za)[0]
    if over<.007 or (d[0]>.45 and over<.012): continue
    side=ss((.022-over)/.014)*(za[0]>45); lock(d,4,(.026+.010*rng.random())*(1-.4*side),forward(rng.normal()*.22),.0048+.0024*rng.random()-.0014*side,(.0015+.0045*rng.random())*(1-side),0,.25+.75*rng.random()); k+=1
# the fringe: a row of short blunt locks from temple to temple, all ending near one level
for i in range(44):
    u=(i+.5)/44*2-1; az_=np.radians(u*50+rng.normal()*1.2); el=np.radians(56+rng.normal()*2.5-6*abs(u)); d=np.array([np.cos(el)*np.cos(az_),np.sin(el),np.cos(el)*np.sin(az_)]); za,yy=azy(d[None])
    stop=.0505-.001*u*u+rng.normal()*.0022; lock(d,5,max(.012,np.linalg.norm(C+d*rad(d[None])[0]-np.array([.082-.03*u*u,stop,.052*u]))*1.04),forward(rng.normal()*.10),.0056+.0022*rng.random(),.003+.003*rng.random(),0,.35+.65*rng.random(),blunt=True); k+=1
print(k,'locks'); part('hair',np.concatenate(allP),np.concatenate(allC),np.concatenate(allR),np.concatenate(allT))
