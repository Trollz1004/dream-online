# an adult body, posed to match the game's skeleton. Runs in its own process.
import sys,json,glob,math,os,bpy,numpy as np
import checks,paths
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from mathutils import Matrix,Vector as V
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
from bl_ext.user_default.mpfb.services.locationservice import LocationService as L
NAME=sys.argv[1]; settings=json.load(open(f'{paths.HERE}/heroes/{NAME}.json')); checks.settings(NAME,settings); cfg=settings['body']
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
m=T.get_default_macro_info_dict(); m.update(cfg['macro']); m['race']=cfg['race']
b=H.create_human(macro_detail_dict=m); td=L.get_mpfb_data('targets')
for k,w in cfg['targets'].items():
    for sd in (('l','r') if '{}' in k else ('',)):
        p=td+'/'+k.format(sd)+'.target.gz'
        if os.path.exists(p): T.load_target(b,p,weight=w)
        else: sys.exit('no such body slider: '+k)
T.bake_targets(b)
rig=H.add_builtin_rig(b,'game_engine')
PK=paths.PACKS+'/'
def g(p):
    r=sorted(glob.glob(PK+p,recursive=True)); assert r,p; return r[0]
objs={'body':b}
for k,(p,t) in cfg['assets'].items():
    o=H.add_mhclo_asset(g(p),b,asset_type=t,subdiv_levels=0,material_type='MAKESKIN'); objs[k]=o
MAP={'pelvis':'DEF-hips','spine_01':'DEF-spine.001','spine_02':'DEF-spine.002','spine_03':'DEF-spine.003','neck_01':'DEF-neck','head':'DEF-head'}
for s,S in(('l','L'),('r','R')):
    for a,c in(('clavicle','shoulder'),('upperarm','upper_arm'),('lowerarm','forearm'),('hand','hand'),('thigh','thigh'),('calf','shin'),('foot','foot'),('ball','toe')): MAP[a+'_'+s]='DEF-'+c+'.'+S
    for f in('index','middle','ring','pinky','thumb'):
        for i in'123': MAP[f'{f}_0{i}_{s}']='DEF-'+('' if f=='thumb' else 'f_')+f'{f}.0{i}.{S}'
src={k:np.array(v['bind'])*1 for k,v in json.load(open(paths.RIG)).items()}
sp=lambda n: V(src[MAP[n]][:3,3]*100)
P=rig.pose.bones; mw=rig.matrix_world
def head(n): return mw@P[n].head
def rot(n,R):
    pb=P[n];h=head(n).copy();M=mw@pb.matrix
    pb.matrix=mw.inverted()@(Matrix.Translation(h)@R.to_4x4()@Matrix.Translation(-h))@M; bpy.context.view_layer.update()
def aim(n,c): rot(n,(head(c)-head(n)).rotation_difference(sp(c)-sp(n)).to_matrix())
def frame(a,mid,i,p):
    x=(mid-a).normalized(); z=x.cross(p-i).normalized(); return Matrix((x,z.cross(x),z)).transposed()
for s in'lr':
    aim('upperarm_'+s,'lowerarm_'+s);aim('lowerarm_'+s,'hand_'+s)
    q=['hand_'+s,'middle_01_'+s,'index_01_'+s,'pinky_01_'+s]
    A=frame(*[head(n) for n in q]);B=frame(*[sp(n) for n in q]); R=B@A.transposed()
    ax=(head('hand_'+s)-head('lowerarm_'+s)).normalized(); qd=R.to_quaternion(); tw=2*math.atan2(V((qd.x,qd.y,qd.z)).dot(ax),qd.w); tw=(tw+math.pi)%(2*math.pi)-math.pi
    print('twist',s,round(math.degrees(tw)))
    rot('upperarm_'+s,Matrix.Rotation(tw*.3,3,ax)); aim('lowerarm_'+s,'hand_'+s); rot('lowerarm_'+s,Matrix.Rotation(tw*.4,3,ax))
    A=frame(*[head(n) for n in q]); rot('hand_'+s,B@A.transposed())
    for f in('index','middle','ring','pinky','thumb'):
        for i in'12': aim(f'{f}_0{i}_{s}',f'{f}_0{int(i)+1}_{s}')
    aim('thigh_'+s,'calf_'+s);aim('calf_'+s,'foot_'+s);aim('foot_'+s,'ball_'+s)
J={MAP[n]:list(head(n)) for n in MAP}; J['root']=[0,0,0]
dg=bpy.context.evaluated_depsgraph_get()
keep=[]
for k,o in objs.items():
    for md in o.modifiers: md.show_viewport=True
    if k=='body':
        for md in list(o.modifiers):
            if md.type=='SUBSURF': o.modifiers.remove(md)
    bpy.context.view_layer.update(); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get())
    n=bpy.data.objects.new('T_'+k,me); me.transform(o.matrix_world); bpy.context.collection.objects.link(n)
    if not n.vertex_groups:
        for vg in o.vertex_groups: n.vertex_groups.new(name=vg.name)
    for vg in n.vertex_groups:
        if vg.name in MAP: vg.name=MAP[vg.name]
    keep.append(n); print(k,len(me.vertices),len(me.polygons),[x.name for x in me.materials],len(n.vertex_groups))
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
zs=lambda o:[v.co.z for v in o.data.vertices]; zmin=min(min(zs(o)) for o in keep); height=max(zs(bpy.data.objects['T_body']))-zmin; print('zmin',zmin,'height',height)  # T_body is the head: the rest is under the clothes
checks.adult_measures(height,J['DEF-head'][2]-zmin)
json.dump(J,open(f'{paths.WORK}/{NAME}_j.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=f'{paths.WORK}/{NAME}.blend')
open(f'{paths.WORK}/{NAME}_body.txt','w').write(checks.fingerprint(settings))
