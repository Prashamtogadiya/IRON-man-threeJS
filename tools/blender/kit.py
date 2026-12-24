"""Sheet-metal kit for Blender. Metres, y up, z front, x = the wearer's left.
A plate is an outline drawn on an unrolled surface, laid over a smooth body form, then given height, steps, folds, a rounded edge and a wall.
Every shape can be built twice: light for the game, and fine (with grooves and screws) for baking."""
import os, sys
import numpy as np
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from sculpt import poly, smin, smax, step, ell, cone, ball, box, rot, sx
from mathutils.geometry import delaunay_2d_cdt
A = lambda *v: np.array(v, float)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
PI = np.pi

# ---------------------------------------------------------------- ways to unroll a surface: (u, v) to a ray that looks for the form
class Flat:
    """Seen along `d`; u runs along `x`."""
    def __init__(s, d, x=(1, 0, 0), o=(0, 0, 0)): s.d = unit(A(*d)); s.x = unit(A(*x) - s.d * (A(*x) @ s.d)); s.y = np.cross(s.x, s.d); s.o = A(*o)
    def ray(s, uv): return s.o + uv[:, :1] * s.x + uv[:, 1:2] * s.y - s.d * .75, np.broadcast_to(s.d, (len(uv), 3)).copy()
class Roll:
    """Wrapped round an upright (axis 'y') or sideways (axis 'x') oval. u is the length along the oval, measured from `at` (radians, 0 = front)."""
    def __init__(s, a, b, c=(0, 0), at=0., back=False, axis='y'):
        s.a, s.b, s.c, s.axis, s.sg = a, b, c, axis, -1. if back else 1.; t = np.linspace(-2 * PI, 2 * PI, 4001); d = np.hypot(a * np.cos(t), b * np.sin(t)); L = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2 * np.diff(t))]); L -= np.interp(at, t, L); s.t, s.L = t, L
    def ray(s, uv):
        t = np.interp(uv[:, 0 if s.axis == 'y' else 1] * s.sg, s.L, s.t); sn, cs = np.sin(t), np.cos(t); n = unit(np.stack([sn / s.a, cs / s.b], -1)); p = np.stack([s.c[0] + s.a * sn, s.c[1] + s.b * cs], -1) + n * .16
        if s.axis == 'y': return np.stack([p[:, 0], uv[:, 1], p[:, 1]], -1), np.stack([-n[:, 0], 0 * sn, -n[:, 1]], -1)
        return np.stack([uv[:, 0], p[:, 0], p[:, 1]], -1), np.stack([0 * sn, -n[:, 0], -n[:, 1]], -1) # sideways: the first oval axis is up; u is x, v climbs from the front over the top
FRONT, BACK, SIDE, TOP = Flat((0, 0, -1)), Flat((0, 0, 1), (1, 0, 0)), Flat((-1, 0, 0), (0, 0, 1)), Flat((0, -1, 0), (1, 0, 0))
BACK.y = A(0, 1, 0); SIDE.y = A(0, 1, 0); TOP.y = A(0, 0, 1) # v is always up (or forward, seen from the top)

def trace(form, o, d, t=None, n=84):
    """Walk along the rays to the form. A ray that passes by lands on the nearest spot, so a plate folds round the rim."""
    t = np.zeros(len(o)) if t is None else t.copy(); best = np.full(len(o), 9.); bt = t.copy()
    for _ in range(n): f = form(o + d * t[:, None]); m = np.abs(f) < best; best[m] = np.abs(f[m]); bt[m] = t[m]; t += np.clip(f, -.02, .03) * .72
    X = o + d * t[:, None]; miss = ~(np.abs(form(X)) < .0012)
    if miss.any():
        P = o[miss] + d[miss] * bt[miss][:, None]
        for _ in range(12): P = P - np.clip(form(P), -.03, .03)[:, None] * grad(form, P) * .8
        X[miss] = P
    return X, bt, miss
def grad(form, p, e=.0007): return unit(np.stack([form(p + np.eye(3)[i] * e) - form(p - np.eye(3)[i] * e) for i in range(3)], -1))
class Skin:
    """A form seen through an unrolling: positions, normals and stretch at any (u, v)."""
    def __init__(s, form, proj): s.f, s.p = form, proj
    def at(s, uv):
        o, d = s.p.ray(uv); X, t, miss = trace(s.f, o, d); e = 4e-4; J = []
        for i in range(2):
            w = np.zeros(2); w[i] = e; q = []
            for sg in (1, -1): oo, dd = s.p.ray(uv + w * sg); q.append(trace(s.f, oo, dd, t - .004, 16)[0])
            J.append((q[0] - q[1]) / (2 * e))
        return X, grad(s.f, X), J[0], J[1], miss

# ---------------------------------------------------------------- outlines
def fillet(P, r, n, closed=True):
    """Round every corner. A point may carry its own radius as a third number."""
    P = [tuple(p) for p in P]; out = []; N = len(P)
    for i, p in enumerate(P):
        q = A(*p[:2]); rr = p[2] if len(p) > 2 else r
        if not closed and i in (0, N - 1) or rr <= 0: out.append(q[None]); continue
        a, b = A(*P[i - 1][:2]) - q, A(*P[(i + 1) % N][:2]) - q; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; c = np.clip(a @ b, -1, 1); half = np.arccos(c) / 2
        if half > PI / 2 - .04: out.append(q[None]); continue
        cut = min(rr / np.tan(half), .46 * min(la, lb)); R = cut * np.tan(half); m = q + unit(a + b) * (R / np.sin(half)); p0, p1 = q + a * cut, q + b * cut; a0, a1 = np.arctan2(*(p0 - m)[::-1]), np.arctan2(*(p1 - m)[::-1]); da = (a1 - a0 + PI) % (2 * PI) - PI; k = max(2, int(np.ceil(abs(da) / (PI / 2) * n)) + 1); th = a0 + np.linspace(0, 1, k) * da; out.append(m + R * np.stack([np.cos(th), np.sin(th)], -1))
    return np.concatenate(out)
def even(P, gap, closed=True):
    Q = []; n = len(P)
    for i in range(n if closed else n - 1):
        a, b = P[i], P[(i + 1) % n]; k = max(1, int(np.ceil(np.linalg.norm(b - a) / gap - .05))); Q.append(a + (b - a) * (np.arange(k) / k)[:, None])
    if not closed: Q.append(P[-1:])
    Q = np.concatenate(Q); keep = np.ones(len(Q), bool); keep[1:] = np.linalg.norm(np.diff(Q, axis=0), axis=1) > 2e-5; return Q[keep]
def outward(P, closed):
    """Outward normals (with corner stretch) of an outline; an open one ends on the middle line u = 0, where it meets its mirror image."""
    if closed: a, b = P - np.roll(P, 1, 0), np.roll(P, -1, 0) - P
    else: M = P * A(-1, 1); E = np.concatenate([M[1:2], P, M[-2:-1]]); a, b = E[1:-1] - E[:-2], E[2:] - E[1:-1]
    a, b = unit(a), unit(b); na, nb = np.stack([a[:, 1], -a[:, 0]], -1), np.stack([b[:, 1], -b[:, 0]], -1); n = unit(na + nb); n = n / np.clip((n * na).sum(-1, keepdims=True), .45, 1)
    full = P if closed else np.concatenate([P, P[::-1] * A(-1, 1)]); x, y = full[:, 0], full[:, 1]; area = (x * np.roll(y, -1) - np.roll(x, -1) * y).sum(); return n if area > 0 else -n
def lines(uv, pl):
    d = np.full(len(uv), 1e9)
    for a, b in zip(pl[:-1], pl[1:]): a, b = A(*a[:2]), A(*b[:2]); e = b - a; t = np.clip(((uv - a) @ e) / max(e @ e, 1e-12), 0, 1); d = np.minimum(d, np.linalg.norm(uv - a - t[:, None] * e, axis=-1))
    return d

class Mesh:
    """V positions, N normals, U flat layout (metres), T triangles."""
    def __init__(s, V, N, U, T): s.V, s.N, s.U, s.T = np.asarray(V, float), unit(np.asarray(N, float)), np.asarray(U, float), np.asarray(T, int).reshape(-1, 3)
    def turn(s):
        """Make every triangle face the way its normals do."""
        c = np.cross(s.V[s.T[:, 1]] - s.V[s.T[:, 0]], s.V[s.T[:, 2]] - s.V[s.T[:, 0]]); f = (c * s.N[s.T].sum(1)).sum(-1) < 0; s.T[f] = s.T[f][:, ::-1]; s.T = s.T[np.linalg.norm(c, axis=1) > 1e-12]; return s
    def moved(s, M, o=(0, 0, 0)): M = np.asarray(M, float); return Mesh(s.V @ M.T + A(*o), s.N @ M.T, s.U, s.T.copy()).turn()
def join(L):
    V, N, U, T, k, x = [], [], [], [], 0, 0.
    for m in L: u = m.U - m.U.min(0) + A(x, 0); x = u[:, 0].max() + .004; V.append(m.V); N.append(m.N); U.append(u); T.append(m.T + k); k += len(m.V)
    return Mesh(np.concatenate(V), np.concatenate(N), np.concatenate(U), np.concatenate(T))

PLATES = []
class Part:
    """name, paint, joint. pair: also exists mirrored on the other side. half: drawn as one half that meets its mirror image in the middle."""
    def __init__(s, joint, name, tint, make, pair=False, half=False, sharp=1.): s.joint, s.name, s.tint, s.make, s.pair, s.half, s.sharp = joint, name, tint, make, pair, half, sharp; PLATES.append(s)

def plate(joint, name, tint, form, proj, pts, h=.013, t=.009, b=.0026, r=.006, steps=(), folds=(), cuts=(), bolts=(), slots=(), tilt=0., crown=0., pair=False, half=False, sharp=1., grid=.013, seam=0., shape=None, lined=False):
    """h height above the form, t wall depth, b edge radius, r corner radius.
    steps: [(outline, height, bevel)] raised or sunk areas. folds: [(line, width, height)] creases like those pressed into a car door.
    cuts: [(line, width, depth)] fine grooves. bolts: [(u, v, radius)]. slots: [(u, v, length, width, angle)] vents. tilt: lifts the lower edge so that rows overlap. seam: a fine groove this far in from the edge. lined: it also has an inner side, for plates that open."""
    if hasattr(proj, 'fit'): # drawn for a limb of another size
        kx, ky = proj.fit; F = lambda P: [(p[0] * kx, p[1] * ky, *p[2:]) for p in P]; pts, bolts, slots = F(pts), F(bolts), F(slots); steps, folds, cuts = [[(F(q), *r_) for q, *r_ in G] for G in (steps, folds, cuts)]
    closed = not half; skin = Skin(form, proj); mid = np.mean([p[1] for p in pts])
    def make(fine):
        k = 9 if fine else 3; gap = .003 if fine else .017; O = even(fillet(pts, r, k, closed), gap, closed); n2 = outward(O, closed); full = O if closed else np.concatenate([O, O[::-1] * A(-1, 1)])
        S = [(fillet(q, max(.004, r * .7), k), dh, bv) for q, dh, bv in steps]; W = lambda uv: uv if closed else np.stack([np.abs(uv[:, 0]), uv[:, 1]], -1)
        def height(uv, detail=fine):
            uv = W(uv); z = h - tilt * (uv[:, 1] - mid)
            if crown or (seam and detail): e = -poly(uv.astype(np.float32), full).astype(float)
            if crown: z = z + crown * step(0, .03, e)
            for q, dh, bv in S: z = z + dh * step(-bv * .5, bv * .5, -poly(uv.astype(np.float32), q).astype(float))
            for ln, w, dh in folds: x = np.clip(1 - lines(uv, ln) / w, 0, 1); z = z + dh * x * (1 + .35 * (1 - x))
            if shape: z = z + shape(uv)
            if detail:
                for ln, w, dp in cuts: z = z - dp * (1 - step(w * .3, w * .62, lines(uv, ln)))
                if seam: z = z - .0009 * (1 - step(.0004, .0009, np.abs(e - seam)))
                for u, v, L, w, a in slots: q = uv - A(u, v); c, s_ = np.cos(a), np.sin(a); x, y = q[:, 0] * c + q[:, 1] * s_, q[:, 1] * c - q[:, 0] * s_; e2 = np.hypot(np.maximum(np.abs(x) - L / 2 + w / 2, 0), y) - w / 2; z = z - .0042 * step(.0004, -.0006, e2)
                for u, v, q in bolts: d = np.hypot(uv[:, 0] - u, uv[:, 1] - v); z = z - .0011 * (1 - step(q * 1.12, q * 1.3, d)) + .0013 * (1 - step(q * .86, q * 1., d)) - .0016 * (1 - step(q * .42, q * .54, d))
            return z
        def lay(uv, flat=False):
            X, n, Ju, Jv, miss = skin.at(uv)
            if miss.mean() > .3: print(f'  {joint}/{name}: {miss.sum()} of {len(uv)} points miss the body, e.g. {uv[miss][0].round(3)}')
            z = height(uv); e = 2.5e-4; hu, hv = [(height(uv + d) - height(uv - d)) / (2 * e) for d in (A(e, 0), A(0, e))]; Ju, Jv = Ju - n * (Ju * n).sum(-1, keepdims=True), Jv - n * (Jv * n).sum(-1, keepdims=True)
            E, F, G = (Ju * Ju).sum(-1), (Ju * Jv).sum(-1), (Jv * Jv).sum(-1); D = np.maximum(E * G - F * F, 1e-9); gu, gv = (G * hu - F * hv) / D, (E * hv - F * hu) / D; N = unit(n - Ju * gu[:, None] - Jv * gv[:, None]); return X, n, N, z, Ju, Jv
        # rounded edge and wall, as rings that follow the outline
        ds = [0, .12, .35, .65, 1.] if fine else [0, .3, 1.]; nR = len(O); V, NN, U = [], [], []
        X, n, N, z, Ju, Jv = lay(O - n2 * b); o3 = unit(Ju * n2[:, :1] + Jv * n2[:, 1:2])
        if half: o3[[0, -1], 0] = 0; o3 = unit(o3)
        Xo, no, _, _, _, _ = lay(O); V.append(Xo + no * (z - b)[:, None] - no * t - o3 * .0012); NN.append(o3); U.append(O + n2 * t)
        for f in ds:
            d = f * b; drop = b - np.sqrt(max(b * b - (b - d) ** 2, 0)); c = (b - d) / b; P = O - n2 * d
            if f < 1: Xd, nd, _, _, _, _ = lay(P)
            else: Xd, nd = X, n
            V.append(Xd + nd * (z - drop)[:, None]); NN.append(N * np.sqrt(max(1 - c * c, 0)) + o3 * c); U.append(P)
        T = []; m = nR if closed else nR - 1; i = np.arange(m); j = (i + 1) % nR
        for q in range(len(ds)): a = q * nR; T += [np.stack([a + i, a + j, a + nR + j], -1), np.stack([a + i, a + nR + j, a + nR + i], -1)]
        base = len(ds) * nR; ring = O - n2 * b; g = .0032 if fine else grid
        # the face: a triangulation that keeps the ring, the steps and the folds as edges
        pts2 = [ring]; edges = [np.stack([i, j], -1)]; cnt = nR; bound = ring if closed else np.concatenate([ring, ring[::-1] * A(-1, 1)]); inside = lambda q, m: -poly(q.astype(np.float32), bound).astype(float) > m
        if half: # the middle line also needs a point wherever a step or a fold crosses it
            y0, y1 = ring[-1, 1], ring[0, 1]; f = np.linspace(y0, y1, 900); c0 = np.stack([0 * f, f], -1); marks = [y0, y1]
            for d in [x for q, dh, bv in S for e in (poly(c0.astype(np.float32), q),) for x in (e - bv * .5, e + bv * .5)] + [x for ln, w, dh in folds for e in (lines(c0, ln),) for x in (e - w, e - .0016)]: marks += list(f[:-1][np.sign(d[:-1]) != np.sign(d[1:])])
            m = np.unique(np.clip(marks, min(y0, y1), max(y0, y1))); m = m[np.concatenate([[True], np.diff(m) > .0012])]; m = m if y0 < y1 else m[::-1]; L = even(np.stack([0 * m, m], -1), g, False)[1:-1];
            e = np.concatenate([[nR - 1], cnt + np.arange(len(L)), [0]]); pts2.append(L); edges.append(np.stack([e[:-1], e[1:]], -1)); cnt += len(L)
        def wire(L, loop):
            nonlocal cnt
            ok = inside(L, .0012) & ((L[:, 0] > .0012) | closed)
            idx = np.full(len(L), -1); idx[ok] = cnt + np.arange(ok.sum()); pts2.append(L[ok]); cnt += int(ok.sum()); a = np.arange(len(L) if loop else len(L) - 1); q = (a + 1) % len(L); w = ok[a] & ok[q]; edges.append(np.stack([idx[a[w]], idx[q[w]]], -1))
        def band(L, offs, loop):
            nn = outward(L, True) if loop else np.concatenate([(lambda w: np.stack([w[:, 1], -w[:, 0]], -1))(unit(np.gradient(L, axis=0)))])
            for o in offs: wire(L + nn * o, loop)
        for q, dh, bv in S: band(even(q, gap), [-bv * .5 - .0005, -bv * .5, -bv * .2, bv * .2, bv * .5, bv * .5 + .0005] if fine else [-bv * .5, bv * .5], True)
        for ln, w, dh in folds: band(even(np.array([p[:2] for p in ln], float), gap, False), [-w - .0006, -w, -.0011, .0011, w, w + .0006] if fine else [-w, -.0016, .0016, w], False)
        if fine:
            for ln, w, dp in cuts: band(even(np.array([p[:2] for p in ln], float), gap, False), [-w * .62 - .0005, -w * .62, -w * .3, w * .3, w * .62, w * .62 + .0005], False)
            if seam:
                for o in (.0004, .0009): wire(O - n2 * (seam - o), closed); wire(O - n2 * (seam + o), closed)
                for o in (-.0014, .0014): wire(O - n2 * (seam + o), closed)
            for u, v, q in bolts:
                for rr in (.42, .54, .86, 1., 1.12, 1.3, 1.45): th = np.arange(18) / 18 * 2 * PI; wire(A(u, v) + q * rr * np.stack([np.cos(th), np.sin(th)], -1), True)
            for u, v, L, w, a in slots:
                for o in (-.0006, .0004, .0009): th = np.concatenate([np.linspace(-PI / 2, PI / 2, 7), np.linspace(PI / 2, 3 * PI / 2, 7)]); q = np.stack([np.cos(th) * (w / 2 + o) + np.where(np.abs(th) <= PI / 2 + 1e-9, 1, -1) * np.concatenate([np.ones(7), np.ones(7)]) * (L / 2 - w / 2), np.sin(th) * (w / 2 + o)], -1); q[7:, 0] = np.cos(th[7:]) * (w / 2 + o) - (L / 2 - w / 2); wire(A(u, v) + q @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]), True)
        lo, hi = ring.min(0), ring.max(0); gx, gy = np.meshgrid(np.arange(lo[0] + g * .5, hi[0], g), np.arange(lo[1] + g * .5, hi[1], g * .87)); gx[1::2] += g * .5; q = np.stack([gx.ravel(), gy.ravel()], -1); q = q[inside(q, g * .55)]; have = np.concatenate(pts2)
        if len(q) and len(have):
            d = np.full(len(q), 1e9)
            for s_ in np.array_split(have, max(1, len(have) // 400)): d = np.minimum(d, np.sqrt(((q[:, None] - s_[None]) ** 2).sum(-1)).min(1))
            q = q[d > g * .5]
            if half: q = q[q[:, 0] > g * .4]
        P2 = np.concatenate([have, q]); E2 = np.concatenate(edges); co, _, faces, orig, _, _ = delaunay_2d_cdt([tuple(p) for p in P2], [tuple(int(x) for x in e) for e in E2], [], 0, 1e-7, True)
        co = np.array([tuple(c) for c in co]); F = np.array([f for f in faces if len(f) == 3], int); cen = co[F].mean(1); F = F[(-poly(cen.astype(np.float32), bound).astype(float) > -1e-6) & ((cen[:, 0] > 0) | closed)]
        ringof = np.full(len(co), -1)
        for q_, src in enumerate(orig):
            for s_ in src:
                if s_ < nR: ringof[q_] = s_
        new = np.flatnonzero(ringof < 0); idx = np.empty(len(co), int); idx[ringof >= 0] = base + ringof[ringof >= 0]; start = (len(ds) + 1) * nR; idx[new] = start + np.arange(len(new)); X, n, N, z, _, _ = lay(co[new]) if len(new) else (np.zeros((0, 3)),) * 3 + (np.zeros(0), 0, 0)
        if len(new): V.append(X + n * z[:, None]); NN.append(N); U.append(co[new])
        M = Mesh(np.concatenate(V), np.concatenate(NN), np.concatenate(U), np.concatenate(T + [idx[F]]))
        if half: e = np.abs(M.U[:, 0]) < 1e-6; M.V[e, 0] = 0; M.N[e, 0] = 0; M.N = unit(M.N)
        used = np.zeros(len(M.V), bool); used[M.T] = True; re = np.cumsum(used) - 1; M = Mesh(M.V[used], M.N[used], M.U[used], re[M.T]).turn(); return join([M, Mesh(M.V - M.N * t * .8, -M.N, M.U, M.T.copy()).turn()]) if lined else M
    return Part(joint, name, tint, make, pair, half, sharp)

def sleeve(joint, name, tint, form, proj, v0, v1, width, h=.0, rib=0., pitch=.01, sharp=.5, half=False, grid=.018):
    """Soft layer under the plates: the form itself, all the way round, with ribs like a bellows."""
    skin = Skin(form, proj)
    def make(fine):
        gu, gv = (.006, min(.0012, pitch / 8)) if fine else (grid, grid if not rib else grid); nu, nv = max(6, int(np.ceil(width / gu))), max(2, int(np.ceil((v1 - v0) / gv))); u, v = np.meshgrid(np.linspace(0 if half else -width / 2, width / 2, nu + 1), np.linspace(v0, v1, nv + 1)); uv = np.stack([u.ravel(), v.ravel()], -1); X, n, Ju, Jv, miss = skin.at(uv); ph = uv[:, 1] / pitch * 2 * PI; z = h + (rib * (np.abs(np.cos(ph / 2)) ** .6 - .6) if fine else 0); dz = (h + rib * (np.abs(np.cos((ph + .02) / 2)) ** .6 - .6) - z) / (.02 * pitch / 2 / PI) if fine and rib else np.zeros(len(uv))
        N = unit(n - Jv * (dz / np.maximum((Jv * Jv).sum(-1), 1e-9))[:, None]); i = np.arange(nv)[:, None] * (nu + 1) + np.arange(nu); i = i.ravel(); T = np.concatenate([np.stack([i, i + 1, i + nu + 2], -1), np.stack([i, i + nu + 2, i + nu + 1], -1)]); M = Mesh(X + n * (z if fine else np.full(len(uv), h))[:, None], N, uv, T)
        if half: e = np.abs(uv[:, 0]) < 1e-6; M.V[e, 0] = 0; M.N[e, 0] = 0; M.N = unit(M.N)
        return M.turn()
    return Part(joint, name, tint, make, False, half, sharp)

# ---------------------------------------------------------------- turned and extruded parts
def frame(d):
    d = unit(A(*d)); a = unit(np.cross(d, A(0, 1, 0) if abs(d[1]) < .9 else A(1, 0, 0))); return a, np.cross(d, a), d
def lathe(prof, o=(0, 0, 0), d=(0, 1, 0), seg=(28, 72), sq=(1, 1), cuts=None):
    """Spin a profile [(radius, height)] round an axis; a flat one faces along the axis. A sharp corner in the profile gets a small bevel. cuts(angle, i) may change the radius (teeth, notches)."""
    def make(fine):
        P = np.array([p[:2] for p in prof], float); a, b, c = frame(d); Q, NQ = [], []; P = P if (P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]).sum() > 1e-9 else P[::-1]; e = unit(np.diff(P, axis=0)); nrm = np.stack([e[:, 1], -e[:, 0]], -1); bv = .0011
        for i in range(len(P) - 1): # each face keeps its own normals; bevels join them
            L = np.linalg.norm(P[i + 1] - P[i]); w = min(bv, L * .3); Q += [P[i] + e[i] * (w if i else 0), P[i + 1] - e[i] * (w if i < len(P) - 2 else 0)]; NQ += [nrm[i], nrm[i]]
        Q, NQ = np.array(Q), np.array(NQ); n = seg[1] if fine else seg[0]; th = np.arange(n + 1) / n * 2 * PI; cs, sn = np.cos(th), np.sin(th); rad = Q[:, 0][:, None] * np.ones(n + 1); rad = cuts(th[None], rad, Q) if cuts and fine else rad
        V = A(*o) + rad[..., None] * (cs[None, :, None] * a * sq[0] + sn[None, :, None] * b * sq[1]) + Q[:, 1][:, None, None] * c; N = NQ[:, 0][:, None, None] * (cs[None, :, None] * a + sn[None, :, None] * b) + NQ[:, 1][:, None, None] * c; m = len(Q); s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); R = max(P[:, 0].max(), 1e-4); U = np.stack(np.broadcast_arrays(th[None] * R * .8, s_[:, None]), -1)
        i = (np.arange(m - 1)[:, None] * (n + 1) + np.arange(n)).ravel(); T = np.concatenate([np.stack([i, i + 1, i + n + 2], -1), np.stack([i, i + n + 2, i + n + 1], -1)]); return Mesh(V.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), T).turn()
    return make
def tube(pts, r, seg=(8, 20), rib=0., pitch=.004, step_=(.012, .001)):
    """A hose or cable through the points."""
    def make(fine):
        P = np.array(pts, float); t = np.linspace(0, len(P) - 1, 200); Q = np.stack([np.interp(t, np.arange(len(P)), P[:, i]) for i in range(3)], -1)
        for _ in range(60 if len(P) > 2 else 0): Q[1:-1] = (Q[:-2] + Q[2:]) / 2 * .5 + Q[1:-1] * .5
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); m = max(2, int(np.ceil(L[-1] / (step_[1] if fine and rib else step_[0])))) + 1; s_ = np.linspace(0, L[-1], m); C = np.stack([np.interp(s_, L, Q[:, i]) for i in range(3)], -1); D = unit(np.gradient(C, axis=0)); up = frame(D[0])[0]; Fa = []
        for d_ in D: up = unit(up - d_ * (up @ d_)); Fa.append(up)
        Fa = np.array(Fa); Fb = np.cross(D, Fa); n = seg[1] if fine else seg[0]; th = np.arange(n + 1) / n * 2 * PI; R = r + (rib * np.cos(s_ / pitch * 2 * PI) if fine else 0) * np.ones(m); dR = np.gradient(R, s_); dirs = np.cos(th)[None, :, None] * Fa[:, None] + np.sin(th)[None, :, None] * Fb[:, None]; V = C[:, None] + dirs * R[:, None, None]; N = dirs - D[:, None] * dR[:, None, None]; U = np.stack(np.broadcast_arrays(th[None] * r, s_[:, None]), -1); i = (np.arange(m - 1)[:, None] * (n + 1) + np.arange(n)).ravel(); T = np.concatenate([np.stack([i, i + 1, i + n + 2], -1), np.stack([i, i + n + 2, i + n + 1], -1)]); return Mesh(V.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), T).turn()
    return make
def block(c, s, r=.0025, turn=(0, 0, 0), taper=(1, 1), dome=0.):
    """A machined block with rounded edges. s: full size. taper: how much the top (+y) shrinks in x and z."""
    def make(fine):
        k = 3 if fine else 1; H = np.array(s, float) / 2; rr = min(r, H.min() * .95); L = []
        g = lambda h: np.concatenate([[-1.], np.linspace(-1 + rr / h, 1 - rr / h, 5 if fine or dome else 2), [1.]]) if k == 1 else np.concatenate([-1 + rr / h * (1 - np.cos(np.linspace(0, PI / 2, k + 1)))[:-1] * 1, np.linspace(-1 + rr / h, 1 - rr / h, 6), (1 - rr / h * (1 - np.cos(np.linspace(0, PI / 2, k + 1)))[:-1])[::-1]])
        for ax in range(3):
            for sg in (1, -1):
                o = [i for i in range(3) if i != ax]; a, b = np.meshgrid(g(H[o[0]]), g(H[o[1]]), indexing='ij'); p = np.zeros(a.shape + (3,)); p[..., o[0]] = a * H[o[0]]; p[..., o[1]] = b * H[o[1]]; p[..., ax] = sg * H[ax]; core = np.clip(p, -(H - rr), H - rr); n = unit(p - core); q = core + n * rr
                if dome: q[..., 2] += dome * (1 - (q[..., 0] / H[0]) ** 2) * (1 - (q[..., 1] / H[1]) ** 2) * np.sign(q[..., 2])
                f = (q[..., 1] / H[1] + 1) / 2; q[..., 0] *= 1 + (taper[0] - 1) * f; q[..., 2] *= 1 + (taper[1] - 1) * f; w, v = a.shape; i = (np.arange(w - 1)[:, None] * v + np.arange(v - 1)).ravel(); T = np.concatenate([np.stack([i, i + 1, i + v + 1], -1), np.stack([i, i + v + 1, i + v], -1)]); L.append(Mesh(q.reshape(-1, 3), n.reshape(-1, 3), np.stack([a * H[o[0]], b * H[o[1]]], -1).reshape(-1, 2), T).turn())
        ca, sa = np.cos(turn), np.sin(turn); Rx = np.array([[1, 0, 0], [0, ca[0], -sa[0]], [0, sa[0], ca[0]]]); Ry = np.array([[ca[1], 0, sa[1]], [0, 1, 0], [-sa[1], 0, ca[1]]]); Rz = np.array([[ca[2], -sa[2], 0], [sa[2], ca[2], 0], [0, 0, 1]]); return join(L).moved(Rz @ Ry @ Rx, c)
    return make
def group(*mk): return lambda fine: join([m(fine) for m in mk])
def solid(joint, name, tint, *mk, pair=False, sharp=1.): return Part(joint, name, tint, group(*mk) if len(mk) > 1 else mk[0], pair, False, sharp)
def piston(a, b, r=.007):
    """A hydraulic strut: a thick cylinder, a thin polished rod and an eye at both ends."""
    a, b = A(*a), A(*b); d = b - a; L = np.linalg.norm(d); return group(lathe([(0, 0), (r, 0), (r, L * .5), (r * .72, L * .53), (r * .5, L * .53), (r * .5, L), (0, L)], a, d, (12, 36)), lathe([(0, -.003), (r * 1.25, -.003), (r * 1.25, .006), (0, .006)], a, d, (12, 30)), lathe([(0, L - .006), (r * 1.05, L - .006), (r * 1.05, L + .002), (0, L + .002)], a, d, (12, 30)))
