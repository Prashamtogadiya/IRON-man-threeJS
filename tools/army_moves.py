"""Moves recorded clips onto the joints of the Hollow Guard:  python tools/army_moves.py <folder with the .glb files> [out folder]
The clips are the CC0 human animations of Mesh2Motion (github.com/Mesh2Motion/mesh2motion-app, static/assets/human/animations), one per file plus rest-pose.glb.
Every source bone is measured in the rest pose; the turn it makes from there is given to the matching joint. Walks start with the left heel, so that they can be mixed, and carry their own speed."""
import sys, os, json, struct, subprocess, numpy as np
D = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/army'); os.makedirs(OUT, exist_ok=True); FPS = 30
UNPACK = '''import { MeshoptDecoder as M } from 'three/examples/jsm/libs/meshopt_decoder.module.js'; import { readFileSync as r, writeFileSync as w, readdirSync } from 'node:fs'; await M.ready; const d = process.argv[1];
for (const f of readdirSync(d).filter((f) => f.endsWith('.glb'))) { const b = r(d + '/' + f), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), out = Buffer.alloc(g.buffers.at(-1).byteLength);
  for (const v of g.bufferViews) { const e = v.extensions.EXT_meshopt_compression, t = new Uint8Array(e.count * e.byteStride); M.decodeGltfBuffer(t, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter); out.set(t, v.byteOffset || 0); } w(d + '/' + f.slice(0, -4) + '.raw', out); }''' # the files are packed tight; three.js brings the unpacker
subprocess.run(['node', '--input-type=module', '-e', UNPACK, os.path.abspath(D)], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), check=True)
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}; A = lambda *a: np.array(a, float)
class Glb:
    def __init__(s, f): b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.g = json.loads(b[20:20 + n]); s.raw = open(f[:-4] + '.raw', 'rb').read(); s.N = s.g['nodes']; s.PAR = {c: i for i, x in enumerate(s.N) for c in x.get('children', [])}; s.a = s.g['animations'][0]; s.K = [(c['target']['node'], c['target']['path'], s.acc(q['input'])[:, 0].astype(float), s.acc(q['output']).astype(float)) for c in s.a['channels'] for q in (s.a['samplers'][c['sampler']],)]; s.T = max(k[2].max() for k in s.K)
    def acc(s, i): a = s.g['accessors'][i]; v = s.g['bufferViews'][a['bufferView']]; n = NC[a['type']]; t, k = {5126: (np.float32, 1), 5122: (np.int16, 32767), 5120: (np.int8, 127)}[a['componentType']]; q = v.get('byteStride', n * np.dtype(t).itemsize); b = np.frombuffer(s.raw, np.uint8, q * (a['count'] - 1) + n * np.dtype(t).itemsize, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return np.stack([np.frombuffer(b[i * q:i * q + n * np.dtype(t).itemsize].tobytes(), t) for i in range(a['count'])]) / k
    def at(s, t):
        loc = {i: [A(*n.get('translation', [0, 0, 0])), A(*n.get('rotation', [0, 0, 0, 1]))] for i, n in enumerate(s.N)}
        for node, p, T, V in s.K:
            if p == 'scale': continue
            k = int(np.clip(np.searchsorted(T, t) - 1, 0, len(T) - 1)); j = min(k + 1, len(T) - 1); f = 0 if j == k else np.clip((t - T[k]) / (T[j] - T[k]), 0, 1); a, b = V[k], V[j]; b = -b if p == 'rotation' and a @ b < 0 else b; v = a + (b - a) * f; loc[node][0 if p == 'translation' else 1] = v / np.linalg.norm(v) if p == 'rotation' else v
        W = {}
        def w(i):
            if i not in W:
                t_, q = loc[i]
                if i in s.PAR: P, Q = w(s.PAR[i]); W[i] = (P + rot(Q, t_), mul(Q, q))
                else: W[i] = (t_, q)
            return W[i]
        return {n['name']: w(i) for i, n in enumerate(s.N)}
def mul(a, b): x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
conj = lambda q: q * A(-1, -1, -1, 1); rot = lambda q, v: mul(mul(q, np.append(v, 0.)), conj(q))[..., :3]
def basis(y, z): y = y / np.linalg.norm(y); x = np.cross(y, z); x /= np.linalg.norm(x); return np.stack([x, y, np.cross(x, y)], 1)
def q_of(M):
    w = np.sqrt(max(0, 1 + np.trace(M))) / 2
    if w > 1e-3: return A((M[2, 1] - M[1, 2]) / (4 * w), (M[0, 2] - M[2, 0]) / (4 * w), (M[1, 0] - M[0, 1]) / (4 * w), w)
    i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(1 + M[i, i] - M[j, j] - M[k, k]) * 2; q = np.zeros(4); q[i] = s / 4; q[j] = (M[j, i] + M[i, j]) / s; q[k] = (M[k, i] + M[i, k]) / s; q[3] = (M[k, j] - M[j, k]) / s; return q
R = Glb(f'{D}/rest-pose.glb').at(0); P = lambda n: R[n][0]
BONE = {'legs': 'pelvis', 'torso': 'spine_02', 'chest': 'spine_03', 'head': 'head'}
for s in 'LR': l = s.lower(); BONE |= {f'clav{s}': f'clavicle_{l}', f'arm{s}': f'upperarm_{l}', f'fore{s}': f'lowerarm_{l}', f'hand{s}': f'hand_{l}', f'fing{s}': f'middle_01_{l}', f'tip{s}': f'middle_02_{l}', f'thigh{s}': f'thigh_{l}', f'shin{s}': f'calf_{l}', f'foot{s}': f'foot_{l}'}
PARENT = {'legs': None, 'torso': 'legs', 'chest': 'torso', 'head': 'chest'} | {f'{j}{s}': (f'{p}{s}' if p[0] != '=' else p[1:]) for s in 'LR' for j, p in (('clav', '=chest'), ('arm', 'clav'), ('fore', 'arm'), ('hand', 'fore'), ('fing', 'hand'), ('tip', 'fing'), ('thigh', '=legs'), ('shin', 'thigh'), ('foot', 'shin'))}
# the soldier's own bones, so that the feet are measured where his feet are
SPOT = {'legs': A(0, 0, 0), 'thighL': A(.1, -.01, 0), 'shinL': A(.1, -.46, 0), 'footL': A(.1, -.9, 0)}; front = A(0, 0, 1); OFF = {}
for j, b in BONE.items():
    k, l = j[:-1], j[-1].lower(); q = R[b][1]
    if k in ('arm', 'fore', 'hand', 'fing', 'tip'): # at rest the source arm points out to the side with the palm down; his hangs, palm to the front
        a, e = {'arm': ('upperarm', 'lowerarm'), 'fore': ('lowerarm', 'hand'), 'hand': ('hand', 'middle_01'), 'fing': ('middle_01', 'middle_02'), 'tip': ('middle_02', 'middle_03')}[k]; M = basis(P(f'{a}_{l}') - P(f'{e}_{l}'), A(0, -1, 0) if k in ('hand', 'fing', 'tip') else front)
    elif k in ('thigh', 'shin'): a, e = {'thigh': ('thigh', 'calf'), 'shin': ('calf', 'foot')}[k]; M = basis(P(f'{a}_{l}') - P(f'{e}_{l}'), front)
    else: M = np.eye(3)
    OFF[j] = mul(conj(q), q_of(M))
print('rest: arm', (P('lowerarm_l') - P('upperarm_l')).round(3), 'leg', (P('foot_l') - P('thigh_l')).round(3)); LEG = np.linalg.norm(P('thigh_l') - P('calf_l')) + np.linalg.norm(P('calf_l') - P('foot_l')); K = .89 / LEG; order = list(PARENT); out = {}; buf = b''
def feet(Q, H): # where the ankles are, from the soldier's own legs
    r = []
    for s, sx in (('L', 1), ('R', -1)):
        q, p = Q[order.index('legs')], H.copy(); o = A(0, 0, 0)
        for j in ('thigh', 'shin', 'foot'): c = SPOT[j + 'L'] * A(sx, 1, 1); p = p + rot(q, c - o); o = c; q = mul(q, Q[order.index(j + s)])
        r.append(np.concatenate([p, rot(q, A(0, 0, 1))]))
    return np.array(r)
LOOPS = dict(run='rifle-run', walk='rifle-walk', left='strafe-left', right='strafe-left', back='walk-backwards', sneak='crouch-walk', jog='jog', sprint='sprint', stalk='walk-large', polerun='polearm-run', hurtwalk='walk-injured')
ONCE = dict(idle='rifle-idle', fire='rifle-fire', reload='rifle-reload', crouch='crouch-idle', kneel='kneel', nade='grenade-throw', thrust='spear-thrust', hurl='spear-throw', poleidle='polearm-idle', shield='idle-shield', broke='idle-shield-break', dash='shield-dash-rm', bash='shield-oneshot', hitc='hit-chest', hith='hit-head', hitk='hit-knockback', dieB='death-b', dieC='death-c', upA='zombie-rise', upB='laytoidle', kick='kick-front', breach='kick-breach', land3='land-three-point', fly='flying-forward', flyfast='flying-forward-super', hover='levitate-idle', jump='jump-start', air='jump-air', land='jump-land', leap='jump-running', roll='roll', slide='slide-start', slideon='slide', slideup='slide-exit', turnl='turn-left-90', turnr='turn-right-90', vault='climbup-1m-rm', cutA='sword-regular-a', cutB='sword-regular-b', cutC='sword-regular-c', guard='sword-block', slam='two-handed-overhead-slam', sweep='two-handed-horizontal-swing', pound='attack-ground-pound', dodgel='dodge-left', dodger='dodge-right', fall='freefall', tumble='tumbling', dizzy='dizzy', hurtidle='idle-hurt', prone='pistol-prone', aimpistol='pistol-idle-aim', nod='head-nod', blast='two-hand-blast', stand='idle-a')
for name, src in (LOOPS | ONCE).items():
    G_ = Glb(f'{D}/{src}.glb'); T = G_.T; n = max(2, int(round(T * FPS)) + 1); Q = np.zeros((n, len(order), 4)); H = np.zeros((n, 3))
    for f in range(n):
        w = G_.at(T * f / (n - 1)); G = {j: mul(w[b][1], OFF[j]) for j, b in BONE.items()}; H[f] = (w['pelvis'][0] - P('pelvis')) * K
        for k, j in enumerate(order): Q[f, k] = G[j] if PARENT[j] is None else mul(conj(G[PARENT[j]]), G[j])
    if name == 'right': # the step to the left, seen in a mirror
        Q = Q[:, [order.index(j[:-1] + {'L': 'R', 'R': 'L'}[j[-1]] if j[-1] in 'LR' else j) for j in order]] * A(1, -1, -1, 1); H = H * A(-1, 1, 1)
    seam = np.abs(Q[0] * np.sign((Q[0] * Q[-1]).sum(-1, keepdims=True)) - Q[-1]).max(); loop = bool(name in LOOPS or seam < .02); info = dict(t=round(float(T), 4), n=n, loop=loop)
    if name in LOOPS:
        Q, H = Q[:-1], H[:-1]; F = np.array([feet(q, h) for q, h in zip(Q, H)]); low = F[:, :, 1].min(0); V = (np.roll(F, -1, 0) - np.roll(F, 1, 0)) * (n - 1) / T / 2
        if name == 'sprint': V[:, :, 1] *= .3
        on = (F[:, :, 1] < low + (.06 if name == 'sprint' else .035)) & (np.abs(V[:, :, 1]) < .7); gait = -np.median(V[on][:, [0, 2]], 0); on &= (np.linalg.norm(V[:, :, [0, 2]] + gait, axis=-1) < .5 * np.linalg.norm(gait) + .1) # a foot is down when it is low and moves back at the speed of the ground
        c = on[:, 0]; best, k = 0, 0
        for f in range(n - 1): # the longest stretch of the left foot on the ground starts the walk
            m = 0
            while m < n - 1 and c[(f + m) % (n - 1)]: m += 1
            if m > best: best, k = m, f
        Q, H, on, F = [np.roll(x, -k, 0) for x in (Q, H, on, F)]; Q, H = np.concatenate([Q, Q[:1]]), np.concatenate([H, H[:1]]); info |= dict(gait=[round(float(x), 3) for x in gait], down=''.join('0123'[int(a) + 2 * int(b)] for a, b in on), low=round(float(low.min()), 3))
    for f in range(1, n): m = (Q[f] * Q[f - 1]).sum(-1) < 0; Q[f][m] *= -1
    out[name] = info | dict(at=len(buf)); buf += np.concatenate([Q.reshape(n, -1) * 32767, np.clip(H, -3.2, 3.2) * 10000], 1).round().astype(np.int16).tobytes(); print(name, src, info, 'hip', H.min(0).round(2), H.max(0).round(2))
open(f'{OUT}/moves.bin', 'wb').write(buf); json.dump(dict(order=order, parent=[order.index(PARENT[j]) if PARENT[j] else -1 for j in order], clips=out), open(f'{OUT}/moves.json', 'w'), separators=(',', ':')); print(len(buf) // 1024, 'KB')
