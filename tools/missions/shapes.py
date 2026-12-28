"""Small modelling kit for the mission craft (numpy only): lofts, turned parts, rounded boxes, soft contact shadow, GLB writer.
Used by plane.py, train.py, road.py. Units: metres, x right, y up, z forward (as in the game)."""
import json, struct
import numpy as np


def spline(xs, ys, x):
    """Monotone cubic through (xs, ys), so profiles never overshoot."""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float); o = np.argsort(xs); xs, ys = xs[o], ys[o]
    h = np.diff(xs); d = np.diff(ys) / h; m = np.zeros(len(xs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        m[i] = 0 if d[i - 1] * d[i] <= 0 else 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])
    x = np.clip(np.asarray(x, float), xs[0], xs[-1]); k = np.clip(np.searchsorted(xs, x) - 1, 0, len(h) - 1); t = (x - xs[k]) / h[k]
    return (ys[k] * (1 + 2 * t) * (1 - t) ** 2 + m[k] * h[k] * t * (1 - t) ** 2 + ys[k + 1] * t * t * (3 - 2 * t) + m[k + 1] * h[k] * t * t * (t - 1))


class Part:
    """One node of the model: triangles grouped by material."""
    def __init__(self, name): self.name = name; self.g = {}

    def tri(self, mat, p, n, uv, idx):
        self.g.setdefault(mat, []).append((np.asarray(p, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3), np.asarray(uv, float).reshape(-1, 2), np.asarray(idx, int).reshape(-1, 3))); return self

    def grid(self, mat, P, uv=None, ring=False, flip=False, hard=False):
        """Surface through a grid of points [rows, cols, 3]. ring: the last column joins the first (repeat it in P for a texture seam)."""
        P = np.asarray(P, float); S, K = P.shape[:2]
        if uv is None: uv = np.zeros((S, K, 2)) + 0.5
        i, j = np.meshgrid(np.arange(S - 1), np.arange(K - 1), indexing='ij'); a = (i * K + j).ravel(); b = a + 1; c = a + K; d = c + 1
        T = np.concatenate([np.stack([a, b, c], 1), np.stack([b, d, c], 1)]);  T = T[:, ::-1] if flip else T
        q = P.reshape(-1, 3); fn = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); keep = np.linalg.norm(fn, axis=1) > 1e-10; T, fn = T[keep], fn[keep]
        if hard:
            fn /= np.linalg.norm(fn, axis=1)[:, None]; return self.tri(mat, q[T].reshape(-1, 3), np.repeat(fn, 3, 0), np.asarray(uv, float).reshape(-1, 2)[T].reshape(-1, 2), np.arange(len(T) * 3).reshape(-1, 3))
        n = np.zeros_like(q); [np.add.at(n, T[:, k], fn) for k in range(3)]; N = n.reshape(S, K, 3)
        if ring: e = N[:, 0] + N[:, -1]; N[:, 0] = N[:, -1] = e
        for r in (0, -1):  # a row that closes to a point shares one normal
            if np.ptp(P[r], axis=0).max() < 1e-6: N[r] = N[r].sum(0)
        N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12); return self.tri(mat, q, N.reshape(-1, 3), uv, T)

    def fan(self, mat, ring, uv=None, flip=False, uvc=None):
        """Flat cap over a closed outline."""
        r = np.asarray(ring, float); c = r.mean(0); n = np.zeros(3); m = len(r)
        for i in range(m): n += np.cross(r[i] - c, r[(i + 1) % m] - c)
        n /= np.linalg.norm(n) or 1; n = -n if flip else n; p = np.vstack([r, c]); T = np.array([[i, (i + 1) % m, m] for i in range(m)]); T = T[:, ::-1] if flip else T
        U = np.zeros((m + 1, 2)) + 0.5 if uv is None else np.vstack([uv, np.mean(uv, 0) if uvc is None else uvc]); return self.tri(mat, p, np.repeat(n[None], m + 1, 0), U, T)

    def lathe(self, mat, prof, seg=32, at=(0, 0, 0), axis='z', uv=None, flip=False, a0=0.0, a1=2 * np.pi, sy=1.0):
        """Turned part. prof: [(along, radius)]. uv: (u0, u1, v0, v1) box in the sheet, u along the turn."""
        t = np.linspace(a0, a1, seg + 1); pr = np.asarray(prof, float); P = np.zeros((len(pr), seg + 1, 3)); c, s = np.cos(t), np.sin(t) * sy
        for i, (z, r) in enumerate(pr): P[i] = np.stack([c * r, s * r, np.full_like(c, z)], 1) if axis == 'z' else np.stack([c * r, np.full_like(c, z), -s * r], 1) if axis == 'y' else np.stack([np.full_like(c, z), s * r, -c * r], 1)
        P += np.asarray(at, float); U = None
        if uv:
            l = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]); l /= l[-1] or 1; U = np.stack(np.broadcast_arrays(uv[0] + (uv[1] - uv[0]) * np.linspace(0, 1, seg + 1)[None], uv[2] + (uv[3] - uv[2]) * l[:, None]), 2)
        return self.grid(mat, P, U, ring=abs(a1 - a0 - 2 * np.pi) < 1e-6, flip=flip)

    def box(self, mat, at, size, b=0.03, rot=(0, 0, 0), seg=2, uv=(0.5, 0.5), taper=1.0):
        """Rounded box. at: centre. rot: Euler degrees, y x z. taper: how much the top narrows."""
        w, h, d = np.asarray(size, float) / 2; b = min(b, w * 0.99, h * 0.99, d * 0.99); a = np.linspace(0, np.pi / 2, seg + 1); rows = []
        prof = [(-h + b - b * np.cos(q), b - b * np.sin(q)) for q in a] + [(h - b + b * np.sin(q), b - b * np.cos(q)) for q in a]
        for y, ins in prof:
            r = []
            for cx, cz, q0 in ((w - b, d - b, 0), (-w + b, d - b, 1), (-w + b, -d + b, 2), (w - b, -d + b, 3)):
                for q in a: t = q + q0 * np.pi / 2; r.append((cx + (b - ins) * np.cos(t), y, cz + (b - ins) * np.sin(t)))
            r.append(r[0]); rows.append(r)
        P = np.array(rows); k = 1 + (taper - 1) * (P[..., 1:2] + h) / (2 * h); P[..., 0:1] *= k; P[..., 2:3] *= k; M = euler(rot); f = lambda q: q @ M.T + np.asarray(at, float)
        U = lambda n: np.zeros((n, 2)) + uv; self.grid(mat, f(P), U(P.shape[0] * P.shape[1]).reshape(P.shape[0], P.shape[1], 2), ring=True, flip=False)
        self.fan(mat, f(P[-1][:-1]), U(P.shape[1] - 1), flip=True, uvc=uv); return self.fan(mat, f(P[0][:-1]), U(P.shape[1] - 1), uvc=uv)

    def tube(self, mat, pts, r, seg=8, uv=None):
        """Pipe along points."""
        p = np.asarray(pts, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; up = np.array([0, 1.0, 0]) if abs(t[0][1]) < 0.9 else np.array([1.0, 0, 0]); rows = []; a = np.linspace(0, 2 * np.pi, seg + 1)
        for q, d in zip(p, t): x = np.cross(up, d); x /= np.linalg.norm(x); y = np.cross(d, x); rows.append(q + r * (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y))
        return self.grid(mat, np.array(rows), uv, ring=True)

    def move(self, off):
        for l in self.g.values():
            for i, (p, n, uv, t) in enumerate(l): l[i] = (p + np.asarray(off, float), n, uv, t)
        return self

    def mirror(self, name):
        """The same part on the other side."""
        o = Part(name); s = np.array([-1.0, 1, 1])
        for m, l in self.g.items(): o.g[m] = [(p * s, n * s, uv, t[:, ::-1]) for p, n, uv, t in l]
        return o

    def add(self, other):
        for m, l in other.g.items(): self.g.setdefault(m, []).extend(l)
        return self

    def merged(self, mat):
        P, N, U, T, k = [], [], [], [], 0
        for p, n, u, t in self.g[mat]: P.append(p); N.append(n); U.append(u); T.append(t + k); k += len(p)
        return np.vstack(P), np.vstack(N), np.vstack(U), np.vstack(T)


def euler(r):
    x, y, z = np.radians(r); cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def occlusion(parts, reach=3.0, dirs=64, samples=500000, res=420, seed=3, floor=None):
    """How much open sky each vertex sees, from depth pictures of a point cloud taken from many sides. Returns {(part, mat): [n]}."""
    rg = np.random.default_rng(seed); tris = []
    for q in parts:
        for m in q.g: p, _, _, t = q.merged(m); tris.append(p[t])
    T = np.concatenate(tris); A = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); k = rg.choice(len(T), samples, p=A / A.sum()); a, b = rg.random(samples), rg.random(samples); s = a + b > 1; a[s], b[s] = 1 - a[s], 1 - b[s]
    C = T[k, 0] + (T[k, 1] - T[k, 0]) * a[:, None] + (T[k, 2] - T[k, 0]) * b[:, None]; keys = [(i, m) for i, q in enumerate(parts) for m in q.g]; V = [parts[i].merged(m) for i, m in keys]; P = np.vstack([v[0] for v in V]); N = np.vstack([v[1] for v in V]); see = np.zeros(len(P)); tot = np.zeros(len(P)) + 1e-6
    g = (1 + 5 ** 0.5) / 2; lo = C.min(0); size = max(np.ptp(C, axis=0)) * 1.8; cell = size / res; P0 = P + N * cell * 0.9
    for i in range(dirs):
        z = 1 - (2 * i + 1) / dirs; r = (1 - z * z) ** 0.5; d = np.array([np.cos(2 * np.pi * i / g) * r, z, np.sin(2 * np.pi * i / g) * r]); x = np.cross(d, [0.3, 0.9, 0.31]); x /= np.linalg.norm(x); y = np.cross(d, x); mid = C.mean(0)
        def pr(q): e = q - mid; return ((e @ x) / size + 0.5) * res, ((e @ y) / size + 0.5) * res, e @ d
        u, v, w = pr(C); D = np.full(res * res, -1e9); np.maximum.at(D, np.clip(u.astype(int), 0, res - 1) * res + np.clip(v.astype(int), 0, res - 1), w); D = D.reshape(res, res)
        f = N @ d; on = f > 0.02; u, v, w = pr(P0[on]); c = D[np.clip(u.astype(int), 0, res - 1), np.clip(v.astype(int), 0, res - 1)]; gap = c - w; hid = (gap > cell * 1.6) * np.clip(1.25 - gap / reach, 0, 1)
        if floor is not None and d[1] < 0: hid = np.maximum(hid, np.clip(1 - (P0[on][:, 1] - floor) / reach, 0, 1))
        see[on] += f[on] * (1 - hid); tot[on] += f[on]
    ao = np.clip(see / tot, 0, 1); out = {}; k = 0
    for key, v in zip(keys, V): out[key] = ao[k:k + len(v[0])]; k += len(v[0])
    return out


def write(path, parts, pivots={}, ao=None):
    """Binary glTF: one node per part, one primitive per material, contact shadow in the vertex colour."""
    buf = bytearray(); views, acc, nodes, meshes, mats = [], [], [], [], []
    def put(a, target, typ, comp, mm=False):
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}); buf.extend(a.tobytes()); o = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
        if mm: o['min'] = a.min(0).tolist(); o['max'] = a.max(0).tolist()
        if comp in (5121, 5122): o['normalized'] = True
        acc.append(o); return len(acc) - 1
    n = 0
    for i, q in enumerate(parts):
        piv = np.asarray(pivots.get(q.name, (0, 0, 0)), float); prim = []
        for m in q.g:
            p, nn, uv, t = q.merged(m); n += len(t)
            if m not in mats: mats.append(m)
            A = {'POSITION': put((p - piv).astype('<f4'), 34962, 'VEC3', 5126, True), 'NORMAL': put(nn.astype('<f4'), 34962, 'VEC3', 5126), 'TEXCOORD_0': put(uv.astype('<f4'), 34962, 'VEC2', 5126)}
            if ao is not None: c = np.clip(ao[(i, m)], 0, 1); A['COLOR_0'] = put((np.stack([c, c, c, np.ones_like(c)], 1) * 255).astype('u1'), 34962, 'VEC4', 5121)
            prim.append({'attributes': A, 'indices': put(t.astype('<u4').ravel(), 34963, 'SCALAR', 5125), 'material': mats.index(m)})
        meshes.append({'primitives': prim}); nodes.append({'name': q.name, 'mesh': len(meshes) - 1, 'translation': piv.tolist()})
    js = {'asset': {'version': '2.0', 'generator': 'riftward'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m} for m in mats], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    while len(buf) % 4: buf.append(0)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf)); print(path, n, 'triangles', len(buf) // 1024, 'KB', [q.name for q in parts])
