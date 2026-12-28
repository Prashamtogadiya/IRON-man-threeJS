"""Sculpts the skin of Sandmaw:  python tools/worm.py [preview folder]   Needs numpy, scipy and Pillow. No Blender: every part is a rolled-up sheet, so the relief is worked out as a height map.
Writes to public/assets/deep: worm_n.jpg (relief), worm_m.jpg (contact shadow, tone, material), worm.bin (the large shapes, which move the corners of the light mesh).
Sheets in the 2048 picture: two armour rings (2048 x 512 each), flesh and skull, then the outside and the inside of the jaws (1024 x 512 each)."""
import os, sys, time
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.spatial import cKDTree
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/deep'); T0 = time.time()
S = 2048; NRM = np.zeros((S, S, 3), np.float32); NRM[..., 2] = 1; MAT = np.zeros((S, S, 3), np.float32); GRID = []
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); G = lambda x, w: np.exp(-(x / w) ** 2)

class Sheet:
    """ls, lt: size in metres. Round sheets join at the left and right edge."""
    def __init__(o, at, nx, ny, ls, lt, seed, round_=True):
        o.at, o.nx, o.ny, o.ls, o.lt, o.round = at, nx, ny, ls, lt, round_; o.rng = np.random.default_rng(seed); o.s, o.t = np.meshgrid((np.arange(nx) + .5) / nx * ls, (np.arange(ny) + .5) / ny * lt); o.h = np.zeros((ny, nx)); o.tone = np.full((ny, nx), .5); o.kind = np.zeros((ny, nx)); o.mode = ('nearest', 'wrap' if round_ else 'nearest')
    def noise(o, fs, ft=None, s=None, t=None):
        """Smooth noise from 0 to 1; fs, ft: bumps for each metre."""
        ft = ft or fs; n, m = max(2, round(o.ls * fs)), int(o.lt * ft) + 5; g = o.rng.random((m, n)); s = o.s if s is None else s; t = o.t if t is None else t; return np.clip(map_coordinates(g, [np.clip(t * ft + 2, 0, m - 1), s / o.ls * n], order=3, mode='grid-wrap'), 0, 1)
    def fbm(o, f, n=4, k=.5, st=1, ridge=False, **q):
        r, a, w = 0, 1, 0
        for i in range(n): x = o.noise(f * 2 ** i * st, f * 2 ** i, **q); r = r + a * (1 - abs(2 * x - 1) if ridge else x); w += a; a *= k
        return r / w
    def cells(o, size, s=None, t=None, stretch=1):
        """Nearest two of scattered points: distance to the edge between them, distance to the nearest, its number."""
        s = o.s if s is None else s; t = (o.t if t is None else t) / stretch; nx, ny = max(3, round(o.ls / size)), int(o.lt / stretch / size) + 4; j = o.rng.random((ny, nx, 2)); ps = (np.arange(nx)[None] + j[..., 0]) / nx * o.ls; pt = (np.arange(ny)[:, None] - 2 + j[..., 1]) * size; P = np.stack([ps, pt], -1).reshape(-1, 2); I = np.arange(len(P)); P = np.concatenate([P, P - [o.ls, 0], P + [o.ls, 0]]); I = np.tile(I, 3); d, i = cKDTree(P).query(np.stack([s, t], -1), k=2, workers=-1); return (d[..., 1] - d[..., 0]) / 2, d[..., 0], I[i[..., 0]]
    def cracks(o, size, depth, width, share, **q):
        ws = o.s + (o.fbm(1.2 / size) - .5) * size * .7; wt = np.clip(o.t + (o.fbm(1.2 / size) - .5) * size * .7, 0, o.lt); e, _, _ = o.cells(size, ws, wt, **q); m = sm(1 - share - .1, 1 - share + .1, o.noise(.5 / size) * .7 + o.noise(.17 / size) * .3 + .12); c = G(e, width * (.6 + .8 * o.noise(2 / size))) * m; o.h -= c * depth; o.tone -= c * .5; return c
    def pits(o, size, depth, share, rim=.25):
        _, d, i = o.cells(size); r = o.rng.random(i.max() + 1); on = r[i] < share; R = size * (.18 + .3 * (r[i] / share)); x = d / R; c = np.where(on, sm(1, .55, x), 0); o.h += -c * depth + np.where(on, G(x - 1.15, .28), 0) * depth * rim; o.tone -= c * .3
    def crust(o, size, high, share):
        m = sm(1 - share, 1 - share + .14, o.noise(.55) * .65 + o.noise(1.6) * .35); _, d, i = o.cells(size); r = o.rng.random(i.max() + 1)[i]; x = d / (size * (.34 + .2 * r)); b = sm(1.05, .7, x) - .75 * sm(.42, .2, x); o.h += b * high * (.6 + .7 * r) * m; o.tone += (.22 * sm(1.05, .8, x) - .3 * sm(.4, .25, x)) * m; o.kind = np.maximum(o.kind, .5 * m * sm(1.1, .9, x))
    def scars(o, n, depth, long=(1.2, 3), wide=.05):
        for _ in range(n):
            s0, t0, a, l = o.rng.random() * o.ls, o.rng.random() * o.lt, o.rng.uniform(-1.1, 1.1), o.rng.uniform(*long); ds = o.s - s0
            if o.round: ds = (ds + o.ls / 2) % o.ls - o.ls / 2
            dt = o.t - t0; u = ds * np.sin(a) + dt * np.cos(a); v = ds * np.cos(a) - dt * np.sin(a) + .12 * np.sin(u * 1.7 + s0); w = wide * (.5 + sm(0, .4, 1 - abs(u) / l)); on = sm(l, l * .75, abs(u)); o.h += (-depth * G(v, w) + depth * .35 * (G(v - 2 * w, w) + G(v + 2 * w, w))) * on; o.tone += on * (.25 * G(v, w * 1.6))
    def finish(o, cols, rows, wear=1):
        """The large shapes go into the mesh, the rest into the picture."""
        cs, ct = o.nx / cols, o.ny / rows; b = gaussian_filter(o.h, (ct * .45, cs * .45), mode=o.mode); r = (np.arange(rows + 1) / rows * (o.ny - 1)); c = np.arange(cols + 1) / cols * o.nx - .5; R, C = np.meshgrid(r, c, indexing='ij'); g = map_coordinates(b, [R, C], order=1, mode='grid-wrap' if o.round else 'nearest'); GRID.append((cols, rows, g.astype(np.float32)))
        yy, xx = np.meshgrid((np.arange(o.ny)) / (o.ny - 1) * rows, (np.arange(o.nx) + .5) / o.nx * cols, indexing='ij'); d = o.h - map_coordinates(g, [yy, xx], order=1, mode='nearest'); ps, pt = o.ls / o.nx, o.lt / o.ny; P = np.pad(d, 1, mode='edge')
        if o.round: P[1:-1, 0] = d[:, -1]; P[1:-1, -1] = d[:, 0]
        gx = (P[1:-1, 2:] - P[1:-1, :-2]) / (2 * ps); gy = (P[2:, 1:-1] - P[:-2, 1:-1]) / (2 * pt); n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        ao = np.ones_like(o.h); edge = np.zeros_like(o.h)
        for k, a in ((.02, 5.), (.06, 2.6), (.18, 1.1), (.5, .45)): q = gaussian_filter(o.h, (k / pt, k / ps), mode=o.mode) - o.h; ao -= np.clip(q * a, 0, .5); edge += np.clip(-q * a, 0, .5) * wear
        x, y = o.at; NRM[y:y + o.ny, x:x + o.nx] = n; MAT[y:y + o.ny, x:x + o.nx] = np.stack([np.clip(ao, .04, 1), np.clip(o.tone + edge * .55, 0, 1), np.clip(o.kind, 0, 1)], -1); print(o.at, 'relief', o.h.min().round(2), o.h.max().round(2), round(time.time() - T0, 1), 's', flush=True)

def ring(at, seed):
    """One armour ring: nine shields side by side, each with keels, growth lines, cracks and a chipped edge at the back."""
    o = Sheet(at, 2048, 512, 28.3, 3.36, seed); r = o.rng; N = 9; c = (np.arange(N) + r.uniform(-.13, .13, N)) / N * o.ls; c[0] = 0; ws = o.s + (o.fbm(.5, 3) - .5) * .9 + .1 * np.sin(o.t * 2.2); d = (ws[..., None] - c + o.ls / 2) % o.ls - o.ls / 2; k = np.argsort(abs(d), -1)[..., :2]; d1 = np.take_along_axis(d, k[..., :1], -1)[..., 0]; d2 = np.take_along_axis(d, k[..., 1:], -1)[..., 0]; e = (abs(d2) - abs(d1)) / 2; k = k[..., 0]; x = d1 / (o.ls / N / 2); f = o.t / o.lt
    top = .5 + .5 * np.cos(o.s / o.ls * 6.2832); lift = r.uniform(-.05, .07, N)[k]; tilt = r.uniform(-.05, .05, N)[k]; o.tone += r.uniform(-.12, .12, N)[k]
    o.h += lift + tilt * x + .24 * (1 - np.exp(-np.maximum(e, 0) / .16)) - .06 * x ** 2; o.tone -= .35 * G(e, .07)
    rag = o.noise(1.3) * .3 + o.noise(5) * .12; o.h += (.16 + .16 * top) * G(x + .1 * (rag - .2), .17) * f ** .7 * (.75 + .5 * o.noise(2.3, 1.2)); 
    for q, a in ((.5, .055), (-.52, .06)): o.h += a * G(x - q + .16 * (rag - .2), .09) * sm(0, .5, f) * (.5 + o.noise(2, 1))
    ph = o.t * 4.3 + 1.7 * o.fbm(.55, 3) + .5 * x ** 2 + r.random(N)[k] * 3; w = ph % 1; o.h += .021 * (w ** 1.7 - sm(.9, 1, w)) * (.4 + 1.1 * o.noise(1.1)); ph = o.t * 15 + 5 * o.fbm(.55, 3) + 1.5 * x ** 2; o.h += .005 * np.sin(ph * 6.283)
    o.h += .05 * (o.fbm(1.5, 5, ridge=True, st=1.8) - .6) + .02 * (o.fbm(7, 4) - .5) + .012 * (o.fbm(22, 3, ridge=True) - .6); o.tone += .3 * (o.fbm(1.1, 4) - .5) + .12 * (o.fbm(9, 3) - .5)
    o.cracks(1.35, .075, .022, .5, stretch=1.6); o.cracks(.42, .03, .012, .36); o.pits(.3, .035, .3); o.pits(.1, .012, .35); o.crust(.17, .05, .4); o.scars(7, .05)
    chip = .1 + .34 * o.noise(1.1) ** 2 + .16 * o.noise(5) ** 2; o.h += .075 * G((1 - f) * o.lt - .3, .2) - .12 * sm(chip, chip - .06, (1 - f) * o.lt) * (.5 + .5 * o.noise(3)); o.tone += .3 * sm(.5, .1, (1 - f) * o.lt); o.h *= sm(0, .1, f) * .85 + .15
    o.finish(72, 10)
def flesh(at):
    """Wet folds under the armour. It goes round the body twice."""
    o = Sheet(at, 1024, 512, 14, 2.9, 5); f = o.t / o.lt; ws = o.t + .22 * (o.fbm(.7, 3) - .5) * 2; w = (ws * 2.75) % 1; o.h += .13 * abs(np.sin(ws * 2.75 * 3.1416)) ** .55 * sm(0, .06, f) * sm(1, .94, f); o.h += .045 * abs(np.sin((o.s * 1.9 + .8 * (o.fbm(.9, 3) - .5) * 2) * 3.1416)) ** .6; v = o.fbm(1.3, 3, ridge=True, st=1.4); o.h += .07 * sm(.82, .98, v); o.tone += .3 * sm(.8, .98, v); e, d, i = o.cells(.13); o.h += .016 * sm(.0, .04, e); o.pits(.2, .02, .3); o.h += .02 * (o.fbm(9, 4) - .5); o.tone += .4 * (o.fbm(1, 4) - .5) + .12 * np.sin(ws * 17); o.kind += 1; o.finish(36, 6, .4)
def skull(at):
    """Behind the jaws: heavy brow bosses over the four hinges and rows of pits it listens with."""
    o = Sheet(at, 1024, 512, 27, 4.4, 9); f = o.t / o.lt; a = o.s / o.ls * 6.2832
    for q, m in ((0, 1.25), (1.5708, 1), (3.1416, .8), (4.7124, 1)): x = np.abs((a - q + 3.1416) % 6.2832 - 3.1416) * 4.3 + .3 * (o.noise(.8) - .5); o.h += m * (.5 * G(x, 1.25) * sm(.1, .85, f) + .16 * G(x, .25) * sm(0, .6, f)); o.h -= .12 * G(x - 1.75 - .3 * f, .12)
    x = np.abs((a - .7854) % 1.5708 - .7854 + 0) * 4.3
    x = np.minimum((a - .7854) % 1.5708, 1.5708 - (a - .7854) % 1.5708) * 4.3
    for j in range(5): y = .28 + j * .13; q = np.hypot((x - .0) / .3, (f - y) * o.lt / .17); o.h += -.17 * sm(1, .5, q) + .09 * G(q - 1.35, .3); o.tone -= .4 * sm(1, .6, q); o.kind = np.maximum(o.kind, .25 * sm(.8, .6, q))
    ph = o.t * 3.4 + 1.9 * o.fbm(.5, 3); w = ph % 1; o.h += .03 * (w ** 1.6 - sm(.9, 1, w)); o.h += .08 * (o.fbm(1.2, 5, ridge=True, st=1.4) - .6) + .02 * (o.fbm(8, 4) - .5); o.tone += .35 * (o.fbm(1, 4) - .5); o.cracks(1.1, .09, .025, .5); o.cracks(.4, .03, .013, .4); o.pits(.24, .035, .3); o.crust(.19, .055, .42); o.scars(8, .07); o.h += .1 * G((1 - f) * o.lt - .25, .2); o.finish(72, 10)
def jaw_out(at):
    """s runs from the hinge to the tip, t from one side to the other."""
    o = Sheet(at, 1024, 512, 7.4, 6.4, 13, False); b = o.s / o.ls; a = o.t / o.lt * 2 - 1; aw = a + .1 * (o.fbm(.6, 3) - .5) * 2; o.h += (.3 * G(aw, .13) * (1 - b * .75) + .1 * (G(abs(aw) - .5, .08) + G(abs(aw) - .8, .06)) * (1 - b)) * sm(0, .15, b) + .22 * (1 - abs(a) ** 3)
    ph = o.s * 2.7 + 2.1 * o.fbm(.5, 3) + 1.1 * a ** 2; w = ph % 1; o.h += .045 * (w ** 1.8 - sm(.88, 1, w)) * (1.2 - b); ph = o.s * 11 + 6 * o.fbm(.5, 3) + 4 * a ** 2; o.h += .006 * np.sin(ph * 6.283); fl = aw * 16 + 2 * o.fbm(.8, 2); o.h += .035 * abs(np.sin(fl * 3.1416 / 2)) ** .7 * sm(.2, .8, b)
    o.h += .07 * (o.fbm(1.1, 5, ridge=True) - .6) * (1.1 - .6 * b) + .02 * (o.fbm(8, 4) - .5); o.tone += .35 * (o.fbm(.9, 4) - .5) + .22 * sm(.5, 1, b); o.cracks(1.0, .08, .022, .5); o.cracks(.35, .025, .011, .35); o.pits(.22, .03, .3); o.crust(.17, .05, .34); o.scars(9, .06, (1, 2.6)); o.kind = np.maximum(o.kind * (1 - sm(.5, .9, b)), .75 * sm(.62, .95, b + .15 * (o.noise(1.5) - .5))); o.finish(12, 12)
def jaw_in(at):
    o = Sheet(at, 1024, 512, 7.4, 6.4, 17, False); b = o.s / o.ls; a = o.t / o.lt * 2 - 1; ph = o.s * 2.1 + .9 * a ** 2 + .35 * (o.fbm(.8, 3) - .5) * 2; o.h += .15 * abs(np.sin(ph * 3.1416)) ** .5 * sm(1, .8, abs(a)) + .16 * G(a, .05) * -1; v = o.fbm(1.2, 3, ridge=True); o.h += .05 * sm(.82, .98, v); o.tone += .25 * sm(.8, .98, v); _, d, i = o.cells(.16); o.h += .035 * sm(.09, .02, d); o.h += .02 * (o.fbm(9, 4) - .5); o.tone += .4 * (o.fbm(1, 4) - .5); o.kind += 1; o.finish(12, 12, .4)
ring((0, 0), 3); ring((0, 512), 4); flesh((0, 1024)); skull((1024, 1024)); jaw_out((0, 1536)); jaw_in((1024, 1536))
os.makedirs(OUT, exist_ok=True); pic = lambda a, f, q, s=0: Image.fromarray((a * 255).round().clip(0, 255).astype(np.uint8)).save(f'{OUT}/{f}', quality=q, subsampling=s); pic(NRM * .5 + .5, 'worm_n.jpg', 90); pic(MAT, 'worm_m.jpg', 86, 0)
with open(f'{OUT}/worm.bin', 'wb') as f:
    for c, r, g in GRID: f.write(np.array([c, r], np.float32).tobytes() + g.tobytes())
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)}, 'KB', round(time.time() - T0, 1), 's')
if len(sys.argv) > 1: # a quick look: lit from the side
    l = np.array([-.5, -.55, .67]); sh = np.clip((NRM * l).sum(-1), 0, 1)[..., None] * MAT[..., :1] * (.35 + .9 * MAT[..., 1:2]); c = np.where(MAT[..., 2:] > .9, [.62, .3, .24], np.where(MAT[..., 2:] > .6, [.75, .68, .55], [.62, .5, .36])); Image.fromarray((np.clip(sh * c * 1.5, 0, 1) ** .6 * 255).astype(np.uint8)).save(sys.argv[1] + '/worm.jpg', quality=92)
