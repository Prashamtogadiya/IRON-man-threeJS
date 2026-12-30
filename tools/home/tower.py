"""Ardent Tower: fluted shaft, belly, flight deck, fin, foot and plaza -> public/assets/home/tower.bin, tower.json.
Built facing z, then turned by TURN, so that the park sees it from the side. Run: blender --background --factory-startup --python tools/home/tower.py [-- look <folder>]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
TURN, FLOOR, LOW, DECK, ROOF, TOP = math.radians(60), 4.2, 10., 96., 107.4, 150.  # keep TURN and DECK as in src/world/home/site.js
fin_, stone = Mat('concrete', 0xb3a68f, .72), Mat('panel', 0xbfb39d, .5, .25); pale, white = Mat('panel', 0xdcdcd6, .36, .3), Mat('plain', 0xffffff, .5)
bronze, steel, dark = Mat('panel', 0xb08a58, .34, .92), Mat('satin', 0xa9afb4, .36, .95), Mat('plain', 0x24282c, .5, .5)
marble, granite, deckm = Mat('marble', 0xd8cfbf, .42), Mat('granite', 0x5d5f62, .55), Mat('deck', 0x565a5e, .82, .05); paint, amber, green = Mat('deck', 0xe4e1d6, .7), Mat('deck', 0xd7a23a, .7), Mat('deck', 0x4c5f52, .8)
warm, cool = Mat('plain', 0xffc98a, .5, 0, .42), Mat('plain', 0x7fdcff, .5, 0, .45); nwarm = warm.on(.95); glow = Mat('plain', 0xfff3df, .4, 0, .47)
glass, solid, near, foot, clear_ = (Geo().push(ry=TURN) for _ in range(5)); T3 = rotY(TURN)
# the lower balcony, on the side that faces the park: its floor, the top of its windows, how far it reaches along the wall, and which part of that is open to the lounge
BAL, BTOP, BZ0, BZ1, OZ0, OZ1 = 82.2, 86.8, -8.5, 25., -7.6, 9.9
def turned(p): return [round(float(v), 3) for v in T3 @ np.array(p, float)]
# --- plan of the shaft and the deck: a round back, straight sides, and the landing ring as a smaller circle far in front
PZ, R0, R1 = 35., 20.6, 14.; TIP = PZ + R1
def rear(a, o=0.): c = np.cos(a); return np.stack([(20.4 + o) * np.sin(a), -.94 - (14.4 + o) * np.abs(c) ** 1.7], -1)
phi = math.asin((R0 - R1) / PZ); h1 = np.concatenate([rear(np.linspace(0, math.pi / 2, 60)), [[R0 * math.cos(phi), R0 * math.sin(phi)]], np.stack([R1 * np.cos(np.linspace(phi, math.pi / 2, 50)), PZ + R1 * np.sin(np.linspace(phi, math.pi / 2, 50))], 1)])
def even(P, n): P = np.asarray(P, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); q = np.linspace(0, L[-1], n); return np.stack([np.interp(q, L, P[:, k]) for k in range(P.shape[1])], 1)
def both(P): return np.concatenate([P, (P * [-1, 1])[::-1][1:]])  # the right half, then back along the left one
def normals(P): t = unit(np.gradient(P, axis=0)); return np.stack([t[:, 1], -t[:, 0]], 1)
def half(P): n = normals(P); return n if n[len(n) // 2][0] > 0 else -n
def taper(y): return 1 + .075 * (1 - np.asarray(y, float) / DECK)  # a little wider at the foot
def at(p, y, o=0., n=None): q = np.asarray(p, float) + (o * np.asarray(n) if n is not None else 0); k = taper(y); return np.array([q[0] * k, y, (q[1] + 1.) * k - 1.])
# the side walls end in one long curve that swings out from the shaft to the tip of the deck
ZS, YS, YT = 11., 40., DECK - 4.4
def cut(z): c = np.clip((TIP - np.asarray(z, float)) / (TIP - ZS), 0, 1); return np.where(np.asarray(z) <= ZS, 0., YS + (YT - YS) * np.sqrt(1 - c * c))
def panes(P, y0, y1, st, voff=0.):  # a flat strip of glass from floor to floor. P: two plan points, outside on their right
    n = max(1, int(round((y1 - y0) / 16))); ys = np.linspace(y0, y1, n + 1); G = np.stack([np.stack([at(P[0], y), at(P[1], y)]) for y in ys]); d = G[0, 1] - G[0, 0]; nn = unit([d[2], 0, -d[0]]); m = Mat('plain', 0xffffff, .1).but(L=st, t=1); k = panes.k = panes.k + 1; U = np.zeros((n + 1, 2, 2)); U[:, 0, 0] = k * 1.5; U[:, 1, 0] = (k + 1) * 1.5; U[..., 1] = (ys - LOW + voff)[:, None]; glass.grid(G, m, U=U, N=np.tile(nn, (n + 1, 2, 1)))
panes.k = 0
def flute(g, p, n, y0, y1, w=1.05, d=.85, m=fin_, tap=True):  # one upright rib: two cheeks and a face, open at the back
    t = np.array([-n[1], n[0]]); q = [p - t * w / 2 - n * .1, p - t * w * .38 + n * d, p + t * w * .38 + n * d, p + t * w / 2 - n * .1]; ys = np.linspace(y0, y1, max(2, int((y1 - y0) / 12) + 1)); f = at if tap else (lambda a, y: np.array([a[0], y, a[1]]))
    for i in range(3):
        G = np.stack([np.stack([f(q[i], y), f(q[i + 1], y)]) for y in ys]); e = unit(q[i + 1] - q[i]); nn = np.array([e[1], 0, -e[0]]); nn = nn if (nn[[0, 2]] @ n > 1e-3 if i == 1 else nn[[0, 2]] @ (t * (i - 1)) > 0) else -nn; l = np.linalg.norm(q[i + 1] - q[i]); U = np.stack([np.stack([[0, -y], [l, -y]]) for y in ys]); g.grid(G, m, U=U, N=np.tile(nn, (len(ys), 2, 1)))
    for y, s in ((y0, -1), (y1, 1)): g.add([f(a, y) for a in q], np.tile([0., s, 0], (4, 1)), [[0, 1, 2], [0, 2, 3]], m)
NF = 33; H1 = even(h1, NF * 2 - 1); HN = half(H1); COL = []  # odd points carry a rib, the glass runs between two ribs
for s in (1, -1):
    F = np.array([s, 1.])
    for i in range(0, len(H1), 2):
        if i == 0 and s < 0 or i == len(H1) - 1 and s < 0: continue
        p, n = H1[i] * F, HN[i] * F; z = float(p[1]); y0 = float(cut(z)) if z > ZS else LOW - 1.5; y1 = ROOF + 1.0 if z < 1.5 else DECK - 3.
        if s < 0 and OZ0 - .3 < z < OZ1 + .3: flute(solid, p, n, y0, BAL - 1.6); flute(solid, p, n, BTOP + .5, y1); COL.append((p, n, z)); continue
        if y1 - y0 > .6: flute(solid, p, n, y0 - .5 if z > ZS else y0, y1); COL.append((p, n, z))
    for i in range(0, len(H1) - 2, 2):
        a, b = H1[i] * F, H1[i + 2] * F; z = float(max(a[1], b[1])); y0 = float(cut((a[1] + b[1]) / 2)) if z > ZS + 1 else LOW - 1.5; y1 = ROOF + .6 if z < 2.6 else DECK - 3.
        if s < 0 and OZ0 < (a[1] + b[1]) / 2 < OZ1: panes((b, a), y0, BAL - 1.2, 0); panes((b, a), BTOP + .3, min(y1, DECK - .6), 0); y1 > DECK and panes((b, a), DECK - .6, y1, 4); continue
        if y1 - y0 > .6: panes((a, b) if s > 0 else (b, a), y0, min(y1, DECK - .6), 0); y1 > DECK and panes((a, b) if s > 0 else (b, a), DECK - .6, y1, 4)
# every third rib reaches the pavement as a column
for i, (p, n, z) in enumerate(COL):
    if i % 3 == 0 and z < ZS + 1: q = at(p, 4., .1, n); foot.box(q[0], 4.3, q[2], 1.15, 8.8, 1.5, fin_, .08, ry=math.atan2(n[0], n[1])); foot.solid(q[0], 4.3, q[2], 1.2, 8.8, 1.5, rotY(math.atan2(n[0], n[1])))
for y, h, o, m in ((LOW - 1.7, 1.2, .95, stone), (ROOF + 1.1, .5, 1., pale)):  # ledges at the foot of the glass and round the roof
    P = both(np.array([q for q in h1 if q[1] <= (ZS if y < 50 else 2.)])); n = half(P[:len(P) // 2 + 1]); n = np.concatenate([n, (n * [-1, 1])[::-1][1:]]); G = lambda yy, oo: np.stack([at(a, yy, oo, b) for a, b in zip(P, n)])
    for (y0, o0), (y1, o1) in (((y - h / 2, -.5), (y - h / 2, o)), ((y - h / 2, o), (y + h / 2, o)), ((y + h / 2, o), (y + h / 2, -.6))): solid.grid(np.stack([G(y0, o0), G(y1, o1)]), m)
# --- the lower balcony: a crescent of concrete with a thick lip, a glass rail, and tall windows between pillars of warm stone behind it
seg = np.array([q for q in even(h1, 700) if BZ0 <= q[1] <= BZ1]); WB = even(seg, 61); NB = half(WB); NB = NB if NB[30][0] > 0 else -NB; WB, NB = WB * [-1, 1], NB * [-1, 1]; tb = np.linspace(0, 1, 61); DB = 8.4 * np.sin(tb * math.pi) ** .6
con, trav = Mat('concrete', 0xb7afa2, .78), Mat('stone', 0xc79a63, .55, tile=2.2); bl = lambda k, o, y: np.stack([at(q + n * (d * k + o), y) for q, n, d in zip(WB, NB, DB)])
for a, b, m in ((bl(0, -.6, BAL - 2.7), bl(.55, 0, BAL - 1.75), con), (bl(.55, 0, BAL - 1.75), bl(1, -.5, BAL - .95), con), (bl(1, -.5, BAL - .95), bl(1, 0, BAL - .6), con), (bl(1, 0, BAL - .6), bl(1, .06, BAL + .1), con), (bl(1, .06, BAL + .1), bl(1, -.1, BAL + .3), con), (bl(1, -.1, BAL + .3), bl(1, -.6, BAL + .3), con), (bl(1, -.6, BAL + .3), bl(1, -.62, BAL), con)): solid.grid(np.stack([a, b]), m)
pvb = Mat('slabs', 0xb9b2a4, .55); K6 = np.linspace(0, 1, 7); solid.grid(np.stack([bl(0, -.7, BAL) * (1 - k) + bl(1, -.61, BAL) * k for k in K6]), pvb, U=np.stack([(bl(0, -.7, BAL) * (1 - k) + bl(1, -.61, BAL) * k)[:, [0, 2]] for k in K6]), N=np.tile([0, 1., 0], (7, 61, 1)))
solid.tube(bl(1, .1, BAL - .28)[1:-1], .06, nwarm.on(.5).col(0xffe0ae), 4); GR = bl(1, -.34, BAL + .3)[2:-2]; clear_.grid(np.stack([GR, GR + [0, 1.0, 0]]), white); solid.tube(GR + [0, 1.02, 0], .035, steel, 5); [near.box(*(GR[i] + [0, .5, 0]), .05, 1., .05, steel, .01) for i in range(0, len(GR), 5)]
WO = [i for i in range(61) if OZ0 <= WB[i][1] <= OZ1]; ow = lambda o, y: np.stack([at(WB[i] + NB[i] * o, y) for i in WO])
for a, b in ((ow(-.6, BTOP), ow(1.3, BTOP)), (ow(1.3, BTOP), ow(1.3, BTOP + .9)), (ow(1.3, BTOP + .9), ow(-.1, BTOP + 1.1))): solid.grid(np.stack([a, b]), con)  # the beam over the windows
solid.tube(ow(1.31, BTOP + .2), .04, nwarm.on(.5), 4); GW = ow(-.62, BAL); npl = 6
for j in range(npl):
    i = WO[int(round(j * (len(WO) - 1) / (npl - 1)))]; q, n = WB[i], NB[i]; c = at(q - n * .3, 0); ry = math.atan2(n[0], n[1]); solid.box(c[0], (BAL + BTOP) / 2, c[2], 1.15, BTOP - BAL + .1, 1.35, trav, .06, ry=ry, solid=True)
for j in range(len(WO) - 1):  # glass from pillar to pillar; the second and the fourth bay stand open
    bay = int((j + .5) / (len(WO) - 1) * (npl - 1)); a, b = GW[j], GW[j + 1]; opn = bay in (1, 3); y0 = BAL + 3.1 if opn else BAL; clear_.grid([[[a[0], y0, a[2]], [b[0], y0, b[2]]], [[a[0], BTOP, a[2]], [b[0], BTOP, b[2]]]], white); L = float(np.hypot(b[0] - a[0], b[2] - a[2])); ry = -math.atan2(b[2] - a[2], b[0] - a[0]); m2 = (a + b) / 2
    solid.box(m2[0], BAL + 3.1, m2[2], L + .02, .09, .14, bronze, .02, ry=ry); opn or solid.box(m2[0], BAL + .05, m2[2], L + .02, .1, .16, bronze, .02, ry=ry); opn or solid.solid(m2[0], BAL + 1.55, m2[2], L, 3.1, .16, rotY(ry)); solid.solid(m2[0], (BAL + 3.1 + BTOP) / 2, m2[2], L, BTOP - BAL - 3.1, .16, rotY(ry))
for t, w in ((.16, 2.6), (.84, 2.6), (.5, 3.2)):  # planters, a bowl of fire, chairs that look over the park
    i = int(t * 60); q, n, d = WB[i], NB[i], DB[i]; c = at(q + n * (d - 1.5), 0); ry = math.atan2(n[0], n[1]); solid.box(c[0], BAL + .32, c[2], w, .64, 1., con, .05, ry=ry, solid=True); solid.box(c[0], BAL + .65, c[2], w - .16, .02, .84, Mat('leaves', 0x7d9450, .9), .005, ry=ry)
i = 22; c = at(WB[i] + NB[i] * (DB[i] * .55), 0); solid.lathe([(.55, 0), (.95, .34), (1.0, .42), (.9, .44), (.82, .36), (0, .34)], con, 24, (c[0], BAL, c[2])); solid.lathe([(.5, .36), (.3, .44), (0, .5)], amber.on(.3).col(0xff8a30), 12, (c[0], BAL, c[2])); solid.solid(c[0], BAL + .2, c[2], 1.5, .42, 1.5)
for i, sd2 in ((27, .5), (31, .5), (35, .5), (39, .5)):
    q, n, d = WB[i], NB[i], DB[i]; c = at(q + n * (d * .6), 0); ry = math.atan2(n[0], n[1])
    with solid.push(c[0], BAL, c[2], ry=ry): solid.box(0, .3, 0, .75, .1, 1.5, white.but(L=LAYERS.index('cloth'), t=.3).col(0xd9d2c4), .04); solid.box(0, .62, -.72, .75, .66, .1, white.but(L=LAYERS.index('cloth'), t=.3).col(0xd9d2c4), .04, R=rotX(-.5)); solid.box(0, .14, 0, .6, .28, 1.2, Mat('walnut', 0x6b4a30, .5), .02)
near.tube(ow(-.3, BTOP - .12), .035, nwarm.on(.5), 4, cap=False)
back = Mat('walnut', 0x3a2618, .6); solid.box(-7.16, (BAL + BTOP) / 2, 1.15, .4, BTOP - BAL + .2, 17.6, back, .02); solid.box(-13.7, (BAL + BTOP) / 2, 9.85, 13.4, BTOP - BAL + .2, .4, back, .02); solid.box(-13.6, (BAL + BTOP) / 2, -7.62, 13., BTOP - BAL + .2, .4, back, .02)  # the walls behind the lounge, seen between its slats
# --- the building inside the open front: a face of stone bars and windows that leans out toward the ground
IW = 16.6; face = lambda y: ZS + .4 + 7.2 * (1 - np.asarray(y, float) / YS)
def lean(x0, x1, y0, y1): return np.array([[x0, y0, face(y0)], [x1, y0, face(y0)]]), np.array([[x0, y1, face(y1)], [x1, y1, face(y1)]])
sl = unit([0, 7.2 / YS, 1.])
for i in range(12):
    x0 = -IW + i * 2 * IW / 12; x1 = x0 + 2 * IW / 12; ys = np.linspace(LOW - 1.5, YS + 6, 4); G = np.stack([np.stack([[x0, y, face(y)], [x1, y, face(y)]]) for y in ys]); U = np.zeros((4, 2, 2)); U[:, 0, 0] = 600 + i * 3; U[:, 1, 0] = 603 + i * 3; U[..., 1] = (ys - LOW)[:, None]; glass.grid(G, Mat('plain', 0xffffff, .1).but(L=0, t=1), U=U, N=np.tile(sl, (4, 2, 1)))
for i in range(13): x = -IW + i * 2 * IW / 12; solid.tube([[x, y, face(y) + .12] for y in (LOW - 2, YS + 5)], 1, stone, 4, prof=[(-.32, -.35), (.32, -.35), (.32, .35), (-.32, .35)])
y = LOW - .3
while y < YS + 5: solid.box(0, y, face(y) + .1, 2 * IW + .8, .75, .5, stone, .06); y += FLOOR
for s in (-1, 1):  # its two flanks, and the thick edge of the side walls
    for k in range(3): za, zb = ZS - 1.5 + k * 3., ZS + 1.5 + k * 3.; yt = YS * (1 - max(0, (zb - ZS - .4)) / 7.2) if zb > ZS + .4 else YS + 4; yt = max(yt, LOW + 1); P = ((np.array([s * IW, za]), np.array([s * IW, zb])) if s < 0 else (np.array([s * IW, zb]), np.array([s * IW, za]))); G = np.stack([np.stack([[P[0][0], y, P[0][1]], [P[1][0], y, P[1][1]]]) for y in (LOW - 1.5, yt)]); glass.grid(G, Mat('plain', 0xffffff, .1).but(L=0, t=1), U=np.array([[[700 + k * 3, 1], [703 + k * 3, 1]], [[700 + k * 3, yt - LOW]] * 2]), N=np.tile([s, 0., 0], (2, 2, 1)))
    solid.box(s * 18.8, (YS + 12) / 2, ZS + .1, 4.6, YS + 12, 1.7, stone, .12); solid.tube([[s * (IW + .1), y, face(y) + .1] for y in (LOW - 2, YS + 3)], 1, stone, 4, prof=[(-.6, -.5), (.6, -.5), (.6, .6), (-.6, .6)]); solid.solid(s * 18.8, (YS + 12) / 2, ZS + .1, 4.6, YS + 12, 1.7)
# --- the belly: one smooth shell from the front of the shaft out to the tip, with ribs and lines of light
def wide(z): z = np.asarray(z, float); r = np.array([q for q in h1 if q[1] > -1.]); i = np.argsort(r[:, 1]); return np.interp(z, r[i, 1], r[i, 0])
th = np.linspace(.02, math.pi / 2 - .012, 26); bz = TIP - (TIP - ZS) * np.cos(th); by = YS + (YT - YS) * np.sin(th); xs = np.linspace(-1, 1, 17)
def belly(z, y, u, o=0.): w = float(wide(z)) - .15; return np.array([w * u * taper(y), y - (1 - u * u) * 1.7 * min(1, (z - ZS) / 8) - o, (z + 1) * taper(y) - 1])
BG = np.stack([np.stack([belly(z, y, u) for u in xs]) for z, y in zip(bz, by)]); solid.grid(BG, pale.but(t=5.))
for u in np.linspace(-.86, .86, 9): solid.tube([belly(z, y, u, .22) for z, y in zip(bz[:-1], by[:-1])], .3, stone, 6)
for u in (-.645, -.215, .215, .645): solid.tube([belly(z, y, u, .1) for z, y in zip(bz[3:-1], by[3:-1])], .42, nwarm, 4, cap=False)
for s in (-1, 1): solid.tube([belly(z, y, s * 1.02, .25) for z, y in zip(bz, by)], 1, pale, 4, prof=[(-.55, -.6), (.55, -.6), (.55, .6), (-.55, .6)])  # its bright edge
# --- the leaning strut: two stone ribs with a glazed lift shaft between them
S0, S1 = np.array([0, 0., 36.5]), np.array([0, 76., 19.5]); sd = unit(S1 - S0); sn = np.array([0, -sd[2], sd[1]]); SR = np.stack([[1., 0, 0], sd, np.cross([1., 0, 0], sd)], 1); sm, sl_ = (S0 + S1) / 2, float(np.linalg.norm(S1 - S0))
for s in (-1, 1): solid.box(sm[0] + s * 3.3, sm[1], sm[2], 1.3, sl_ + 3, 3.4, stone, .12, R=SR); solid.box(sm[0] + s * 2.62, *(sm + sn * 1.2)[1:], .06, sl_, .12, nwarm, .01, R=SR); solid.box(sm[0] + s * 3.97, sm[1], sm[2], .06, sl_, .4, nwarm, .01, R=SR)
n = 7
for sg in (1, -1):
    ys = np.linspace(.0, 1, n + 1); G = np.stack([np.stack([S0 + (S1 - S0) * t + sn * 1.05 * sg + [x, 0, 0] for x in (-2.7, 2.7)]) for t in ys]); U = np.zeros((n + 1, 2, 2)); U[:, 0, 0] = 800; U[:, 1, 0] = 804.5; U[..., 1] = (ys * sl_)[:, None]; glass.grid(G, Mat('plain', 0xffffff, .1).but(L=0, t=1), U=U, N=np.tile(sn * sg, (n + 1, 2, 1)))
for t in np.linspace(.04, .97, 19): solid.box(*(S0 + (S1 - S0) * t), 5.5, .3, 2.5, stone, .03, R=SR)
solid.solid(*sm, 7.9, sl_, 3.4, SR); foot.box(0, 1., 36.7, 10., 2., 5.4, granite, .12, solid=True); foot.box(0, 2.06, 36.7, 8.8, .1, 4.4, steel, .02)
# --- rim of the deck: a bright band all round, and the name on both sides
E1 = np.array([q for q in even(h1, 120) if q[1] > .8]); EN = half(E1); E1 = np.concatenate([E1, (E1 * [-1, 1])[::-1][1:]]); EN = np.concatenate([EN, (EN * [-1, 1])[::-1][1:]]); edge = lambda o, y: np.stack([[*(p + n * o)] for p, n in zip(E1, EN)]) if y is None else np.stack([[(p + n * o)[0], y, (p + n * o)[1]] for p, n in zip(E1, EN)])
for (o1, y1), (o2, y2), m in (((-.6, DECK - 3.5), (.95, DECK - 3.3), pale), ((.95, DECK - 3.3), (1.5, DECK - 1.2), pale), ((1.5, DECK - 1.2), (1.5, DECK - .5), bronze), ((1.5, DECK - .5), (1.35, DECK + .35), pale), ((1.35, DECK + .35), (.75, DECK + .35), pale), ((.75, DECK + .35), (.7, DECK), steel)): solid.grid(np.stack([edge(o1, y1), edge(o2, y2)]), m)
solid.tube(edge(1.52, DECK - .85), .07, nwarm.on(.5).col(0xffe0ae), 4); solid.tube(edge(1.0, DECK - 3.36), .06, cool.on(.95), 4)
def letters(s):
    a, b = np.array([R0 * math.cos(phi) * s, R0 * math.sin(phi)]), np.array([R1 * math.cos(phi) * s, PZ + R1 * math.sin(phi)]); d = unit(b - a); nn = np.array([d[1], -d[0]]) * (1 if s > 0 else -1); mid = a + (b - a) * .5; o = mid + nn * 2.0
    R = np.stack([np.array([-d[0], 0, -d[1]]) if s > 0 else np.array([d[0], 0, d[1]]), [0, 1., 0], [nn[0], 0, nn[1]]], 1); sh = np.eye(3); sh[0, 1] = .2  # leaning letters
    solid.text('ARDENT', 7.6, .7, glow.but(g=.13).col(0xffffff), R=R @ sh, at=(o[0], DECK - 4.3, o[1]), b=.05, space=1.12); solid.text('ARDENT', 7.6, .3, dark, R=R @ sh, at=(o[0] - nn[0] * .5, DECK - 4.3, o[1] - nn[1] * .5), b=.14, space=1.12)
    for t in np.linspace(.1, .9, 9): q = a + (b - a) * t; solid.box(q[0] + nn[0] * 1.2, DECK - 3.4, q[1] + nn[1] * 1.2, .16, .16, 1.3, dark, .02, ry=math.atan2(nn[0], nn[1])); solid.box(q[0] + nn[0] * 1.0, DECK - 5.4, q[1] + nn[1] * 1.0, .16, .16, 1.7, dark, .02, ry=math.atan2(nn[0], nn[1]))
letters(1); letters(-1)
# --- the deck
def flat(g, P, m, y=DECK + .012): P = np.asarray(P, float); T = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in P]]); Q = np.column_stack([P[:, 0], np.full(len(P), y), P[:, 1]]); I = np.array(T); a = Q[I[:, 1]] - Q[I[:, 0]]; b = Q[I[:, 2]] - Q[I[:, 0]]; f = np.cross(a, b)[:, 1] < 0; I[f] = I[f][:, ::-1]; g.add(Q, np.tile([0, 1., 0], (len(Q), 1)), I, m, P)
def ring(g, x, z, r0, r1, m, a0=0, a1=2 * math.pi, n=64, y=DECK + .012): t = np.linspace(a0, a1, n + 1); G = np.stack([np.column_stack([x + r * np.cos(t), np.full(n + 1, y), z + r * np.sin(t)]) for r in (r1, r0)]); g.grid(G, m, U=G[..., [0, 2]], N=np.tile([0, 1., 0], (2, n + 1, 1)), flip=False)
fr = lambda x: 7.2 - 5.0 * (np.asarray(x) / 20.6) ** 2  # the glass front of the hall
zz = np.concatenate([np.linspace(1.4, 36, 22), PZ + R1 * np.sin(np.linspace(.12, math.pi / 2 - .02, 14))]); GD = np.stack([np.stack([np.linspace(-1, 1, 25) * (float(wide(z)) + .75), np.full(25, DECK), np.full(25, z)], 1) for z in zz]); solid.grid(GD, deckm, U=GD[..., [0, 2]], N=np.tile([0, 1., 0], (len(zz), 25, 1)))
RP = 9.4; ring(solid, 0, PZ, 0, RP, green, y=DECK + .008); ring(solid, 0, PZ, RP, RP + .5, paint); ring(solid, 0, PZ, RP - 1.5, RP - .9, amber); ring(solid, 0, PZ, 4.3, 5., amber, math.pi * .5 + .42, math.pi * 2.5 - .42); [flat(solid, [(s * (RP - 1.2), PZ - .32), (s * 5., PZ - .32), (s * 5., PZ + .32), (s * (RP - 1.2), PZ + .32)], amber) for s in (-1, 1)]
flat(solid, [(0, PZ + 6.4), (.75, PZ + .9), (0, PZ - 4.4), (-.75, PZ + .9)], paint)
RW = PZ - RP
for s in (-1, 1):  # the walk: a dark runner between two channels of light
    flat(solid, [(s * 0, 8.2), (s * 2.55, 8.2), (s * 2.55, RW - .6), (s * 0, RW - .2)], granite.col(0x34383c), DECK + .006); flat(solid, [(s * 2.68, 8.2), (s * 2.84, 8.2), (s * 2.84, RW - .7), (s * 2.68, RW - .7)], cool.on(.42), DECK + .014)
    for z in np.arange(10, 25, 1.7): flat(solid, [(s * 2.2, z), (s * 2.4, z), (s * 2.4, z + .7), (s * 2.2, z + .7)], amber)
    solid.box(s * 6.6, DECK + .28, 17.6, 1.5, .56, 12.6, stone, .05, solid=True); flat(solid, [(s * 5.98, 11.4), (s * 7.22, 11.4), (s * 7.22, 23.8), (s * 5.98, 23.8)], Mat('leaves', 0x6f8a4a, .9), DECK + .57); solid.box(s * 5.83, DECK + .1, 17.6, .05, .05, 12.4, nwarm.on(.5), .01)
HATCH = [(s * 4.15, z) for z in (23.6, 20.1, 16.6, 13.1) for s in (-1, 1)]
for x, z in HATCH:
    solid.box(x, DECK - .01, z, 1.72, .06, 1.72, steel, .02)
    for i in range(4): a = i * math.pi / 2; solid.box(x + .7 * math.cos(a) * 1.02, DECK + .03, z + .7 * math.sin(a) * 1.02, .14, .02, .14, dark, .01)
# three broken rings stand over the walk; the suit comes off between them
def arch(z, sp, tilt):
    for s in (-1, 1):
        a = np.linspace(-.62, 1.0 + sp, 15); P = np.stack([s * 3.42 * np.cos(a), DECK + 1.75 + 3.42 * np.sin(a), np.full(15, z)], 1); solid.tube(P, 1, dark.but(m=.7, r=.35), 4, prof=[(-.16, -.36), (.16, -.36), (.16, .36), (-.16, .36)]); solid.tube(P + (P - [0, DECK + 1.75, z]) * -.055, .035, cool.on(.5), 4, cap=False); solid.tube([[p[0], p[1], z + .3] for p in P], .05, steel, 5)
        for j in range(4): b = -.32 + j * (1.2 + sp) / 3.6; c, q = math.cos(b), math.sin(b); solid.box(s * 3.86 * c, DECK + 1.75 + 3.86 * q, z + tilt * .1, .1, 1.12, 1.35, amber.but(L=LAYERS.index('panel'), r=.3, m=.85).col(0xd0a044), .02, R=rotZ(s * b)); solid.box(s * 3.79 * c, DECK + 1.75 + 3.79 * q, z, .03, .9, .08, cool.on(.42), .005, R=rotZ(s * b))
        solid.box(s * 3.05, DECK + .16, z, .8, .34, 1.0, dark, .04); solid.solid(s * 3.35, DECK + 1.2, z, .4, 2.4, .7)
for z, sp, tl in ((14.85, .12, 1), (18.35, 0, -1), (21.85, .24, 1)): arch(z, sp, tl)
lampP = [p for p in (E1 - EN * .55)[4:-4:7]]
for p in lampP: solid.cyl(p[0], DECK + .03, p[1], .17, .07, steel, 10, .02); solid.cyl(p[0], DECK + .068, p[1], .11, .03, nwarm.on(.45), 8, .01)
nb = lambda o, y: [[(p + n * o)[0], y, (p + n * o)[1]] for p, n in zip(E1[2:-2], EN[2:-2])]
near.rail(nb(1.05, DECK + .3), steel, .8, 2, .025, 2.4)
# --- terrace: a crescent over the front of the hall, its edge a second bright line
tx = np.linspace(-1, 1, 49); TF = np.stack([20.9 * np.sin(tx * math.pi / 2), 1.0 + 11.6 * np.cos(tx * math.pi / 2) ** .8], 1); TI = np.stack([19.4 * np.sin(tx * math.pi / 2), fr(19.4 * np.sin(tx * math.pi / 2)) - .4], 1)
lay = lambda a, y: np.column_stack([a[:, 0], np.full(len(a), y), a[:, 1]]); TN = unit(np.stack([TF[:, 0] / 20.9 ** 2, (TF[:, 1] - 1.) / 11.6 ** 2], 1))
for (a, y1), (b, y2), m in (((TI, ROOF + .1), (TF - TN * .9, ROOF + .2), pale), ((TF - TN * .9, ROOF + .2), (TF, ROOF + .5), pale), ((TF, ROOF + .5), (TF, ROOF + 1.1), pale), ((TF, ROOF + 1.1), (TF - TN * .3, ROOF + 1.3), pale), ((TF - TN * .3, ROOF + 1.3), (TF - TN * .4, ROOF + .85), steel)): solid.grid(np.stack([lay(a, y1), lay(b, y2)]), m)
solid.tube(lay(TF + TN * .02, ROOF + .8), .06, nwarm.on(.5).col(0xffe0ae), 4); near.rail(lay(TF - TN * .4, ROOF + .85)[::2], steel, 1.0, 1, .022, 2.4)
RP2 = np.concatenate([TF - TN * .4, rear(np.linspace(math.pi / 2, -math.pi / 2, 41), -.2)]); flat(solid, RP2, granite.col(0x6d6a64), ROOF + .85)
for x, z in ((-16, 1.5), (16, 1.5), (-15.5, -4.5), (15.5, -4.5)): solid.box(x, ROOF + 1.2, z, 3.2, .7, 1.4, stone, .05); flat(solid, [(x - 1.4, z - .55), (x + 1.4, z - .55), (x + 1.4, z + .55), (x - 1.4, z + .55)], Mat('leaves', 0x6f8a4a, .9), ROOF + 1.57)
# --- the fin: the flutes of the back run on upward, cut off along a curve that sweeps down to the terrace; a leaning glass front stands between its two sides
FW = 12.2; zf = lambda y: curve([(ROOF, 6.4), (ROOF + 5, 1.2), (ROOF + 13, -2.4), (ROOF + 26, -5.0), (TOP, -6.6)], y); yy_ = np.linspace(ROOF, TOP, 120); zz_ = zf(yy_)
def ftop(z): return np.where(np.asarray(z) <= zz_[-1], TOP, np.interp(-np.asarray(z), -zz_, yy_))
q = rear(np.linspace(0, .5, 20)); q = q[q[:, 0] < FW - 2.4]; cz = q[-1][1]; c4 = bez((q[-1][0], cz, 0), (FW - .9, cz + .7, 0), (FW, cz + 1.5, 0), (FW, cz + 4.4, 0), 10)[:, :2]; FH = np.concatenate([q, c4[1:], [[FW, 6.4]]]); FL = even(FH, 31); FNn = half(FL); keep = lambda p: float(ftop(p[1]))
for s in (1, -1):
    F = np.array([s, 1.])
    for i in range(0, len(FL), 2):
        if i == 0 and s < 0: continue
        p, n = FL[i] * F, FNn[i] * F; y1 = keep(p); y1 > ROOF + 2 and flute(solid, p, n, ROOF + .8, y1, tap=False, w=.95, d=.75)
    for i in range(0, len(FL) - 2, 2):
        a, b = FL[i] * F, FL[i + 2] * F; y1 = keep(a if a[1] > b[1] else b)
        if y1 > ROOF + 2: ys = np.linspace(ROOF + .8, y1, max(2, int((y1 - ROOF) / 14) + 1)); P = (a, b) if s > 0 else (b, a); G = np.stack([np.stack([[P[0][0], y, P[0][1]], [P[1][0], y, P[1][1]]]) for y in ys]); d = P[1] - P[0]; k = panes.k = panes.k + 1; U = np.zeros((len(ys), 2, 2)); U[:, 0, 0] = k * 1.5; U[:, 1, 0] = k * 1.5 + 1.5; U[..., 1] = (ys - ROOF)[:, None]; glass.grid(G, Mat('plain', 0xffffff, .1).but(L=0, t=1), U=U, N=np.tile(unit([d[1], 0, -d[0]]), (len(ys), 2, 1)))
fy = np.concatenate([np.linspace(ROOF + .8, ROOF + 14, 12), np.linspace(ROOF + 18, TOP + .3, 9)])
for s in (-1, 1):  # thick front edges of the two sides, and their inner faces
    x0, x1 = 9.9, FW + .85; prof_ = lambda x, dz: np.stack([[s * x, y, float(zf(min(y, TOP))) + dz] for y in fy])
    for a, b, nn in ((prof_(x0, .5), prof_(x1, .5), None), (prof_(x1, .5), prof_(x1, -1.4), [s, 0, 0]), (prof_(x0, -3.2), prof_(x0, .5), [-s, 0, 0])): solid.grid(np.stack([a, b]), pale if nn is None else stone, N=None if nn is None else np.tile(np.array(nn, float), (2, len(fy), 1)))
    solid.tube([[s * x0 * .992, y, float(zf(min(y, TOP))) - 1.0] for y in fy], .06, nwarm, 4, cap=False)
NG = 8; gx = np.linspace(-9.9, 9.9, NG + 1); bow = lambda x: 1.5 * (1 - (x / 9.9) ** 2); gy = np.linspace(ROOF + .8, TOP - 5, 16)
for j in range(NG):
    G = np.stack([np.stack([[x, y, float(zf(y)) - 1.9 + bow(x)] for x in gx[j:j + 2]]) for y in gy]); du = np.gradient(G.mean(1), axis=0); nn = unit(np.cross(G[:, 1] - G[:, 0], du)); U = np.zeros((len(gy), 2, 2)); U[:, 0, 0] = 900 + j * 3; U[:, 1, 0] = 903 + j * 3; U[..., 1] = (gy - ROOF)[:, None]; glass.grid(G, Mat('plain', 0xffffff, .1).but(L=0, t=1), U=U, N=np.repeat(nn[:, None], 2, 1))
xx = np.linspace(-9.9, 9.9, 13); y = ROOF + .8 + FLOOR
while y < TOP - 5: P = np.stack([[x, y, float(zf(y)) - 1.9 + bow(x) + .16] for x in xx]); solid.tube(P, 1, pale, 4, prof=[(-.3, -.17), (.3, -.17), (.3, .17), (-.3, .17)]); y += FLOOR
for x in gx[1:-1]: near.tube([[x, y, float(zf(y)) - 1.85 + bow(x)] for y in gy], .08, bronze, 4, cap=False)
# top: a lantern of glass between the sides, a flat lid, and the lamp that lights it at night
yl = TOP - 5; zl = float(zf(yl)); solid.box(0, yl + .1, (zl - 12.) / 2, 19.8, .5, abs(zl + 12.), pale, .05); solid.box(0, TOP + .2, -10.4, 2 * FW + 1., .6, 9.2, pale, .1); solid.box(0, TOP - 2.4, -10.6, 12., 4.4, 5., glow.on(.7).col(0xffd9a0), .1)
for x in np.linspace(-9.9, 9.9, 9): solid.box(x, TOP - 2.4, zl - .55, .22, 4.8, .3, bronze, .03)
clear_.box(0, TOP - 2.4, zl - .5, 19.8, 4.7, .06, white, .01)
for x, h in ((7.5, 12.), (9.2, 6.5), (6., 4.6)): solid.lathe([(.26, 0), (.2, h * .5), (.08, h * .52), (.05, h), (0, h)], steel, 8, (x, TOP + .4, -12.)); [near.tube([[x - .6 + i * .1, TOP + 1.8 + i * 1.6, -12.], [x + .6 - i * .1, TOP + 1.8 + i * 1.6, -12.]], .03, steel, 4) for i in range(2)]
beacons = [turned(p) for p in ([7.5, TOP + 12.6, -12.], [-FW - .6, TOP + .8, -7.], [FW + .6, TOP + .8, -7.], [0, DECK + .7, TIP + 1.], [-21.6, ROOF + 1.7, -1.], [21.6, ROOF + 1.7, -1.])]
# --- the emblem on both sides: an open ring with a flame standing in the gap
def emblem(g, R0, core, lit):
    t = np.linspace(math.pi * 1.5 + .36, math.pi * 3.5 - .36, 73); u = np.linspace(0, 1, 73); h = .55 + .5 * np.sin(u * math.pi) ** .8; P = np.stack([np.cos(t) * R0, np.sin(t) * R0, 0 * t], 1); n = np.stack([np.cos(t), np.sin(t), 0 * t], 1); sec = [(-1, -.35), (-1, .35), (-.55, .5), (.55, .5), (1, .35), (1, -.35)]
    G = np.stack([np.stack([P[i] + n[i] * a * h[i] + np.array([0, 0, b]) for a, b in sec]) for i in range(73)])
    for j in range(6): q = G[:, [j, (j + 1) % 6]]; g.grid(q, lit if j == 2 else core, flip=True)
    f = [(0, R0 * 1.24), (.62, R0 * .1), (.95, -R0 * .52), (0, -R0 * 1.22), (-.95, -R0 * .52), (-.62, R0 * .1)]; f = [(x * 1.25, y) for x, y in f]; g.prism(f, .9, core, .16, side=core); g.prism([(x * .74, y * .93 - .1) for x, y in f], .06, lit, .01, at=(0, 0, .47))
for s in (-1, 1):
    with solid.push(s * (FW + 2.1), ROOF + 11.5, -4.6, ry=s * math.pi / 2):
        emblem(solid, 6., steel.but(r=.3), glow.but(g=.16)); [solid.tube([[math.cos(a) * 5.6, math.sin(a) * 5.6, -.3], [math.cos(a) * 4.6, math.sin(a) * 4.6, -2.2]], .16, dark, 6) for a in (.5, 2.6, 3.7, 5.7)]
# --- foot: a glass lobby behind the columns, a stone core, revolving doors to the front
LP = both(np.array([q for q in h1 if q[1] <= 3.])) * .9; LP = np.concatenate([LP, [[-15.2, 9.], [-15.2, 14.6], [15.2, 14.6], [15.2, 9.]]]); LP = LP if LP[0][1] < 0 else LP[::-1]
def soffit(P, y): flat(foot, P, pale, y); foot.I[-1] = foot.I[-1][:, ::-1]; foot.N[-1] = -foot.N[-1]
OUTL = np.concatenate([both(np.array([q for q in h1 if q[1] <= ZS])) * 1.07, [[-17.6, 17.8], [17.6, 17.8]]]); soffit(OUTL, LOW - 2.1); flat(foot, OUTL * .985, marble.but(r=.2), .32)
W4 = np.concatenate([LP, LP[:1]]); H4 = LOW - 2.1; dz = 14.6
for j in range(len(W4) - 1):
    a, b = W4[j], W4[j + 1]; L = float(np.hypot(*(b - a)))
    if L < .05: continue
    k = max(1, int(round(L / 2.6))); ry = -math.atan2(b[1] - a[1], b[0] - a[0]); door = abs(a[1] - dz) < .01 and abs(b[1] - dz) < .01
    for i in range(k):
        p, r = a + (b - a) * i / k, a + (b - a) * (i + 1) / k; m2 = (p + r) / 2; mid = door and abs(m2[0]) < 1.6; y0 = 3.9 if mid else .3; clear_.grid([[[p[0], y0, p[1]], [r[0], y0, r[1]]], [[p[0], H4, p[1]], [r[0], H4, r[1]]]], white)
        if j % 3 == 0 or door: foot.box(p[0], H4 / 2, p[1], .14, H4, .22, bronze, .02, ry=ry)
        if not mid: foot.solid(m2[0], H4 / 2, m2[1], L / k, H4, .2, rotY(ry))
foot.box(0, H4 / 2, -1., 20, H4, 11, marble, .1, solid=True); [foot.box(i * 2.2, H4 / 2, 4.56, .12, H4 - .2, .12, bronze, .02) for i in range(-4, 5)]
for x in (-6.6, -2.2, 2.2, 6.6): foot.box(x, 1.6, 4.6, 1.9, 3.1, .1, steel, .02); foot.box(x, 3.35, 4.62, 2.1, .1, .14, nwarm.on(.42), .01)
foot.prism([(-3.6, -.55), (3.6, -.55), (3.4, .55), (-3.4, .55)], 1.15, granite, .05, at=(0, 1.0, 8.6), R=rotX(math.pi / 2)); foot.box(0, .75, 8.6, 6.6, .5, .8, bronze, .03)
for i in range(5): foot.box(0, H4 - .06, 12.6 - i * 1.9, 26 - i, .06, .16, nwarm.on(.46), .01)
foot.cyl(0, 2.1, dz, 1.4, .12, bronze, 28); foot.cyl(0, 3.92, dz, 1.5, .26, bronze, 28); [clear_.box(0, 2.1, dz, 2.6, 3.4, .03, white, .004, ry=a) for a in (.5, .5 + math.pi / 2)]
foot.prism([(-8, 0), (8, 0), (6.6, 5.0), (-6.6, 5.0)], .42, bronze, .08, R=rotX(math.pi / 2), at=(0, 5.2, dz + .2)); foot.box(0, 4.96, dz + 2.8, 12.5, .03, .09, nwarm.on(.45), .005); foot.text('ARDENT TOWER', 1.3, .22, glow.on(.44), at=(0, 6.3, dz + 5.), space=1.18); foot.box(0, 5.55, dz + 5., 12.6, .06, .1, steel, .01)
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
for x, z, sx, sz in ((-27.5, 25.7, 7, 8), (27.5, 25.7, 7, 8), (-28.5, 8, 5, 18), (-28.5, -14, 5, 18), (28.5, -14, 5, 18), (-14, -28.5, 18, 5), (14, -28.5, 18, 5)):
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
def stitch(g, rows): V = np.concatenate(rows); w = len(rows[0]); I = [v for i in range(len(rows) - 1) for j in range(w - 1) for v in (i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j)]; g.tri(V, I)
round_ = lambda P: np.concatenate([(P * [-1, 1])[::-1][:-1], P])  # from the left front round the back to the right front: open where the hall has its door
SO = np.array([q for q in even(h1, 40) if q[1] <= ZS + .5]); sn2 = round_(half(SO)); SO = round_(SO); stitch(solid, [np.stack([at(p, y, .7, n) for p, n in zip(SO, sn2)]) for y in (LOW - 2.1, BAL - 1.6)]); stitch(solid, [np.stack([at(p, y, .7, n) for p, n in zip(SO, sn2)]) for y in (BTOP + .2, DECK - 3)])
i0 = next(i for i, p in enumerate(SO) if p[1] < OZ0 + .4); stitch(solid, [np.stack([at(p, y, .7, n) for p, n in list(zip(SO, sn2))[i0:]]) for y in (BAL - 1.6, BTOP + .2)])  # between them the wall is missing on the park side
q4 = slice(None, None, 4); stitch(solid, [bl(0, -.6, BAL - 2.7)[q4], bl(.55, 0, BAL - 1.75)[q4], bl(1, 0, BAL - .7)[q4], bl(1, .05, BAL + .3)[q4]]); stitch(solid, [bl(0, -.9, BAL)[q4], bl(1, 0, BAL)[q4]]); stitch(solid, [bl(1, -.34, BAL)[q4], bl(1, -.34, BAL + 1.3)[q4]])
stitch(solid, [np.stack([at(p, y, .7, n) for p, n in zip(SO, sn2) if p[1] < 2.6]) for y in (DECK - 3, ROOF + 1.4)])
for s in (-1, 1):  # the side walls in front of the shaft, standing on the curve
    S = np.array([q for q in even(h1, 40) if ZS - 1 <= q[1] <= TIP - .5]) * [s, 1.]; stitch(solid, [np.stack([at(p, float(cut(p[1])) if p[1] > ZS else YS, 0) for p in S]), np.stack([at(p, DECK - 2.8, 0) for p in S])])
stitch(solid, [BG[i][::2] for i in range(0, 26, 3)] + [BG[25][::2]]); stitch(solid, [edge(o, y)[::4] for o, y in ((-.6, DECK - 3.5), (1.3, DECK - 3.), (1.5, DECK - .5), (1.35, DECK + .35), (.7, DECK + .35), (.7, DECK))])
V = edge(.75, DECK)[::4]; V = np.concatenate([V, [[0, DECK, 6]]]); n = len(V) - 1; solid.tri(V, [v for i in range(n - 1) for v in (i, n, i + 1)] + [n - 1, n, 0])
V = np.array([[-IW, LOW - 2, face(LOW - 2)], [IW, LOW - 2, face(LOW - 2)], [IW, YS + 4, face(YS + 4)], [-IW, YS + 4, face(YS + 4)], [-IW, LOW - 2, ZS], [IW, LOW - 2, ZS]]); solid.tri(V, [0, 1, 2, 0, 2, 3, 0, 3, 4, 1, 5, 2]); V = np.column_stack([OUTL[:, 0], np.full(len(OUTL), LOW - 2.1), OUTL[:, 1]]); n = len(V); solid.tri(np.concatenate([V, [[0, LOW - 2.1, 0]]]), [v for i in range(n) for v in (i, (i + 1) % n, n)])
V = np.column_stack([RP2[:, 0], np.full(len(RP2), ROOF + .85), RP2[:, 1]])[::3]; n = len(V); solid.tri(np.concatenate([V, [[0, ROOF + .85, -3]]]), [v for i in range(n) for v in (i, (i + 1) % n, n)]); stitch(solid, [lay(a, y)[::4] for a, y in ((TI, ROOF + .1), (TF - TN * .9, ROOF + .2), (TF, ROOF + .5), (TF, ROOF + 1.1), (TF - TN * .4, ROOF + 1.3), (TF - TN * .4, ROOF + .85))])
FO = round_(even(FH, 16)); stitch(solid, [np.stack([[p[0] * 1.05, ROOF + .8, p[1] - .3] for p in FO]), np.stack([[p[0] * 1.05, float(ftop(p[1])), p[1] - .3] for p in FO])]); gz = lambda x, y: float(zf(y)) - 1.8 + bow(min(9.9, abs(x))); stitch(solid, [np.stack([[x, y, gz(x, y) if abs(x) < 10 else float(zf(y)) + .5] for x in (-13, -9.95, -9.85, -5, 0, 5, 9.85, 9.95, 13)]) for y in (ROOF + .8, ROOF + 5, ROOF + 13, ROOF + 26, TOP)]); solid.solid(0, TOP + .2, -10.4, 2 * FW + 1., .6, 9.2)
if 'look' in A:
    d = A[A.index('look') + 1]; look('tower', [glass, solid, near, foot, plaza, clear_], [((60, 25, 165), (12, 78, 0), 58), ((-30, 60, 70), (-8, 84, 10), 60), ((-38, 92, 42), (-10, 84, 16), 60), ((20, 70, 60), (0, 85, 12), 50), ((-16, BAL + 2.2, 33), (-6, BAL + 1.6, 16), 80)], dirs=d); sys.exit()
tri = soup(solid, near, foot, plaza, glass); parts = {}
for k, g, dist in (('solid', solid, 7.), ('near', near, None), ('foot', foot, 5.), ('plaza', plaza, 4.), ('cradle', cradle, None)): P, N, U, C, M, I = g.arrays(); parts[k] = (P, N, U, C, M, I, shade(P, N, tri, dist, 26, .16) if dist else None, None)
for k, g in (('glass', glass), ('clear', clear_), ('water', water)): parts[k] = (*g.arrays(), None, None)
pack('tower', parts, dict(solids=solid.solids + foot.solids + plaza.solids, tris=solid.tris + foot.tris, beacons=beacons, trees=trees, beds=beds, hatch=HATCH, pad=[0, DECK, PZ], door=turned([0, H, dz + 2.2])))
