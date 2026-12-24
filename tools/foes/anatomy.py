"""Takes the real body and skull the monsters are stretched from: needed only once.
  blender -b --offline-mode --disable-autoexec -P tools/foes/anatomy.py -- <human_base_meshes_bundle.blend>
Both are from Blender Studio's Human Base Meshes (CC0). Writes tools/foes/anatomy.npz. Metres, y up, facing +z."""
import bpy, sys, os
import numpy as np
bpy.ops.wm.open_mainfile(filepath=sys.argv[sys.argv.index('--') + 1], use_scripts=False); S = bpy.data.scenes.new('x'); bpy.context.window.scene = S; out = {}
for key, name, lv in (('body', 'GEO-body_male_realistic', 2), ('skull', 'Skull - Realistic', 1)):
    o = bpy.data.objects[name]; S.collection.objects.link(o)
    for m in o.modifiers: m.levels = lv
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ np.array(e.matrix_world.to_3x3()).T
    T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); V -= [(V[:, 0].min() + V[:, 0].max()) / 2, V[:, 1].min(), 0]
    if key == 'skull': V[:, 2] -= (V[:, 2].min() + V[:, 2].max()) / 2
    print(key, len(V), 'points', V.min(0).round(3), V.max(0).round(3)); out[key + 'V'] = V.astype(np.float32); out[key + 'T'] = T.reshape(-1, 3)
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'anatomy.npz'); np.savez_compressed(p, **out); print('saved', os.path.getsize(p) // 1024, 'KB')
