"""Sculpts the skin of Undertow:  python tools/kraken.py [preview folder]   Needs numpy, scipy and Pillow.
Writes to public/assets/deep: kraken_n.jpg, kraken_m.jpg, kraken.bin. Two sheets of 1024: the arm, which repeats along its length (suckers below, ice on the back), and the head from the waterline to the crown.
Third channel: .25 a spot that glows, .5 ice, .85 suckers and other pale skin."""
import os, sys
import numpy as np
from sheets import Sheet, sm, G, save

def ice(o, m, size, high):
    """Broken sheets of ice frozen to the skin: every piece is tilted another way. m: where, from 0 to 1."""
    e, d, i = o.cells(size); n = i.max() + 1; a, b, c = o.rng.uniform(-.5, .5, n), o.rng.uniform(-.5, .5, n), o.rng.uniform(.3, 1, n); on = sm(.3, .5, m + .35 * (o.rng.random(n)[i] - .5)) * sm(0, .05, e); h = high * (c[i] + (a[i] * o.near[..., 0] + b[i] * o.near[..., 1]) / size * 1.6) + .025 * o.fbm(3, 4, ridge=True); o.h = o.h * (1 - .8 * on) + h * on; o.tone = o.tone * (1 - on) + (.55 + .35 * c[i]) * on; o.kind = np.where(on > .5, .5, o.kind)
def skin(o, wart, top):
    """Wrinkles in two directions, a net of fine cells, warts."""
    ws = o.t + .5 * (o.fbm(.4, 3) - .5) * 2; o.h += .05 * abs(np.sin(ws * 3.1416 * 10 / o.lt * round(o.lt * .16))) ** .6; o.h += .1 * (o.fbm(.8, 4, ridge=True) - .6); e, d, i = o.cells(.34); o.h += .03 * sm(0, .09, e); e, d, i = o.cells(.13); o.h += .012 * sm(0, .04, e); o.h += .015 * (o.fbm(8, 3) - .5); o.tone += .5 * (o.fbm(.5, 4) - .5) + .2 * (o.fbm(3, 3) - .5)
    _, d, i = o.cells(wart); r = o.rng.random(i.max() + 1)[i]; R = wart * (.16 + .3 * r); x = d / R; b = np.sqrt(np.clip(1 - x * x, 0, 1)) * (r > .35) * top; o.h += R * .55 * b + .03 * G(x - 1.2, .2) * top; o.tone += .25 * b
def arm(at):
    o = Sheet(at, 1024, 1024, 10, 10, 21, tile=True); u = o.s / 10; v = o.t / 10; side = np.abs(u - .5); back = sm(.2, .36, side); belly = sm(.24, .14, side); skin(o, 1.1, back); o.h *= .35 + .65 * back
    o.h += .22 * G(side - .19, .022) * (1 - .6 * belly); o.kind = np.where(belly > .5, .85, o.kind); o.tone += .1 * belly
    for s, off in ((-1, 0), (1, .5)):
        n = 9; y = (v * n + off) % 1 - .5; x = (u - .5 - s * .082) * 10; q = np.hypot(x, y * 10 / n) / .5; a = np.arctan2(y, x); rim = G(q - .8, .16); o.h = np.where(q < 1.15, o.h * sm(.95, 1.15, q), o.h) + .3 * rim + .1 * sm(1.1, .7, q) - .3 * sm(.68, .2, q) + .035 * np.cos(a * 18) * G(q - .5, .17) + .1 * G(q, .13); o.tone += .3 * rim - .45 * sm(.62, .3, q); o.kind = np.where(q < 1.05, .85, o.kind)
    for c, sg in ((.29, 1), (.71, -1)):
        n = 12; y = ((v * n + .3 * sg) % 1 - .5) * 10 / n; x = (u - c + .012 * np.sin(v * 12.566)) * 10; big = .5 + .5 * np.sin(np.floor(v * n + .3 * sg) * 2.4); q = np.hypot(x, y) / (.13 + .09 * big); o.h += .1 * np.sqrt(np.clip(1 - q * q, 0, 1)) - .05 * G(q - 1.25, .2); o.kind = np.where(q < .95, .25, o.kind); o.tone = np.where(q < .95, .9, o.tone)
    ice(o, sm(.33, .46, side) * (.25 + .9 * o.fbm(.32, 3)), 1.05, .26); o.finish(24, 24, .6)
def head(at):
    o = Sheet(at, 1024, 1024, 36, 21, 31); u = o.s / 36; f = o.t / 21; front = G(np.minimum(u, 1 - u), .16); skin(o, 1.7, sm(.25, .5, f) * (1 - .5 * front)); fl = (u * 22 + .7 * (o.fbm(.2, 3) - .5)) % 1; o.h += .2 * abs(np.sin(fl * 3.1416)) ** .6 * sm(.42, .75, f) * sm(1, .9, f); w = np.sin((o.t * 1.5 + 2.4 * o.fbm(.25, 3)) * 3.1416); o.h += .16 * abs(w) ** .55 * sm(.34, .2, f); o.kind = np.where(f < .12, .85, o.kind); o.scars(9, .14, (2, 5), .16)
    for c in (.17, .25, .33, .67, .75, .83):
        n = 15; y = ((f * n + c * 7) % 1 - .5) * 21 / n; x = (u - c - .02 * np.sin(f * 9 + c * 20)) * 36; big = .5 + .5 * np.sin(np.floor(f * n + c * 7) * 2.1 + c * 9); q = np.hypot(x, y) / (.16 + .2 * big); on = sm(.3, .36, f); o.h += (.16 * np.sqrt(np.clip(1 - q * q, 0, 1)) - .07 * G(q - 1.25, .2)) * on; o.kind = np.where((q < .95) & (on > .5), .25, o.kind); o.tone = np.where((q < .95) & (on > .5), .9, o.tone)
    ice(o, (sm(.5, .85, f) * .55 + .5 * G(u - .5, .15) * sm(.3, .5, f)) * (.3 + 1.1 * o.fbm(.16, 3)) * (1 - front), 1.9, .5); o.finish(48, 28, .6)
arm((0, 0)); head((1024, 0))
save('kraken', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/deep'), (lambda k: np.where(k > .7, [.72, .55, .55], np.where(k > .4, [.7, .85, .95], np.where(k > .15, [.3, 1.4, 1.5], [.2, .36, .42])))) if len(sys.argv) > 1 else None)
