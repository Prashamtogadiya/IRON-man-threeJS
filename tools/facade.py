"""Models one bay of wall for every kind of building: python tools/facade.py [out folder]. Needs numpy and Pillow.
Each bay is a relief in metres (0 = the wall, negative = set back), drawn from boxes, arches and mouldings. The game reads it as real depth.
  <i>_a.jpg: normal x, normal y, height.   <i>_b.jpg: glass, contact shadow and dirt, material (0 frame, .33 metal, .66 stone, 1 wall).   bays.json: names and glass areas."""
import os, sys, json, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/wall'))
N, SS = 1024, 2 # pixels per side, and how much finer it is drawn
LOW, HIGH = -.36, .14 # metres
FRAME, METAL, STONE, WALL = 0., .33, .66, 1.
class Bay:
    def __init__(s, w, h, seed=1):
        n = N * SS; s.w, s.h, s.n = w, h, n; s.X, s.Y = np.meshgrid((np.arange(n) + .5) / n * w, (1 - (np.arange(n) + .5) / n) * h); s.X = s.X.astype(np.float32); s.Y = s.Y.astype(np.float32)
        s.Z = np.zeros((n, n), np.float32); s.M = np.full((n, n), WALL, np.float32); s.G = np.zeros((n, n), np.float32); s.D = np.ones((n, n), np.float32); s.r = np.random.default_rng(seed); s.lo = 0 # lo: glass below this height has no room behind it
    # outlines: distance to the edge, negative inside
    def rect(s, x0, y0, x1, y1): return np.maximum(np.abs(s.X - (x0 + x1) / 2) - (x1 - x0) / 2, np.abs(s.Y - (y0 + y1) / 2) - (y1 - y0) / 2)
    def arch(s, x0, y0, x1, y1, rise):
        """A rectangle whose top is an arc; y1 is the crown."""
        a = (x1 - x0) / 2; R = (a * a + rise * rise) / (2 * rise); cx, cy = (x0 + x1) / 2, y1 - R; top = np.hypot(s.X - cx, s.Y - cy) - R; return np.maximum(np.maximum(np.abs(s.X - cx) - a, y0 - s.Y), np.where(s.Y > y1 - rise, top, s.Y - y1))
    def disc(s, x, y, r): return np.hypot(s.X - x, s.Y - y) - r
    def put(s, d, z, mat=None, bev=.008, glass=False):
        """Everything inside the outline gets height z, with a rounded edge where it stands out."""
        m = d < 0; t = np.clip(1 + d[m] / max(bev, 1e-4), 0, 1); s.Z[m] = z - bev * (1 - np.sqrt(np.maximum(1 - t * t, 0))); 
        if mat is not None: s.M[m] = mat
        s.G[m] = 1 if glass else 0; return s
    def box(s, x0, y0, x1, y1, z, mat=None, bev=.008, glass=False): return s.put(s.rect(x0, y0, x1, y1), z, mat, bev, glass)
    def splay(s, x0, y0, x1, y1, z0, z1, wide, mat=None):
        """An opening whose sides slope inwards."""
        d = s.rect(x0, y0, x1, y1); m = d < 0; s.Z[m] = z0 + (z1 - z0) * np.clip(-d[m] / wide, 0, 1); 
        if mat is not None: s.M[m] = mat
        return s
    def groove(s, d, w, deep):
        """A joint along the line where the distance is nought."""
        k = np.clip(1 - np.abs(d) / w, 0, 1); s.Z -= deep * k * k * (3 - 2 * k); s.D *= 1 - .35 * k; return s
    def line(s, x0, y0, x1, y1, w=.008, deep=.01): return s.groove(np.maximum(s.rect(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)), 0), w, deep)
    def mould(s, x0, x1, prof, mat=STONE, ret=True):
        """A moulding along x: prof is [(y, z)] from the bottom up; its ends turn back to the wall."""
        y, z = np.array(prof).T; m = (s.Y >= y[0]) & (s.Y <= y[-1]) & (s.X > x0) & (s.X < x1); v = np.interp(s.Y[m], y, z); e = np.minimum(s.X[m] - x0, x1 - s.X[m]); s.Z[m] = np.minimum(v, e * 2.5) if ret else v; s.M[m] = mat; s.G[m] = 0; return s
    def sash(s, x0, y0, x1, y1, z, fr=.05, bars=(1, 1), mat=FRAME, bar=.022, deep=.028):
        """A frame with glass and glazing bars; bars: panes across and up."""
        s.box(x0, y0, x1, y1, z, mat, .006); a, b, c, d = x0 + fr, y0 + fr, x1 - fr, y1 - fr; s.box(a - .008, b - .008, c + .008, d + .008, z - deep * .5, mat, .003); s.box(a, b, c, d, z - deep, mat, .001, True)
        for i in range(1, bars[0]): u = a + (c - a) * i / bars[0]; s.box(u - bar / 2, b, u + bar / 2, d, z - deep * .35, mat, .006)
        for i in range(1, bars[1]): v = b + (d - b) * i / bars[1]; s.box(a, v - bar / 2, c, v + bar / 2, z - deep * .35, mat, .006)
        return s
    def streak(s, x0, x1, y, long=1.1, k=.3):
        """Rain dirt that runs down below a ledge."""
        n = s.r.random(64); f = np.interp(s.X[0], np.linspace(0, s.w, 64), n) * (s.X[0] > x0) * (s.X[0] < x1); e = np.exp(-np.maximum(np.abs(s.X[0] - x0), 0) / .05) * .8 + np.exp(-np.abs(s.X[0] - x1) / .05) * .8; dy = y - s.Y; t = np.clip(1 - dy / (long * (.35 + .65 * f)), 0, 1) * (dy > 0); s.D *= 1 - k * t * np.clip(f * .8 + e, 0, 1); return s
    def bake(s):
        z = s.Z; n = s.n; px, py = s.w / n, s.h / n; z2 = (np.roll(z, 1, 0) + 2 * z + np.roll(z, -1, 0)) / 4; z2 = (np.roll(z2, 1, 1) + 2 * z2 + np.roll(z2, -1, 1)) / 4
        gx = np.clip((np.roll(z2, -1, 1) - np.roll(z2, 1, 1)) / (2 * px), -4, 4); gy = np.clip((np.roll(z2, 1, 0) - np.roll(z2, -1, 0)) / (2 * py), -4, 4); l = 1 / np.sqrt(1 + gx * gx + gy * gy); nx, ny = -gx * l, -gy * l
        down = lambda a: a.reshape(N, SS, N, SS).mean((1, 3)); nx, ny, h, g, m, d = [down(a) for a in (nx, ny, z, s.G, s.M, s.D)]
        q = 2; H = h.reshape(N // q, q, N // q, q).mean((1, 3)); occ = np.zeros_like(H); K = 14 # how much sky each spot sees, from the relief itself
        for i in range(K):
            a = (i + .5) / K * 2 * np.pi; best = np.zeros_like(H)
            for r in (.014, .03, .055, .09, .14, .21, .31, .45, .65):
                ix, iy = round(np.cos(a) * r / s.w * N / q), round(np.sin(a) * r / s.h * N / q)
                if ix or iy: best = np.maximum(best, (np.roll(H, (-iy, -ix), (0, 1)) - H) / r)
            occ += best / np.sqrt(1 + best * best) / K
        ao = np.clip(1 - occ * 1.05, .12, 1); ao = np.repeat(np.repeat(ao, q, 0), q, 1)
        for ax in (0, 1): ao = (np.roll(ao, 1, ax) + 2 * ao + np.roll(ao, -1, ax)) / 4
        return np.stack([nx * .5 + .5, ny * .5 + .5, (h - LOW) / (HIGH - LOW)], -1), np.stack([g, np.clip(ao * d, 0, 1), m], -1)

# ---------------------------------------------------------------- masonry, 3.1 x 3.6 m
def sill(b, x0, x1, y, out=.1, brackets=True):
    b.mould(x0, x1, [(y - .1, .0), (y - .095, out * .45), (y - .06, out * .5), (y - .05, out), (y - .012, out), (y, out * .75)])
    if brackets:
        for x in (x0 + .13, x1 - .13): b.mould(x - .05, x + .05, [(y - .3, .0), (y - .27, .03), (y - .17, .035), (y - .1, out * .85)])
    b.streak(x0, x1, y - .1)
def quoins(b, x, w, y0, y1, side, z=.028, n=8):
    for i in range(n): a = y0 + (y1 - y0) * i / n; e = y0 + (y1 - y0) * (i + 1) / n; k = w * (1.35 if i % 2 else 1); b.box(*((x - k, a + .004, x, e - .004) if side < 0 else (x, a + .004, x + k, e - .004)), z, STONE, .012)
def sash_stone():
    b = Bay(3.1, 3.6, 3); c = 1.55; x0, x1, y0, y1 = c - .66, c + .66, .82, 2.88
    quoins(b, x0, .17, y0, y1, -1); quoins(b, x1, .17, y0, y1, 1); b.box(x0 - .24, y1, x1 + .24, y1 + .3, .03, STONE, .01)
    for i, k in enumerate((-.55, -.3, .3, .55)): b.line(c + k * 1.0, y1, c + k * 1.18, y1 + .3, .007, .012)
    b.box(x0, y0, x1, y1, -.2, WALL, .001); b.box(x0, y0, x1, y1, -.15, FRAME, .004); b.sash(x0 + .05, 1.86, x1 - .05, y1 - .05, -.165, .055, (2, 1)); b.sash(x0 + .05, y0 + .05, x1 - .05, 1.92, -.215, .06, (2, 1))
    d = np.maximum(np.maximum(y1 - .015 - b.Y, b.Y - y1 - .37), np.abs(b.X - c) - .085 - (b.Y - y1) * .16); b.put(d, .085, STONE, .014)
    b.mould(x0 - .3, x1 + .3, [(y1 + .3, .02), (y1 + .31, .05), (y1 + .345, .06), (y1 + .36, .105), (y1 + .39, .11), (y1 + .4, .05)]); sill(b, x0 - .2, x1 + .2, y0); return b
def arched():
    b = Bay(3.1, 3.6, 4); c = 1.55; w, y0, y1, rise = .68, .78, 2.98, .42
    out = b.arch(c - w - .24, 2.4, c + w + .24, y1 + .24, rise + .1); b.put(out, .03, WALL, .008); a = np.arctan2(b.X - c, b.Y - (y1 - 1.0)); ring = out < 0; k = np.abs(((a / .085) % 1) - .5) * 2; g = np.clip((k - .82) / .18, 0, 1) * ring; b.Z -= .013 * g; b.D *= 1 - .3 * g
    for s in (-1, 1): b.box(*sorted((c + s * (w + .27), c + s * w))[:1], 2.38, sorted((c + s * (w + .27), c + s * w))[1], 2.5, .05, STONE, .01)
    b.put(b.arch(c - w, y0, c + w, y1, rise), -.2, WALL, .001); b.put(b.arch(c - w, y0, c + w, y1, rise), -.155, FRAME, .004); b.put(b.arch(c - w + .06, 2.42, c + w - .06, y1 - .06, rise - .02), -.2, FRAME, .002, True)
    for i in (-1, 0, 1): d = np.abs((b.X - c) * np.cos(i * .62) - (b.Y - 2.42) * np.sin(i * .62)) - .013; b.put(np.maximum(np.maximum(d, 2.42 - b.Y), b.arch(c - w + .04, 2.42, c + w - .04, y1 - .04, rise)), -.172, FRAME, .005)
    b.box(c - w, 2.34, c + w, 2.44, -.135, FRAME, .012); b.sash(c - w + .05, y0 + .04, c - .015, 2.34, -.165, .06, (1, 3)); b.sash(c + .015, y0 + .04, c + w - .05, 2.34, -.165, .06, (1, 3))
    d = np.maximum(np.maximum(y1 - .02 - b.Y, b.Y - y1 - .33), np.abs(b.X - c) - .075 - (b.Y - y1) * .2); b.put(d, .09, STONE, .014); sill(b, c - w - .16, c + w + .16, y0); return b
def paired():
    b = Bay(3.1, 3.6, 5); c = 1.55; y0, y1 = .9, 2.82; b.box(c - 1.12, y0 - .02, c + 1.12, y1 + .1, .035, STONE, .01)
    for s in (-1, 1):
        a = c + s * .5; b.box(a - .4, y0, a + .4, y1, -.2, STONE, .001); b.box(a - .4, y0, a + .4, y1, -.15, FRAME, .004); b.sash(a - .36, 2.3, a + .36, y1 - .04, -.165, .045); b.sash(a - .36, y0 + .04, a + .36, 2.32, -.175, .05, (1, 2))
    for x in (c - 1.02, c, c + 1.02): # half columns with a base and a capital
        d = np.abs(b.X - x) - .07; m = (d < 0) & (b.Y > y0) & (b.Y < y1); b.Z[m] = .035 + .065 * np.sqrt(np.clip(1 - ((b.X[m] - x) / .07) ** 2, 0, 1)); b.M[m] = STONE; b.box(x - .095, y0, x + .095, y0 + .12, .1, STONE, .012); b.box(x - .095, y1 - .13, x + .095, y1, .1, STONE, .02)
    b.mould(c - 1.22, c + 1.22, [(y1, .05), (y1 + .1, .05), (y1 + .105, .07), (y1 + .15, .07), (y1 + .155, .06), (y1 + .23, .065), (y1 + .25, .13), (y1 + .31, .135), (y1 + .34, .06)])
    for i in range(20): x = c - 1.1 + 2.2 * (i + .5) / 20; b.box(x - .03, y1 + .165, x + .03, y1 + .23, .095, STONE, .006)
    b.box(c - 1.05, .3, c + 1.05, .74, .03, STONE, .01); b.box(c - .95, .37, c + .95, .67, .005, STONE, .002); d = np.abs(b.X - c) / .8 + np.abs(b.Y - .52) / .115 - 1; b.put(d * .1, .03, STONE, .02); sill(b, c - 1.2, c + 1.2, y0, .11, False); return b
def modern_brick():
    b = Bay(3.1, 3.6, 6); c = 1.55; x0, x1, y0, y1 = c - .98, c + .98, .74, 2.74; b.box(x0 - .1, y1, x1 + .1, y1 + .23, .012, WALL, .006)
    for i in range(29): x = x0 - .1 + (x1 - x0 + .2) * i / 28; b.line(x, y1, x, y1 + .23, .006, .011)
    b.box(x0, y0, x1, y1, -.14, METAL, .001); b.box(x0, y0, x1, y1, -.1, FRAME, .004); b.sash(x0 + .03, y0 + .03, x1 - .7, y1 - .03, -.105, .045); b.sash(x1 - .68, y0 + .75, x1 - .03, y1 - .03, -.09, .06); b.sash(x1 - .68, y0 + .03, x1 - .03, y0 + .73, -.105, .045)
    b.box(x1 - .13, y0 + 1.2, x1 - .1, y0 + 1.34, -.06, METAL, .008); b.mould(x0 - .05, x1 + .05, [(y0 - .05, .015), (y0 - .045, .05), (y0 - .005, .05), (y0, .03)], METAL); b.streak(x0, x1, y0 - .05, .8, .22)
    b.box(.16, .5, .4, .68, .012, METAL, .004); [b.line(.18, .525 + i * .026, .38, .525 + i * .026, .007, .014) for i in range(6)]; return b
# ---------------------------------------------------------------- concrete, 6.4 x 3.6 m
def ribbon():
    b = Bay(6.4, 3.6, 7); b.M[:] = STONE; b.box(-1, 1.06, 8, 3.16, -.26, STONE, .001)
    for i in range(4):
        x0 = i * 1.6; b.sash(x0 + .02, 1.12, x0 + 1.58, 3.12, -.235, .05, mat=METAL)
        if i % 2: b.sash(x0 + .09, 2.42, x0 + 1.51, 3.05, -.215, .05, mat=METAL)
        b.box(x0 - .035, 1.06, x0 + .035, 3.16, -.17, METAL, .008)
    b.box(6.365, 1.06, 7, 3.16, -.17, METAL, .008); b.mould(-1, 8, [(0, .06), (.05, .085), (.9, .085), (1.0, .05), (1.06, -.05), (1.08, -.2)], STONE, False); b.mould(-1, 8, [(3.14, -.2), (3.16, .06), (3.55, .085), (3.6, .06)], STONE, False)
    for x in (0, 3.2, 6.4): b.line(x, 0, x, 1.05, .012, .03); b.line(x, 3.17, x, 3.6, .012, .03)
    for x in (.35, 2.85, 3.55, 6.05):
        for y in (.2, .8): b.put(b.disc(x, y, .028), .05, STONE, .004)
    b.streak(0, 6.4, 1.02, .9, .3); return b
def eggcrate():
    b = Bay(6.4, 3.6, 8); b.M[:] = STONE; b.Z[:] = .08
    for c in (1.6, 4.8):
        b.splay(c - 1.42, .5, c + 1.42, 3.3, .08, -.24, .3, STONE); b.box(c - 1.12, .8, c + 1.12, 3.0, -.25, METAL, .002); b.box(c - 1.1, .82, c + 1.1, 1.32, -.24, METAL, .004); [b.line(c - 1.08, .87 + i * .045, c + 1.08, .87 + i * .045, .012, .016) for i in range(10)]
        b.sash(c - 1.1, 1.34, c - .02, 2.98, -.235, .05, mat=METAL); b.sash(c + .02, 1.34, c + 1.1, 2.98, -.235, .05, mat=METAL); b.streak(c - 1.4, c + 1.4, .48, .5, .32)
    for x in (0, 3.2, 6.4): b.line(x, 0, x, 3.6, .014, .025)
    b.line(0, .16, 6.4, .16, .014, .025); return b
def fins():
    b = Bay(6.4, 3.6, 9); b.M[:] = STONE; b.Z[:] = -.2; n = 6; k = 6.4 / n
    for i in range(n): x = i * k; b.box(x, 0, x + k, .96, -.2, METAL, .002); b.box(x + .16, .1, x + k - .16, .86, -.175, METAL, .02); b.sash(x + .08, .99, x + k - .08, 3.34, -.2, .045, (1, 1), METAL)
    b.mould(-1, 8, [(3.34, -.18), (3.36, .02), (3.58, .03), (3.6, .02)], STONE, False)
    for i in range(n + 1): x = i * k; b.box(x - .09, -1, x + .09, 4, .12, STONE, .025); b.streak(x - .1, x + .1, 3.3, 1.6, .16)
    b.line(0, .0, 6.4, .0, .012, .03); return b
# ---------------------------------------------------------------- glass walls, 1.7 x 3.6 m
def unitised():
    b = Bay(1.7, 3.6, 10); b.M[:] = METAL; b.Z[:] = -.05; b.box(0, .06, 1.7, .86, -.045, FRAME, .001, True); b.G[(b.Y < .86)] *= .8; b.lo = .262; b.box(0, .94, 1.7, 3.54, -.05, FRAME, .001, True)
    for x in (0, 1.7): b.box(x - .045, -1, x + .045, 5, .055, METAL, .008); b.line(x, 0, x, 3.6, .006, .03)
    for y, w in ((0, .055), (.9, .035), (3.6, .055)): b.box(-1, y - w, 3, y + w, .012, METAL, .006)
    b.line(0, 0, 1.7, 0, .006, .025); return b
def blades():
    b = Bay(1.7, 3.6, 11); b.M[:] = METAL; b.Z[:] = -.1; b.box(0, .0, 1.7, 3.6, -.1, FRAME, .001, True); b.box(0, -.01, 1.7, .5, -.075, METAL, .004)
    for x in (.85,): b.box(x - .02, 0, x + .02, 3.6, -.07, METAL, .005)
    b.box(-1, 2.72, 3, 2.78, -.06, METAL, .006); b.mould(-1, 3, [(3.36, -.06), (3.37, .1), (3.43, .11), (3.44, -.06)], METAL, False)
    for x in (0, 1.7): b.box(x - .03, -1, x + .03, 5, .13, METAL, .01)
    return b
def pressed():
    b = Bay(1.7, 3.6, 12); b.M[:] = METAL; b.Z[:] = -.06; b.box(.05, .1, 1.65, 1.0, -.03, METAL, .006); d = np.maximum(np.abs(b.X - .85) / .7, np.abs(b.Y - .55) / .36); m = d < 1; b.Z[m] = -.03 + .11 * (1 - d[m]); b.sash(.05, 1.06, 1.65, 2.76, -.07, .05, mat=METAL); b.sash(.05, 2.78, 1.65, 3.52, -.06, .05, mat=METAL)
    for x in (0, 1.7): b.box(x - .055, -1, x + .055, 5, .06, METAL, .02)
    for y in (0, 3.6): b.box(-1, y - .06, 3, y + .06, .03, METAL, .012)
    return b
# ---------------------------------------------------------------- shops, 5.5 x 4.4 m (the sign sits between 3.34 and 4.18)
def sign(b, z, mat, frame=True):
    b.box(.16, 3.3, 5.34, 4.2, z, mat, .015)
    if frame: d = b.rect(.22, 3.36, 5.28, 4.14); b.groove(d, .012, .01)
def shop_classic():
    b = Bay(5.5, 4.4, 13); b.M[:] = STONE; b.Z[:] = -.02; b.box(.3, 0, 5.2, 3.3, -.28, FRAME, .002)
    for x0, x1, n in ((.34, 3.3, 3), (4.42, 5.16, 1)): # stall riser with panels, then display glass
        b.box(x0, 0, x1, .62, -.1, FRAME, .01); k = (x1 - x0) / n
        for i in range(n): b.box(x0 + i * k + .08, .12, x0 + (i + 1) * k - .08, .52, -.125, FRAME, .004); b.box(x0 + i * k + .13, .17, x0 + (i + 1) * k - .13, .47, -.105, FRAME, .015)
        b.mould(x0 - .02, x1 + .02, [(.6, -.1), (.61, -.03), (.66, -.025), (.68, -.08)], FRAME, False); b.sash(x0, .68, x1, 2.62, -.13, .05, (n, 1), bar=.04); b.sash(x0, 2.6, x1, 3.26, -.13, .045, (n * 2, 1), bar=.02)
    b.box(3.34, 0, 4.38, 3.26, -.32, FRAME, .002); b.sash(3.4, .02, 4.32, 2.3, -.3, .11); b.box(3.52, .14, 4.2, .72, -.3, FRAME, .008); b.box(3.6, .22, 4.12, .64, -.285, FRAME, .02); b.sash(3.4, 2.36, 4.32, 3.2, -.3, .05); b.box(3.5, 1.0, 3.53, 1.3, -.24, METAL, .01)
    for x in (.0, 5.5): b.box(x - .27, -1, x + .27, 4.3, .03, STONE, .01); b.box(x - .19, .55, x + .19, 3.05, .012, STONE, .004); b.box(x - .13, .62, x + .13, 2.98, .028, STONE, .012); b.box(x - .31, -1, x + .31, .42, .06, STONE, .012); b.box(x - .31, 3.14, x + .31, 3.3, .07, STONE, .025); b.box(x - .27, 3.3, x + .27, 4.24, .08, STONE, .02)
    sign(b, .0, FRAME); b.mould(-1, 7, [(4.18, .02), (4.2, .06), (4.24, .07), (4.26, .12), (4.33, .13), (4.36, .05), (4.4, .02)], STONE, False); return b
def shop_modern():
    b = Bay(5.5, 4.4, 14); b.M[:] = METAL; b.Z[:] = -.02; b.box(.12, 0, 5.38, 3.3, -.24, METAL, .002); b.box(.12, 0, 5.38, .12, -.17, METAL, .004); b.sash(.14, .14, 1.9, 3.26, -.2, .045, mat=METAL); b.sash(3.6, .14, 5.36, 3.26, -.2, .045, mat=METAL); b.sash(1.94, 2.5, 3.56, 3.26, -.2, .045, mat=METAL)
    for x0, s in ((1.94, 1), (2.76, -1)): b.sash(x0, .03, x0 + .8, 2.46, -.2, .065, mat=METAL); h = x0 + (.7 if s > 0 else .1); b.box(h - .016, .85, h + .016, 1.75, -.13, METAL, .014)
    for x in (0, 5.5): b.box(x - .12, -1, x + .12, 4.4, .02, METAL, .008); b.line(x, 0, x, 4.4, .008, .03)
    sign(b, .05, METAL, False); b.mould(-1, 7, [(3.26, -.05), (3.27, .07), (3.31, .075), (3.32, .05)], METAL, False); b.line(0, 4.3, 5.5, 4.3, .01, .03); return b
def shop_cafe():
    b = Bay(5.5, 4.4, 15); b.box(.36, 0, 5.14, 3.28, -.25, WALL, .001); b.box(.36, 0, 5.14, 3.28, -.2, FRAME, .004); k = 4.7 / 5
    for i in range(5): x = .4 + i * k; b.sash(x + .01, .04, x + k - .01, 2.5, -.18, .07, (1, 4), bar=.03); b.box(x + .09, .12, x + k - .09, .58, -.19, FRAME, .008); b.sash(x + .01, 2.56, x + k - .01, 3.24, -.18, .05, (2, 1))
    for x in (.36, 5.14): quoins(b, x, .17, 0, 3.28, 1 if x > 3 else -1, .025, 9)
    b.box(.1, 3.28, 5.4, 3.36, .06, STONE, .012); sign(b, .03, FRAME); b.mould(-1, 7, [(4.2, .02), (4.21, .05), (4.27, .06), (4.29, .1), (4.35, .105), (4.38, .02)], STONE, False); b.streak(.1, 5.4, 4.2, .7, .15); return b
BAYS = [sash_stone, arched, paired, modern_brick, ribbon, eggcrate, fins, unitised, blades, pressed, shop_classic, shop_modern, shop_cafe]
def one(i):
    b = BAYS[i](); A, B = b.bake(); g = b.G > .9; ys, xs = np.where(g); n = b.n; j = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)); j(A).save(f'{OUT}/{i}_a.jpg', quality=91, subsampling=0); j(B).save(f'{OUT}/{i}_b.jpg', quality=88, subsampling=0)
    return dict(name=BAYS[i].__name__, w=b.w, h=b.h, glass=[round(float(v), 3) for v in (xs.min() / n, b.lo if b.lo else 1 - ys.max() / n, xs.max() / n, 1 - ys.min() / n)], share=round(float(g.mean()), 3))
if __name__ == '__main__':
    t = time.time(); os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(3) as ex: R = list(ex.map(one, range(len(BAYS))))
    json.dump(dict(low=LOW, high=HIGH, bays=R), open(f'{OUT}/bays.json', 'w'), indent=1); print(len(R), 'bays', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB', round(time.time() - t, 1), 's')
