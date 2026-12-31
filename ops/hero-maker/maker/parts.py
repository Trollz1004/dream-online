# every piece of clothing, armour and gear a settings file can name
import bpy,math,random
from kit import *
F=V((0,-1,0)); D2=math.radians
def person(k,skin,hair):
    """head, eyes, hair"""
    H='DEF-head'
    for n,m in(('body','skin'),('eyes','eyes'),('brows','brows'),('lashes','lashes'),('hair','hair')):
        o=bpy.data.objects.get('T_'+n)
        if not o: continue
        o['mat']=m
        if n in('eyes','brows','lashes'): 
            o.vertex_groups.clear(); o.vertex_groups.new(name=H).add(range(len(o.data.vertices)),1,'REPLACE')
        k.out.append(o)
    pass
def coat_skirt(k,extra,z0=1.0,hem=.40,back=.30,open0=20,open1=42,flare=.55,mat='coat',cut=None,side=(1,-1),fold=1.,orn='band',res=(36,22)):
    hip=k.J['DEF-hips']; c0=V((0,-.005,z0)); R=k.radius(V((0,0,z0-.05)),V((0,0,z0+.05)),F)
    # smooth waist outline as an ellipse
    rad=lambda th:(R(.5,th,.0)-V((0,0,z0))).length
    a=(rad(math.pi/2)+rad(-math.pi/2))/2; f=(rad(0)+rad(math.pi))/2
    objs=[]
    for sd in side:
        S='L' if sd>0 else 'R'
        def pt(u,v,sd=sd,add=0.):
            o0,o1=D2(open0),D2(open1); th=(o0+(o1-o0)*v**.8)*(1-u)+math.pi*(1-.035*max(0,v-.35))*u
            zl=hem+(back-hem)*u**2
            if cut: zl=cut(sd,u,zl)
            z=z0+(zl-z0)*v; g=v**.85
            e=1/math.sqrt((math.sin(th)/a)**2+(math.cos(th)/f)**2)
            hipb=.045*math.sin(min(1,v*3.2)*math.pi/2)               # goes over the hips
            r=e+.012+add+hipb+flare*g*.30*(.75+.35*math.sin(th)**2)
            r+=fold*.021*g*math.sin(th*6.5+.8*sd+v*1.2)+fold*.008*g*math.sin(th*15+2*sd)
            return V((math.sin(th)*r*sd,-math.cos(th)*r-.005,z))
        o=k.grid('skirt'+S,lambda u,v:pt(u,v),res[0],res[1],mat)
        if sd>0: o.data.flip_normals()
        if orn: OR=[k.orn(o,orn,u=(0,.14),rep=(3,1),swap=True),k.orn(o,orn,v=(.80,1),u=(.0,1),rep=(5,1))]
        k.solid(o,.004)
        # cloth bones: 3 chains x 3
        CH=[.12,.5,.88]; 
        for ci,cu in enumerate(CH):
            for bi in range(3):
                extra[f'coat_{S}{ci}_{bi}']=('DEF-hips' if bi==0 else f'coat_{S}{ci}_{bi-1}',list(pt(cu,.08+bi*.30)))
        def w(co,_,S=S,sd=sd):
            v=max(0,min(1,(z0-co.z)/(z0-(hem+back)/2))); th=abs(math.atan2(co.x*sd,-co.y)); u=max(0,min(1,(th-D2(30))/(math.pi-D2(30))))
            x=(u-CH[0])/(CH[1]-CH[0]); x=max(0,min(2,x)); i=min(1,int(x)); fx=x-i; fx=fx*fx*(3-2*fx)
            q=(v-.08)/.30; r={}
            if q<=0: return {'DEF-hips':1.}
            lv={}
            if q<.5: lv={'h':.5-q,0:.5+q}
            else:
                q-=.5; j=min(2,int(q)); fr=q-j; lv={j:1-fr}
                if j<2: lv[j+1]=fr
                else: lv={2:1}
            for l,wt in lv.items():
                if l=='h': r['DEF-hips']=wt
                else:
                    for c,wc in((i,1-fx),(i+1,fx)):
                        if wc*wt>.01: r[f'coat_{S}{c}_{l}']=wc*wt
            return r
        k.skin(o,fn=w)
        if orn:[k.skin(q,fn=w) for q in OR]
        L=[resamp([pt(0,v/40,add=.006) for v in range(41)]+[pt(u/50,1,add=.006) for u in range(1,51)]+[pt(1,1-v/40,add=.006) for v in range(1,24)],.014,False)]
        s=k.tubes('seam_skirt'+S,[(L[0],False)],.0032,'seam'); k.skin(s,fn=w)
        objs.append(o)
    return objs
def plate(k,name,a,b,t0,t1,h0,h1,off,bone,mat='plate',nu=22,nv=14,shape=None,th=.005,seam=True,front=F,lip=.004,orn='panel',reach=.13):
    P=k.radius(a,b,front,reach); h0,h1=D2(h0),D2(h1)
    # sample + relax radius so armour is one clean shell, not a cast of the body
    ln=(b-a).length;ax=(b-a).normalized();base=np.zeros((nv,nu));dirs={}
    for j in range(nv):
        for i in range(nu):
            t=t0+(t1-t0)*j/(nv-1);h=h0+(h1-h0)*i/(nu-1);p=P(t,h,0);o=a+ax*(ln*t);base[j,i]=(p-o).length;dirs[j,i]=((p-o).normalized(),o)
    for _ in range(10):
        q=np.pad(base,1,mode='edge');avg=(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:])/4;base=np.maximum(avg,base*.5+avg*.5)
    def f(u,v):
        i,j=round(u*(nu-1)),round(v*(nv-1));d,o=dirs[j,i];e=off+(shape(u,v) if shape else 0)
        edge=min(u,1-u)*2*(nu/22); e-= .006*max(0,1-min(u,1-u)*9)
        return o+d*(base[j,i]+e)
    g=k.grid(name,f,nu,nv,mat); me=g.data
    c=sum((v.co for v in me.vertices),V())/len(me.vertices); m=a+(b-a)*((t0+t1)/2)
    if sum((p.normal.dot(p.center-m)) for p in me.polygons)<0: me.flip_normals()
    if seam:
        s=k.edges(g,.0026,'trim',name+'_rim',lift=.002); k.skin(s,fix=bone)
    if orn: k.skin(k.orn(g,orn),fix=bone)
    k.solid(g,-th); k.skin(g,fix=bone); return g
def pauldron(k,sd,n=4,size=1.,mat='plate',seam='trim',orn='panel'):
    S='L' if sd>0 else 'R'; c=k.J['DEF-upper_arm.'+S]+V((sd*.012,.004,-.012)); up='DEF-upper_arm.'+S
    for i in range(n):
        x0=-.075+i*.045; 
        def f(u,v,i=i,x0=x0):
            h=D2(-108+216*u); r=(.098-.007*i)*size; q=v
            x=x0+q*.066*(1-.35*abs(math.cos(math.pi*u))**3*0)+.018*math.sin(math.pi*u)*q
            bulge=.016*math.sin(math.pi*min(1,q*.8+.15)); dome=-.055*max(0,.35-(x+.075)/.12)**1.3 if i==0 else 0
            rr=r+bulge+dome-.012*i*0
            return c+V((sd*x,math.sin(h)*rr*.93,math.cos(h)*rr*1.0-.012*(x+.075)/.05*0))
        g=k.grid(f'pauld{S}{i}',f,26,8,mat)
        m=c
        if sum(p.normal.dot(p.center-m) for p in g.data.polygons)<0: g.data.flip_normals()
        s=k.edges(g,.0024,seam,f'pr{S}{i}',lift=.001)
        fn=(lambda co,_:{up:.55,'DEF-shoulder.'+S:.45}) if i==0 else (lambda co,_:{up:1.})
        k.skin(s,fn=fn);orn and i in(0,n-1) and k.skin(k.orn(g,orn,rep=(2,.5) if i==0 else (2,.3)),fn=fn);k.solid(g,-.004);k.skin(g,fn=fn)
def collar(k,h=.10,open_=38,mat='coat',flare=.03,orn='band',w=1.):
    c=V((0,k.J['DEF-neck'].y+.012,k.J['DEF-neck'].z-.022))
    def f(u,v):
        th=D2(open_+(360-2*open_)*u); b=(1-math.cos(th))/2
        rx,ry=.082*w+flare*v,.078*w+flare*v
        zz=-.012*(1-b)*1.6+h*v*(.72+.45*b)
        return c+V((math.sin(th)*rx,-math.cos(th)*ry+.012*v*b,zz+.0))
    g=k.grid('collar',f,40,8,mat)
    if sum(p.normal.dot(V((p.center.x,p.center.y,0))) for p in g.data.polygons)<0:g.data.flip_normals()
    s=k.edges(g,.003,'seam','collar_seam'); fn=lambda co,_:{'DEF-spine.003':.55,'DEF-neck':.45}
    k.skin(s,fn=fn);orn and k.skin(k.orn(g,orn,rep=(3,1)),fn=fn);k.solid(g,.006);k.skin(g,fn=fn)
def belt(k,z,w,off,tilt=0,mat='leather',name='belt',buckle=True,sag=0):
    P=k.radius(V((0,0,z-.1)),V((0,0,z+.1)),F); rs=[(P(.5,2*math.pi*i/48,0)-V((0,0,z))).length for i in range(48)]
    for _ in range(4): rs=[max(r,(rs[i-1]+rs[(i+1)%48])/2) for i,r in enumerate(rs)]
    def f(u,v):
        i=u*48;a=int(i)%48;r=rs[a]*(1-i%1)+rs[(a+1)%48]*(i%1);th=2*math.pi*u
        return V((math.sin(th)*(r+off),-math.cos(th)*(r+off),z+(v-.5)*w+tilt*math.sin(th)+sag*math.cos(th)))
    g=k.grid(name,f,48,4,mat,closed=True,uvs=(8,.6))
    if sum(p.normal.dot(V((p.center.x,p.center.y,0))) for p in g.data.polygons)<0:g.data.flip_normals()
    k.solid(g,.004);k.skin(g,fix='DEF-hips')
    if buckle:
        c=f(0,.5)+V((0,-.005,0)); L=[c+V((x*w*.62,0,y*w*.62)) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))]
        pts=[];
        for i in range(4):
            for t in range(6):pts.append(L[i].lerp(L[(i+1)%4],t/6))
        k.skin(k.tubes(name+'_b',[(pts,True)],.0038,'trim'),fix='DEF-hips')
def sword(k,p0,p1,w=.034,bone='DEF-spine.003',scab=True):
    """hilt over the shoulder, blade in a slim scabbard"""
    ax=(p1-p0).normalized(); sd=ax.cross(V((0,1,0))).normalized(); nr=sd.cross(ax); L=(p1-p0).length
    def bar(name,s0,s1,wf,tf,mat,nv=14):
        def f(u,v):
            t=2*math.pi*u; s=s0+(s1-s0)*v; c,sn=math.cos(t),math.sin(t); q=lambda x:math.copysign(abs(x)**.6,x)
            return p0+ax*s+sd*(q(c)*wf(v))+nr*(q(sn)*tf(v))
        g=k.grid(name,f,16,nv,mat,closed=True)
        bm=bmesh.new();bm.from_mesh(g.data);bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(g.data);bm.free();k.skin(g,fix=bone)
    bar('scab',0,L,lambda v:w*(1-.35*v**3)*(1-.9*max(0,v-.95)/.05),lambda v:.011*(1-.6*max(0,v-.95)/.05),'leather',24)
    for a in(.0,.30,.62,.93): bar('band%g'%a,L*a,L*a+.028,lambda v:w*1.08*(1-.35*a**3),lambda v:.014,'trim',3)
    bar('guard',-.024,-.004,lambda v:.092*(1-.3*abs(v-.5)),lambda v:.012,'trim',4)
    bar('grip',-.245,-.024,lambda v:.0125+.002*math.sin(v*40),lambda v:.0125,'leather',26)
    bar('pommel',-.275,-.245,lambda v:.021*math.sin(math.pi*(v*.8+.1)),lambda v:.021*math.sin(math.pi*(v*.8+.1)),'trim',7)
    k.skin(k.tubes('sword_seam',[(resamp([p0+ax*(L*t)+nr*-.0125 for t in(.06,.5,.9)],.02,False),False)],.0028,'seam'),fix=bone)
def base(k,suitdec=.30):
    s=k.suit; s['mat']='suit'; k.mod(s,'DECIMATE',ratio=suitdec); k.out.append(s)
    # trousers: the lower half is the same leather as the boots
    zc=k.J['DEF-hips'].z+.07; lo=s.copy(); lo.data=s.data.copy(); bpy.context.collection.objects.link(lo); lo['mat']='leather'; k.out.append(lo)
    # knee boots, not thigh boots: the trousers run unbroken from belt to knee
    bt=bpy.data.objects['T_boots'];kz=k.J['DEF-shin.L'].z+.05;bm=bmesh.new();bm.from_mesh(bt.data);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,kz),plane_no=(0,0,1),clear_outer=True);bm.to_mesh(bt.data);bm.free()
    for ob,sg in((s,1),(lo,-1)):
        bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,zc),plane_no=(0,0,sg),clear_inner=True)
        if sg<0: # nothing hidden inside the boots
            top=max(v.co.z for v in bpy.data.objects['T_boots'].data.vertices)-.10;bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().z<top],context='FACES')
        bm.to_mesh(ob.data);bm.free()
    for n in('boots','gloves'):
        o=bpy.data.objects.get('T_'+n)
        if o:
            o['mat']='leather'; k.out.append(o); N=[v.normal.copy() for v in o.data.vertices]
            for v,q in zip(o.data.vertices,N): v.co+=q*(.006 if n=='boots' else .002)
def jacket(k,zlo,off=.011,vee=None,arm=None,mat='coat',seam=True,dec=.22,top=None,sm=14,cuff=True):
    nz=k.J['DEF-neck'].z;ax=arm or k.J['DEF-hand.L'].x*.74;top=top or nz-.006
    jk=k.cut('jacket',[(V((0,0,zlo)),V((0,0,1))),(V((0,0,top)),V((0,0,-1))),(V((ax,0,0)),V((-1,0,0))),(V((-ax,0,0)),V((1,0,0)))],lambda c:off+.006*max(0,min(1,(abs(c.x)-.2)/.2)),mat,sm,
      holes=[[(V((0,-.02,0)),F),(V((0,0,vee)),V((1,0,.36))),(V((0,0,vee)),V((-1,0,.36)))]] if vee else None)
    k.mod(jk,'DECIMATE',ratio=dec)
    if seam:k.skin(k.edges(jk,.0028,'seam','jseam',flt=lambda c:c.z>zlo+.02 and (cuff or abs(c.x)<ax-.03)),near=2)
    k.solid(jk,.005);k.skin(jk);return jk
def limb(k,gau=True,gre=True,orn='panel'):
    for S in'LR':
        if gau:
            a,b=k.J['DEF-forearm.'+S],k.J['DEF-hand.'+S];plate(k,'gaunt'+S,a,b,.16,.93,-140,140,.012,'DEF-forearm.'+S,shape=lambda u,v:.012*(1-v)**2,front=V((0,0,1)),orn=orn)
        if gre:
            a,b=k.J['DEF-shin.'+S],k.J['DEF-foot.'+S]
            plate(k,'greave'+S,a,b,.10,.86,-82,82,.007,'DEF-shin.'+S,shape=lambda u,v:.010*(1-v)**2+.010*max(0,1-abs(u-.5)*7),reach=.095,orn=orn)
            c=a+V((0,-.01,0)) # knee cop
            def f(u,v,c=c):
                h=D2(-75+150*u);p=D2(-58+116*v);r=.064;rg=max(0,1-abs(u-.5)*5);return c+V((math.sin(h)*math.cos(p)*r,-math.cos(h)*math.cos(p)*r*1.08-.008-.012*rg*math.cos(p),math.sin(p)*r*1.25+.012+.022*rg*(v-.35)))
            g=k.grid('knee'+S,f,15,9,'plate')
            if sum(p.normal.dot(p.center-c) for p in g.data.polygons)<0:g.data.flip_normals()
            fn=lambda co,_,S=S:{'DEF-shin.'+S:.5,'DEF-thigh.'+S:.5}
            k.skin(k.edges(g,.0022,'trim','kr'+S,lift=.001),fn=fn);orn and k.skin(k.orn(g,orn),fn=fn);k.solid(g,-.004);k.skin(g,fn=fn)
def scarf(k,mat='cloth',r=.105,drop=.05,seed=1):
    n=k.J['DEF-neck'];rn=random.Random(seed)
    for i in range(3):
        ph=rn.random()*6;c=V((0,n.y+.008,n.z-.035+i*.026));R=r-.012*i
        def f(u,v,i=i,ph=ph,c=c,R=R):
            t=2*math.pi*u;q=2*math.pi*v;tk=.030+.006*math.sin(3*t+ph);w=.006*math.sin(7*t+2*q+ph)
            rr=R+(tk+w)*math.cos(q);z=(tk*.85+w)*math.sin(q)-drop*(.5+.5*math.cos(t))*(1-.28*i)+.012*math.sin(2*t+ph)
            return c+V((math.sin(t)*rr*1.04,-math.cos(t)*rr*.98,z))
        g=k.grid(f'scarf{i}',f,44,12,mat,closed=True)
        if sum(p.normal.dot(p.center-V((0,n.y,p.center.z))) for p in g.data.polygons)<0:g.data.flip_normals()
        k.skin(g,fn=lambda co,_:{'DEF-spine.003':.75,'DEF-neck':.25})
def pouch(k,x,y,z,yaw,w=.05,h=.065,d=.028,bone='DEF-hips',mat='leather'):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);M=Matrix.Translation(V((x,y,z)))@Matrix.Rotation(yaw,4,'Z')@Matrix.Diagonal((w,d,h,1));bm.transform(M);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.007,segments=2,affect='EDGES')
    fl=bmesh.new();bmesh.ops.create_cube(fl,size=1);fl.transform(Matrix.Translation(V((x,y,z+h*.24)))@Matrix.Rotation(yaw,4,'Z')@Matrix.Diagonal((w*1.08,d*1.25,h*.55,1)));bmesh.ops.bevel(fl,geom=fl.edges[:],offset=.006,segments=2,affect='EDGES')
    for n,b in(('p',bm),('f',fl)):
        me=bpy.data.meshes.new('pouch'+n);b.to_mesh(me);b.free();o=k.link('pouch'+n,me,mat);k.skin(o,fix=bone)
    q=V((x,y,z+h*.02))+Matrix.Rotation(yaw,3,'Z')@V((0,-d*.72,0));bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=8,v_segments=6,radius=.006);bm.transform(Matrix.Translation(q));me=bpy.data.meshes.new('stud');bm.to_mesh(me);bm.free();k.skin(k.link('stud',me,'trim'),fix=bone)
def bow(k,c,tilt=.5,L=.78,bone='DEF-spine.003'):
    ax=V((math.sin(tilt),0,math.cos(tilt)));sd=V((math.cos(tilt),0,-math.sin(tilt)))
    P=lambda t:c+ax*(t*L)+sd*(.17*(1-abs(t)**1.6*1.25)+.10*max(0,abs(t)-.78)**1*2.2)
    def bar(n,t0,t1,wf,tf,mat,nv):
        def f(u,v):
            t=t0+(t1-t0)*v;q=2*math.pi*u;tg=(P(t+.01)-P(t-.01)).normalized();nn=tg.cross(V((0,1,0))).normalized();return P(t)+nn*(math.cos(q)*wf(t))+V((0,1,0))*(math.sin(q)*tf(t))
        g=k.grid(n,f,10,nv,mat,closed=True);
        bm=bmesh.new();bm.from_mesh(g.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(g.data);bm.free();k.skin(g,fix=bone)
    bar('bow',-1,1,lambda t:.021*(1-.72*abs(t))+.002,lambda t:.012*(1-.5*abs(t)),'plate',46)
    bar('grip',-.13,.13,lambda t:.024,lambda t:.016,'leather',8)
    for q in(.2,.52,.86):
        for z in(1,-1):bar(f'bb{q}{z}',z*q,z*(q+.035),lambda t:.026*(1-.72*abs(t))+.003,lambda t:.016*(1-.5*abs(t)),'trim',4)
    k.skin(k.tubes('string',[([P(-.99).lerp(P(.99),i/12) for i in range(13)],False)],.0016,'seam'),fix=bone)
    for z in(1,-1):k.skin(k.tubes(f'bl{z}',[(resamp([P(z*(.24+.6*i/14))+V((0,.0125,0)) for i in range(15)],.02,False),False)],.0022,'seam'),fix=bone)
def quiver(k,p0,p1,bone='DEF-spine.003'):
    ax=(p1-p0).normalized();s1=ax.orthogonal().normalized();s2=ax.cross(s1)
    def cyl(n,a,b,r0,r1,m,o=V(),nu=14,nv=5):
        g=k.grid(n,lambda u,v:p0+o+ax*(a+(b-a)*v)+(s1*math.cos(2*math.pi*u)+s2*math.sin(2*math.pi*u))*(r0+(r1-r0)*v),nu,nv,m,closed=True);bm=bmesh.new();bm.from_mesh(g.data);bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(g.data);bm.free();k.skin(g,fix=bone)
    L=(p1-p0).length;cyl('q',0,L,.048,.036,'leather')
    for t in(0,.45,.94):cyl(f'qb{t}',L*t,L*t+.018,.051-.012*t,.050-.012*t,'trim')
    for i in range(6):
        a=i*1.047;o=(s1*math.cos(a)+s2*math.sin(a))*.026;cyl(f'ar{i}',-.13-.02*(i%3),.05,.003,.003,'leather',o,6,2)
        for w in range(3):
            q=a+w*2.09;d=(s1*math.cos(q)+s2*math.sin(q));b=p0+o;z=-.13-.02*(i%3);me=bpy.data.meshes.new('fl');me.from_pydata([b+ax*z,b+ax*(z+.07),b+ax*(z+.06)+d*.016,b+ax*(z+.005)+d*.016],[],[(0,1,2,3)]);k.skin(k.link('fl',me,'feather'),fix=bone)
def bell(k,mat='coat',orn='band',size=1.):
    for S,sd in(('L',1),('R',-1)):
        a,b=k.J['DEF-forearm.'+S],k.J['DEF-hand.'+S];x0=a.x*.86;x1=b.x*1.04;P=k.radius(a,b,V((0,0,1)),.13)
        def f(u,v,a=a,sd=sd,x0=x0,x1=x1):
            h=2*math.pi*u;r=.058+.075*size*v**1.5+.006*math.sin(6*h)*v;low=(.5-.5*math.cos(h));
            return V((x0+(x1-x0)*v+sd*.07*v*low*0,a.y+math.sin(h)*r*.72*sd,a.z+math.cos(h)*r-.20*size*v**1.7*low))
        g=k.grid('bell'+S,f,30,12,mat,closed=True);c=V((0,a.y,a.z-.03))
        if sum(p.normal.dot(V((0,p.center.y-c.y,p.center.z-c.z))) for p in g.data.polygons)<0:g.data.flip_normals()
        fn=lambda co,w,S=S,x0=x0:(lambda t:{'DEF-forearm.'+S:t,'DEF-upper_arm.'+S:1-t})(min(1,max(0,(abs(co.x)-abs(x0))/.09)))
        k.skin(k.edges(g,.0028,'seam','bs'+S,flt=lambda c,x1=x1:abs(c.x)>abs(x1)-.05),fn=fn);orn and k.skin(k.orn(g,orn,v=(.78,1),rep=(4,1)),fn=fn);k.solid(g,.003);k.skin(g,fn=fn)

# ---------------------------------------------------------------- pieces added for the Healer, Dragonclaw and Monk
NEEDS_BONES={'coat_skirt','mantle','tail_panel','sash'}
CHAINS=['coat_L0','coat_L1','coat_L2','coat_R2','coat_R1','coat_R0']
def outward(g,c):
    """turn the faces of a shell away from c (a point, or a function of the face centre)"""
    c=c if callable(c) else (lambda p,c=V(c):c)
    if sum(p.normal.dot(p.center-V(c(p.center))) for p in g.data.polygons)<0:g.data.flip_normals()
def coat_bones(k,extra,z0,z1,at):
    """six ropes of three bones for the game's cloth. at(angle,z) is a point on the cloth; angle 0 is the front, + is left"""
    A=[62,112,160,-160,-112,-62]
    for n,a in zip(CHAINS,A):
        for i in range(3):extra[f'{n}_{i}']=('DEF-hips' if i==0 else f'{n}_{i-1}',list(at(D2(a),z0+(z1-z0)*i/3)))
    def w(co,top='DEF-spine.003',soft=.22):
        a=math.degrees(math.atan2(co.x,-co.y));a=a if a>=0 else a+360;B=[62,112,160,200,248,298]
        i=0
        while i<4 and a>B[i+1]:i+=1
        f=max(0,min(1,(a-B[i])/(B[i+1]-B[i])));f=f*f*(3-2*f);q=(z0-co.z)/(z0-z1)*3;r={}
        if q<=0:
            s=min(1,(co.z-z0)/soft);return {top:s,'DEF-hips':1-s}
        lv={'h':.5-q,0:.5+q} if q<.5 else {}
        if not lv:
            q-=.5;j=min(2,int(q));t=q-j;lv={j:1-t,j+1:t} if j<2 else {2:1.}
        for l,x in lv.items():
            if l=='h':r['DEF-hips']=x
            else:
                for c,y in((i,1-f),(i+1,f)):
                    if x*y>.01:r[f'{CHAINS[c]}_{l}']=x*y
        return r
    return w
def spike(k,name,p,d,L,r,mat='plate',bend=(0,0,0),fix=None,fn=None,sides=8,n=9,flat=1.):
    p=V(p);d=V(d).normalized();P=[p+d*(L*i/(n-1))+V(bend)*(i/(n-1))**2*L for i in range(n)];sd=d.orthogonal().normalized();vs=[];fs=[]
    for i,c in enumerate(P):
        t=(P[min(i+1,n-1)]-P[max(i-1,0)]).normalized();a=(sd-t*sd.dot(t)).normalized();b=t.cross(a);rr=r*(1-i/(n-1))**.8+.0006
        vs+=[tuple(c+(a*math.cos(q)+b*math.sin(q)*flat)*rr) for q in[2*math.pi*j/sides for j in range(sides)]]
    for i in range(n-1):
        for j in range(sides):fs.append((i*sides+j,i*sides+(j+1)%sides,(i+1)*sides+(j+1)%sides,(i+1)*sides+j))
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=k.link(name,me,mat)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();k.skin(o,fix=fix,fn=fn);return o
def cuirass(k,off=.026,back=True,ridge=.014,orn='panel'):
    """the Knight's plate: a front and a back, cut straight across the chest"""
    z0,z1=k.J['DEF-hips'].z+.08,k.J['DEF-upper_arm.L'].z-.03
    plate(k,'cuir',V((0,.015,z0)),V((0,.015,z1)),.10,1.0,-84,84,off,'DEF-spine.003',nu=34,nv=20,reach=.40,shape=lambda u,v:ridge*math.exp(-((u-.5)/.10)**2)+.008*math.sin(math.pi*v),th=.006,orn=orn)
    if back:plate(k,'cuirb',V((0,.015,z0)),V((0,.015,z1)),.10,1.0,100,260,off,'DEF-spine.003',nu=26,nv=14,reach=.40,orn=orn)
def breastplate(k,off=.022,ridge=.014,half=.158,crest=True,low=.10):
    """a whole plate with a neck and arm openings, front and back in one"""
    z0,z1=k.J['DEF-hips'].z+low,k.J['DEF-neck'].z-.028
    o=k.cut('breast',[(V((0,0,z0)),V((0,0,1))),(V((0,0,z1)),V((0,0,-1))),(V((half,0,0)),V((-1,0,0))),(V((-half,0,0)),V((1,0,0)))],
      lambda c:off+(ridge*math.exp(-(c.x/.035)**2)*max(0,min(1,(z1-.05-c.z)/.12)) if c.y<0 else 0),'plate',34)
    k.mod(o,'DECIMATE',ratio=.30);k.skin(k.edges(o,.0034,'trim','breast_rim'),fix='DEF-spine.003');k.solid(o,.004);k.skin(o,fix='DEF-spine.003')
    if crest:
        a,b=V((0,.015,z0)),V((0,.015,z1));P=k.radius(a,b,F,.4);H=[[(P(.24+.50*j/9,D2(-44+88*i/15),0)-a.lerp(b,.24+.50*j/9)).length for i in range(16)] for j in range(10)];R=np.array(H)
        for _ in range(12):q=np.pad(R,1,mode='edge');R=np.maximum(R,(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:])/4)*.5+(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:])/8
        bv=BVHTree.FromPolygons([v.co for v in o.data.vertices],[p.vertices for p in o.data.polygons])
        def f(u,v):
            i,j=round(u*15),round(v*9);h=D2(-44+88*u);c=a.lerp(b,.24+.50*v);d=V((math.sin(h),-math.cos(h),0));t=bv.ray_cast(c+d*.6,-d,.6);return c+d*(((t[0]-c).dot(d) if t[0] else R[j,i]+off)+.003)
        g=k.grid('crest',f,16,10,'panel');outward(g,lambda p:(0,.015,p.z));k.skin(k.orn(g,'panel',lift=0),fix='DEF-spine.003');k.out.remove(g);bpy.data.objects.remove(g)
def trousers(k,mat='cloth',off=.013):
    """loose, matte, with folds behind the knee"""
    z0,z1=k.J['DEF-shin.L'].z-.10,k.J['DEF-hips'].z+.06
    o=k.cut('trousers',[(V((0,0,z0)),V((0,0,1))),(V((0,0,z1)),V((0,0,-1)))],lambda c:off+.007*max(0,math.sin(c.z*70+c.x*20))*max(0,min(1,(c.z-z0)/.1)),mat,10)
    k.mod(o,'DECIMATE',ratio=.22);k.skin(o)
def tunic(k,hem=.30,flare=.075,mat='cloth',orn=None,z0=None):
    """a short closed skirt from the belt to the thigh. It moves with both legs, so nothing shows through"""
    J=k.J;z0=z0 or J['DEF-hips'].z+.07;R=k.radius(V((0,0,z0-.10)),V((0,0,z0+.10)),F);P=k.radius(V((0,0,z0-.22)),V((0,0,z0-.02)),F,.4)
    rs=[max((R(.5,2*math.pi*i/48,0)-V((0,0,z0))).length,.93*(P(.5,2*math.pi*i/48,0)-V((0,0,z0-.12))).length) for i in range(48)]
    for _ in range(6):rs=[max(r,(rs[i-1]+rs[(i+1)%48])/2)*.5+(rs[i-1]+rs[(i+1)%48])/4 for i,r in enumerate(rs)]
    def f(u,v):
        i=u*48;a=int(i)%48;r=rs[a]*(1-i%1)+rs[(a+1)%48]*(i%1);h=2*math.pi*u
        r+=.018+.030*math.sin(min(1,v*2.5)*math.pi/2)+flare*v+(.012*math.sin(h*9)+.005*math.sin(h*17+1))*v;return V((math.sin(h)*r,-math.cos(h)*r*1.02,z0-hem*v))
    g=k.grid('tunic',f,64,12,mat,closed=True,uvs=(6,1));outward(g,lambda p:(0,0,p.z))
    def fn(co,_):
        v=max(0,min(1,(z0-co.z)/hem));t=.80*max(0,(v-.12)/.88);s=max(0,min(1,.5+co.x/.16));s=s*s*(3-2*s);return {'DEF-hips':1-t,'DEF-thigh.L':t*s,'DEF-thigh.R':t*(1-s)}
    if orn:k.skin(k.orn(g,orn,v=(.78,1),rep=(6,1)),fn=fn)
    k.skin(k.edges(g,.0030,'seam','tunic_hem',flt=lambda c:c.z<z0-hem*.5),fn=fn);k.solid(g,.004);k.skin(g,fn=fn)
def belt_pouches(k,z,angles,off=.060,w=.062,h=.082,d=.034):
    P=k.radius(V((0,0,z-.05)),V((0,0,z+.15)),F)
    for a in angles:
        p=P(.25,D2(a),off);pouch(k,p.x,p.y,p.z,D2(a),w=w,h=h,d=d)
def ladder(k,name,mid,half,n,fn,lift=.006,r=.0030):
    """a row of short stitches across a seam. mid(t) and half(t) give the middle point and the half width vector"""
    L=[]
    for i in range(n):
        t=(i+.5)/n;c,h=mid(t);L.append(([c+h*s for s in(-1,-.6,-.2,.2,.6,1)],False))
    o=k.tubes(name,L,r,'seam',k=5);k.skin(o,fn=fn);return o
def mantle(k,extra,hem=.47,strips=(-105,-143,180,143,105),width=.165,stitches=10):
    """the Healer's yoke, with one strip for each friend in the group"""
    J=k.J;uz,nz=J['DEF-upper_arm.L'].z,J['DEF-neck'].z;hz=J['DEF-hips'].z
    def shape(a,z):
        # one smooth bell: over the shoulders at the top, clear of the hips lower down
        t=(uz+.02-z)/(uz+.02-hem);t=max(0,min(1,t));rx=.232-.030*math.sin(math.pi*min(1,t*1.7))+.085*t;ry=.158+.010*math.sin(math.pi*t)+.115*t
        return V((math.sin(a)*rx,-math.cos(a)*ry+.030+.035*t,z))
    w=coat_bones(k,extra,hz+.02,hem,shape);top=uz-.055
    def yoke(u,v):
        a=D2(24+312*u);b=1-abs(math.cos(a));c=V((math.sin(a)*.088,-math.cos(a)*.082+J['DEF-neck'].y+.012,nz+.012+.010*(-math.cos(a))))
        e=shape(a,top-.045*(1-b)*max(0,-math.cos(a)));e.x*=1.02;s=v**.9;p=c.lerp(e,s);p.z+=.062*math.sin(math.pi*min(1,v*1.02))*(.55+.60*b);p+=V((math.sin(a),-math.cos(a),0))*.026*math.sin(math.pi*v);return p
    g=k.grid('yoke',yoke,56,12,'coat');outward(g,(0,.02,uz-.12))
    ys=lambda co,_:(lambda s:{'DEF-spine.003':1-.62*s,('DEF-shoulder.L' if co.x>0 else 'DEF-shoulder.R'):.62*s})(max(0,min(1,(abs(co.x)-.07)/.10)))
    o=k.orn(g,'band',v=(.74,1),rep=(6,1));k.skin(o,fn=ys);k.skin(k.edges(g,.0032,'seam','yoke_seam'),fn=ys);k.solid(g,.005);k.skin(g,fn=ys)
    c=yoke(0,.12).lerp(yoke(1,.12),.5)+V((0,-.012,0)) # clasp at the collarbone
    k.skin(k.tubes('clasp',[([yoke(0,.12)+V((0,-.006,0)),c+V((.02,-.008,0)),c+V((0,-.012,0)),c+V((-.02,-.008,0)),yoke(1,.12)+V((0,-.006,0))],False)],.008,'plate'),fix='DEF-spine.003')
    for i,deg in enumerate(strips):
        a0=D2(deg);z0=top+.035
        def pt(u,v,a0=a0,i=i,add=0.):
            z=z0+(hem+.02*math.sin(i*2.1)-z0)*v;c=shape(a0,z);R=math.hypot(c.x,c.y-.03);a=a0+(u-.5)*width*(.86+.30*v)/R
            p=shape(a,z);n=V((math.sin(a),-math.cos(a),0));return p+n*(.008+add+.012*v*math.sin(v*7+i*1.7)+.010*math.cos((u-.5)*math.pi*2)*v)
        g=k.grid(f'strip{i}',lambda u,v:pt(u,v),11,30,'coat');outward(g,lambda p:(0,.05,p.z))
        o=k.orn(g,'band',v=(.86,1),rep=(1,1));k.skin(o,fn=lambda co,_:w(co))
        rim=[pt(0,j/30,add=.003) for j in range(31)]+[pt(j/6,1,add=.003) for j in range(1,7)]+[pt(1,1-j/30,add=.003) for j in range(1,31)]
        k.skin(k.tubes(f'srim{i}',[(resamp(rim,.02,False),False)],.0032,'seam'),fn=lambda co,_:w(co))
        ladder(k,f'ladder{i}',lambda t:(pt(.5,.10+.80*t,add=.007),(pt(.68,.10+.80*t,add=.007)-pt(.32,.10+.80*t,add=.007))/2),None,stitches,lambda co,_:w(co))
        k.skin(k.tubes(f'slit{i}',[(resamp([pt(.5,.06+.90*j/30,add=.005) for j in range(31)],.02,False),False)],.0022,'seam'),fn=lambda co,_:w(co))
        k.solid(g,.004);k.skin(g,fn=lambda co,_:w(co))
def crook(k,p0,p1,L_hook=.20,bone='DEF-spine.003'):
    """shepherd's crook by day, street lamp by night: a staff with one plain curve and a small lamp under its tip"""
    p0,p1=V(p0),V(p1);ax=(p1-p0).normalized();sd=ax.cross(V((0,1,0))).normalized();n=sd.cross(ax)
    sd=sd if sd.x*p1.x<0 else -sd
    k.skin(k.tubes('staff',[(resamp([p0.lerp(p1,i/30) for i in range(31)],.05,False),False)],.0135,'wood',k=8),fix=bone)
    R=L_hook/2;c=p1+sd*R;H=[c-sd*(R*math.cos(q))+ax*(R*1.25*math.sin(q)) for q in[math.pi*1.12*i/22 for i in range(23)]]
    k.skin(k.tubes('hook',[([p1-ax*.10,p1-ax*.05]+H,False)],.0125,'plate',k=8),fix=bone)
    for t in(.02,.42,.62,.985):k.skin(k.tubes(f'ferrule{t}',[([p0.lerp(p1,t)+ax*x for x in(0,.008,.016,.024,.032)],False)],.019,'trim',k=8),fix=bone)
    e=H[-1]-ax*.045;bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=14,v_segments=9,radius=.034);bm.transform(Matrix.Translation(e)@Matrix.Diagonal((1,1,1.25,1)));me=bpy.data.meshes.new('lamp');bm.to_mesh(me);bm.free();k.skin(k.link('lamp',me,'seam'),fix=bone)
    for q in range(4):
        d=sd*math.cos(q*math.pi/2)+n*math.sin(q*math.pi/2);k.skin(k.tubes(f'cage{q}',[([e+ax*(.050*math.cos(t))+d*(.039*math.sin(t)) for t in[math.pi*i/10 for i in range(11)]],False)],.0032,'plate',k=5),fix=bone)
def scales(k,name,at,rows,size,fn,mat='coat',rim='trim'):
    """overlapping scales. at(row,i) gives point, outward and down, or None. Each scale is a domed leaf with a gold edge behind it"""
    O=[(-.62,-.12),(-.60,.42),(-.40,.80),(0,1.08),(.40,.80),(.60,.42),(.62,-.12)];V1=[];F1=[];V2=[];F2=[]
    for r in range(rows):
        i=0
        while True:
            q=at(r,i);i+=1
            if q is None:break
            if q is False:continue
            p,n,d=q;n=n.normalized();d=(d-n*d.dot(n)).normalized();x=d.cross(n)
            for vs,fs,s,l in((V1,F1,1.,.0),(V2,F2,1.13,-.0008)):
                b=len(vs);vs.append(p+d*(.45*size)+n*(.016*size/.05+l))
                for a,c in O:vs.append(p+x*(a*size*s*.98)+d*((c*s-(.02 if s>1 else 0))*size)+n*(.004+.010*c*size/.05+l))
                fs+=[(b,b+1+j,b+2+j) for j in range(6)]+[(b,b+7,b+1)]
    for nm,vs,fs,m in((name,V1,F1,mat),(name+'_rim',V2,F2,rim)):
        me=bpy.data.meshes.new(nm);me.from_pydata([tuple(v) for v in vs],[],fs);me.update();o=k.link(nm,me,m);o['whole']=1;k.skin(o,fn=fn)
def scale_coat(k,size=.052):
    """the Dragonclaw's sleeves and shoulders: scales from the cuff to the neck"""
    J=k.J;near=lambda co,_:_
    for S,sd in(('L',1),('R',-1)):
        a,b=J['DEF-upper_arm.'+S],J['DEF-hand.'+S];a=a+V((-sd*.075,0,0));P=k.radius(a,b,V((0,0,1)),.17);ln=(b-a).length;n=int(ln*.93/(size*.52))
        def at(r,i,P=P,n=n,a=a,b=b):
            m=11 if r<n*.45 else 10
            if i>=m:return None
            t=.03+.88*(r/n);h=2*math.pi*(i+(r%2)/2)/m
            if r<4 and math.cos(h)<-.2:return False
            p=P(t,h,.020);ax=(b-a).normalized();c=a+ax*((p-a).dot(ax));return p,(p-c),ax
        scales(k,'arm_scales'+S,at,n,size,None)
        for o in k.out[-2:]:k.skin(o,near=6)
    # across the back, from the collar down to the top of the tail
    z1=J['DEF-neck'].z+.005;z0=J['DEF-spine.003'].z-.05;c0=V((0,.01,0));tree=BVHTree.FromPolygons(*[sum(q,[]) for q in zip(*[([v.co.copy() for v in o.data.vertices],[tuple(p.vertices) for p in o.data.polygons]) for o in [next((x for x in k.out if x.name.startswith('breast') and x['mat']=='plate'),k.suit)]])])
    n=int((z1-z0)/(size*.60))
    def back(r,i):
        m=9
        if i>=m:return None
        z=z1-(r+.3)*size*.60;h=D2(108+144*(i+(r%2)/2)/m);d=V((math.sin(h),-math.cos(h),0));o=V((0,.01,z));t=tree.ray_cast(o+d*.5,-d,.5)
        if not t[0]:t=k.bvh.ray_cast(o+d*.5,-d,.5)
        if not t[0] or abs(t[0].x)>.150:return False
        return t[0]+d*.016,d+V((0,0,.22)),V((0,.05,-1))
    scales(k,'back_scales',back,n,size*1.12,lambda co,_:{'DEF-spine.003':1.})
def tail_panel(k,extra,hem=.30,size=.056):
    """one narrow panel down the back that tapers to a point, like a tail"""
    J=k.J;hz=J['DEF-hips'].z;z0=J['DEF-spine.003'].z-.02
    P=k.radius(V((0,.01,hz-.12)),V((0,.01,z0+.02)),F,.4);H=(z0+.02)-(hz-.12)
    def r0(z):
        z=max(hz-.02,z);p=P((z-(hz-.12))/H,math.pi,0);return p.y
    ys=[r0(z0+(hz-.02-z0)*i/20) for i in range(21)]
    for _ in range(6):ys=[max(y,(ys[max(0,i-1)]+ys[min(20,i+1)])/2) for i,y in enumerate(ys)]
    def shape(a,z):
        t=max(0,(hz-.02-z)/(hz-.02-hem));q=max(0,min(20,(z0-z)/(z0-hz+.02)*20));i=min(19,int(q));y=ys[i]+(ys[i+1]-ys[i])*(q-i)
        return V((math.sin(a)*(.19+.05*t),max(0,-math.cos(a))*(y+.030+.13*t**1.2)+min(0,-math.cos(a))*.14,z))
    w=coat_bones(k,extra,hz+.0,hem,shape)
    wd=lambda v:.150*(1-.10*v) if v<.55 else .135*(1-((v-.55)/.45)**1.5)+.006
    def pt(u,v,add=0.):
        z=z0+(hem-z0)*v;c=shape(math.pi,z);x=(u-.5)*2*wd(v);return V((x,c.y+add-.35*x*x/.15+.010*math.cos(x*40)*v,z))
    g=k.grid('tail',lambda u,v:pt(u,v),13,40,'coat');outward(g,lambda p:(p.x,p.y-1,p.z));fn=lambda co,_:w(co)
    rim=[pt(0,j/40,.004) for j in range(41)]+[pt(1,1-j/40,.004) for j in range(41)];k.skin(k.tubes('tail_rim',[(resamp(rim,.018,False),False)],.0038,'seam'),fn=fn)
    k.solid(g,.005);k.skin(g,fn=fn);n=int((z0-hem)/(size*.66))
    def at(r,i):
        v=(r+.2)/n;m=max(1,round(2*wd(v)/(size*.92)))
        if i>=m or v>.985:return None
        u=(i+.5+(.25 if r%2 else -.25)*(m>1))/m;p=pt(u,v,.006);return p,V((0,1,.10)),pt(u,min(1,v+.02))-pt(u,v)
    scales(k,'tail_scales',at,n,size,fn)
def claws(k,length=.20):
    """a pair of dragon claws: two rails along each forearm, two heavy talons over the fist and one from below"""
    for S,sd in(('L',1),('R',-1)):
        a,b=k.J['DEF-forearm.'+S],k.J['DEF-hand.'+S];x=V((sd,0,0));bone='DEF-forearm.'+S;hd='DEF-hand.'+S
        for i,t in enumerate((.36,.80)):
            c=a.lerp(b,t);r=.062-.008*i;k.skin(k.tubes(f'cband{S}{i}',[([c+V((0,math.sin(q)*r,math.cos(q)*r*1.05)) for q in[2*math.pi*j/22 for j in range(22)]],True)],.0075,'plate'),fix=bone)
        for y in(-.034,.034):
            L=[a.lerp(b,.30)+V((0,y,.066)),a.lerp(b,.6)+V((0,y,.062)),b+V((-sd*.01,y,.058)),b+x*.05+V((0,y,.050))];k.skin(k.tubes(f'rail{S}{y}',[(resamp(L,.02,False),False)],.0085,'plate'),fix=bone)
            spike(k,f'talon{S}{y}',b+x*.03+V((0,y,.052)),x*1.+V((0,y*2,.18)),length,.0205,mat='trim' if 0 else 'plate',bend=(sd*-.05,0,-.42),fix=hd,n=14,sides=9,flat=.62)
        spike(k,f'under{S}',b+x*.0+V((0,0,-.040)),x+V((0,0,-.35)),length*.62,.015,bend=(0,0,.55),fix=hd,n=11,flat=.7)
        k.skin(k.tubes('knuckle'+S,[([b+x*.055+V((0,y,.050)) for y in(-.040,-.02,0,.02,.040)],False)],.010,'plate'),fix=hd)
def sash(k,extra,width=.20,hem=.34,tail=.17):
    """the Monk's long wrap: left shoulder to right hip, round the waist, and two tails behind the hips"""
    J=k.J;hz=J['DEF-hips'].z;w0=hz+.085;nz=J['DEF-neck'].z;top=V((.098,.0,nz-.015));low=V((-.150,.0,w0));c=(top+low)/2+V((0,.012,0));ax=(top-low).normalized();nr=ax.cross(V((0,1,0))).normalized()
    N=72;W=7;base=np.zeros((N,W))
    def ray(o,d):
        h=k.bvh.ray_cast(o+d*.55,-d,.55);return (h[0]-o).dot(d) if h[0] else 0
    for i in range(N):
        q=2*math.pi*i/N;d=ax*math.cos(q)+V((0,-1,0))*math.sin(q)
        for j in range(W):base[i,j]=ray(c+nr*((j/(W-1)-.5)*width),d)
    med=np.median(base,1);base=np.minimum(base,med[:,None]+.03);base=np.maximum(base,med[:,None]-.03)
    for _ in range(9):
        avg=(np.roll(base,1,0)+np.roll(base,-1,0))/2;base=np.maximum(base,avg)*.5+avg*.5
    for _ in range(2):base[:,1:-1]=(base[:,:-2]+base[:,2:]+base[:,1:-1]*2)/4
    def f(u,v,add=0.):
        i=u*N;a=int(i)%N;fr=i-int(i);x=v*(W-1);j=min(W-2,int(x));fv=x-j
        r=(base[a,j]*(1-fv)+base[a,j+1]*fv)*(1-fr)+(base[(a+1)%N,j]*(1-fv)+base[(a+1)%N,j+1]*fv)*fr
        q=2*math.pi*u;d=ax*math.cos(q)+V((0,-1,0))*math.sin(q);return c+nr*((v-.5)*width)+d*(r+.041+.014*max(0,math.cos(q))**2+add+.004*math.sin(v*17+3*math.sin(q)))
    g=k.grid('wrap',f,N,12,'coat',closed=True,uvs=(6,1));outward(g,c)
    # follows the body under it, but never the arms
    fn=lambda co,wt:(lambda t:{'DEF-hips':1-t,'DEF-spine.003':t})(max(0,min(1,(co.z-w0-.02)/.22)))
    for v in(.0,1.):k.skin(k.tubes(f'wedge{v}',[([f(i/N,v,.002) for i in range(N)],True)],.0030,'seam'),fn=fn)
    ladder(k,'bars',lambda t:(f(t,.5,.005),(f(t,.80,.005)-f(t,.20,.005))/2),None,14,fn,r=.0026)
    k.solid(g,.005);k.skin(g,fn=fn)
    belt(k,w0-.015,.120,.040,mat='coat',name='waist_wrap',buckle=False);belt(k,w0-.015,.030,.054,name='cord',mat='leather')
    R=k.radius(V((0,0,w0-.2)),V((0,0,w0)),F)
    def shape(a,z):
        t=max(0,min(1,(w0-z)/(w0-hem)));p=V((math.sin(a)*(.205+.15*t),-math.cos(a)*(.175+.19*t),z));return p
    w=coat_bones(k,extra,w0-.03,hem,shape);tf=lambda co,_:w(co)
    for s in(1,-1):
        a0=D2(132)*s
        def pt(u,v,s=s,a0=a0,add=0.):
            z=w0-.02+(hem-.02*s-w0+.02)*v;cc=shape(a0,z);rr=math.hypot(cc.x,cc.y);a=a0+(u-.5)*tail*(.85+.35*v)/rr;p=shape(a,z);n=V((math.sin(a),-math.cos(a),0));return p+n*(.014+add+.016*v*math.sin(5*v+s)+.008*math.sin(u*9)*v)
        g=k.grid(f'tail{s}',lambda u,v:pt(u,v),12,32,'coat');outward(g,lambda p:(0,0,p.z))
        k.skin(k.orn(g,'band',v=(.84,1),rep=(1,1)),fn=tf)
        rim=[pt(0,j/30,add=.003) for j in range(31)]+[pt(j/6,1,add=.003) for j in range(1,7)]+[pt(1,1-j/30,add=.003) for j in range(1,31)];k.skin(k.tubes(f'trim{s}',[(resamp(rim,.02,False),False)],.0030,'seam'),fn=tf)
        ladder(k,f'tbars{s}',lambda t:(pt(.5,.08+.72*t,add=.006),(pt(.86,.08+.72*t,add=.006)-pt(.14,.08+.72*t,add=.006))/2),None,5,tf,r=.0028)
        k.solid(g,.004);k.skin(g,fn=tf)
def longstaff(k,p0,p1,bone='DEF-spine.003'):
    p0,p1=V(p0),V(p1);ax=(p1-p0).normalized()
    k.skin(k.tubes('pole',[(resamp([p0.lerp(p1,i/40) for i in range(41)],.05,False),False)],.0155,'wood',k=9),fix=bone)
    for a,b,m,r in((0,.09,'plate',.020),(.91,1,'plate',.020),(.41,.59,'leather',.0185),(.095,.105,'trim',.022),(.895,.905,'trim',.022)):k.skin(k.tubes(f'st{a}',[([p0.lerp(p1,a+(b-a)*i/8) for i in range(9)],False)],r,m,k=9),fix=bone)
def quilt(k,z0,arm=.74):
    """a quilted arming jacket: raised rows across the chest, a high collar"""
    jacket(k,z0,off=.012,seam=False,arm=k.J['DEF-hand.L'].x*arm,mat='cloth',dec=.20)

def soles(k,mat='wood'):
    """thick soles with a heel, and two straps, so a boot reads as a boot. Runs on any boot asset"""
    from mathutils import geometry
    bt=next(o for o in bpy.data.objects if o.name.startswith('T_boots'));J=k.J
    for S,sd in(('L',1),('R',-1)):
        pts=[bt.matrix_world@v.co for v in bt.data.vertices if v.co.x*sd>0];zb=min(p.z for p in pts);low=[p for p in pts if p.z<zb+.035]
        hull=[low[i] for i in geometry.convex_hull_2d([(p.x,p.y) for p in low])];c=sum((V((p.x,p.y,0)) for p in hull),V((0,0,0)))/len(hull)
        ang=lambda q:max(((p.x-c.x)*math.cos(q)+(p.y-c.y)*math.sin(q)) for p in hull)
        def edge(q):  # where a ray from the middle leaves the hull
            d=V((math.cos(q),math.sin(q),0));best=0
            for i in range(len(hull)):
                a,b=hull[i],hull[(i+1)%len(hull)];h=geometry.intersect_line_line_2d((c.x,c.y),(c.x+d.x,c.y+d.y),(a.x,a.y),(b.x,b.y))
                if h:best=max(best,(h[0]-c.x)*d.x+(h[1]-c.y)*d.y)
            return best
        R=[edge(2*math.pi*i/40) for i in range(40)]
        def f(u,v):
            i=round(u*40)%40;q=2*math.pi*u;r=(R[i]+.016)*(1 if v<.7 else (1-v)/.3);z=zb+.030-.034*min(1,v/.5);return V((c.x+math.cos(q)*r,c.y+math.sin(q)*r,z))
        g=k.grid('sole'+S,f,40,6,mat,closed=True);outward(g,V((c.x,c.y,zb+.05)));k.skin(g,near=4)
