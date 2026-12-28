import sys,glob,numpy as np
from PIL import Image
u=sys.argv[1]
def go(src,dst,target,size=2048,even=0):
    im=Image.open(src).convert('RGB').resize((size,size),Image.LANCZOS); a=(np.asarray(im)/255.)**2.2; m=np.median(a.reshape(-1,3)[(a.sum(-1).reshape(-1)>.05)],0); t=(np.array(target)/255.)**2.2
    print(dst,'median',(m**(1/2.2)*255).round()); b=a*(t/m)
    if even:
        from PIL import ImageFilter
        ok=(a.sum(-1)>.05).astype('float32'); bl=lambda x: np.asarray(Image.fromarray((np.clip(x,0,1)**.5*255).astype('uint8'),'L').resize((256,256),Image.BOX).filter(ImageFilter.GaussianBlur(9)).resize((size,size),Image.BICUBIC)).astype(float)**2/65025; w=bl(ok)+1e-3; low=np.stack([bl(b[...,c]*ok)/w for c in range(3)],-1); b=b*np.clip(t/np.maximum(low,1e-3),.35,1.6)**.8
    Image.fromarray((np.clip(b,0,1)**(1/2.2)*255).astype('uint8')).save(dst,quality=93)
go(glob.glob(u+'/skins/young_caucasian_male/*.png')[0],'skin_man.jpg',(150,104,78)); go(u+'/skins/cutoff3d_indian_female_skin/indian_skin2e.png','skin_woman.jpg',(166,116,88),even=1)
import os
im=Image.open(sorted(glob.glob(u+'/eyes/materials/brown*.png'))[0]).convert('RGBA'); a=np.asarray(im).astype(float)
sat=a[...,:3].max(-1)-a[...,:3].min(-1); lum=a[...,:3].mean(-1); iris=np.clip((sat-22)/30,0,1)*(lum<175); a[...,:3]*=(1-iris[...,None]*np.array([.45,.55,.6])); a[...,:3]*=np.array([.93,.9,.87]); Image.fromarray(a.astype('uint8')).save('eyes_dark.png')
sk=Image.open('skin_woman.jpg').resize((600,600)); e=Image.open('eyes_dark.png').convert('RGB').resize((600,600)); s=Image.new('RGB',(1200,600)); s.paste(sk,(0,0)); s.paste(e,(600,0)); s.save('tx.png')
