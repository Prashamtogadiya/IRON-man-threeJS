"""Sculpting kit: armour as signed distance fields (metres, y up, z front, x = the wearer's left).
A body form F is blended from simple solids. Each plate is a shell that floats over F, cut out by an outline."""
import numpy as np
f32 = np.float32
A = lambda *v: np.array(v, f32)
length = lambda q: np.sqrt((q * q).sum(-1))
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rot(p, ax=0, ay=0, az=0):
    for i, j, a in ((1, 2, ax), (2, 0, ay), (0, 1, az)):
        if a: c, s = np.cos(a), np.sin(a); q = p.copy(); q[..., i] = c * p[..., i] + s * p[..., j]; q[..., j] = c * p[..., j] - s * p[..., i]; p = q
    return p
def ell(p, c, r, **k): q = rot(p - A(*c), **k); r = A(*r); a = length(q / r); b = length(q / (r * r)); return a * (a - 1) / np.maximum(b, 1e-6)
def ball(p, c, r): return length(p - A(*c)) - r
def cone(p, a, b, ra, rb):
    a, b = A(*a), A(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return length(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
def box(p, c, h, r=.004, **k): q = np.abs(rot(p - A(*c), **k)) - (A(*h) - r); return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cyl(p, c, r, h, axis=1, b=.002):
    q = p - A(*c); o = [i for i in range(3) if i != axis]; d = np.stack([np.hypot(q[..., o[0]], q[..., o[1]]) - r + b, np.abs(q[..., axis]) - h + b], -1); return length(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - b
def ring(p, c, R, r, axis=1): q = p - A(*c); o = [i for i in range(3) if i != axis]; return np.hypot(np.hypot(q[..., o[0]], q[..., o[1]]) - R, q[..., axis]) - r
def sx(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q

def soften(pts, n=2, k=.22):
    p = np.array(pts, f32)
    for _ in range(n): q = np.roll(p, -1, 0); p = np.stack([p + (q - p) * k, p + (q - p) * (1 - k)], 1).reshape(-1, 2)
    return p
def poly(uv, pts):
    """Signed distance to a closed outline, negative inside."""
    d = np.full(uv.shape[:-1], 1e9, f32); s = np.ones_like(d); n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[i - 1]; e = b - a; w = uv - a; t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1); q = w - t[..., None] * e; d = np.minimum(d, (q * q).sum(-1))
        c = np.stack([uv[..., 1] >= a[1], uv[..., 1] < b[1], e[0] * w[..., 1] > e[1] * w[..., 0]]); s = np.where(c.all(0) | (~c).all(0), -s, s)
    return s * np.sqrt(d)
def lines(uv, pl):
    d = np.full(uv.shape[:-1], 1e9, f32)
    for a, b in zip(pl[:-1], pl[1:]): a, b = A(*a), A(*b); e = b - a; t = np.clip(((uv - a) @ e) / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, length(uv - a - t[..., None] * e))
    return d
# ways to flatten a surface for drawing: front (x,y), side (z,y), top (x,z), or unrolled round a limb
front = lambda p: p[..., :2]
side = lambda p: p[..., [2, 1]]
top = lambda p: p[..., [0, 2]]
def wrap(ref, at=0.):
    def f(p): a = np.arctan2(p[..., 0], p[..., 2]) - at; a = np.arctan2(np.sin(a), np.cos(a)); return np.stack([a * ref, p[..., 1]], -1)
    return f

class Plate:
    """outline drawn through `uv`; h height above the form; t thickness; steps = raised or sunk areas [(outline, dh, bevel)];
    cuts = engraved lines [(points, width, depth)]; bolts = [(u, v, r)]; keep = extra limit; solid = a free shape instead of a shell."""
    def __init__(s, name, tint, form=None, pts=None, uv=front, h=.012, t=.009, r=.004, steps=(), cuts=(), bolts=(), keep=None, solid=None, soft=2, k=.12, mirror=False, inv=False, dens=1., gap=0., glow=False, vox=None, bulge=0.):
        s.__dict__.update(locals()); del s.__dict__['s']; s.o = None if pts is None else soften(pts, soft, k); s.st = [(soften(q, 2, .2), dh, bv) for q, dh, bv in steps]
    def field(s, p, detail=False):
        q = sx(p) if s.mirror else p
        if s.solid is not None: d = s.solid(q); uv = s.uv(q); return s.etch(d, uv, q) if detail else d
        F = s.form(q); d = np.maximum(np.abs(F), .03) + .01; m = np.abs(F - s.h) < .034
        if not m.any(): return d
        q = q[m]; f = F[m]; uv = s.uv(q); e = poly(uv, s.o) + s.gap; e = -e if s.inv else e; hh = np.full(f.shape, s.h, f32)
        if s.bulge: hh += s.bulge * step(0, -.05, e)
        for o, dh, bv in s.st: hh += dh * step(bv, -bv, poly(uv, o))
        g = smax(f - hh, -(f - hh + s.t), s.r * .5); g = smax(g, e, s.r)
        if s.keep is not None: g = smax(g, s.keep(q), s.r)
        if detail: g = s.etch(g, uv, q)
        d[m] = g; return d
    def etch(s, d, uv, q):
        for pl, w, dp in s.cuts: d = d + dp * (1 - step(w * .35, w, lines(uv, pl)))
        for u, v, r in s.bolts: a = length(uv - A(u, v)); d = d + .0012 * (1 - step(r, r * 1.25, a)) - .0016 * (1 - step(r * .55, r * .75, a))
        return d
def grad(fn, p, e):
    g = np.stack([fn(p + np.eye(3, dtype=f32)[i] * e) - fn(p - np.eye(3, dtype=f32)[i] * e) for i in range(3)], -1); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
def grid(lo, hi, v): ax = [np.arange(lo[i], hi[i] + v, v, f32) for i in range(3)]; return np.stack(np.meshgrid(*ax, indexing='ij'), -1)
def carve(pl, lo, hi, vox=.0022, tris=26000):
    """Mesh one plate: coarse search for its box, fine marching cubes, then an even simplification."""
    from skimage.measure import marching_cubes; import fast_simplification as fs
    c = grid(lo, hi, .009); d = pl.field(c); w = np.argwhere(d < .008)
    if not len(w): raise SystemExit(f'{pl.name}: empty')
    a, b = c[tuple(w.min(0))] - .012, c[tuple(w.max(0))] + .012; v = pl.vox or vox; g = grid(a, b, v); f = np.concatenate([pl.field(s) for s in np.array_split(g, max(1, g.shape[0] // 24))])
    V, T, _, _ = marching_cubes(f, 0., spacing=(v, v, v)); V = (V + a).astype(f32); T = T[:, ::-1].astype(np.int32) if False else T.astype(np.int32)
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); area = np.linalg.norm(n, axis=1).sum() / 2; mid = V[T].mean(1)
    if (np.einsum('ij,ij->i', n, grad(pl.field, mid, .001))).sum() < 0: T = T[:, ::-1]
    want = int(max(60, area * tris * pl.dens)); V, T = fs.simplify(V, T.astype(np.int32), target_reduction=float(np.clip(1 - want / len(T), 0, .995)), agg=4) if want < len(T) else (V, T)
    V = V.astype(f32); T = T.astype(np.int64)
    if pl.solid is None: # the inside of a shell is never seen
        m = V[T].mean(1); q = sx(m) if pl.mirror else m; n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); out = np.einsum('ij,ij->i', n, grad(lambda x: pl.form(sx(x) if pl.mirror else x), m, .002)); T = T[~((out < -.55) & (pl.form(q) < pl.h - pl.t * .5))]
    for _ in range(2): V = V - grad(pl.field, V, .0008) * np.clip(pl.field(V), -.002, .002)[:, None]
    u, i = np.unique(T, return_inverse=True); V = V[u]; T = i.reshape(-1, 3); return V.astype(f32), T.astype(np.uint32), grad(pl.field, V, .0016).astype(f32)
