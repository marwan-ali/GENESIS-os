"""Everything that makes the office lived in: free props, and what had to be built."""
import bpy, math, os
from mathutils import Vector, Matrix
import office
from office import mat, solid, HALL, SIDE, GAP, CHIEF, DESKS, R, T, H
PROPS = os.environ['PROPS']; ART = os.environ['ART']; PI = math.pi
PATH = {**{k: f'mint-simready/{k}/{k}' for k in ('office_chair', 'refrigerator_top_freezer', 'pedal_bin_30l', 'toaster_2slice')},
    **{k: f'nieb/{k}/converted/{k}' for k in ('copy-machine', 'garbage_bin', 'fire_extinguisher', 'box_copy-paper')}, 'snackies': 'oga/snackies/converted/snackies', 'coffee_mug': 'mint-ai/coffee_mug/coffee_mug'}
cache = {}
def load(name, keep=None, key=None):
    """One mesh, standing on its own origin. keep(x, y, z in 0..1) picks loose pieces out of a set."""
    key = key or name
    if key in cache: return cache[key]
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f"{PROPS}/{PATH.get(name, f'polyhaven/{name}/{name}')}.glb"); new = [o for o in bpy.data.objects if o not in old]; bpy.context.view_layer.update()
    ms = [o for o in new if o.type == 'MESH']
    for o in ms: w = o.matrix_world.copy(); o.data = o.data.copy(); o.data.transform(w); o.parent = None; o.matrix_world = Matrix()
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; me = o.data
    if keep:
        import bmesh; b = bmesh.new(); b.from_mesh(me); lo = [min(v.co[i] for v in b.verts) for i in range(3)]; hi = [max(v.co[i] for v in b.verts) for i in range(3)]; seen = set(); drop = []
        cells = {}                                       # welded by place: a seam in the texture is not a seam in the thing
        for v in b.verts: cells.setdefault(tuple(round(c, 4) for c in v.co), []).append(v)
        for v0 in b.verts:
            if v0 in seen: continue
            st, isl = [v0], []; seen.add(v0)
            while st:
                v = st.pop(); isl.append(v)
                for u in [e.other_vert(v) for e in v.link_edges] + cells[tuple(round(c, 4) for c in v.co)]:
                    if u not in seen: seen.add(u); st.append(u)
            c = [(min(v.co[i] for v in isl) + max(v.co[i] for v in isl)) / 2 for i in range(3)]
            if not keep(*[(c[i] - lo[i]) / ((hi[i] - lo[i]) or 1) for i in range(3)]): drop += isl
        bmesh.ops.delete(b, geom=drop, context='VERTS'); b.to_mesh(me); b.free()
    P = [v.co for v in me.vertices]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
    me.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))); cache[key] = (me, hi - lo); print('prop', key, [round(v, 2) for v in hi - lo], len(me.polygons))
    for q in list(new):
        try: bpy.data.objects.remove(q)
        except ReferenceError: pass
    return cache[key]
def put(p, name, x, y, z=0, a=0, k=1.0, keep=None, key=None, tip=None):
    me, _ = load(name, keep, key); o = bpy.data.objects.new(key or name, me); o['item'] = office.NOW[-1] or ''; o.matrix_world = p.M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ (tip or Matrix()) @ Matrix.Scale(k, 4); bpy.context.scene.collection.objects.link(o); p.made.append(o); return o
def picture(p, name, x, y, z, w, h, a, glow=0.0):
    """A drawing on a wall; it looks towards its own -y."""
    key = 'art_' + name
    if key not in office.mats:
        m = bpy.data.materials.new(key); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{ART}/{name}.png'); b.inputs['Roughness'].default_value = .6
        t.links.new(i.outputs[0], b.inputs['Emission Color' if glow else 'Base Color'])
        if glow: b.inputs['Emission Strength'].default_value = glow; b.inputs['Base Color'].default_value = (.01, .01, .01, 1)
        office.mats[key] = m
    o = p.at(x, y, z, a).face((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h), key, name, 0); uv = o.data.uv_layers.new(name='UVMap')
    for l in o.data.loops: v = o.data.vertices[l.vertex_index].co; uv.data[l.index].uv = (v.x / w + .5, v.z / h)
    return o
def glass(p, x, y, z, w, h, a):
    if 'pane' not in office.mats: m = bpy.data.materials.new('pane'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Alpha'].default_value = .1; b.inputs['Roughness'].default_value = .05; office.mats['pane'] = m
    return p.at(x, y, z, a).face((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h), 'pane', 'pane', 0)
def machine(p):                                         # looks towards -y
    w, d, h = .98, .78, 1.86; t = .05
    p.box(0, d / 2 - .02, .06, w, .04, h - .06, 'white', .004)
    for s in (-1, 1): p.box(s * (w / 2 - t / 2), 0, .06, t, d, h - .06, 'white', .01)
    p.box(0, 0, h - .14, w, d, .14, 'darkgreen', .01); p.box(0, 0, .06, w, d, .5, 'white', .01); p.box(0, 0, 0, w - .06, d - .06, .06, 'black', 0)
    p.box(.36, -d / 2 + .1, .56, .2, .2, h - .70, 'darkgreen', .008); p.box(.36, -d / 2 - .002, 1.25, .12, .01, .16, 'black', .003); p.box(.36, -d / 2 - .002, 1.1, .05, .012, .09, 'steel', .004)
    p.box(-.1, -d / 2 - .004, .2, .6, .012, .16, 'black', .006)
    p.face((.24, d / 2 - .045, .56), (-.44, d / 2 - .045, .56), (-.44, d / 2 - .045, h - .14), (.24, d / 2 - .045, h - .14), 'darkgreen', 'in', 0)
    for i in range(4):
        z = .58 + i * .29; p.box(-.1, .05, z, .68, .5, .012, 'steel', .002); put(p, 'snackies', -.1, -.02, z + .013, 0 if i % 2 else PI, .46)
    p.face((-.44, -.3, h - .145), (-.44, .3, h - .145), (.24, .3, h - .145), (.24, -.3, h - .145), 'panel', 'lamp', 0)
def cooler(p):
    p.box(0, 0, 0, .31, .33, .96, 'white', .02); p.box(0, -.16, .6, .24, .03, .28, 'shelldark', .008); p.box(0, -.2, .6, .2, .1, .02, 'steel', .004)
    for s, c in ((-1, 'red'), (1, 'shell')): p.box(s * .05, -.19, .79, .03, .05, .035, c, .006)
    p.turned([(.05, .94), (.06, .98), (.13, 1.03), (.136, 1.06), (.136, 1.14), (.128, 1.16), (.136, 1.18), (.136, 1.3), (.11, 1.345), (.0, 1.35)], 'water', 28); p.turned([(.036, .5), (.045, .78), (.04, .8)], 'paper', 14, .2, 0)
def table(p):
    p.turned([(.34, 0), (.34, .012), (.05, .05), (.04, .1), (.04, .66), (.1, .715)], 'steel', 32); p.turned([(.66, .715), (.675, .725), (.675, .74), (.665, .75)], 'counter', 56)
def shelves(p):                                         # looks towards -y here, files of a firm that has made nothing
    for s in (-1, 0, 1): p.box(s * .93, 0, 0, .03, .36, 1.8, 'wood', .004)
    p.box(0, .17, 0, 1.86, .02, 1.8, 'wood', .002)
    for k in range(6): p.box(0, 0, .05 + k * .345, 1.86, .36, .025, 'wood', .004)
    C = ('darkgreen', 'shell', 'paper', 'red', 'cabinet', 'black', 'amber'); n = 7
    for k in range(5):
        for s in (-1, 1):
            x = s * .465 - .42
            while x < s * .465 + .36:
                n = (n * 53 + 11) % 997; w = .045 + n % 4 * .008
                if n % 9: p.box(x + w / 2, -.03, .077 + k * .345, w - .003, .25, .27 + n % 3 * .012, C[(n // 7) % 7] if n % 5 == 0 else C[k % 3], .004); p.box(x + w / 2, -.157, .2 + k * .345, w * .6, .003, .08, 'paper', 0)
                x += w if n % 9 else .13
SEATS = [(T * i / 5 + .32) for i in range(5)]
def table_at(): x0, x1, y0, y1 = SIDE; return x1 - 1.95, y0 + 1.95
N = {}
def thing(p, name, ar, x, y, z=0, a=0, k=1.0, keep=None, key=None, id=None, on=None, **more):
    """A free prop that is a thing of its own. on: what it stands on, so that it falls when that is gone."""
    base = id or key or name; N[base] = N.get(base, 0) + 1; i = base if id else f'{base}_{N[base]}'; at = (p.M @ Vector((x, y, z))).to_tuple()
    with office.item(i, ar, at, on=on, **more): return put(p, name, x, y, z, a, k, keep, key)
def build():
    office.COLORS.update(water='#8fc0d6', glassy='#3a2a22'); p, gun = office.build(); x0, x1, y0, y1 = SIDE; top = .895; item = office.item; W = lambda q, x=0, y=0, z=0: (q.M @ Vector((x, y, z))).to_tuple()
    office.ITEMS['case']['at'] = (x1 - .06, (y0 + y1) / 2 + .2, 1.3)
    # the side room
    k = p.at(x0 + 1.6, y1 - .31); thing(k, 'vintage_microwave', 'المايكرويف', -1.1, 0, top, 0, .5, id='microwave', on='counter', kind='microwave'); thing(k, 'toaster_2slice', 'محمّصة الخبز', -.55, .05, top, .1, id='toaster', on='counter', hold=1)
    for x, y, a in ((.5, -.1, .6), (.38, .05, 2), (.5, .07, 1)): thing(k, 'coffee_mug', 'كوب', x, y, top, a, id=None, key='mug', on='counter', kind='mug', hold=1)
    c = k.at(.12, .02, top)
    with item('coffee', 'ماكينة القهوة', W(c), kind='coffee', on='counter'): c.box(0, .08, 0, .24, .2, .36, 'black', .012); c.box(0, -.04, 0, .24, .26, .03, 'black', .008); c.box(0, -.04, .27, .24, .24, .1, 'black', .012); c.turned([(.05, .032), (.075, .07), (.07, .14), (.045, .18)], 'glassy', 24, 0, -.05); c.box(.08, -.165, .3, .02, .006, .02, 'red', 0)
    m = p.at(x1 - .5, y1 - .42)
    with item('vending', 'آلة الوجبات', W(m), kind='vending'): machine(m); solid(x1 - 1, x1, y1 - .82, y1, 1.86, 'vending')
    q = p.at(x1 - 1.35, y1 - .22)
    with item('cooler', 'برّاد الماء', W(q), kind='water'): cooler(q); solid(x1 - 1.52, x1 - 1.18, y1 - .4, y1, 1.3, 'water')
    thing(p, 'refrigerator_top_freezer', 'الثلاجة', x0 + .42, y0 + .9, 0, PI / 2, id='fridge', kind='fridge', block=(.4, .38)); thing(p, 'pedal_bin_30l', 'سلة المهملات', x0 + .25, y0 + 2.1, 0, PI / 2, id='kitchen_bin', kind='bin')
    tx, ty = table_at(); t = p.at(tx, ty)
    with item('table', 'طاولة الاستراحة', W(t), kind='table'): table(t); solid(tx - .6, tx + .6, ty - .6, ty + .6, .75, 'table')
    thing(t, 'carrot_cake', 'الكعكة', .05, .05, .75, 0, 1.1, id='cake', on='table', kind='food', hold=1); thing(t, 'croissant', 'كرواسون', -.28, .2, .75, 1, id='croissant', on='table', kind='food', hold=1)
    for x, y, a in ((.3, -.2, 0), (.24, -.28, 2)): thing(t, 'food_apple_01', 'تفاحة', x, y, .75, a, .85, key='apple', on='table', kind='food', hold=1)
    for i, a in enumerate(SEATS):
        if i < 4: thing(t, 'coffee_mug', 'كوب', .47 * math.cos(a + .2), .47 * math.sin(a + .2), .75, a * 3, key='mug', on='table', kind='mug', hold=1)
        thing(t, 'SchoolChair_01', 'كرسي الاستراحة', 1.0 * math.cos(a), 1.0 * math.sin(a), 0, a - PI / 2, key='seat', kind='seat', look=a + PI, hips=.02)
    with item('pistol', 'المسدس', W(gun, 0, -.005, -.01), kind='pistol', hold=1, on='case'): put(gun, 'service_pistol', 0, -.005, -.075, 0, 1.25, lambda x, y, z: x > .3 and z < .5 and not (x > .5 and z < .16), 'pistol')
    with item('pane', 'زجاج الصندوق', W(gun, 0, .062, -.16), kind='glass'): glass(gun, 0, .062, -.16, .48, .32, PI)
    plant = lambda n, x, y, a, k: thing(p, n, 'نبتة', x, y, 0, a, k, key='plant' if n.endswith('1') else 'bush', kind='plant', block=(.22, .22)); plant('potted_plant_01', x1 - .4, y0 + .4, .5, 1.05)
    # the hall
    for i in range(5):
        a = T * i / 5; s = p.at(*DESKS).at(0, 0, 0, a); q = s.at(0, 0, .735); d = f'desk_{i + 1}'
        thing(s, 'office_chair', f'كرسي المكتب {i + 1}', 0, -2.16, 0, PI, .97, key='chair', kind='seat', look=a + PI / 2, hips=-.05, desk=i + 1); thing(s, 'garbage_bin', 'سلة المهملات', .78, -1.45, 0, .3, .72, key='bin', kind='bin')
        with item(f'screen_{i + 1}', 'شاشة', W(q, 0, -.86)): picture(q, 'desk', 0, -.86 - .158, .125, .46, .2875, 0, 1.0)
        thing(q, 'coffee_mug', 'كوب', -.48, -1.3, 0, i * 1.3, key='mug', on=d, kind='mug', hold=1)
        n, ar, x, y, g = (('potted_plant_04', 'صبّار صغير', .66, -1.34, .9), ('vintage_stapler', 'الدبّاسة', .55, -1.3, 1), ('plastic_thermos', 'الترمس', .62, -1.3, 1), ('food_apple_01', 'تفاحة', .6, -1.34, .85), ('potted_plant_04', 'صبّار صغير', -.7, -1.45, .9))[i]; thing(q, n, ar, x, y, 0, i, g, key={'potted_plant_04': 'cactus', 'vintage_stapler': 'stapler', 'plastic_thermos': 'thermos', 'food_apple_01': 'apple'}[n], on=d, hold=1, **({'kind': 'food'} if i == 3 else {}))
    c = p.at(*CHIEF, 0, PI / 2); thing(c, 'mid_century_lounge_chair', 'كرسي المدير', 0, .98, 0, 0, .95, id='manager_chair', kind='seat', look=0.0, hips=.1, desk=6, block=None); q = c.at(0, 0, .745)
    with item('screen_6', 'شاشة', W(q, .28)): picture(q, 'desk', .28, .158, .125, .46, .2875, PI, 1.0)
    thing(q, 'desk_lamp_arm_01', 'مصباح المكتب', -.75, .2, 0, .6, .7, id='lamp', on='manager_desk', hold=1); thing(q, 'coffee_mug', 'كوب المدير', -.3, .2, 0, 1, key='mug', on='manager_desk', kind='mug', hold=1); thing(q, 'potted_plant_04', 'صبّار صغير', .8, -.25, key='cactus', on='manager_desk', hold=1)
    hx0, hx1, hy0, hy1 = HALL
    with item('drawing', 'ما على اللوح', (hx0 + .04, 1.6, .78)): picture(p, 'board', hx0 + .04, 1.6, .78, 2.34, 1.15, PI / 2)
    with item('sign', 'شعار الشركة', (-1.9, hy1 - .03, 1.2), kind='sign'): picture(p, 'sign', -1.9, hy1 - .03, 1.2, 2.0, .7, 0)
    thing(p, 'copy-machine', 'الطابعة', 3.4, hy1 - .65, 0, 0, .95, id='copier', kind='copier', block=(.35, .55))
    for x, z, a in ((4.15, 0, .1), (4.75, 0, -.06), (4.45, .31, .2)): thing(p, 'box_copy-paper', 'صندوق ورق', x, hy1 - .4, z, a, .78, key='box', hold=1, block=None if z else (.27, .2), **({'on': 'box_1'} if z else {}))
    for x, y, a in ((7.0, 4.9, 0), (8.3, 4.9, -.1), (9.1, 3.3, -PI / 2)): thing(p, 'modern_arm_chair_01', 'كرسي مريح', x, y, 0, a, key='armchair', kind='seat', look=a - PI / 2, hips=.0, soft=1)
    l = p.at(7.65, 3.55)
    with item('low_table', 'الطاولة الواطئة', W(l), kind='table'): l.turned([(.24, 0), (.24, .012), (.03, .04), (.03, .4), (.1, .41)], 'steel', 28); l.turned([(.45, .41), (.46, .42), (.45, .435)], 'wood', 48); solid(7.3, 8, 3.2, 3.9, .45, 'low table')
    thing(l, 'office_notepads', 'دفاتر ملاحظات', 0, 0, .436, .4, .3, id='notepads', on='low_table', hold=1)
    b = p.at(hx1 - .2, -4.2, 0, -PI / 2)
    with item('shelves', 'رفوف الملفات', W(b), kind='shelves'): shelves(b); solid(hx1 - .4, hx1, -5.15, -3.25, 1.8, 'shelves')
    r = p.at(9.5, 1.5)
    with item('coat_stand', 'علّاقة المعاطف', W(r), kind='coat'):
        r.turned([(.2, 0), (.2, .02), (.02, .05), (.018, 1.75), (.0, 1.77)], 'wood', 20); solid(9.35, 9.65, 1.35, 1.65, 1.7, 'coat stand')
        for i in range(6): g = r.at(0, 0, 1.66, T * i / 6).box(0, .07, 0, .014, .14, .014, 'wood', .005); g.matrix_world = g.matrix_world @ Matrix.Rotation(.5, 4, 'X')
    with item('month', 'لوحة موظف الشهر', (hx0 + .02, -2.6, 1.3), kind='frame'): f = p.at(hx0 + .012, -2.6, 1.3, -PI / 2); f.box(0, 0, 0, .5, .03, .62, 'wood', .006); picture(p, 'month', hx0 + .032, -2.6, 1.33, .44, .56, PI / 2)
    plant('potted_plant_02', 9.4, 5.4, .4, 1.3); plant('potted_plant_01', -9.5, 5.4, 0, 1.2); plant('potted_plant_02', -9.4, -5.3, 1, 1.25); plant('potted_plant_01', 2.6, -5.5, 2, 1.15); thing(p, 'fire_extinguisher', 'مطفأة الحريق', 9.9, -1.9, .8, PI, .7, id='extinguisher', kind='extinguisher')
    return p, gun
