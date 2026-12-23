"""Builds public/assets/hero from suit.py.  forge.py preview [joints]  |  forge.py bake
Needs: numpy scipy scikit-image fast-simplification xatlas pillow."""
import sys, os, json, time, pickle
from multiprocessing import Pool
from sculpt import *
import suit
TMP = os.environ.get('FORGE_TMP', '.forge'); os.makedirs(TMP, exist_ok=True)
SPAN = {'legs': ((-.25, -.2, -.2), (.25, .2, .2)), 'torso': ((-.25, .0, -.2), (.25, .42, .2)), 'chest': ((-.32, .26, -.22), (.32, .78, .22)), 'head': ((-.16, -.06, -.18), (.16, .32, .18)), 'fin': ((-.1, -.2, -.1), (.1, .1, .1))}
def one(a):
    j, i, k = a; pl = suit.JOINTS[j][i]; lo, hi = SPAN.get(j, SPAN['head'] if j == 'face' else ((-.17, -.5, -.18), (.17, .16, .26))); o = A(*suit.O.get(j, (0, 0, 0)))
    try: V, T, N = carve(pl, lo, hi, tris=k)
    except SystemExit as e: print(e, flush=True); return None
    return j, i, V, T, N
def build(names, k):
    jobs = [(j, i, k) for j in names for i in range(len(suit.JOINTS[j]))]; jobs.sort(key=lambda a: -(suit.JOINTS[a[0]][a[1]].dens)); r = {}
    with Pool(5) as p:
        for q in p.imap_unordered(one, jobs, chunksize=1):
            if q: r[q[0], q[1]] = q[2:]
    return r

# ---------------------------------------------------------------- bake: unwrap everything into one sheet, then read fine detail straight from the shapes
SIZE, SHARP = 2048, {'face': 2.1, 'head': 1.45, 'hand': 1.35, 'fing': 1.3, 'tip': 1.2, 'fore': 1.1}
def raster(uv, T, V, N):
    """Every texel a mesh covers, with its position and smooth normal."""
    px, P_, N_ = [], [], []; q = uv * SIZE - .5
    for a, b, c in T:
        A_, B, C = q[a], q[b], q[c]; lo = np.maximum(np.floor(np.minimum(np.minimum(A_, B), C)) - 1, 0).astype(int); hi = np.minimum(np.ceil(np.maximum(np.maximum(A_, B), C)) + 1, SIZE - 1).astype(int); den = (B[1] - C[1]) * (A_[0] - C[0]) + (C[0] - B[0]) * (A_[1] - C[1])
        if abs(den) < 1e-9: continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); x = x.ravel(); y = y.ravel(); u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den; v = ((C[1] - A_[1]) * (x - C[0]) + (A_[0] - C[0]) * (y - C[1])) / den; w = 1 - u - v
        s = 1.2 / max(np.sqrt(abs(den)), 1.); m = (u > -s) & (v > -s) & (w > -s)
        if not m.any(): continue
        u, v, w = np.clip(u[m], 0, 1), np.clip(v[m], 0, 1), np.clip(w[m], 0, 1); k = u + v + w; u, v, w = u / k, v / k, w / k; px.append(y[m] * SIZE + x[m]); P_.append(u[:, None] * V[a] + v[:, None] * V[b] + w[:, None] * V[c]); N_.append(u[:, None] * N[a] + v[:, None] * N[b] + w[:, None] * N[c])
    return np.concatenate(px), np.concatenate(P_).astype(f32), np.concatenate(N_).astype(f32)
def union(j):
    """Coarse distance to the whole joint, for contact shadows."""
    ps = suit.JOINTS[j] + (suit.JOINTS['face'] if j == 'head' else suit.JOINTS['head'] if j == 'face' else []); lo, hi = SPAN.get(j, SPAN['head'] if j == 'face' else ((-.17, -.5, -.18), (.17, .16, .26))); g = grid(lo, hi, .004); d = np.full(g.shape[:-1], 9., f32)
    for p in ps:
        if p.tint != 4: d = np.minimum(d, p.field(g))
    return j, (np.array(lo, f32), d)
def shade(a):
    from scipy.ndimage import map_coordinates
    j, i, uv, T, V, N, lo, d = a; pl = suit.JOINTS[j][i]; px, p, n = raster(uv, T, V, N); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); out = np.zeros((len(px), 6), f32)
    for s in np.array_split(np.arange(len(px)), max(1, len(px) // 60000)):
        q = p[s]; g = grad(pl.field, q, .0008); q = q - g * np.clip(pl.field(q), -.0025, .0025)[:, None]; f = lambda x: pl.field(x, True); m = grad(f, q, .00055); m = np.where((m * n[s]).sum(1, keepdims=True) < -.2, n[s], m)
        E = np.eye(3, dtype=f32) * .0016; lap = (sum(f(q + e) + f(q - e) for e in E) - 6 * f(q)) / .0016 ** 2; ao = np.zeros(len(q), f32)
        for h, w in ((.006, .3), (.014, .3), (.03, .25), (.055, .15)): ao += w * np.clip(map_coordinates(d, ((q + n[s] * h - lo) / .004).T, order=1, mode='nearest') / h, 0, 1)
        out[s, :3] = m - n[s]; out[s, 3] = np.clip(ao * 1.08, 0, 1); out[s, 4] = np.clip(lap / 900, 0, 1); out[s, 5] = np.clip(-lap / 900, 0, 1)
    return px, out
def bake(M, dest):
    import xatlas; from PIL import Image; from scipy.ndimage import distance_transform_edt
    keys = sorted(M); at = xatlas.Atlas()
    for j, i in keys: V, T, N = M[j, i]; at.add_mesh(V * SHARP.get(j, 1.) * (.45 if suit.JOINTS[j][i].name.startswith('u_') else 1.), T, N)
    co, po = xatlas.ChartOptions(), xatlas.PackOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.2; po.resolution = SIZE; po.padding = 5; po.bilinear = True; at.generate(co, po); print('sheet', at.width, at.height, 'use', round(at.utilization, 3), flush=True)
    with Pool(5) as p:
        U = dict(p.imap_unordered(union, {j for j, _ in keys})); jobs, geo = [], []
        for n, (j, i) in enumerate(keys): vm, T, uv = at[n]; V, _, N = M[j, i]; V, N = V[vm], N[vm]; uv = uv * [at.width, at.height] / max(at.width, at.height, SIZE) if max(at.width, at.height) != SIZE else uv; geo.append((V, N, uv.astype(f32), T)); jobs.append((j, i, uv, T, V, N, *U[j]))
        sheet = np.zeros((SIZE * SIZE, 6), f32); have = np.zeros(SIZE * SIZE, bool)
        for px, o in p.imap(shade, jobs, chunksize=1): sheet[px] = o; have[px] = True
    sheet = sheet.reshape(SIZE, SIZE, 6); near = distance_transform_edt(~have.reshape(SIZE, SIZE), return_distances=False, return_indices=True); sheet = sheet[near[0], near[1]]
    n = np.clip(sheet[..., :3], -1, 1); n = np.sign(n) * np.sqrt(np.abs(n)); os.makedirs(dest, exist_ok=True); Image.fromarray((128 + n * 127).round().clip(0, 255).astype(np.uint8)).save(f'{dest}/n.jpg', quality=93, subsampling=0); Image.fromarray((sheet[..., 3:] * 255).round().clip(0, 255).astype(np.uint8)).save(f'{dest}/m.jpg', quality=88, subsampling=0)
    parts, buf = {}, b''
    for (j, i), (V, N, uv, T) in zip(keys, geo): parts.setdefault(j, []).append((suit.JOINTS[j][i], V - A(*suit.O.get(j, (0, 0, 0))), N, uv, T))
    head = {}
    for j, L in parts.items():
        nv = 0; pos, nor, uvs, tin, tri, plates = [], [], [], [], [], []
        for k, (pl, V, N, uv, T) in enumerate(L): pos.append(V); nor.append(N); uvs.append(uv); tin.append(np.stack([np.full(len(V), pl.tint), np.full(len(V), k)], 1)); tri.append(T + nv); nv += len(V); plates.append([pl.name, *[round(float(x), 4) for x in V.mean(0)]])
        pos = np.concatenate(pos); N = np.concatenate(nor); T = np.concatenate(tri); assert nv < 65536
        b = [(pos * 32000).round().astype(np.int16), (N * 32767).round().clip(-32767, 32767).astype(np.int16), (np.concatenate(uvs) * 65535).round().clip(0, 65535).astype(np.uint16), np.concatenate(tin).astype(np.uint8), T.astype(np.uint16)]; head[j] = dict(at=len(buf), v=nv, t=len(T), plates=plates)
        for x in b: buf += x.tobytes(); buf += b'\0' * (-len(buf) % 4)
    open(f'{dest}/suit.bin', 'wb').write(buf); json.dump(head, open(f'{dest}/suit.json', 'w'), separators=(',', ':')); print({j: h['t'] for j, h in head.items()}, 'tris', sum(h['t'] for h in head.values()), 'KB', len(buf) // 1024, [os.path.getsize(f'{dest}/{f}') // 1024 for f in ('n.jpg', 'm.jpg')])

if __name__ == '__main__':
    t = time.time(); names = sys.argv[2:] or list(suit.JOINTS); full = sys.argv[1] == 'bake'; f = f'{TMP}/{"low" if full else "mesh"}.pkl'; M = pickle.load(open(f, 'rb')) if os.path.exists(f) else {}
    M = {k: v for k, v in M.items() if k[0] not in names and k[0] in suit.JOINTS}; M |= build(names, 13000 if full else 30000); pickle.dump(M, open(f, 'wb')); print('meshed', round(time.time() - t, 1), flush=True)
    if full: bake(M, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/hero')); print(round(time.time() - t, 1), 's'); sys.exit()
    J, buf = [], b''
    for (j, i), (V, T, N) in sorted(M.items()):
        if i >= len(suit.JOINTS[j]): continue
        pl = suit.JOINTS[j][i]; J.append(dict(joint=j, name=pl.name, tint=pl.tint, v=len(V), t=len(T), at=len(buf), o=suit.O.get(j, (0, 0, 0)))); buf += V.tobytes() + N.tobytes() + T.tobytes()
    open(f'{TMP}/preview.bin', 'wb').write(buf); json.dump(J, open(f'{TMP}/preview.json', 'w')); print('tris', sum(x['t'] for x in J), {j: sum(x['t'] for x in J if x['joint'] == j) for j in suit.JOINTS}, round(time.time() - t, 1), 's')
