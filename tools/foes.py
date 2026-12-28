"""Builds the monsters: python tools/foes.py [names...] [out=folder] ('pack' alone only writes the game files again). Needs Blender 5 (set BLENDER to its path), numpy, scipy, scikit-image and Pillow.
Shapes are in tools/foes/species.py. For each monster: clay -> fine mesh -> light mesh with bones -> relief and materials baked to pictures.
  <name>_n.jpg: relief as a normal map.   <name>_m.jpg: contact shadow, material (0 hide, .5 stone, 1 horn; tone in the third).   <name>_g.jpg: glow.   <name>.bin and foes.json: meshes and bones. Run tools/light.py afterwards for the small pictures."""
import os, sys, glob, json, time, subprocess, tempfile
import numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'foes')); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
TMP = os.path.join(tempfile.gettempdir(), 'riftward-foes'); EXE = os.environ.get('BLENDER') or next(iter(sorted(glob.glob(os.path.expanduser('~/Blender/app/*/blender.exe')), reverse=True)), 'blender')
from clay import F, sm, ROCK, HORN, TONE, GLOW
from volume import fill, clay
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
K = F([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]])
def shade(a):
    """For a handful of neighbouring picture points: slide onto the true skin, then read slope, contact shadow and material there."""
    name, P, N, e = a; C = clay(name)[0]; u = C.u; p = P + N * e * 3; back = np.full(len(P), 0, F)
    for i in range(6): d = C.field(p)[0]; p = p - N * np.clip(d, -e * 2, e * 2)[:, None] * .8
    off = np.linalg.norm(p - P, axis=1) > .16 * u; p[off] = P[off]
    d, A = C.field(p); G = sum(k * C.field(p + k * e)[0][:, None] for k in K); G = unit(G); G = np.where((G * N).sum(1)[:, None] < .1, unit(G + N * 1.2), G); ao = np.ones(len(P), F)
    for h, w in ((.05 * u, .28), (.16 * u, .3), (.45 * u, .36), (1.1 * u, .4)): ao *= 1 - w * np.clip(1 - C.field(p + G * h, False)[0] / h, 0, 1)
    return G.astype(F), ao.astype(F), A.astype(F)
def raster(U, n):
    """Which triangle covers each picture point, and where inside it."""
    tri = np.full((n, n), -1, np.int32); bar = np.zeros((n, n, 3), F); Q = U * n - .5
    for t in range(len(Q)):
        a, b, c = Q[t]; x0, y0 = np.floor(Q[t].min(0)).astype(int); x1, y1 = np.ceil(Q[t].max(0)).astype(int) + 1; x0, y0 = max(x0, 0), max(y0, 0); x, y = np.meshgrid(np.arange(x0, min(x1, n)), np.arange(y0, min(y1, n))); D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(D) < 1e-9 or not x.size: continue
        l = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D; m = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D; k = 1 - l - m; e = .6 / max(abs(D) ** .5, 1); ok = (l >= -e) & (m >= -e) & (k >= -e); w = np.stack([l, m, k], -1)[ok]; w = np.clip(w, 0, None); w /= w.sum(1)[:, None]; tri[y[ok], x[ok]] = t; bar[y[ok], x[ok]] = w
    return tri, bar
def weights(V, T, B, G):
    """Each point belongs to the nearest bone; the borders are then softened along the skin, so joints bend like flesh."""
    from scipy.sparse import coo_matrix, diags
    names = list(B); D = []
    for n in names: R, o = G[n]; end = R @ F(B[n][3]) + o; d = end - o; q = V - o; t = np.clip(q @ d / (d @ d + 1e-9), 0, 1); D.append(np.linalg.norm(q - t[:, None] * d, axis=1) / B[n][4])
    D = np.stack(D, 1); near = D.argmin(1); W = np.eye(len(names))[near]; e = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); L = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1); n = len(V); M = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); M = ((M + M.T) > 0).astype(float); M = diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M
    soft = B[names[0]][5] if len(B[names[0]]) > 5 else .32; it = int(np.clip((soft / np.median(L)) ** 2 * 3, 3, 120))
    mir = [names.index(b[:-1] if b.endswith('R') and b[:-1] in B else b + 'R' if b + 'R' in B else b) for b in names]; mid = V[:, 0] == 0
    for _ in range(it): W = .35 * W + .65 * (M @ W); W[mid] = (W[mid] + W[mid][:, mir]) / 2 # both halves agree along the middle
    return W
def build(name, out, ex):
    import skimage.measure as S; from scipy.ndimage import distance_transform_edt, gaussian_filter; from PIL import Image
    t0 = time.time(); C, box, B, o = clay(name)[:4]; from species import world; G = world(B); D, lo = fill(name, o['h'], ex); D = gaussian_filter(D, .55) if o.get('soft', 1) else D; V, T, _, _ = S.marching_cubes(np.pad(D, ((0 if C.sym else 1, 1), (1, 1), (1, 1)), constant_values=.5), 0.); V = (V - F([0 if C.sym else 1, 1, 1])) * o['h'] + lo; T = T[:, ::-1]; n0 = len(T)
    # small crumbs that touch nothing are swept away
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; k, lab = connected_components(coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (len(V), len(V)))); big = np.bincount(lab) > max(o.get('crumb', .004) * len(V), 60); keep = big[lab]; T = T[keep[T].all(1)]; m = np.cumsum(keep) - 1; V = V[keep]; T = m[T]
    c = V[T].mean(1); a = V[T]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); inside = (fn * (c - V.mean(0))).sum() < 0; T = T[:, ::-1] if inside else T
    keepmore = np.ones(len(V), F)
    for at, r, v in o.get('fine', ()): R, p = G[at[0]]; keepmore = np.minimum(keepmore, 1 - (1 - v) * sm(r, r * .5, np.linalg.norm(V - (R @ F(at[1:]) + p), axis=1)))
    np.savez(f'{TMP}/{name}_i.npz', V=V, T=T, K=keepmore, budget=o['tri'] // (2 if C.sym else 1), sym=C.sym); r = subprocess.run([EXE, '-b', '--factory-startup', '--offline-mode', '--python-exit-code', '3', '-P', os.path.join(HERE, 'foes/mesh.py'), '--', f'{TMP}/{name}_i.npz', f'{TMP}/{name}_o.npz'], capture_output=True, text=True, errors='replace'); note = [l for l in r.stdout.split('\n') if l.startswith('mesh')]
    if r.returncode: sys.exit(r.stdout[-1500:] + r.stderr[-1500:])
    z = np.load(f'{TMP}/{name}_o.npz'); V, T, U = z['V'].astype(float), z['T'], z['U'].astype(float); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V)
    for i in range(3): e1, e2 = unit(V[T[:, (i + 1) % 3]] - V[T[:, i]]), unit(V[T[:, (i + 2) % 3]] - V[T[:, i]]); np.add.at(N, T[:, i], unit(fn) * np.arccos(np.clip((e1 * e2).sum(1), -1, 1))[:, None])
    if C.sym: N[V[:, 0] == 0, 0] = 0
    N = unit(N); W = np.eye(len(B))[o['assign'](V)] if 'assign' in o else weights(V, T, B, G); t1 = time.time()
    # ---- pictures
    n = o['px']; tri, bar = raster(U, n); y, x = np.where(tri >= 0); t = tri[y, x]; b = bar[y, x]; P = np.einsum('nk,nkj->nj', b, V[T[t]]).astype(F); Nt = unit(np.einsum('nk,nkj->nj', b, N[T[t]])).astype(F); cell = np.floor(P / (.45 * C.u)).astype(int); order = np.lexsort(cell.T[::-1]); key = cell[order]; cuts = np.r_[0, np.where((np.diff(key, axis=0) != 0).any(1))[0] + 1, len(order)]; parts = []
    for i in range(len(cuts) - 1): parts += [order[j:min(j + 5000, cuts[i + 1])] for j in range(cuts[i], cuts[i + 1], 5000)]
    area = np.linalg.norm(fn, axis=1).sum() / 2; a_, b_ = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; ua = np.abs(a_[:, 0] * b_[:, 1] - a_[:, 1] * b_[:, 0]).sum() / 2; e = float(np.sqrt(area / ua) / n) * .6; Gn = np.empty_like(P); ao = np.empty(len(P), F); A = np.empty((len(P), 4), F)
    for i, (g, a_, m_) in zip(parts, ex.map(shade, ((name, P[i], Nt[i], e) for i in parts), chunksize=4)): Gn[i], ao[i], A[i] = g, a_, m_
    # the same tangent frame three.js derives on the graphics card
    p0, p1, p2 = (V[T[:, i]] for i in range(3)); u0, u1, u2 = (U[:, i] for i in range(3)); d1, d2, s1, s2 = p1 - p0, p2 - p0, u1 - u0, u2 - u0; q1, q2 = np.cross(d2[t], Nt), np.cross(Nt, d1[t]); X = q1 * s1[t, :1] + q2 * s2[t, :1]; Y = q1 * s1[t, 1:] + q2 * s2[t, 1:]; X *= np.sign((np.cross(d1, d2)[t] * Nt).sum(1))[:, None]; Y *= np.sign((np.cross(d1, d2)[t] * Nt).sum(1))[:, None]; f = 1 / np.sqrt(np.maximum((X * X).sum(1), (Y * Y).sum(1)) + 1e-20)[:, None]; M = np.stack([X * f, Y * f, Nt], 2)
    q = np.linalg.solve(M + np.eye(3) * 1e-6, Gn[:, :, None].astype(float))[:, :, 0]; q[:, 2] = np.maximum(q[:, 2], .05); q = unit(q); full = lambda v, bg: (lambda I: (I.__setitem__((y, x), v), I)[1])(np.tile(np.asarray(bg, F), (n, n, 1))); idx = distance_transform_edt(tri < 0, return_distances=False, return_indices=True); pad = lambda I: I[idx[0], idx[1]]
    save = lambda I, s, w, q_: Image.fromarray((np.clip(I, 0, 1) * 255 + .5).astype(np.uint8)).resize((w, w), Image.LANCZOS).save(f'{out}/{name}_{s}.jpg', quality=q_, subsampling=0)
    save(pad(full(q * .5 + .5, (.5, .5, 1))), 'n', n, 91); mat = A[:, ROCK] * .5 + A[:, HORN]; save(pad(full(np.stack([ao, mat, A[:, TONE]], 1), (1, 0, 0))), 'm', n // 2, 90); save(pad(full(np.repeat(A[:, GLOW:GLOW + 1], 3, 1), (0, 0, 0))), 'g', n // 2, 90)
    # ---- mesh: corners that share place and picture point are one; the other half is its mirror image
    key = np.concatenate([T.reshape(-1, 1), np.round(U.reshape(-1, 2) * 65535)], 1).astype(np.int64); uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); v = uq[:, 0]; Pv, Nv, Uv, Wv, I = V[v], N[v], uq[:, 1:], W[v], inv.reshape(-1, 3); names = list(B)
    if C.sym:
        other = {b_: (b_ + 'R' if b_ + 'R' in B else b_) for b_ in names}; other.update({b_ + 'R': b_ for b_ in names if b_ + 'R' in B}); mir = [names.index(other[b_]) for b_ in names]; k = len(Pv); W2 = Wv[:, np.argsort(mir)] if sorted(mir) == list(range(len(mir))) else Wv; Pv = np.vstack([Pv, Pv * [-1, 1, 1]]); Nv = np.vstack([Nv, Nv * [-1, 1, 1]]); Uv = np.vstack([Uv, Uv]); Wv = np.vstack([Wv, W2]); I = np.vstack([I, I[:, ::-1] + k])
    Wv = np.hstack([Wv, np.zeros((len(Wv), max(0, 4 - Wv.shape[1])))]); top = np.argsort(-Wv, 1)[:, :4]; top[:, len(names):] = 0; w = np.take_along_axis(Wv, top, 1); w /= w.sum(1)[:, None]; w8 = np.floor(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); mn, mx = Pv.min(0), Pv.max(0); q16 = np.round((Pv - mn) / (mx - mn) * 65535).astype('<u2'); pad4 = lambda a_: np.hstack([a_, np.zeros((len(a_), 1), a_.dtype)])
    raw = pad4(q16).tobytes() + pad4(np.round(Nv * 127).astype(np.int8)).tobytes() + Uv.astype('<u2').tobytes() + top.astype(np.uint8).tobytes() + w8.astype(np.uint8).tobytes() + I.astype('<u2' if len(Pv) < 65536 else '<u4').tobytes(); raw += b'\0' * (-len(raw) % 4); open(f'{TMP}/{name}.bin', 'wb').write(raw)
    r3 = lambda a_: [round(float(x_), 4) for x_ in np.ravel(a_)]; info = dict(v=len(Pv), t=len(I), wide=len(Pv) >= 65536, min=r3(mn), size=r3(mx - mn), u=C.u, bones=[dict(n=b_, p=B[b_][0], at=r3(B[b_][1]), m=r3(np.vstack([np.hstack([G[b_][0], np.reshape(G[b_][1], (3, 1))]), [[0, 0, 0, 1]]]).T)) for b_ in names]); json.dump(info, open(f'{TMP}/{name}.json', 'w'))
    print(name, n0, 'fine triangles ->', len(I), note, 'shape', round(t1 - t0), 's, pictures', round(time.time() - t1), 's', sum(os.path.getsize(f'{out}/{name}_{s}.jpg') for s in 'nmg') // 1024, 'KB', flush=True)
def pack(out):
    from species import NAMES
    J, blob = {}, b''
    for n in NAMES:
        if os.path.exists(f'{TMP}/{n}.json'): J[n] = json.load(open(f'{TMP}/{n}.json')); b = open(f'{TMP}/{n}.bin', 'rb').read(); blob += b; open(f'{out}/{n}.bin', 'wb').write(b)
    json.dump(J, open(f'{out}/foes.json', 'w'), separators=(',', ':')); print('packed', len(J), 'monsters,', len(blob) // 1024, 'KB')
if __name__ == '__main__':
    from species import NAMES
    a = [x for x in sys.argv[1:] if '=' not in x]; out = os.path.abspath(next((x[4:] for x in sys.argv[1:] if x.startswith('out=')), os.path.join(HERE, '../public/assets/foes'))); os.makedirs(out, exist_ok=True); os.makedirs(TMP, exist_ok=True)
    with ProcessPoolExecutor(int(os.environ.get('CPU', 6))) as ex:
        for n in a or NAMES:
            if n != 'pack': build(n, out, ex)
    pack(out)
