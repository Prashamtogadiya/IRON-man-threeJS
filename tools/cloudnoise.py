"""Bakes the noise that clouds are shaped from: 64 x 64 x 64, repeating. R: soft billows, G: small round puffs. Run with any Python that has numpy."""
import sys
import numpy as np

N = 64
rng = np.random.default_rng(11)
ax = np.arange(N) / N
Z, Y, X = np.meshgrid(ax, ax, ax, indexing='ij')


def worley(f):
    """1 in the middle of a cell, 0 between cells."""
    pts = rng.random((f, f, f, 3))
    p = np.stack([Z, Y, X], -1) * f
    i = np.floor(p).astype(int)
    best = np.full(X.shape, 9.0)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + np.array([a, b, c])
                q = pts[j[..., 0] % f, j[..., 1] % f, j[..., 2] % f] + j
                best = np.minimum(best, ((q - p) ** 2).sum(-1))
    return 1 - np.clip(np.sqrt(best), 0, 1)


def perlin(f):
    g = rng.normal(size=(f, f, f, 3))
    g /= np.linalg.norm(g, axis=-1, keepdims=True)
    p = np.stack([Z, Y, X], -1) * f
    i = np.floor(p).astype(int)
    t = p - i
    s = t * t * t * (t * (t * 6 - 15) + 10)
    out = np.zeros(X.shape)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                o = np.array([a, b, c])
                j = (i + o) % f
                d = (g[j[..., 0], j[..., 1], j[..., 2]] * (t - o)).sum(-1)
                w = np.where(o, s, 1 - s).prod(-1)
                out += d * w
    return out


def spread(v):
    """Same spread every time: the middle of the values at .5, nearly all of them between 0 and 1."""
    lo, hi = np.percentile(v, [0.5, 99.5])
    return np.clip((v - lo) / (hi - lo), 0, 1)


p = spread(perlin(4) + perlin(8) * 0.5 + perlin(16) * 0.25)
w = worley(4) * 0.625 + worley(8) * 0.25 + worley(16) * 0.125
soft = spread((p - (w - 1)) / (1 - (w - 1)) + w * 0.55)
puffs = spread(worley(6) * 0.55 + worley(12) * 0.3 + worley(24) * 0.15)
np.stack([soft, puffs], -1).__mul__(255).round().astype(np.uint8).tofile(sys.argv[1])
print(soft.mean(), soft.std(), puffs.mean(), puffs.std())
