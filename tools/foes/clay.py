"""Clay for the monsters. A body is a list of shapes, each a distance function; every point of space can be asked how far it is from the skin.
The same description gives the coarse mesh the game draws and the fine relief baked onto it, so nothing has to be sculpted twice.
Every point also carries what it is made of: ROCK, HORN (both 0..1, else hide), TONE (0 main colour, .5 dark, 1 light) and GLOW."""
import os
import numpy as np
from scipy.ndimage import map_coordinates, zoom
from scipy.spatial import cKDTree
F = np.float32; HERE = os.path.dirname(os.path.abspath(__file__)); ROCK, HORN, TONE, GLOW = range(4)
V3 = lambda *v: np.array(v, F)
def unit(v): v = np.asarray(v, F); return v / (np.linalg.norm(v) + 1e-9)
def turn(x=0., y=0., z=0.):
    """Rotation matrix, same order as three.js (x, then y, then z of the parent)."""
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], F) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], F) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], F)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---- noise that repeats, kept as small volumes
_r = np.random.default_rng(7); _n = _r.normal(size=(16, 16, 16)).astype(F); _N = zoom(np.pad(_n, 3, mode='wrap'), 6, order=3)[18:-18, 18:-18, 18:-18][:96, :96, :96]; _N = (_N / _N.std() * .42).astype(F)
def _cells(k=12, n=132, seed=3):
    r = np.random.default_rng(seed); g = np.stack(np.meshgrid(*[np.arange(k)] * 3, indexing='ij'), -1).reshape(-1, 3); p = (g + r.uniform(.08, .92, g.shape)) / k; ids = r.uniform(size=len(p)); off = np.stack(np.meshgrid(*[[-1, 0, 1]] * 3, indexing='ij'), -1).reshape(-1, 3)
    q = (p[None] + off[:, None]).reshape(-1, 3); ii = np.tile(ids, 27); keep = ((q > -.2) & (q < 1.2)).all(1); t = cKDTree(q[keep]); ii = ii[keep]; s = np.stack(np.meshgrid(*[np.arange(n) / n] * 3, indexing='ij'), -1).reshape(-1, 3); d, i = t.query(s, 2, workers=2)
    return (d[:, 0] * k).reshape(n, n, n).astype(F), ((d[:, 1] - d[:, 0]) * k).reshape(n, n, n).astype(F), ii[i[:, 0]].reshape(n, n, n).astype(F)
_c = os.path.join(os.environ.get('TEMP', '/tmp'), 'riftward-cells.npz')
if not os.path.exists(_c): np.savez(_c + '.%d.npz' % os.getpid(), *_cells()); os.replace(_c + '.%d.npz' % os.getpid(), _c)
_C = [np.load(_c)[f'arr_{i}'] for i in range(3)]
def noise(P, s): return map_coordinates(_N, (P * (6 / s)).T, order=1, mode='grid-wrap')
def fbm(P, s, o=4, g=.5): return sum(noise(P + 1.7 * i, s / 2 ** i) * g ** i for i in range(o))
def ridge(P, s, o=4): return sum((1 - np.abs(noise(P + 3.1 * i, s / 2 ** i)) * 1.6) * .5 ** i for i in range(o)) / 1.9
def cells(P, s, w=(0, 1)): Q = (P * (11 / s)).T; return [map_coordinates(_C[i], Q, order=0 if i == 2 else 1, mode='grid-wrap') for i in w]

# ---- shapes. Each returns a function of points, with a ball around it so far away points can skip it
class Shape:
    def __init__(s, f, c, r): s.f, s.c, s.r = f, np.asarray(c, F), float(r)
    def __call__(s, P): return s.f(P)
def ball(c, r, rot=None):
    c = np.asarray(c, F); r = np.broadcast_to(np.asarray(r, F), 3); M = None if rot is None else turn(*rot)
    def f(P): q = P - c; q = q if M is None else q @ M; k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1); return np.where(k0 > 1e-3, k0 * (k0 - 1) / (k1 + 1e-9), -r.min())
    return Shape(f, c, r.max())
def bone(a, b, ra, rb, flat=1., side=(1, 0, 0)):
    """A limb: from a to b, thick ra and rb. flat < 1 squeezes it along `side`."""
    a, b = np.asarray(a, F), np.asarray(b, F); D = b - a; L2 = float(D @ D) + 1e-9; s = unit(np.asarray(side, F) - D * (np.dot(side, D) / L2))
    def f(P):
        q = P - a; t = np.clip(q @ D / L2, 0, 1); q = q - t[:, None] * D
        if flat != 1: q = q + (q @ s)[:, None] * s * (1 / flat - 1)
        return (np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t)) * min(1, flat)
    return Shape(f, (a + b) / 2, L2 ** .5 / 2 + max(ra, rb))
def curve(pts, n=20):
    p = np.asarray(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(len(p) - 3):
        t = np.linspace(0, 1, n // (len(p) - 3) + 1)[:, None]; a, b, c, d = p[i:i + 4]; o.append((.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))[:-1 if i < len(p) - 4 else None])
    return np.vstack(o).astype(F)
def horn(pts, r0, r1=.0, rings=0, depth=.07, belly=0., flat=1., side=(1, 0, 0), n=20):
    """A tapering tube along a curve: horn, claw, tail, tentacle. rings: how many ridges along it."""
    q = curve(pts, n); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; T = L / L[-1]; sd = unit(side)
    def f(P):
        best = np.full(len(P), 1e9, F); tt = np.zeros(len(P), F)
        for i in range(len(q) - 1):
            D = q[i + 1] - q[i]; w = P - q[i]; h = np.clip(w @ D / (D @ D + 1e-12), 0, 1); w = w - h[:, None] * D
            if flat != 1: w = w + (w @ sd)[:, None] * sd * (1 / flat - 1)
            d = np.linalg.norm(w, axis=1); m = d < best; best[m] = d[m]; tt[m] = (T[i] + (T[i + 1] - T[i]) * h)[m]
        r = r0 + (max(r1, r0 * .12) - r0) * tt ** 1.15 + belly * np.sin(tt * np.pi)
        if rings: r = r * (1 - depth * np.abs(np.sin(tt * rings * np.pi)) ** 6 * (1 - tt * .6))
        return (best - r) * .85 * min(1, flat)
    c = q.mean(0); return Shape(f, c, np.linalg.norm(q - c, axis=1).max() + r0 + belly)
def slab(c, r, seed=0, rot=(0, 0, 0), n=16, p=16., cut=.24):
    """A broken stone: flat faces with worn edges."""
    c = np.asarray(c, F); r = np.asarray(r, F); g = np.random.default_rng(seed); i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i; N = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1) + g.normal(0, .22, (n, 3)); N = (N / np.linalg.norm(N, axis=1)[:, None]).astype(F); o = (1 - g.uniform(0, cut, n)).astype(F); M = turn(*rot)
    def f(P): q = ((P - c) @ M) / r; h = np.maximum(q @ N.T / o, 1e-3); m = h.max(1); l = m * ((h / m[:, None]) ** p).sum(1) ** (1 / p); return (l - 1) * r.min() * .9
    return Shape(f, c, r.max() * 1.15)
def plate(poly, c, rot=(0, 0, 0), thick=.1, bev=.03, bow=0.):
    """A flat piece: an outline (list of x, y) with a thickness, bent by `bow`. rot: angles or a rotation matrix."""
    q = np.asarray(poly, F); c = np.asarray(c, F); M = turn(*rot) if np.ndim(rot) == 1 else np.asarray(rot, F); R = float(np.linalg.norm(q, axis=1).max())
    def f(P):
        p = (P - c) @ M; x, y, z = p[:, 0], p[:, 1], p[:, 2] + bow * (p[:, 0] ** 2 + p[:, 1] ** 2); d = np.full(len(P), 1e9, F); s = np.ones(len(P), F)
        for i in range(len(q)):
            a, b = q[i], q[i - 1]; e = b - a; wx, wy = x - a[0], y - a[1]; t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1); d = np.minimum(d, (wx - e[0] * t) ** 2 + (wy - e[1] * t) ** 2)
            c1 = y >= a[1]; c2 = y < b[1]; c3 = e[0] * wy > e[1] * wx; s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        d2 = s * np.sqrt(d) + bev; dz = np.abs(z) - thick / 2 + bev; return (np.minimum(np.maximum(d2, dz), 0) + np.hypot(np.maximum(d2, 0), np.maximum(dz, 0)) - bev) * .9
    return Shape(f, c, R + thick + abs(bow) * R * R)
def mesh(V, T, k=5, scale=1., rim=.012):
    """A scanned shape: distance to the nearest few points of its skin."""
    e1, e2 = V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]; fn = np.cross(e1, e2); N = np.zeros_like(V); [np.add.at(N, T[:, i], fn) for i in range(3)]; N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12; t = cKDTree(V); c = (V.min(0) + V.max(0)) / 2
    def f(P):
        d, i = t.query(P, k); w = 1 / (d * d + (scale * .004) ** 2); w /= w.sum(1)[:, None]; s = np.einsum('nk,nkj,nkj->n', w, N[i], P[:, None] - V[i]); side = np.abs(s) < d[:, 0] * .5; return np.where(side & (d[:, 0] > scale * rim), d[:, 0], s).astype(F) # beyond an edge such as an ear or a toe: outside
    return Shape(f, c, np.linalg.norm(V - c, axis=1).max())
def grow(s, by): return Shape(lambda P: s.f(P) - by, s.c, s.r + by)
def both(a, b, k=.02): return Shape(lambda P: smax(a.f(P), b.f(P), k), a.c, a.r) # where two shapes overlap
def smax(a, b, k): h = np.clip(.5 - .5 * (b - a) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)

class Clay:
    """add: join (k is how softly); cut: carve away; skin: a layer of thickness t over what is there, inside an outline; paint: change the material only."""
    def __init__(s, size=1., sym=True): s.ops = []; s.u = size; s.sym = sym
    def _op(s, mode, shape, k, m, t=0.): a = np.zeros(4, F); [a.__setitem__(i, v) for i, v in (m or {}).items()]; s.ops.append((mode, shape, k, a, t, m is not None)); return s
    def add(s, shape, k=.08, m=None): return s._op('add', shape, k, m or {})
    def cut(s, shape, k=.05, m=None): return s._op('cut', shape, k, m)
    def skin(s, shape, t, k=.02, m=None): return s._op('skin', shape, k, m or {}, t)
    def paint(s, shape, k=.08, m=None): return s._op('paint', shape, k, m or {})
    def fissure(s, shape, size, width=.07, depth=.05, k=.2, glow=1.): s.ops.append(('crack', shape, k, np.array([size, width, depth, glow], F), 0., True)); return s
    def crust(s, shape, size, t, k=.3, m=None, glow=0., gap=.13):
        """The skin breaks up into thick plates with cracks between them. glow lights the cracks."""
        s.ops.append(('crust', shape, k, np.array([size, t, glow, gap], F), 0., m or {ROCK: 1, TONE: .4})); return s
    def field(s, P, fine=True):
        """Distance and material at points that lie close together."""
        P = np.asarray(P, F)
        if s.sym: P = P * F([1, 1, 1]); P[:, 0] = np.abs(P[:, 0])
        c = (P.min(0) + P.max(0)) / 2; R = float(np.linalg.norm(P - c, axis=1).max()); d = np.full(len(P), 9., F); A = np.zeros((len(P), 4), F); g = np.zeros(len(P), F); carve = np.zeros(len(P), F); far = 9.
        for mode, f, k, a, t, has in s.ops:
            gap = np.linalg.norm(c - f.c) - R - f.r
            if gap > (.25 * s.u + 2 * k if mode == 'add' else k): far = min(far, max(gap, .05 * s.u)) if mode == 'add' else far; continue
            e = f.f(P)
            if mode == 'crack':
                w = sm(k, -k, e); f1, = cells(P + .11 * a[0] * np.stack([noise(P, a[0]), noise(P + 5, a[0]), noise(P + 9, a[0])], 1), a[0], (1,)); l = (1 - sm(0, a[1] * 2, f1)) * w; carve = np.maximum(carve, l * a[2]); g = np.maximum(g, (1 - sm(0, a[1], f1)) * w * a[3]); continue
            if mode == 'crust':
                near = (e < k) & (d < a[1] * 2.5) & (d > -a[1] * 2.5)
                if near.any():
                    q = P[near]; w = sm(k, -k, e[near]); f1, i_ = cells(q + .1 * a[0] * np.stack([noise(q + j, a[0] * .7) for j in (0, 5, 9)], 1), a[0], (1, 2)); up = sm(0, a[3], f1); d[near] -= a[1] * (.3 + .7 * i_) * up ** .7 * w; b = np.zeros(4, F); [b.__setitem__(i, v) for i, v in has.items()]; b = np.tile(b, (len(q), 1)); b[:, TONE] += (i_ - .5) * .35; h = sm(.12, .4, w)[:, None]; A[near] += (b - A[near]) * h; g[near] = np.maximum(g[near], a[2] * (1 - sm(0, a[3] * .55, f1)) * w)
                continue
            if mode == 'skin': e = smax(d - t, e, k * 1.5)
            if mode in ('add', 'skin'): h = np.clip(.5 + .5 * (d - e) / k, 0, 1); d = d + (e - d) * h - k * h * (1 - h); q = np.clip(.5 + 1.6 * (h - .5), 0, 1)[:, None]; A += (a - A) * q
            elif mode == 'cut': h = np.clip(.5 - .5 * (d + e) / k, 0, 1); d = d + (-e - d) * h + k * h * (1 - h); A += (a - A) * h[:, None] if has else 0
            else: h = sm(k, -k, e)[:, None]; A += (a - A) * h
        near = np.abs(d) < .35 * s.u
        if near.any(): d = d.copy(); d[near] -= relief(P[near], A[near], s.u, fine) - carve[near]
        A[:, GLOW] = np.maximum(A[:, GLOW], g); return np.minimum(d, far), A
def relief(P, A, u, fine):
    """Skin, stone and horn up close: height in metres."""
    r, h = A[:, ROCK], A[:, HORN]; hide = np.clip(1 - r - h, 0, 1); o = np.zeros(len(P), F)
    m = r > .02
    if m.any(): p = P[m]; f2, = cells(p, 1.5 * u, (1,)); o[m] += r[m] * u * (.05 * (ridge(p, 1.1 * u, 5 if fine else 2) - .55) - .035 * (1 - sm(0, .09, f2)) + (.012 * fbm(p, .16 * u, 3) if fine else 0))
    m = hide > .02
    if m.any():
        p = P[m]; q = p + .06 * u * np.stack([noise(p, .5 * u), noise(p + 4, .5 * u), noise(p + 8, .5 * u)], 1); x = .018 * u * fbm(p, .9 * u, 2)
        if fine: a, b = cells(q, .55 * u, (0, 1)); f2, = cells(q + 2, .19 * u, (1,)); big = sm(-.2, .5, noise(p + 7, 2.2 * u)); x += u * (.013 * (sm(0, .3, b) - .35 * a) * big + .0045 * sm(0, .35, f2) + .008 * (ridge(p * F([1, 2.2, 1]), .5 * u, 3) - .6))
        o[m] += hide[m] * x
    m = h > .02
    if m.any() and fine: p = P[m]; o[m] += h[m] * u * (.006 * fbm(p, .22 * u, 4) - .012 * (1 - sm(0, .1, cells(p * F([1, .45, 1]), .5 * u, (1,))[0])) * sm(0, .6, noise(p, .9 * u)))
    return o
