"""The armoury hall on the flight deck of Ardent Tower, with its lamp light baked in -> public/assets/home/hall.bin, hall.json, hall_light.jpg.
Height 0 is the deck. Run: blender --background --factory-startup --python tools/home/hall.py [-- look <folder> | fast]"""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; clear(); T0 = time.time()
bronze, steel, dark, black, pale = Mat('satin', 0xb08d5c, .34, .95), Mat('satin', 0xa9afb4, .34, .95), Mat('plain', 0x26292d, .5, .4), Mat('plain', 0x0b0c0e, .25, .2), Mat('plaster', 0xd8d3c8, .8)
gran, marb, wal, parq, leath, cloth, tread, hull, panel = Mat('granite', 0x4b4d51, .2), Mat('marble', 0xe2d9cc, .16), Mat('walnut', 0x6b4a30, .45), Mat('parquet', 0x9a7450, .42), Mat('leather', 0x5a3a26, .5), Mat('cloth', 0x55524e, .95), Mat('tread', 0x3a3d41, .5, .6), Mat('hull', 0x5b6168, .45, .6), Mat('panel', 0x8c8f90, .38, .8)
warm, white, cool, amber, red = (Mat('plain', c, .5, 0, .5) for c in (0xffc58c, 0xffeedd, 0x8fdcff, 0xffa040, 0xff4a30)); white_ = Mat('plain', 0xffffff, .5)
S0, H, GAL, EDGE = 1.35, 11.2, 5.3, 9.6
def rear(a, y=0., out=0.): c = np.cos(a); w = 20.4 - .3 * y / 11.4; d = 14.4 - .7 * y / 11.4; l = .41 + 1.04 * y / 11.4; return np.stack([(w + out) * np.sin(a), l - S0 - (d + out) * c ** 1.7], -1)
def rz(x, y=0., out=-.35): a = math.asin(max(-1, min(1, x / (20.4 + out)))); return float(rear(np.array(a), y, out)[1])
fz = lambda x: 7.2 - 5. * (np.asarray(x, float) / 20.6) ** 2
hall, near, clr, wire = Geo(), Geo(), Geo(), Geo()
def flat(g, P, m, y, up=1): P = np.asarray(P, float); T = np.array(tessellate_polygon([[Vector((p[0], p[1], 0)) for p in P]])); g.add(np.column_stack([P[:, 0], np.full(len(P), y), P[:, 1]]), np.tile([0, float(up), 0], (len(P), 1)), T, m, P)
def ring(g, x, z, r0, r1, m, y, a0=0, a1=2 * math.pi, n=72, up=1): t = np.linspace(a0, a1, n + 1); G = np.stack([np.column_stack([x + r * np.cos(t), np.full(n + 1, y), z + r * np.sin(t)]) for r in (r1, r0)]); g.grid(G, m, U=G[..., [0, 2]], N=np.tile([0, float(up), 0], (2, n + 1, 1)))
def plan(y, out, x0=-19.6, x1=19.6, front=0., n=33):  # outline of the room between two x values
    xs = np.linspace(x0, x1, n); return [(x, float(fz(x)) + front) for x in xs] + [(x, rz(x, y, out)) for x in xs[::-1]]
def walls(g, P, y0, y1, m, inward=False):  # upright faces along an open line of points
    P = np.asarray(P, float); g.grid(np.stack([np.column_stack([P[:, 0], np.full(len(P), y), P[:, 1]]) for y in (y0, y1)]), m, flip=inward)
TX, TZ = 0., -2.2  # the war table
# --- floor: dark stone, a pale ring round the table, wood in the two side bays
flat(hall, plan(0, -.2), gran, .02)
for r0, r1, m in ((3.3, 3.42, bronze), (3.42, 5.0, marb), (5.0, 5.12, bronze), (2.05, 2.25, cool.on(.3))): ring(hall, TX, TZ, r0, r1, m, .028 if m is not marb else .026)
for i in range(16): a = i * math.pi / 8 + .196; hall.box(TX + 4.21 * math.cos(a), .02, TZ + 4.21 * math.sin(a), 1.5, .02, .03, bronze, .004, ry=-a)
for s in (-1, 1):
    hall.box(s * 2.62, .02, 5.3, .05, .02, 3.6, bronze, .004); hall.box(s * 9.4, .02, -2, .06, .02, 14.5, bronze, .004)
    for i in range(7): hall.box(s * 2.62, .025, 3.8 + i * .5, .1, .02, .22, cool.on(.4), .004)
    flat(hall, [(s * x, z) for x, z in ((9.45, 5.95), (16., 4.1), (16., -7.2), (13.6, -9.4), (9.45, -9.4))], parq, .026)
# --- ceiling: a pale shell with ribs that fan out from above the table, and lamp lines between them
flat(hall, plan(H, -.2, front=.9), pale, H, -1); flat(hall, plan(H, .5, front=2.4), panel, H + .55, 1); xs = np.linspace(-20, 20, 41); e0 = [(x, float(fz(x)) + 2.4) for x in xs]
walls(hall, e0, H - .02, H + .55, bronze); flat(hall, e0 + [(x, float(fz(x)) + .9) for x in xs[::-1]], panel, H - .02, -1); walls(hall, [(x, z - 1.52) for x, z in e0], H - .02, H + .02, bronze)
for i in range(24):
    a = i * math.pi / 12 + .131; c, s = math.cos(a), math.sin(a); L = 2.6
    while L < 21 and abs(TX + c * L) < 18.6 and rz(TX + c * L, H) + .3 < TZ + s * L < float(fz(TX + c * L)) + .4: L += .2
    m = (3.0 + L) / 2; hall.box(TX + c * m, H - .22, TZ + s * m, L - 3., .44, .12, wal, .02, ry=-a); b = a + math.pi / 24
    if i % 2 == 0: L2 = min(L, 9.5); hall.box(TX + c * 0 + math.cos(b) * (4 + L2) / 2, H - .03, TZ + math.sin(b) * (4 + L2) / 2, max(L2 - 4, .4), .05, .1, warm.on(.5), .005, ry=-b)
hall.lathe([(2.9, H - .5), (3.1, H - .5), (3.1, H), (2.9, H)][::1], bronze, 48, (TX, 0, TZ)); ring(hall, TX, TZ, 0, 2.95, dark, H - .06, up=-1)
P = [[TX + 2.6 * math.cos(t), 6.9, TZ + 2.6 * math.sin(t)] for t in np.linspace(0, 2 * math.pi, 49)[:-1]]; hall.tube(P, .13, bronze, 8, closed=True); hall.tube([[TX + (p[0] - TX) * .985, 6.8, TZ + (p[2] - TZ) * .985] for p in P], .075, white.on(.5), 6, closed=True)
for i in range(4): a = i * math.pi / 2 + .785; near.tube([[TX + 2.6 * math.cos(a), 7., TZ + 2.6 * math.sin(a)], [TX + 2.6 * math.cos(a), H - .1, TZ + 2.6 * math.sin(a)]], .012, steel, 4, cap=False)
# --- glass front with the door
FX = [-19.6, -17, -14.4, -11.8, -9.2, -6.6, -4., -2.1, 2.1, 4., 6.6, 9.2, 11.8, 14.4, 17, 19.6]
for i, x in enumerate(FX):
    z = float(fz(x)); hall.box(x, H / 2, z, .13, H, .34, bronze, .02)
    if i + 1 < len(FX):
        x2 = FX[i + 1]; z2 = float(fz(x2)); m, d = (np.array([x, z]) + [x2, z2]) / 2, np.array([x2 - x, z2 - z]); L = float(np.hypot(*d)); ry = -math.atan2(d[1], d[0]); door = x == -2.1
        for y in ((4.1, 8.) if not door else (4.1, 8.)): hall.box(m[0], y, m[1], L, .1, .2, bronze, .02, ry=ry)
        hall.box(m[0], .06, m[1], L, .12, .26, bronze, .02, ry=ry) if not door else None
        y0 = 4.15 if door else .1; clr.box(m[0], (y0 + H) / 2, m[1], L, H - y0, .03, white_, .004, ry=ry); hall.solid(m[0], (y0 + H) / 2, m[1], L, H - y0, .14, rotY(ry))
for s in (-1, 1): hall.box(s * 2.2, 2.1, 7.2, .34, 4.2, .7, bronze, .05, solid=True); hall.box(s * 2.02, 2.1, 7.2, .03, 3.9, .1, warm.on(.5), .004); clr.box(s * 3.1, 2.05, 6.93, 1.85, 3.9, .03, white_, .004)
hall.box(0, 4.3, 7.2, 4.75, .34, .74, bronze, .05); hall.box(0, 4.11, 7.2, 3.9, .03, .1, warm.on(.5), .004)
# --- the back: the tower's own glass, held by uprights and two rails
RA = [a for a in np.linspace(-1.46, 1.46, 25)]
for a in RA: p, q = rear(np.array(a), 0, -.32), rear(np.array(a), H, -.32); hall.tube([[p[0], 0, p[1]], [q[0], H, q[1]]], .055, bronze, 6, cap=False)
for y, r in ((.08, .09), (4.1, .05), (8., .05)): hall.tube([[*(lambda q: (q[0], y, q[1]))(rear(np.array(a), y, -.32))] for a in np.linspace(-1.5, 1.5, 61)], r, bronze, 6)
# --- side bays: a gallery above, five suit bays below it on each side
STAND = []
for s in (-1, 1):
    X = lambda v: s * v; xs = np.linspace(EDGE, 19.4, 15); up = [(X(x), float(fz(x)) - .25) for x in xs] + [(X(x), rz(x, GAL)) for x in xs[::-1]]; flat(hall, up, cloth.col(0x4a4038), GAL + .32); flat(hall, up, pale, GAL, -1); zf, zb = float(fz(EDGE)) - .25, rz(EDGE, GAL)
    hall.box(X(EDGE), GAL + .16, (zf + zb) / 2, .16, .4, zf - zb, bronze, .02); hall.box(X(EDGE - .06), GAL + .02, (zf + zb) / 2, .05, .05, zf - zb - .4, warm.on(.5), .005)
    L = [[X(EDGE + .02), GAL + .34, z] for z in np.linspace(zf, zb, 13)]; near.tube([[p[0], p[1] + 1.06, p[2]] for p in L], .035, bronze, 6); clr.box(X(EDGE + .02), GAL + .84, (zf + zb) / 2, .025, .95, zf - zb, white_, .003)
    for p in L: near.box(p[0], p[1] + .5, p[2], .03, 1.06, .05, bronze, .005)
    cx = (EDGE + 19.4) / 2; hall.solid(X(cx), GAL + .16, (zf + zb) / 2, 19.4 - EDGE, .34, zf - zb); hall.solid(X(EDGE + .02), GAL + .85, (zf + zb) / 2, .1, 1.1, zf - zb)
    for z in (4.95, -9.0): hall.lathe([(.2, 0), (.2, .12), (.13, .16), (.11, GAL - .3), (.2, GAL)], bronze, 14, (X(EDGE + .45), 0, z)); hall.solid(X(EDGE + .45), GAL / 2, z, .3, GAL, .3)
    BX, ZS = 15.35, [3.0, .35, -2.3, -4.95, -7.6]; hall.box(X(BX + .5), GAL / 2, -2.3, .5, GAL, 13.9, dark, .02); hall.solid(X(BX + .7), GAL / 2, -2.3, 1., GAL, 13.9)
    for i in range(6):
        z = ZS[0] + 1.325 - i * 2.65; hall.box(X(BX - .55), GAL / 2, z, 1.75, GAL, .16, wal, .02); hall.solid(X(BX - .55), GAL / 2, z, 1.75, GAL, .16); hall.box(X(BX - 1.45), GAL / 2, z, .06, GAL, .2, bronze, .01)
        for zz in (-.095, .095):
            if (i > 0 or zz < 0) and (i < 5 or zz > 0): hall.box(X(BX - .1), 2.55, z + zz * 1.05, .05, 4.6, .03, white.on(.47), .004)
    for i, z in enumerate(ZS):
        hall.box(X(BX + .22), 2.55, z, .06, 4.7, 2.2, panel.col(0xb9bcbc).but(r=.5, m=.35), .02); [hall.box(X(BX + .17), y, z, .05, .025, 2.2, dark, .004) for y in (1.1, 2.2, 3.3, 4.4)]; hall.box(X(BX - .55), 4.93, z, 1.4, .05, 1.9, dark, .01); hall.box(X(BX - .85), 4.9, z, .8, .04, 1.6, white.on(.5), .005)
        hall.lathe([(.86, 0), (.86, .1), (.8, .16), (.66, .16), (.66, .19), (0, .19)], dark, 32, (X(BX - .75), .02, z)); ring(hall, X(BX - .75), z, .68, .78, cool.on(.5), .19); STAND.append([round(X(BX - .75), 3), .21, z, -s * math.pi / 2])
        hall.box(X(BX - 1.72), .55, z + .98, .1, 1.1, .24, dark, .015); hall.box(X(BX - 1.74), 1.12, z + .98, .22, .03, .3, cool.on(.32), .008, R=rotZ(X(.5)))
    # gallery: book wall, two chairs and a lamp
    b = [rear(np.array(s * a), GAL, -.7) for a in np.linspace(.62, 1.12, 9)]
    for i in range(8):
        p, q = b[i], b[i + 1]; m, d = (p + q) / 2, q - p; l = float(np.hypot(*d)); ry = -math.atan2(d[1], d[0])
        if i % 2 == 0:
            with hall.push(m[0], GAL + .33, m[1], ry=ry), near.push(m[0], GAL + .33, m[1], ry=ry):
                hall.box(0, 1.5, 0, l, .05, .42, wal); [hall.box(0, y, 0, l, .05, .42, wal) for y in (.05, .55, 1.03, 2., 2.5, 3.)]; [hall.box(x, 1.52, 0, .05, 3., .42, wal) for x in (-l / 2, l / 2)]; r = np.random.default_rng(i + 20 * (s + 1))
                for y in (.08, .58, 1.06, 1.53, 2.03, 2.53):
                    x = -l / 2 + .08
                    while x < l / 2 - .12:
                        w, h = r.uniform(.025, .06), r.uniform(.24, .36)
                        if r.random() < .84: near.box(x + w / 2, y + h / 2, .02, w * .92, h, .24, cloth.col([0x6a2f28, 0x2c4356, 0x6e6246, 0x2f3c30, 0x8a857a, 0x1f2226][int(r.integers(6))]).but(r=.7), .004)
                        x += w
# --- the war table
hall.lathe([(1.5, 0), (1.5, .08), (1.1, .2), (.95, .55), (1.25, .8), (2.0, .92), (2.08, .98), (2.08, 1.06), (1.98, 1.1), (1.72, 1.1), (1.7, 1.06), (0, 1.06)], dark.but(m=.7, r=.35), 56, (TX, .02, TZ)); hall.solid(TX, .55, TZ, 2.9, 1.1, 2.9); hall.solid(TX, .55, TZ, 2.9, 1.1, 2.9, rotY(math.pi / 4))
ring(hall, TX, TZ, 1.74, 1.8, cool.on(.5), 1.125); hall.lathe([(2.09, .97), (2.1, 1.0), (2.1, 1.05), (2.09, 1.08)], bronze, 56, (TX, .02, TZ)); hall.lathe([(1.2, .7), (1.215, .74), (1.215, .78)], cool.on(.5), 48, (TX, .02, TZ))
for i in range(8): a = i * math.pi / 4 + .39; hall.box(TX + 1.9 * math.cos(a), 1.135, TZ + 1.9 * math.sin(a), .2, .02, .42, black, .006, ry=-a); near.box(TX + 1.9 * math.cos(a), 1.147, TZ + 1.9 * math.sin(a), .13, .008, .34, (cool if i % 2 else amber).on(.2), .002, ry=-a)
# --- the tower's own reactor: a glass column with rings of light
CZ = -11.1; hall.lathe([(1.7, 0), (1.7, .3), (1.45, .4), (1.3, .9), (1.18, 1.0), (1.18, 1.25), (0, 1.25)], dark.but(m=.6), 48, (0, 0, CZ)); hall.lathe([(0, 0), (1.18, 0), (1.18, .3), (1.35, .4), (1.5, 1.5), (1.5, 1.8)], dark.but(m=.6), 48, (0, H - 1.8, CZ)); hall.solid(0, H / 2, CZ, 2.4, H, 2.4)
for y in np.arange(1.7, H - 1.9, .78): hall.lathe([(.88, -.09), (1.0, -.07), (1.0, .07), (.88, .09), (.84, 0), (.88, -.09)], bronze, 40, (0, float(y), CZ)); hall.lathe([(.83, -.03), (.845, 0), (.83, .03)], cool.on(.5), 40, (0, float(y), CZ))
for i in range(6): a = i * math.pi / 3; hall.tube([[1.03 * math.cos(a), 1.2, CZ + 1.03 * math.sin(a)], [1.03 * math.cos(a), H - 1.7, CZ + 1.03 * math.sin(a)]], .035, steel, 6, cap=False)
hall.lathe([(.16, 1.2), (.22, 2.4), (.14, 5.5), (.22, H - 3), (.16, H - 1.7)], cool.on(.5), 14, (0, 0, CZ)); clr.lathe([(1.12, 1.2), (1.12, H - 1.75)], white_, 40, (0, 0, CZ)); ring(hall, 0, CZ, 1.75, 1.85, cool.on(.45), .03)
for a in (2.5, 3.6, 5.8, .6): P = [[math.cos(a) * r, y, CZ + math.sin(a) * r] for r, y in ((1.4, .5), (1.9, .32), (2.4, .1), (3.1, .07))]; near.tube(bez(*P, 14), .06, black, 7)
# --- workshop, back right: bench, two arms, drawers, a chest plate being repaired
def bench(g, x, z, ry):
    with g.push(x, 0, z, ry=ry):
        g.box(0, .92, 0, 4.4, .07, 1.05, wal, .015); g.box(0, .86, 0, 4.3, .05, .95, steel, .01); g.solid(0, .48, 0, 4.4, .96, 1.05)
        for sx in (-1.65, 1.65): g.box(sx, .42, 0, .95, .8, .85, Mat('panel', 0x8f1518, .35, .5), .02); [g.box(sx, y, .44, .84, .012, .02, steel, .004) for y in (.2, .4, .58, .72)]; [g.box(sx, y + .08, .45, .3, .02, .03, steel, .006) for y in (.2, .4, .58)]
        g.box(0, 1.75, -.5, 4.3, .9, .04, panel.col(0x3a3e43), .01); r = np.random.default_rng(5)
        for i in range(19): w, h = r.uniform(.03, .07), r.uniform(.16, .5); near.box(*(g.R @ np.array([-2 + i * .22, 1.98 - h / 2 + .1, -.46]) + g.T), w, h, .03, (steel if i % 3 else Mat('plain', 0xb3231b, .45)), .006, R=g.R)
        g.box(0, 2.27, -.36, 4.1, .04, .2, dark, .01); g.box(0, 2.245, -.36, 4., .015, .08, white.on(.5), .003)
        for sx, m2 in ((-1.35, cool), (1.4, amber)): g.box(sx, 1.42, -.32, .82, .5, .03, black, .01, R=rotX(-.12)); g.box(sx, 1.42, -.3, .76, .44, .012, m2.on(.16), .003, R=rotX(-.12)); g.box(sx, 1.08, -.34, .06, .3, .05, steel, .01)
        # vice, a gauntlet frame and small parts
        g.box(.25, 1.0, .1, .5, .08, .34, dark, .015); [g.lathe([(.07, 0), (.085, .05), (.085, .22), (.06, .26)], Mat('satin', 0x8e1216, .3, .7), 14, (.25 + i * .17 - .17, 1.04, .1), rotX(.2)) for i in range(3)]; [near.lathe([(.05, 0), (.05, .05), (.02, .06), (0, .06)], steel, 10, tuple(g.R @ np.array([-.9 + i * .17, .955, .25 + .1 * math.sin(i * 9.)]) + g.T)) for i in range(7)]
        for sx, sg in ((-.75, 1), (1.05, -1)):
            g.lathe([(.16, 0), (.16, .05), (.09, .1), (.07, .22)], amber.on(0).but(r=.4), 16, (sx, .955, -.18)); g.box(sx, 1.35, -.18, .1, .55, .12, dark, .02, R=rotZ(sg * .3)); g.box(sx - sg * .12 - sg * .16, 1.66, -.08, .52, .09, .1, amber.on(0).but(r=.4), .02, R=rotZ(sg * .2)); g.box(sx - sg * .55, 1.56, -.03, .06, .22, .06, steel, .01); g.box(sx - sg * .55, 1.44, -.03, .02, .06, .02, cool.on(.5), .004)
bench(hall, 6.6, rz(6.6) + 1.9, -.3); 
# --- lounge, back left: two sofas and a low table on a rug, looking out
flat(hall, [(x * 2.6 - 6.4, z * 1.9 - 9.0) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))], cloth.col(0x7d2c24), .035); flat(hall, [(x * 2.4 - 6.4, z * 1.7 - 9.0) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))], cloth.col(0xb8a68c), .04)
def sofa(x, z, ry, w):
    with hall.push(x, 0, z, ry=ry):
        hall.box(0, .2, 0, w, .2, .9, wal, .02); n = max(1, int(round(w / .9))); hall.solid(0, .4, 0, w, .8, .95)
        for i in range(n): hall.box((i - (n - 1) / 2) * (w - .3) / n, .42, .06, (w - .3) / n - .02, .24, .78, leath, .07); hall.box((i - (n - 1) / 2) * (w - .3) / n, .72, -.34, (w - .3) / n - .02, .46, .2, leath, .07, R=rotX(-.16))
        for s in (-1, 1): hall.box(s * (w / 2 - .06), .46, 0, .16, .5, .9, leath, .05)
sofa(-6.4, -6.9, math.pi, 2.9); sofa(-9.0, -8.6, math.pi / 2 - .1, 1.2); hall.box(-6.4, .36, -9.1, 1.5, .05, .8, marb, .02); hall.box(-6.4, .19, -9.1, 1.1, .3, .5, bronze, .02); near.box(-6.7, .41, -9.0, .3, .04, .22, wal, .01); near.lathe([(.03, 0), (.045, .02), (.05, .1), (.045, .1), (.04, .02), (0, .02)], pale.col(0xd8d3c8), 12, (-6.1, .385, -9.2))
# --- two plinths beside the entrance: an old hand and a rift stone under glass
for s in (-1, 1): hall.box(s * 6.4, .5, 4.4, .8, 1., .8, gran, .02, solid=True); hall.box(s * 6.4, 1.02, 4.4, .72, .03, .72, white.on(.42), .005); clr.box(s * 6.4, 1.45, 4.4, .74, .84, .74, white_, .004); hall.box(s * 6.4, .82, 4.81, .5, .1, .01, bronze, .003)
hall.lathe([(.08, 0), (.09, .12), (.075, .16), (.1, .3), (.11, .38), (.05, .42)], Mat('satin', 0x7c8085, .5, .8), 16, (-6.4, 1.04, 4.4)); [hall.tube([[-6.4 + .035 * i - .05, 1.43, 4.4], [-6.4 + .045 * i - .065, 1.55, 4.42], [-6.4 + .05 * i - .07, 1.63, 4.47 + .02 * i]], .016, Mat('satin', 0x7c8085, .5, .8), 6) for i in range(4)]
c = [(.0, .42), (.13, .1), (.05, -.3), (-.1, -.24), (-.14, .12)]; hall.prism(c, .2, Mat('plain', 0xb98cff, .1, 0, .36), .05, at=(6.4, 1.42, 4.4), R=rotY(.6)); hall.prism([(x * .6 + .15, y * .6 - .14) for x, y in c], .14, Mat('plain', 0xb98cff, .1, 0, .36), .04, at=(6.4, 1.42, 4.4), R=rotY(1.9))
# --- hanging screen, its frame only (the picture is drawn by the game)
hall.box(0, 7.4, -8.3, 8.3, 2.24, .1, black, .02); [near.tube([[s * 3.6, 8.5, -8.3], [s * 3.6, H - .1, -8.3]], .02, steel, 5, cap=False) for s in (-1, 1)]
# --- floor and roof for the feet
hall.solid(0, H + .28, -3.5, 39, .5, 26); [hall.solid(0, -.48, (a + b) / 2, w, 1., b - a) for a, b, w in ((-8.5, 7.3, 36.), (-12., -8.5, 28.), (-15.2, -12., 15.))]
# --- the arms of the gantry: base, upper link, lower link, tool. Each stands at its joint and points up (y)
org = Mat('plain', 0xc9781e, .38, .25); arm = {k: Geo() for k in ('armBase', 'armUp', 'armLow', 'armTool', 'armLid')}
g = arm['armBase']; g.lathe([(.5, -1.2), (.5, -.05), (.42, 0), (.3, .06), (.28, .3), (.22, .34), (0, .34)], dark.but(m=.6), 24); g.lathe([(.31, .1), (.32, .13), (.32, .2), (.31, .23)], org, 24); g.box(.2, .46, 0, .09, .42, .26, org, .02); g.box(-.2, .46, 0, .09, .42, .26, org, .02); g.cyl(0, .55, 0, .11, .56, steel, 18, .01, R=rotZ(math.pi / 2))
g = arm['armUp']; g.prism([(-.12, -.12), (.12, -.12), (.09, 2.), (-.09, 2.)], .2, org, .03); g.prism([(-.05, .15), (.05, .15), (.035, 1.8), (-.035, 1.8)], .23, dark, .01); g.tube([[.0, .1, .15], [0, .95, .19], [0, 1.85, .14]], .025, black, 6); g.cyl(0, 1.95, 0, .1, .34, steel, 18, .01, R=rotX(math.pi / 2)); g.tube([[.1, .05, 0], [.14, 1.1, 0]], .035, steel, 8); g.tube([[.14, 1.1, 0], [.09, 1.9, 0]], .022, steel, 8)
g = arm['armLow']; g.prism([(-.085, -.08), (.085, -.08), (.055, 1.73), (-.055, 1.73)], .15, org, .025); g.prism([(-.03, .2), (.03, .2), (.02, 1.55), (-.02, 1.55)], .17, dark, .01); g.tube([[0, .05, .1], [0, .8, .15], [0, 1.6, .09]], .018, black, 6); g.cyl(0, 1.75, 0, .07, .22, steel, 16, .008, R=rotX(math.pi / 2))
g = arm['armTool']; g.cyl(0, .06, 0, .055, .12, dark, 14, .01); g.cyl(0, .16, 0, .035, .12, steel, 12, .008); g.lathe([(.05, .2), (.05, .24), (.02, .33), (0, .34)], steel, 12); g.lathe([(.052, .205), (.056, .22), (.052, .235)], cool.on(.5), 12); [g.box(math.cos(a) * .06, .25, math.sin(a) * .06, .02, .14, .02, dark, .004, ry=-a) for a in (0, 2.09, 4.19)]
g = arm['armLid']; g.box(0, 0, 0, .8, .05, 1.6, tread, .015); g.box(-.36, .028, 0, .06, .01, 1.6, org, .002)
if 'look' in A: look('hall', [hall, near], [((0, 2, 6), (0, 3, -8), 80), ((-7, 3, 3), (12, 2, -3), 80), ((8, 8, 5), (-6, 0, -8), 80), ((0, 30, 0.1), (0, 0, -3), 75), ((-3, 1.8, -8), (8, 1.2, -9), 70), ((3, 1.8, -5), (-8, 1, -9), 70)], dirs=A[A.index('look') + 1]); 
# --- lamp light: every glowing part is a lamp; Blender's path tracer works out what it does to the room
def lit(P, N, C, M, I, size, samples, power):
    # merged only where place and direction agree, so the unwrap keeps flat pieces together
    sc = bpy.context.scene; X = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); key = np.round(np.concatenate([P * 500, N * 40], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); J = inv.ravel()[I]; ok = (J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2]); I, J = I[ok], J[ok]; ar = np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1); I, J = I[ar > 1e-8], J[ar > 1e-8]
    srt = np.sort(J, 1); _, u = np.unique(srt, axis=0, return_index=True); u.sort(); I, J = I[u], J[u]; n = len(I) * 3; me = bpy.data.meshes.new('b'); me.from_pydata((P[first] @ X.T).tolist(), [], J.tolist()); assert len(me.polygons) == len(I); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    c = I.ravel(); col, glow = (C[c] / 255) ** 2.2, np.clip(M[c, 3] / 255 * 2, 0, 1); a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.column_stack([col * .75, np.ones(n)]).astype(np.float32).ravel()); b = me.color_attributes.new('em', 'FLOAT_COLOR', 'CORNER'); b.data.foreach_set('color', np.column_stack([col * (glow ** 2)[:, None], np.ones(n)]).astype(np.float32).ravel())
    me.uv_layers.new(name='l'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=1.5 / size, scale_to_bounds=False); bpy.ops.uv.pack_islands(margin=1.5 / size, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    print('unwrapped', round(time.time() - T0), flush=True); mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); out, df, em, add, ca, ce, im = (nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeAddShader', 'ShaderNodeVertexColor', 'ShaderNodeVertexColor', 'ShaderNodeTexImage')); ca.layer_name, ce.layer_name = 'col', 'em'; em.inputs[1].default_value = power
    L = nt.links.new; L(ca.outputs[0], df.inputs[0]); L(ce.outputs[0], em.inputs[0]); L(df.outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1]); L(add.outputs[0], out.inputs[0]); img = bpy.data.images.new('l', size, size, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'; im.image = img; nt.nodes.active = im; me.materials.append(mt)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.use_denoising = False; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True; bg = sc.world.node_tree.nodes.get('Background'); bg and setattr(bg.inputs[1], 'default_value', 0.); sc.render.bake.margin = 4
    print('baking', round(time.time() - T0), flush=True)
    def take(kind, **k): bpy.ops.object.bake(type=kind, use_clear=True, margin=4, **k); px = np.zeros(size * size * 4, np.float32); img.pixels.foreach_get(px); return px.reshape(size, size, 4)[..., :3].copy()
    light = take('DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); sc.cycles.samples = 1; where, way = take('POSITION'), take('NORMAL', normal_space='OBJECT') * 2 - 1
    uv = np.zeros(n * 2, np.float32); me.uv_layers['l'].data.foreach_get('uv', uv); bpy.data.objects.remove(o); return light, uv.reshape(-1, 2), I, where, way
def smooth(L, P, N):  # takes the grain out of the light: averages only over points that lie close together on the same flat surface
    lum = lambda a: a.mean(-1, keepdims=True); L = L * np.minimum(1, 14 / np.maximum(lum(L), 1e-6)); known = (np.abs(N).sum(-1, keepdims=True) > .1).astype(np.float32)
    for step, reach, soft in ((1, .5, 9.), (2, .7, 1.6), (4, .9, .7), (1, .4, .5)):
        s, w = np.zeros_like(L), np.zeros(L.shape[:2] + (1,), np.float32); l = lum(L)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                r = lambda a: np.roll(a, (dy * step, dx * step), (0, 1)); b, d = r(L), r(P) - P; k = np.exp(-(dx * dx + dy * dy) / 5.) * np.exp(-np.sum(d * d, -1, keepdims=True) / reach ** 2) * np.exp(-(np.sum(d * N, -1, keepdims=True) / .03) ** 2) * np.clip(np.sum(r(N) * N, -1, keepdims=True), 0, 1) ** 24 * r(known) * np.exp(-np.abs(lum(b) - l) / (soft * l + .02)); s += b * k; w += k
        L = np.where(w > 1e-6, s / np.maximum(w, 1e-6), L)
    return L
def fill(L, known):  # the empty space between the pieces takes the colour of its neighbours, so nothing dark creeps in from a distance
    if len(L) == 1: return L
    w = known[..., None].astype(np.float32); q = lambda a: a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]; sw = q(w); small = fill(np.where(sw > 0, q(L * w) / np.maximum(sw, 1e-6), 0), sw[..., 0] > 0); return np.where(w > 0, L, np.repeat(np.repeat(small, 2, 0), 2, 1))
P, N, U, C, M, I = hall.arrays(); size, sam = (512, 24) if 'fast' in A else (1024, 56); 
import hashlib, tempfile; key = hashlib.sha1(b''.join(a.tobytes() for a in (np.round(P, 3), np.round(N, 2), C, M, I)) + bytes([sam])).hexdigest()[:16]; store = f'{tempfile.gettempdir()}/riftward-light-{key}.npz'  # the light is only worked out again when the room changes
if os.path.exists(store): q = np.load(store); L, uv, I, Pm, Nm = (q[k] for k in ('L', 'uv', 'I', 'P', 'N'))
else: L, uv, I, Pm, Nm = lit(P, N, C, M, I, size, sam, 14.); np.savez(store, L=L, uv=uv, I=I, P=Pm, N=Nm)
print('light', round(time.time() - T0), float(L.mean()), np.percentile(L, [50, 90, 99, 99.9])); L = fill(smooth(L, Pm, Nm), (np.abs(Nm).sum(-1) > .1) & (L.sum(-1) > 1e-5)); peak = 4.; im = np.sqrt(np.clip(L / peak, 0, 1)); im = np.clip(im * 255 + .5, 0, 255).astype(np.uint8)
def save(a, f, q): i = bpy.data.images.new('s', a.shape[1], a.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([a / 255., np.ones(a.shape[:2] + (1,))], -1).astype(np.float32).ravel()); i.filepath_raw = f; i.file_format = 'JPEG'; bpy.context.scene.render.image_settings.quality = q; i.save(quality=q)
save(im, f'{OUT}/hall_light.jpg', 90); c = I.ravel(); tri = soup(hall); parts = {}; J2 = np.arange(len(c)).reshape(-1, 3); ao = shade(P, N, tri, 9., 24, .1); parts['hall'] = (P[c], N[c], U[c], C[c], M[c], J2, ao[c], np.clip(uv, 0, 1)); Pn, Nn, Un, Cn, Mn, In = near.arrays(); parts['near'] = (Pn, Nn, Un, Cn, Mn, In, shade(Pn, Nn, tri, 9., 16, .1), None)
parts['clear'] = (*clr.arrays(), None, None)
for k, g in arm.items(): parts[k] = (*g.arrays(), None, None)
pack('hall', parts, dict(solids=hall.solids, tris=hall.tris, stands=STAND, table=[TX, 1.1, TZ], core=[0, CZ], screen=[0, 7.4, -8.24], peak=peak, height=H))
