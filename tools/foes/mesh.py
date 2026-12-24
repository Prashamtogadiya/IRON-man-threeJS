"""Blender's part of the work: thins the mesh out to a triangle budget and unfolds it for the pictures.
  blender -b --offline-mode -P tools/foes/mesh.py -- <in.npz> <out.npz>"""
import bpy, bmesh, sys
import numpy as np
a, b = sys.argv[sys.argv.index('--') + 1:][:2]; z = np.load(a); V, T, K, budget, sym = z['V'], z['T'], z['K'], int(z['budget']), bool(z['sym'])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], T.tolist()); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
g = o.vertex_groups.new(name='keep') # where more triangles are kept: 1 = thin out freely
for v in np.unique(np.round(K, 1)): g.add(np.where(np.round(K, 1) == v)[0].tolist(), float(v), 'REPLACE')
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, budget / len(T)); m.vertex_group = 'keep'; m.vertex_group_factor = 1.; bpy.ops.object.modifier_apply(modifier='d')
bm = bmesh.new(); bm.from_mesh(me)
if sym:
    for v in bm.verts:
        if v.co.x < 1e-3: v.co.x = 0
bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.22, island_margin=.0, area_weight=.4, correct_aspect=False)
try: bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0035, shape_method='CONCAVE')
except Exception as e: print('pack', e)
bpy.ops.object.mode_set(mode='OBJECT'); me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', L); P = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', P); U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', U); W = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', W)
np.savez(b, V=W.reshape(-1, 3), T=P.reshape(-1, 3), U=U.reshape(-1, 2)[L].reshape(-1, 3, 2)); print('mesh', n, 'triangles, filled', round(float(sum(abs(np.cross(u[1] - u[0], u[2] - u[0])) / 2 for u in U.reshape(-1, 2)[L].reshape(-1, 3, 2))), 2))
