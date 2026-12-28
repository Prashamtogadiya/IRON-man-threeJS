"""Painting helpers for the mission craft: noise, soft-edged shapes, rust and dirt, heights to normals. Pictures are float arrays, row 0 at the top (v = 0)."""
import numpy as np
from PIL import Image


def noise(h, w, cells, seed=0, octaves=4, wrap=False):
    """Smooth cloud noise 0..1. cells: (down, across) at the coarsest step."""
    rg = np.random.default_rng(seed); o = np.zeros((h, w), np.float32); s = 0; a = 1.0
    for k in range(octaves):
        c = (max(2, int(cells[0] * 2 ** k)), max(2, int(cells[1] * 2 ** k)))
        if c[0] > h or c[1] > w: c = (min(c[0], h), min(c[1], w))
        g = rg.random((c[0] + (0 if wrap else 1), c[1] + (0 if wrap else 1))).astype(np.float32); g = np.pad(g, ((0, 1), (0, 1)), 'wrap') if wrap else g
        o += a * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC, box=(0, 0, g.shape[1] - 1 + 1e-3, g.shape[0] - 1 + 1e-3))); s += a; a *= 0.55
    return np.clip(o / s, 0, 1)


def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rbox(x, y, hx, hy, r): qx, qy = np.abs(x) - hx + r, np.abs(y) - hy + r; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def ink(d, px): return np.clip(0.5 - d / px, 0, 1)  # inside of a distance field, one texel soft
def line(d, w, px): return np.clip((w - np.abs(d)) / px + 0.5, 0, 1) * min(1.0, 2 * w / px + 0.25)
def mix(a, b, k): k = np.asarray(k, np.float32); return a + (np.asarray(b, np.float32) - a) * (k[..., None] if a.ndim == 3 else k)


def streaks(mask, length, seed=1, up=False, keep=0.0):
    """Runs of dirt below everything in mask (down the picture)."""
    h, w = mask.shape; m = mask * (0.35 + 0.65 * noise(1, w, (2, w // 5), seed, 3)[0:1]); m = m[::-1] if up else m; o = np.zeros_like(m); run = np.zeros(w, np.float32); d = np.exp(-1.0 / (length * (0.4 + 1.2 * noise(1, w, (2, w // 9), seed + 7, 2)[0])))
    for y in range(h): run = np.maximum(run * d, m[y]); o[y] = run
    return (o[::-1] if up else o)


def normals(height, mu, mv, strength=1.0):
    """height in metres; mu, mv: metres per texel across and down."""
    gx = np.gradient(height, axis=1) / mu * strength; gy = np.gradient(height, axis=0) / mv * strength; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 0.5 + 0.5


def srgb(c): c = np.clip(c, 0, 1); return np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - 0.055)
def save(path, a, size=None, q=88, colour=False):
    a = srgb(a) if colour else np.clip(a, 0, 1); im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(path, quality=q, method=6); import os; print(os.path.basename(path), im.size, os.path.getsize(path) // 1024, 'KB')
def hexc(h): c = np.array([(h >> 16 & 255), (h >> 8 & 255), h & 255]) / 255; return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
