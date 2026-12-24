"""Fills a grid with the distance to a monster's skin. Only the blocks the skin passes through are worked out finely."""
import numpy as np
from clay import F
B = 16
_made = {}
def clay(name):
    if name not in _made: import species; _made[name] = species.make(name)
    return _made[name]
def _block(a):
    name, lo, h, cells = a; C = clay(name)[0]; g = np.arange(B + 1) * h; q = np.stack(np.meshgrid(g, g, g, indexing='ij'), -1).reshape(-1, 3).astype(F); out = []
    for c in cells: d = C.field(q + lo + F(c) * B * h, False)[0]; out.append((c, d.reshape(B + 1, B + 1, B + 1)))
    return out
def _coarse(a):
    name, lo, h, cells = a; C = clay(name)[0]; g = (np.arange(4) + .5) * (B * h / 4); q = np.stack(np.meshgrid(g, g, g, indexing='ij'), -1).reshape(-1, 3).astype(F); out = []
    for c in cells: d = C.field(q + lo + F(c) * B * h, False)[0]; out.append((c, float(np.abs(d).min()) < B * h / 8 * 1.9 + .12 * C.u, float(d.mean())))
    return out
def fill(name, h, ex, sym=True):
    C, (lo, hi) = clay(name)[:2]; lo, hi = np.array(lo, F), np.array(hi, F); n = np.ceil((hi - lo) / (B * h)).astype(int); D = np.empty(n * B + 1, F); all_ = [tuple(c) for c in np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)]; cut = lambda L, k: [L[i:i + k] for i in range(0, len(L), k)]; near = []
    for o in ex.map(_coarse, [(name, lo, h, c) for c in cut(all_, 24)]):
        for c, yes, mean in o:
            i, j, k = (np.array(c) * B)
            if yes: near.append(c)
            else: D[i:i + B + 1, j:j + B + 1, k:k + B + 1] = np.clip(mean, -.5, .5)
    done = []
    for o in ex.map(_block, [(name, lo, h, c) for c in cut(near, 8)]): done += o
    for c, d in done: i, j, k = (np.array(c) * B); D[i:i + B + 1, j:j + B + 1, k:k + B + 1] = d
    return D, lo
