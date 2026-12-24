"""Measures a real body for the suit to be built over: how far the skin is from the bone, all the way round, for torso and limbs.
  blender -b --offline-mode --disable-autoexec -P tools/blender/human.py -- <human_base_meshes_bundle.blend>
The body is 'GEO-body_male_realistic' from Blender Studio's Human Base Meshes (CC0). Writes tools/blender/body.npz; needed only once."""
import bpy, sys, os
import numpy as np
from mathutils.bvhtree import BVHTree
A = lambda *v: np.array(v, float); HERE = os.path.dirname(os.path.abspath(__file__)); bpy.ops.wm.open_mainfile(filepath=sys.argv[sys.argv.index('--') + 1], use_scripts=False)
o = bpy.data.objects['GEO-body_male_realistic']; o.modifiers[0].levels = 2; S = bpy.data.scenes.new('x'); bpy.context.window.scene = S; S.collection.objects.link(o); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3); V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], -1).astype(float) # y up, z front, x to its left
unit = lambda v: v / np.linalg.norm(v); NT, NY = 96, 72
tree = lambda keep: BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in t) for t in T[keep[T].all(1)]])
def soft(R, n, both=False):
    for _ in range(n): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4; P = np.pad(R, ((1, 1), (0, 0)), mode='edge'); R = (P[:-2] + 2 * R + P[2:]) / 4
    return R
def measure(bvh, at, frame, ys, far, blur=2):
    """at(y): bone position; frame: x, y, z of the joint as rows. Returns R[y, angle], angle 0 at the front, turning to +x."""
    R = np.full((NY, NT), np.nan); X, Y, Z = frame
    for i, y in enumerate(ys):
        c = at(y)
        for k in range(NT):
            a = k / NT * 2 * np.pi; d = X * np.sin(a) + Z * np.cos(a); hit = bvh.ray_cast(tuple(c), tuple(d), far)
            if hit[0] is not None: R[i, k] = hit[3]
    bad = np.isnan(R); R[bad] = np.nanmean(R) if bad.any() else 0 # holes (where a limb was cut away) are filled from around them
    for _ in range(500 if bad.any() else 0): Q = (np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 2; P = np.pad(R, ((1, 1), (0, 0)), mode='edge'); Q = Q * .7 + (P[:-2] + P[2:]) / 2 * .3; R[bad] = Q[bad]
    print('holes', int(bad.sum()), 'radius', R.min().round(3), R.max().round(3)); return soft(R, blur)
x, y, z = V.T; out = {}
arm = (np.abs(x) > .172 + np.maximum(0, y - 1.235) * .16) & (y > .7) # everything past the armpit
b = tree(~arm); ys = np.linspace(.70, 1.50, NY); R = measure(b, lambda h: A(0, h, .012 + .012 * np.clip((h - 1.36) / .08, 0, 1)), np.eye(3), ys, .24); R = (R + R[:, (-np.arange(NT)) % NT]) / 2; out['torso'] = R; out['torso_y'] = ys
sh, el, wr, hp, kn, an = A(.183, 1.325, -.028), A(.290, 1.065, -.016), A(.384, .868, .073), A(.092, .845, -.004), A(.150, .463, -.022), A(.171, .082, -.066)
full = tree(x > -.02)
def bone(a, b, turn=0.):
    Y = unit(a - b); X = unit(A(1, 0, 0) - Y * Y[0]); Z = np.cross(X, Y); c, s = np.cos(turn), np.sin(turn); return np.stack([X * c + Z * s, Y, Z * c - X * s])
for n, a, b_, turn, lo, hi, far in (('arm', sh, el, 0., 1.18, -.16, .085), ('fore', el, wr, .475, 1.08, -.14, .075), ('thigh', hp, kn, 0., 1.12, -.02, .12), ('shin', kn, an, 0., 1.02, -.12, .1)):
    t = np.linspace(lo, hi, NY); out[n] = measure(full, lambda k: a + (b_ - a) * k, bone(a, b_, turn), t, far); out[n + '_y'] = t; out[n + '_L'] = np.linalg.norm(b_ - a); print(n, 'length', out[n + '_L'].round(3), 'girth', [round(float(np.interp(q, t[::-1], out[n].mean(1)[::-1]) * 2 * np.pi), 3) for q in (0, .25, .5, .75, 1)])
np.savez_compressed(os.path.join(HERE, 'body.npz'), **{k: np.asarray(v, np.float32) for k, v in out.items()}); print('saved', os.path.getsize(os.path.join(HERE, 'body.npz')) // 1024, 'KB')
