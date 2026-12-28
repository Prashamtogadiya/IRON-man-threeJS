"""Skins worked out as height maps: noise, cracks, pits, scars on a sheet that is rolled up later. Used by worm.py and kraken.py. Needs numpy, scipy and Pillow."""
import os, sys, time
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
T0 = time.time()
USED = [0]; S = 2048; NRM = np.zeros((S, S, 3), np.float32); NRM[..., 2] = 1; MAT = np.zeros((S, S, 3), np.float32); GRID = []
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); G = lambda x, w: np.exp(-(x / w) ** 2)

class Sheet:
    """ls, lt: size in metres. Round sheets join at the left and right edge; tiles also at the top and bottom."""
    def __init__(o, at, nx, ny, ls, lt, seed, round_=True, tile=False):
        o.at, o.nx, o.ny, o.ls, o.lt, o.round = at, nx, ny, ls, lt, round_; o.tile = tile; USED[0] = max(USED[0], at[1] + ny); o.rng = np.random.default_rng(seed); o.s, o.t = np.meshgrid((np.arange(nx) + .5) / nx * ls, (np.arange(ny) + .5) / ny * lt); o.h = np.zeros((ny, nx)); o.tone = np.full((ny, nx), .5); o.kind = np.zeros((ny, nx)); o.mode = ('wrap' if tile else 'nearest', 'wrap' if round_ else 'nearest')
    def noise(o, fs, ft=None, s=None, t=None):
        """Smooth noise from 0 to 1; fs, ft: bumps for each metre."""
        ft = ft or fs; n, m = max(2, round(o.ls * fs)), int(o.lt * ft) + 5; g = o.rng.random((m, n)); s = o.s if s is None else s; t = o.t if t is None else t
        if o.tile: m = max(2, round(o.lt * ft)); return np.clip(map_coordinates(g[:m] if len(g) >= m else o.rng.random((m, n)), [t / o.lt * m, s / o.ls * n], order=3, mode='grid-wrap'), 0, 1)
        return np.clip(map_coordinates(g, [np.clip(t * ft + 2, 0, m - 1), s / o.ls * n], order=3, mode='grid-wrap'), 0, 1)
    def fbm(o, f, n=4, k=.5, st=1, ridge=False, **q):
        r, a, w = 0, 1, 0
        for i in range(n): x = o.noise(f * 2 ** i * st, f * 2 ** i, **q); r = r + a * (1 - abs(2 * x - 1) if ridge else x); w += a; a *= k
        return r / w
    def cells(o, size, s=None, t=None, stretch=1):
        """Nearest two of scattered points: distance to the edge between them, distance to the nearest, its number."""
        s = o.s if s is None else s; t = (o.t if t is None else t) / stretch; nx, ny = max(3, round(o.ls / size)), int(o.lt / stretch / size) + 4; j = o.rng.random((ny, nx, 2)); ps = (np.arange(nx)[None] + j[..., 0]) / nx * o.ls; pt = (np.arange(ny)[:, None] - 2 + j[..., 1]) * size; P = np.stack([ps, pt], -1).reshape(-1, 2); I = np.arange(len(P)); P = np.concatenate([P, P - [o.ls, 0], P + [o.ls, 0]]); I = np.tile(I, 3)
        if o.tile: ny = max(3, round(o.lt / size)); ps = (np.arange(nx)[None] + j[:ny, :, 0]) / nx * o.ls; pt = (np.arange(ny)[:, None] + j[:ny, :, 1]) / ny * o.lt; Q = np.stack([ps, pt], -1).reshape(-1, 2); P = np.concatenate([Q + [a * o.ls, b * o.lt] for a in (0, -1, 1) for b in (0, -1, 1)]); I = np.tile(np.arange(len(Q)), 9)
        d, i = cKDTree(P).query(np.stack([s, t], -1), k=2, workers=-1); o.near = np.stack([s, t], -1) - P[i[..., 0]]; return (d[..., 1] - d[..., 0]) / 2, d[..., 0], I[i[..., 0]]
    def cracks(o, size, depth, width, share, **q):
        ws = o.s + (o.fbm(1.2 / size) - .5) * size * .7; wt = np.clip(o.t + (o.fbm(1.2 / size) - .5) * size * .7, 0, o.lt); e, _, _ = o.cells(size, ws, wt, **q); m = sm(1 - share - .1, 1 - share + .1, o.noise(.5 / size) * .7 + o.noise(.17 / size) * .3 + .12); c = G(e, width * (.6 + .8 * o.noise(2 / size))) * m; o.h -= c * depth; o.tone -= c * .5; return c
    def pits(o, size, depth, share, rim=.25):
        _, d, i = o.cells(size); r = o.rng.random(i.max() + 1); on = r[i] < share; R = size * (.18 + .3 * (r[i] / share)); x = d / R; c = np.where(on, sm(1, .55, x), 0); o.h += -c * depth + np.where(on, G(x - 1.15, .28), 0) * depth * rim; o.tone -= c * .3
    def crust(o, size, high, share):
        m = sm(1 - share, 1 - share + .14, o.noise(.55) * .65 + o.noise(1.6) * .35); _, d, i = o.cells(size); r = o.rng.random(i.max() + 1)[i]; x = d / (size * (.34 + .2 * r)); b = sm(1.05, .7, x) - .75 * sm(.42, .2, x); o.h += b * high * (.6 + .7 * r) * m; o.tone += (.22 * sm(1.05, .8, x) - .3 * sm(.4, .25, x)) * m; o.kind = np.maximum(o.kind, .5 * m * sm(1.1, .9, x))
    def scars(o, n, depth, long=(1.2, 3), wide=.05):
        for _ in range(n):
            s0, t0, a, l = o.rng.random() * o.ls, o.rng.random() * o.lt, o.rng.uniform(-1.1, 1.1), o.rng.uniform(*long); ds = o.s - s0
            if o.round: ds = (ds + o.ls / 2) % o.ls - o.ls / 2
            dt = o.t - t0; u = ds * np.sin(a) + dt * np.cos(a); v = ds * np.cos(a) - dt * np.sin(a) + .12 * np.sin(u * 1.7 + s0); w = wide * (.5 + sm(0, .4, 1 - abs(u) / l)); on = sm(l, l * .75, abs(u)); o.h += (-depth * G(v, w) + depth * .35 * (G(v - 2 * w, w) + G(v + 2 * w, w))) * on; o.tone += on * (.25 * G(v, w * 1.6))
    def finish(o, cols, rows, wear=1):
        """The large shapes go into the mesh, the rest into the picture."""
        cs, ct = o.nx / cols, o.ny / rows; b = gaussian_filter(o.h, (ct * .45, cs * .45), mode=o.mode); r = (np.arange(rows + 1) / rows * (o.ny if o.tile else o.ny - 1)); c = np.arange(cols + 1) / cols * o.nx - .5; R, C = np.meshgrid(r, c, indexing='ij'); g = map_coordinates(b, [R, C], order=1, mode='grid-wrap' if o.round else 'nearest'); GRID.append((cols, rows, g.astype(np.float32)))
        yy, xx = np.meshgrid((np.arange(o.ny)) / (o.ny if o.tile else o.ny - 1) * rows, (np.arange(o.nx) + .5) / o.nx * cols, indexing='ij'); d = o.h - map_coordinates(g, [yy, xx], order=1, mode='nearest'); ps, pt = o.ls / o.nx, o.lt / o.ny; P = np.pad(d, 1, mode='wrap' if o.tile else 'edge')
        if o.round: P[1:-1, 0] = d[:, -1]; P[1:-1, -1] = d[:, 0]
        gx = (P[1:-1, 2:] - P[1:-1, :-2]) / (2 * ps); gy = (P[2:, 1:-1] - P[:-2, 1:-1]) / (2 * pt); n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        ao = np.ones_like(o.h); edge = np.zeros_like(o.h)
        for k, a in ((.02, 5.), (.06, 2.6), (.18, 1.1), (.5, .45)): q = gaussian_filter(o.h, (k / pt, k / ps), mode=o.mode) - o.h; ao -= np.clip(q * a, 0, .5); edge += np.clip(-q * a, 0, .5) * wear
        x, y = o.at; NRM[y:y + o.ny, x:x + o.nx] = n; MAT[y:y + o.ny, x:x + o.nx] = np.stack([np.clip(ao, .04, 1), np.clip(o.tone + edge * .55, 0, 1), np.clip(o.kind, 0, 1)], -1); print(o.at, 'relief', o.h.min().round(2), o.h.max().round(2), round(time.time() - T0, 1), 's', flush=True)
def save(name, out, look=None):
    """Writes <name>_n.jpg, <name>_m.jpg and <name>.bin. look: colours for a preview picture, or None."""
    os.makedirs(out, exist_ok=True); h = USED[0]; pic = lambda a, f, q: Image.fromarray((a[:h] * 255).round().clip(0, 255).astype(np.uint8)).save(f'{out}/{f}', quality=q, subsampling=0); pic(NRM * .5 + .5, f'{name}_n.jpg', 90); pic(MAT, f'{name}_m.jpg', 86)
    with open(f'{out}/{name}.bin', 'wb') as f:
        for c, r, g in GRID: f.write(np.array([c, r], np.float32).tobytes() + g.tobytes())
    print({f: os.path.getsize(f'{out}/{f}') // 1024 for f in os.listdir(out)}, 'KB', round(time.time() - T0, 1), 's')
    if look: l = np.array([-.5, -.55, .67]); sh = np.clip((NRM * l).sum(-1), 0, 1)[..., None] * MAT[..., :1] * (.35 + .9 * MAT[..., 1:2]); k = MAT[..., 2:]; Image.fromarray((np.clip(sh * look(k) * 1.5, 0, 1) ** .6 * 255)[:h].astype(np.uint8)).save(f'{sys.argv[1]}/{name}.jpg', quality=92)
