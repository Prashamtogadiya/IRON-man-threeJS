"""Shape kit for the models in this folder. Runs inside Blender's Python (see tower.py, hall.py, carrier.py).
Everything is built in game space (x right, y up, z toward the viewer, metres). One mesh holds many materials: each corner carries
its colour, contact shade, picture layer, roughness, metal and glow, so a whole building is one or two draw calls."""
import math, json, os
import numpy as np
import bpy
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'home')
LAYERS = 'asphalt paving concrete brick plaster stone metal grass sand rock snow burnt bark broken slabs leaves rust flags crust granite walnut marble leather cloth tread hull panel deck parquet satin plain'.split()
TILE = dict(asphalt=4, paving=4, concrete=5, plaster=4, stone=3, metal=3, rock=3, bark=1.2, slabs=4, leaves=1, rust=3, flags=3.6, granite=4, walnut=1.5, marble=3.2, leather=.55, cloth=.3, tread=.9, hull=8, panel=4, deck=8, parquet=1.7, satin=1.1, plain=1)
class Mat:
    def __init__(s, layer='plain', col=0xffffff, rough=.6, metal=0., glow=0., turn=0, tile=None): s.L = LAYERS.index(layer); s.c = np.array([(col >> 16) & 255, (col >> 8) & 255, col & 255], float); s.r = rough; s.m = metal; s.g = glow; s.turn = turn; s.t = tile or TILE.get(layer, 4)
    def but(s, **k): n = Mat(); n.__dict__.update(s.__dict__); [setattr(n, a, b) for a, b in k.items()]; return n
    def col(s, c): return s.but(c=np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255], float))
    def on(s, g=.5): return s.but(g=g)  # glow: up to .5 always, above .5 only by night
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rotX(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotZ(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def curve(knots, x):  # smooth line through (x, y) points without overshoot
    X, Y = np.array([k[0] for k in knots], float), np.array([k[1] for k in knots], float); d = np.diff(Y) / np.diff(X); m = np.concatenate([[d[0]], [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d[:-1], d[1:])], [d[-1]]]); x = np.clip(np.asarray(x, float), X[0], X[-1]); i = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(X) - 2); h = X[i + 1] - X[i]; t = (x - X[i]) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * Y[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (3 * t ** 2 - 2 * t ** 3) * Y[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1]
def bez(a, b, c, d, n): t = np.linspace(0, 1, n)[:, None]; a, b, c, d = (np.asarray(v, float) for v in (a, b, c, d)); return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3
# bevelled box: corner order and faces, worked out once
_BP, _BN, _BI = [], [], []
def _boxinit():
    idx = {}
    for ax in range(3):
        for s in (-1, 1):
            for a in (-1, 1):
                for b in (-1, 1): v = [0, 0, 0]; v[ax] = s; v[(ax + 1) % 3] = a; v[(ax + 2) % 3] = b; n = [0, 0, 0]; n[ax] = s; idx[(ax, *v)] = len(_BP); _BP.append(v); _BN.append(n)
    P = np.array(_BP, float) * 1. - .15 * (np.array(_BP) - np.array(_BN))
    def face(q):
        c = P[q].mean(0); n = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]]); q = q if n @ c > 0 else q[::-1]; _BI.extend([[q[0], q[1], q[2]]] + ([[q[0], q[2], q[3]]] if len(q) > 3 else []))
    for ax in range(3):
        for s in (-1, 1): u, v = (ax + 1) % 3, (ax + 2) % 3; f = lambda a, b: (lambda w: idx[(ax, *w)])([s if k == ax else a if k == u else b for k in range(3)]); face([f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)])
    for ax in range(3):  # edges run along ax
        for a in (-1, 1):
            for b in (-1, 1): u, v = (ax + 1) % 3, (ax + 2) % 3; f = lambda k, e: (lambda w: idx[(k, *w)])([e if j == ax else a if j == u else b for j in range(3)]); face([f(u, -1), f(u, 1), f(v, 1), f(v, -1)])
    for a in (-1, 1):
        for b in (-1, 1):
            for c in (-1, 1): face([idx[(k, a, b, c)] for k in range(3)])
_boxinit(); _BP, _BN, _BI = np.array(_BP, float), np.array(_BN, float), np.array(_BI)

class Geo:
    def __init__(s): s.P, s.N, s.U, s.C, s.M, s.I, s.n = [], [], [], [], [], [], 0; s.R, s.T, s.stack, s.solids, s.tris = np.eye(3), np.zeros(3), [], [], []
    def push(s, x=0, y=0, z=0, ry=0, R=None, k=1): s.stack.append((s.R, s.T)); s.T = s.T + s.R @ np.array([x, y, z], float); s.R = s.R @ (R if R is not None else rotY(ry)) * k; return s
    def pop(s): s.R, s.T = s.stack.pop()
    def __enter__(s): return s
    def __exit__(s, *a): s.pop()
    def add(s, P, N, I, m, U=None, tint=None):
        P, N, I = np.asarray(P, float), np.asarray(N, float), np.asarray(I, int).reshape(-1, 3)
        if U is None: a = np.abs(N); k = np.argmax(a + np.array([.001, .002, 0]), 1); U = np.where((k == 0)[:, None], np.stack([P[:, 2] * -np.sign(N[:, 0]), -P[:, 1]], 1), np.where((k == 1)[:, None], P[:, [0, 2]], np.stack([P[:, 0] * np.sign(N[:, 2] + 1e-9), -P[:, 1]], 1)))
        U = np.asarray(U, float) / m.t; U = U[:, ::-1] if m.turn else U; c = np.repeat(m.c[None], len(P), 0) if tint is None else m.c[None] * np.asarray(tint, float).reshape(len(P), -1); flip = np.linalg.det(s.R) < 0
        s.P.append(P @ s.R.T + s.T); s.N.append(unit(N @ s.R.T)); s.U.append(U); s.C.append(np.clip(c, 0, 255)); s.M.append(np.repeat(np.array([[m.L, m.r * 255, m.m * 255, m.g * 255]]), len(P), 0)); s.I.append((I[:, ::-1] if flip else I) + s.n); s.n += len(P)
    def solid(s, x, y, z, sx, sy, sz, R=None):
        R = s.R @ (R if R is not None else np.eye(3)); k = np.cbrt(abs(np.linalg.det(R))); q = Matrix((R / k).tolist()).to_quaternion(); p = s.R @ np.array([x, y, z], float) + s.T; s.solids.append([round(float(v), 3) for v in (*p, sx * k / 2, sy * k / 2, sz * k / 2)] + [round(v, 4) for v in (q.x, q.y, q.z, q.w)])
    def tri(s, P, I): s.tris.append([[round(float(v), 2) for v in (np.asarray(P, float) @ s.R.T + s.T).ravel()], [int(i) for i in np.asarray(I).ravel()]])
    def box(s, x, y, z, sx, sy, sz, m, b=.02, ry=0, R=None, solid=False):
        h = np.array([sx, sy, sz], float) / 2; b = min(b, h.min() * .8); R = R if R is not None else rotY(ry) if ry else None; P = _BP * h - (_BP - _BN) * b; N = _BN; P0 = P
        if solid: s.solid(x, y, z, sx, sy, sz, R)
        a = np.argmax(np.abs(N), 1); o = np.array([x, y, z]); Q = P + o * .37 if R is not None else P + o; U = np.where((a == 0)[:, None], np.stack([Q[:, 2] * -N[:, 0], -Q[:, 1]], 1), np.where((a == 1)[:, None], Q[:, [0, 2]], np.stack([Q[:, 0] * np.where(N[:, 2] == 0, 1, N[:, 2]), -Q[:, 1]], 1)))
        if R is not None: P, N = P @ R.T, N @ R.T
        s.add(P + o, N, _BI, m, U)
    def grid(s, G, m, U=None, flip=False, N=None, close=False, tint=None):  # G[i][j]: points; smooth shading
        G = np.asarray(G, float); a, b = G.shape[:2]
        if N is None: du = np.gradient(G, axis=0) if a > 1 else np.zeros_like(G); dv = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) if close else np.gradient(G, axis=1); N = np.cross(dv, du); N = unit(N) * (-1 if flip else 1)
        if close: G = np.concatenate([G, G[:, :1]], 1); N = np.concatenate([N, N[:, :1]], 1); b += 1
        if U is None: d1 = np.concatenate([np.zeros((1, b)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0); d2 = np.concatenate([np.zeros((a, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1); U = np.stack([np.repeat(d2.mean(0, keepdims=True), a, 0), -np.repeat(d1.mean(1, keepdims=True), b, 1)], -1)
        i = np.arange((a - 1) * b).reshape(a - 1, b)[:, :-1].ravel(); I = np.concatenate([np.stack([i, i + 1, i + b], 1), np.stack([i + 1, i + b + 1, i + b], 1)]); I = I[:, ::-1] if flip else I
        s.add(G.reshape(-1, 3), N.reshape(-1, 3), I, m, np.asarray(U).reshape(-1, 2), None if tint is None else np.asarray(tint).reshape(a * b if not close or np.size(tint) == a * b else -1, -1))
    def facet(s, P, I, m, U=None):  # flat shading, one normal a face
        P = np.asarray(P, float); I = np.asarray(I, int).reshape(-1, 3); Q = P[I.ravel()]; n = unit(np.cross(Q[1::3] - Q[::3], Q[2::3] - Q[::3])); s.add(Q, np.repeat(n, 3, 0), np.arange(len(Q)), m, None if U is None else np.asarray(U)[I.ravel()])
    def prism(s, poly, h, m, b=.02, R=None, at=(0, 0, 0), side=None, sharp=.5):  # outline in x, y pulled h along z (both ways half)
        A = np.asarray(poly, float); n = len(A); area = .5 * np.sum(A[:, 0] * np.roll(A[:, 1], -1) - np.roll(A[:, 0], -1) * A[:, 1]); A = A if area > 0 else A[::-1]; e = unit(np.roll(A, -1, 0) - A); en = np.stack([e[:, 1], -e[:, 0]], 1); pn = np.roll(en, 1, 0); mit = en + pn; mit = mit / np.maximum(np.sum(mit * en, 1), .35)[:, None]; In = A - mit * b; T = [t for t in tessellate_polygon([[Vector((*p, 0)) for p in In]])]; T = np.array(T); a2 = (In[T[:, 1]] - In[T[:, 0]]); b2 = (In[T[:, 2]] - In[T[:, 0]]); w = a2[:, 0] * b2[:, 1] - a2[:, 1] * b2[:, 0]; T[w < 0] = T[w < 0][:, ::-1]
        Rm = R if R is not None else np.eye(3); o = np.array(at, float); hz = h / 2; put = lambda P, N, I, mm, U=None: s.add(np.asarray(P) @ Rm.T + o, np.asarray(N) @ Rm.T, I, mm, U)
        for k in (1, -1): put(np.column_stack([In, np.full(n, hz * k)]), np.repeat([[0, 0, k]], n, 0), T if k > 0 else T[:, ::-1], m, np.column_stack([In[:, 0] * k, -In[:, 1]]))
        P, N, I, U = [], [], [], []; per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(A, -1, 0) - A, axis=1))])
        for i in range(n):
            j = (i + 1) % n; na, nb = en[i], en[i]
            if en[i] @ pn[i] > sharp: na = unit(en[i] + pn[i])
            if en[i] @ en[j] > sharp: nb = unit(en[i] + en[j])
            q = len(P); ring = [(In, hz, 1), (A, hz - b, 0), (A, -hz + b, 0), (In, -hz, -1)]
            for A2, z, c in ring:
                for t, nn in ((i, na), (j, nb)): P.append([*A2[t], z]); N.append([nn[0], nn[1], 0] if not c else [0, 0, c]); U.append([per[i] if t == i else per[i + 1], -z])
            for r in range(3): a, bb, c, d = q + r * 2, q + r * 2 + 1, q + r * 2 + 2, q + r * 2 + 3; I += [[a, c, bb], [bb, c, d]]
        put(P, N, I, side or m, U)
    def lathe(s, prof, m, n=24, at=(0, 0, 0), R=None, sharp=.6, arc=(0, 2 * math.pi), sq=None):  # prof: (radius, height), going up on the outside
        pr = np.asarray(prof, float); d = unit(np.diff(pr, axis=0)); sn = np.stack([d[:, 1], -d[:, 0]], 1); a = np.linspace(arc[0], arc[1], n + 1); ca, sa = np.cos(a), np.sin(a); Rm = R if R is not None else np.eye(3); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]); rm = pr[:, 0].max()
        P, N, U, I = [], [], [], []
        for i in range(len(pr) - 1):
            na = unit(sn[i] + sn[i - 1]) if i and sn[i] @ sn[i - 1] > sharp else sn[i]; nb = unit(sn[i] + sn[i + 1]) if i + 2 < len(pr) and sn[i] @ sn[i + 1] > sharp else sn[i]; q = len(P)
            for (r, y), nn, l in ((pr[i], na, L[i]), (pr[i + 1], nb, L[i + 1])):
                flat = abs(nn[1]) > .9
                for k in range(n + 1): P.append([r * ca[k], y, r * sa[k]]); N.append([nn[0] * ca[k], nn[1], nn[0] * sa[k]]); U.append([r * ca[k], r * sa[k]] if flat else [a[k] * rm, -l])
            for k in range(n):
                A, B, C, D = q + k, q + k + 1, q + n + 1 + k, q + n + 2 + k
                if pr[i][0] > 1e-6: I.append([A, C, B])
                if pr[i + 1][0] > 1e-6: I.append([B, C, D])
        s.add(np.asarray(P) @ Rm.T + np.array(at, float), np.asarray(N) @ Rm.T, I, m, U)
    def cyl(s, x, y, z, r, h, m, n=20, b=.02, r2=None, R=None): b = min(b, r * .6, h * .4); r2 = r if r2 is None else r2; s.lathe([(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], m, n, (x, y, z), R, .8)
    def tube(s, pts, r, m, n=8, closed=False, cap=True, prof=None):  # round (or shaped) bar along a line
        A = np.asarray(pts, float); k = len(A); t = unit(np.roll(A, -1, 0) - np.roll(A, 1, 0)) if closed else unit(np.gradient(A, axis=0)); r = np.broadcast_to(np.asarray(r, float), (k,)); up = np.array([0, 1., 0]) if abs(t[0][1]) < .9 else np.array([1., 0, 0]); u = unit(np.cross(up, t[0])); F = []
        for i in range(k): u = unit(u - t[i] * (u @ t[i])); F.append((u, np.cross(t[i], u)))
        a = np.linspace(0, 2 * math.pi, n + 1); c = np.stack([np.cos(a), np.sin(a)], 1) if prof is None else np.asarray(list(prof) + [prof[0]], float); G = np.stack([A[i] + r[i] * (c[:, :1] * F[i][0] + c[:, 1:] * F[i][1]) for i in range(k)]); Nn = np.stack([unit(c[:, :1] * F[i][0] + c[:, 1:] * F[i][1]) for i in range(k)])
        if closed: G = np.concatenate([G, G[:1]]); Nn = np.concatenate([Nn, Nn[:1]])
        s.grid(G, m, N=Nn, flip=False)
        if cap and not closed:
            for e, sg in ((0, -1), (k - 1, 1)): P = np.concatenate([[A[e]], G[e][:-1]]); q = len(P) - 1; s.add(P, np.repeat([t[e] * sg], len(P), 0), [[0, 1 + (j if sg > 0 else (j + 1) % q), 1 + ((j + 1) % q if sg > 0 else j)] for j in range(q)], m)
    def rail(s, pts, m, h=1.05, bars=2, r=.022, post=1.6, top=.03, foot=0):  # ship's or roof railing
        A = np.asarray(pts, float); up = np.array([0, 1, 0]); s.tube(A + up * h, top, m, 6)
        for k in range(1, bars + 1): s.tube(A + up * h * k / (bars + 1), r * .6, m, 4, cap=False)
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]); q = max(2, int(L[-1] / post) + 1)
        for l in np.linspace(0, L[-1], q): p = np.array([np.interp(l, L, A[:, j]) for j in range(3)]); s.tube([p, p + up * h], r, m, 5, cap=False)
    def text(s, t, size, depth, m, R=None, at=(0, 0, 0), b=.01, bold=True, space=1.):
        c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = depth / 2; c.bevel_depth = b; c.bevel_resolution = 1; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = space; c.resolution_u = 4; c.offset = size * .022 if bold else 0; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); s.obj(o, m, R=R if R is not None else np.eye(3), at=at, game=True); bpy.data.objects.remove(o)
    def obj(s, o, m, R=None, at=(0, 0, 0), game=False, pick=None):  # a Blender object with its modifiers; Blender's z becomes our y. pick(material index) -> Mat
        dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); nl = len(me.loops); mw = np.array(o.matrix_world); co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]; vi = np.zeros(nl, int); me.loops.foreach_get('vertex_index', vi); nn = np.zeros(nl * 3); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3) @ np.linalg.inv(mw[:3, :3]); T = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', T); T = T.reshape(-1, 3); mi = np.zeros(len(T), int); me.loop_triangles.foreach_get('material_index', mi)
        P = co[vi]; uv = me.uv_layers.active; U = None
        if uv is not None and getattr(m, 'uv', False): U = np.zeros(nl * 2); uv.data.foreach_get('uv', U); U = U.reshape(-1, 2) * m.t
        if not game: X = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]]); P, nn = P @ X.T, nn @ X.T
        Rm = R if R is not None else np.eye(3); o3 = np.array(at, float); e.to_mesh_clear()
        for k in np.unique(mi): t = T[mi == k]; w, inv = np.unique(t.ravel(), return_inverse=True); s.add(P[w] @ Rm.T + o3, nn[w] @ Rm.T, inv.reshape(-1, 3), pick(k) if pick else m, None if U is None else U[w])
    def arrays(s):
        if s.n == 0: return None
        s.right()
        P, N, U, C, M, I = np.concatenate(s.P), np.concatenate(s.N), np.concatenate(s.U), np.concatenate(s.C), np.concatenate(s.M), np.concatenate(s.I); return P, N, U, C, M, I
    def right(s):  # every triangle faces the way its corners point
        for k, (P, N, I) in enumerate(zip(s.P, s.N, s.I)):
            o = I.min() if len(I) else 0; J = I - o; f = np.sum(np.cross(P[J[:, 1]] - P[J[:, 0]], P[J[:, 2]] - P[J[:, 0]]) * N[J].sum(1), 1) < 0
            if f.any(): I = I.copy(); I[f] = I[f][:, ::-1]; s.I[k] = I
    def join(s, o): s.stack.append((s.R, s.T)); s.R, s.T = np.eye(3), np.zeros(3); [(s.P.append(p), s.N.append(n), s.U.append(u), s.C.append(c), s.M.append(m), s.I.append(i + s.n)) for p, n, u, c, m, i in zip(o.P, o.N, o.U, o.C, o.M, o.I)]; s.n += o.n; s.solids += o.solids; s.tris += o.tris; s.pop()

_G = np.random.default_rng(3)
def _dirs(n): i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.39996; return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
def shade(P, N, tris, dist=5., n=28, floor=.12, power=1., ground=None):
    """Contact shade: how much of the sky above each corner is open within `dist`."""
    V, T = tris; bvh = BVHTree.FromPolygons(V.tolist(), T.tolist(), all_triangles=True); D = _dirs(n); key = np.round(np.concatenate([P * 200, N * 20], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); out = np.zeros(len(first)); cast = bvh.ray_cast
    for k, i in enumerate(first):
        nn = N[i]; a = np.array([1., 0, 0]) if abs(nn[0]) < .7 else np.array([0, 1., 0]); t = unit(np.cross(nn, a)); b = np.cross(nn, t); w = D @ np.stack([t, b, nn]); o = Vector(P[i] + nn * .015); h = 0.
        for d in w.tolist():
            r = cast(o, d, dist)[3]
            if r is not None: h += (1 - r / dist) ** .6
            elif ground is not None and d[1] < -.02 and (o.y - ground) / -d[1] < dist: h += (1 - (o.y - ground) / -d[1] / dist) ** .6
        out[k] = 1 - h / n
    return (floor + (1 - floor) * np.clip(out, 0, 1) ** power)[inv.ravel()]
def pack(name, parts, extra=None):
    """parts: { mesh name: (P, N, U, C, M, I, shade or None, second uv or None) }. Positions 16 bit in the mesh's own box."""
    J, blob = dict(extra or {}), bytearray(); J['meshes'] = {}
    for k, (P, N, U, C, M, I, ao, U2) in parts.items():
        ao = np.ones(len(P)) if ao is None else ao; lo, hi = P.min(0), P.max(0); sz = np.maximum(hi - lo, 1e-3); q = np.round((P - lo) / sz * 65535).astype(np.uint16); n8 = np.round(N * 127).astype(np.int8); c8 = np.round(np.column_stack([C, ao * 255])).clip(0, 255).astype(np.uint8); m8 = np.round(M).clip(0, 255).astype(np.uint8); u = U.astype(np.float32); cols = [q.astype(np.int64), n8.astype(np.int64), c8.astype(np.int64), m8.astype(np.int64), np.round(u * 2048).astype(np.int64)] + ([np.round(U2 * 65535).astype(np.int64)] if U2 is not None else [])
        _, first, inv = np.unique(np.concatenate(cols, 1), axis=0, return_index=True, return_inverse=True); I2 = inv.ravel()[I]; good = (I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2]); I2 = I2[good]
        order = np.full(len(first), -1, int); seen, f = np.unique(I2.ravel(), return_index=True); order[seen[np.argsort(f)]] = np.arange(len(seen)); src = np.empty(len(seen), int); src[order[seen]] = first[seen]; I2 = order[I2]; n = len(seen); wide = n > 65535
        def put(a):
            while len(blob) % 4: blob.append(0)
            o = len(blob); blob.extend(a.tobytes()); return o
        J['meshes'][k] = dict(n=n, i=int(I2.size), lo=[round(float(v), 4) for v in lo], sz=[round(float(v), 4) for v in sz], p=put(np.column_stack([q[src], np.zeros(n, np.uint16)])), nr=put(np.column_stack([n8[src], np.zeros(n, np.int8)])), uv=put(u[src]), c=put(c8[src]), m=put(m8[src]), id=put(I2.astype(np.uint32 if wide else np.uint16)), wide=int(wide), **({'u2': put(np.round(U2[src] * 65535).astype(np.uint16))} if U2 is not None else {}))
        print(f'{name}.{k}: {n} points, {I2.size // 3} triangles')
    os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{name}.bin', 'wb').write(blob); json.dump(J, open(f'{OUT}/{name}.json', 'w'), separators=(',', ':')); print(f'{name}: {len(blob) / 1e6:.2f} MB')
def soup(*geos):  # every triangle of some meshes, for the shade
    V, T, o = [], [], 0
    for g in geos:
        a = g.arrays()
        if a is None: continue
        V.append(a[0]); T.append(a[5] + o); o += len(a[0])
    return np.concatenate(V), np.concatenate(T)
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def look(name, geos, cams, size=(960, 540), sun=(.5, .8, .55), dirs=OUT):
    """Quick pictures while modelling: python in Blender draws the parts with their colours."""
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'VERTEX'; sc.display.shading.show_cavity = True; sc.display.shading.show_shadows = True; sc.render.resolution_x, sc.render.resolution_y = size; X = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); obs = []
    for g in geos:
        a = g.arrays()
        if a is None: continue
        me = bpy.data.meshes.new('g'); me.from_pydata((a[0] @ X.T).tolist(), [], a[5].tolist()); l = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); l.data.foreach_set('color', np.column_stack([(a[3] / 255) ** 2.2, np.ones(len(a[0]))]).astype(np.float32).ravel()); o = bpy.data.objects.new('g', me); sc.collection.objects.link(o); obs.append(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_end = 3000
    for i, (p, t, fov) in enumerate(cams):
        p, t = X @ np.array(p, float), X @ np.array(t, float); cam.location = p; cam.rotation_euler = Vector(t - p).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov); sc.render.filepath = f'{dirs}/{name}{i}.png'; bpy.ops.render.render(write_still=True)
    for o in obs + [cam]: bpy.data.objects.remove(o)
