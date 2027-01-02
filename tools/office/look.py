"""Stills, to judge by eye. python look.py OUT [samples]"""
import bpy, sys, os, math
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
def scene(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = samples; c.max_bounces = 5; c.transparent_max_bounces = 24; c.sample_clamp_indirect = 4; c.use_denoising = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .0; s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = .0; return s
def shot(s, out, at, to, lens=22, size=(1120, 630)):
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); c.location = at; c.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; c.data.clip_start = .03; s.camera = c
    s.render.resolution_x, s.render.resolution_y = size; s.render.filepath = out; bpy.ops.render.render(write_still=True)
VIEWS = dict(hall=((9.3, -5.2, 1.62), (-2.5, 1.2, .85)), break_=((-7.7, 9.7, 1.66), (-4.7, 7.5, .9)), gun=((-4.9, 8.95, 1.5), (-3.4, 8.6, 1.45)), east=((3.2, .9, 1.62), (10, -2.4, .9)), island=((3.7, -3.9, 1.6), (.6, -.1, .85)), seat=((1.55, -2.9, 1.5), (.7, -.8, .9)), kitchen=((-3.7, 6.5, 1.6), (-7.4, 10.2, .9)), chief=((-5.0, -.6, 1.6), (-9.6, -2.3, .95)), corridor=((10.5, .1, 1.5), (20, 0, 1.3)), lounge=((4.6, 1.6, 1.6), (8.4, 5.2, .6)))
if __name__ == '__main__':
    out = sys.argv[1]; s = scene(int(sys.argv[2])); import furnish; furnish.build()
    if os.environ.get('PEOPLE'): import people; people.build()
    for n in sys.argv[3:] or VIEWS: shot(s, f'{out}/{n}.png', *VIEWS[n], size=tuple(map(int, os.environ.get('SIZE', '960x540').split('x'))))
