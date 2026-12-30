"""Builds the hero suit with Blender (made with 5.3).
  blender -b --offline-mode -P tools/blender/make.py -- preview <out folder> <view,view,...> [fine] [joint,joint]
  tools/hero.py runs the other two steps, 'cut' and 'sheet' (see bake.py), and writes the game's files."""
import bpy, sys, os, time, json, importlib, warnings; warnings.simplefilter('ignore')
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
MODEL = os.environ.get('MODEL', 'suit') # which drawing: suit.py or colossus.py
import kit; DRAWN = importlib.import_module(MODEL)
from kit import A, Mesh, PLATES, unit
ARGS = sys.argv[sys.argv.index('--') + 1:]; PAL = {0: ('8a0c12', .58, .26), 1: ('d9a24c', 1., .24), 2: ('1b1d21', .05, .7), 3: ('8b8f94', 1., .34), 4: ('9fe9ff', 0, .5)}
lin = lambda h: [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1]
# where each joint sits in the body, and whether it also exists mirrored
SPOT = {'legs': (0, 0, 0), 'torso': (0, .12, 0), 'chest': (0, .32, 0), 'head': (0, .655, .012), 'face': (0, .655, .012), 'fin': (.108, .568, -.136), 'arm': (.214, .535, -.012), 'fore': (.214, .235, -.012), 'hand': (.214, -.04, -.012), 'fing': (.214, -.122, -.012), 'tip': (.214, -.165, -.012), 'thigh': (.098, -.01, 0), 'shin': (.098, -.485, 0), 'foot': (.098, -.955, 0)}
SPOT.update(getattr(DRAWN, 'SPOT', {}))
INBODY = {'legs', 'torso', 'chest'} # these are drawn in body space, the others around their own joint
LIMB = {'fin', 'arm', 'fore', 'hand', 'fing', 'tip', 'thigh', 'shin', 'foot'} | getattr(DRAWN, 'LIMB', set()); PAL.update(getattr(DRAWN, 'PAL', {}))
toB = lambda P: np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1) # Blender is z up

def both(p, M):
    """A part and, when it has one, its mirror image."""
    if not (p.pair or p.half): return [(M, 1)]
    W = Mesh(M.V * A(-1, 1, 1), M.N * A(-1, 1, 1), M.U, M.T[:, ::-1]); return [(M, 1), (W, -1)]
def mesh_object(name, V, N, T, uv=None, mat=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', toB(V).astype(np.float32).ravel()); me.loops.add(len(T) * 3); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(len(T), dtype=np.int32) * 3); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    if uv is not None: me.uv_layers.new(name='uv').data.foreach_set('uv', uv[T].astype(np.float32).ravel())
    me.update(calc_edges=True); me.normals_split_custom_set_from_vertices(toB(N)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def metal(tint, preview=True):
    m = bpy.data.materials.new(f'm{tint}'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c, met, ro = PAL[tint]; b.inputs['Base Color'].default_value = lin(c); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = ro
    if tint < 2: b.inputs['Coat Weight'].default_value = .8; b.inputs['Coat Roughness'].default_value = .05
    if tint == 4: b.inputs['Emission Color'].default_value = lin(c); b.inputs['Emission Strength'].default_value = 6
    return m
def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.threads_mode = 'FIXED'; S.render.threads = 5; return S

def preview(out, views, fine=False, only=None):
    S = clean(); t = time.time(); mats = {k: metal(k) for k in PAL}; tris = {}
    for p in PLATES:
        if only and p.joint not in only: continue
        M = p.make(fine); o = A(*SPOT[p.joint]) if p.joint not in INBODY else A(0, 0, 0); n = 0
        for W, sg in both(p, M):
            for side in ((1, -1) if p.joint in LIMB else (1,)):
                V, N, T = W.V + o, W.N, W.T
                if side < 0: V, N, T = V * A(-1, 1, 1), N * A(-1, 1, 1), T[:, ::-1]
                mesh_object(p.name, V, N, T, None, mats[p.tint]); n += len(T)
        tris[p.joint] = tris.get(p.joint, 0) + n
    print('tris', tris, sum(tris.values()), 'built in', round(time.time() - t, 1), 's', flush=True)
    W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; nt = W.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(HERE, '../../public/assets/sky', 'kloofendal_48d.jpg')); bg = nt.nodes['Background'] if 'Background' in nt.nodes else nt.nodes.new('ShaderNodeBackground'); nt.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .9; ow = next((x for x in nt.nodes if x.type == 'OUTPUT_WORLD'), None) or nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], ow.inputs[0])
    for loc, en, size in (((-2.2, -2.6, 2.6), 160, 1.2), ((2.6, 1.8, 2.2), 220, .8), ((2.4, -2.4, .4), 40, 2.)):
        L = bpy.data.lights.new('l', 'AREA'); L.energy = en; L.size = size; o = bpy.data.objects.new('l', L); o.location = loc; S.collection.objects.link(o); look(o, (0, 0, .2))
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, -1.02)); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .125, .13, 1); g.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .6; bpy.context.object.data.materials.append(g)
    c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); S.collection.objects.link(cam); S.camera = cam; S.cycles.samples = 14; S.cycles.use_denoising = True; S.cycles.max_bounces = 5; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 90
    for v in views:
        (x, y, z), (lx, ly, lz), mm, (w, h) = VIEWS[v]; cam.location = toB(A(x, y, z)); look(cam, toB(A(lx, ly, lz))); c.lens = mm; S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = f'{out}/{v}.jpg'; bpy.ops.render.render(write_still=True)
    print('done', round(time.time() - t, 1), 's', flush=True)
def look(o, at):
    from mathutils import Vector; o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
T_, W_ = (540, 940), (800, 600)
VIEWS = {'front': ((.0, .1, 4.7), (0, -.03, 0), 72, T_), 'q': ((-2.3, .5, 4.), (0, -.03, 0), 72, T_), 'back': ((1.6, .5, -4.4), (0, -.03, 0), 72, T_), 'side': ((4.7, .1, .3), (0, -.03, 0), 72, T_),
    'head': ((-.45, .92, 1.05), (0, .8, 0), 85, W_), 'headf': ((0, .82, 1.2), (0, .8, 0), 90, W_), 'heads': ((1.15, .86, .1), (0, .8, 0), 90, W_), 'headb': ((.6, .95, -1.), (0, .8, 0), 90, W_), 'chest': ((-.5, .66, 1.5), (0, .47, 0), 70, W_), 'chestb': ((.55, .75, -1.6), (0, .45, 0), 70, W_), 'waist': ((-.6, .3, 1.5), (0, .13, 0), 75, W_),
    'arm': ((1.7, .45, .9), (.25, .35, 0), 75, W_), 'hand': ((1.0, .1, .75), (.25, -.02, 0), 85, W_), 'thigh': ((-.7, -.1, 1.6), (0, -.3, 0), 70, W_), 'shin': ((-.8, -.5, 1.6), (0, -.68, 0), 65, W_), 'legb': ((1.0, -.4, -1.9), (0, -.55, 0), 55, W_)}
VIEWS.update(getattr(DRAWN, 'VIEWS', {}))
if __name__ == '__main__' and ARGS[0] == 'preview': preview(ARGS[1], ARGS[2].split(','), 'fine' in ARGS, next((a.split(',') for a in ARGS[3:] if a != 'fine'), None))
elif __name__ == '__main__': sys.modules['make'] = sys.modules['__main__']; import bake; bake.cut(ARGS[1], int(ARGS[2]), int(ARGS[3])) if ARGS[0] == 'cut' else bake.sheet(ARGS[1], ARGS[2])
