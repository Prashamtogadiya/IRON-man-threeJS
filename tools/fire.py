"""A real fire, simulated in Blender (Mantaflow) and stored as a loop of pictures.

  blender -b --factory-startup -P tools/fire.py -- sim   <work folder> [resolution] [frames]
  python tools/fire.py pack <work folder> <public/assets/fx>

sim: burning fuel on a small uneven bed; keeps the flame and soot grids seen from two sides as plain arrays.
pack: puts 64 pictures of the loop into one sheet, 8 x 8 for each side. red: how much fire is in the way, green: how hot, blue: soot.
"""
import sys, os
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
LEAD, LOOP, OVER = 44, 64, 20  # pictures before the loop, in it, and blended over its seam


def sim(out, res=96, frames=LEAD + LOOP + OVER):
    import bpy, glob, math, random
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.frame_start = 1; S.frame_end = frames; S.render.fps = 30
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.45)); D = bpy.context.object; D.scale = (2, 2, 3); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = D.modifiers.new('f', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings; d.domain_type = 'GAS'; d.resolution_max = res; d.cache_directory = os.path.join(out, 'cache'); d.cache_type = 'ALL'; d.cache_frame_start = 1; d.cache_frame_end = frames; d.cache_data_format = 'OPENVDB'
    d.use_adaptive_domain = False; d.use_noise = False; d.alpha = 0.6; d.beta = 2.2; d.vorticity = 0.32; d.burning_rate = 0.74; d.flame_smoke = 0.9; d.flame_vorticity = 0.75; d.flame_ignition = 1.5; d.flame_max_temp = 3.2; d.use_dissolve_smoke = True; d.dissolve_speed = 34; d.time_scale = 1.0; d.cfl_condition = 3; d.use_collision_border_bottom = True
    random.seed(4)
    for i in range(9):  # a bed of separate seats that swell and shrink, so the flames never stand still
        a = i * 2.4; r = 0.5 * math.sqrt(i / 9); bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.16 + random.random() * 0.1, location=(math.cos(a) * r, math.sin(a) * r, 0.1)); o = bpy.context.object; o.scale.z = 0.4; k = o.modifiers.new('f', 'FLUID'); k.fluid_type = 'FLOW'; f = k.flow_settings; f.flow_type = 'FIRE'; f.flow_behavior = 'INFLOW'; f.fuel_amount = 1.0; f.temperature = 1.6; f.surface_distance = 1.0; f.use_initial_velocity = True; f.velocity_coord = (0, 0, 0.5)
        w = 9 + random.random() * 9; p = random.random() * 6.28
        for fr in range(1, frames + 1, 3): f.fuel_amount = max(0.15, 0.95 + 0.75 * math.sin(fr / w * 2 + p) + 0.3 * math.sin(fr * 0.9 + p * 3)); f.keyframe_insert('fuel_amount', frame=fr)
    bpy.context.view_layer.objects.active = D; D.select_set(True)
    with bpy.context.temp_override(object=D, active_object=D, selected_objects=[D]): bpy.ops.fluid.bake_all()
    import openvdb
    files = sorted(glob.glob(os.path.join(out, 'cache', 'data', '*.vdb'))); print('frames', len(files)); shape = None; dd = [round(res * 2 / 3), round(res * 2 / 3), res]; print('grid', dd, {g.name: g.evalActiveVoxelBoundingBox() for g in openvdb.readAll(files[-1])[0]})
    for n, fp in enumerate(files):
        G = {}; 
        for name in ('flame', 'density', 'temperature'):
            a = np.zeros(dd, np.float32)
            try: g = openvdb.read(fp, name); g.copyToArray(a, (0, 0, 0))
            except Exception as e:
                if n == 40: print('no', name, e, [q.name for q in openvdb.readAllGridMetadata(fp)])
            G[name] = a
        np.savez_compressed(os.path.join(out, f'f{n:03d}.npz'), **{f'{k}{ax}': (v.sum(axis=ax) if k != 'temperature' else (v * G['flame']).sum(axis=ax)).astype(np.float32) for k, v in G.items() for ax in (0, 1)})
        if n % 20 == 0: print(n, {k: float(v.max()) for k, v in G.items()}, flush=True)


def pack(out, to, w=128, h=192, n=8):
    from PIL import Image
    fr = [np.load(os.path.join(out, f'f{i:03d}.npz')) for i in range(LEAD + LOOP + OVER)]
    whole = np.zeros((h * n, w * n * 2, 3), np.uint8)
    for ax in (0, 1):
        F, H, S = [np.stack([f[f'{k}{ax}'].T[::-1] for f in fr])[LEAD:] for k in ('flame', 'temperature', 'density')]
        H = H / np.maximum(F, 1e-3)
        def loop(a):  # the pictures after the loop fade into its beginning
            o = a[:LOOP].copy()
            for i in range(OVER): k = (i + 0.5) / OVER; k = k * k * (3 - 2 * k); o[i] = a[i] * k + a[LOOP + i] * (1 - k)
            return o
        F, H, S = loop(F), loop(H), loop(S); print('side', ax, 'flame', np.percentile(F, [50, 90, 99, 100]), 'heat', np.percentile(H[F > 0.5], [5, 50, 95]), 'soot', np.percentile(S, [50, 90, 99, 100]))
        f = 1 - np.exp(-F / max(1e-3, np.percentile(F, 97)) * 1.7); t = np.clip((H - np.percentile(H[F > 0.5], 3)) / (np.percentile(H[F > 0.5], 97) - np.percentile(H[F > 0.5], 3)), 0, 1); s = 1 - np.exp(-S / max(1e-3, np.percentile(S, 98)) * 1.3)
        gh, gw = f.shape[1:]; x0 = int(gw * 0.06); y1 = gh; sheet = np.zeros((h * n, w * n, 3), np.uint8)
        for i in range(LOOP):
            im = np.dstack([f[i], t[i], s[i]])[:, x0:gw - x0]; im = np.dstack([np.asarray(Image.fromarray(im[..., c].astype(np.float32)).resize((w, h), Image.LANCZOS)) for c in range(3)]); u = np.linspace(-1, 1, w)[None]; v = np.linspace(0, 1, h)[:, None]; edge = np.clip((1 - np.abs(u)) / 0.12, 0, 1) * np.clip(v / 0.12, 0, 1); im *= edge[..., None]
            r, c = divmod(i, n); sheet[r * h:r * h + h, c * w:c * w + w] = np.clip(im * 255, 0, 255).astype(np.uint8)
        whole[:, ax * w * n:(ax + 1) * w * n] = sheet
    p = os.path.join(to, 'fire.webp'); Image.fromarray(whole).save(p, quality=84, method=6, use_sharp_yuv=True); print(p, os.path.getsize(p))


if A[0] == 'sim': sim(A[1], *[int(x) for x in A[2:]])
else: pack(A[1], A[2])
