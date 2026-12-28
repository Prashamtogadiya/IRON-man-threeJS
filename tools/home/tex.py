"""Packs the surface pictures of the tower, the hall and the carrier into public/assets/home (t<layer>_c.jpg: colour x contact shade, t<layer>_n.jpg: normal xy, roughness).
Run: python tools/home/tex.py <folder with the Poly Haven 1k downloads: <name>/diff.jpg, nor_gl.jpg, arm.jpg>
Layers 5, 6, 7 and 9 (hull plates, metal cassettes, flight deck, satin metal) are drawn here from scratch."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
SRC, N = sys.argv[1], 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'home')
rng = np.random.default_rng(7)
def save(i, col, nx, ny, rough, q=88):
    Image.fromarray(np.clip(col * 255, 0, 255).astype(np.uint8)).save(f'{OUT}/t{i}_c.jpg', quality=q - 4, subsampling=0 if q > 86 else 2)
    Image.fromarray(np.clip(np.stack([nx * .5 + .5, ny * .5 + .5, rough], -1) * 255, 0, 255).astype(np.uint8)).save(f'{OUT}/t{i}_n.jpg', quality=q, subsampling=0)
def scan(i, name, rough=(0, 1), bump=1., ao=1., q=88):
    r = lambda f: np.asarray(Image.open(f'{SRC}/{name}/{f}.jpg').convert('RGB').resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
    c, n, a = r('diff'), r('nor_gl') * 2 - 1, r('arm'); c = c * (1 - ao + ao * a[..., :1]); save(i, c, n[..., 0] * bump, n[..., 1] * bump, rough[0] + a[..., 1] * rough[1], q)
def blur(a, s):  # wraps round, so the tile has no seam
    k = np.fft.fftfreq(N)[:, None] ** 2 + np.fft.fftfreq(N)[None] ** 2; return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi ** 2 * k * s * s))).astype(np.float32)
def blur2(a, sx, sy): k = (np.fft.fftfreq(N)[:, None] * sy) ** 2 + (np.fft.fftfreq(N)[None] * sx) ** 2; return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi ** 2 * k))).astype(np.float32)
def noise(sx, sy=None): a = blur2(rng.standard_normal((N, N)), sx, sy or sx); return (a - a.mean()) / a.std()
def cloud(): return sum(noise(s) * w for s, w in ((90, .5), (34, .3), (12, .2), (4, .1)))
def slope(h, m): return -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / m / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / m / 2  # h in metres over a tile m wide; row 0 is the top
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N
def dist(a, p): d = np.abs((a - p + .5) % 1 - .5); return d

def hull():  # 8 x 8 m: four strakes of welded plate, pulled in a little between the frames
    M = 8.; h = np.zeros((N, N), np.float32); seam = np.zeros((N, N), np.float32); tone = np.zeros((N, N), np.float32); rough = np.full((N, N), .46, np.float32)
    px = 1 / N
    for r in range(4):
        band = (Y >= r / 4) & (Y < (r + 1) / 4); off = [.12, .47, .28, .71][r]
        for k in range(2):
            x0 = (off + k * .5) % 1; inside = band & (((X - x0) % 1) < .5); tone[inside] += rng.normal(0, .035); rough[inside] += rng.normal(0, .025)
            seam = np.maximum(seam, band * np.exp(-(dist(X, x0) * M / .012) ** 2))
        seam = np.maximum(seam, np.exp(-(dist(Y, r / 4) * M / .012) ** 2))
    fx, fy = (X * 10) % 1, (Y * 12) % 1; cell = rng.uniform(.25, 1, (12, 10)); A = blur(np.kron(cell, np.ones((86, 103)))[:N, :N], 6); h -= .0052 * A * (np.sin(fx * np.pi) * np.sin(fy * np.pi)) ** .8
    h += .0035 * seam * (1 + .25 * noise(1.2)); h += .0005 * noise(40)
    for _ in range(5):  # bolted covers
        cx, cy, w, t = rng.uniform(0, 1), (rng.integers(0, 4) + .5) / 4, rng.uniform(.25, .45) / M, rng.uniform(.2, .32) / M; dx, dy = dist(X, cx), dist(Y, cy); e = np.minimum(w - dx, t - dy) * M; h += .006 * np.clip(e / .008 + .5, 0, 1)
        for bx in (-1, -.33, .33, 1):
            for by in (-1, 1): d = np.hypot(dist(X, cx + bx * (w - .03 / M)), dist(Y, cy + by * (t - .03 / M))) * M; h += .004 * np.clip(1 - d / .012, 0, 1) ** .5
    run = np.zeros((N, N), np.float32)
    for _ in range(46):  # water marks below seams and covers
        x, y, l, w = rng.uniform(0, 1), rng.choice([0, .25, .5, .75]) + (rng.uniform(0, .25) if rng.random() < .4 else 0), rng.uniform(.06, .3), rng.uniform(.002, .009); d = (Y - y) % 1; run = np.maximum(run, rng.uniform(.3, 1) * np.exp(-(dist(X, x + .003 * np.sin(d * 40)) / w) ** 2) * np.clip(1 - d / l, 0, 1) ** 1.3 * (d > 0))
    rust = np.clip(noise(3) * .6 + noise(14) * .8 - 2.1 + seam * 1.1, 0, 1); dirt = cloud(); g = .62 + tone + .035 * dirt - .16 * run - .10 * seam
    col = np.stack([g, g * 1.0, g * 1.0], -1); col = col * (1 - rust[..., None]) + np.array([.33, .19, .11]) * rust[..., None]
    nx, ny = slope(h, M); save(5, col, nx * 1.6, ny * 1.6, rough + .05 * dirt * .5 + .14 * run + .35 * rust + .05 * noise(2) * .3)
def cassette():  # 4 x 4 m: satin metal panels, one metre by two, with open joints
    M = 4.; h = np.zeros((N, N), np.float32); tone = np.zeros((N, N), np.float32); gap = np.zeros((N, N), np.float32)
    for j in range(4):
        for i in range(2):
            x0 = i / 2 + (.25 if j % 2 else 0); m = (((X - x0) % 1) < .5) & (Y >= j / 4) & (Y < (j + 1) / 4); u, v = ((X - x0) % 1) * M, (Y - j / 4) * M; e = np.minimum(np.minimum(u, 2 - u), np.minimum(v, 1 - v)); h += m * (-.012 * np.clip(1 - e / .009, 0, 1) + .0012 * np.clip(1 - e / .05, 0, 1) * 0 + (u - 1) * rng.normal(0, .0012) + (v - .5) * rng.normal(0, .0016)); tone[m] = rng.normal(0, .022); gap = np.maximum(gap, m * np.clip(1 - e / .007, 0, 1))
    br = noise(30, .7) * .5 + noise(9, .6) * .5; g = .66 + tone + .012 * br + .012 * cloud() - .5 * gap; nx, ny = slope(h, M); save(6, np.stack([g] * 3, -1), nx, ny + br * .012, .36 + .03 * br + tone + .3 * gap)
def deck():  # 8 x 8 m of flight deck: grit, tyre marks, cups for the lashing chains
    M = 8.; grit = noise(1.1) * .7 + noise(2.2) * .5; h = .0011 * grit; joint = np.maximum(np.exp(-(dist(X, .5) * M / .012) ** 2), np.exp(-(dist(Y, .5) * M / .012) ** 2)); h -= .004 * joint; g = .5 + .03 * grit + .06 * cloud() - .18 * joint; rough = .84 - .04 * grit
    for i in range(4):
        for j in range(4):
            d = np.hypot(dist(X, (i + .5) / 4), dist(Y, (j + .5) / 4)) * M; h -= .03 * np.clip(1 - (d / .062) ** 4, 0, 1); rimm = np.clip(1 - np.abs(d - .075) / .013, 0, 1); h += .003 * rimm; g = g * (1 - .75 * (d < .062)); g += .1 * rimm; rough -= .3 * rimm; bar = (np.minimum(np.abs((X - (i + .5) / 4) * M + (Y - (j + .5) / 4) * M), np.abs((X - (i + .5) / 4) * M - (Y - (j + .5) / 4) * M)) < .011) & (d < .06); g[bar] = .42; h[bar] = 0
    for _ in range(26): x, y, l, w = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(.15, .5), rng.uniform(.008, .016); d = (Y - y) % 1; g -= rng.uniform(.03, .13) * np.exp(-(dist(X, x + .02 * np.sin(d * 3 + x * 9)) / w) ** 4) * np.clip(1 - np.abs(d / l - 1), 0, 1) ** .6 * (d < 2 * l)
    for _ in range(9): d = np.hypot(dist(X, rng.uniform(0, 1)), dist(Y, rng.uniform(0, 1))) * M / rng.uniform(.15, .6) + .25 * noise(12); s = np.clip(1.2 - d, 0, 1); g -= .1 * s; rough -= .22 * s
    nx, ny = slope(h, M); save(7, np.stack([g, g, g * 1.01], -1), np.clip(nx, -.8, .8), np.clip(ny, -.8, .8), rough)
def satin():  # 1 x 1 m of brushed metal
    br = noise(70, .6) * .5 + noise(22, .5) * .5; g = .7 + .02 * br + .012 * noise(60); save(9, np.stack([g] * 3, -1), noise(3) * .004, br * .02, .3 + .035 * br + .03 * noise(50))
scan(0, 'american_walnut_veneer', (.02, .82), 1.3); scan(1, 'marble_01', (-.12, .8), 1.); scan(2, 'brown_leather', (0, .9), 1.); scan(3, 'caban', (.1, .9), 1.4, q=84); scan(4, 'metal_plate', (-.05, .75), 1., .6); scan(8, 'herringbone_parquet', (0, .9), 1.2)
hull(); cassette(); deck(); satin(); print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6, 'MB')
