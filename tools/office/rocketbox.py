# render.py root out specs...   spec = avatar:anim:fraction
import bpy,sys,os,glob,math
from mathutils import Vector
R,OUT=sys.argv[1:3]
def load(av):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d=f'{R}/rocketbox/avatars/{av}'
    bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{av}.fbx')
    arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');me=next(o for o in bpy.data.objects if o.type=='MESH')
    for m in me.data.materials:
        m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
        b=nt.nodes.new('ShaderNodeBsdfPrincipled');o=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(b.outputs[0],o.inputs[0]);b.inputs['Roughness'].default_value=.7
        p=f'{d}/Textures/{m.name}_color.tga'
        if not os.path.exists(p): p=p.replace('_color','_opacity_color')
        if not os.path.exists(p): print('no tex',p,os.listdir(d+'/Textures'));continue
        t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(p);nt.links.new(t.outputs[0],b.inputs['Base Color'])
        if 'opacity' in p: nt.links.new(t.outputs[1],b.inputs['Alpha']);nt.links.new(t.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=.8;nt.links.remove(b.inputs['Base Color'].links[0]);b.inputs['Base Color'].default_value=(0,0,0,1)  # unlit: hair cards self-shadow black
    return arm,me
def transfer(arm,n,fr=None,step=1):
    """Rocketbox clip -> avatar: copy absolute local transforms (each clip file has its own rest pose)."""
    old=set(bpy.data.objects);bpy.ops.import_scene.fbx(filepath=f'{R}/rocketbox/anims/{n}.max.fbx')
    nw=set(bpy.data.objects)-old;a=next(o for o in nw if o.type=='ARMATURE');act=a.animation_data.action
    f0,f1=map(int,act.frame_range);S=bpy.context.scene
    frames=[int(f0+(f1-f0)*fr)] if fr is not None else range(f0,f1+1,step)
    for k,f in enumerate(frames):
        S.frame_set(f);arm.matrix_world=a.matrix_world.copy()
        for pb in arm.pose.bones:
            q=a.pose.bones.get(pb.name)
            if not q: continue
            ab=(q.parent.matrix.inverted()@q.matrix) if q.parent else q.matrix.copy()
            b=pb.bone;rest=(b.parent.matrix_local.inverted()@b.matrix_local) if b.parent else b.matrix_local
            m=rest.inverted()@ab;pb.rotation_mode='QUATERNION';pb.rotation_quaternion=m.to_quaternion()
            if not pb.parent: pb.location=m.to_translation()
            if fr is None: pb.keyframe_insert('rotation_quaternion',frame=k)
            if fr is None and not pb.parent: pb.keyframe_insert('location',frame=k)
        if fr is None:
            arm.rotation_mode='QUATERNION';arm.keyframe_insert('location',frame=k);arm.keyframe_insert('rotation_quaternion',frame=k)
    for o in nw: o.hide_render=True
    return act
MAP={'pelvis':'Pelvis','spine_01':'Spine','spine_02':'Spine1','spine_03':'Spine2','neck_01':'Neck','head':'Head'}
for s,S_ in (('l','L'),('r','R')):
    for a_,b_ in (('clavicle','Clavicle'),('upperarm','UpperArm'),('lowerarm','Forearm'),('hand','Hand'),('thigh','Thigh'),('calf','Calf'),('foot','Foot'),('ball','Toe0')): MAP[f'{a_}_{s}']=f'{S_} {b_}'
    for i_,g in enumerate(('thumb','index','middle','ring','pinky')):
        for k_,t in (('01',''),('02','1'),('03','2')): MAP[f'{g}_{k_}_{s}']=f'{S_} Finger{i_}{t}'
NEXT={'upperarm':'lowerarm','lowerarm':'hand','thigh':'calf','calf':'foot','foot':'ball','hand':'middle_01','neck_01':'head','clavicle':'upperarm'}
for g in ('thumb','index','middle','ring','pinky'): NEXT[g+'_01']=g+'_02';NEXT[g+'_02']=g+'_03'
def retarget(arm,n,fr):
    """Mesh2Motion clip -> avatar: world rotation deltas after aligning rest directions."""
    old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=f'{R}/m2m/anims_plain/{n}.glb')
    nw=set(bpy.data.objects)-old;a=next(o for o in nw if o.type=='ARMATURE')
    for o in nw: o.hide_render=True
    act=a.animation_data.action or a.animation_data.nla_tracks[0].strips[0].action
    f0,f1=act.frame_range;bpy.context.scene.frame_set(int(f0+(f1-f0)*fr))
    aw,tw=a.matrix_world.to_quaternion(),arm.matrix_world.to_quaternion()
    inv={'Bip01 '+v:k for k,v in MAP.items()};hs=lambda k:aw@a.data.bones[k].head_local;ht=lambda k:tw@arm.data.bones['Bip01 '+MAP[k]].head_local
    rest_z=(arm.matrix_world@arm.data.bones["Bip01 Pelvis"].head_local).z
    for pb in arm.pose.bones:   # parents first
        k=inv.get(pb.name)
        if not k or k not in a.pose.bones: continue
        sp=aw@a.pose.bones[k].matrix.to_quaternion();sr=aw@a.data.bones[k].matrix_local.to_quaternion();tr=tw@pb.bone.matrix_local.to_quaternion()
        base=k[:-2] if k[-2:] in('_l','_r') else k;nx=NEXT.get(base);al=tr.copy();al.identity()
        if nx:
            c=nx+(k[-2:] if nx!='head' else '');al=(ht(c)-ht(k)).rotation_difference(hs(c)-hs(k))
        q=tw.inverted()@(sp@sr.inverted()@al@tr)
        m=q.to_matrix().to_4x4();m.translation=pb.matrix.translation
        if k=='pelvis':
            ss=a.data.bones['pelvis'].head_local.length;r=rest_z/hs(k).z
            d=(aw@a.pose.bones[k].head)*r;m.translation=arm.matrix_world.inverted()@d
        pb.matrix=m;bpy.context.view_layer.update()
    return act
def stage(me,arm,path):
    s=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get();e=me.evaluated_get(dg);m=e.to_mesh()
    v=[me.matrix_world@x.co for x in m.vertices];lo=Vector([min(p[i] for p in v) for i in range(3)]);hi=Vector([max(p[i] for p in v) for i in range(3)])
    print(path,'bbox',[round(x,2) for x in lo],[round(x,2) for x in hi]);c=(lo+hi)/2
    bpy.ops.mesh.primitive_plane_add(size=20,location=(c.x,c.y,lo.z))
    cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);s.collection.objects.link(co);s.camera=co;cam.lens=55
    co.location=c+Vector((2.4,-3.6,.9));co.rotation_euler=(c-co.location).to_track_quat('-Z','Y').to_euler()
    for loc,en in(((2,-3,4),250),((-3,-2,3),120)):
        l=bpy.data.lights.new('l','AREA');l.energy=en;l.size=2;lo_=bpy.data.objects.new('l',l);s.collection.objects.link(lo_);lo_.location=c+Vector(loc);lo_.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.7,.75,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
    s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.transparent_max_bounces=32;s.cycles.use_denoising=True;s.view_settings.view_transform='Standard'
    s.render.resolution_x=420;s.render.resolution_y=520;s.render.filepath=path;bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for i,sp in enumerate(sys.argv[3:]):
        av,n,fr=sp.split(':');arm,me=load(av);act=(retarget if n.startswith('M_') else transfer)(arm,n.removeprefix('M_'),float(fr));print(n,tuple(act.frame_range))
        bpy.context.view_layer.update();stage(me,arm,f'{OUT}/{i:02d}_{av}_{n}.png')
