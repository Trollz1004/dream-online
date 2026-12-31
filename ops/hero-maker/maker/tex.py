# textures: head-only skin (nothing below the collar is ever shipped), tinted hair
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
def head_skin(o,src,out,size=1024):
    me=o.data;uv=np.empty(len(me.loops)*2);me.uv_layers[0].uv.foreach_get('vector',uv);uv=uv.reshape(-1,2)
    lo,hi=uv.min(0)-.004,uv.max(0)+.004;s=max(hi-lo);im=Image.open(src).convert('RGB');W,H=im.size
    im=im.crop((int(lo[0]*W),int((1-lo[1]-s)*H),int((lo[0]+s)*W),int((1-lo[1])*H))).resize((size,size),Image.LANCZOS)
    n=(uv-lo)/s;m=Image.new('L',(size,size),0);d=ImageDraw.Draw(m)
    for p in me.polygons: d.polygon([(n[i][0]*size,(1-n[i][1])*size) for i in p.loop_indices],fill=255)
    m=m.filter(ImageFilter.MaxFilter(9));a=np.asarray(im)[np.asarray(m)>0].mean(0).astype(int)
    Image.composite(im,Image.new('RGB',im.size,tuple(int(x) for x in a)),m).save(out,quality=92)
    me.uv_layers[0].uv.foreach_set('vector',n.reshape(-1))
def hair(src,out,dark,light,size=1024,gain=1.):
    im=Image.open(src).convert('RGBA').resize((size,size),Image.LANCZOS);a=np.asarray(im).astype(float);l=a[...,:3].mean(-1);k=a[...,3]>40
    q0,q1=np.percentile(l[k],[3,98]);t=np.clip((l-q0)/(q1-q0+1e-6),0,1)[...,None]**gain
    c=np.array(dark)*(1-t)+np.array(light)*t
    # bleed colour under transparent texels so card edges never fringe
    al=a[...,3];mean=c[k].mean(0);c=np.where((al>8)[...,None],c,mean)
    Image.fromarray(np.concatenate([c,al[...,None]],-1).clip(0,255).astype(np.uint8)).save(out)
