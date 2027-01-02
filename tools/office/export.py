"""Light and pack the office for the game. python export.py OUT [samples]
office.glb: 'shell*' is what never changes; every other object is a thing, its origin where it stands.
Light is in the colours of the corners: each thing is lit alone, so it can be moved, hidden or broken."""
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 64
import look, office; S = look.scene(N); import furnish; furnish.build(); S.cycles.use_denoising = False; S.cycles.use_adaptive_sampling = False
LIMIT = dict(chair=5200, seat=2600, fridge=2200, kitchen_bin=1500, toaster=1800, cake=2500, apple=500, croissant=900, cactus=2600, stapler=1200, thermos=1200, manager_chair=5000, lamp=2200, armchair=4500, microwave=2200, pistol=2600, mug=900, plant=8000, bush=8000)
def flat(m):                                            # its plain colour, or None when it wears a picture
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color']; e = b.inputs['Emission Color']
    for q in (s, e):
        if q.is_linked:
            st = [q.links[0].from_node]; seen = set()
            while st:
                n = st.pop()
                if n in seen: continue
                seen.add(n)
                if n.type == 'TEX_IMAGE' and n.image: return None, n.image, b
                st += [l.from_node for i in n.inputs for l in i.links]
    return tuple(s.default_value)[:3], None, b
def ready(me, key):
    """Thin it, light it, and boil every plain material down to one."""
    me = me.copy(); o = bpy.data.objects.new('work', me); S.collection.objects.link(o); n = sum(len(p.vertices) - 2 for p in me.polygons); lim = LIMIT.get(key.rsplit('_', 1)[0] if key[-1].isdigit() else key)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if lim and n > lim: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = lim / n; bpy.ops.object.modifier_apply(modifier='d'); me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    return o
def light(o, ground, z=0.0):
    me = o.data; a = me.color_attributes.new('Light', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a; P = np.array([v.co for v in me.vertices]); lo, hi = P.min(0), P.max(0)
    made = []
    if ground: f = bpy.data.meshes.new('g'); q = 9; f.from_pydata([(-q, -q, lo[2] - .002), (q, -q, lo[2] - .002), (q, q, lo[2] - .002), (-q, q, lo[2] - .002)], [], [(0, 1, 2, 3)]); f.materials.append(office.mat(ground)); g = bpy.data.objects.new('g', f); S.collection.objects.link(g); made.append(g)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    for g in made: bpy.data.objects.remove(g)
    L = np.zeros(len(a.data) * 4, 'f4'); a.data.foreach_get('color', L); return L.reshape(-1, 4)[:, :3].copy()
def boil(o, L, keep=()):
    me = o.data; V = np.zeros(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', V); mi = np.zeros(len(me.polygons), 'i4'); me.polygons.foreach_get('material_index', mi); ls = np.zeros(len(me.polygons), 'i4'); me.polygons.foreach_get('loop_total', ls); per = np.repeat(mi, ls)
    mean = L.mean(1, keepdims=True); L = np.clip(mean + (L - mean) * .8, .03, 1.0); tint = np.ones((len(me.materials), 3)); new, where = [], []
    for i, m in enumerate(me.materials):
        c, im, b = flat(m)
        if m.name in keep: where.append(len(new)); new.append(m); continue
        if im is None:
            tint[i] = c; k = next((j for j, q in enumerate(new) if q.name == 'plain'), None)
            if k is None: k = len(new); new.append(PLAIN)
            where.append(k)
        else:
            q = WORN.get(im.name)
            if not q:
                q = WORN[im.name] = bpy.data.materials.new('worn_' + im.name); q.use_nodes = True; t = q.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); i2 = t.nodes.new('ShaderNodeTexImage'); i2.image = im; w, h = im.size; s = min(1, 512 / max(w, h)); im.scale(max(1, int(w * s)), max(1, int(h * s))) if s < 1 else 0; t.links.new(i2.outputs[0], p.inputs['Base Color'])
                if b.inputs['Alpha'].is_linked: t.links.new(i2.outputs[1], p.inputs['Alpha']); q.name = 'leaf_' + im.name
                v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(i2.outputs[0], x.inputs[6]); t.links.new(v.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], p.inputs['Base Color'])
            where.append(new.index(q) if q in new else len(new)); new.append(q) if q not in new else 0
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); C = np.ones((len(V), 4), 'f4'); C[:, :3] = L[V] * tint[per]; a.data.foreach_set('color', C.ravel())
    if 'Light' in me.color_attributes: me.color_attributes.remove(me.color_attributes['Light'])
    me.color_attributes.active_color = me.color_attributes['Col']; me.color_attributes.render_color_index = 0
    me.materials.clear(); [me.materials.append(q) for q in new]; me.polygons.foreach_set('material_index', np.array(where, 'i4')[mi])
PLAIN = bpy.data.materials.new('plain'); PLAIN.use_nodes = True; t = PLAIN.node_tree; v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; t.links.new(v.outputs[0], next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']); WORN = {}
t0 = time.time(); groups = {}
for o in list(S.collection.objects):
    if o.type == 'MESH': groups.setdefault(o.get('item', ''), []).append(o)
# ---- what never changes: lit together, by the ceiling
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        if o.data.users > 1: o.data = o.data.copy()
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; len(obs) > 1 and bpy.ops.object.join(); o = obs[0]; o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.name = name; return o
shell = groups.pop(''); big = [o for o in shell if o.name.split('.')[0] in ('wall', 'carpet', 'vinyl', 'floor', 'lintel', 'sill')]; panels = [o for o in shell if o.name.startswith('panel')]; small = [o for o in shell if o not in big and o not in panels]
for g in groups.values():
    for o in g: o.hide_render = True
office.mats['panel'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.15
big, small, panels = join(big, 'shell_big'), join(small, 'shell_small'), join(panels, 'shell_light')
W = int(os.environ.get('MAP', 2048)); me = big.data; me.uv_layers.new(name='UVMap'); bpy.ops.object.select_all(action='DESELECT'); big.select_set(True); bpy.context.view_layer.objects.active = big
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-4); bpy.ops.mesh.dissolve_limited(angle_limit=.01); bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False, PREF_BOX_DIV=24, PREF_MARGIN_DIV=.25); bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('lm', W, W, float_buffer=True, alpha=False)
for m in me.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES', margin=6); px = np.zeros(W * W * 4, 'f4'); im.pixels.foreach_get(px); px = px.reshape(W, W, 4)[..., :3]
for m in me.materials: m.node_tree.nodes.remove(next(n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'))
k = np.percentile(px[px.sum(2) > .01].mean(1), 99); print('shell light', k, round(time.time() - t0), 's', flush=True); px = px / k
L = light(small, None) / k; boil(small, L)
boil(big, np.ones((len(me.vertices), 3), 'f4')); boil(panels, np.ones((len(panels.data.vertices), 3), 'f4'))
import importlib.util
def clean(px):                                          # the grain of the bake, taken out by blurring within each island
    from PIL import Image, ImageFilter
    mask = (px.sum(2) > .01).astype('f4'); out = np.zeros_like(px); r = 2.2; B = lambda a: np.asarray(Image.fromarray(a.astype('f4'), 'F').filter(ImageFilter.GaussianBlur(r)) if False else blur(a, r)); w = B(mask)
    for i in range(3): out[..., i] = B(px[..., i] * mask) / np.maximum(w, 1e-4)
    return np.where(mask[..., None] > 0, out, px)
def blur(a, r):
    x = np.arange(-7, 8); g = np.exp(-x * x / (2 * r * r)); g /= g.sum(); o = np.zeros_like(a)
    for i, q in zip(x, g): o += np.roll(a, i, 0) * q
    b = np.zeros_like(a)
    for i, q in zip(x, g): b += np.roll(o, i, 1) * q
    return b
px = clean(px); from PIL import Image
rng = np.random.default_rng(1); img = np.clip(px, 0, 1) ** (1 / 2.2) * 255 + rng.uniform(-.5, .5, (W, W, 1)); Image.fromarray(np.clip(np.rint(img), 0, 255).astype('u1')[::-1]).save(f'{OUT}/shell.jpg', quality=90)
for o in (big, small, panels): o.hide_render = True
# ---- the things, each alone under an even sky
w = S.world.node_tree.nodes['Background']; w.inputs[0].default_value = (1, 1, 1, 1); w.inputs[1].default_value = 1.0; S.cycles.samples = N
done = {}; out = []; keep = []
for id, obs in groups.items():
    it = office.ITEMS[id]; at = Vector(it['at']); alone = len(obs) == 1 and obs[0].data.users > 1 and not it.get('kind') == 'never'; me = obs[0].data
    if alone and me.name in done: o = bpy.data.objects.new(id, done[me.name]); S.collection.objects.link(o); o.matrix_world = obs[0].matrix_world
    elif alone:
        M = obs[0].matrix_world.copy(); name = me.name; o = ready(me, id); o.data.name = name; boil(o, light(o, None if it.get('on') else 'carpet' if at.y < 6 else 'vinyl')); done[name] = o.data; o.name = id; o.matrix_world = M; done[me.name] = o.data
    else:
        o = join(obs, id); o.data.transform(Matrix.Translation(-at)); o.location = at; glow = any(q.name.startswith(('art_desk', 'art_board')) or q.name == 'pane' for q in o.data.materials); m0 = o.matrix_world.copy(); o.matrix_world = Matrix()
        if glow: [o.data.color_attributes.remove(a) for a in list(o.data.color_attributes)]; o.data.materials.clear(); o.data.materials.append(PLAIN); a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.ones(len(a.data) * 4, 'f4'))
        else: o.hide_render = False; boil(o, light(o, None if it.get('on') or at.z > .3 else 'carpet' if at.y < 6 else 'vinyl'), )
        o.location = at
    for q in obs:
        if q is not o:
            try: bpy.data.objects.remove(q)
            except ReferenceError: pass
    o.name = id; o.hide_render = True; bpy.context.view_layer.update(); P = [o.matrix_world @ Vector(c) for c in o.bound_box]; lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]; r = lambda v: round(float(v), 3)
    d = {k: v for k, v in it.items() if k not in ('at', 'block', 'look')}; d['at'] = [r(o.location.x), r(o.location.z), r(-o.location.y)]; d['size'] = [r(hi[0] - lo[0]), r(hi[2] - lo[2]), r(hi[1] - lo[1])]; d['mid'] = [r((lo[0] + hi[0]) / 2), r((lo[2] + hi[2]) / 2), r(-(lo[1] + hi[1]) / 2)]; d['solid'] = [[q['box'][0], q['box'][1], -q['box'][3], -q['box'][2]] for q in office.solids if q['item'] == id]
    if it.get('block'): a, b = it['block']; d['solid'].append([r(at.x - a), r(at.x + a), r(-at.y - b), r(-at.y + b)])
    if 'look' in it: a = it['look']; d['yaw'] = r(math.atan2(math.cos(a), -math.sin(a)))      # as the game turns: 0 looks along +z
    keep.append(d); out.append(o)
print('things', len(out), round(time.time() - t0), 's', flush=True)
json.dump(dict(H=office.H, walls=[[q['box'][0], q['box'][1], -q['box'][3], -q['box'][2]] for q in office.solids if not q['item']], things=keep), open(f'{OUT}/office.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for o in S.collection.objects: o.hide_render = False
bpy.ops.object.select_all(action='DESELECT')
for o in (big, small, panels, *out): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/office.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False)
print('office.glb', os.path.getsize(f'{OUT}/office.glb') // 1024, 'KB', sum(len(p.vertices) - 2 for o in out for p in o.data.polygons), 'triangles', round(time.time() - t0), 's')
