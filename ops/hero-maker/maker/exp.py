# write one skinned glb on the game's skeleton, with the CC0 clips
import bpy,json,struct,numpy as np,io,sys,os
from gl import *
import paths
BOX={'coat':3.2,'leather':3.5,'plate':2.2,'suit':14,'trim':3,'cloth':11,'wood':3.5}
def write(objs,J,path,mats,extra={},clips=None,scale_h=None):
    S=json.load(open(paths.RIG)); names=list(S)
    bind={}
    for n in names:
        M=np.array(S[n]['bind']);M[:3,:3]/=np.linalg.norm(M[:3,0]); M[:3,3]=J[n] if n in J else [0,0,0]; bind[n]=M
    parent={n:(S[n]['parent'] if S[n]['parent'] in S else None) for n in names}
    for n,(p,pos) in extra.items(): M=np.eye(4);M[:3,3]=pos;bind[n]=M;parent[n]=p;names.append(n)
    ix={n:i for i,n in enumerate(names)}
    buf=bytearray();bv=[];ac=[]
    def add(a,typ,tgt=None,mm=False):
        while len(buf)%4: buf.append(0)
        a=np.ascontiguousarray(a);v={'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes}
        if tgt:v['target']=tgt
        buf.extend(a.tobytes());bv.append(v)
        c={np.dtype(np.float32):5126,np.dtype(np.uint32):5125,np.dtype(np.uint16):5123,np.dtype(np.uint8):5121}[a.dtype]
        d={'bufferView':len(bv)-1,'componentType':c,'count':len(a),'type':typ}
        if mm:d['min']=np.atleast_1d(a.min(0)).tolist();d['max']=np.atleast_1d(a.max(0)).tolist()
        ac.append(d);return len(ac)-1
    imgs=[];texs=[];ti={}
    def tex(p):
        if p in ti:return ti[p]
        d=open(p,'rb').read()
        while len(buf)%4:buf.append(0)
        bv.append({'buffer':0,'byteOffset':len(buf),'byteLength':len(d)});buf.extend(d)
        imgs.append({'bufferView':len(bv)-1,'mimeType':'image/png' if d[:4]==b'\x89PNG' else 'image/jpeg','name':os.path.basename(p)});texs.append({'source':len(imgs)-1,'sampler':0});ti[p]=len(texs)-1;return ti[p]
    groups={}
    for o in objs:
        me=o.data;me.calc_loop_triangles();nl=len(me.loops);nt=len(me.loop_triangles)
        vi=np.empty(nl,int);me.loops.foreach_get('vertex_index',vi);co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
        nr=np.empty(nl*3);me.corner_normals.foreach_get('vector',nr);nr=nr.reshape(-1,3)
        uv=np.zeros((nl,2))
        if me.uv_layers:q=np.empty(nl*2);me.uv_layers[0].uv.foreach_get('vector',q);uv=q.reshape(-1,2).copy()
        tr=np.empty(nt*3,int);me.loop_triangles.foreach_get('loops',tr)
        gn=[g.name for g in o.vertex_groups];jw=np.zeros((len(me.vertices),4),np.uint8);ww=np.zeros((len(me.vertices),4))
        for v in me.vertices:
            w=sorted([(g.weight,ix[gn[g.group]]) for g in v.groups if gn[g.group] in ix and g.weight>.003],reverse=True)[:4]
            if not w:w=[(1,ix['DEF-head'] if v.co.z>J['DEF-neck'][2] else ix['DEF-hips'])]
            t=sum(x[0] for x in w)
            for k,(x,j) in enumerate(w):jw[v.index,k]=j;ww[v.index,k]=x/t
        if o['mat'] in BOX and 'guv' in o: uv=uv*np.array(list(o['guv']))*BOX[o['mat']]
        elif o['mat'] in BOX:
            fn_=np.empty(len(me.polygons)*3);me.polygons.foreach_get('normal',fn_);fn_=fn_.reshape(-1,3);lt=np.empty(len(me.polygons),int);me.polygons.foreach_get('loop_total',lt);pn=np.abs(np.repeat(fn_,lt,0)) if False else np.abs(nr)
            ax_=np.argmax(pn+np.array([.0,.25,0]),1);C=co[vi];sc=BOX[o['mat']]
            uv=np.where((ax_==0)[:,None],C[:,[1,2]],np.where((ax_==1)[:,None],C[:,[0,2]],C[:,[0,1]]))*sc
        A=np.concatenate([co[vi],nr,uv,vi[:,None]],1);key=np.round(A,4);_,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1)
        uv=uv[fi];uv[:,1]=1-uv[:,1]
        groups.setdefault(o['mat'],[]).append((co[vi[fi]],nr[fi],uv,jw[vi[fi]],ww[vi[fi]],inv[tr]))
    unknown=sorted(set(groups)-set(mats))
    if unknown: sys.exit('no material is called '+', '.join(unknown))
    prim=[];ML=[];stats={}
    for m,L in groups.items():
        off=0;I=[]
        for q in L:I.append(q[5]+off);off+=len(q[0])
        c=[np.concatenate([q[k] for q in L]) for k in range(5)];I=np.concatenate(I);stats[m]=len(I)//3
        n=c[1]/np.maximum(1e-9,np.linalg.norm(c[1],axis=1,keepdims=True))
        w=c[4].astype(np.float32);w/=w.sum(1,keepdims=True)
        md=dict(mats.get(m,{}));t=md.pop('tex',None);nt_=md.pop('nrm',None);mr=md.pop('mr',None);pb=md.setdefault('pbrMetallicRoughness',{});
        if t:pb['baseColorTexture']={'index':tex(t)}
        if mr:pb['metallicRoughnessTexture']={'index':tex(mr)}
        if nt_:md['normalTexture']={'index':tex(nt_)}
        md['name']=m;ML.append(md)
        prim.append({'attributes':{'POSITION':add(c[0].astype(np.float32),'VEC3',34962,True),'NORMAL':add(n.astype(np.float32),'VEC3',34962),'TEXCOORD_0':add(c[2].astype(np.float32),'VEC2',34962),'JOINTS_0':add(c[3],'VEC4',34962),'WEIGHTS_0':add(w,'VEC4',34962)},'indices':add(I.astype(np.uint32),'SCALAR',34963),'material':len(ML)-1})
    nodes=[{'name':'Hero','children':[1,2]},{'name':'Rig','rotation':[-2**-.5,0,0,2**-.5],'children':[]},{'name':'Body','mesh':0,'skin':0}]
    B=3
    for n in names:
        p=parent[n];Lc=np.linalg.inv(bind[p])@bind[n] if p else bind[n]
        nodes.append({'name':n,'translation':Lc[:3,3].tolist(),'rotation':m2q(Lc[:3,:3]).tolist()})
    for n in names:
        p=nodes[1] if not parent[n] else nodes[B+ix[parent[n]]];p.setdefault('children',[]).append(B+ix[n])
    X=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]])
    ib=np.stack([np.linalg.inv(X@bind[n]).T.reshape(16) for n in names]).astype(np.float32)
    # mesh verts to Y-up
    for p in prim:
        for a in('POSITION','NORMAL'):
            d=ac[p['attributes'][a]];o=bv[d['bufferView']]['byteOffset'];q=np.frombuffer(bytes(buf[o:o+d['count']*12]),np.float32).reshape(-1,3);q=np.stack([q[:,0],q[:,2],-q[:,1]],1).astype(np.float32);buf[o:o+d['count']*12]=q.tobytes()
            if 'min' in d:d['min']=q.min(0).tolist();d['max']=q.max(0).tolist()
    skin={'joints':[B+i for i in range(len(names))],'inverseBindMatrices':add(ib,'MAT4'),'skeleton':B+ix['root']}
    g=G(paths.BASE);an=[]
    lost=sorted(set(clips or [])-{a['name'].split('|')[-1] for a in g.j['animations']})
    if lost: sys.exit('the game skeleton has no clip called '+', '.join(lost))
    srcHip=np.array(S['DEF-hips']['bind'])[:3,3]*100;kh=J['DEF-hips'][2]/srcHip[2]
    for a in g.j['animations']:
        nm=a['name'].split('|')[-1]
        if clips and nm not in clips:continue
        sm=[];ch=[];tc={}
        for c in a['channels']:
            n=g.j['nodes'][c['target']['node']]['name'];p=c['target']['path']
            if n not in ix or p=='scale':continue
            if p=='translation' and n not in('DEF-hips','root'):continue
            s=a['samplers'][c['sampler']]
            if s['input'] not in tc:tc[s['input']]=add(g.acc(s['input']).astype(np.float32).reshape(-1),'SCALAR',None,True)
            v=g.acc(s['output'])
            if p=='translation':v=v*100*kh
            if n=='DEF-hips' and p=='translation':
                pass
            sm.append({'input':tc[s['input']],'output':add(v.astype(np.float32),'VEC4' if p=='rotation' else 'VEC3'),'interpolation':s.get('interpolation','LINEAR')});ch.append({'sampler':len(sm)-1,'target':{'node':B+ix[n],'path':p}})
        an.append({'name':nm,'samplers':sm,'channels':ch})
    while len(buf)%4:buf.append(0)
    j={'asset':{'version':'2.0','generator':'DREAM hero kit'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':nodes,'meshes':[{'primitives':prim}],'skins':[skin],'materials':ML,'accessors':ac,'bufferViews':bv,'buffers':[{'byteLength':len(buf)}],'animations':an}
    if imgs:j.update(images=imgs,textures=texs,samplers=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}])
    js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
    print(path,round(os.path.getsize(path)/1e6,2),'MB tris',sum(stats.values()),stats)
    return sum(stats.values())
