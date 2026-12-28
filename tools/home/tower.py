"""Ardent Tower: shell, crown, flight deck, foot and plaza -> public/assets/home/tower.bin, tower.json.
Run: blender --background --factory-startup --python tools/home/tower.py [-- look <folder>]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FLOOR, PANE, LOW, HI, DECK, ROOF, S0 = 4.2, 1.5, 14., 258., 262., 273.4, 1.35
bronze, steel, dark, pale, white = Mat('panel', 0xc2a67c, .34, .92), Mat('satin', 0xa9afb4, .36, .95), Mat('plain', 0x24282c, .5, .5), Mat('panel', 0xcfd0cc, .42, .55), Mat('plain', 0xffffff, .5)
stone, granite, conc, deckm = Mat('marble', 0xd8cfbf, .42), Mat('granite', 0x5d5f62, .55), Mat('concrete', 0x9c9a94, .8), Mat('deck', 0x4a4e52, .86, .05); paint = Mat('deck', 0xd9d6cc, .7); amber = Mat('deck', 0xd79a2c, .7)
warm, cool = Mat('plain', 0xffc98a, .5, 0, .42), Mat('plain', 0x9fe0ff, .5, 0, .45); nwarm = warm.on(.95); red = Mat('plain', 0xff3020, .5, 0, .5)
# --- the outline of the two sails at any height
Wd = lambda y: curve([(0, 25.8), (14, 25), (60, 23.9), (140, 24.3), (200, 22.6), (262, 20.4), (300, 19.4), (330, 18.6)], y)
Df = lambda y: curve([(0, 15.2), (90, 16.4), (180, 15.2), (262, 12.6)], y)
Dr = lambda y: curve([(0, 15.4), (120, 15.8), (262, 14.4), (290, 12.6), (330, 8.6)], y)
Lean = lambda y: 15. * np.clip((np.asarray(y, float) - 250) / 80, 0, 1) ** 1.9
def front(a, y, out=0.): c = np.cos(a); return np.stack([(Wd(y) + out) * np.sin(a), np.broadcast_to(y, np.shape(a * 1.)) * 1., S0 + (Df(y) + out) * c ** 1.7], -1)
def rear(a, y, out=0.): c = np.cos(a); return np.stack([(Wd(y) + out) * np.sin(a), np.broadcast_to(y, np.shape(a * 1.)) * 1., Lean(y) - S0 - (Dr(y) + out) * c ** 1.7], -1)
def panes(f):  # corner angles so that every pane is the same width at mid height
    a = np.linspace(-math.pi / 2, math.pi / 2, 1601); P = f(a, 120.); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = int(round(l[-1] / PANE)); return np.interp(np.linspace(0, l[-1], n + 1), l, a), n
AF, NF = panes(front); AR, NR = panes(rear)
# style of each floor band: 0 offices, 1 louvres, 2 tall garden floors, 3 crown, 4 closed
def bands(top): L = [(LOW, 88, 0), (88, 94, 1), (94, 178, 0), (178, 184, 1), (184, 196, 2), (196, top, 0)]; return [b for b in L if b[1] - b[0] > .1]
def skin(g, f, ang, y0, y1, style, rows=None, sign=1, voff=0.):
    n = rows or max(1, int(round((y1 - y0) / 14))); ys = np.linspace(y0, y1, n + 1); G = np.stack([f(ang, y) for y in ys]); m = Mat('plain', 0xffffff, .1)
    for j in range(len(ang) - 1):  # flat panes: each column has its own direction
        q = G[:, j:j + 2]; du = np.gradient(q.mean(1), axis=0); dv = q[:, 1] - q[:, 0]; nn = unit(np.cross(dv, du)) * sign; U = np.zeros((n + 1, 2, 2)); U[:, 0, 0] = j * PANE; U[:, 1, 0] = (j + 1) * PANE; U[..., 1] = (ys - LOW + voff)[:, None]; m2 = m.but(L=style, r=j / 255 % 1, t=1); g.grid(q, m2, U=U, flip=sign < 0, N=np.repeat(nn[:, None], 2, 1))
glass, solid, near, foot = Geo(), Geo(), Geo(), Geo()
FLT = 238.  # here the front sail starts to open into the deck
for y0, y1, st in bands(FLT + 2): skin(glass, front, AF, y0, y1, st)
for y0, y1, st in bands(DECK - 1.2): skin(glass, rear, AR, y0, y1, st, sign=-1)
# --- crown: a thin curved blade rising from the back of the hall, leaning over the deck
L1 = bez((-19.9, 282), (-19.5, 303), (-7, 321), (5.5, 329.5), 60); L2 = bez((5.5, 329.5), (10.5, 322), (19.0, 314), (19.4, 297), 60); topx = np.concatenate([L1, L2[1:]])
def ytop(x): return np.interp(x, topx[:, 0], topx[:, 1])
def thick(y, a=0.): return curve([(262, 5.), (280, 3.6), (330, .7)], y) * (.5 + .5 * np.cos(a))
def crown(a, t, face):  # t: 0 at the roof, 1 at the edge
    y = 0 * a + 0.; x0 = 19.9 * np.sin(a); yt = ytop(np.clip(x0, -19.9, 19.4)); base = DECK + .2 if face == 'rear' else ROOF + .4; y = base + (yt - base) * t; P = np.stack([rear(aa, yy) for aa, yy in zip(np.atleast_1d(a), np.atleast_1d(y))]); 
    if face == 'front': P[:, 2] += thick(y, a)
    return P
def crownskin(face, sign):
    ts = np.linspace(0, 1, 23); G = np.stack([crown(AR, t, face) for t in ts]); m = Mat('plain', 0xffffff, .1)
    for j in range(NR):
        q = G[:, j:j + 2]; du = np.gradient(q.mean(1), axis=0); dv = q[:, 1] - q[:, 0]; nn = unit(np.cross(dv, du)) * sign; U = np.zeros((23, 2, 2)); U[:, 0, 0] = j * PANE; U[:, 1, 0] = (j + 1) * PANE; U[..., 1] = q[..., 1] - LOW; glass.grid(q, m.but(L=3 if face == 'front' else 5, r=j / 255, t=1), U=U, flip=sign < 0, N=np.repeat(nn[:, None], 2, 1))
crownskin('rear', -1); crownskin('front', 1)
# --- fins: bronze blades that close the seam between the sails, run up both sides and all round the crown
def loop():
    pts = []; ys = np.concatenate([np.linspace(0, 14, 8), np.linspace(20, 262, 40), np.linspace(266, 281, 5)])
    for y in ys: pts.append((-float(Wd(y)), y, float(Lean(y)), 1.0, 5.4 if y < 262 else 5.4 - (y - 262) * .09, 1.35))
    for i in range(1, 60, 2): x, y = L1[i]; pts.append((x, y, None, 0, 0, 0))
    for i in range(1, 60, 2): x, y = L2[i]; pts.append((x, y, None, 0, 0, 0))
    for y in ys[::-1]:
        if y < 296: pts.append((float(Wd(y)), y, float(Lean(y)), 1.0, 5.4 if y < 262 else 5.4 - (y - 262) * .09, 1.35))
    out = []
    for x, y, z, _, d, w in pts:
        if z is None: a = math.asin(np.clip(x / 19.9, -1, 1)); r = rear(np.array(a), y); t = float(thick(y, a)); z = float(r[2]) + t / 2; d = t + .9; w = .75
        out.append((x, y, z, d, w))
    return out
FP = np.array(loop()); Lp = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(FP[:, :3], axis=0), axis=1))]); tip = Lp[np.argmax(FP[:, 1])]; fine = np.concatenate([np.linspace(0, 14, 6), np.linspace(24, 230, 22), np.arange(238, tip - 1, 2.4)]); half = lambda q: np.stack([np.interp(q, Lp, FP[:, k]) for k in range(5)], 1)
def soft(q): return sum(half(np.clip(q + o, 0, Lp[-1])) * w for o, w in ((-9, .1), (-6, .15), (-3, .16), (0, .18), (3, .16), (6, .15), (9, .1)))
sd = lambda q, e: np.where((np.abs(q - tip) < 14)[:, None] | (q < 16)[:, None] | (q > Lp[-1] - 16)[:, None], half(q), soft(q)); back = Lp[-1] - np.concatenate([np.linspace(0, 14, 6), np.linspace(24, 230, 22), np.arange(238, Lp[-1] - tip - 1, 2.4)])[::-1]; FP = np.concatenate([sd(fine, 0), half(np.array([tip])), sd(back, 0)]); C3 = FP[:, :3]; tg = unit(np.gradient(C3, axis=0)); tg[0] = tg[-1] * np.array([1, -1, 1]); tg[0] = [0, 1, 0]; tg[-1] = [0, -1, 0]
dep = np.stack([unit(np.array([0, 0, 1.]) - t * t[2]) for t in tg]); outw = np.cross(dep, tg); prof = [(-.9, -.5), (-.1, -.5), (.62, -.3), (1., -.04), (1., .04), (.62, .3), (-.1, .5), (-.9, .5)]  # (outward, depth)
prof = [(a, b) for a, b in prof]
dd = np.array([p[3] for p in FP]); ww = np.array([p[4] for p in FP]); w3 = np.convolve(np.pad(ww, 4, 'edge'), np.ones(9) / 9, 'valid'); d3 = np.convolve(np.pad(dd, 3, 'edge'), np.ones(7) / 7, 'valid')
RG = np.stack([np.stack([C3[i] + outw[i] * p[0] * w3[i] + dep[i] * p[1] * d3[i] for p in prof]) for i in range(len(FP))])
Ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C3, axis=0), axis=1))])
for j in range(len(prof)):  # faceted across, smooth along
    q = RG[:, [j, (j + 1) % len(prof)]]; du = np.gradient(q.mean(1), axis=0); nn = unit(np.cross(q[:, 1] - q[:, 0], du)); wd = np.linalg.norm(q[:, 1] - q[:, 0], axis=1); U = np.stack([np.stack([Ls, 0 * Ls], 1), np.stack([Ls, wd], 1)], 1); solid.grid(q, bronze if j != 7 else dark, U=U, N=np.repeat(nn[:, None], 2, 1), flip=False)
# lit seam: a line of light in the shadow between fin and glass, front and back
ys = np.linspace(16, 255, 40)
for sx in (-1, 1):
    for f, s in ((front, 1), (rear, -1)):
        a = sx * (math.pi / 2 - .055); P = np.stack([f(np.array(a), y, .06) for y in ys]); solid.tube(P, .055, nwarm.on(.8), 4, cap=False)
# belts: ledges where the floors change
def belt(g, f, ang, y, h, o, m, sign=1, b=.06):
    for (yy, oo, y2, o2) in ((y - h / 2, o, y + h / 2, o), (y + h / 2, o, y + h / 2, -.3), (y - h / 2, -.3, y - h / 2, o)): A2, B2 = f(ang, yy, oo), f(ang, y2, o2); g.grid(np.stack([A2, B2]) if abs(y2 - yy) > .01 or True else 0, m, flip=sign < 0)
sm = np.linspace(-math.pi / 2, math.pi / 2, 49)
for y in (88, 94, 178, 184, 196): belt(solid, front, sm, y, .5, .55, bronze); belt(solid, rear, sm, y, .5, .55, bronze, -1)
belt(solid, rear, sm, DECK - .9, 1.4, .35, bronze, -1)
for f, s in ((front, 1), (rear, -1)): belt(solid, f, sm, LOW, 1.5, .5, bronze, s)
# --- every floor has a thin sunshade: only drawn near
af, ar = AF[::2] if NF % 2 == 0 else np.append(AF[::2], AF[-1]), AR[::2] if NR % 2 == 0 else np.append(AR[::2], AR[-1])
k = 1
while LOW + k * FLOOR < DECK - 2:
    y = LOW + k * FLOOR; k += 1
    if any(abs(y - b) < 1.5 for b in (88, 94, 178, 184, 196)) or 88 < y < 94 or 178 < y < 196: continue
    if y < FLT + 1: belt(near, front, af, y, .09, .42, bronze)
    belt(near, rear, ar, y, .09, .42, bronze, -1)
for i in range(3, NF, 6):  # slim uprights
    a = np.array(AF[i]); P = np.stack([front(a, y, .16) for y in np.linspace(LOW, FLT, 24)]); near.tube(P, .075, bronze, 4, cap=False)
for i in range(3, NR, 6): a = np.array(AR[i]); P = np.stack([rear(a, y, .16) for y in np.linspace(LOW, DECK - 1.5, 24)]); near.tube(P, .075, bronze, 4, cap=False)
for y0, y1 in ((88, 94), (178, 184)):  # louvre blades
    for f, s in ((front, 1), (rear, -1)):
        for y in np.arange(y0 + .7, y1 - .4, .55): belt(near, f, sm, y, .05, .2, dark, s)
# --- the deck: a leaf over the street; its underside flows out of the front sail
def rim(a, k=1.): c = np.cos(a); return np.stack([20.6 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .95 * k, 1.6 + 45.2 * k * c ** .62], -1)
ang = np.linspace(-math.pi / 2, math.pi / 2, 73); R2 = rim(ang); tk = lambda y: ((np.clip((y - FLT) / (DECK - 1.15 - FLT), 0, 1)) ** 2.3)
hs = np.concatenate([np.linspace(FLT, 252, 8), np.linspace(254, DECK - 1.15, 9)]); U0 = []
for y in hs: a0 = front(ang, y, .07); t = float(tk(y)); U0.append(np.stack([a0[:, 0] * (1 - t) + R2[:, 0] * t, np.full(73, y), a0[:, 2] * (1 - t) + R2[:, 1] * t], 1))
solid.grid(np.stack(U0), pale.but(t=4.))
# ribs under the deck, following the same flare
for a in np.linspace(-1.12, 1.12, 9):
    P = []
    for y in np.linspace(FLT + 1, DECK - 1.3, 14): t = float(tk(y)); q = front(np.array(a), y, .07); r = rim(np.array(a)); P.append([q[0] * (1 - t) + r[0] * t, y - .1, q[2] * (1 - t) + r[1] * t])
    solid.tube(P, .3, bronze, 6)
edge = lambda o, y: np.column_stack([rim(ang)[:, 0] * (1 + o / 20.6), np.full(73, y), 1.6 + (rim(ang)[:, 1] - 1.6) * (1 + o / 45.2)])
for (o1, y1), (o2, y2), m in (((0, DECK - 1.15), (.35, DECK - .8), steel), ((.35, DECK - .8), (.35, DECK - .1), bronze), ((.35, DECK - .1), (.25, DECK + .16), steel), ((.25, DECK + .16), (-.1, DECK + .16), steel), ((-.1, DECK + .16), (-.12, DECK), steel)): solid.grid(np.stack([edge(o1, y1), edge(o2, y2)]), m)
solid.tube(edge(.37, DECK - .45), .045, nwarm.on(.9).col(0xffd9a0), 4)
# deck surface in a fine net, so that contact shade shows
fr = lambda x: 7.2 - 5.0 * (np.asarray(x) / 20.6) ** 2  # the glass front of the hall
ks = np.linspace(0, 1, 26); Gd = np.stack([np.stack([R2[:, 0] * .994, np.full(73, DECK), fr(R2[:, 0]) - 1.2 + (R2[:, 1] * .997 - fr(R2[:, 0]) + 1.2) * k], 1) for k in ks]); Gd[:, :, 2] = np.minimum(Gd[:, :, 2], R2[None, :, 1]); solid.grid(Gd, deckm, U=np.stack([Gd[..., 0], Gd[..., 2]], -1), flip=False, N=np.tile([0, 1., 0], (26, 73, 1)))
# markings: a landing ring, the walk to the hall, edge line, name
def flat(g, P, m, y=DECK + .012): P = np.asarray(P, float); T = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in P]]); Q = np.column_stack([P[:, 0], np.full(len(P), y), P[:, 1]]); I = np.array(T); a = Q[I[:, 1]] - Q[I[:, 0]]; b = Q[I[:, 2]] - Q[I[:, 0]]; f = np.cross(a, b)[:, 1] < 0; I[f] = I[f][:, ::-1]; g.add(Q, np.tile([0, 1., 0], (len(Q), 1)), I, m, Q[:, [0, 2]])
def ring(g, x, z, r0, r1, m, a0=0, a1=2 * math.pi, n=64, y=DECK + .012): t = np.linspace(a0, a1, n + 1); G = np.stack([np.column_stack([x + r * np.cos(t), np.full(n + 1, y), z + r * np.sin(t)]) for r in (r1, r0)]); g.grid(G, m, U=G[..., [0, 2]], N=np.tile([0, 1., 0], (2, n + 1, 1)), flip=False)
PZ, RW = 35., 26.
ring(solid, 0, PZ, 6.4, 7.0, paint); ring(solid, 0, PZ, 5.55, 5.7, amber); ring(solid, 0, PZ, 1.9, 2.25, paint, math.pi * .5 + .42, math.pi * 2.5 - .42)
flat(solid, [(0, PZ + 3.3), (.42, PZ + .5), (0, PZ - 2.6), (-.42, PZ + .5)], paint)
for s in (-1, 1):
    flat(solid, [(s * 2.75, 8.6), (s * 2.93, 8.6), (s * 2.93, RW + 1.2), (s * 2.75, RW + 1.2)], paint)
    for z in np.arange(10, 27, 1.7): flat(solid, [(s * 2.2, z), (s * 2.45, z), (s * 2.45, z + .7), (s * 2.2, z + .7)], amber)
    for i in range(13): a = s * (.16 + i * .105); p, q = rim(np.array(a), .955), rim(np.array(a + .055 * s), .955); p2, q2 = rim(np.array(a), .962), rim(np.array(a + .055 * s), .962); flat(solid, [p, q, q2, p2], amber)
# arm hatches beside the walk
HATCH = [(s * 4.15, z) for z in (23.6, 20.1, 16.6, 13.1) for s in (-1, 1)]
for x, z in HATCH:
    solid.box(x, DECK - .01, z, 1.72, .06, 1.72, steel, .02)
    for i in range(4): a = i * math.pi / 2; solid.box(x + .7 * math.cos(a) * 1.02, DECK + .03, z + .7 * math.sin(a) * 1.02, .14, .02, .14, dark, .01)
# lamps set into the floor
lampP = [rim(np.array(a), .93) for a in np.linspace(-1.25, 1.25, 23)] + [np.array([s * 3.35, z]) for s in (-1, 1) for z in np.arange(9.4, 27, 2.1)]
for p in lampP: solid.cyl(p[0], DECK + .03, p[1], .15, .07, steel, 10, .02); solid.cyl(p[0], DECK + .068, p[1], .1, .03, cool.on(.4) if abs(abs(p[0]) - 3.35) < .01 else nwarm.on(.45), 8, .01)
# safety net frames all round and a low rail beside the hall
for a in np.linspace(-1.32, 1.32, 41):
    p, q = rim(np.array(a)), rim(np.array(a), 1.055); near.tube([[p[0], DECK - .5, p[1]], [q[0], DECK - .1, q[1]]], .045, steel, 5, cap=False)
a2 = np.linspace(-1.32, 1.32, 81); qn = [rim(np.array(a), 1.055) for a in a2]; near.tube([[q[0], DECK - .1, q[1]] for q in qn], .04, steel, 5)
for f in (1.018, 1.037): near.tube([[*(lambda q: (q[0], DECK - .5 + (f - 1) / .055 * .4, q[1]))(rim(np.array(a), f))] for a in a2], .014, dark, 3, cap=False)
# --- the emblem: an open ring with a flame standing in the gap, held off the crown on struts
def emblem(g, R0, core, lit):
    t = np.linspace(math.pi * 1.5 + .36, math.pi * 3.5 - .36, 73); wd2 = lambda u: .55 + .5 * np.sin(u * math.pi) ** .8
    P = np.stack([np.cos(t) * R0, np.sin(t) * R0, 0 * t], 1); u = np.linspace(0, 1, 73); n = np.stack([np.cos(t), np.sin(t), 0 * t], 1); h = wd2(u); sec = [(-1, -.35), (-1, .35), (-.55, .5), (.55, .5), (1, .35), (1, -.35)]
    G = np.stack([np.stack([P[i] + n[i] * a * h[i] + np.array([0, 0, b]) for a, b in sec]) for i in range(73)])
    for j in range(6): q = G[:, [j, (j + 1) % 6]]; g.grid(q, lit if j == 2 else core, flip=True)
    for e, s in ((0, 1), (72, -1)): g.facet(G[e], [[0, i, i + 1] if s > 0 else [0, i + 1, i] for i in range(1, 5)], core)
    f = [(0, R0 * 1.24), (.62, R0 * .1), (.95, -R0 * .52), (0, -R0 * 1.22), (-.95, -R0 * .52), (-.62, R0 * .1)]; g.prism(f, .9, core, .16, side=core); g.prism([(x * .74, y * .93 - .1) for x, y in f], .06, lit, .01, at=(0, 0, .47))
glow = Mat('plain', 0xffe2b8, .4, 0, .5); EY = 301.; ex = 1.2
def crownz(x, y, face=1): r = rear(np.array(math.asin(np.clip(x / 19.6, -1, 1))), y); return float(r[2]) + (float(thick(y)) if face else 0)
tilt = math.atan2(crownz(ex, EY + 6) - crownz(ex, EY - 6), 12.)
with solid.push(ex, EY, crownz(ex, EY) + 3.7, R=rotX(tilt)):
    emblem(solid, 8.2, bronze.but(L=LAYERS.index('satin'), t=1.1), glow)
    for a in (.35, 2.8, 3.6, 5.8): solid.tube([[math.cos(a) * 8.2, math.sin(a) * 8.2, -.3], [math.cos(a) * 7.4, math.sin(a) * 7.4, -4.4]], .15, dark, 6)
with solid.push(-ex * 0, EY - 8, crownz(0, EY - 8, 0) - .9, R=rotX(-tilt) @ rotY(math.pi)): emblem(solid, 6.4, bronze.but(L=LAYERS.index('satin'), t=1.1), glow)
# masts and warning lights on the crown
for x, h in ((5.2, 13.), (7.4, 7.), (2.9, 5.5)):
    y = float(ytop(x)); z = crownz(x, y - 1, 0) + .4; solid.lathe([(.26, 0), (.2, h * .5), (.08, h * .52), (.05, h), (0, h)], steel, 8, (x, y - .3, z))
    for i in range(3): near.tube([[x - .6 + i * .1, y + 1.4 + i * 1.6, z], [x + .6 - i * .1, y + 1.4 + i * 1.6, z]], .03, steel, 4)
beacons = [[5.2, float(ytop(5.2)) + 12.8, crownz(5.2, float(ytop(5.2)) - 1, 0) + .4], [-19.6, 283.5, float(Lean(283)) + 2], [19.6, 298.5, float(Lean(297)) + 2], [-26.6, 181, 0], [26.6, 181, 0], [-26.6, 91, 0], [26.6, 91, 0], [0, DECK - .4, 47.4]]
# --- foot: columns, stone core, glass hall 14 m high
def ledgeplan(k): t = np.linspace(-math.pi / 2, math.pi / 2, 33); f = front(t, 10.)[:, [0, 2]] * k; r = rear(t[::-1], 10.)[:, [0, 2]] * k; return np.concatenate([f, r[1:-1]])
soff = ledgeplan(1.0); flat(solid, soff, pale, 13.3); [solid.I.__setitem__(-1, solid.I[-1][:, ::-1]), solid.N.__setitem__(-1, -solid.N[-1])]
for i in range(-3, 4):
    for f, s in ((front, 1), (rear, -1)):
        a = i * .36; p = f(np.array(a), 7., -1.5); foot.lathe([(.95, 0), (.95, .3), (.62, .45), (.5, 6), (.72, 12.6), (1.15, 13.4)], pale, 18, (p[0], 0, p[2])); foot.cylinderless = 1; foot.solid(p[0], 7, p[2], 1.1, 14, 1.1)
G0 = ledgeplan(.86)
for (sx, sz, x, z) in ((20, 11, 0, 0),): foot.box(x, 6.7, z, sx, 13.4, sz, stone, .1, solid=True)
for i in range(-4, 5): foot.box(i * 2.2, 6.7, 5.56, .12, 13.2, .12, bronze, .02)
for x in (-6.6, -2.2, 2.2, 6.6): foot.box(x, 1.6, 5.6, 1.9, 3.1, .1, steel, .02); foot.box(x, 3.35, 5.62, 2.1, .1, .14, nwarm.on(.42), .01)
foot.prism([(-3.6, -.55), (3.6, -.55), (3.4, .55), (-3.4, .55)], 1.15, granite, .05, at=(0, 1.0, 9.6), R=rotX(math.pi / 2) @ np.eye(3)); foot.box(0, .75, 9.6, 6.6, .5, .8, bronze, .03)
tops = [(-13.5, 1.5), (13.5, 1.5)]
for x, z in tops: foot.lathe([(2.2, 0), (2.3, .5), (2.1, .55), (2.0, .42), (0, .42)], granite, 32, (x, .02, z))
flat(foot, [tuple(p) for p in ledgeplan(.985)], stone.but(r=.2), .32)
for i in range(6): t = np.linspace(-.9, .9, 13); P = front(t, 10., -4.5 - i * 1.7); foot.tube([[p[0], 13.1, p[2]] for p in P], .07, nwarm.on(.45), 4)
# glass wall of the lobby (drawn with the clear glass) and its bars
clear_ = Geo(); LA = np.linspace(-math.pi / 2 + .12, math.pi / 2 - .12, 29); DOOR = .115
for f, s in ((front, 1), (rear, -1)):
    P0, P1 = f(LA, 10., -3.1), f(LA, 10., -3.1); P0[:, 1] = .3; P1[:, 1] = 13.3
    for j in range(28):
        mid = abs(LA[j] + LA[j + 1]) / 2 < DOOR and s > 0
        q = np.stack([P0[j:j + 2], P1[j:j + 2]]); 
        if mid: q[0, :, 1] = 4.
        clear_.grid(q, white, flip=s < 0); foot.tube([P0[j], P1[j]], .075, bronze, 4, cap=False)
    for y in (4., 8.6): foot.tube([[p[0], y, p[2]] for p in P0], .06, bronze, 4)
    foot.tris.append([[round(float(v), 2) for v in np.concatenate([P0, P1]).ravel()], [int(v) for j in range(28) for v in (j, j + 1, j + 29, j + 1, j + 30, j + 29)]])
dz = float(front(np.array(0.), 10., -3.1)[2])
for x in (-1.6, 1.6): foot.cyl(x, 2.1, dz, 1.35, .12, bronze, 28); foot.cyl(x, 3.95, dz, 1.42, .3, bronze, 28); [clear_.box(x, 2.1, dz, 2.5, 3.4, .03, white, .004, ry=a) for a in (.5, .5 + math.pi / 2)]; foot.cyl(x, 2.1, dz, .06, 3.6, bronze, 8)
# canopy with the name
foot.prism([(-9, 0), (9, 0), (7.6, 5.2), (-7.6, 5.2)], .42, bronze, .08, R=rotX(math.pi / 2), at=(0, 5.6, dz + .4)); foot.box(0, 5.36, dz + 3, 13.5, .03, .09, nwarm.on(.45), .005)
for x in (-7, 7): foot.tube([[x, 5.7, dz + 5], [x * 1.02, 10.5, dz + .2]], .06, steel, 6)
foot.text('ARDENT TOWER', 1.35, .22, glow.on(.44).col(0xfff0d8), at=(0, 6.75, dz + 5.25), space=1.18); foot.box(0, 5.95, dz + 5.25, 13.4, .06, .1, steel, .01)
# --- the plaza: 64 m square, raised two steps; a mirror pool left and right of the walk
plaza = Geo(); H = .3; HALF = 33.; pav, lip = Mat('slabs', 0xa9a59c, .7), Mat('granite', 0x3e4246, .3)
POOL = [(s * 6.2, s * 21., 21.5, 30.) for s in (-1, 1)]
def slab(x0, z0, x1, z1): n, m = max(1, int((x1 - x0) / 3)), max(1, int((z1 - z0) / 3)); X, Z = np.meshgrid(np.linspace(x0, x1, n + 1), np.linspace(z0, z1, m + 1)); G = np.stack([X, 0 * X + H, Z], -1); plaza.grid(G, pav, U=G[..., [0, 2]], N=np.tile([0, 1., 0], (m + 1, n + 1, 1)))
slab(-HALF, -HALF, HALF, 21.5); slab(-HALF, 30, HALF, HALF); slab(-HALF, 21.5, -21, 30); slab(21, 21.5, HALF, 30); slab(-6.2, 21.5, 6.2, 30)
for i, (o, y0, y1) in enumerate(((0, .15, .3), (.42, 0, .15))):
    q = HALF + o
    for a in range(4):
        with plaza.push(ry=a * math.pi / 2): plaza.box(0, (y0 + y1) / 2, q + .2, 2 * q + .4 * 2, y1 - y0, .46, lip.col(0x8d8a84), .02)
plaza.solid(0, .15, 0, 2 * HALF + .84, .3, 2 * HALF + .84); plaza.solid(0, .075, 0, 2 * HALF + 1.7, .15, 2 * HALF + 1.7)
water = Geo()
for xa, xb, za, zb in POOL:
    x0, x1 = min(xa, xb), max(xa, xb); cx, cz = (x0 + x1) / 2, (za + zb) / 2; plaza.box(cx, .1, cz, x1 - x0, .1, zb - za, lip.but(r=.5), .01)
    for (x, z, sx, sz) in ((cx, za, x1 - x0 + .5, .5), (cx, zb, x1 - x0 + .5, .5), (x0, cz, .5, zb - za), (x1, cz, .5, zb - za)): plaza.box(x, H + .05, z, sx, .42, sz, lip, .04, solid=True)
    n = 12; X, Z = np.meshgrid(np.linspace(x0, x1, n + 1), np.linspace(za, zb, n + 1)); G = np.stack([X, 0 * X + H + .14, Z], -1); water.grid(G, white, U=G[..., [0, 2]], N=np.tile([0, 1., 0], (n + 1, n + 1, 1)))
    for i in range(7): t = x0 + 1.2 + i * (x1 - x0 - 2.4) / 6; plaza.cyl(t, .2, cz, .16, .1, steel, 10, .02); plaza.cyl(t, .255, cz, .1, .02, cool.on(.92), 8, .005)
trees, beds = [], []
for x, z, sx, sz in ((-27.5, 25.7, 7, 8), (27.5, 25.7, 7, 8), (-28.5, 8, 5, 18), (28.5, 8, 5, 18), (-28.5, -14, 5, 18), (28.5, -14, 5, 18), (-14, -28.5, 18, 5), (14, -28.5, 18, 5)):
    beds.append([x, z, sx, sz]); w = .35
    for (dx, dz2, ax, az) in ((0, sz / 2, sx + w, w), (0, -sz / 2, sx + w, w), (sx / 2, 0, w, sz), (-sx / 2, 0, w, sz)): plaza.box(x + dx, H + .22, z + dz2, ax, .56, az, lip.col(0x77756f), .035)
    plaza.solid(x, H + .2, z, sx + w, .6, sz + w); n = 6; X, Z = np.meshgrid(np.linspace(x - sx / 2, x + sx / 2, n + 1), np.linspace(z - sz / 2, z + sz / 2, n + 1)); hgt = .34 + .16 * np.sin(np.linspace(0, math.pi, n + 1))[None] * np.sin(np.linspace(0, math.pi, n + 1))[:, None]; G = np.stack([X, H + hgt, Z], -1); plaza.grid(G, Mat('grass', 0x44562a, .95), U=G[..., [0, 2]])
    k = 2 if max(sx, sz) > 10 else 1
    for i in range(k): d = (i - (k - 1) / 2) * 9; trees.append([x + (d if sx > sz else 0), H + .4, z + (d if sz >= sx else 0), 8.5 + (i * 7 + len(trees) * 3) % 4])
    if max(sx, sz) > 10: s2 = -1 if x > 0 and sz > sx else 1; plaza.box(x + (s2 * (sx / 2 + .75) if sz > sx else 0), H + .42, z + (0 if sz > sx else sz / 2 + .75), .55 if sz > sx else 6, .07, 6 if sz > sx else .55, Mat('walnut', 0x7a5434, .6), .02); [plaza.box(x + (s2 * (sx / 2 + .75) if sz > sx else o), H + .2, z + (o if sz > sx else sz / 2 + .75), .4 if sz > sx else .1, .4, .1 if sz > sx else .4, steel, .01) for o in (-2.2, 2.2)]
for x in (-4.6, 4.6):
    for z in (14.5 + 8, 28): plaza.lathe([(.14, 0), (.09, .05), (.07, 3.4), (.2, 3.5), (.22, 3.62), (0, 3.66)], steel, 10, (x, H, z)); plaza.cyl(x, H + 3.46, z, .17, .03, nwarm.on(.5), 10, .005)
# --- window cleaners' cradle: its own small mesh, the game moves it
cradle = Geo(); cradle.box(0, .06, 0, 5, .12, .9, steel); [cradle.box(x, .6, z, .06, 1.1, .06, amber, .01) for x in (-2.45, 0, 2.45) for z in (-.42, .42)]; [cradle.box(0, y, z, 5, .05, .05, amber, .01) for y in (.6, 1.12) for z in (-.42, .42)]; [cradle.box(x, y, 0, .05, .05, .86, amber, .01) for y in (.6, 1.12) for x in (-2.45, 2.45)]; [cradle.box(x, .32, 0, .55, .42, .6, dark) for x in (-2.0, 2.0)]; cradle.box(.5, .26, .1, .4, .3, .35, Mat('plain', 0x3f7fc0, .5)); [cradle.tube([[x, 1.1, 0], [x, 60, 0]], .014, dark, 3, cap=False) for x in (-2.2, 2.2)]
# --- what the hero bumps into: the same shapes with few corners
aa = np.linspace(-math.pi / 2, math.pi / 2, 17); hy = [LOW - .7, 60, 120, 180, FLT]; col = lambda f, ys: ([f(aa, y, .1) for y in ys])
def stitch(g, rows): V = np.concatenate(rows); w = len(rows[0]); I = [v for i in range(len(rows) - 1) for j in range(w - 1) for v in (i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j)]; g.tri(V, I)
stitch(solid, col(front, hy)); stitch(solid, col(rear, [LOW - .7, 60, 120, 180, 230, DECK - .3])); cut = lambda G: G[::1]
stitch(solid, [np.stack(U0)[i][::4] for i in (0, 4, 7, 10, 13, 16)]); ed_ = edge(.35, DECK - .8)[::4]; stitch(solid, [np.stack(U0)[16][::4], ed_, edge(.35, DECK)[::4]])
V = edge(.35, DECK)[::4]; V = np.concatenate([V, [[0, DECK, 6]]]); solid.tri(V, [v for i in range(18) for v in (i, 18 + 1, i + 1)])
flr = soff; V = np.column_stack([soff[:, 0], np.full(len(soff), 13.3), soff[:, 1]]); solid.tri(np.concatenate([V, [[0, 13.3, 0]]]), [v for i in range(len(V)) for v in (i, (i + 1) % len(V), len(V))])
ca = np.linspace(-math.pi / 2, math.pi / 2, 17); stitch(solid, [crown(ca, t, 'front') for t in (0, .35, .7, 1)]); stitch(solid, [crown(ca, t, 'rear') for t in (0, .35, .7, 1)]); stitch(solid, [crown(ca, 1, 'rear'), crown(ca, 1, 'front')])
idx = [i for i in range(0, len(FP), 4)] + [len(FP) - 1]; stitch(solid, [np.stack([RG[i][j] for j in (0, 2, 3, 5, 7)]) for i in idx])
if 'look' in A:
    d = A[A.index('look') + 1]; look('tower', [glass, solid, near, foot, plaza, clear_], [((150, 60, 330), (0, 165, 0), 50), ((60, 285, 100), (0, 280, 0), 60), ((-90, 250, 60), (0, 275, 5), 55), ((22, 3, 52), (0, 12, 0), 70), ((0, 264, 46), (0, 285, 0), 75), ((120, 300, -130), (0, 290, 0), 50)], dirs=d); sys.exit()
tri = soup(solid, near, foot, plaza, glass); parts = {}
for k, g, dist in (('solid', solid, 7.), ('near', near, None), ('foot', foot, 5.), ('plaza', plaza, 4.), ('cradle', cradle, None)): P, N, U, C, M, I = g.arrays(); parts[k] = (P, N, U, C, M, I, shade(P, N, tri, dist, 26, .16) if dist else None, None)
for k, g in (('glass', glass), ('clear', clear_), ('water', water)): parts[k] = (*g.arrays(), None, None)
pack('tower', parts, dict(solids=solid.solids + foot.solids + plaza.solids, tris=solid.tris + foot.tris, beacons=beacons, trees=trees, beds=beds, hatch=HATCH, pad=[0, DECK, PZ], door=[0, H, dz + 2.2]))
