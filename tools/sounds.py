"""Mixes the game's weapon, missile, impact and world sounds out of studio recordings and packs them into one file.

  python tools/sounds.py <folder with the recordings> [folder with python packages]      -> public/assets/snd/pack.bin + pack.json

Needs numpy, scipy and soundfile. The recordings come from the Sonniss GDC Game Audio Bundles 2016-2020 (free for games, no credit
needed, but they must not be passed on as loose sound files, which is why the game ships them mixed and packed). tools/sounds.tsv says
which recording each short name stands for.

Every sound is a stack of layers: a sharp start, a heavy body, a low end and whatever falls down afterwards, in several versions,
so nothing repeats exactly.
"""
import sys, os, io, json
if len(sys.argv) > 2: sys.path[:0] = sys.argv[2].split(';')
import numpy as np, soundfile as sf
from scipy import signal
RAW, SR, OUT = sys.argv[1], 44100, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'snd')
cache = {}


def raw(k):
    if k not in cache:
        f = os.path.join(RAW, k + '.wav'); n = min(sf.info(f).frames, int(sf.info(f).samplerate * 48)); a, sr = sf.read(f, dtype='float32', always_2d=True, frames=n)
        if a.shape[1] == 1: a = np.repeat(a, 2, 1)
        if sr != SR: g = np.gcd(sr, SR); a = signal.resample_poly(a, SR // g, sr // g, axis=0).astype('float32')
        cache[k] = a[:, :2]
    return cache[k]


def filt(a, kind, f, order=2): return signal.sosfilt(signal.butter(order, min(f, SR * 0.49), kind, fs=SR, output='sos'), a, axis=0).astype('float32')


def loud(a, w=0.03): m = (a * a).mean(1); n = max(1, int(SR * w)); return float(np.sqrt(max(1e-9, np.convolve(m, np.ones(n) / n, 'same').max())))


def L(k, a, b, g=1.0, r=1.0, at=0.0, hp=0, lp=0, fi=0.002, fo=0.0, rev=False):
    """One layer: seconds a to b of a recording, g loudness, r speed (and pitch), at seconds later, hp/lp filters, fades, rev backwards."""
    x = raw(k)[int(a * SR):int(b * SR)]; x = x[::-1] if rev else x
    if r != 1: n = int(len(x) / r); t = np.arange(n) * r; i = np.minimum(t.astype(int), len(x) - 2); f = (t - i)[:, None].astype('float32'); x = x[i] * (1 - f) + x[i + 1] * f
    x = x.copy()
    if hp: x = filt(x, 'highpass', hp)
    if lp: x = filt(x, 'lowpass', lp)
    x *= 0.25 / loud(x) * g; n, o = max(2, int(fi * SR)), max(2, int((fo or min(0.25, 0.35 * len(x) / SR)) * SR)); n, o = min(n, len(x)), min(o, len(x)); x[:n] *= np.linspace(0, 1, n, dtype='float32')[:, None]; x[-o:] *= (np.linspace(1, 0, o, dtype='float32') ** 1.7)[:, None]
    return int(at * SR), x


def mix(layers, sec=None, push=1.6, stereo=False, fade=0.0):
    n = max(a + len(x) for a, x in layers); o = np.zeros((n, 2), 'float32')
    for a, x in layers: o[a:a + len(x)] += x
    if sec: o = o[:int(sec * SR)]
    o = filt(o, 'highpass', 24); k = int((fade or 0.06) * SR); k = min(k, len(o)); o[-k:] *= (np.linspace(1, 0, k, dtype='float32') ** 1.6)[:, None]
    o = o / (np.abs(o).max() or 1) * push; o = np.tanh(o); o *= 0.94 / np.abs(o).max()  # gentle saturation: denser, never clipped
    keep = np.nonzero(np.abs(o).max(1) > 0.0012)[0]; o = o[max(0, keep[0] - 40):keep[-1] + 1]
    return o if stereo else o.mean(1, keepdims=True) * 1.15


def loop(layers, sec, x=0.6, push=1.1, stereo=True):
    """The end is folded over the start, so the join cannot be heard."""
    n, k = int(sec * SR), int(x * SR); o = np.zeros((n + k, 2), 'float32')
    for a, s in layers: s = s[:n + k - a]; o[a:a + len(s)] += s
    f = np.sqrt(np.linspace(0, 1, k, dtype='float32'))[:, None]; h = o[:n].copy(); h[:k] = o[:k] * f + o[n:n + k] * f[::-1]; h = np.tanh(h / np.abs(h).max() * push); h *= 0.8 / np.abs(h).max()
    return h if stereo else h.mean(1, keepdims=True)


D = dict  # shorter
B = {
    # --- missiles
    'rack': [mix([L('rack1', .12, .75, .8, r, hp=250), L('rack13', *c, 1, .9, at=.02), L('rack5', .02, .5, .7, r, at=.08), L('hit12', 0, .2, .5, .8, at=t, lp=700)], .8) for r, c, t in [(1.25, (.33, .55), .3), (1.05, (.52, .75), .36), (1.45, (.08, .3), .26), (1.15, (.72, .95), .33)]],
    'rackoff': [mix([L('rack8', .3, .8, .7, 1.2, hp=250), L('rack0', .44, .8, 1, r, at=.24), L('hit12', 0, .2, .7, .9, at=.26, lp=600)], .7) for r in (1, .8)],
    'eject': [mix([L('launch10', .0, .26, .9, r, hp=350), L('hit12', 0, .2, .9, q), L('rack0', .46, .62, .5, 1.3), L('hit4', .09, .3, .3, r)], .42) for r, q in [(1.25, .85), (1.05, .72), (1.45, .95), (1.15, .8)]],
    'ignite': [mix([L('launch4', 0, .55, .75, r), L('launch1', .12, 1.9, 1, r), L(w, a, b, .7, r, hp=300, fi=.05), L('lowend0', 0, .6, .8, .9), L('near1', 0, .3, .35, 1.4, hp=1500)], 1.7, 2, fade=.7) for r, w, a, b in [(1.1, 'turb5', .45, 1.7), (.95, 'turb6', 1.9, 3.6), (1.25, 'turb5', .5, 1.6), (1.02, 'turb6', 5, 6.6), (1.16, 'jet3', .02, 1.4)]],
    'heavy': [mix([L('launch2', 0, 2.6, .9, r), L('launch1', .1, 2.6, .9, .74), L('turb6', 5, 7, .7, .8, at=.05, fi=.05), L('lowend0', 0, .9, 1, .7), L('near1', 0, .5, .5, 1.1, hp=900)], 2.8, 2.2, True, 1.1) for r in (1, .88)],
    'flight': [loop([L('near14', 2, 6, 1, 1.2, fi=.001, fo=.001), L('jet0', 21, 25, .55, 1.1, hp=500, fi=.001, fo=.001), L('turb3', 3, 7, .5, 1, hp=1200, fi=.001, fo=.001)], 2.4, .6, 1.4, False)],
    'flyby': [mix([L('fly0', 1.5, 4.3, 1, 1.9, fi=.2), L('fly2', 0, .5, .5, .8, at=.55, hp=600)], 1.5, fade=.5), mix([L('fly1', .45, 2.6, 1, 1.35, fi=.12), L('fly3', 0, .55, .5, .7, at=.05)], 1.4, fade=.5), mix([L('fly10', .62, 2.4, 1, 1.15, fi=.1), L('fly2', 0, .5, .8, .6, at=.0)], 1.4, fade=.4), mix([L('by3', .8, 3.6, 1, 1.7, fi=.2), L('fly3', 0, .55, .7, .6, at=.4)], 1.6, fade=.6), mix([L('by2', 2.18, 4.4, 1, 1.4, fi=.12), L('fly10', .7, 1.8, .5, 1, fi=.1)], 1.5, fade=.5)],
    # --- explosions
    'boom': [mix([L(c, ca, ca + .28, .8, 1.15, hp=1100), L(b, ba, bb, 1, r, fo=.9), L(w, 0, .9, .85, .8), L(t, ta, tb, tg, 1, at=.32, hp=300, fi=.2)], 3.1, 2.4, True, 1.2) for c, ca, b, ba, bb, r, w, t, ta, tb, tg in [
        ('near1', .0, 'near0', 0, 3.2, 1, 'lowend0', 'rock0', .4, 2.3, .4), ('near4', 0, 'near3', .02, 3, .94, 'lowend3', 'scrap0', .2, 2.6, .3), ('near2', .05, 'near4', 0, 3.4, 1, 'lowend0', 'rock2', .8, 3.6, .35),
        ('near8', .02, 'near9', .02, 4, 1.1, 'lowend3', 'rock5', .3, 2, .35), ('near0', 0, 'near2', .05, 2.6, .9, 'lowend0', 'scrap1', .3, 2.4, .3), ('near4', 0, 'near6', .02, 4, 1.15, 'lowend3', 'rock4', .5, 2.6, .32)]],
    'pop': [mix([L(a, x, x + 1.3, 1, r, fo=.6), L('lowend0', 0, .4, .55, 1.2), L(t, .2, 1.2, .3, 1.2, at=.15, hp=500, fi=.1)], 1.25, 2.2, fade=.5) for a, x, r, t in [('near1', 0, 1.2, 'rock0'), ('near2', .05, 1.3, 'scrap1'), ('near4', 0, 1.35, 'rock5'), ('near3', .02, 1.25, 'scrap0'), ('near0', 0, 1.4, 'rock4')]],
    'huge': [mix([L('near4', 0, .4, .8, 1, hp=1000), L(a, x, y, 1, r, fo=2), L(b, 0, 4.5, .8, q, fo=2), L('lowend2', 1.35, 2.3, .8, .8, at=.03), L('rock1', .3, 4, .4, .9, at=.5, fi=.3), L('scrap0', 0, 3, .3, .8, at=.7, fi=.3)], 5, 2.6, True, 2) for a, x, y, r, b, q in [('near6', .02, 6, .95, 'near7', .9), ('near12', .1, 5.5, .85, 'near9', .8), ('near13', .5, 7, 1.1, 'near6', .8)]],
    'far': [mix([L(a, 0, 5.5, 1, r, lp=2600, fo=2), L('far0', 0, 3.2, .5, b)], 4.6, 1.8, True, 1.8) for a, r, b in [('far1', 1, 1), ('far2', .9, 1.1), ('far3', 1, .9), ('far4', 1.05, 1), ('far5', .9, .85)]],
    # --- hand blasts, beam, powers
    'pulse': [mix([L(a, x, y, 1, r), L('hit12', 0, .22, .75, q, lp=900), L(b, bx, by, .55, s, hp=500), L('lowend0', 0, .3, .5, 1.5)], .62, 1.9, fade=.3) for a, x, y, r, q, b, bx, by, s in [
        ('pulse0', .26, 1.2, 1, .8, 'pulse6', .02, .6, 1.1), ('pulse1', .26, 1.1, .92, .9, 'pulse5', .06, .6, 1.2), ('pulse3', .05, .9, 1, .75, 'pulse9', .02, .6, 1.1), ('pulse2', .07, .9, .9, .85, 'pulse6', .02, .6, .95), ('pulse0', .26, 1.2, 1.12, .7, 'pulse5', .06, .7, 1), ('pulse6', .02, .8, .9, .8, 'pulse3', .05, .8, 1.1)]],
    'pulsebig': [mix([L(a, x, y, 1, r), L('near1', 0, .7, .7, 1.2), L('lowend0', 0, .6, .9, 1)], 1.2, 2.1, fade=.5) for a, x, y, r in [('pulse4', 0, 1.1, .85), ('pulse10', .36, 1.5, .9), ('pulse12', 1.05, 2.4, 1)]],
    'charge': [mix([L('charge4', .1, 1.19, 1, 1, fi=.2, fo=.02), L('charge1', .65, 1.78, .7, 1, fi=.1, fo=.02)], 1.15, 1.4, fade=.02), mix([L('charge1', .4, 1.78, 1, 1.15, fi=.15, fo=.02), L('charge4', 0, 1.19, .6, .9, fi=.2, fo=.02)], 1.2, 1.4, fade=.02)],
    'whine': [mix([L('charge4', .55, 1.19, 1, r, fi=.04, fo=.02), L('pulse12', .5, 1.05, .5, r * 1.1, fi=.05, fo=.03)], .42, 1.2, fade=.03) for r in (1.5, 1.7, 1.35)],
    'beamon': [mix([L('pulse12', 1.0, 2.5, 1, 1), L('charge2', 0, .9, .5, .8), L('lowend0', 0, .7, .8, 1), L('elec6', 0, 1, .5, 1, hp=900)], 1.3, 1.9, fade=.6), mix([L('pulse10', .36, 1.6, 1, .8), L('elec4', 0, 1.1, .6, 1.1, hp=700), L('lowend0', 0, .7, .8, .9)], 1.3, 1.9, fade=.6)],
    'beam': [loop([L('beam0', 4, 9, 1, 1, fi=.001, fo=.001), L('beam6', 1, 6, .55, 1, hp=900, fi=.001, fo=.001), L('beam2', 2, 7, .7, 1, fi=.001, fo=.001), L('turb3', 3, 8, .35, 1.3, hp=1600, fi=.001, fo=.001)], 3, .7, 1.5)],
    'beamoff': [mix([L('turb2', 4.2, 6.2, .8, 1.5, fi=.02), L('shield0', 14.1, 15, .6, 1), L('elec7', .1, .9, .4, 1.1, hp=900)], .95, 1.4, fade=.5)],
    'arc': [mix([L(a, x, x + 1.7, 1, r), L('thunder0', .62, 2.2, .85, q), L('lowend0', 0, .6, .7, .9), L('elec3', y, y + .7, .6, 1, hp=900)], 1.9, 2.2, True, .9) for a, x, r, q, y in [('elec4', .02, 1, 1.2, 2), ('elec6', .06, .95, 1.4, 5.1), ('elec5', 0, 1.05, 1.1, 9.3), ('elec7', 0, .9, 1.3, 12)]],
    'zap': [mix([L('elec1', x, x + .4, 1, r, hp=400), L('elec3', y, y + .3, .7, 1, hp=700), L('hit11', 0, .2, .3, 1.3)], .4, 1.7, fade=.18) for x, r, y in [(1, 1, 1), (2.6, 1.15, 3.1), (4.3, .9, 6), (6.1, 1.05, 8), (3.4, 1.2, 10.4)]],
    'thunder': [mix([L('thunder0', .55, 8, 1, 1, fo=3)], 7, 2.2, True, 2.5), mix([L('thunder1', 1.9, 7.5, 1, .9, fo=2), L('thunder0', 5, 9, .5, .8, at=.6, fi=.4)], 6.5, 2.4, True, 2.5), mix([L('thunder0', .55, 5, 1, .82, fo=2), L('thunder1', 1.95, 5, .8, 1.05)], 6, 2.4, True, 2.2)],
    'rumble': [mix([L('thunder2', .9, 10, 1, 1, fo=3)], 8, 1.7, True, 3), mix([L('thunder2', .9, 9, 1, .8, fo=3)], 9, 1.7, True, 3), mix([L('bed0', 3, 12, 1, .8, lp=900, fi=1, fo=4)], 9, 1.6, True, 3.5)],
    'shield': [mix([L('shield1', 0, 1, .8, .9), L('beam5', .2, 1.7, 1, 1.2, fi=.03), L('lowend0', 0, .5, .6, 1.2)], 1.3, 1.6, fade=.5), mix([L('shield1', 0, 1, .8, 1.05), L('beam5', .5, 2.2, 1, 1.3, fi=.03), L('lowend0', 0, .5, .6, 1.1)], 1.3, 1.6, fade=.5)],
    'block': [mix([L('hit3', .52, 1.5, .9, r), L('shield1', 0, .8, .8, 1.3), L('hit12', 0, .2, .7, .9), L(p, x, x + .5, .5, 1.1)], .9, 1.9, fade=.4) for r, p, x in [(1, 'plate2', .15), (.86, 'plate0', .1), (1.14, 'plate3', .12), (.95, 'hit4', .08)]],
    'parry': [mix([L('sword0', .02, 1.8, .7, 1.1), L('hit3', .52, 1.8, 1, 1.25), L('shield1', 0, 1, .9, 1.2), L('lowend0', 0, .6, .8, 1.1)], 1.5, 1.9, fade=.7), mix([L('sword0', .02, 1.8, .6, .95), L('plate3', .11, .8, 1, 1.1), L('shield1', 0, 1, .9, 1), L('lowend0', 0, .6, .8, 1)], 1.5, 1.9, fade=.7)],
    'well': [mix([L('warp5', 0, 3.1, 1, 1, fi=.05), L('warp6', .8, 4.4, .8, 1, fi=.3), L('thunder2', 1, 4.4, .6, .7, lp=300, fi=.5)], 3.5, 1.7, True, .15)],
    'wellpop': [mix([L('warp0', 0, 3, .9, 1), L('near12', .12, 5, 1, .9), L('lowend2', 1.35, 2.3, .8, .7), L('elec4', 0, 1.3, .4, .7)], 4, 2.3, True, 1.8)],
    'time': [mix([L('warp7', .15, 3, 1, .7), L('warp3', .8, 3.4, .8, .75), L('lowend0', 0, 1, .6, .6)], 2.6, 1.6, True, 1.2)],
    'blink': [mix([L('warp2', 0, .9, 1, 1.3), L('fly12', .1, .8, .6, 1.2)], .7, 1.6, fade=.3), mix([L('warp3', 1.1, 2.2, 1, 1.6), L('fly12', .1, .8, .6, 1.4)], .7, 1.6, fade=.3)],
    'lance': [mix([L('pulse8', 2.1, 4.2, .9, .8), L('near6', .02, 6, 1, .9, fo=2), L('beam0', 5, 7, .6, .8, fi=.01), L('lowend2', 1.35, 2.3, .8, .7), L('thunder0', .62, 4, .5, .9)], 4.6, 2.5, True, 2)],
    # --- fists, armour, ground
    'metal': [mix(l, .9, 1.9, fade=.35) for l in [[L('hit4', .08, .7, 1)], [L('hit3', .52, 1.5, .9, .9), L('plate0', .1, .5, .7)], [L('hit14', .13, .75, 1), L('plate2', .14, .8, .6)], [L('plate2', .15, .9, 1, .9)], [L('plate3', .11, .9, .8, .85), L('hit4', .08, .4, .6, .8)], [L('hit5', 0, 1.1, 1, 1.2), L('plate1', .06, .5, .6)]]],
    'punch': [mix([L(a, x, .5, 1, r), L('hit12', 0, .22, .9, .8), L(p, y, y + .5, .5, 1), L('lowend0', 0, .5, .8, 1.3)], .6, 2.2, fade=.25) for a, x, r, p, y in [('hit10', .02, 1, 'plate0', .1), ('hit11', 0, .9, 'hit4', .08), ('hit10', .02, .88, 'plate2', .14), ('hit11', 0, 1.1, 'plate1', .06), ('hit10', .02, 1.12, 'hit14', .13)]],
    'smash': [mix([L(a, x, x + 1.1, 1, r), L('hit10', 0, .5, .8, .8), L('lowend3', 0, 1.6, .7, 1), L(s, 0, 1.4, .4, 1, at=.04), L('near1', 0, .4, .4, 1)], 1.7, 2.4, True, .8) for a, x, r, s in [('hit6', .6, 1, 'scrap1'), ('hit6', 3.2, .92, 'scrap0'), ('hit7', 3.42, 1, 'scrap1')]],
    'slam': [mix([L(a, 0, 2.6, 1, r), L('near7', 0, 3.4, .9, 1, lp=500), L('lowend0', 0, .9, 1, .75), L('rock6', .45, 3.2, .4, 1, at=.2, fi=.1), L('hit6', .62, 1.4, .6, .8)], 3.2, 2.4, True, 1.3) for a, r in [('rock4', 1), ('rock5', .85), ('rock7', .9)]],
    'swing': [mix(l, .55, 1.3, fade=.2) for l in [[L('fly15', .05, .6, 1, 1.1, fi=.03)], [L('fly16', .1, .7, 1, 1, fi=.03)], [L('fly12', .1, .7, 1, 1.2, fi=.03)], [L('fly16', .1, .7, 1, .8, fi=.03), L('fly15', .05, .5, .5, 1.3)]]],
    'step': [mix([L(k, x, x + .5, 1, r), L('hit12', 0, .15, .35, .9, lp=500), L('rack1', .3, .42, .16, 1.3, at=.05, hp=800)], .42, 1.6, fade=.2) for k, x, r in [('step2', 0, 1), ('step3', .04, 1), ('step0', 1.16, 1.1), ('step0', 3.45, 1), ('step2', 0, .9), ('step3', .04, .9)]],
    'stomp': [mix([L('step0', x, x + 1, 1, r), L('step1', .45, 1.2, .5, .8), L('lowend0', 0, .7, .9, .8), L('rock3', .05, .5, .3, 1)], 1.1, 2, fade=.5) for x, r in [(1.16, .7), (2.3, .62), (4.6, .75)]],
    'servo': [mix([L(k, a, b, 1, r, hp=220, fi=.02)], .5, 1.1, fade=.1) for k, a, b, r in [('rack1', .15, .5, 1.2), ('rack1', .42, .78, 1), ('rack8', .02, .4, 1.2), ('rack8', .36, .78, 1.1), ('rack9', .02, .48, 1.2), ('rack9', .45, .95, 1.4)]],
    'plate': [mix([L('rack13', a, b, 1, r), L(k, x, x + .3, .6, 1.2), L('rack1', .3, .5, .3, 1.5, hp=500)], .35, 1.7, fade=.12) for a, b, r, k, x in [(.08, .24, 1, 'plate4', .12), (.33, .5, 1.1, 'hit4', .08), (.52, .7, 1, 'plate2', .15), (.74, .95, 1.1, 'plate4', .5), (.33, .5, .9, 'rack0', .46), (.52, .7, 1.2, 'hit4', .08)]],
    'boost': [mix([L('turb6', a, a + 2, .9, 1.25, fi=.02), L('launch1', .12, 1.8, .9, r), L('lowend0', 0, .7, .9, .9), L('jet3', .02, 1.6, .6, 1.1, hp=300)], 1.7, 2, True, .8) for a, r in [(1.9, 1), (5, .9), (1.95, 1.15)]],
    'liftoff': [mix([L('launch1', .06, 3, 1, .85), L('turb1', .3, 3, .6, 1.3, fi=.1), L('lowend0', 0, .9, .9, .75), L('rock6', .4, 2, .2, 1)], 2.4, 2, True, 1.2)],
    'thrust': [loop([L('turb3', 4, 9, 1, .85, fi=.001, fo=.001), L('near14', 2, 7, .8, .9, fi=.001, fo=.001), L('jet0', 26, 31, .35, 1, hp=400, fi=.001, fo=.001)], 3.2, .7, 1.4)],
    'turbine': [loop([L('turb1', 11, 16, 1, 1, fi=.001, fo=.001), L('jet0', 26, 31, .5, .9, fi=.001, fo=.001)], 3.2, .8, 1.3)],
    'brake': [mix([L('turb4', .1, 1.2, 1, 1, fi=.03), L('launch10', 1.9, 2.8, .35, 1.1, hp=400, fi=.03)], .95, 1.4, fade=.4), mix([L('turb4', .1, 1.2, 1, 1.2, fi=.03), L('fly12', .1, .9, .5, .9)], .9, 1.4, fade=.4)],
    # --- things that break
    'glass': [mix(l, 1.9, 1.6, True, .7) for l in [[L('glass0', 0, 1.4, 1), L('glass4', 1, 2.7, .4, 1.1, at=.15)], [L('glass1', 0, .9, 1), L('glass4', 5.2, 7, .4, 1, at=.2)], [L('glass3', 0, 1.9, 1, .9), L('glass0', 0, 1, .6, 1.2)], [L('glass1', 0, .9, .9, .85), L('glass2', 0, .5, .8), L('glass4', 9, 10.8, .4, 1.2, at=.2)]]],
    'stone': [mix([L(a, x, y, 1, r, fi=.02, fo=1), L('hit12', 0, .2, .4, .7)], 2.6, 1.8, True, 1) for a, x, y, r in [('rock0', 0, 2.4, 1), ('rock2', .3, 3.4, 1.05), ('rock6', .4, 3.6, 1), ('rock5', 0, 2.2, .9)]],
    'scrap': [mix([L(a, x, y, 1, r, fi=.01, fo=.8)], 2.3, 1.8, True, .9) for a, x, y, r in [('scrap0', 0, 2.6, 1), ('scrap1', 0, 2.2, 1), ('scrap2', .92, 2.9, 1.1), ('hit2', 0, 2.4, 1)]],
    'ice': [mix(l, 2.6, 1.8, True, 1) for l in [[L('ice0', 0, 1.4, 1), L('ice2', .1, 2, .6)], [L('ice1', .36, 1.4, 1, .85), L('ice0', 0, 1.2, .5, 1.1)], [L('ice2', 2.95, 6, 1, 1.05, hp=130, fo=1.4), L('ice0', 0, 1.4, .6, .8), L('ice2', 2.95, 5, .4, 1)], [L('ice1', .36, 1.4, 1), L('ice6', .7, 2.8, .7, 1.1)]]],
    'crash': [mix([L('near4', 0, 2.6, .8, 1.1, fo=1), L(g, 0, .9, .75, .9, hp=600), L(s, 0, 2.4, .5, .9, at=.06, fi=.02), L('lowend0', 0, .7, .8, .9), L('rock5', .1, 2, .4, 1, at=.2)], 2.8, 2.3, True, 1.1) for g, s in [('glass1', 'scrap0'), ('glass0', 'hit1'), ('glass1', 'scrap1')]],
    # --- monsters
    'roar': [mix([L(a, 0, y, 1, r, fo=.8), L(b, 0, 3.4, .6, q, lp=1400)], 3.4, 1.9, True, 1) for a, y, r, b, q in [('mon0', 3.2, .8, 'mon5', .6), ('mon5', 3.6, .85, 'mon0', .6), ('mon4', 3, .75, 'mon5', .55)]],
    'snarl': [mix([L(a, x, y, 1, r)], 1.4, 1.7, fade=.4) for a, x, y, r in [('mon1', 0, 1.2, .8), ('mon2', 0, 1.4, .9), ('mon3', .4, 1.4, .8), ('mon2', 0, 1.2, 1.3)]],
    # --- the worlds
    'creak': [mix([L(a, x, x + 5, 1, r, hp=110, fi=.12, fo=2), L(a, x, x + 5, .35, r, fi=.12, fo=2)], 5, 1.5, True, 1.6) for a, x, r in [('bed7', .3, 1), ('bed7', 7, .85), ('bed9', .4, .9), ('bed9', 2.6, .7)]],
    'crack': [mix(l, 5, 1.6, True, 2) for l in [[L('ice6', .72, 4.5, 1, .9, hp=140), L('ice1', .36, 1.4, .5, .6), L('ice6', .72, 4.5, .4, .8)], [L('ice3', 7.2, 12, 1, .9, fi=.2, fo=2)], [L('ice3', 15, 19, 1, 1, fi=.2, fo=1.5), L('ice6', .6, 3, .6, .7)]]],
    'bedlava': [loop([L('bed1', 6, 16, 1, .9, fi=.001, fo=.001), L('bed2', 8, 18, .6, .8, fi=.001, fo=.001), L('bed0', 12, 22, .35, .7, lp=400, fi=.001, fo=.001)], 8.5, 1.4, 1.3)],
    'bedwind': [loop([L('bed3', .5, 9, 1, .8, fi=.001, fo=.001), L('bed4', 4, 14, .45, .8, fi=.001, fo=.001)], 8.5, 1.4, 1.1)],
    'bedalien': [loop([L('bed5', 2, 14, 1, .9, fi=.001, fo=.001), L('bed4', 14, 26, .5, .7, fi=.001, fo=.001)], 9.5, 1.6, 1.1)],
    'bedwater': [loop([L('bed8', 5, 14, 1, .9, fi=.001, fo=.001), L('bed6', 20, 29, .3, 1, fi=.001, fo=.001)], 7.5, 1.4, 1.1)],
}
LOOPS = [k for k in B if k.startswith('bed') or k in ('flight', 'beam', 'thrust', 'turbine')]
if __name__ == '__main__':
    index, blob, sec = {}, bytearray(), 0
    for k, takes in B.items():
        index[k] = []
        for a in takes:
            f = io.BytesIO(); a = np.clip(a, -0.99, 0.99); w = sf.SoundFile(f, 'w', SR, a.shape[1], format='OGG', subtype='VORBIS')
            for i in range(0, len(a), 8192): w.write(a[i:i + 8192])
            w.close(); b = f.getvalue(); index[k].append([len(blob), len(b)]); blob += b; sec += len(a) / SR
        if len(sys.argv) > 3: os.makedirs(sys.argv[3], exist_ok=True); [sf.write(os.path.join(sys.argv[3], f'{k}{i}.wav'), a, SR) for i, a in enumerate(takes)]
    open(os.path.join(OUT, 'pack.bin'), 'wb').write(blob); json.dump({'loops': LOOPS, 'clips': index}, open(os.path.join(OUT, 'pack.json'), 'w'), separators=(',', ':'))
    print(f'{len(index)} sounds, {sum(map(len, index.values()))} versions, {sec:.0f} s, {len(blob) / 1e6:.2f} MB')
