"""The office, in Blender axes (x right, y into the room, z up, metres).
One large hall, a side room with food and coffee, one corridor."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
H = 2.3                          # the low ceiling is the whole look
HALL = (-10, 10, -6, 6)
SIDE = (-8.6, -3.4, 6.2, 10.6)
GAP = (-6.9, -5.1)               # the way into the side room, on the hall's far wall
COR = dict(x1=22.0, w=1.5, turn=8.5)
DESKS = (0.8, -0.3)              # centre of the island
R = 1.72                         # from the pillar to the edge where one sits
CHIEF = (-8.0, -2.6)
T = math.tau
def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
COLORS = dict(carpet='#3f7a4c', wall='#e6e9e3', trim='#bfc5bf', door='#dde0da', rib='#c9cec6', desk='#e4e3da', edge='#b9bdb4',
    screen='#5e8f6b', shell='#7c99a0', shelldark='#4d646b', black='#1d2222', vinyl='#c7cec5', cabinet='#7fa08a', counter='#eef0ea',
    steel='#a9afad', floor='#d9dcd7', white='#f0f1ec', wood='#8a5f3c', keys='#d9dacf', red='#a63a2e', paper='#f4f2ea', darkgreen='#2f4a3b', glass='#dfe9e6', amber='#c98d3c')
mats = {}
NOW = [None]; ITEMS = {}         # what the thing being built belongs to: a thing can be hidden, moved or broken on its own
class item:
    def __init__(self, id, ar, at=(0, 0, 0), **more): self.id = id; ITEMS[id] = dict(id=id, ar=ar, at=at, **more)
    def __enter__(self): NOW.append(self.id)
    def __exit__(self, *_): NOW.pop()
def mat(name):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    if name == 'panel':
        b.inputs['Emission Color'].default_value = (.93, 1, .93, 1); b.inputs['Emission Strength'].default_value = 1.9; b.inputs['Base Color'].default_value = (.9, .9, .9, 1)
    elif name.startswith('screen_'):
        b.inputs['Base Color'].default_value = (.02, .03, .03, 1); b.inputs['Emission Color'].default_value = (.55, .75, .8, 1); b.inputs['Emission Strength'].default_value = .7
    else: b.inputs['Base Color'].default_value = (*rgb(COLORS[name]), 1)
    if name == 'rib': b.inputs['Emission Color'].default_value = (.8, .86, .8, 1); b.inputs['Emission Strength'].default_value = .55
    b.inputs['Roughness'].default_value = dict(steel=.35, floor=.35, vinyl=.4, shell=.55, desk=.45, black=.5).get(name, .85)
    m.use_backface_culling = True; mats[name] = m; return m
class Place:
    """A moving origin, so a desk is written once and placed five times."""
    def __init__(self): self.M = Matrix(); self.made = []
    def at(self, x=0, y=0, z=0, a=0): p = Place(); p.M = self.M @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z'); p.made = self.made; return p
    def mesh(self, name, V, F, m, bevel=0, smooth=False):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.materials.append(mat(m))
        b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.is_manifold and e.calc_face_angle(0) > .6], offset=bevel, segments=2, affect='EDGES', profile=.6)
        b.to_mesh(me); b.free()
        if smooth or bevel: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=.7)
        o = bpy.data.objects.new(name, me); o['item'] = NOW[-1] or ''; o.matrix_world = self.M; bpy.context.scene.collection.objects.link(o); self.made.append(o); return o
    def box(self, x, y, z, w, d, h, m, bevel=.006, name='box'):
        """x, y centre, z the underside."""
        V = [(x + a * w / 2, y + b * d / 2, z + c * h) for c in (0, 1) for b in (-1, 1) for a in (-1, 1)]
        return self.mesh(name, V, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m, min(bevel, w / 3, d / 3, h / 3))
    def prism(self, pts, z, h, m, bevel=.008, name='prism'):
        n = len(pts); V = [(x, y, z) for x, y in pts] + [(x, y, z + h) for x, y in pts]
        return self.mesh(name, V, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, bevel)
    def turned(self, prof, m, seg=24, x=0, y=0, name='turned'):
        V = [(x + r * math.cos(T * i / seg), y + r * math.sin(T * i / seg), z) for r, z in prof for i in range(seg)]
        F = [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i) for k in range(len(prof) - 1) for i in range(seg)]
        F += [tuple(range(seg))[::-1], tuple(range((len(prof) - 1) * seg, len(prof) * seg))]
        return self.mesh(name, V, F, m, 0, True)
    def face(self, a, b, c, d, m, name='face', cut=1.0):
        """One sided, seen from where a b c d runs counter-clockwise."""
        a, b, c, d = map(Vector, (a, b, c, d)); nu = max(1, round((b - a).length / cut)) if cut else 1; nv = max(1, round((d - a).length / cut)) if cut else 1
        V = [a.lerp(b, i / nu).lerp(d.lerp(c, i / nu), j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        return self.mesh(name, V, [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)], m)
solids = []                      # x0 x1 y0 y1, for walking
def solid(x0, x1, y0, y1, h=1.0, name=''): solids.append(dict(item=NOW[-1], name=name, box=[round(v, 3) for v in (x0, x1, y0, y1)], h=h))
def wall(p, x0, y0, x1, y1, holes=(), top=H, m='wall'):
    """Seen from the left of the way from 0 to 1 is outside; the inside is on the right hand turned round: a b run left to right as seen."""
    L = math.hypot(x1 - x0, y1 - y0); u = Vector(((x1 - x0) / L, (y1 - y0) / L, 0)); o = Vector((x0, y0, 0)); z = Vector((0, 0, 1)); n = u.cross(z)
    q = lambda a, b, lo, hi, m=m: p.face(o + u * a + z * lo, o + u * b + z * lo, o + u * b + z * hi, o + u * a + z * hi, m, 'wall', .0) if b - a > .001 and hi - lo > .001 else None
    at = 0
    for a, b, h in sorted(holes) + [(L, L, 0)]:
        q(at, a, .08, top); w = a - at
        if w > .02:                                     # skirting, and a seam every 1.5 m
            c = o + u * (at + w / 2) + n * .006; s = p.at(c.x, c.y, 0, math.atan2(u.y, u.x)); s.box(0, 0, 0, w, .012, .08, 'trim', .003)
            k = round(w / 1.5)
            for i in range(1, k): s2 = o + u * (at + w * i / k) + n * .0015; p.at(s2.x, s2.y, 0, math.atan2(u.y, u.x)).box(0, 0, .08, .006, .003, top - .08, 'trim', 0)
        if b > a: q(a, b, h, top)
        at = b
def ceiling(p, x0, x1, y0, y1, step, rib=.05):
    nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step)); sx, sy = (x1 - x0) / nx, (y1 - y0) / ny
    p.face((x0, y1, H), (x1, y1, H), (x1, y0, H), (x0, y0, H), 'panel', 'panel', .0)
    for i in range(nx + 1): p.face((x0 + sx * i - rib / 2, y1, H - .012), (x0 + sx * i + rib / 2, y1, H - .012), (x0 + sx * i + rib / 2, y0, H - .012), (x0 + sx * i - rib / 2, y0, H - .012), 'rib', 'rib', 0)
    for j in range(ny + 1): p.face((x0, y0 + sy * j + rib / 2, H - .011), (x1, y0 + sy * j + rib / 2, H - .011), (x1, y0 + sy * j - rib / 2, H - .011), (x0, y0 + sy * j - rib / 2, H - .011), 'rib', 'rib', 0)
def frame(p, x, y, a, w, h, depth=.2):                  # a lined opening: x, y its middle, a its direction
    q = p.at(x, y, 0, a)
    for s in (-1, 1): q.box(s * (w / 2 - .02), 0, 0, .04, depth + .03, h, 'trim', .004)
    q.box(0, 0, h - .04, w + .006, depth + .036, .046, 'trim', .004)
def door(p, x, y, a, w=.95, h=2.08):                    # flush, shut, no sign
    q = p.at(x, y, 0, a); q.box(0, .012, 0, w + .1, .024, h + .05, 'trim', .004); q.box(0, .022, .01, w, .03, h - .01, 'door', .003)
    q.box(w / 2 - .1, .07, .98, .13, .018, .022, 'steel', .006); q.box(w / 2 - .05, .05, .98, .02, .05, .022, 'steel', .004)
def computer(p, i):
    """A chunky terminal: its glass is a picture of 1024 x 640."""
    w, h = .46, .2875
    p.box(0, 0, 0, .34, .26, .035, 'shelldark', .01); p.turned([(.07, .03), (.055, .075)], 'shelldark', 16)
    V = []
    for y, sx, sz0, sz1 in ((-.15, .28, .07, .46), (-.02, .285, .065, .47), (.06, .25, .085, .45), (.24, .15, .15, .37)): V += [(-sx, y, sz0), (sx, y, sz0), (sx, y, sz1), (-sx, y, sz1)]
    F = [(0, 1, 2, 3)[::1], (12, 15, 14, 13)] + [(k * 4 + a, (k + 1) * 4 + a, (k + 1) * 4 + (a + 1) % 4, k * 4 + (a + 1) % 4) for k in range(3) for a in range(4)]
    o = p.mesh('shell', V, F, 'shell', .014)
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()
    z = .125; y = -.1535
    p.box(0, -.1515, z - .016, w + .032, .006, h + .032, 'black', .002)
    s = p.face((-w / 2, y - .003, z), (w / 2, y - .003, z), (w / 2, y - .003, z + h), (-w / 2, y - .003, z + h), f'screen_{i}', f'screen_{i}', 0)
    uv = s.data.uv_layers.new(name='UVMap')
    for l in s.data.loops: v = s.data.vertices[l.vertex_index].co; uv.data[l.index].uv = ((v.x + w / 2) / w, (v.z - z) / h)
    for k in range(5): p.box(.14 + k * .018, -.153, .088, .01, .004, .006, 'shelldark', 0)
    p.box(-.22, -.153, .088, .03, .004, .008, 'amber', 0)
    k = p.at(0, -.42, 0)                                 # keyboard and mouse
    k.prism([(-.23, -.08), (.23, -.08), (.23, .08), (-.23, .08)], 0, .018, 'shell', .006)
    for r in range(4):
        n = 13
        for c in range(n):
            if r == 0 and 3 < c < 9: continue
            k.box(-.198 + c * .033, -.05 + r * .034, .018, .028, .029, .009, 'keys' if (r + c) % 9 else 'shelldark', .003)
    k.box(.0, -.05, .018, .155, .029, .009, 'keys', .003)
    k.box(.34, -.01, 0, .06, .1, .03, 'keys', .013)
def desk(p, i):
    """One fifth of the island; the one who works here sits towards -y."""
    a = T / 10; g = .012; s = math.tan(a)
    def line(r): return r * s - g / math.cos(a)
    p.prism([(-line(R), -R), (line(R), -R), (line(.3), -.3), (-line(.3), -.3)], .70, .035, 'desk', .008, 'top')
    p.box(0, -R + .012, .69, line(R) * 2 - .05, .02, .05, 'edge', .004)
    q = p.at(0, 0, 0, a)                                 # the divider on its right
    q.box(0, -(R + .28) / 2 - .05, .735, .035, R * 1.16 - .28, .40, 'screen', .012); q.box(0, -(R + .28) / 2 - .05, 1.13, .045, R * 1.16 - .27, .018, 'edge', .004)
    q.box(0, -1.9, 0, .05, .05, .72, 'steel', .006); q.box(0, -1.1, .655, .06, 1.6, .045, 'steel', .006)
    c = p.at(0, -.86, .735); w = lambda x, y, z=.0: (c.M @ Vector((x, y, z))).to_tuple()
    with item(f'computer_{i + 1}', f'الحاسوب {i + 1}', w(0, 0), kind='computer'): computer(c, i)
    with item(f'papers_{i + 1}', 'رزمة أوراق', w(-.62, -.18), kind='paper', hold=1): c.box(-.62, -.18, 0, .23, .31, .012 + .012 * (i % 3), 'paper', .001)
    with item(f'pencils_{i + 1}', 'كوب أقلام', w(.56, -.06), hold=1): pencils(c)
def pencils(c):
    c.turned([(.036, 0), (.04, .1), (.036, .1), (.034, .01)], 'darkgreen', 18, .56, -.06)
    for k in range(3): v = c.at(.56 + .012 * (k - 1), -.06, .01, k * 2.1); o = v.box(0, .012, 0, .007, .007, .15, ('amber', 'black', 'red')[k], 0)
def island(p):
    c = p.at(*DESKS)
    with item('pillar', 'عمود المكاتب', (*DESKS, 0)): c.turned([(.34, 0), (.34, .03), (.2, .07), (.2, .69), (.3, .7), (.3, .76), (.24, 1.16), (.1, 1.2)], 'edge', 30, name='pillar')
    for i in range(5):
        a = T * i / 5; d = c.at(0, 0, 0, a); xy = (d.M @ Vector((0, -1.2, 0))).to_tuple()
        with item(f'desk_{i + 1}', f'المكتب {i + 1}', xy, kind='desk'): desk(d, i)
    for k in range(-5, 6):                               # as boxes, thin rows make a good enough pentagon
        y = k * .32; half = 2.02 * math.cos(math.asin(min(1, abs(y) / 2.02))) * .92; solid(DESKS[0] - half, DESKS[0] + half, DESKS[1] + y - .16, DESKS[1] + y + .16, .75, 'island')
def chief(p):
    x, y = CHIEF; c = p.at(x, y, 0, -math.pi / 2 * -1)   # faces the island, its back to the wall
    c.box(0, 0, .70, 1.9, .9, .045, 'wood', .008); c.box(-.68, .02, 0, .44, .78, .7, 'wood', .006); c.box(.9, 0, 0, .05, .8, .7, 'wood', .006); c.box(.1, -.4 + .05, .25, 1.15, .02, .45, 'wood', .004)
    for k in range(3): c.box(-.68, .415, .05 + k * .215, .4, .012, .2, 'wood', .004); c.box(-.68, .427, .13 + k * .215, .12, .014, .014, 'steel', .003)
    solid(x - .47, x + .47, y - .97, y + .97, .75, 'chief')
    return c
def kitchen(p):
    x0, x1, y0, y1 = SIDE; w = 3.0; k = p.at(x0 + .1 + w / 2, y1 - .31); NOW.append('counter'); ITEMS['counter'] = dict(id='counter', ar='منضدة المطبخ', at=(x0 + 1.6, y1 - .3, 0), kind='sink')
    k.box(0, .02, .0, w, .5, .1, 'black', .002); k.box(0, 0, .1, w, .58, .76, 'cabinet', .004); k.box(0, -.01, .86, w + .03, .62, .035, 'counter', .006); k.box(0, .285, .895, w, .02, .5, 'counter', .002)
    for i in range(5): a = -w / 2 + w / 5 * (i + .5); k.box(a, -.297, .12, w / 5 - .012, .016, .72, 'cabinet', .004); k.box(a + .2, -.315, .74, .1, .014, .012, 'steel', .003)
    NOW.pop(); NOW.append('cupboards'); ITEMS['cupboards'] = dict(id='cupboards', ar='الخزائن المعلّقة', at=(x0 + 1.6, y1 - .2, 1.5))
    for i in range(5): a = -w / 2 + w / 5 * (i + .5); k.box(a, .12, 1.5, w / 5 - .012, .34, .6, 'cabinet', .006); k.box(a + .2, -.06, 1.53, .1, .014, .012, 'steel', .003)
    NOW.pop(); NOW.append('counter'); s = k.at(.95, -.02, .895); s.box(0, 0, 0, .56, .42, .006, 'steel', .003); s.box(0, 0, .0065, .46, .32, .001, 'black', 0); s.turned([(.02, 0), (.014, .26), (.014, .27)], 'steel', 14, 0, .17); s.box(0, .08, .25, .02, .2, .02, 'steel', .006)
    solid(x0, x0 + .1 + w, y1 - .62, y1, .9, 'counter'); NOW.pop()
def case(p):
    """What nobody explains: a glass case on the wall, between the clock and the coffee."""
    x0, x1, y0, y1 = SIDE; c = p.at(x1 - .01, (y0 + y1) / 2 + .2, 1.3, math.pi / 2)
    c.box(0, .01, 0, .52, .02, .36, 'red', .003)
    for s in (-1, 1): c.box(s * .25, .06, 0, .02, .1, .36, 'steel', .003); c.box(0, .06, .17 + s * .17, .526, .106, .02, 'steel', .003)
    return c.at(0, .05, .18)
def shell(p):
    x0, x1, y0, y1 = HALL; h = .0; g0, g1 = GAP; cw = COR['w'] / 2; top = 2.1
    p.face((x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0), 'carpet', 'carpet', 1)
    wall(p, x0, y1, x1, y1, [(g0 - x0, g1 - x0, top)]); wall(p, x1, y0, x0, y0); wall(p, x0, y0, x0, y1); wall(p, x1, y1, x1, y0, [(y1 - cw, y1 + cw, top)])
    ceiling(p, x0, x1, y0, y1, 1.5)
    a, b, c, d = SIDE; p.face((a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0), 'vinyl', 'vinyl', 1)
    wall(p, a, d, b, d); wall(p, b, c, a, c, [(b - g1, b - g0, top)]); wall(p, a, c, a, d); wall(p, b, d, b, c); ceiling(p, a, b, c, d, 1.5)
    p.face((g0, y1, 0), (g1, y1, 0), (g1, c, 0), (g0, c, 0), 'trim', 'sill', 0); p.face((g0, c, top), (g1, c, top), (g1, y1, top), (g0, y1, top), 'wall', 'lintel', 0); frame(p, (g0 + g1) / 2, (y1 + c) / 2, 0, g1 - g0, top)
    s, e, w, t = x1 + .2, COR['x1'], COR['w'], COR['turn']
    p.face((s, -cw, 0), (e, -cw, 0), (e, cw, 0), (s, cw, 0), 'floor', 'floor', 1); p.face((e - w, cw, 0), (e, cw, 0), (e, t, 0), (e - w, t, 0), 'floor', 'floor', 1)
    wall(p, e, -cw, s, -cw); wall(p, s, cw, e - w, cw); wall(p, e, t, e, -cw); wall(p, e - w, cw, e - w, t); wall(p, e - w, t, e, t)
    ceiling(p, s, e, -cw, cw, 2.4, .5); ceiling(p, e - w, e, cw, t, 2.4, .5)
    p.face((x1, -cw, 0), (s, -cw, 0), (s, cw, 0), (x1, cw, 0), 'trim', 'sill', 0); p.face((x1, cw, top), (s, cw, top), (s, -cw, top), (x1, -cw, top), 'wall', 'lintel', 0); frame(p, x1 + .1, 0, math.pi / 2, w, top)
    door(p, e - w / 2, t, math.pi); door(p, 14.5, cw, math.pi); door(p, 17.6, -cw, 0)
    for q in ((x0 - .3, x0, y0, y1), (x1, s, y0, -cw), (x1, s, cw, y1), (x0, x1, y0 - .3, y0), (x0, g0, y1, c), (g1, x1, y1, c), (a - .3, a, c, d), (b, b + .3, c, d), (a, b, d, d + .3), (s, e, -cw - .3, -cw), (s, e - w, cw, cw + .3), (e, e + .3, -cw, t), (e - w - .3, e - w, cw + .3, t), (e - w, e, t, t + .3)): solid(*q, H, 'wall')
def clock(p, x, y, a):
    c = p.at(x, y, 1.78, a); o = c.turned([(.17, 0), (.17, .03), (.155, .035)], 'black', 40); o.matrix_world = c.M @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    o = c.turned([(.155, .03), (.155, .036)], 'white', 40); o.matrix_world = c.M @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    for i in range(12): b = T * i / 12; q = c.box(.13 * math.sin(b), .0375, .13 * math.cos(b) - .008, .006, .002, .016, 'black', 0)
    for b, l, w in ((.9, .08, .009), (-.5, .12, .006)):
        q = c.box(0, .039, -.015, w, .002, l, 'black', 0); q.matrix_world = c.M @ Matrix.Rotation(b, 4, 'Y')
def cabinet(p, x):
    f = p.at(x, -5.7); f.box(0, 0, .02, .46, .56, 1.3, 'shell', .005); solid(x - .23, x + .23, -6, -5.42, 1.3, 'files')
    for k in range(4): f.box(0, .285, .05 + k * .317, .42, .014, .3, 'shell', .004); f.box(0, .3, .22 + k * .317, .13, .016, .016, 'steel', .003); f.box(0, .294, .28 + k * .317, .09, .003, .035, 'paper', 0)
def build():
    p = Place(); shell(p); island(p)
    with item('manager_desk', 'مكتب المدير', (*CHIEF, 0), kind='desk'): c = chief(p)
    with item('computer_6', 'حاسوب المدير', (c.M @ Vector((.28, 0, .745))).to_tuple(), kind='computer'): computer(c.at(.28, .0, .745, math.pi), 5)
    kitchen(p)
    with item('case', 'الصندوق الزجاجي', (SIDE[1] - .06, (SIDE[2] + SIDE[3]) / 2 + .2, 1.3), kind='case'): gun = case(p)
    with item('clock', 'ساعة الحائط', (.8, 5.98, 1.62), kind='clock'): clock(p, 0.8, 6, math.pi)
    with item('board', 'اللوح الأبيض', (-9.96, 1.6, .75), kind='board'):
        b = p.at(-10, 1.6, 0, -math.pi / 2); b.box(0, .02, .75, 2.4, .03, 1.2, 'white', .004); b.box(0, .045, .73, 2.4, .07, .02, 'steel', .003)
        for s in (-1, 1): b.box(s * 1.21, .025, .74, .02, .04, 1.22, 'steel', .003)
        b.box(0, .025, 1.95, 2.44, .04, .02, 'steel', .003)
    for i in range(6):                                   # filing cabinets along the near wall
        x = 3.2 + i * .47
        with item(f'files_{i + 1}', 'خزانة ملفات', (x, -5.7, 0), kind='files'): cabinet(p, x)
    return p, gun
