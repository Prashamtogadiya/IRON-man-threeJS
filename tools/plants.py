"""Builds trees and plants from free scans (Poly Haven, CC0): python tools/plants.py <folder with the scans> [names...] [out=folder]. Needs Blender 5, numpy, scipy, Pillow.
A scan has up to millions of leaf triangles. Its leaves are split into clumps, every clump is photographed onto two crossed cards, and thick wood stays a real (thinned) mesh.
  <name>_c.webp: leaf colour and outline.  <name>_n.jpg: which way each leaf faces, in the plant's own space.  <name>_w.jpg, _b.jpg: bark and its relief.  plants.bin, plants.json: cards and wood."""
import os, sys, glob, json, time, subprocess, tempfile
import numpy as np
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); TMP = os.path.join(tempfile.gettempdir(), 'riftward-plants'); EXE = os.environ.get('BLENDER') or next(iter(sorted(glob.glob(os.path.expanduser('~/Blender/app/*/blender.exe')), reverse=True)), 'blender')
# object: which model in the file. limb: wood thinner than this (metres) goes on the cards. hi, lo: clumps near and far. keep: only wood with this in its name stays a mesh. fold: how strongly leaves share the crown's light instead of their own
PLANTS = {
    'park': dict(file='jacaranda_tree', object='jacaranda_tree_LOD1', limb=.1, keep='trunk', hi=84, lo=10, wood=4200, wood2=260, px=2048, wpx=1024),
    'street': dict(file='tree_small_02', object='tree_small_02_LOD1', limb=.012, hi=60, lo=8, wood=2600, wood2=160, px=2048, wpx=1024),
    'fir': dict(file='fir_tree_01', object='fir_tree_01_a_LOD1', limb=.05, hi=74, lo=9, wood=900, wood2=60, px=2048, wpx=512, fold=.45),
    'fir2': dict(file='fir_tree_01', object='fir_tree_01_c_LOD1', limb=.05, hi=60, lo=8, wood=800, wood2=60, px=2048, wpx=512, fold=.45),
    'scrub': dict(file='searsia_burchellii', object='searsia_burchellii_medium_LOD1', limb=.02, hi=40, lo=6, wood=600, wood2=60, px=1024, wpx=512),
    'quiver': dict(file='quiver_tree_01', object='quiver_tree_01_LOD2', limb=0, hi=26, lo=5, wood=2600, wood2=300, px=1024, wpx=1024, solid=1),
}
def run(*a):
    r = subprocess.run([EXE, '-b', '--factory-startup', '--offline-mode', '--disable-autoexec', '--python-exit-code', '3', '-P', os.path.join(HERE, 'plants/scan.py'), '--', *map(str, a)], capture_output=True, text=True, errors='replace')
    if r.returncode: sys.exit(r.stdout[-1800:] + r.stderr[-1800:])
    return [l for l in r.stdout.splitlines() if l.startswith(('read', 'sheet', 'wood', 'bark'))]
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def groups(C, w, k, rnd):
    """Splits points into k compact clumps of similar weight."""
    s = rnd.choice(len(C), min(len(C), 30000), p=w / w.sum()); X = C[s]; M = [X[0]]
    for _ in range(k - 1): d = np.min([((X - m) ** 2).sum(1) for m in M[-1:]] + ([D] if len(M) > 1 else []), 0) if len(M) > 1 else ((X - M[0]) ** 2).sum(1); D = d; M.append(X[rnd.choice(len(X), p=d / d.sum())])
    M = np.array(M)
    from scipy.spatial import cKDTree
    for _ in range(30): a = cKDTree(M).query(X)[1]; M = np.array([X[a == i].mean(0) if (a == i).any() else X[rnd.integers(len(X))] for i in range(k)])
    return cKDTree(M).query(C)[1]
def shelf(sz, s, pad, n):
    """Rows of cells, tallest first; None when they do not fit."""
    q = np.ceil(sz * s + pad * 2).astype(int); o = np.argsort(-q[:, 1]); at = np.zeros((len(q), 2), int); x = y = h = 0
    for i in o:
        w, t = q[i]
        if w > n: return None
        if x + w > n: x, y, h = 0, y + h, 0
        if y + t > n: return None
        at[i] = x, y; x += w; h = max(h, t)
    return at, q
def build(name, src, out, threads):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt; from PIL import Image
    p, t0, D, rnd = PLANTS[name], time.time(), f'{TMP}/{name}', np.random.default_rng(3); os.makedirs(D, exist_ok=True); raw = f"{TMP}/{p['object']}.npz"; log = [] if os.path.exists(raw) else run('read', f"{src}/{p['file']}/{p['file']}.blend", p['object'], raw)
    z = np.load(raw); flip = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); V, T, U, N, m, info = flip(z['V']).astype(float), z['T'], z['U'], flip(z['N']), z['m'], json.loads(str(z['info'])); V[:, [0, 2]] -= 0; P = V[T]; ar = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2 + 1e-12; mid = P.mean(1); tall = V[:, 1].max(); n = len(V)
    # pieces that hang together: a leaf, a twig, a limb
    e = np.vstack([T[:, :2], T[:, 1:]]); _, lab = connected_components(coo_matrix((np.ones(len(e), bool), (e[:, 0], e[:, 1])), (n, n)), directed=False); L = np.unique(lab[T[:, 0]], return_inverse=True)[1]; k = L.max() + 1; A = np.bincount(L, ar); cen = np.stack([np.bincount(L, ar * mid[:, i]) for i in range(3)], 1) / A[:, None]; lo_, hi_ = np.full((k, 3), 1e9), np.full((k, 3), -1e9)
    for i in range(3): np.minimum.at(lo_, L, P[:, i]); np.maximum.at(hi_, L, P[:, i])
    long = np.linalg.norm(hi_ - lo_, axis=1) + 1e-9; thick = A / (2 * np.pi * long); bark = np.array([('trunk' in d['name'] or 'branch' in d['name'] or 'bark' in d['name'] or d['name'] == p['file']) and 'leaves' not in d['name'] and 'dead' not in d['name'] for d in info]); W = bark[m] & (thick[L] > p['limb'])
    if 'keep' in p: W &= np.array([p['keep'] in d['name'] for d in info])[m] # the rest of the wood goes on the cards
    if p.get('solid'): W = np.ones(len(T), bool) if not bark.all() else W
    leaf = ~W; X = {}
    if leaf.any():
        green = leaf & ~bark[m]; c0 = np.average(mid[green], axis=0, weights=ar[green]); rad = np.sqrt(np.average((mid[green] - c0) ** 2, axis=0, weights=ar[green])) * 1.8
        # how much sky each spot in the crown sees: leaf area on a grid, dimmed along rays
        g = max(rad.max() * 3 / 56, .02); o = mid.min(0) - g * 3; sh = np.ceil((mid.max(0) - o) / g + 4).astype(int); H = np.zeros(sh); np.add.at(H, tuple(((mid[leaf] - o) / g).astype(int).T), ar[leaf]); H = gaussian_filter(H / g ** 3, .8); see = np.zeros(sh); tot = 0; I = np.indices(sh).astype(float)
        for d in unit(np.array([[x, y, q] for x in (-1, 0, 1) for y in (-.35, .45, 1) for q in (-1, 0, 1) if (x, y, q) != (0, -.35, 0)], float)): w = .45 + max(d[1], 0); s = sum(map_coordinates(H, I + d[:, None, None, None] * t, order=1, mode='constant') for t in (1.2, 2.6, 4.4, 7, 11)) * g * 2.6; see += w * np.exp(-s * p.get('dim', .42)); tot += w
        see /= tot; opens = map_coordinates(see, ((P[leaf].reshape(-1, 3) - o) / g).T, order=1, mode='nearest').reshape(-1, 3); opens = np.clip((opens - .06) / .62, 0, 1) ** .8 * .74 + .26
        crown = unit((P[leaf] - c0) / rad + np.array([0, .25, 0])); Nl = N[leaf]; Nl = Nl * np.where((Nl * crown).sum(-1, keepdims=True) < 0, -1, 1); f = p.get('fold', .6); Nl = unit(crown * f + unit(Nl) * (1 - f)); keep = np.unique(L[leaf]); back = np.zeros(k, int); back[keep] = np.arange(len(keep)); Ll = back[L[leaf]]; Pl = P[leaf]; cards, parts, sizes = [], [], []
        for tag, K in (('hi', p['hi']), ('lo', p['lo'])):
            at = groups(cen[keep] * [1, 1.15, 1], A[keep], K, rnd)[Ll]
            for c in range(K):
                i = np.where(at == c)[0]
                if not len(i): continue
                w = ar[leaf][i]; q = Pl[i].reshape(-1, 3); w3 = np.repeat(w, 3); mu = np.average(q, axis=0, weights=w3); ev, E = np.linalg.eigh(np.cov((q - mu).T, aweights=w3)); a = E[:, 2]
                for nn in (E[:, 0], E[:, 1]): # two crossed cards that share the long axis; upright ones keep their picture upright
                    b = np.cross(nn, a); x, y = (b, a) if abs(a[1]) >= abs(b[1]) else (a, b); y = y * np.sign(y[1] + 1e-9); x = np.cross(y, nn); u, v, d = (q - mu) @ x, (q - mu) @ y, (q - mu) @ nn; r = np.array([u.min(), v.min(), u.max(), v.max()]); cards.append((tag, mu, x, y, r)); sizes.append([r[2] - r[0], r[3] - r[1]]); parts.append((i, np.stack([u - r[0], v - r[1], d], 1)))
        # one sheet for all; the far cards are small on screen and get less of it
        n_, pad, sizes = p['px'], 3, np.array(sizes); far = np.array([c[0] == 'lo' for c in cards]); near = sizes[~far].max(); sz = np.where(far[:, None], sizes * .42, sizes); a, b = 1., n_ / near
        for _ in range(24):
            s = (a + b) / 2; a, b = (s, b) if shelf(sz, s, pad, n_) else (a, s)
        cell, _ = shelf(sz, a, pad, n_); Q, S = [], {'hi': [], 'lo': []}
        for (tag, mu, x, y, r), (i, q), c, f_ in zip(cards, parts, cell, far): s = a * (.42 if f_ else 1); at = (c + pad + .5) / n_; Q.append(np.stack([at[0] + q[:, 0] * s / n_, at[1] + q[:, 1] * s / n_, q[:, 2] * s / n_], 1)); half = (np.array([r[2] - r[0], r[3] - r[1]]) + 2 * pad / s) / 2; ctr = mu + x * (r[0] + r[2]) / 2 + y * (r[1] + r[3]) / 2; u0 = (c + .5) / n_; S[tag].append(np.r_[ctr, x * half[0], y * half[1], u0, u0 + 2 * half * s / n_])
        idx = np.concatenate([i for i, _ in parts]); X = dict(P=np.concatenate(Q).reshape(-1, 3, 3), PU=U[leaf][idx], Pm=m[leaf][idx], PN=Nl[idx], PO=opens[idx]); log.append(f"{len(S['hi'])} near cards, {len(S['lo'])} far, {tall / 1:.1f} m tall, {100 / a:.2f} cm a point")
    else: X = dict(P=np.zeros((0, 3, 3)), PU=[], Pm=[], PN=[], PO=[]); S = {'hi': [], 'lo': []}
    t1 = time.time(); wu, wt = np.unique(T[W], return_inverse=True); np.savez(f'{D}/in.npz', **X, W=V[wu], WT=wt.reshape(-1, 3), WU=U[W], Wm=m[W], wood=p['wood'], wood2=p['wood2'], wpx=p['wpx'], tall=tall, info=json.dumps(info)); log += run('shoot', f'{D}/in.npz', D, p['px'], threads); t2 = time.time()
    # ---- pictures
    srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); save = lambda a, f, **k: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{name}_{f}', **k)
    if len(X['P']):
        c, q = np.load(f'{D}/c.npy').astype(np.float32), np.load(f'{D}/n.npy').astype(np.float32); al = c[..., 3]; ok = al > .25; near = distance_transform_edt(~ok, return_distances=False, return_indices=True); fill = lambda v: v[near[0], near[1]]; rgb = fill(c[..., :3] / np.maximum(al, 1e-3)[..., None]); nr = fill(q[..., :3] / np.maximum(q[..., 3], 1e-3)[..., None])
        save(np.dstack([srgb(rgb), al]), 'c.webp', quality=86, alpha_quality=92, method=5, exact=True); save(nr, 'n.jpg', quality=88, subsampling=0)
    w = {}
    if W.any():
        save(srgb(np.load(f'{D}/wc.npy')[..., :3].astype(np.float32)), 'w.jpg', quality=88); b = np.load(f'{D}/wn.npy')[..., :3].astype(np.float32); b[b[..., 2] < .62] = .5, .5, 1; save(b, 'b.jpg', quality=88, subsampling=0) # where limbs cross, the bake sees the wrong one
        for tag in ('wood', 'wood2'): q = np.load(f'{D}/{tag}.npz'); R = np.round(np.hstack([q['P'], q['N'], q['U']]) * 4096).astype(int); u, inv = np.unique(R, axis=0, return_inverse=True); w[tag] = (u / 4096, inv.ravel())
    import pickle; pickle.dump(dict(cards=S, wood=w, tall=tall, wide=float(np.abs(V[:, [0, 2]]).max())), open(f'{D}/done.pkl', 'wb')); print(name, *log, f'| clumps {t1 - t0:.0f} s, photos {t2 - t1:.0f} s, saved {time.time() - t2:.0f} s', sum(os.path.getsize(f) for f in glob.glob(f'{out}/{name}_*')) // 1024, 'KB', flush=True)
def pack(out):
    import pickle; J, B, at = {}, [], 0
    def put(a, t):
        nonlocal at; assert t != '<u2' or np.max(a) < 65536, 'wood is too heavy: raise limb'; b = np.asarray(a, t).tobytes(); b += bytes(-len(b) % 4); B.append(b); at += len(b); return [at - len(b), int(np.size(a))]
    for n in PLANTS:
        f = f'{TMP}/{n}/done.pkl'
        if not os.path.exists(f): continue
        d = pickle.load(open(f, 'rb')); J[n] = dict(tall=round(float(d['tall']), 3), wide=round(d['wide'], 3), cards={k: put(np.ravel(v), '<f4') for k, v in d['cards'].items() if len(v)}, wood={k: dict(at=put(v[0].ravel(), '<f4'), tri=put(v[1], '<u2')) for k, v in d['wood'].items()})
    open(f'{out}/plants.bin', 'wb').write(b''.join(B)); json.dump(J, open(f'{out}/plants.json', 'w'), separators=(',', ':')); print('packed', *J, at // 1024, 'KB')
if __name__ == '__main__':
    out = next((a[4:] for a in sys.argv if a.startswith('out=')), os.path.join(HERE, '../public/assets/plants')); a = [x for x in sys.argv[1:] if not x.startswith('out=')]; src, names = a[0], a[1:] or list(PLANTS); os.makedirs(out, exist_ok=True)
    for n in names:
        if n != 'pack': build(n, src, out, int(os.environ.get('CPU', 4)))
    pack(out)
