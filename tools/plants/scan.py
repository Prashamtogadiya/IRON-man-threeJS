"""Blender's part of the plant builder.
  read <file.blend> <object> <out.npz>            the scan's triangles and where its pictures are
  shoot <in.npz> <out folder> <size> <threads>    photographs every clump of leaves onto one sheet, thins the wood out and bakes its bark"""
import bpy, sys, os, json
import numpy as np
mode, *arg = sys.argv[sys.argv.index('--') + 1:]
def pictures(m):
    d = {}
    for n in m.node_tree.nodes if m and m.node_tree else []:
        if n.type == 'TEX_IMAGE' and n.image:
            f = os.path.normpath(bpy.path.abspath(n.image.filepath)); low = os.path.basename(f).lower()
            for k in ('diff', 'alpha', 'mask', 'nor_gl'):
                if k in low and os.path.exists(f) and (k not in d or low.startswith(m.name.lower())): d[k] = f # two pictures: the one named after the material
        if n.type == 'ATTRIBUTE': d['uv'] = n.attribute_name
        if n.type == 'UVMAP' and n.uv_map: d['uv'] = n.uv_map
    if 'diff' in d and 'alpha' not in d: # some files leave the cut-out picture unplugged
        a = [f for f in os.listdir(os.path.dirname(d['diff'])) if 'alpha' in f and f.split('_alpha')[0] == os.path.basename(d['diff']).split('_diff')[0]]
        if a: d['alpha'] = os.path.join(os.path.dirname(d['diff']), a[0])
    return d
if mode == 'read':
    bpy.ops.wm.open_mainfile(filepath=arg[0], use_scripts=False); o = bpy.data.objects[arg[1]]; me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles)
    get = lambda c, k, t, s: (lambda a: (c.foreach_get(k, a), a)[1])(np.empty(s, t)); V = get(me.vertices, 'co', np.float32, len(me.vertices) * 3).reshape(-1, 3); T = get(me.loop_triangles, 'vertices', np.int32, n * 3).reshape(-1, 3); L = get(me.loop_triangles, 'loops', np.int32, n * 3); m = get(me.loop_triangles, 'material_index', np.int32, n)
    N = get(me.corner_normals, 'vector', np.float32, len(me.loops) * 3).reshape(-1, 3)[L].reshape(-1, 3, 3); info = [dict(name=s.material.name if s.material else '', **(pictures(s.material) if s.material else {})) for s in o.material_slots]; U = np.zeros((n * 3, 2), np.float32); loose = next((a for a in me.attributes if a.domain == 'CORNER' and a.data_type == 'FLOAT_VECTOR' and 'uv' in a.name.lower()), None); first = me.uv_layers.active or (me.uv_layers[0] if len(me.uv_layers) else None)
    for i, d in enumerate(info): lay = me.uv_layers.get(d.get('uv', '')) or next((u for u in me.uv_layers if u.active_render), first); q = np.repeat(m == i, 3); U[q] = (get(lay.data, 'uv', np.float32, len(me.loops) * 2).reshape(-1, 2) if lay else get(loose.data, 'vector', np.float32, len(me.loops) * 3).reshape(-1, 3)[:, :2])[L][q]
    np.savez(arg[2], V=V, T=T, U=U.reshape(-1, 3, 2), N=N, m=m, info=json.dumps(info)); print('read', len(V), 'points', n, 'triangles', [(d['name'], int((m == i).sum()), sorted(set(d) - {'name'})) for i, d in enumerate(info)]); sys.exit()
z = np.load(arg[0]); out, size, info = arg[1], int(arg[2]), json.loads(str(z['info'])); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 24; S.cycles.use_denoising = False; S.cycles.use_adaptive_sampling = False; S.cycles.max_bounces = 0; S.cycles.transparent_max_bounces = 24; S.cycles.pixel_filter_type = 'BOX'; S.render.film_transparent = True; S.render.threads_mode = 'FIXED'; S.render.threads = int(arg[3]); S.view_settings.view_transform = 'Raw'; S.world = bpy.data.worlds.new('w')
def mesh(name, P, U, m, mats, T=None, **attrs):
    """P: triangles as loose corners, or points that T joins to triangles."""
    k = len(P) if T is None else len(T); T = np.arange(k * 3) if T is None else T; me = bpy.data.meshes.new(name); me.vertices.add(P.size // 3); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(k * 3); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(k); me.polygons.foreach_set('loop_start', np.arange(0, k * 3, 3, dtype=np.int32)); me.polygons.foreach_set('material_index', m.astype(np.int32))
    me.uv_layers.new(name='uv').data.foreach_set('uv', U.astype(np.float32).ravel())
    for a, v in attrs.items(): v = v.astype(np.float32); t = me.attributes.new(a, 'FLOAT_VECTOR' if v.shape[-1] == 3 and v.ndim == 3 else 'FLOAT', 'POINT'); t.data.foreach_set('vector' if v.ndim == 3 else 'value', v.ravel())
    for q in mats: me.materials.append(q)
    me.update(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def paint(d, normal=None, bark=False):
    m = bpy.data.materials.new(d['name']); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); new, link = t.nodes.new, t.links.new; end = new('ShaderNodeOutputMaterial')
    def pic(k, data): n = new('ShaderNodeTexImage'); n.image = bpy.data.images.load(d[k], check_existing=True); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    if bark:
        s = new('ShaderNodeBsdfPrincipled'); link(pic('diff', False).outputs[0], s.inputs['Base Color'])
        if 'nor_gl' in d: q = new('ShaderNodeNormalMap'); link(pic('nor_gl', True).outputs[0], q.inputs['Color']); link(q.outputs[0], s.inputs['Normal'])
        link(s.outputs[0], end.inputs[0]); return m
    e = new('ShaderNodeEmission'); a = new('ShaderNodeAttribute')
    if normal: a.attribute_name = 'nrm'; link(a.outputs['Vector'], e.inputs[0])
    else: a.attribute_name = 'open'; x = new('ShaderNodeVectorMath'); x.operation = 'SCALE'; link(pic('diff', False).outputs[0], x.inputs[0]); link(a.outputs['Fac'], x.inputs['Scale']); link(x.outputs[0], e.inputs[0])
    k = 'alpha' if 'alpha' in d else 'mask' if 'mask' in d else None
    if k: tr, mx = new('ShaderNodeBsdfTransparent'), new('ShaderNodeMixShader'); link(pic(k, True).outputs[0], mx.inputs[0]); link(tr.outputs[0], mx.inputs[1]); link(e.outputs[0], mx.inputs[2]); link(mx.outputs[0], end.inputs[0])
    else: link(e.outputs[0], end.inputs[0])
    return m
if len(z['P']):
    o = mesh('sheet', z['P'], z['PU'], z['Pm'], [paint(d) if 'diff' in d else None for d in info], nrm=z['PN'] * .5 + .5, open=z['PO']); cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1; cam.clip_end = 100; c = bpy.data.objects.new('c', cam); c.location = (.5, .5, 50); S.collection.objects.link(c); S.camera = c
    S.render.resolution_x = S.render.resolution_y = size; S.render.resolution_percentage = 100; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
    for tag, nm in (('c', False), ('n', True)):
        if nm:
            for i, d in enumerate(info):
                if 'diff' in d: o.data.materials[i] = paint(d, True)
        S.render.filepath = f'{out}/{tag}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f'{out}/{tag}.exr'); im.colorspace_settings.name = 'Non-Color'; q = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(q); np.save(f'{out}/{tag}.npy', q.reshape(size, size, 4)[::-1].astype(np.float16)); print('sheet', tag, flush=True)
    bpy.data.objects.remove(o)
# ---- wood
if len(z['W']):
    px, budget = int(z['wpx']), int(z['wood']); hi = mesh('hi', z['W'], z['WU'], z['Wm'], [paint(d, bark=True) if 'diff' in d else None for d in info], z['WT']); A = bpy.context; bpy.ops.object.select_all(action='DESELECT'); A.view_layer.objects.active = hi; hi.select_set(True)
    bpy.ops.object.shade_smooth(); hi.select_set(False); lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'lo'; S.collection.objects.link(lo); A.view_layer.objects.active = lo; lo.select_set(True)
    def thin(n): m = lo.modifiers.new('d', 'DECIMATE'); lo.data.calc_loop_triangles(); m.ratio = min(1, n / len(lo.data.loop_triangles)); bpy.ops.object.modifier_apply(modifier='d')
    def dump(tag):
        me = lo.data; me.calc_loop_triangles(); n = len(me.loop_triangles); g = lambda c, k, t, s: (lambda a: (c.foreach_get(k, a), a)[1])(np.empty(s, t)); L = g(me.loop_triangles, 'loops', np.int32, n * 3); np.savez(f'{out}/{tag}.npz', P=g(me.vertices, 'co', np.float32, len(me.vertices) * 3).reshape(-1, 3)[g(me.loop_triangles, 'vertices', np.int32, n * 3)], N=g(me.corner_normals, 'vector', np.float32, len(me.loops) * 3).reshape(-1, 3)[L], U=g(me.uv_layers['new'].data, 'uv', np.float32, len(me.loops) * 2).reshape(-1, 2)[L]); print(tag, n, 'triangles', flush=True)
    thin(budget); lo.data.uv_layers.remove(lo.data.uv_layers['uv']); lo.data.uv_layers.new(name='new'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0., area_weight=.3); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.003); bpy.ops.object.mode_set(mode='OBJECT'); lo.data.materials.clear(); m = bpy.data.materials.new('bake'); m.use_nodes = True; lo.data.materials.append(m); lo.data.polygons.foreach_set('material_index', np.zeros(len(lo.data.polygons), np.int32))
    dump('wood'); t = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = t; hi.select_set(True); S.cycles.samples = 6; S.render.bake.margin = 8
    for tag, kind, extra in (('wc', 'DIFFUSE', dict(pass_filter={'COLOR'})), ('wn', 'NORMAL', {})):
        t.image = bpy.data.images.new(tag, px, px, float_buffer=True, is_data=True); r = float(z['tall']) * .012; bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=r, max_ray_distance=r * 3, margin=8, **extra); q = np.empty(px * px * 4, np.float32); t.image.pixels.foreach_get(q); np.save(f'{out}/{tag}.npy', q.reshape(px, px, 4)[::-1].astype(np.float16)); print('bark', tag, flush=True)
    hi.select_set(False); thin(int(z['wood2'])); dump('wood2')
