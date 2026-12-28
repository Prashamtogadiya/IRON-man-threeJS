"""The airliner of the mission "Falling jet". Run: python tools/missions/plane.py [shape] [paint]   (Python with numpy and Pillow)
shape writes public/assets/missions/plane.glb, paint the pictures plane_*.webp beside it."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from shapes import Part, spline, occlusion, write, euler
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'missions')
Z0, Z1 = -24.0, 20.6  # tail and nose
# station: z, top, bottom, half width
HULL = np.array([[20.6, -0.52, -0.62, 0.05], [20.45, -0.2, -0.93, 0.36], [20.1, 0.06, -1.17, 0.64], [19.5, 0.37, -1.41, 0.95], [18.8, 0.68, -1.62, 1.24], [18.1, 0.98, -1.78, 1.47], [17.3, 1.44, -1.9, 1.67], [16.4, 1.84, -1.98, 1.83], [15.2, 2.04, -2.03, 1.94], [13.6, 2.1, -2.05, 1.975], [8, 2.1, -2.05, 1.975], [0, 2.1, -2.05, 1.975], [-8, 2.1, -2.04, 1.975], [-10.6, 2.1, -1.93, 1.97], [-13, 2.1, -1.62, 1.92], [-15.5, 2.09, -1.13, 1.77], [-18, 2.05, -0.55, 1.5], [-20.3, 1.96, 0.03, 1.13], [-22.2, 1.83, 0.52, 0.75], [-23.4, 1.7, 0.86, 0.45], [-24, 1.6, 1.04, 0.26]])
top = lambda z: spline(HULL[:, 0], HULL[:, 1], z); bot = lambda z: spline(HULL[:, 0], HULL[:, 2], z); wid = lambda z: spline(HULL[:, 0], HULL[:, 3], z)


def hull(z, a):
    """Point on the skin. a: 0 on the back, pi under the belly, side +x."""
    t, b, w = top(z), bot(z), wid(z); m = b + (t - b) * 0.49; c, s = np.cos(a), np.sin(a); up = np.where(c > 0, t - m, m - b)
    e = 1 - 0.0  # a circle, a little squarer under the floor
    return np.stack([w * np.abs(s) ** e * np.sign(s), m + up * c, np.broadcast_to(z, np.shape(s + z))], -1)


# Wing: x, front edge z, chord, height, thickness, twist (degrees)
WING = np.array([[1.2, 4.75, 8.35, -1.32, 0.15, 1.5], [3.2, 3.5, 7.0, -1.16, 0.14, 1.2], [6.2, 1.85, 5.05, -0.9, 0.125, 0.6], [10, -0.2, 3.95, -0.56, 0.115, 0], [14, -2.35, 2.75, -0.2, 0.11, -0.8], [16.6, -3.75, 2.0, 0.04, 0.105, -1.4]])
wing = lambda x, k: spline(WING[:, 0], WING[:, k], x)
UX, UZ = (0.0, 18.4), (5.2, -6.2)  # what the wing sheet covers


def foil(n=22, t=0.12, camber=0.018, cut=1.0):
    """Closed outline from the rear edge over the top to the nose and back under. cut: where the rear is left off for the flaps."""
    x = (1 - np.cos(np.linspace(0, np.pi, n))) / 2 * cut; th = 5 * t * (0.2969 * np.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4); c = camber * np.sin(np.pi * np.clip(x, 0, 1) ** 0.8)
    return np.vstack([np.stack([x, c + th], 1)[::-1], np.stack([x, c - th], 1)[1:]])


def wing_rows(xs, cut, n=22):
    rows, uv = [], []
    for x in xs:
        z, ch, y, t, tw = (float(wing(x, k)) for k in range(1, 6)); f = foil(n, t, cut=cut); a = np.radians(tw); q = f * ch; Z = z - (q[:, 0] * np.cos(a)) - q[:, 1] * np.sin(a); Y = y + q[:, 1] * np.cos(a) - q[:, 0] * np.sin(a) + 0.02 * ch
        rows.append(np.stack([np.full(len(f), x), Y, Z], 1)); up = np.arange(len(f)) < n; uv.append(sheet(np.full(len(f), x), Z, up))
    return np.array(rows), np.array(uv)


def sheet(x, z, up): return np.stack([(x - UX[0]) / (UX[1] - UX[0]), np.where(up, 0, 0.5) + 0.5 * np.clip((UZ[0] - z) / (UZ[0] - UZ[1]), 0.002, 0.998)], -1)


def shape():
    P = {}; new = lambda n: P.setdefault(n, Part(n)); body = new('body')
    # --- fuselage: each side has its own half, both read the same sheet
    zs = np.concatenate([np.linspace(20.6, 19.4, 9), np.linspace(19, 13.6, 16), np.linspace(12, -8, 14), np.linspace(-9, -24, 24)]); K = 25
    for s in (1, -1):
        a = np.linspace(0, np.pi, K) * s; G = np.array([hull(np.full(K, z), a) for z in zs]); U = np.stack(np.broadcast_arrays(((zs - Z0) / (Z1 - Z0))[:, None], np.linspace(0, 1, K)[None]), -1); body.grid('hull', G, U, flip=s > 0)
    body.lathe('dark', [(-24.02, 0.0), (-24.02, 0.16), (-23.8, 0.19)], 14, (0, 1.32, 0), sy=1.2)  # small exhaust in the tail
    # belly fairing where the wings pass through
    zf = np.linspace(6.6, -7.2, 26); rows = []
    for z in zf:
        k = np.sin(np.pi * np.clip((6.6 - z) / 13.8, 0, 1)) ** 0.55; a = np.linspace(-0.62, 0.62, 23) * np.pi; w, h = 1.9 + 0.62 * k, 0.75 + 1.0 * k; e = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.8; rows.append(np.stack([w * e * (0.93 + 0.07 * k), -1.02 - h * np.cos(a) * (0.55 + 0.45 * k), np.full_like(a, z)], 1))
    U = np.stack(np.broadcast_arrays(((zf - Z0) / (Z1 - Z0))[:, None], 1 - np.abs(np.linspace(-1, 1, 23))[None] * 0.32), -1); body.grid('hull', np.array(rows), U)
    # --- wing, tip, flaps, their tracks, engine and pylon: built for the left side of the picture (x > 0) and mirrored
    CUT = 0.76; xs = np.concatenate([np.linspace(1.2, 12.2, 17)]); w = Part('w'); r, u = wing_rows(xs, CUT); w.grid('wing', r, u, flip=True)
    xo = np.linspace(12.2, 14.4, 5); r, u = wing_rows(xo, 1.0); w.grid('wing', r, u, flip=True); w.fan('dark', r[0], flip=False); w.fan('dark', r[-1], flip=True)
    e = wing_rows(xs, CUT)[0]; w.grid('dark', np.stack([e[:, 0], e[:, -1]], 1), flip=True)  # the closed rear spar behind the flaps
    tip = Part('tip'); xt = np.concatenate([np.linspace(14.4, 16.6, 6)]); r, u = wing_rows(xt, 1.0); end = r[-1]; rr, uu = [*r], [*u]; f0 = foil(22, 0.1)
    for i in range(1, 11):  # blended winglet
        k = i / 10; a = np.radians(78) * min(1, k * 2.1); R = 0.75; q = min(k * 2.1, 1) * np.radians(78); x = 16.6 + R * np.sin(q) + max(0, k - 0.476) * 2.9 * np.cos(np.radians(78)); y = float(wing(16.6, 3)) + R * (1 - np.cos(q)) + max(0, k - 0.476) * 4.2 * np.sin(np.radians(78)); ch = 2.0 - 1.15 * k; z = -3.75 - 2.0 * k ** 1.2; f = foil(22, 0.1 - 0.02 * k) * ch
        nx, ny = -np.sin(a), np.cos(a); p = np.stack([x + nx * f[:, 1], y + ny * f[:, 1] + 0.02 * ch, z - f[:, 0]], 1); rr.append(p); uu.append(np.stack([np.full(len(f), 0.905 + 0.09 * k), np.where(np.arange(len(f)) < 22, 0.0, 0.5) + 0.5 * np.clip((UZ[0] + 3.75 + f[:, 0]) / 11.4, 0, 1)], 1))
    tip.grid('wing', np.array(rr), np.array(uu), flip=True); tip.fan('wing', rr[-1], uv=uu[-1], flip=True); tip.fan('dark', r[0], flip=False); tip.box('lampR', (17.0, 0.25, -4.55), (0.14, 0.1, 0.3), 0.04)
    flaps = []
    for name, x0, x1 in (('flapA', 2.0, 6.0), ('flapB', 6.35, 12.1)):  # set down for landing
        q = Part(name); rows, uv = [], []
        for x in np.linspace(x0, x1, 9):
            z, ch, y = (float(wing(x, k)) for k in (1, 2, 3)); c2 = ch * 0.27; f = foil(12, 0.14, 0.03) * c2; a = np.radians(24); hx, hy = z - ch * 0.775, y - ch * 0.012; rows.append(np.stack([np.full(len(f), x), hy + f[:, 1] * np.cos(a) - f[:, 0] * np.sin(a), hx - f[:, 0] * np.cos(a) - f[:, 1] * np.sin(a)], 1)); uv.append(sheet(np.full(len(f), x), z - ch * (0.74 + 0.26 * f[:, 0] / c2), np.arange(len(f)) < 12))
        q.grid('wing', np.array(rows), np.array(uv), flip=True); q.fan('dark', rows[0], flip=False); q.fan('dark', rows[-1], flip=True); flaps.append(q)
    for x, L in ((3.9, 3.1), (8.1, 2.7), (11.4, 2.2)):  # flap track covers
        z, ch, y = (float(wing(x, k)) for k in (1, 2, 3)); w.grid('wing', np.array([[(x + 0.17 * s * np.cos(t), y - 0.16 - 0.03 * ch - dy + 0.21 * s * np.sin(t), z - ch * 0.52 - k * L) for t in np.linspace(0, 2 * np.pi, 13)] for k, s, dy in ((0, 0, 0), (0.05, 0.45, 0), (0.18, 0.85, 0.01), (0.4, 1, 0.03), (0.65, 0.92, 0.1), (0.86, 0.55, 0.2), (1, 0.05, 0.28))]), np.zeros((7, 13, 2)) + (0.3, 0.62), ring=True)
    ex, ey = 5.75, -2.28; cowl = Part('cowl'); eng = Part('eng')
    out = [(6.98, 1.0), (7.06, 1.03), (7.1, 1.075), (7.06, 1.13), (6.9, 1.19), (6.5, 1.265), (5.9, 1.32), (5.2, 1.335), (4.5, 1.31), (3.8, 1.22), (3.35, 1.12), (3.2, 1.075)]; inn = [(3.2, 1.05), (3.9, 1.06), (4.8, 1.06), (5.6, 1.04), (6.3, 0.995), (6.8, 0.985), (6.98, 1.0)]
    cowl.lathe('cowl', out[3:], 40, (ex, ey, 0), uv=(0, 1, 0.02, 0.48)); cowl.lathe('lip', out[:4][::1], 40, (ex, ey, 0)); cowl.lathe('lip', [(6.8, 0.985), (6.98, 1.0)], 40, (ex, ey, 0)); eng.lathe('duct', inn[:-1], 40, (ex, ey, 0))
    core = [(5.3, 0.02), (5.3, 0.62), (4.4, 0.7), (3.6, 0.72), (2.7, 0.62), (2.05, 0.47), (1.95, 0.45), (1.98, 0.4), (2.6, 0.42)]; eng.lathe('steel', core, 30, (ex, ey, 0)); eng.lathe('steel', [(2.7, 0.33), (2.0, 0.27), (1.45, 0.12), (1.3, 0.0)], 20, (ex, ey, 0)); eng.lathe('dark', [(2.55, 0.43), (2.55, 0.0)], 20, (ex, ey, 0))
    rg = np.random.default_rng(4)  # pipes and boxes under the cover, seen when it is torn off
    for i in range(16): a = rg.uniform(0, 6.28); z = rg.uniform(3.4, 4.9); s = rg.uniform(0.12, 0.34, 3); eng.box('steel' if i % 3 else 'dark', (ex + 0.79 * np.cos(a), ey + 0.79 * np.sin(a), z), (s[0], s[1] * 0.7, s[2] * 1.6), 0.03, (0, 0, np.degrees(a) + 90))
    for i in range(12): a = rg.uniform(0, 6.28); b = a + rg.uniform(-1.4, 1.4); t = np.linspace(0, 1, 9); R = 0.8 + 0.06 * np.sin(t * 9 + i); q = a + (b - a) * np.clip(t * 2 - 0.5, 0, 1); eng.tube('steel' if i % 2 else 'dark', np.stack([ex + R * np.cos(q), ey + R * np.sin(q), 3.0 + t * rg.uniform(1.4, 2.2)], 1), 0.026, 6)
    for z in (3.5, 4.35, 5.0): eng.lathe('steel', [(z - 0.05, 0.72), (z - 0.05, 0.84), (z + 0.05, 0.84), (z + 0.05, 0.72)], 28, (ex, ey, 0))
    fan = Part('fan'); fan.lathe('spin', [(6.55, 0.0), (6.5, 0.07), (6.35, 0.17), (6.1, 0.28), (5.85, 0.34), (5.6, 0.35)], 24, (ex, ey, 0), uv=(0, 1, 0.52, 0.6))
    for i in range(24):
        a = i / 24 * 2 * np.pi; rows = []
        for r in np.linspace(0.33, 1.03, 6): tw = np.radians(24 + 40 * (r - 0.33) / 0.7); c = 0.24 + 0.13 * r; l = np.array([-c / 2, 0, c / 2]); s = 0.02 * (1 - (l / (c / 2)) ** 2); X = l * np.sin(tw) - s * np.cos(tw); Z = 5.72 - l * np.cos(tw) - s * np.sin(tw) + 0.06 * r; rows.append(np.stack([ex + r * np.cos(a) - X * np.sin(a), ey + r * np.sin(a) + X * np.cos(a), Z], 1))
        fan.grid('blade', np.array(rows)); fan.grid('blade', np.array(rows), flip=True)
    rows = []
    for k in np.linspace(0, 1, 9):  # pylon
        y = -1.02 + 0.32 * k; z0, z1 = 5.6 - 1.7 * k, 1.5 - 1.9 * k; f = foil(12, 0.085); rows.append(np.stack([ex + f[:, 1] * (z0 - z1), np.full(len(f), y), z0 - f[:, 0] * (z0 - z1)], 1))
    w.grid('cowl', np.array(rows), np.zeros((9, len(rows[0]), 2)) + (0.25, 0.9), flip=False); w.fan('cowl', rows[0], flip=False, uv=np.zeros((len(rows[0]), 2)) + (0.25, 0.9))
    # --- tail
    def surface(part, ends, mat, vert, u0, n=12, flip=False, t=0.1):
        rows, uv = [], []
        for k in np.linspace(0, 1, n):
            (x0, y0, z0, c0), (x1, y1, z1, c1) = ends; c = c0 + (c1 - c0) * k; f = foil(18, t, 0); X, Y, Z = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k; m = np.arange(len(f)); rows.append(np.stack([X + f[:, 1] * c, np.full(len(f), Y), Z - f[:, 0] * c], 1) if vert else np.stack([np.full(len(f), X), Y + f[:, 1] * c, Z - f[:, 0] * c], 1)); uv.append(np.stack([u0 + 0.5 * f[:, 0] * 0.98 + 0.005, np.full(len(f), 0.62 + 0.36 * (1 - k))], 1))
        part.grid(mat, np.array(rows), np.array(uv), flip=flip); part.fan(mat, rows[-1], uv=uv[-1], flip=not flip if not vert else True)
        return rows
    fin = [(0, 1.75, -14.6, 7.3), (0, 8.9, -20.9, 2.5)]; cut = 0.72; mid = tuple(a + (b - a) * cut for a, b in zip(*fin)); surface(body, (fin[0], mid), 'tail', True, 0.0, 14)
    ft = new('finTip'); surface(ft, (mid, fin[1]), 'tail', True, 0.0, 6); rows = []
    for k in np.linspace(0, 1, 8): z = -9.8 - 5.6 * k; h = 0.02 + 1.75 * k ** 2.4; rows.append([(0.34 * s * (1 - q) ** 0.7 * (0.3 + 0.7 * k), 2.06 - 0.05 * k + h * q, z) for s, q in ((1, 0), (1, 0.35), (1, 0.75), (0, 1), (-1, 0.75), (-1, 0.35), (-1, 0))])
    body.grid('tail', np.array(rows), np.zeros((8, 7, 2)) + (0.03, 0.95), flip=False)
    s = Part('s'); surface(s, ((0.55, 0.92, -18.2, 4.3), (6.6, 1.5, -21.9, 1.6)), 'tail', False, 0.5, 14, flip=True); body.add(s).add(s.mirror('s2'))
    for q in flaps: P[q.name + 'L'] = q.mirror(q.name + 'L'); q.name += 'R'; P[q.name] = q
    body.add(w).add(w.mirror('wl')).add(eng).add(eng.mirror('el'))
    P['cowlL'] = cowl.mirror('cowlL'); cowl.name = 'cowlR'; P['cowlR'] = cowl; P['fanL'] = fan.mirror('fanL'); fan.name = 'fanR'; P['fanR'] = fan; tl = tip.mirror('tipL'); tl.g['lampL'] = tl.g.pop('lampR'); P['tipL'] = tl; tip.name = 'tipR'; P['tipR'] = tip
    # aerials, lights, small tubes at the nose
    for z, y in ((9, 2.1), (-4, 2.1)): body.box('dark', (0, y + 0.16, z), (0.05, 0.36, 0.42), 0.02, taper=0.5)
    body.box('dark', (0, -2.17, 8.6), (0.05, 0.3, 0.36), 0.02); body.lathe('beacon', [(0, 0.0), (0.0, 0.1), (0.1, 0.09), (0.16, 0.0)], 12, (0, 2.09, 1.5), 'y'); body.lathe('beacon', [(0, 0.0), (0.0, 0.1), (-0.1, 0.09), (-0.16, 0.0)], 12, (0, -2.78, -1.5), 'y', flip=True)
    for sd in (1, -1):
        for y in (-0.42, -0.62): body.tube('steel', [(sd * 1.0, y, 19.2), (sd * 1.16, y - 0.02, 19.25), (sd * 1.19, y - 0.02, 19.5)], 0.022, 6)
        body.box('land', (sd * 2.05, -1.18, 4.62), (0.34, 0.2, 0.1), 0.05)
    parts = list(P.values()); piv = {'cowlR': (ex, ey, 5), 'cowlL': (-ex, ey, 5), 'fanR': (ex, ey, 5.7), 'fanL': (-ex, ey, 5.7), 'tipR': (15.6, 0, -4.4), 'tipL': (-15.6, 0, -4.4), 'finTip': (0, 7.8, -21), 'flapAR': (4, -1.25, -2.2), 'flapAL': (-4, -1.25, -2.2), 'flapBR': (9.2, -0.75, -2.8), 'flapBL': (-9.2, -0.75, -2.8)}
    ao = occlusion([p for p in parts], reach=2.6); write(os.path.join(OUT, 'plane.glb'), parts, piv, {k: 0.35 + 0.65 * np.clip(v * 1.15, 0, 1) for k, v in ao.items()})


if __name__ == '__main__':
    if len(sys.argv) < 2 or 'shape' in sys.argv: shape()
    if len(sys.argv) < 2 or 'paint' in sys.argv: import plane_paint; plane_paint.run()
