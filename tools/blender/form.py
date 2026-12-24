"""The body under the armour: a real one, measured by human.py, fitted to the game's skeleton. Metres; y up, z front, x to the wearer's left.
Each function tells how far a point is from the skin (negative inside). Torso parts use body space, limbs their own joint."""
import os
import numpy as np
Z = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'body.npz')); D = {k: Z[k].astype(float) for k in Z.files}
def soft(R, n):
    for _ in range(n): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4; P = np.pad(R, ((1, 1), (0, 0)), mode='edge'); R = (P[:-2] + 2 * R + P[2:]) / 4
    return R
def table(name, k=.45):
    """Radius by height and angle, and its slope both ways, read through a smooth cubic spline. k: how much stronger than life the muscles are."""
    R = D[name]; R = R + k * (soft(R, 2) - soft(R, 40)); y = D[name + '_y']; y0, dy = y[0], (y[-1] - y[0]) / (len(y) - 1); n, m = R.shape
    w = lambda t: ((1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6); g = lambda t: (-(1 - t) ** 2 / 2, (9 * t ** 2 - 12 * t) / 6, (-9 * t ** 2 + 6 * t + 3) / 6, t ** 2 / 2)
    def read(h, a):
        i = np.clip((h - y0) / dy, 0, n - 1.001); j = a / (2 * np.pi) * m; i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int); wi, wj, gi, gj = w(i - i0), w(j - j0), g(i - i0), g(j - j0); s = sh = sa = 0
        for p in range(4):
            r = np.clip(i0 + p - 1, 0, n - 1)
            for q in range(4): v = R[r, (j0 + q - 1) % m]; s = s + wi[p] * wj[q] * v; sh = sh + gi[p] * wj[q] * v; sa = sa + wi[p] * gj[q] * v
        return s, sh / dy, sa * m / (2 * np.pi)
    return read
def away(x, z, tab, h, stretch, wide):
    """Distance to the skin: the gap along the ray from the bone, corrected for how steep the skin is there."""
    r = np.hypot(x, z); R, Rh, Ra = tab(h, np.arctan2(x, z)); return (r - wide * R) / np.sqrt(1 + (wide * Rh * stretch) ** 2 + (wide * Ra / np.maximum(r, .02)) ** 2)
T, ARM, FORE, THIGH, SHIN = (table(n) for n in ('torso', 'arm', 'fore', 'thigh', 'shin'))
HIP, SHOULDER = -.01, .535 # heights of these joints in the game; the body is stretched to fit
WIDE = 1.10 # a tall, strong person
def torso(p): k = .48 / (SHOULDER - HIP); h = (p[..., 1] - HIP) * k + .845; return away(p[..., 0], p[..., 2] - WIDE * (.012 + .012 * np.clip((h - 1.36) / .08, 0, 1)), T, h, k, WIDE)
def limb(tab, L, wide, off, k=lambda t: 1):
    """off(t): where the middle of the limb lies beside the bone, t = 0 at the upper joint, 1 at the lower one. k(t): extra girth."""
    def f(p): t = -p[..., 1] / L; ox, oz = off(np.clip(t, 0, 1)); return away(p[..., 0] - ox, p[..., 2] - oz, tab, t, 1 / L, wide * k(t))
    return f
arm, fore = limb(ARM, .30, 1.13, lambda t: (.004, -.010)), limb(FORE, .275, 1.14, lambda t: (.011 * t, -.004))
thigh, shin = limb(THIGH, .45, 1.05, lambda t: (.018, 0)), limb(SHIN, .44, 1.13, lambda t: (.018 * (1 - t), 0), lambda t: 1 + .07 * np.exp(-((t - .33) / .17) ** 2) - .05 * np.exp(-((t - .8) / .16) ** 2)) # a fuller calf over a slimmer ankle
