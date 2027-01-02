"""The six people and how they move. python clips.py OUT  (PEOPLE = the library)
people/*.glb: a body each. clips_m.glb and clips_f.glb: every movement once, for all bodies of that build.
Every clip faces -y; the hips start, end or stay at 0 0, so the game alone decides where a body is."""
import bpy, math, os, sys
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1]; WHAT = sys.argv[2:]; P = os.environ['PEOPLE']; sys.argv = ['', P, '']
import rocketbox as rb
S = bpy.context.scene; FPS = 15
CAST = dict(m2='Business_Male_02', m3='Business_Male_03', m5='Business_Male_05', m7='Business_Male_07', f1='Business_Female_01', f4='Business_Female_04')
# name: clip, where the hips are pinned, first and last second
CLIPS = dict(idle=('idle_neutral_01', 'mean', 0, 6), look=('idle_look_around_01', 'mean', 0, 6), nervous=('idle_nervous_01', 'mean', 0, 5), scratch=('idle_scratch_head_01', 'mean', 0, 5),
    walk=('walk_neutral', 'drift', 0, 9), talk=('gestic_talk_neutral_01', 'mean', 0, 6), excited=('gestic_talk_excited_01', 'mean', 0, 6), angry=('gestic_talk_angry_01', 'mean', 0, 5), sad=('gestic_talk_sad_01', 'mean', 0, 5),
    nod=('gestic_listen_accept_02', 'mean', 0, 3), shake=('gestic_listen_deny_01', 'mean', 0, 3), shrug=('gestic_shrug_01', 'mean', 0, 3), think=('gestic_thoughtful_01', 'mean', 0, 6), present=('gestic_presentation_right_01', 'mean', 0, 6), wave=('wave_01', 'mean', 0, 3),
    sit=('sit_chair_idle_neutral_01', 'mean', 0, 6), relaxed=('sit_chair_idle_relaxed_01', 'mean', 0, 6), ponder=('sit_chair_gestic_thoughtful', 'mean', 0, 6), sitdown=('sit_down_chair_01', 'end', 0, 9), standup=('sit_stand_up_chair_01', 'start', 0, 9),
    drink=('drink_drinking', 'mean', 0, 5), take=('documents_take', 'mean', 0, 3), work=('work_table', 'mean', 0, 5),
    type=('M_sitting-writing', 'mean', 0, 4), chat=('M_sitting-talking', 'mean', 0, 5), aim=('M_pistol-idle-aim', 'mean', 0, 2), fire=('M_pistol-shoot', 'mean', 0, 1), die=('M_death-a', 'start', 0, 9), die2=('M_death-c', 'start', 0, 9), flinch=('M_hit-chest', 'mean', 0, 2), pick=('M_pick-up', 'start', 0, 4), fold=('M_idle-foldarms', 'mean', 0, 5), fear=('M_shiver', 'mean', 0, 3))
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True); global S; S = bpy.context.scene; S.render.fps = 30
def body(who, textures=True):
    d = f'{P}/rocketbox/avatars/{who}'; bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{who}.fbx'); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); me = next(o for o in bpy.data.objects if o.type == 'MESH')
    if textures:
        for m in me.data.materials:
            f = next((q for q in (f'{d}/Textures/{m.name}_color.tga', f'{d}/Textures/{m.name}_opacity_color.tga') if os.path.exists(q)), None); kind = m.name.split('_')[-1]
            m.use_nodes = True; t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfPrincipled'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], o.inputs[0]); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f); n = 1024 if kind == 'body' else 512; i.image.scale(n, n); i.image.pack()
            t.links.new(i.outputs[0], b.inputs['Base Color']); m.name = kind
            if kind == 'opacity': t.links.new(i.outputs[1], b.inputs['Alpha']); m.name = 'hair'
    return arm, me
def hips(arm):
    b = lambda n: arm.matrix_world @ arm.pose.bones['Bip01 ' + n].head; l, r = b('L Thigh'), b('R Thigh'); s = r - l; return (l + r) / 2, math.atan2(s.x, -s.y)
def sample(arm, clip):
    """World matrices of hips and local turns of all bones, a dictionary a frame."""
    keep = set(bpy.data.objects); m2m = clip[0].startswith('M_'); name = clip[0].removeprefix('M_'); home = arm.matrix_world.copy(); out = []
    if m2m:                                  # written by hand frame by frame: the file is read once
        bpy.ops.import_scene.gltf(filepath=f'{P}/m2m/anims_plain/{name}.glb'); real = bpy.ops.import_scene.gltf; src = [o for o in bpy.data.objects if o not in keep]
    else: bpy.ops.import_scene.fbx(filepath=f'{P}/rocketbox/anims/{SEX}_{name}.max.fbx'); src = [o for o in bpy.data.objects if o not in keep]
    a = next(o for o in src if o.type == 'ARMATURE'); act = a.animation_data.action or a.animation_data.nla_tracks[0].strips[0].action; f0, f1 = act.frame_range; rate = 30
    f0, f1 = max(f0, f0 + clip[2] * rate), min(f1, f0 + clip[3] * rate); n = max(2, round((f1 - f0) / rate * FPS))
    if m2m:
        aw, tw = a.matrix_world.to_quaternion(), arm.matrix_world.to_quaternion(); inv = {'Bip01 ' + v: k for k, v in rb.MAP.items()}; hs = lambda k: aw @ a.data.bones[k].head_local; ht = lambda k: tw @ arm.data.bones['Bip01 ' + rb.MAP[k]].head_local; rest_z = (arm.matrix_world @ arm.data.bones['Bip01 Pelvis'].head_local).z; fix = {}
        for pb in arm.pose.bones:
            k = inv.get(pb.name)
            if not k or k not in a.pose.bones: continue
            base = k[:-2] if k[-2:] in ('_l', '_r') else k; nx = rb.NEXT.get(base); al = Quaternion()
            if nx: c = nx + (k[-2:] if nx != 'head' else ''); al = (ht(c) - ht(k)).rotation_difference(hs(c) - hs(k))
            fix[pb.name] = (k, (aw @ a.data.bones[k].matrix_local.to_quaternion()).inverted() @ al @ (tw @ pb.bone.matrix_local.to_quaternion()))
    for i in range(n):
        f = f0 + (f1 - f0) * i / (n - 1); S.frame_set(int(f), subframe=f % 1); arm.matrix_world = home if m2m else a.matrix_world.copy()
        for pb in arm.pose.bones:
            pb.rotation_mode = 'QUATERNION'; b = pb.bone; rest = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local
            if m2m:
                if pb.name not in fix: pb.rotation_quaternion = (1, 0, 0, 0); continue
                k, q = fix[pb.name]; m = (tw.inverted() @ (aw @ a.pose.bones[k].matrix.to_quaternion() @ q)).to_matrix().to_4x4(); m.translation = pb.matrix.translation
                if k == 'pelvis': m.translation = arm.matrix_world.inverted() @ ((aw @ a.pose.bones[k].head) * (rest_z / hs(k).z))
                pb.matrix = m; bpy.context.view_layer.update() if k in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r') or k.endswith(('_01_l', '_01_r', '_02_l', '_02_r')) else 0
            else:
                q = a.pose.bones.get(pb.name)
                if q: m = rest.inverted() @ ((q.parent.matrix.inverted() @ q.matrix) if q.parent else q.matrix); pb.rotation_quaternion = m.to_quaternion(); pb.location = m.to_translation() if not pb.parent else (0, 0, 0)
        bpy.context.view_layer.update(); c, look = hips(arm); out.append(dict(pelvis=arm.matrix_world @ arm.pose.bones['Bip01 Pelvis'].matrix, c=c, look=look, turn={pb.name: pb.rotation_quaternion.copy() for pb in arm.pose.bones}))
    arm.matrix_world = home
    for o in src: bpy.data.objects.remove(o)
    return out
def pin(fr, how):
    mean = lambda k: sum((Vector((f[k].x, f[k].y, 0)) for f in fr), Vector()) / len(fr)
    look = {'end': fr[-1]['look'], 'start': fr[0]['look']}.get(how, math.atan2(sum(math.sin(f['look']) for f in fr), sum(math.cos(f['look']) for f in fr)))
    if how == 'drift': d = fr[-1]['c'] - fr[0]['c']; look = math.atan2(d.y, d.x)
    turn = Matrix.Rotation(-math.pi / 2 - look, 4, 'Z')
    for i, f in enumerate(fr):
        at = {'mean': mean('c'), 'end': fr[-1]['c'], 'start': fr[0]['c'], 'drift': fr[0]['c'].lerp(fr[-1]['c'], i / (len(fr) - 1))}[how]; f['pelvis'] = turn @ Matrix.Translation((-at.x, -at.y, 0)) @ f['pelvis']
    return (fr[-1]['c'] - fr[0]['c']).length
def still(arm): arm.matrix_world = Matrix.Translation((0, 0, arm.matrix_world.translation.z)) @ arm.matrix_world.to_3x3().to_4x4(); return arm
def export(path, **k): bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_image_format='WEBP', export_image_quality=82, export_lights=False, export_cameras=False, **k); print(path, os.path.getsize(path) // 1024, 'KB', flush=True)
for key, who in CAST.items():
    if WHAT and key not in WHAT: continue
    clear(); arm, me = body(who); arm.name = 'Body'; me.name = 'skin'
    if arm.animation_data: arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    export(f'{OUT}/{key}.glb', export_animations=False, export_skins=True, export_tangents=False, export_all_influences=False)
for SEX, ref in (('m', 'Business_Male_02'), ('f', 'Business_Female_04')):
    if WHAT and 'clips_' + SEX not in WHAT: continue
    clear(); arm, me = body(ref, False); bpy.data.objects.remove(me); arm.name = 'Body'; arm.animation_data_clear(); home = arm.matrix_world.copy(); arm.animation_data_create()
    for name, clip in CLIPS.items():
        arm.animation_data.action = None
        for pb in arm.pose.bones: pb.matrix_basis = Matrix()
        arm.matrix_world = home; fr = sample(arm, clip); far = pin(fr, clip[1]); act = bpy.data.actions.new(name); act.use_fake_user = True; arm.animation_data.action = act; arm.matrix_world = home; last = {}
        for i, f in enumerate(fr):
            for pb in arm.pose.bones:
                if pb.parent:
                    q = f['turn'][pb.name]
                    if pb.name in last and last[pb.name].dot(q) < 0: q.negate()
                    last[pb.name] = q; pb.rotation_quaternion = q
                else: b = pb.bone; m = b.matrix_local.inverted() @ home.inverted() @ f['pelvis']; pb.location = m.to_translation(); q = m.to_quaternion(); q = -q if pb.name in last and last[pb.name].dot(q) < 0 else q; last[pb.name] = q; pb.rotation_quaternion = q; pb.keyframe_insert('location', frame=i * 30 / FPS)
                pb.keyframe_insert('rotation_quaternion', frame=i * 30 / FPS)
        print(SEX, name, len(fr), 'frames', 'moves', round(far, 2), 'hips', round(fr[0]['c'].z, 2), round(fr[-1]['c'].z, 2), flush=True)
        tr = arm.animation_data.nla_tracks.new(); tr.name = name; s = tr.strips.new(name, 0, act); tr.mute = True; arm.animation_data.action = None
    for t in arm.animation_data.nla_tracks: t.mute = False
    export(f'{OUT}/clips_{SEX}.glb', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=2, export_optimize_animation_size=True, export_def_bones=False)
