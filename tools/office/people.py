"""The people, posed: a rigged body from the Rocketbox library, one moment of a clip, set down where it belongs."""
import bpy, math, os
from mathutils import Vector, Matrix
import importlib.util, sys
P = os.environ['PEOPLE']; argv = sys.argv; sys.argv = ['', P, '']
spec = importlib.util.spec_from_file_location('rb', os.path.dirname(os.path.abspath(__file__)) + '/rocketbox.py'); rb = importlib.util.module_from_spec(spec); spec.loader.exec_module(rb); sys.argv = argv
def body(who):
    keep = set(bpy.data.objects); real = bpy.ops.wm.read_factory_settings; d = f'{P}/rocketbox/avatars/{who}'
    bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{who}.fbx'); new = [o for o in bpy.data.objects if o not in keep]
    arm = next(o for o in new if o.type == 'ARMATURE'); me = next(o for o in new if o.type == 'MESH')
    for m in me.data.materials:
        base = m.name.split('.')[0]; f = next((q for q in (f'{d}/Textures/{base}_color.tga', f'{d}/Textures/{base}_opacity_color.tga', f'{d}/Textures/{base.replace("_opacity", "_glasses_opacity")}_color.tga') if os.path.exists(q)), None)
        m.use_nodes = True; t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfPrincipled'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0], o.inputs[0]); b.inputs['Roughness'].default_value = .7
        if not f: print('no texture', m.name); continue
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f)
        if 'opacity' in f: t.links.new(i.outputs[1], b.inputs['Alpha']); t.links.new(i.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .75; b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        else: t.links.new(i.outputs[0], b.inputs['Base Color'])
    return arm, me, new
def pose(who, clip, at, x, y, a, z=0.0):
    """a: where the body looks, as an angle from +x. Returns the height of the hips."""
    arm, me, new = body(who); keep = set(bpy.data.objects); (rb.retarget if clip.startswith('M_') else rb.transfer)(arm, clip.removeprefix('M_'), at); bpy.context.view_layer.update()
    for m in me.modifiers: m.show_viewport = True
    e = me.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = bpy.data.meshes.new_from_object(e); d.transform(me.matrix_world)
    b = lambda n: arm.matrix_world @ arm.pose.bones['Bip01 ' + n].head; l, r = b('L Thigh'), b('R Thigh'); s = r - l; look = math.atan2(s.x, -s.y); c = (l + r) / 2; low = min(v.co.z for v in d.vertices)
    d.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(a - look, 4, 'Z') @ Matrix.Translation((-c.x, -c.y, -low))); o = bpy.data.objects.new(who, d); bpy.context.scene.collection.objects.link(o); print('person', who, clip, 'hips', round(c.z - low, 3), 'low', round(low, 3), 'top', round(max(v.co.z for v in d.vertices), 2), flush=True)
    for q in [q for q in bpy.data.objects if q not in keep] + new:
        if q is not o:
            try: bpy.data.objects.remove(q)
            except ReferenceError: pass
    return o
def build():
    import furnish; from office import DESKS, T, CHIEF
    tx, ty = furnish.table_at(); which = os.environ.get('SCENE', 'break'); F = 'Business_Female_0'; M = 'Business_Male_0'
    if which == 'break':
        for (w, c, t), a in zip(((M + '2', 'm_sit_chair_idle_neutral_01', .3), (F + '1', 'f_sit_chair_gestic_thoughtful', .5), (M + '5', 'm_sit_chair_idle_relaxed_01', .4), (F + '4', 'f_sit_chair_idle_look_around', .35), (M + '3', 'm_sit_chair_gestic_thoughtful', .5)), furnish.SEATS): pose(w, c, t, tx + .98 * math.cos(a), ty + .98 * math.sin(a), a + math.pi)
        pose(M + '7', 'm_gestic_talk_excited_01', .4, tx - .95, ty - 1.45, 1.2)
    else:
        for i, (w, c, t) in {0: (F + '1', 'M_sitting-writing', .3), 1: (M + '2', 'M_sitting-writing', .6), 4: (M + '5', 'm_sit_table_idle_neutral_01', .5)}.items():
            a = T * i / 5 - math.pi / 2; pose(w, c, t, DESKS[0] + 2.1 * math.cos(a), DESKS[1] + 2.1 * math.sin(a), a + math.pi)
        pose(F + '4', 'f_gestic_talk_neutral_01', .4, 4.6, 1.2, math.pi * .5); pose(M + '3', 'm_drink_idle', .4, 4.5, 2.3, -math.pi * .5); pose(M + '7', 'm_walk_neutral', .3, -3.6, -1.2, .3)
