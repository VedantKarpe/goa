# Skin tones and cloth colours for each person, from the CC0 pictures.
import sys,numpy as np
from PIL import Image,ImageFilter
u,o=sys.argv[1:3]; op=lambda p,n: np.asarray(Image.open(u+'/'+p).convert('RGB').resize((n,n),Image.LANCZOS)).astype(float)/255
def sv(a,n): Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(f'{o}/{n}.jpg',quality=92)
hx=lambda h: np.array([h>>16&255,h>>8&255,h&255])/255
def skin(p,name,tone,even=.0):
    a=op(p,1536)**2.2; ok=(a.sum(-1)>.05); m=np.median(a[ok],0); t=hx(tone)**2.2
    if even:
        k=ok.astype(float); bl=lambda x: np.asarray(Image.fromarray((np.clip(x,0,1)**.5*255).astype('uint8')).resize((256,256),Image.BOX).filter(ImageFilter.GaussianBlur(9)).resize((1536,1536),Image.BICUBIC)).astype(float)**2/65025
        w=bl(k)+1e-3; low=np.stack([bl(a[...,c]*k)/w for c in range(3)],-1); a=a*(m/np.maximum(low,1e-3)).clip(.22,1.8)**even
    sv((a*t/m)**(1/2.2),name)
CF='skins/young_caucasian_male/'; import glob,os
f=lambda d: os.path.relpath(glob.glob(f'{u}/skins/{d}/*.png')[0],u)
Y,MM,IW=f('young_caucasian_male'),f('middleage_caucasian_male'),'skins/cutoff3d_indian_female_skin/indian_skin2e.png'; MW=f('middleage_caucasian_female')
for i,p,t,e in [(0,Y,0x966a4e,0),(3,Y,0xa67a5c,0),(4,MM,0x86593f,.3),(5,Y,0x8c6046,0),(7,MM,0x74503c,.3),(9,Y,0x7a523c,0),(1,IW,0x966148,1),(2,MW,0x976a4f,.3),(6,IW,0x8a5c44,1),(8,IW,0xa07054,1),(10,Y,0x8a5f45,0),(11,f('old_caucasian_female'),0x7d5641,.3),(12,IW,0x8f5e43,1),(13,IW,0xa8785a,1),(14,f('old_caucasian_male'),0x805a44,.3),(15,Y,0x6f4a37,0),(16,MM,0x94694c,.3),(17,MW,0x82573f,.3)]: skin(p,f'skin{i}',t,e)
lum=lambda a: a@np.array([.3,.59,.11])
d1=op('clothes/male_casualsuit01/male_casualsuit01_diffuse.png',1024); L=lum(d1)
def shirt(n,c): sv(np.clip((L/np.median(L))[...,None],.35,1.5)**.8*hx(c),n)
def trousers(n,c): q=np.median(L[60:420,420:640]); sv((np.clip(L/q,.12,1.9)**.55)[...,None]*hx(c),n)
shirt('shirt4',0x8fa9c4); shirt('shirt7',0xbfae8c); trousers('low4',0x4a3c30); trousers('low7',0x55503f); trousers('low0',0x34373d); trousers('low3',0x6a624a); trousers('low9',0x2a2c33); trousers('low5',0x2f3c52)
d3=op('clothes/male_casualsuit03/male_casualsuit03_diffuse.png',1024); st=np.clip((lum(d3)-.13)/.3,0,1)[...,None]; red=np.clip((d3.max(-1)-d3.min(-1)-.1)*3,0,1)[...,None]; sv(hx(0xd9dde0)*(1-st)+hx(0x5f84ad)*st*(1-red)+hx(0x8fb0cf)*st*red,'shirt0')
d6=op('clothes/male_casualsuit06/male_casualsuit06_diffuse.png',1024); base=np.median(d6[20:400,250:660].reshape(-1,3),0); s=1024/600
for x0,y0,x1,y1 in ((116,66,182,104),(262,70,378,124),(436,88,456,110)): d6[int(y0*s):int(y1*s),int(x0*s):int(x1*s)]=base
q=lum(d6)/lum(base[None])[0]
for n,c in (('shirt3',0x2f5f9a),('shirt5',0xcfc6b0),('shirt9',0x8f2b28)): sv((q.clip(.3,1.15)**1.6)[...,None]*hx(c),n)

for h in ('ponytail01','braid01','short01','short02','short04'):
    p=sorted(glob.glob(f'{u}/hair/{h}/*diffuse*.png')+glob.glob(f'{u}/hair/{h}/*.png'))[0]; im=np.asarray(Image.open(p).convert('RGBA').resize((1024,1024),Image.LANCZOS)).astype(float)/255; l=lum(im[...,:3]); q=np.median(l[im[...,3]>.5]); im[...,:3]=np.clip((np.clip(l/max(q,.02),.3,2.2)**.9)[...,None]*np.array([.115,.092,.08]),0,1); Image.fromarray((im*255).astype('uint8')).save(f'{o}/hair_{h}.png')

for n,c in (('shirt10',0xe6e8ea),('shirt14',0xd9d3c4),('shirt16',0x7d3a3c)): shirt(n,c)
for n,c in (('low10',0x1f2c4d),('low14',0x6d6656),('low15',0x222429),('low16',0x57503f)): trousers(n,c)
sv((q.clip(.3,1.15)**1.6)[...,None]*hx(0x3d6a45),'shirt15')
