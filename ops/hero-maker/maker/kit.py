# garment tools: everything is built off the T-posed suit surface
import bpy,bmesh,json,math,numpy as np
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import paths
class Kit:
    def __init__(s,name):
        bpy.ops.wm.open_mainfile(filepath=f'{paths.WORK}/{name}.blend')
        s.J={k:V(v) for k,v in json.load(open(f'{paths.WORK}/{name}_j.json')).items()}
        s.suit=bpy.data.objects['T_suit']; me=s.suit.data
        s.bvh=BVHTree.FromPolygons([v.co for v in me.vertices],[p.vertices for p in me.polygons])
        s.kd=KDTree(len(me.vertices))
        for i,v in enumerate(me.vertices): s.kd.insert(v.co,i)
        s.kd.balance()
        s.gn=[g.name for g in s.suit.vertex_groups]
        s.W=[{s.gn[g.group]:g.weight for g in v.groups if s.gn[g.group].startswith('DEF') and g.weight>.01} for v in me.vertices]
        s.out=[]
    def link(s,name,me,mat):
        o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); o['mat']=mat
        for p in me.polygons: p.use_smooth=True
        s.out.append(o); return o
    def skin(s,o,fix=None,near=4,fn=None):
        for v in o.data.vertices:
            for g in list(v.groups): o.vertex_groups[g.group].remove([v.index]) if g.group<len(o.vertex_groups) else None
        o.vertex_groups.clear(); gs={}
        for v in o.data.vertices:
            if fix: w={fix:1.}
            else:
                w={}
                for co,i,d in s.kd.find_n(v.co,near):
                    for k,x in s.W[i].items(): w[k]=w.get(k,0)+x/(d+.004)
            if fn: w=fn(v.co,w)
            w=dict(sorted(w.items(),key=lambda x:-x[1])[:4]); t=sum(w.values()) or 1
            for k,x in w.items():
                g=gs.get(k) or gs.setdefault(k,o.vertex_groups.new(name=k)); g.add([v.index],x/t,'REPLACE')
        return o
    def mod(s,o,type,**k):
        m=o.modifiers.new(type,type)
        for a,b in k.items(): setattr(m,a,b)
        bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()),preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get())
        nm=[g.name for g in o.vertex_groups]; o.modifiers.clear(); o.data=me
        if len(o.vertex_groups)!=len(nm):
            o.vertex_groups.clear(); [o.vertex_groups.new(name=n) for n in nm]
        for p in me.polygons: p.use_smooth=True
        return o
    def cut(s,name,planes,off,mat,smooth=12,holes=None,thick=.004,keep=None):
        """copy the suit, slice by planes [(point,normal)] keeping the +normal side, push out, smooth into cloth"""
        bm=bmesh.new(); bm.from_mesh(s.suit.data)
        if keep: bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES')
        for p,n in planes: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p,plane_no=n,clear_inner=True,dist=1e-5)
        if holes:
            for pl in holes: # each hole = list of planes; region inside all is removed
                for p,n in pl: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p,plane_no=n,dist=1e-5)
                bmesh.ops.delete(bm,geom=[f for f in bm.faces if all((f.calc_center_median()-V(p)).dot(V(n))>0 for p,n in pl)],context='FACES')
        bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0004)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        bm.normal_update()
        for v in bm.verts: v.co+=v.normal*(off(v.co) if callable(off) else off)
        bd={v for e in bm.edges if e.is_boundary for v in e.verts}
        for L in bm.verts.layers.deform.values(): bm.verts.layers.deform.remove(L)
        for _ in range(smooth):
            new={}
            for v in bm.verts:
                nb=[e.other_vert(v) for e in v.link_edges if (not(v in bd) or e.is_boundary)]
                if nb: a=sum((n.co for n in nb),V())/len(nb); new[v]=v.co.lerp(a,.5)
            for v,c in new.items(): v.co=c
        me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return s.link(name,me,mat)
    def edges(s,o,r,mat,name,flt=None,lift=.002):
        """tube along open borders: the light seam"""
        bm=bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); E=[e for e in bm.edges if e.is_boundary and(not flt or flt((e.verts[0].co+e.verts[1].co)/2))]
        adj={}
        for e in E:
            for a,b in((e.verts[0],e.verts[1]),(e.verts[1],e.verts[0])): adj.setdefault(a,[]).append(b)
        seen=set(); L=[]
        for st in sorted(adj,key=lambda v:len(adj[v])):
            if st in seen: continue
            path=[st]; seen.add(st)
            while True:
                n=[x for x in adj[path[-1]] if x not in seen]
                if not n: break
                path.append(n[0]); seen.add(n[0])
            if len(path)>4: L.append(([v.co+v.normal*lift for v in path],[v.normal.copy() for v in path],path[0] in adj[path[-1]]))
        bm.free(); return s.tubes(name,[(resamp(p,.012,c),c) for p,n,c in L],r,mat)
    def tubes(s,name,L,r,mat,k=6):
        vs=[];fs=[]
        for P,c in L:
            n=len(P)
            if n<3: continue
            u=None; b=len(vs)
            for i in range(n):
                t=(P[(i+1)%n if c else min(i+1,n-1)]-P[(i-1)%n if c else max(i-1,0)]).normalized()
                u=(u-t*u.dot(t)).normalized() if u else t.orthogonal().normalized(); w=t.cross(u)
                rr=r*(1 if c else min(1,.3+i/3,.3+(n-1-i)/3))
                vs+=[P[i]+(u*math.cos(a)+w*math.sin(a))*rr for a in[2*math.pi*j/k for j in range(k)]]
            for i in range(n if c else n-1):
                for j in range(k): fs.append((b+i*k+j,b+i*k+(j+1)%k,b+((i+1)%n)*k+(j+1)%k,b+((i+1)%n)*k+j))
        me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in vs],[],fs); me.update(); return s.link(name,me,mat)
    def grid(s,name,f,nu,nv,mat,closed=False,uvs=(1,1)):
        """f(u,v)->point"""
        vs=[tuple(f(i/(nu if closed else nu-1),j/(nv-1))) for j in range(nv) for i in range(nu)]
        fs=[(j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i) for j in range(nv-1) for i in range(nu if closed else nu-1)]
        me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); uv=me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for li,(a,b) in zip(p.loop_indices,((0,0),(1,0),(1,1),(0,1))):
                j,i=divmod(p.vertices[0],nu); uv.data[li].uv=((i+a)/nu*uvs[0],(j+b)/nv*uvs[1])
        me.update(); o=s.link(name,me,mat)
        P=[V(v) for v in vs]; lu=max(sum((P[j*nu+i+1]-P[j*nu+i]).length for i in range(nu-1)) for j in range(nv)); lv=max(sum((P[j*nu+nu+i]-P[j*nu+i]).length for j in range(nv-1)) for i in range(0,nu,4))
        o['guv']=(lu/uvs[0],lv/uvs[1]); return o
    def orn(s,g,mat,u=(0,1),v=(0,1),rep=(1,1),swap=False,lift=.0016,skin=None):
        '''ornament laid on a grid garment before it gets thickness'''
        me=g.data.copy();uv=me.uv_layers[0].uv;bm=bmesh.new();bm.from_mesh(me);U=bm.loops.layers.uv[0]
        def ins(f):
            c=sum((l[U].uv for l in f.loops),bm.loops[0][U].uv*0 if False else f.loops[0][U].uv*0)/len(f.loops);return u[0]<=c.x<=u[1] and v[0]<=c.y<=v[1]
        bm.faces.ensure_lookup_table();bmesh.ops.delete(bm,geom=[f for f in bm.faces if not ins(f)],context='FACES');bm.normal_update()
        L=[(l,l[U].uv.copy()) for f in bm.faces for l in f.loops];x0=min(q.x for _,q in L);x1=max(q.x for _,q in L);y0=min(q.y for _,q in L);y1=max(q.y for _,q in L)
        for l,q in L:
            a,b=(q.x-x0)/(x1-x0),(q.y-y0)/(y1-y0)
            l[U].uv=((b*rep[0],a*rep[1]) if swap else (a*rep[0],1-b*rep[1]))
        for x in bm.verts:x.co+=x.normal*lift
        bm.to_mesh(me);bm.free();o=s.link(g.name+'_orn',me,mat);return o
    def radius(s,a,b,front,reach=.45):
        """distance of the suit from a limb axis; theta 0 = front"""
        ax=(b-a).normalized(); fr=(front-ax*front.dot(ax)).normalized(); sd=ax.cross(fr); ln=(b-a).length
        def R(t,th,sm=2):
            q=[]
            for dt in(-.015,0,.015):
                for da in(-.18,0,.18):
                    d=fr*math.cos(th+da)+sd*math.sin(th+da); o=a+ax*(ln*t+dt); h=s.bvh.ray_cast(o+d*reach,-d,reach)
                    if h[0]: q.append((h[0]-o).dot(d))
            q.sort(); return q[len(q)//2] if q else .05
        def P(t,th,extra): 
            d=fr*math.cos(th)+sd*math.sin(th); return a+ax*(ln*t)+d*(R(t,th)+extra)
        return P
    def solid(s,o,t,bevel=0):
        s.mod(o,'SOLIDIFY',thickness=abs(t),offset=-1,use_even_offset=True)
        if bevel: s.mod(o,'BEVEL',width=bevel,segments=2,limit_method='ANGLE',angle_limit=.7)
        return o
def resamp(P,d,closed):
    P=[V(p) for p in P]
    for _ in range(3): P=[(P[i-1]+P[i]*2+P[(i+1)%len(P)])/4 if closed or 0<i<len(P)-1 else P[i] for i in range(len(P))]
    if closed: P=P+[P[0]]
    out=[P[0]];acc=0
    for a,b in zip(P,P[1:]):
        L=(b-a).length
        while L>0 and acc+L>=d: a=a+(b-a)*((d-acc)/L); out.append(a); L=(b-a).length; acc=0
        acc+=L
    if closed and len(out)>3 and (out[-1]-out[0]).length<d*.6: out.pop()
    return out
