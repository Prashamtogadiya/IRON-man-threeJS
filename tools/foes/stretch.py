"""Stretches the real body and skull to a monster's proportions, so the muscles, hands and jaw stay believable."""
import os
import numpy as np
from clay import HERE, F, V3, mesh, unit, turn
_a = np.load(os.path.join(HERE, 'anatomy.npz')); BV, BT, SV, ST = (_a[k] for k in ('bodyV', 'bodyT', 'skullV', 'skullT'))
# monsters are not anatomy lessons: hips and seat are rounded off to a plain shape before anything is stretched
_x, _y, _z = BV.T; _w = np.clip(1 - np.abs(_y - .835) / .115, 0, 1) ** .5 * np.clip((.125 - np.abs(_x)) / .05, 0, 1); BV[:, 2] = np.where(_z > 0, _z + (np.minimum(_z, .045) - _z) * np.minimum(_w * 1.6, 1), _z); _w = np.clip(1 - np.abs(_y - .87) / .14, 0, 1) ** .5; BV[:, 2] = np.where(BV[:, 2] < -.07, BV[:, 2] + (np.maximum(BV[:, 2], -.085) - BV[:, 2]) * np.minimum(_w * 1.5, 1), BV[:, 2])
# joints of the scan, left side (+x)
J = dict(pel=(0, .93, -.01), waist=(0, 1.06, -.005), chest=(0, 1.22, -.01), neck=(0, 1.44, -.035), head=(0, 1.53, -.01), top=(0, 1.69, 0), sho=(.183, 1.325, -.028), elb=(.290, 1.065, -.016), wri=(.384, .868, .073), tip=(.43, .72, .12), hip=(.092, .845, -.004), kne=(.150, .463, -.022), ank=(.171, .082, -.066), toe=(.19, .02, .10))
CH = [('pel', 'waist', .16), ('waist', 'chest', .16), ('chest', 'neck', .17), ('neck', 'head', .07), ('head', 'top', .09), ('sho', 'elb', .058), ('elb', 'wri', .046), ('wri', 'tip', .04), ('hip', 'kne', .088), ('kne', 'ank', .055), ('ank', 'toe', .045)]
def _weights():
    from scipy.sparse import coo_matrix, diags
    V = BV * F([1, 1, 1]); X = np.abs(V[:, 0]); P = np.stack([X, V[:, 1], V[:, 2]], 1); D = []
    for a, b, r in CH:
        a, b = np.array(J[a]), np.array(J[b]); d = b - a; t = np.clip((P - a) @ d / (d @ d), 0, 1); D.append(np.linalg.norm(P - a - t[:, None] * d, axis=1) / r)
    D = np.stack(D, 1); arm = (X > .172 + np.maximum(0, V[:, 1] - 1.235) * .16) & (V[:, 1] > .7); D[~arm, 5:8] = 99; D[arm, :5] = 99; D[arm, 8:] = 99; D[V[:, 1] > .87, 8:] = 99; D[V[:, 1] < .74, :5] = 99
    W = np.zeros_like(D); W[np.arange(len(D)), D.argmin(1)] = 1; e = np.vstack([BT[:, [0, 1]], BT[:, [1, 2]], BT[:, [2, 0]]]); n = len(V); M = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); M = ((M + M.T) > 0).astype(np.float64); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M
    for _ in range(170): W = .3 * W + .7 * (M @ W)
    return W / W.sum(1)[:, None]
_W = None
def body(to, thick, side_x=True, k=5):
    """to: where each joint goes. thick: per bone (sideways, front to back) growth compared with the scan. Returns a shape for the +x half."""
    global _W
    if _W is None: # worked out once, then kept in the temporary folder
        f = os.path.join(os.environ.get('TEMP', '/tmp'), 'riftward-weights.npy')
        if not os.path.exists(f): np.save(f + f'.{os.getpid()}.npy', _weights().astype(F)); os.replace(f + f'.{os.getpid()}.npy', f)
        _W = np.load(f)
    s = np.sign(BV[:, 0]); s[s == 0] = 1; P = np.stack([np.abs(BV[:, 0]), BV[:, 1], BV[:, 2]], 1).astype(float); Q = np.zeros_like(P)
    for i, (a, b, r) in enumerate(CH):
        tx, tz = thick[a if a not in ('neck', 'head') else a] if a in thick else thick['all']; A0, B0 = np.array(J[a]), np.array(J[b]); A1, B1 = np.array(to[a], float), np.array(to[b], float)
        def frame(p, q): y = unit(q - p) * (1 if i < 5 else -1); x = unit(np.array([1., 0, 0]) - y * y[0]); return np.stack([x, y, np.cross(x, y)]).astype(float)
        G, H = frame(A0, B0), frame(A1, B1); l = np.linalg.norm(B1 - A1) / np.linalg.norm(B0 - A0); q = (P - A0) @ G.T * [tx, l, tz]; Q += _W[:, i:i + 1] * (A1 + q @ H)
    Q[:, 0] = np.where(np.abs(BV[:, 0]) < 1e-5, 0, Q[:, 0]); keep = BV[:, 0] > -.03; V = np.stack([Q[:, 0] * s, Q[:, 1], Q[:, 2]], 1).astype(F); T = BT[keep[BT].all(1)]; u = np.unique(T); m = np.full(len(V), -1); m[u] = np.arange(len(u)); return mesh(V[u], m[T], k, scale=float(np.linalg.norm(np.subtract(to['neck'], to['pel']))) * 2)
def skull(at, size, rot=(0, 0, 0), bend=None, k=4):
    """Returns the bone and a filling for the brain case. The scan is .21 m high. bend(points in unit skull space: y 0 at the jaw, 1 at the crown) reshapes it first."""
    V = SV / F([.214, .214, .214]); V = V - F([0, .5, 0]); V = V if bend is None else bend(V.copy()); V = (V * F(size)) @ turn(*rot).T + F(at); keep = SV[:, 0] > -.012; T = ST[keep[ST].all(1)]; u = np.unique(T); m = np.full(len(V), -1); m[u] = np.arange(len(u)); return mesh(V[u], m[T], k, scale=float(np.max(size)), rim=.035)
def brain(at, size, rot=(0, 0, 0)):
    from clay import ball
    return ball(turn(*rot) @ (F([0, .2, -.09]) * F(size)) + F(at), F([.285, .26, .375]) * F(size), rot)
