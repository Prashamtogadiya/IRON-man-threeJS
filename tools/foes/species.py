"""The monsters, in clay. Each function returns the clay, the box it fills, its bones and how fine its mesh and pictures are.
Bones: name: (parent, place inside the parent, bend while modelled (x, y, z), end point in its own space, thickness)."""
import numpy as np
from clay import *
from stretch import body, skull

STONE, BONE_, HIDE, DARK = {ROCK: 1, TONE: .5}, {HORN: 1, TONE: 1}, {}, {TONE: .5}
def world(bones):
    """Where every bone is while modelled: name -> (rotation, position)."""
    out = {}
    for n, (p, at, rot, *_) in bones.items(): R, o = out[p] if p else (np.eye(3, dtype=F), np.zeros(3, F)); out[n] = (R @ turn(*rot), R @ F(at) + o)
    return out
def demon(big):
    """Heavy, long-armed walker: the Stone Brute and, much heavier, the Worldbreaker."""
    B = dict(pelvis=(None, (0, 3.5, 0), (0, 0, 0), (0, .5, 0), 1.), torso=('pelvis', (0, .5, 0), (.12, 0, 0), (0, 2.6, .1), 1.7), head=('torso', (0, 3.2, .95), (0, 0, 0), (0, .5, .4), .7),
        up=('torso', (2.0, 2.75, 0), (0, 0, .5), (.1, -2.05, 0), .75), fo=('up', (.1, -2.05, 0), (-.35, 0, -.12), (0, -1.75, .05), .7), ha=('fo', (0, -1.75, .05), (-.1, 0, 0), (0, -.9, .25), .6),
        th=(None, (.85, 3.3, 0), (0, 0, .1), (0, -1.6, 0), .75), sh=('th', (0, -1.6, 0), (.12, 0, -.05), (0, -1.25, -.05), .55), ft=('sh', (0, -1.25, -.05), (-.12, 0, -.05), (0, -.3, .7), .5))
    G = world(B); at = lambda n, *v: G[n][0] @ F(v) + G[n][1]; C = Clay(1.)
    to = dict(pel=at('pelvis', 0, 0, 0), waist=at('torso', 0, .55, .05), chest=at('torso', 0, 1.7, .05), neck=at('torso', 0, 3.05, .35), head=at('torso', 0, 3.3, .75), top=at('torso', 0, 3.7, .95), sho=at('up', 0, 0, 0), elb=at('fo', 0, 0, 0), wri=at('ha', 0, 0, 0), tip=at('ha', 0, -1.15, .35), hip=at('th', 0, 0, 0), kne=at('sh', 0, 0, 0), ank=at('ft', 0, 0, 0), toe=at('ft', .05, -.3, 1.0))
    g = 1.12 if big else 1.
    C.add(body(to, dict(all=(6.6, 6.6), pel=(6.6, 7.4), waist=(8.0 * g, 8.8 * g), chest=(9.4 * g, 9.6 * g), neck=(9, 9), head=(2.5, 2.5), sho=(10.5 * g, 10.5 * g), elb=(14 * g, 13.5 * g), wri=(13 * g, 13 * g), hip=(8.6, 8.4), kne=(10, 9.5), ank=(11, 8.5))), .01, HIDE)
    # neck and shoulders run into one hump
    C.add(bone(at('torso', 0, 2.2, -.55), at('torso', 0, 3.25, .35), 1.15, .62), .7, HIDE); C.add(bone(at('torso', .5, 3.15, -.1), at('up', -.1, .35, -.1), .62, .72), .5, HIDE)
    # head: heavy brow, short muzzle, underbite
    q = 1.3 if big else 1.18; h = lambda x, y, z: at('head', x * q, y * q, z * q); r = lambda *v: tuple(x * q for x in v); skin_ = {TONE: .3}
    C.add(ball(h(0, .22, .15), r(.55, .46, .66)), .3, skin_); C.add(ball(h(0, .0, .82), r(.37, .27, .52)), .16, skin_); C.add(bone(h(.52, .08, .5), h(.34, -.12, 1.0), .15 * q, .13 * q), .12, skin_)
    C.add(bone(h(.56, -.2, -.05), h(.27, -.56, .98), .24 * q, .15 * q), .14, skin_); C.add(ball(h(0, -.58, 1.02), r(.33, .15, .27)), .1, skin_); C.add(bone(h(.6, -.45, -.2), h(.62, .2, .1), .2 * q, .2 * q), .2, skin_)
    C.cut(ball(h(0, -.31, 1.0), r(.47, .075, .62), (.1, 0, 0)), .04, {TONE: .5}); C.cut(ball(h(.12, .1, 1.33), r(.055, .05, .09), (0, .3, 0)), .03, {TONE: .5}); C.add(bone(h(0, .32, .85), h(0, .13, 1.3), .12 * q, .1 * q), .1, skin_)
    C.cut(ball(h(.3, .19, .86), r(.17, .1, .16), (0, .3, .2)), .05, {TONE: .5}); C.add(ball(h(.3, .185, .8), r(.13, .075, .11), (0, .35, .25)), .02, {GLOW: 1})
    C.add(horn([h(.0, .34, .98), h(.3, .37, .96), h(.62, .27, .58)], .13 * q, .12 * q), .07, STONE)
    for i, l in enumerate((.36, .2, .17, .15)): x = .13 + i * .1; z = 1.25 - i * .09 - i * i * .03; C.add(horn([h(x, -.47, z - .04), h(x + .03, -.45 + l * .5, z + .04), h(x + .02, -.45 + l, z)], (.075 if i == 0 else .05) * q, .006), .02, BONE_)
    for i, l in enumerate((.15, .26, .14, .12)): x = .1 + i * .1; z = 1.27 - i * .08 - i * i * .03; C.add(horn([h(x, -.17, z - .05), h(x + .01, -.2 - l * .5, z), h(x, -.2 - l, z - .02)], (.065 if i == 1 else .045) * q, .006), .02, BONE_)
    C.crust(ball(h(0, .48, .05), r(.68, .38, .72)), .4, .1, .16)
    if big:
        for i, (a, l) in enumerate(((.55, 1.5), (.95, 1.15), (1.35, .8))): C.add(horn([h(.36 + i * .1, .42 - i * .16, .3 - i * .22), h(.36 + a * .6, .7 + l * .3, -.05 - i * .3), h(.3 + a * .8, .8 + l * .85, .1 - i * .4)], .24 - i * .03, .015, 9), .08, BONE_)
    else: C.add(horn([h(.42, .34, .3), h(.95, .5, .15), h(1.28, .85, .45), h(1.15, 1.2, .9)], .25, .015, 11), .1, BONE_)
    # stone crust grows out of the hide, thickest where it takes blows
    T = lambda *v: at('torso', *v); U = lambda *v: at('up', *v); O = lambda *v: at('fo', *v); n = 0; g2 = 1.35 if big else 1.
    C.crust(bone(U(.05, .35, -.1), U(.35, -.75, .0), 1.0, .5), .85, .26 * g2, .3); C.crust(bone(O(.15, -.15, -.1), O(.1, -1.55, .05), .62, .5), .62, .2 * g2, .2, glow=.8)
    C.crust(bone(T(0, 3.1, -1.0), T(0, .3, -1.35), 1.15, .75), .8, .24 * g2, .35, glow=.5); C.crust(bone(at('th', .35, -.2, .1), at('th', .3, -1.2, .25), .6, .42), .6, .17 * g2, .2); C.crust(bone(at('sh', .05, .1, .3), at('sh', .05, -1.0, .3), .4, .36), .5, .15 * g2, .16)
    C.crust(bone(at('pelvis', 0, .0, -.1), at('pelvis', .5, -.15, 0), 1.25, 1.0), .62, .2, .22) # girdle
    if big: C.crust(bone(T(.7, 2.5, 1.0), T(.45, 1.2, 1.1), .75, .5), .75, .24, .25, glow=.6)
    def stone(p, r, rot, k=.09): nonlocal n; n += 1; C.add(slab(p, r, 40 + n + 50 * big, rot, p=30., cut=.34), k, {ROCK: 1, TONE: .42 + .1 * (n % 3)})
    stone(U(.3, .5, -.1), (.98, .4, .95), (.1, 0, -.55)); stone(U(.62, .06, .05), (.36, .62, .82), (0, .2, -.2)); stone(U(-.4, .72, -.35), (.7, .34, .7), (-.35, .3, -.15)); stone(U(.6, -.62, -.05), (.26, .5, .58), (0, 0, .1))
    for i in range(4): stone(T(.3, 3.15 - i * .74, -1.5 + .1 * abs(i - 1) - (.1 if big else 0)), (.4 - i * .04, .62 - i * .06, .3), (-.95 + i * .12, .2, .12)) # broken spines down the back
    for i in range(3): stone(O(.5, -.3 - i * .5, -.02 + .05 * i), (.24, .4, .56 - .05 * i), (.15, .1, .2))
    stone(at('pelvis', 0, -.5, .78), (.52, .85, .3), (-.12, 0, 0)); stone(at('pelvis', .66, -.42, .55), (.4, .72, .3), (-.05, .6, .1)); stone(at('pelvis', 1.12, -.35, .0), (.28, .75, .55), (0, 0, .15)); stone(at('pelvis', .42, -.42, -.82), (.56, .85, .34), (.15, -.2, .05)); stone(at('pelvis', 0, -.1, -1.0), (.42, .8, .28), (.1, 0, 0)); stone(at('sh', .06, .05, .55), (.42, .4, .3), (.15, 0, 0))
    if big: stone(U(.8, .62, -.3), (.6, .75, .45), (.3, .4, -.9)); stone(O(.66, -.95, -.1), (.3, .85, .6), (0, 0, .12)); stone(U(.1, 1.0, -.2), (.35, .9, .35), (-.3, 0, -.4))
    # the rift inside: a wound in the chest and cracks running out of it
    C.cut(ball(T(0, 1.95, 1.75), (.36, .6, .55)), .14, {ROCK: .8, TONE: .5}); C.add(ball(T(0, 1.95, 1.14), (.3, .48, .3)), .05, {GLOW: 1, ROCK: .5})
    C.fissure(ball(T(0, 2.0, 1.2), (1.35, 1.2, .9)), .66, .05, .05, .5)
    for i in range(4): x = (.42, .14, -.14, -.4)[i]; C.add(horn([at('ha', x * .85, -.95, .36), at('ha', x, -1.2, .56), at('ha', x, -1.4, .8)], .12, .01), .06, BONE_) # claws
    for i in range(3): x = .32 - i * .3; C.add(horn([at('ft', x + .05, -.22, .9), at('ft', x + .07, -.16, 1.2), at('ft', x + .08, -.36, 1.42)], .14, .015), .06, BONE_)
    return C, ((0, -.05, -2.6), (4.9, 9.4, 2.6)), B, dict(tri=22000 if big else 13000, px=2048 if big else 1024, h=.034, fine=[(('head', 0, .1, .7), 1.5, .35)])
from species2 import MAKE2
NAMES = ('brute', 'titan', *MAKE2)
def mirror(B):
    """Adds the right-hand copy of every bone that stands to the left."""
    out = {}
    for n, (p, at, rot, *r) in B.items():
        side = at[0] > .02 or (p and p + 'R' in out)
        out[n] = (p, at, rot, *r)
        if side: out[n + 'R'] = (p + 'R' if p and p + 'R' in out else p, (-at[0], at[1], at[2]), (rot[0], -rot[1], -rot[2]), (-r[0][0], r[0][1], r[0][2]), *r[1:])
    return out
def make(name):
    C, box, B, o = MAKE[name](); return C, box, mirror(B) if C.sym else B, o
MAKE = dict(brute=lambda: demon(False), titan=lambda: demon(True), **MAKE2)
