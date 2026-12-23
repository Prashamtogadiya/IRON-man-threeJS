"""Moves the CC0 'Universal Animation Library' (Quaternius) onto the suit's joints.  moves.py <gltf> <bin>
Every source bone is measured in the T-pose; the turn it makes from there is applied to the matching suit joint."""
import sys, os, json, numpy as np
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
g = json.load(open(sys.argv[1], encoding='utf8')); raw = open(sys.argv[2], 'rb').read()
def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = NC[a['type']]; return np.frombuffer(raw, CT[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
def mul(a, b): x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
conj = lambda q: q * np.array([-1, -1, -1, 1.]); rotv = lambda q, v: mul(mul(q, np.append(v, 0.)), conj(q))[..., :3]
N = g['nodes']; ID = {n['name']: i for i, n in enumerate(N)}; PAR = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
def sample(anim, t):
    loc = {i: [np.array(n.get('translation', [0, 0, 0.])), np.array(n.get('rotation', [0, 0, 0, 1.]))] for i, n in enumerate(N)}
    for c in anim['channels']:
        s = anim['samplers'][c['sampler']]; T, V = acc(s['input'])[:, 0], acc(s['output']).astype(float); k = int(np.clip(np.searchsorted(T, t) - 1, 0, len(T) - 1)); j = min(k + 1, len(T) - 1); f = 0 if j == k else np.clip((t - T[k]) / (T[j] - T[k]), 0, 1); a, b = V[k], V[j]; p = c['target']['path']
        if p == 'scale': continue
        if p == 'rotation' and a @ b < 0: b = -b
        v = a + (b - a) * f; loc[c['target']['node']][0 if p == 'translation' else 1] = v / np.linalg.norm(v) if p == 'rotation' else v
    W = {}
    def w(i):
        if i not in W:
            t_, q = loc[i]
            if i in PAR: P, Q = w(PAR[i]); W[i] = (P + rotv(Q, t_), mul(Q, q))
            else: W[i] = (t_, q)
        return W[i]
    return {n: w(i) for n, i in ID.items()}
def basis(y, z): y = y / np.linalg.norm(y); x = np.cross(y, z); x /= np.linalg.norm(x); return np.stack([x, y, np.cross(x, y)], 1)
def q_of(M):
    w = np.sqrt(max(0, 1 + M[0, 0] + M[1, 1] + M[2, 2])) / 2
    if w > 1e-3: return np.array([(M[2, 1] - M[1, 2]) / (4 * w), (M[0, 2] - M[2, 0]) / (4 * w), (M[1, 0] - M[0, 1]) / (4 * w), w])
    i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(1 + M[i, i] - M[j, j] - M[k, k]) * 2; q = np.zeros(4); q[i] = s / 4; q[j] = (M[j, i] + M[i, j]) / s; q[k] = (M[k, i] + M[i, k]) / s; q[3] = (M[k, j] - M[j, k]) / s; return q
A = {a['name']: a for a in g['animations']}; rest = sample(A['A_TPose'], 0); P = lambda n: rest[n][0]
# which source bone drives which joint, and how the suit's own resting limb lies: y axis up the limb, z axis to the front
S = 'DEF-'; BONE = {'legs': 'hips', 'torso': 'spine.001', 'chest': 'spine.003', 'head': 'head'}
for s in 'LR': BONE |= {f'arm{s}': f'upper_arm.{s}', f'fore{s}': f'forearm.{s}', f'hand{s}': f'hand.{s}', f'thigh{s}': f'thigh.{s}', f'shin{s}': f'shin.{s}', f'foot{s}': f'foot.{s}', f'fing{s}': f'f_middle.01.{s}', f'tip{s}': f'f_middle.02.{s}'}
PARENT = {'legs': None, 'torso': None, 'chest': 'torso', 'head': 'chest', 'armL': 'chest', 'armR': 'chest', 'foreL': 'armL', 'foreR': 'armR', 'handL': 'foreL', 'handR': 'foreR', 'fingL': 'handL', 'fingR': 'handR', 'tipL': 'fingL', 'tipR': 'fingR', 'thighL': 'legs', 'thighR': 'legs', 'shinL': 'thighL', 'shinR': 'thighR', 'footL': 'shinL', 'footR': 'shinR'}
front = np.array([0, 0, 1.]); OFF = {}
for j, b in BONE.items():
    s = j[-1]; q = rest[S + b][1]
    if j[:-1] in ('arm', 'fore', 'hand', 'fing', 'tip'): # T-pose: arm out to the side, palm down. Suit: arm down; its palm faces the front (z)
        a, e = {'arm': ('upper_arm', 'forearm'), 'fore': ('forearm', 'hand'), 'hand': ('hand', 'f_middle.01'), 'fing': ('hand', 'f_middle.01'), 'tip': ('f_middle.01', 'f_middle.02')}[j[:-1]]; d = P(f'{S}{e}.{s}') - P(f'{S}{a}.{s}'); M = basis(-d, np.array([0, -1., 0]) if j[:-1] in ('hand', 'fing', 'tip') else front)
    elif j[:-1] in ('thigh', 'shin'): a, e = {'thigh': ('thigh', 'shin'), 'shin': ('shin', 'foot')}[j[:-1]]; M = basis(P(f'{S}{a}.{s}') - P(f'{S}{e}.{s}'), front)
    else: M = np.eye(3)
    OFF[j] = mul(conj(q), q_of(M)) # turns a source bone's world rotation into the joint's world rotation
LEG = P('DEF-thigh.L')[1] - P('DEF-foot.L')[1]; HIP = P('DEF-hips')[1]; order = list(PARENT); out = {}; buf = b''; FPS = 30
WANT = dict(walk='Walk_Loop', stroll='Walk_Formal_Loop', jog='Jog_Fwd_Loop', sprint='Sprint_Loop', idle='Idle_Loop', talk='Idle_Talking_Loop', jab='Punch_Jab', cross='Punch_Cross', guard='Punch_Enter', swing='Sword_Attack', hitc='Hit_Chest', hith='Hit_Head', jump='Jump_Start', fall='Jump_Loop', land='Jump_Land', roll='Roll', pick='PickUp_Table', push='Push_Loop', use='Interact', fix='Fixing_Kneeling', sit='Sitting_Idle_Loop', crouch='Crouch_Idle_Loop', die='Death01', cast='Spell_Simple_Shoot', dance='Dance_Loop', torch='Idle_Torch_Loop')
for name, src in WANT.items():
    a = A[src]; T = max(float(acc(s['input']).max()) for s in a['samplers']); n = max(2, int(round(T * FPS)) + 1); Q = np.zeros((n, len(order), 4)); H = np.zeros((n, 3)); feet = np.zeros((n, 2, 3))
    for f in range(n):
        w = sample(a, T * f / (n - 1)); G = {j: mul(w[S + b][1], OFF[j]) for j, b in BONE.items()}; H[f] = (w['DEF-hips'][0] - P('DEF-hips')) / LEG; feet[f] = [(w[f'DEF-foot.{s}'][0] - w['DEF-hips'][0]) / LEG for s in 'LR']
        for k, j in enumerate(order): Q[f, k] = G[j] if PARENT[j] is None else mul(conj(G[PARENT[j]]), G[j])
    for f in range(1, n): m = (Q[f] * Q[f - 1]).sum(-1) < 0; Q[f][m] *= -1
    y = feet[:, :, 1] + H[:, None, 1]; dz = -np.diff(feet[:, :, 2], axis=0) * (n - 1) / T; on = (y[:-1] < y.min() + .07) & (dz > .3); gait = float(np.median(dz[on])) if on.any() and src.endswith('Loop') else 0.
    out[name] = dict(t=round(T, 4), n=n, at=len(buf), loop=src.endswith('Loop'), gait=round(gait, 3)); buf += np.concatenate([Q.reshape(n, -1), np.clip(H, -1, 1)], 1).__mul__(32767).round().astype(np.int16).tobytes()
    print(name, out[name])
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/hero'); open(f'{D}/moves.bin', 'wb').write(buf); json.dump(dict(order=order, clips=out), open(f'{D}/moves.json', 'w'), separators=(',', ':')); print(len(buf) // 1024, 'KB')
