import numpy as np, sys, os
F=os.environ.get('MAKEHUMAN','makehuman')+'/'   # a folder holding base.obj and the .target files named in bake.py (makehumancommunity/makehuman, CC0 1.0)
import functools, os, pickle
def base():
    c=F+'base.pkl'
    if os.path.exists(c): return pickle.load(open(c,'rb'))
    r=_base(); pickle.dump(r,open(c,'wb')); return r
def _base():
    V=[];G={};g=None
    for l in open(F+'base.obj'):
        if l[:2]=='v ': V.append([float(x) for x in l.split()[1:4]])
        elif l[:2]=='g ': g=l.split()[1]
        elif l[:2]=='f ': G.setdefault(g,[]).append([int(p.split('/')[0])-1 for p in l.split()[1:]])
    return np.array(V),G
@functools.lru_cache(None)
def target(n):
    I=[];D=[]
    for l in open(F+n+'.target'):
        if l[0] in '#\n': continue
        a=l.split(); I.append(int(a[0])); D.append([float(x) for x in a[1:4]])
    return np.array(I,int),np.array(D).reshape(-1,3)
if __name__=='__main__':
    V,G=base(); f=np.array([q for q in G['body'] if len(q)==4]); print(len(V),{k:len(v) for k,v in G.items() if 'joint' not in k}); c=V[f].mean(1)
    print('ymax',V[f].max((0,1)),'faces above neck',[(y,int((c[:,1]>y).sum())) for y in (5.6,5.8,6,6.2,6.4)])
    for j in ('joint-head','joint-head-2','joint-neck','joint-jaw','joint-l-eye','joint-l-shoulder'): 
        if j in G: print(j,V[np.unique(np.array(G[j]))].mean(0))
