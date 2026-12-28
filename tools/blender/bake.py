"""Bakes the fine suit onto the light one, inside Blender.
  cut:   builds the fine shape of every part (slow, so tools/hero.py runs a few of these at once) and keeps them in a cache.
  sheet: lays all light parts out on one sheet, then reads normals, contact shadow, edge wear and grime from the fine ones."""
import bpy, os, re, json, time, hashlib
import numpy as np
from kit import A, PLATES, unit, Mesh
from make import SPOT, INBODY, LIMB, MODEL, DRAWN, toB, both, mesh_object, clean
HERE = os.path.dirname(os.path.abspath(__file__)); SIZE = getattr(DRAWN, 'SIZE', 2048 if MODEL == 'suit' else 1536); WIDE = getattr(DRAWN, 'WIDE', 1. if MODEL == 'suit' else 1.8) # the big one has bigger edges and gaps
DENSE = {'face': 1.9, 'head': 1.35, 'hand': 1.3, 'fing': 1.2, 'tip': 1.1, 'chest': 1.1, 'fore': 1.1} # sharper where the camera looks
DENSE = getattr(DRAWN, 'DENSE', DENSE); IN = {'legs': (0, 0, 0), 'torso': (0, .12, 0), 'chest': (0, .32, 0)} # joints drawn in body space
spot = lambda p: A(*SPOT[p.joint]) if p.joint not in INBODY else A(0, 0, 0)

def keys():
    """A part is rebuilt only when the kit, the body forms or the lines of its own joint changed."""
    rd = lambda f: open(os.path.join(HERE, f), encoding='utf-8').read(); B = []
    for l in rd(MODEL + '.py').split('\n'):
        if l[:1] in (' ', '\t') and B: B[-1] += '\n' + l
        else: B.append(l)
    made = [b for b in B if re.match(r'(plate|solid|sleeve|for )', b)]; base = rd('kit.py') + rd('form.py') + hashlib.md5(open(os.path.join(HERE, 'body.npz'), 'rb').read()).hexdigest() + rd('../sculpt.py') + '\n'.join(b for b in B if b not in made); seen = {}; out = []
    for p in PLATES: n = seen.get((p.joint, p.name), 0); seen[p.joint, p.name] = n + 1; out.append(hashlib.md5((base + '\n'.join(b for b in made if f"'{p.joint}'" in b) + f'{p.joint}/{p.name}/{n}').encode()).hexdigest()[:16])
    return out
def cut(cache, i, n):
    t = time.time(); k = keys(); todo = [q for q in range(len(PLATES)) if q % n == i and not os.path.exists(f'{cache}/{k[q]}.npz')]
    for q in todo: M = PLATES[q].make(True); np.savez(f'{cache}/{k[q]}.tmp.npz', V=M.V, N=M.N, T=M.T); os.replace(f'{cache}/{k[q]}.tmp.npz', f'{cache}/{k[q]}.npz')
    print('cut', i, len(todo), 'parts', round(time.time() - t, 1), 's', flush=True)

def bend(V, N, T):
    """How sharply the surface turns at each vertex: positive on edges, negative in grooves."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); a, b = e[:, 0], e[:, 1]; d = V[b] - V[a]; L = (d * d).sum(-1); ok = L > 1e-9; a, b, d, L = a[ok], b[ok], d[ok], L[ok]; c = ((N[b] - N[a]) * d).sum(-1) / L; s = np.zeros(len(V)); m = np.zeros(len(V))
    for x in (a, b): np.maximum.at(s, x, c); np.minimum.at(m, x, c)
    return s, m
def stack(L):
    k = 0; T = []
    for V, N, t in L: T.append(t + k); k += len(V)
    return np.concatenate([x[0] for x in L]), np.concatenate([x[1] for x in L]), np.concatenate(T)
def image(name): im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; return im
def pixels(im): a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1].copy() # top row first
def pick(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o: x.select_set(True)
    bpy.context.view_layer.objects.active = o[-1]

def sheet(cache, out):
    t = time.time(); S = clean(); K = keys(); light = [p.make(False) for p in PLATES]; F = [np.load(f'{cache}/{k}.npz') for k in K]; fine = [(f['V'], f['N'], f['T']) for f in F]; say = lambda *a: print(round(time.time() - t, 1), 's', *a, flush=True); say('light', sum(len(m.T) for m in light), 'fine', sum(len(f[2]) for f in fine))
    # contact shadow, with the whole body standing around it
    here = [(V + spot(p), N, T) for p, (V, N, T) in zip(PLATES, fine)]; around = []; X = A(-1, 1, 1)
    for p, (V, N, T) in zip(PLATES, here):
        o = spot(p) * A(1, 0, 0); own = [(V, N, T)]
        if p.pair or p.half: own.append(((V - o) * X + o, N * X, T[:, ::-1]))
        around += own[1:] + ([(v * X, n * X, q[:, ::-1]) for v, n, q in own] if p.joint in LIMB else [])
    body, rest = mesh_object('body', *stack(here)), mesh_object('rest', *stack(around)); S.world = bpy.data.worlds.new('w'); S.world.light_settings.distance = .06 * WIDE; S.cycles.samples = 24; m = bpy.data.materials.new('m'); body.data.materials.append(m)
    c = body.data.color_attributes.new(name='ao', type='FLOAT_COLOR', domain='POINT'); body.data.color_attributes.active_color = c; pick(body); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); ao = np.empty(len(body.data.vertices) * 4, np.float32); c.data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; say('contact shadow', ao.mean().round(3)); bpy.data.objects.remove(body); bpy.data.objects.remove(rest)
    # one flat sheet for everything
    U = []
    for p, M in zip(PLATES, light):
        w = np.linalg.norm(np.cross(M.V[M.T[:, 1]] - M.V[M.T[:, 0]], M.V[M.T[:, 2]] - M.V[M.T[:, 0]]), axis=1).sum(); d1, d2 = M.U[M.T[:, 1]] - M.U[M.T[:, 0]], M.U[M.T[:, 2]] - M.U[M.T[:, 0]]; f = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum(); U.append((M.U - M.U.min(0)) * np.clip(np.sqrt(w / max(f, 1e-12)), .7, 1.5) * DENSE.get(p.joint, 1.) * (.45 if p.name.startswith('u_') else .6 if p.name.startswith('sole') else .75 if p.tint == 4 else 1.))
    apart = [A(i % 14, i // 14, 0.) for i in range(len(PLATES))]; low = mesh_object('low', *stack([(M.V + o, M.N, M.T) for M, o in zip(light, apart)]), uv=np.concatenate(U)); pick(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    lu = np.empty(len(low.data.loops) * 2, np.float32); low.data.uv_layers[0].data.foreach_get('uv', lu); lu = lu.reshape(-1, 2); T = stack([(M.V, M.N, M.T) for M in light])[2]; uv = np.zeros((sum(len(M.V) for M in light), 2), np.float32); uv[T.ravel()] = lu; d1, d2 = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; say('sheet used', (np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2).round(3), 'range', uv.min().round(3), uv.max().round(3))
    # read the fine surface, every part on its own so that neighbours cannot get in the way
    V, N, T = stack([(v + o, n, q) for (v, n, q), o in zip(fine, apart)]); s, g = zip(*(bend(*f) for f in fine)); s, g = np.concatenate(s), np.concatenate(g); col = np.stack([ao, np.clip(s * WIDE / 700, 0, 1) * np.where(s * WIDE > 420, .4, 1.), np.clip(-g * WIDE / 1500, 0, 1), np.ones(len(V))], -1).astype(np.float32); hi = mesh_object('hi', V, N, T); hi.data.color_attributes.new(name='col', type='FLOAT_COLOR', domain='POINT').data.foreach_set('color', col.ravel())
    glow = bpy.data.materials.new('glow'); glow.use_nodes = True; nt = glow.node_tree; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(at.outputs['Color'], em.inputs[0]); nt.links.new(em.outputs[0], next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL').inputs[0]); hi.data.materials.append(glow)
    lm = bpy.data.materials.new('lm'); lm.use_nodes = True; tex = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = tex; low.data.materials.append(lm); S.cycles.samples = 8; got = {}
    for name, kind, other in (('smooth', 'NORMAL', False), ('fine', 'NORMAL', True), ('mask', 'EMIT', True)):
        tex.image = image(name); pick(*([hi] if other else []), low); bpy.ops.object.bake(type=kind, normal_space='OBJECT', use_selected_to_active=other, cage_extrusion=.004 * WIDE if other else 0, max_ray_distance=.0095 * WIDE if other else 0, margin=6, margin_type='EXTEND', use_clear=True); got[name] = pixels(tex.image); say('read', name)
    f = lambda a: (lambda n: np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1))(a[..., :3] * 2 - 1); a, b = unit(f(got['smooth'])), f(got['fine']); hit = (np.linalg.norm(b, axis=-1) > .5) & (got['fine'][..., 3] > .5) & (got['smooth'][..., 3] > .5); d = np.where(hit[..., None], unit(b) - a, 0); d = np.where((np.abs(d).max(-1) > 1.2)[..., None], 0, d); m = got['mask'][..., :3]; m = np.where((got['mask'][..., 3] > .5)[..., None], m, A(1, 0, 0)); say('texels', hit.mean().round(3), 'change', np.abs(d[hit]).mean().round(4)); np.savez(f'{out}/sheet.npz', d=d.astype(np.float32), m=m.astype(np.float32))
    # the game's file: whole numbers, one block per joint; a tint above 127 marks a mirrored half
    J, buf, k = {}, b'', 0
    for p, M in zip(PLATES, light):
        u = uv[k:k + len(M.V)] * A(1, -1) + A(0, 1); k += len(M.V); L = J.setdefault(p.joint, dict(b=[], plates=[], n=0)); o = A(*IN.get(p.joint, (0, 0, 0)))
        for W, sg in both(p, M):
            if sg > 0 or p.pair: L['plates'].append([p.name, *[round(float(x), 4) for x in (W.V.mean(0) - o) * (A(0, 1, 1) if p.half else 1)]])
            L['b'].append((W.V - o, W.N, u, np.tile([p.tint + (128 if sg < 0 else 0), len(L['plates']) - 1], (len(W.V), 1)), W.T + L['n'])); L['n'] += len(W.V)
    head = {}
    for j in sorted(J):
        P, N, u, i, T = [np.concatenate(x) for x in zip(*J[j]['b'])]; assert len(P) < 65536 and len(J[j]['plates']) < 256; head[j] = dict(at=len(buf), v=len(P), t=len(T), plates=J[j]['plates']); far = np.abs(P).max(); k = 32000 if far < 1.02 else int(32000 / far); head[j] |= {} if k == 32000 else {'k': k} # long things need a smaller scale to fit
        for x in ((P * k).round().astype(np.int16), (N * 32767).round().clip(-32767, 32767).astype(np.int16), (u * 65535).round().clip(0, 65535).astype(np.uint16), i.astype(np.uint8), T.astype(np.uint16)): buf += x.tobytes(); buf += b'\0' * (-len(buf) % 4)
    open(f'{out}/suit.bin', 'wb').write(buf); json.dump(head, open(f'{out}/suit.json', 'w'), separators=(',', ':')); say('done', {j: h['t'] for j, h in head.items()}, 'KB', len(buf) // 1024)
