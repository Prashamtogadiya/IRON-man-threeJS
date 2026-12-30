"""Puts recorded people on the suit's joints: walking and running.  python tools/mocap.py <folder with the .bvh files>
Recordings: Carnegie Mellon University motion capture database (mocap.cs.cmu.edu, free for any use, created with funding from NSF EIA-0196217), in the BVH version by Bruce Hahne.
The first picture of each file is a T-pose. The turn a bone makes from there is given to the matching joint. Clips are added to public/assets/hero/moves.*; those of the same name are replaced."""
import sys, os, json
import numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/hero'); SRC = sys.argv[1]; UNIT = .0254 / .45; FPS = 30
# name: file (or several to pick the cleanest from), kind, seconds to use (None: all). loop: one whole stride. even: half a stride and its mirror image, so left and right are alike.
WANT = {'walk': ('104_19', 'loop', (2.2, 5.6)), 'jog': ('35_20', 'even', None), 'run': ('09_01', 'even', None), 'sprint': ('104_48', 'even', None)} # upright runners; many others lean forward by 35 degrees and look hunted in armour
def load(f):
    t = open(f).read().split(); i = 0; J, st, cur = [], [], -1
    while t[i] != 'MOTION':
        w = t[i]
        if w in ('ROOT', 'JOINT', 'End'): J.append(dict(n=t[i + 1] if w != 'End' else J[cur]['n'] + '_end', p=st[-1] if st else -1, c=[])); cur = len(J) - 1; i += 2
        elif w == '{': st.append(cur); i += 1
        elif w == '}': st.pop(); i += 1
        elif w == 'OFFSET': J[st[-1]]['o'] = np.array(list(map(float, t[i + 1:i + 4]))); i += 4
        elif w == 'CHANNELS': n = int(t[i + 1]); J[st[-1]]['c'] = t[i + 2:i + 2 + n]; i += 2 + n
        else: i += 1
    n = int(t[i + 2]); dt = float(t[i + 5]); return J, dt, np.array(list(map(float, t[i + 6:]))).reshape(n, -1)
def turn(a, c):
    s, k, o, l = np.sin(a), np.cos(a), 0 * a, 0 * a + 1; R = {'X': [[l, o, o], [o, k, -s], [o, s, k]], 'Y': [[k, o, s], [o, l, o], [-s, o, k]], 'Z': [[k, -s, o], [s, k, o], [o, o, l]]}[c]; return np.stack([np.stack(r, -1) for r in R], -2)
def pose(J, V):
    k = 0; P, R = [], []; n = len(V)
    for j in J:
        T = np.tile(j['o'], (n, 1)).astype(float); M = np.tile(np.eye(3), (n, 1, 1))
        for c in j['c']:
            v = V[:, k]; k += 1
            if c.endswith('position'): T[:, 'XYZ'.index(c[0])] = v
            else: M = M @ turn(np.radians(v), c[0])
        p = j['p']; P.append(T if p < 0 else P[p] + np.einsum('nij,nj->ni', R[p], T)); R.append(M if p < 0 else R[p] @ M)
    return {j['n']: P[i] for i, j in enumerate(J)}, {j['n']: R[i] for i, j in enumerate(J)}
def basis(y, z): y = y / np.linalg.norm(y); x = np.cross(y, z); x /= np.linalg.norm(x); return np.stack([x, y, np.cross(x, y)], 1)
def quat(M):
    out = []
    for m in M: K = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m.trace()]]) / 3; w, v = np.linalg.eigh(K); q = v[:, -1]; out.append(q if q[3] >= 0 else -q)
    return np.array(out) # x, y, z, w
BONE = {'legs': 'Hips', 'torso': 'Spine', 'chest': 'Spine1', 'head': 'Head'}
for s, S in (('L', 'Left'), ('R', 'Right')): BONE |= {f'arm{s}': f'{S}Arm', f'fore{s}': f'{S}ForeArm', f'hand{s}': f'{S}Hand', f'thigh{s}': f'{S}UpLeg', f'shin{s}': f'{S}Leg', f'foot{s}': f'{S}Foot'}
NEXT = {'arm': 'ForeArm', 'fore': 'Hand', 'hand': 'HandIndex1', 'thigh': 'Leg', 'shin': 'Foot'}
PARENT = {'legs': None, 'torso': None, 'chest': 'torso', 'head': 'chest'} | {f'{a}{s}': (f'{b}{s}' if b not in ('chest', 'legs') else b) for s in 'LR' for a, b in (('arm', 'chest'), ('fore', 'arm'), ('hand', 'fore'), ('fing', 'hand'), ('tip', 'fing'), ('thigh', 'legs'), ('shin', 'thigh'), ('foot', 'shin'))}
FRONT = np.array([0, 0, 1.])
def mirror(X, names):
    """The same pose with left and right exchanged."""
    Y = X.copy(); at = {j: i for i, j in enumerate(names)}
    for j, i in at.items(): k = at[j[:-1] + {'L': 'R', 'R': 'L'}[j[-1]]] if j[-1] in 'LR' else i; Y[..., i * 4:i * 4 + 4] = X[..., k * 4:k * 4 + 4] * np.array([1, -1, -1, 1.])
    return Y
def near(A, B): # the same turn can be written with either sign
    A = A.copy()
    for k in range(0, A.shape[-1], 4): d = (A[..., k:k + 4] * B[..., k:k + 4]).sum(-1, keepdims=True); A[..., k:k + 4] *= np.where(d < 0, -1, 1)
    return A
def mend(q):
    """No ankle turns by more than 75 degrees. Where a marker slipped, the foot goes smoothly from the last good picture to the next one, toes pointing a little."""
    q = near(q, np.tile([0, 0, 0, 1.], (len(q), 1))); bad = 2 * np.degrees(np.arccos(np.clip(np.abs(q[:, 3]), 0, 1))) > 75; bad = np.convolve(bad, np.ones(9), 'same') > 0; good = np.flatnonzero(~bad)
    if not bad.any() or not len(good): return q
    i = 0
    while i < len(q):
        if not bad[i]: i += 1; continue
        j = i
        while j < len(q) and bad[j]: j += 1
        a, b = q[i - 1] if i else q[min(j, len(q) - 1)], q[j] if j < len(q) else q[i - 1]
        for k in range(i, j): f = (k - i + 1) / (j - i + 1); v = near(a, b) * (1 - f) + b * f; v[0] += .21 * np.sin(np.pi * f); q[k] = v / np.linalg.norm(v)
        i = j
    return q
def smooth(X, k):
    for _ in range(k): X[1:-1] = (X[:-2] + 2 * X[1:-1] + X[2:]) / 4
    return X
def fit(file, kind, span):
    J, dt, V = load(f'{SRC}/{file}.bvh'); P, R = pose(J, V); G = {}
    for j, b in BONE.items():
        r = R[b][0]; side = {'L': 'Left', 'R': 'Right'}.get(j[-1]) if j[:-1] in NEXT else None
        M = basis(P[b][0] - P[side + NEXT[j[:-1]]][0], np.array([0, -1., 0]) if j[:-1] == 'hand' else FRONT) if side else np.eye(3); G[j] = R[b] @ r.T @ M
    leg = np.linalg.norm(P['LeftUpLeg'][0] - P['LeftLeg'][0]) + np.linalg.norm(P['LeftLeg'][0] - P['LeftFoot'][0]); rest = P['Hips'][0, 1] - P['LeftFoot'][0, 1]; a, b = (3, len(V)) if span is None else (int(span[0] / dt), min(len(V), int(span[1] / dt)))
    hips = P['Hips'][a:b].copy(); feet = np.stack([P['LeftFoot'][a:b], P['RightFoot'][a:b]], 1); toes = np.stack([P['LeftToeBase'][a:b], P['RightToeBase'][a:b]], 1); G = {j: g[a:b] for j, g in G.items()}; floor = np.percentile(feet[..., 1], 2)
    # which way it goes becomes straight ahead
    go = hips[-1] - hips[0] if kind != 'once' else smooth(hips.copy(), 40)[min(len(hips) - 1, 60)] - hips[0] if np.linalg.norm(hips[60, [0, 2]] - hips[0, [0, 2]]) > 3 else hips[-1] - hips[0]; w = -np.arctan2(go[0], go[2]); Y = turn(np.array([w]), 'Y')[0]
    hips, feet, toes = hips @ Y.T, feet @ Y.T, toes @ Y.T; G = {j: Y @ g for j, g in G.items()}; Q = {j: quat(np.swapaxes(G[PARENT[j]], 1, 2) @ g if PARENT[j] else g) for j, g in G.items()}; Q['footL'], Q['footR'] = mend(Q['footL']), mend(Q['footR']); F = np.concatenate([Q[j] for j in Q], 1)
    for i in range(1, len(F)):
        for k in range(0, F.shape[1], 4):
            if F[i, k:k + 4] @ F[i - 1, k:k + 4] < 0: F[i, k:k + 4] *= -1
    n = len(F); speed = np.gradient(smooth(hips.copy(), 60), dt, axis=0); lo, hi = 0, n - 1; gait = 0.
    if kind == 'even':
        names = list(Q); best = 9e9; vel = np.gradient(F, axis=0) * 6; fm, vm = mirror(F, names), mirror(vel, names)
        for p in range(int(.24 / dt), min(n - 4, int(.6 / dt))):
            for s in range(6, n - p - 6):
                g = near(fm[s], F[s + p]); e = ((g - F[s + p]) ** 2).sum() + ((vm[s] * np.repeat(np.sign((fm[s] * F[s + p]).reshape(-1, 4).sum(1)), 4) - vel[s + p]) ** 2).sum() + 3 * ((hips[s, 1] - hips[s + p, 1]) / leg) ** 2
                if e < best: best, lo, hi = e, s, s + p
        m = hi - lo; k = np.arange(m)[:, None] / m; A = F[lo:hi] + (near(fm[lo], F[hi]) - F[hi]) * k; B = near(mirror(A, names), np.repeat(A[-1:], m, 0)); F = np.concatenate([A, B]); h = hips[lo:hi + 1].copy(); move = (h[-1] - h[0]) / (m * dt); gait = np.linalg.norm(move[[0, 2]]) / leg
        y = h[:m, 1] + (h[0, 1] - h[m, 1]) * k[:, 0]; z = h[:m, 2] - move[2] * np.arange(m) * dt; x = h[:m, 0] - (h[0, 0] + h[m, 0]) / 2; h = np.stack([np.concatenate([x, -x]), np.concatenate([y, y]), np.concatenate([z, z])], 1); f = feet[lo:hi, :] - hips[lo:hi, None]; low = np.concatenate([feet[lo:hi, 0, 1], feet[lo:hi, 1, 1]]) - floor; ahead = np.concatenate([f[:, 0, 2], f[:, 1, 2]])
        land = int(np.argmax(ahead * (low < .16 * leg))); F = np.roll(F, -land, 0); h = np.roll(h, -land, 0); F = np.concatenate([F, F[:1]]); h = np.concatenate([h, h[:1]]); h[:, [0, 2]] -= h[:, [0, 2]].mean(0); T = 2 * m * dt
        for i in range(1, len(F)): F[i] = near(F[i], F[i - 1])
    elif kind == 'loop': # one full stride that ends as it began, starting when the left foot lands
        best = 9e9; vel = np.gradient(F, axis=0) * 6
        for p in range(int(.5 / dt), min(n - 4, int(1.4 / dt))):
            for s in range(0, n - p, 2):
                e = ((F[s] - F[s + p]) ** 2).sum() + ((vel[s] - vel[s + p]) ** 2).sum() + 3 * ((hips[s, 1] - hips[s + p, 1]) / leg) ** 2
                if e < best: best, lo, hi = e, s, s + p
        m = hi - lo; k = np.arange(m)[:, None] / m; F = F[lo:hi] + (F[lo] - F[hi]) * k ; h = hips[lo:hi].copy(); move = (hips[hi] - hips[lo]) / (m * dt); h -= move * (np.arange(m)[:, None] * dt); h += (hips[lo] - hips[hi] + move * m * dt) * k; f = feet[lo:hi] - hips[lo:hi, None]; gait = np.linalg.norm(move[[0, 2]]) / leg
        low = feet[lo:hi, 0, 1] - floor; ahead = f[:, 0, 2]; land = int(np.argmax(ahead * (low < .12 * leg))); F = np.roll(F, -land, 0); h = np.roll(h, -land, 0); F = np.concatenate([F, F[:1]]); h = np.concatenate([h, h[:1]]); h[:, [0, 2]] -= h[:, [0, 2]].mean(0); T = m * dt
    else: h = hips - hips[:1] * np.array([1, 0, 1.]); T = (n - 1) * dt; best = 0
    H = np.stack([h[:, 0] / leg, (h[:, 1] - floor - rest) / leg, h[:, 2] / leg if kind != 'once' else 0 * h[:, 2]], 1); t = np.linspace(0, len(F) - 1, max(2, int(round(T * FPS)) + 1)); at = lambda X: np.stack([np.interp(t, np.arange(len(X)), X[:, i]) for i in range(X.shape[1])], 1); F, H = at(F), at(H)
    if kind != 'once': H[:, 0] -= H[:, 0].mean()
    return {j: F[:, i * 4:i * 4 + 4] / np.linalg.norm(F[:, i * 4:i * 4 + 4], axis=1, keepdims=True) for i, j in enumerate(Q)}, H, T, gait, best, file
meta = json.load(open(f'{D}/moves.json')); raw = np.fromfile(f'{D}/moves.bin', '<i2'); order = meta['order']; W = len(order) * 4 + 3; clips = {k: (c, raw[c['at'] // 2:c['at'] // 2 + c['n'] * W].reshape(-1, W)) for k, c in meta['clips'].items()}
for name, (file, kind, span) in WANT.items():
    Q, H, T, gait, err, file = min((fit(f, kind, span) for f in file.split()), key=lambda r: r[4]); n = len(H); X = np.zeros((n, W)); X[:, 3:len(order) * 4:4] = 1
    for i, j in enumerate(order):
        if j in Q: X[:, i * 4:i * 4 + 4] = Q[j]
        else: x = -.45 if j.startswith('fing') else -.6; X[:, i * 4] = np.sin(x / 2); X[:, i * 4 + 3] = np.cos(x / 2) # fingers were not recorded: loosely closed
    X[:, -3:] = np.clip(H, -1, 1); clips[name] = (dict(t=round(T, 4), n=n, at=0, loop=kind != 'once', gait=round(float(gait), 3)), (X * 32767).round().astype('<i2')); print(name, file, clips[name][0], 'mismatch', round(float(err), 4), 'speed for a 0.945 m leg', round(gait * .945, 2), 'hips', H[:, 1].min().round(3), H[:, 1].max().round(3))
buf = b''
for k, (c, x) in clips.items(): c['at'] = len(buf); buf += x.tobytes()
open(f'{D}/moves.bin', 'wb').write(buf); json.dump(dict(order=order, clips={k: c for k, (c, _) in clips.items()}), open(f'{D}/moves.json', 'w'), separators=(',', ':')); print(len(buf) // 1024, 'KB')
