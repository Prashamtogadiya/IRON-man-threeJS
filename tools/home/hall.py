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
def tile(g, x, y, w, h, d, m, z0=-.14):  # a slab seen only from the front: its face and four short sides
    a, b, z1 = w / 2, h / 2, z0 + d; Q = [([(-a, -b, z1), (a, -b, z1), (a, b, z1), (-a, b, z1)], (0, 0, 1)), ([(-a, b, z1), (a, b, z1), (a, b, z0), (-a, b, z0)], (0, 1, 0)), ([(-a, -b, z0), (a, -b, z0), (a, -b, z1), (-a, -b, z1)], (0, -1, 0)), ([(a, -b, z1), (a, -b, z0), (a, b, z0), (a, b, z1)], (1, 0, 0)), ([(-a, -b, z0), (-a, -b, z1), (-a, b, z1), (-a, b, z0)], (-1, 0, 0))]
    for P, n in Q: P = np.array(P, float) + [x, y, 0]; g.add(P, np.tile(np.array(n, float), (4, 1)), [[0, 1, 2], [0, 2, 3]], m)
TX, TZ = 0., -2.2  # the war table
# --- floor: dark stone, a pale ring round the table, wood in the two side bays
flat(hall, plan(0, -.2), gran, .02)
for r0, r1, m in ((3.3, 3.42, bronze), (3.42, 5.0, marb), (5.0, 5.12, bronze), (2.05, 2.25, cool.on(.3))): ring(hall, TX, TZ, r0, r1, m, .028 if m is not marb else .026)
for i in range(16): a = i * math.pi / 8 + .196; hall.box(TX + 4.21 * math.cos(a), .02, TZ + 4.21 * math.sin(a), 1.5, .02, .03, bronze, .004, ry=-a)
for s in (-1, 1):
    hall.box(s * 2.62, .02, 5.3, .05, .02, 3.6, bronze, .004); hall.box(s * 9.4, .02, -2, .06, .02, 14.5, bronze, .004)
    for i in range(7): hall.box(s * 2.62, .025, 3.8 + i * .5, .1, .02, .22, cool.on(.4), .004)
    flat(hall, [(s * x, z) for x, z in ((9.45, 5.95), (16., 4.1), (16., -7.2), (13.6, -9.4), (9.45, -9.4))], parq, .026)
# --- ceiling: a pale shell, and below it a deep soffit of walnut whose inner edge is one long curve; light hides behind the edge
flat(hall, plan(H, -.2, front=.9), pale, H, -1); flat(hall, plan(H, .5, front=2.4), panel, H + .55, 1); xs = np.linspace(-20, 20, 41); e0 = [(x, float(fz(x)) + 2.4) for x in xs]
walls(hall, e0, H - .02, H + .55, bronze); flat(hall, e0 + [(x, float(fz(x)) + .9) for x in xs[::-1]], panel, H - .02, -1); walls(hall, [(x, z - 1.52) for x, z in e0], H - .02, H + .02, bronze)
SY, EA, EB, EZ = 9.3, 13.4, 8.2, -2.7; room = np.array(plan(SY, -.25, front=-.2, n=61)); tt = np.linspace(0, 2 * math.pi, 97); oval = lambda k, y: np.column_stack([EA * k * np.cos(tt), np.full(len(tt), y), EZ + EB * k * np.sin(tt)])
def reach(a):  # from the middle of the oval outward to the wall
    d = np.array([math.cos(a) * EA, math.sin(a) * EB]); d /= np.hypot(*d); o = np.array([0, EZ]); best = 1e9
    for p, q in zip(room, np.roll(room, -1, 0)):
        e = q - p; den = d[0] * e[1] - d[1] * e[0]
        if abs(den) > 1e-9: w = p - o; t = (w[0] * e[1] - w[1] * e[0]) / den; u = (w[0] * d[1] - w[1] * d[0]) / den; best = min(best, t) if t > 0 and -1e-6 <= u <= 1 + 1e-6 else best
    return o + d * best
outer = np.array([reach(a) for a in tt]); inn = oval(1, SY); G = np.stack([inn + (np.column_stack([outer[:, 0], np.full(len(tt), SY), outer[:, 1]]) - inn) * k for k in (0, .33, .66, 1)]); hall.grid(G, wal.col(0x5b3d28), U=np.stack([G[..., 0] * .6, G[..., 2]], -1), N=np.tile([0, -1., 0], (4, len(tt), 1)))
nin = -unit(np.column_stack([np.cos(tt) / EA, 0 * tt, np.sin(tt) / EB])); hall.grid(np.stack([oval(1, SY - .16), oval(1, SY + .5)]), bronze, N=np.stack([nin, nin])); hall.grid(np.stack([oval(1, SY - .16), oval(1.03, SY)]), bronze); hall.tube(oval(1.04, SY + .42)[:-1], .07, warm.on(.5), 5, closed=True)
for k, y, m in ((.8, H - .62, wal), (.6, H - .5, wal), (.4, H - .38, wal)): hall.tube(oval(k, y)[:-1], 1, m, 4, closed=True, prof=[(-.06, -.3), (.06, -.3), (.06, .3), (-.06, .3)]); hall.tube(oval(k * .985, y + .26)[:-1], .03, warm.on(.5), 4, closed=True)
for k, n in ((1.1, 26), (1.34, 30)):
    for i in range(n):
        a = i * 2 * math.pi / n + .06; q = np.array([EA * k * math.cos(a), EZ + EB * k * math.sin(a)]); w = reach(a)
        if np.hypot(*(q - [0, EZ])) < np.hypot(*(w - [0, EZ])) - .5: hall.lathe([(.0, -.012), (.12, -.012)], white.on(.5), 10, (q[0], SY - .012, q[1])); hall.lathe([(.12, -.03), (.17, -.03), (.17, 0)], bronze, 12, (q[0], SY, q[1]))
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
                        if r.random() < .84: tile(near, x + w / 2, y + h / 2, w * .92, h, .24, cloth.col([0x6a2f28, 0x2c4356, 0x6e6246, 0x2f3c30, 0x8a857a, 0x1f2226][int(r.integers(6))]).but(r=.7), -.1)
                        x += w
# --- the war table
hall.lathe([(1.5, 0), (1.5, .08), (1.1, .2), (.95, .55), (1.25, .8), (2.0, .92), (2.08, .98), (2.08, 1.06), (1.98, 1.1), (1.72, 1.1), (1.7, 1.06), (0, 1.06)], dark.but(m=.7, r=.35), 56, (TX, .02, TZ)); hall.solid(TX, .55, TZ, 2.9, 1.1, 2.9); hall.solid(TX, .55, TZ, 2.9, 1.1, 2.9, rotY(math.pi / 4))
ring(hall, TX, TZ, 1.74, 1.8, cool.on(.5), 1.125); hall.lathe([(2.09, .97), (2.1, 1.0), (2.1, 1.05), (2.09, 1.08)], bronze, 56, (TX, .02, TZ)); hall.lathe([(1.2, .7), (1.215, .74), (1.215, .78)], cool.on(.5), 48, (TX, .02, TZ))
for i in range(8): a = i * math.pi / 4 + .39; hall.box(TX + 1.9 * math.cos(a), 1.135, TZ + 1.9 * math.sin(a), .2, .02, .42, black, .006, ry=-a); near.box(TX + 1.9 * math.cos(a), 1.147, TZ + 1.9 * math.sin(a), .13, .008, .34, (cool if i % 2 else amber).on(.2), .002, ry=-a)
# --- the dais: two broad steps that embrace the table, light under each edge, and stone rails sweeping away on both sides
DH, SA, R1_, R2_ = .34, .98, 5.62, 6.08; aa = np.linspace(-SA, SA, 41); arc = lambda r, y: np.column_stack([TX + r * np.sin(aa), np.full(41, y), TZ - r * np.cos(aa)]); stp = Mat('marble', 0xcdbfa6, .2)
for r, y0, y1, r1 in ((R1_, .02, DH / 2, R2_), (R2_, DH / 2, DH, None)):
    n2 = np.stack([-np.sin(aa), 0 * aa, np.cos(aa)], 1); hall.grid(np.stack([arc(r, y0), arc(r, y1)]), stp, N=np.stack([n2, n2])); hall.tube(arc(r - .012, y1 - .05), .016, amber.on(.5), 4)
    if r1: hall.grid(np.stack([arc(r, y1), arc(r1, y1)]), stp, N=np.tile([0, 1., 0], (2, 41, 1)))
ez = TZ - R2_ * math.cos(SA); ex = R2_ * math.sin(SA); BK = [(x, rz(x, 0, -.4)) for x in np.linspace(9.3, -9.3, 25)]
flat(hall, [tuple(p) for p in arc(R2_, 0)[:, [0, 2]]] + [(9.3, ez)] + BK + [(-9.3, ez)], gran.col(0x3f4144).but(r=.14), DH)
for s in (-1, 1):
    hall.box(s * (ex + 9.3) / 2, DH / 2, ez + .06, 9.3 - ex, DH, .12, stp, .01); hall.box(s * 9.36, DH / 2, (ez + rz(9.3)) / 2, .12, DH, ez - rz(9.3), stp, .01)
    P = bez((s * (ex - .15), 0, ez + .9), (s * (ex + .5), 0, ez - .1), (s * (ex + 1.6), 0, ez + .25), (s * 9.3, 0, ez + .1), 19); hh = np.linspace(0, 1, 19); top = .55 + .75 * np.sin(np.clip(hh * 1.25, 0, 1) * math.pi / 2)
    d = unit(np.gradient(P, axis=0)); nn = np.stack([-d[:, 2], 0 * hh, d[:, 0]], 1); W_ = .17; row = lambda y, o: P + nn * o + np.column_stack([0 * hh, y, 0 * hh])
    for a, b, m in ((row(0 * hh, W_), row(top, W_), stp), (row(top, -W_), row(0 * hh, -W_), stp), (row(top, W_), row(top, -W_), stp)): hall.grid(np.stack([a, b]), m)
    hall.tube(row(top + .03, 0), 1, bronze, 4, prof=[(-.2, -.03), (.2, -.03), (.2, .03), (-.2, .03)]); hall.tube(row(top * .22 + .05, W_ + .02), .014, amber.on(.5), 4)
    for i in range(0, 18, 3): q = (P[i] + P[min(18, i + 3)]) / 2; v = P[min(18, i + 3)] - P[i]; hall.solid(q[0], float(top[i]) / 2, q[2], float(np.hypot(v[0], v[2])), float(top[i]), .4, rotY(-math.atan2(v[2], v[0])))
hall.solid(0, DH / 2, -12., 18.6, DH, 7.4); [hall.solid(s * 7.4, DH / 2, (ez - 8.3) / 2, 3.9, DH, ez + 8.4) for s in (-1, 1)]
for a in np.linspace(-SA, SA, 9): c, q = math.cos(a), math.sin(a); hall.solid(TX + q * (R2_ + 1.3), DH / 2, TZ - c * (R2_ + 1.3), 1.9, DH, 2.6, rotY(-a)); hall.solid(TX + q * (R1_ + .4), DH / 4, TZ - c * (R1_ + .4), 1.5, DH / 2, .8, rotY(-a))
# --- the long wall behind it: split stone in relief between bronze posts, washed with light from above and below
rel, r = Mat('concrete', 0xc2a983, .78, tile=2.4), np.random.default_rng(11); WT = 7.2; WX = np.linspace(-9.2, 9.2, 9)
for i in range(8):
    xa, xb = WX[i], WX[i + 1]; p, q = np.array([xa, rz(xa, 2, -.95)]), np.array([xb, rz(xb, 2, -.95)]); d = q - p; L = float(np.hypot(*d)); m2 = (p + q) / 2; ry = -math.atan2(d[1], d[0]); mid = i in (3, 4)
    with hall.push(m2[0], DH, m2[1], ry=ry):
        hall.box(0, WT / 2, -.2, L, WT, .1, dark, .01); hall.box(0, WT + .06, .05, L, .16, .66, bronze, .02); hall.box(0, WT - .06, .16, L - .3, .03, .08, warm.on(.5), .004); hall.box(0, .05, .22, L - .3, .04, .06, amber.on(.5), .004); hall.box(-L / 2, WT / 2, .02, .16, WT, .42, bronze, .02)
        y = 4. if mid else .16
        while y < WT - .3:
            h = min(r.uniform(.3, .62), WT - .22 - y); x = -L / 2 + .1
            while x < L / 2 - .12: w = min(r.uniform(.5, 1.25), L / 2 - .1 - x); dp = r.choice([.1, .14, .19, .25]); tile(hall, x + w / 2, y + h / 2, w - .014, h - .014, dp, rel.but(c=rel.c * r.uniform(.78, 1.12))); x += w
            y += h
    hall.solid(m2[0], DH + WT / 2, m2[1], L, WT, .5, rotY(ry))
# --- the bar: glowing shelves in the wall, a curved counter of marble and bronze, six stools
with hall.push(0, DH, rz(0, 2, -.95) + .12), near.push(0, DH, rz(0, 2, -.95) + .12):
    hall.box(0, 2.45, -.12, 4.3, 3., .04, amber.col(0xffa550).on(.075), .005); [hall.box(x, 2.45, .1, .07, 3.1, .5, bronze, .01) for x in (-2.18, -.73, .73, 2.18)]; [hall.box(0, y, .1, 4.3, .05, .46, wal, .008) for y in (.98, 1.72, 2.46, 3.2, 3.95)]; hall.box(0, .5, .1, 4.4, .96, .5, wal, .02)
    for y in (1.0, 1.745, 2.485, 3.225):
        x = -2.05
        while x < 2.05:
            h, w = r.uniform(.22, .42), r.uniform(.036, .055); c = [0x6a3a14, 0x1f4a2c, 0xb9c4c0, 0x7a1f16, 0xc08a30, 0x20303c][int(r.integers(6))]
            if min(abs(x - k) for k in (-.73, .73)) > .1: near.lathe([(w, 0), (w, h * .58), (w * .36, h * .76), (w * .34, h), (0, h)], Mat('plain', c, .12, .1), 8, (x, y, .14 + r.uniform(-.06, .08)))
            x += w * 2 + r.uniform(.04, .12)
CC, CR = -15.1, 4.7; bt = np.linspace(-.62, 1.02, 33); ca = lambda R, y: np.column_stack([R * np.sin(bt), np.full(33, y), CC + R * np.cos(bt)]); bn = np.stack([np.sin(bt), 0 * bt, np.cos(bt)], 1)
hall.grid(np.stack([ca(CR, DH), ca(CR, DH + 1.02)]), wal, N=np.stack([bn, bn])); hall.grid(np.stack([ca(CR - .5, DH + 1.02), ca(CR - .5, DH)]), dark, N=np.stack([-bn, -bn])); hall.tube(ca(CR - .22, DH + 1.07), 1, marb, 4, prof=[(-.42, -.045), (.42, -.045), (.42, .045), (-.42, .045)]); hall.tube(ca(CR + .1, DH + .99), .022, amber.on(.5), 4); hall.tube(ca(CR + .03, DH + .06), .02, amber.on(.5), 4); hall.tube(ca(CR + .2, DH + .22), .03, bronze, 6)
for t in np.linspace(-.6, 1., 23): hall.box((CR + .02) * math.sin(t), DH + .54, CC + (CR + .02) * math.cos(t), .06, .86, .06, bronze, .01, ry=t)
for t in np.linspace(-.54, .92, 6): hall.solid((CR - .22) * math.sin(t), DH + .55, CC + (CR - .22) * math.cos(t), 1.5, 1.1, .7, rotY(t))
for t in (-.4, -.1, .2, .5, .8): x, z = (CR + .85) * math.sin(t), CC + (CR + .85) * math.cos(t); near.lathe([(.2, 0), (.2, .025), (.03, .05), (.03, .7), (.17, .74), (.19, .84), (0, .86)], bronze, 12, (x, DH, z)); near.lathe([(.19, .84), (.2, .87), (.18, .91), (0, .92)], leath, 12, (x, DH, z)); [near.box(x + .17 * math.sin(t), DH + 1.02, z + .17 * math.cos(t), .3, .26, .04, leath, .015, ry=t)]
for x, h in ((-1.4, .24), (-1.15, .3), (1.5, .26)): t = x / CR; near.lathe([(.04, 0), (.045, h * .6), (.016, h * .78), (.014, h), (0, h)], Mat('plain', 0xb9862c, .1, .3), 10, ((CR - .2) * math.sin(t), DH + 1.115, CC + (CR - .2) * math.cos(t)))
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
with hall.push(0, DH, 0): bench(hall, 6.6, rz(6.6) + 2.5, -.3)
# --- lounge, back left: one long curved sofa round a fire in the wall
LX, LZ = -6.3, -9.55
with hall.push(0, DH, 0), near.push(0, DH, 0):
    circ = lambda r: [(LX + r * math.cos(t), LZ + r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 49)[:-1]]; flat(hall, circ(2.35), cloth.col(0x3b3f46), .012); flat(hall, circ(2.2), cloth.col(0xb8a68c), .016)
    for i in range(7):
        t = .2 + i * (math.pi - .4) / 6; x, z = LX + 1.95 * math.cos(t), LZ + 1.95 * math.sin(t); ry = math.pi / 2 - t + math.pi
        with hall.push(x, 0, z, ry=ry): hall.box(0, .13, 0, .98, .16, .84, wal, .02); hall.box(0, .34, .05, .93, .26, .82, cloth.col(0x8d8578), .07); hall.box(0, .66, -.36, .95, .48, .22, cloth.col(0x8d8578), .08, R=rotX(-.14)); hall.solid(0, .4, -.05, .95, .8, .95); i in (1, 4) and hall.box(.1, .6, -.12, .42, .4, .14, leath, .05, R=rotX(-.3))
    hall.lathe([(.62, 0), (.6, .04), (.2, .1), (.16, .3), (.66, .36), (.7, .4), (.66, .43), (0, .43)], marb, 32, (LX, .02, LZ)); hall.solid(LX, .22, LZ, 1., .44, 1.); near.lathe([(.1, 0), (.16, .05), (.17, .08), (.14, .07), (0, .03)], bronze, 16, (LX + .15, .45, LZ - .1)); near.box(LX - .25, .47, LZ + .12, .3, .03, .22, wal, .01)
    fx = -6.9; fzz = rz(fx, 2, -.95); sl2 = math.atan2(rz(fx + .5, 2, -.95) - rz(fx - .5, 2, -.95), 1.)
    with hall.push(fx, 0, fzz + .1, ry=-sl2): hall.box(0, .95, .16, 2.5, 1.1, .34, black, .03); hall.box(0, .95, .335, 2.1, .62, .02, amber.col(0xff6a1c).on(.09), .004); [hall.prism([(-.09, 0), (.09, 0), (.03, .24), (0, .42 + .1 * math.sin(i * 7.)), (-.04, .2)], .03, amber.col(0xffa038).on(.3), .004, at=(-.85 + i * .19, .66, .36)) for i in range(10)]; hall.box(0, .62, .37, 2.2, .06, .12, bronze, .01); hall.box(0, 1.58, .2, 2.9, .12, .5, marb, .02)
def sofa(x, z, ry, w, m=None):
    m = m or cloth.col(0x8d8578)
    with hall.push(x, 0, z, ry=ry):
        hall.box(0, .13, 0, w, .16, .96, wal, .02); n = max(1, int(round(w / .95))); hall.solid(0, .42, 0, w, .84, 1.)
        for i in range(n): c = (i - (n - 1) / 2) * (w - .3) / n; hall.box(c, .34, .06, (w - .3) / n - .02, .26, .84, m, .07); hall.box(c, .66, -.36, (w - .3) / n - .02, .5, .22, m, .08, R=rotX(-.14))
        for e in (-1, 1): hall.box(e * (w / 2 - .07), .42, 0, .18, .44, .96, m, .06)
# --- the lift: bronze doors in the stone wall left of the bar, and the same doors one level down
LIFT = []
def lift(x, y, z, ry):
    with hall.push(x, y, z, ry=ry):
        hall.box(0, 1.42, .02, 2.1, 2.84, .3, dark, .03); [hall.box(sx * .455, 1.32, .16, .89, 2.6, .08, bronze, .015) for sx in (-1, 1)]; [hall.box(sx * 1.0, 1.4, .19, .12, 2.8, .14, steel, .02) for sx in (-1, 1)]; hall.box(0, 2.78, .19, 2.1, .14, .14, steel, .02); hall.box(0, 2.68, .2, 1.5, .035, .05, cool.on(.4), .004); hall.box(1.25, 1.25, .16, .14, .3, .06, black, .01); hall.box(1.25, 1.27, .195, .05, .05, .01, amber.on(.3), .002)
    R = rotY(ry) @ np.array([0, 0, 1.25]); LIFT.append([round(float(x + R[0]), 3), round(float(y), 3), round(float(z + R[2]), 3), round(float(ry), 4)])
lift(-3.45, DH, rz(-3.45, 2, -.95) + .34, -.17)
# --- the lounge one level down, behind the lower balcony: stone, walnut, a pool table, a long fire, and the park below
LB, LT, LX0, LZ0, LZ1 = -13.8, -9.22, -7.4, -7.3, 9.6
def ox(z): return (20.4 * math.sqrt(max(0, 1 - max(0, (-.94 - z) / 14.4) ** (2 / 1.7))) if z < -.94 else 20.4 if z < 1 else 20.2 - (z - 3.9) * .192 if z > 3.9 else 20.36) * 1.01 - .5
zsL = np.linspace(LZ0, LZ1, 25); LP_ = [(-ox(z), z) for z in zsL] + [(LX0, LZ1), (LX0, LZ0)]; flat(hall, LP_, parq.col(0x6f5138), LB); flat(hall, LP_, pale, LT, -1)
flat(hall, [(x, z) for x, z in ((-18.9, -4.2), (-10.6, -4.2), (-10.6, 1.6), (-19.2, 1.6))], cloth.col(0x34383f), LB + .012); flat(hall, [(x, z) for x, z in ((-18.7, -4.0), (-10.8, -4.0), (-10.8, 1.4), (-19.0, 1.4))], cloth.col(0xa99a82), LB + .016)
walls(hall, [(LX0, LZ1), (LX0, LZ0)], LB, LT, wal); LH = LT - LB
for z in np.arange(LZ0 + .3, LZ1 - .1, .62): abs(z - 1.2) > 1.25 and hall.box(LX0 - .05, LB + LH / 2, z, .1, LH - .3, .34, wal.col(0x5b3d28), .015)  # slats
hall.box(LX0 - .07, LT - .1, (LZ0 + LZ1) / 2, .05, .05, LZ1 - LZ0 - .3, warm.on(.5), .004); hall.box(LX0 - .07, LB + .06, (LZ0 + LZ1) / 2, .05, .04, LZ1 - LZ0 - .3, amber.on(.5), .004)
lift(LX0 - .1, LB, 1.2, -math.pi / 2)
LW = ox(LZ0) + LX0; r = np.random.default_rng(4)  # back wall: split stone and a long low fire
with hall.push(LX0 - LW / 2, LB, LZ0):
    hall.box(0, LH / 2, -.12, LW, LH, .1, dark, .01); y = 1.75
    while y < LH - .3:
        h = min(r.uniform(.3, .6), LH - .2 - y); x = -LW / 2 + .08
        while x < LW / 2 - .1: w = min(r.uniform(.5, 1.3), LW / 2 - .06 - x); tile(hall, x + w / 2, y + h / 2, w - .014, h - .014, r.choice([.1, .14, .19, .24]), rel.but(c=rel.c * r.uniform(.78, 1.12)), -.07); x += w
        y += h
    hall.box(0, 1.6, .12, LW - .1, .14, .5, marb, .02); hall.box(0, .84, 0, LW - 1.2, 1.3, .16, black, .02); hall.box(0, .72, .1, LW - 2., .5, .02, amber.col(0xff6a1c).on(.09), .004); hall.box(0, .3, .16, LW - .4, .3, .46, marb, .03)
    for i in range(22): hall.prism([(-.09, 0), (.09, 0), (.03, .2), (0, .34 + .1 * math.sin(i * 5.)), (-.04, .16)], .03, amber.col(0xffa038).on(.3), .004, at=(-LW / 2 + 1.3 + i * (LW - 2.6) / 21, .5, .14))
walls(hall, [(-ox(LZ1), LZ1), (LX0, LZ1)], LB, LT, dark); LV = ox(LZ1) + LX0  # front wall: bottles behind glass
with hall.push(LX0 - LV / 2, LB, LZ1, ry=math.pi), near.push(LX0 - LV / 2, LB, LZ1, ry=math.pi):
    hall.box(0, 2.35, .06, LV - 1., 3.3, .04, amber.col(0xffa550).on(.06), .005); [hall.box(x, 2.35, .22, .06, 3.4, .34, bronze, .01) for x in np.linspace(-(LV - 1) / 2, (LV - 1) / 2, 6)]; [hall.box(0, y, .22, LV - 1., .05, .32, wal, .008) for y in (.72, 1.4, 2.08, 2.76, 3.44, 4.02)]; hall.box(0, .35, .28, LV - .8, .7, .5, wal, .02)
    for y in (.75, 1.43, 2.11, 2.79, 3.47):
        x = -(LV - 1.3) / 2
        while x < (LV - 1.3) / 2: h, w = r.uniform(.24, .4), r.uniform(.036, .05); r.random() < .8 and near.lathe([(w, 0), (w, h * .58), (w * .36, h * .78), (w * .34, h), (0, h)], Mat('plain', [0x6a3a14, 0x1f4a2c, 0x3a1210, 0x20303c][int(r.integers(4))], .12, .1), 6, (x, y, .22)); x += r.uniform(.14, .3)
with hall.push(0, LB, 0): sofa(-14.8, -3.2, 0, 5.4); sofa(-18.0, -.9, math.pi / 2, 2.9); sofa(-11.6, -.9, -math.pi / 2, 2.9)
hall.box(-14.8, LB + .3, -.7, 2.6, .08, 1.2, marb, .02, solid=True); hall.box(-14.8, LB + .14, -.7, 2.1, .26, .8, bronze, .02)
with hall.push(-13.2, LB, 5.6, ry=.08), near.push(-13.2, LB, 5.6, ry=.08):  # the pool table
    hall.box(0, .78, 0, 3.1, .22, 1.75, wal.col(0x4a2f1e), .04); hall.box(0, .895, 0, 2.74, .02, 1.4, cloth.col(0x1f6b4a), .004); [hall.box(sx * 1.48, .93, 0, .14, .1, 1.7, wal, .03) for sx in (-1, 1)]; [hall.box(0, .93, sz * .8, 3.0, .1, .14, wal, .03) for sz in (-1, 1)]; [hall.box(sx * 1.2, .34, sz * .6, .26, .68, .26, wal.col(0x4a2f1e), .04) for sx in (-1, 1) for sz in (-1, 1)]; hall.solid(0, .5, 0, 3.1, 1., 1.75)
    balls = [(-.7, 0)] + [(.45 + i * .1, (j - i / 2) * .115) for i in range(4) for j in range(i + 1)]
    for k, (x, z) in enumerate(balls): near.lathe([(0, 0), (.04, .017), (.056, .056), (.04, .095), (0, .112)], Mat('plain', [0xf2efe6, 0xd8b021, 0x1f3f9c, 0xb3231b, 0x5b2350, 0xd86a1a, 0x1d6b3a, 0x6a1a1a, 0x101010][k % 9], .12), 8, (x, .905, z))
    near.tube([[-1.1, .96, .5], [.35, .99, .12]], .014, wal.col(0xc89a5a), 5); hall.box(0, 2.9, 0, 2.6, .1, .5, bronze, .02); hall.box(0, 2.84, 0, 2.5, .03, .42, white.on(.42), .004); [near.tube([[sx, 2.95, 0], [sx, LH, 0]], .012, steel, 4, cap=False) for sx in (-1.1, 1.1)]
for x in np.arange(-18.5, -8.4, 2.4):
    for z in (-5.6, -2.2, 1.2, 4.4, 7.6): x > -ox(z) + .8 and (hall.lathe([(0, -.012), (.12, -.012)], white.on(.5), 10, (float(x), LT - .012, z)), hall.lathe([(.12, -.03), (.17, -.03), (.17, 0)], bronze, 10, (float(x), LT, z)))
hall.solid(-14., LB - .25, 1.2, 14.4, .5, 18.6); hall.solid(-14., LT + .25, 1.2, 14.4, .5, 18.6); hall.solid(LX0 + .2, (LB + LT) / 2, 1.2, .5, LH, 18.); hall.solid(-13.5, (LB + LT) / 2, LZ0 - .1, 13., LH, .6); hall.solid(-13.6, (LB + LT) / 2, LZ1 + .1, 13., LH, .5)
# --- two plinths beside the entrance: an old hand and a rift stone under glass
for s in (-1, 1): hall.box(s * 6.4, .5, 4.4, .8, 1., .8, gran, .02, solid=True); hall.box(s * 6.4, 1.02, 4.4, .72, .03, .72, white.on(.42), .005); clr.box(s * 6.4, 1.45, 4.4, .74, .84, .74, white_, .004); hall.box(s * 6.4, .82, 4.81, .5, .1, .01, bronze, .003)
hall.lathe([(.08, 0), (.09, .12), (.075, .16), (.1, .3), (.11, .38), (.05, .42)], Mat('satin', 0x7c8085, .5, .8), 16, (-6.4, 1.04, 4.4)); [hall.tube([[-6.4 + .035 * i - .05, 1.43, 4.4], [-6.4 + .045 * i - .065, 1.55, 4.42], [-6.4 + .05 * i - .07, 1.63, 4.47 + .02 * i]], .016, Mat('satin', 0x7c8085, .5, .8), 6) for i in range(4)]
c = [(.0, .42), (.13, .1), (.05, -.3), (-.1, -.24), (-.14, .12)]; hall.prism(c, .2, Mat('plain', 0xb98cff, .1, 0, .36), .05, at=(6.4, 1.42, 4.4), R=rotY(.6)); hall.prism([(x * .6 + .15, y * .6 - .14) for x, y in c], .14, Mat('plain', 0xb98cff, .1, 0, .36), .04, at=(6.4, 1.42, 4.4), R=rotY(1.9))
# --- the screen over the bar, its frame only (the picture is drawn by the game)
SCR = [0, 5.75, rz(4., 2, -.95) + .62]; hall.box(0, SCR[1], SCR[2] - .07, 8.3, 2.24, .1, black, .02); [hall.box(x, SCR[1], SCR[2] - .3, .1, .1, .5, bronze, .01) for x in (-3., 3.)]
# --- floor and roof for the feet
hall.solid(0, H + .28, -3.5, 39, .5, 26); [hall.solid(0, -.48, (a + b) / 2, w, 1., b - a) for a, b, w in ((-8.5, 7.3, 36.), (-12., -8.5, 28.), (-15.2, -12., 15.))]
# --- the arms of the gantry: base, upper link, lower link, tool. Each stands at its joint and points up (y)
org = Mat('plain', 0xc9781e, .38, .25); arm = {k: Geo() for k in ('armBase', 'armUp', 'armLow', 'armTool', 'armLid')}
g = arm['armBase']; g.lathe([(.5, -1.2), (.5, -.05), (.42, 0), (.3, .06), (.28, .3), (.22, .34), (0, .34)], dark.but(m=.6), 24); g.lathe([(.31, .1), (.32, .13), (.32, .2), (.31, .23)], org, 24); g.box(.2, .46, 0, .09, .42, .26, org, .02); g.box(-.2, .46, 0, .09, .42, .26, org, .02); g.cyl(0, .55, 0, .11, .56, steel, 18, .01, R=rotZ(math.pi / 2))
g = arm['armUp']; g.prism([(-.12, -.12), (.12, -.12), (.09, 2.), (-.09, 2.)], .2, org, .03); g.prism([(-.05, .15), (.05, .15), (.035, 1.8), (-.035, 1.8)], .23, dark, .01); g.tube([[.0, .1, .15], [0, .95, .19], [0, 1.85, .14]], .025, black, 6); g.cyl(0, 1.95, 0, .1, .34, steel, 18, .01, R=rotX(math.pi / 2)); g.tube([[.1, .05, 0], [.14, 1.1, 0]], .035, steel, 8); g.tube([[.14, 1.1, 0], [.09, 1.9, 0]], .022, steel, 8)
g = arm['armLow']; g.prism([(-.085, -.08), (.085, -.08), (.055, 1.73), (-.055, 1.73)], .15, org, .025); g.prism([(-.03, .2), (.03, .2), (.02, 1.55), (-.02, 1.55)], .17, dark, .01); g.tube([[0, .05, .1], [0, .8, .15], [0, 1.6, .09]], .018, black, 6); g.cyl(0, 1.75, 0, .07, .22, steel, 16, .008, R=rotX(math.pi / 2))
g = arm['armTool']; g.cyl(0, .06, 0, .055, .12, dark, 14, .01); g.cyl(0, .16, 0, .035, .12, steel, 12, .008); g.lathe([(.05, .2), (.05, .24), (.02, .33), (0, .34)], steel, 12); g.lathe([(.052, .205), (.056, .22), (.052, .235)], cool.on(.5), 12); [g.box(math.cos(a) * .06, .25, math.sin(a) * .06, .02, .14, .02, dark, .004, ry=-a) for a in (0, 2.09, 4.19)]
g = arm['armLid']; g.box(0, 0, 0, .8, .05, 1.6, tread, .015); g.box(-.36, .028, 0, .06, .01, 1.6, org, .002)
if 'look' in A: look('hall', [hall, near], [((0, 2.2, 6), (0, 3.2, -8), 82), ((-1, 2.2, -8), (-4.5, 1.6, -14), 75), ((-18.6, LB + 1.9, 8.2), (-10, LB + 1.4, -6), 82), ((-8.4, LB + 2, -5.5), (-16, LB + 1.2, 8), 80), ((-19, LB + 1.8, -1), (-8, LB + 1.5, 2.5), 80)], dirs=A[A.index('look') + 1]); sys.exit()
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
P, N, U, C, M, I = hall.arrays(); size, sam = (512, 24) if 'fast' in A else (1024, 220); 
import hashlib, tempfile; key = hashlib.sha1(b''.join(a.tobytes() for a in (np.round(P, 3), np.round(N, 2), C, M, I)) + bytes([sam])).hexdigest()[:16]; store = f'{tempfile.gettempdir()}/riftward-light-{key}.npz'  # the light is only worked out again when the room changes
if os.path.exists(store): q = np.load(store); L, uv, I, Pm, Nm = (q[k] for k in ('L', 'uv', 'I', 'P', 'N'))
else: L, uv, I, Pm, Nm = lit(P, N, C, M, I, size, sam, 14.); np.savez(store, L=L, uv=uv, I=I, P=Pm, N=Nm)
print('light', round(time.time() - T0), float(L.mean()), np.percentile(L, [50, 90, 99, 99.9])); L = fill(smooth(L, Pm, Nm), (np.abs(Nm).sum(-1) > .1) & (L.sum(-1) > 1e-5)); peak = 4.; im = np.sqrt(np.clip(L / peak, 0, 1)); im = np.clip(im * 255 + .5, 0, 255).astype(np.uint8)
def save(a, f, q): i = bpy.data.images.new('s', a.shape[1], a.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.concatenate([a / 255., np.ones(a.shape[:2] + (1,))], -1).astype(np.float32).ravel()); i.filepath_raw = f; i.file_format = 'JPEG'; bpy.context.scene.render.image_settings.quality = q; i.save(quality=q)
save(im, f'{OUT}/hall_light.jpg', 90); c = I.ravel(); tri = soup(hall); parts = {}; J2 = np.arange(len(c)).reshape(-1, 3); ao = shade(P, N, tri, 9., 24, .1); parts['hall'] = (P[c], N[c], U[c], C[c], M[c], J2, ao[c], np.clip(uv, 0, 1)); Pn, Nn, Un, Cn, Mn, In = near.arrays(); parts['near'] = (Pn, Nn, Un, Cn, Mn, In, shade(Pn, Nn, tri, 9., 16, .1), None)
parts['clear'] = (*clr.arrays(), None, None)
def part_(p, below):  # the penthouse and the lounge under it are never both in sight from inside
    P, N, U, C, M, I, ao, U2 = p; m = (P[I][:, :, 1].mean(1) < -4) == below; w, inv = np.unique(I[m].ravel(), return_inverse=True); return P[w], N[w], U[w], C[w], M[w], inv.reshape(-1, 3), ao[w], None if U2 is None else U2[w]
for k in ('hall', 'near'): parts[k + 'Low'] = part_(parts[k], True); parts[k] = part_(parts[k], False)
for k, g in arm.items(): parts[k] = (*g.arrays(), None, None)
pack('hall', parts, dict(solids=hall.solids, tris=hall.tris, stands=STAND, table=[TX, 1.1, TZ], screen=[0, SCR[1], SCR[2]], lifts=LIFT, low=LB, peak=peak, height=H))
