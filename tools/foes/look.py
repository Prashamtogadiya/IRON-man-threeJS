"""Quick clay render of a monster without the game: python tools/foes/look.py <name> <out.jpg> [views: front side back quarter ...]"""
import sys, os, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
VIEW = dict(front=(0, 0), side=(1.57, 0), back=(3.14, .05), quarter=(.7, .12), low=(.45, -.3), rear=(2.4, .3), top=(.3, 1.1))
def tile(a):
    name, view, j, W, H, zoom_, at, f = a; from clay import turn, F, sm; from volume import clay; from scipy.ndimage import map_coordinates; C, box = clay(name)[:2]; lo, hi = np.array(box, F); c = (lo + hi) / 2 if at is None else F(at); c[0] = 0 if at is None else c[0]; R = turn(VIEW[view][1], 0, 0) @ turn(0, -VIEW[view][0], 0); n = 48; half = float(np.linalg.norm(hi - lo)); G = np.load(f, mmap_mode='r'); h = float(os.path.basename(f).split('_')[1]); sym = C.sym
    ext = np.array([hi[0] * (2 if sym else 1) - (0 if sym else lo[0]), hi[1] - lo[1], hi[2] - lo[2]]); s = max(ext[1] / H, (ext[0] * abs(np.cos(VIEW[view][0])) + ext[2] * abs(np.sin(VIEW[view][0]))) / W) * 1.03 / zoom_; out = []
    def vol(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]) if sym else q[:, 0]; q = (q - lo) / h; v = map_coordinates(G, q.T, order=1, mode='nearest'); m = F(G.shape) - 1; o = np.linalg.norm(np.maximum(np.maximum(-q, q - m), 0), axis=1) * h; return np.where(o > 0, np.maximum(o, .02), v)
    for bx in range(0, W, n):
        x, y = np.meshgrid(np.arange(bx, min(bx + n, W)) + .5 - W / 2, H / 2 - (np.arange(j, min(j + n, H)) + .5)); q = np.stack([x.ravel() * s, y.ravel() * s, np.full(x.size, half)], 1).astype(F); D = (F([0, 0, -1]) @ R); P = q @ R + c; t = np.zeros(len(P), F); live = np.ones(len(P), bool); hit = np.zeros(len(P), bool)
        for i in range(400):
            ii = np.where(live)[0]
            if not len(ii): break
            d = vol(P[ii] + D * t[ii, None]); g = d < h * .1; hit[ii[g]] = True; live[ii[g]] = False; t[ii[~g]] += np.maximum(d[~g] * .8, h * .3); live[ii[t[ii] > half * 2.2]] = False
        if hit.any(): t[hit] += np.clip(C.field(P[hit] + D * t[hit, None])[0], -h, h)
        col = np.tile(F([.2, .21, .23]), (len(P), 1))
        if hit.any():
            p = P[hit] + D * t[hit, None]; e = s * .6; K = F([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]]); d0, A = C.field(p); N = sum(k * C.field(p + k * e)[0][:, None] for k in K); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; ao = np.ones(len(p), F)
            for q_, w in ((.08 * C.u, .3), (.25 * C.u, .35), (.7 * C.u, .35)): ao *= 1 - w * np.clip(1 - C.field(p + N * q_, False)[0] / q_, 0, 1)
            M = N @ R.T; L = lambda *v: np.clip(M @ (F(v) / np.linalg.norm(v)), 0, 1); tone = A[:, 2:3]; base = np.where(tone < .5, F([.34, .32, .33]) + (F([.17, .16, .17]) - F([.34, .32, .33])) * tone * 2, F([.17, .16, .17]) + (F([.68, .62, .52]) - F([.17, .16, .17])) * (tone * 2 - 1)); base = base * (1 - .25 * A[:, :1])
            col_ = base * (ao[:, None] * (F([.36, .4, .48]) * (.6 + .4 * M[:, 1:2]) + F([1.5, 1.38, 1.2]) * L(-.5, .75, .6)[:, None] + F([.35, .45, .6]) * L(.9, .3, -.5)[:, None]) + .5 * L(-.3, .6, .75)[:, None] ** 24 * (.2 + A[:, 1:2])); col[hit] = col_ + A[:, 3:4] * F([1.1, .45, 1.6])
        out.append(col.reshape(*x.shape, 3))
    return view, j, np.concatenate(out, 1)
if __name__ == '__main__':
    name, path, *vs = sys.argv[1:]; at = None; zm = 1.
    if '@' in name: name, r = name.split('@'); r = [float(v) for v in r.split(',')]; at, zm = r[:3], r[3]
    vs = vs or ['quarter', 'side', 'back']; H = int(os.environ.get('H', 760)); W = int(os.environ.get('W', 640)); t = time.time(); n = 48; img = {v: np.zeros((H, W, 3)) for v in vs}; import tempfile; from volume import fill, clay
    with ProcessPoolExecutor(int(os.environ.get('CPU', 5))) as ex:
        h = clay(name)[3]['h'] * 1.6; f = os.path.join(tempfile.gettempdir(), f'foe-{name}-{os.getpid()}_{h:.4f}_.npy'); np.save(f, fill(name, float(f'{h:.4f}'), ex)[0]); a = time.time()
        for v, j, q in ex.map(tile, [(name, v, j, W, H, zm, at, f) for v in vs for j in range(0, H, n)]): img[v][j:j + n] = q
    os.remove(f); Image.fromarray((np.clip(np.concatenate([img[v] for v in vs], 1), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(path, quality=92); print(name, 'volume', round(a - t, 1), 's, pictures', round(time.time() - a, 1), 's')
