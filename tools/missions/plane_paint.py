"""Livery, panels, rivets, windows and dirt of the airliner. Called by plane.py."""
import os
import numpy as np
from ink import *
from plane import OUT, Z0, Z1, UX, UZ, WING, hull, wing, spline
TEAL, GOLD, WHITE, GREY = hexc(0x0F4A56), hexc(0xD9A441), hexc(0xE9EAE8), hexc(0x8D9499)
o = lambda n: os.path.join(OUT, n)


def fuselage():
    H, Wd = 1024, 4096; z = Z0 + (np.arange(Wd) + 0.5) / Wd * (Z1 - Z0); a = (np.arange(H) + 0.5) / H * np.pi; A, Z = np.meshgrid(a, z, indexing='ij'); P = hull(Z.ravel(), A.ravel()).reshape(H, Wd, 3).astype(np.float32); X, Y = P[..., 0], P[..., 1]; Z = Z.astype(np.float32); A = A.astype(np.float32); R = 2.02
    mu, mv = (Z1 - Z0) / Wd, np.pi * R / H; px = max(mu, mv); S = A * R; col = np.zeros((H, Wd, 3), np.float32) + WHITE; ro = np.full((H, Wd), 0.3, np.float32); me = np.zeros((H, Wd), np.float32); hi = np.zeros((H, Wd), np.float32); em = np.zeros((H, Wd), np.float32); st = np.zeros((H, Wd), np.float32)
    big = noise(H, Wd, (4, 16), 1); fine = noise(H, Wd, (60, 240), 2, 4); grit = noise(H, Wd, (400, 1600), 3, 2)
    # paint scheme: grey belly, a teal tail that sweeps forward in a curve, with a gold edge
    belly = ink(Y + 1.02 + 0.014 * np.maximum(0, Z - 8) ** 1.6 * -1 + 0.02 * np.maximum(0, -9 - Z), px * 2); col = mix(col, GREY * 1.12, belly)
    sweep = (-9.4 - 0.55 * (Y + 0.2) - 0.32 * np.maximum(0, Y + 1.2) ** 2 * 0.9) - Z; col = mix(col, GOLD, ink(-(sweep + 0.42), px)); col = mix(col, WHITE, ink(-(sweep + 0.1), px)); col = mix(col, TEAL, ink(-(sweep - 0.02), px)); tail = ink(-sweep, px)
    # plates: joints round the hull and along it, with rows of rivets
    rg = np.random.default_rng(8); rings = np.array([19.35, 17.9, 16.0, 13.55, 11.4, 9.3, 7.2, 5.2, 3.2, 1.2, -0.9, -3.0, -5.1, -7.2, -9.3, -11.4, -13.4, -16.3, -18.4, -20.6, -22.6]); lines = np.zeros((H, Wd), np.float32); riv = np.zeros_like(lines); tone = np.zeros_like(lines); long_ = [0.42, 1.02, 1.36, 2.0, 2.42, 2.86]
    for i, q in enumerate(rings): lines = np.maximum(lines, line(Z - q, 0.0045, px)); [riv := np.maximum(riv, np.clip(1.2 - np.hypot((Z - q - s), ((S + 0.03) % 0.075) - 0.0375) / 0.011, 0, 1)) for s in (-0.05, 0.05)]
    for j, q in enumerate(long_): lines = np.maximum(lines, line((A - q) * R, 0.0045, mv)); [riv := np.maximum(riv, np.clip(1.2 - np.hypot((A - q) * R - s, ((Z + 0.03) % 0.075) - 0.0375) / 0.011, 0, 1)) for s in (-0.05, 0.05)]
    ci = np.searchsorted(-rings, -Z); cj = np.searchsorted(np.array(long_), A); tone = rg.random((len(rings) + 1, len(long_) + 1)).astype(np.float32)[ci, cj]; col *= (0.965 + 0.05 * tone)[..., None]
    hi -= 0.004 * lines; hi += 0.0011 * riv; hi += 0.0035 * noise(H, Wd, (22, 74), 5, 2) * (0.4 + 0.6 * tone)  # plates are never quite flat
    # doors: front, two over the wing, rear; hold doors under the floor
    ys = lambda y: np.interp(y, np.linspace(-2.05, 2.1, 200)[::1], np.arccos(np.clip((np.linspace(-2.05, 2.1, 200) + 0.017) / 2.077, -1, 1))) * R
    def door(zc, y0, y1, w, r=0.14, win=True, edge=True):
        nonlocal col, hi, lines, st, em, ro, me; c, h = (ys(y0) + ys(y1)) / 2, abs(ys(y0) - ys(y1)) / 2; d = rbox(Z - zc, S - c, w / 2, h, r); l = line(d, 0.008, px); lines = np.maximum(lines, l); hi -= 0.007 * l; hi += 0.004 * ink(d, px * 2)
        if edge: col = mix(col, GREY * 0.55, 0.8 * line(d - 0.05, 0.018, px)); hx = zc - w * 0.3; col = mix(col, GREY * 0.4, ink(rbox(Z - hx, S - c + 0.02, 0.11, 0.035, 0.02), px)); col = mix(col, hexc(0xA8231C), ink(rbox(Z - hx, S - c + 0.12, 0.1, 0.02, 0.01), px) * 0.9)
        st = np.maximum(st, 0.7 * line(d, 0.012, px))
        if win: glass(zc, S - ys(0.62), 0.09, 0.13)
    def glass(zc, ds, w, h, cock=False):
        nonlocal col, hi, ro, me, em, st; d = rbox(Z - zc, ds, w, h, min(w, h) * 0.85); f = ink(d - 0.032, px); col = mix(col, hexc(0xB9BDBF), f * 0.75); hi -= 0.006 * step(0.035, 0.0, d); g = ink(d, px); col = mix(col, np.array([0.012, 0.016, 0.02]), g); ro[:] = mix(ro, 0.05, g); me[:] = mix(me, 0.0, f); st = np.maximum(st, 0.45 * ink(d - 0.03, px) * step(-0.1, 0.12, ds)); lit = rg.random(); em = np.maximum(em, g * (0.0 if lit < 0.16 else 0.45 + 0.55 * rg.random()) * (0.55 + 0.45 * step(h, -h * 0.4, ds)))
    door(14.75, -0.62, 1.24, 0.9); door(-15.6, -0.5, 1.26, 0.84); [door(q, -0.3, 0.86, 0.56, 0.12, win=False) for q in (1.72, 0.65)]; door(9.6, -1.72, -0.72, 1.9, 0.1, False, False); door(-9.3, -1.6, -0.7, 1.7, 0.1, False, False)
    for i in range(53):
        q = 13.45 - i * 0.533
        if q < -14.7: break
        glass(q, S - ys(0.56), 0.115, 0.165)
    # flight deck: panes measured round the pilots' heads
    phi = np.degrees(np.arctan2(X, Z - 16.75)); lo = 0.99 - 0.0010 * phi; hiY = 1.475 + 0.00012 * phi
    for p0, p1, dy in ((1.2, 31, 0), (33.6, 62, 0.0), (64.6, 101, 0.02), (105, 131, 0.05)):
        m = (lo + hiY + dy) / 2; rad = np.radians(1) * (1.05 + 0.25 * np.abs(phi) / 90); d = rbox((phi - (p0 + p1) / 2) * rad, Y - m, (p1 - p0) / 2 * rad.mean(), (hiY - lo).mean() / 2 - dy, 0.07); d = np.where((Z > 15.2) & (Y > 0.7), d, 9.0); f = ink(d - 0.05, px * 1.5); col = mix(col, np.array([0.02, 0.022, 0.025]), f * 0.95); hi -= 0.007 * ink(d, px * 3); g = ink(d, px); col = mix(col, np.array([0.008, 0.012, 0.016]), g); ro = mix(ro, 0.04, g); em = np.maximum(em, g * 0.12)
    col = mix(col, WHITE * 0.92, ink(-(Z - 19.35), px) * 0.6); ro = mix(ro, 0.42, ink(-(Z - 19.35), px))  # radome
    # wear: thin bare edges on the joints near doors, dirt that runs down, dark belly, soot behind the wing
    run = streaks(np.clip(lines * 0.55 + st, 0, 1), 95, 5); run *= step(0.25, 0.75, noise(H, Wd, (6, 200), 9, 3)); dirt = np.clip(run * 0.4 + 0.16 * step(0.45, 0.85, big * 0.6 + fine * 0.4) + 0.55 * step(1.9, 3.0, A) * (0.35 + 0.65 * fine), 0, 1)
    glassy = ro < 0.09; col = np.where(glassy[..., None], col, mix(col, hexc(0x5A5148), dirt * 0.5)); col = mix(col, np.array([0.03, 0.03, 0.032]), lines * 0.72); ro = np.where(glassy, ro, np.clip(ro + dirt * 0.4 + (grit - 0.5) * 0.12, 0.16, 0.95)); col *= (0.985 + 0.03 * grit)[..., None]
    save(o('plane_hull.webp'), col, None, 86, True); save(o('plane_hull_m.webp'), np.stack([np.ones_like(ro), ro, me], -1), (2048, 512), 88); save(o('plane_hull_n.webp'), normals(hi, mu, mv, 1.6), (4096, 1024), 88); save(o('plane_hull_e.webp'), np.repeat(em[..., None], 3, -1) * hexc(0xFFD8A2) ** 0.45, (2048, 512), 80)


def wings():
    H, Wd = 1024, 2048; x = UX[0] + (np.arange(Wd) + 0.5) / Wd * (UX[1] - UX[0]); z = UZ[0] - (np.arange(H) + 0.5) / H * (UZ[0] - UZ[1]); Z, X = np.meshgrid(z, x, indexing='ij'); X = X.astype(np.float32); Z = Z.astype(np.float32); mu, mv = (UX[1] - UX[0]) / Wd, (UZ[0] - UZ[1]) / H; px = max(mu, mv); C = []
    lead, ch = spline(WING[:, 0], WING[:, 1], X), spline(WING[:, 0], WING[:, 2], X); F = (lead - Z) / ch
    for under in (0, 1):
        rg = np.random.default_rng(20 + under); col = np.zeros((H, Wd, 3), np.float32) + hexc(0xA9AEB1 if not under else 0x9CA1A4); ro = np.full((H, Wd), 0.38, np.float32); me = np.zeros((H, Wd), np.float32) + 0.12; hi = np.zeros((H, Wd), np.float32); L = np.zeros((H, Wd), np.float32); riv = np.zeros_like(L); fine = noise(H, Wd, (60, 120), 30 + under); grit = noise(H, Wd, (400, 800), 33, 2)
        fr = [0.125, 0.3, 0.46, 0.61, 0.735]; ribs = np.array([2.1, 3.6, 5.2, 6.7, 8.3, 9.8, 11.3, 12.7, 14.4, 15.6, 16.6])
        for f in fr: L = np.maximum(L, line((F - f) * ch, 0.0045, px)); [riv := np.maximum(riv, np.clip(1.2 - np.hypot((F - f) * ch - s, ((X + 0.03) % 0.08) - 0.04) / 0.011, 0, 1)) for s in (-0.05, 0.05)]
        for r in ribs: L = np.maximum(L, line(X - r, 0.0045, px) * (F > 0.125) * (F < 0.735)); riv = np.maximum(riv, np.clip(1.2 - np.hypot(X - r - 0.05, ((Z + 0.03) % 0.08) - 0.04) / 0.011, 0, 1) * (F > 0.13) * (F < 0.73))
        ci, cj = np.searchsorted(np.array(fr), F), np.searchsorted(ribs, X); tone = rg.random((len(fr) + 1, len(ribs) + 1)).astype(np.float32)[ci, cj]; col *= (0.93 + 0.1 * tone)[..., None]; ro += 0.05 * (tone - 0.5)
        slat = ink((F - 0.122) * ch, px); col = mix(col, hexc(0xC9CCCE), slat); me = mix(me, 0.92, slat); ro = mix(ro, 0.24 + 0.14 * fine, slat); [L := np.maximum(L, line(X - r, 0.008, px) * slat) for r in (3.0, 6.0, 9.3, 12.6, 15.8)]  # bright metal front edge in pieces
        d = rbox(X - 14.2, (F - 0.875) * ch, 1.75, 0.36, 0.02); l = line(d, 0.009, px); L = np.maximum(L, l); hi += 0.003 * ink(d, px)  # aileron
        st = L * 0.5
        if not under:
            for i in range(5): d = rbox(X - (6.95 + i * 1.12), (F - 0.675) * ch, 0.52, 0.21, 0.02); L = np.maximum(L, line(d, 0.007, px)); hi += 0.0025 * ink(d, px); col = mix(col, col * 0.93, ink(d, px))  # spoilers
            w = np.maximum(line((F - 0.18) * ch, 0.02, px) * (X < 7.4), line((F - 0.64) * ch, 0.02, px) * (X < 6.2)); col = mix(col, np.array([0.02, 0.02, 0.022]), w * ((X % 0.6) < 0.45) * 0.85); wk = ink(rbox(X - 2.8, (F - 0.41) * ch, 1.3, 1.5, 0.05), px); col = mix(col, col * 0.62, wk * (0.6 + 0.4 * grit)); ro = mix(ro, 0.85, wk)
        else:
            for i in range(15): q = 2.7 + i * 0.94; c = spline(WING[:, 0], WING[:, 2], q); d = np.hypot((X - q) / 0.17, (F - 0.4) * ch / 0.3) - 1; d *= 0.2; L = np.maximum(L, line(d, 0.007, px)); hi -= 0.0015 * ink(d, px); col = mix(col, col * (0.86 + 0.2 * rg.random()), ink(d, px))
            so = np.exp(-((X - 5.75) / 0.55) ** 2) * step(0.45, 0.9, F); col = mix(col, np.array([0.05, 0.046, 0.042]), so * 0.6 * (0.6 + 0.4 * fine)); ro = mix(ro, 0.75, so * 0.6)
        for _ in range(16): q, f = rg.uniform(2, 16), rg.uniform(0.16, 0.7); d = np.hypot(X - q, (F - f) * ch) - rg.uniform(0.04, 0.1); L = np.maximum(L, line(d, 0.005, px) * 0.8); st = np.maximum(st, ink(d, px) * 0.8 * rg.random())
        hi -= 0.004 * L; hi += 0.001 * riv + 0.004 * noise(H, Wd, (20, 40), 40, 2)
        run = streaks(np.clip(st, 0, 1), 60, 11 + under) * step(0.2, 0.75, noise(H, Wd, (10, 160), 12, 3)); dirt = np.clip(run * 0.65 + 0.35 * step(0.5, 0.9, fine) + 0.1, 0, 1); col = mix(col, hexc(0x4C453D), dirt * 0.42); ro = np.clip(ro + dirt * 0.3 + (grit - 0.5) * 0.12, 0.12, 0.95)
        u = (np.arange(Wd) + 0.5) / Wd; tp = np.broadcast_to(u[None], (H, Wd)); k = ink(-(tp - 0.905) * 18.4, px); col = mix(col, GOLD, k); col = mix(col, TEAL, ink(-(tp - 0.915) * 18.4, px)); col = mix(col, np.array([0.03, 0.03, 0.032]), L * 0.7); C.append((col, ro, me, hi))
    col, ro, me, hi = (np.concatenate([a[i] for a in C]) for i in range(4)); save(o('plane_wing.webp'), col, None, 86, True); save(o('plane_wing_m.webp'), np.stack([np.ones_like(ro), ro, me], -1), (1024, 1024), 88); save(o('plane_wing_n.webp'), normals(hi, mu, mv, 1.6), None, 86)


def tail():
    H, Wd = 1024, 2048; v, u = np.meshgrid((np.arange(H) + 0.5) / H, (np.arange(Wd) + 0.5) / Wd, indexing='ij'); u, v = u.astype(np.float32), v.astype(np.float32); col = np.zeros((H, Wd, 3), np.float32) + TEAL; ro = np.full((H, Wd), 0.27, np.float32); me = np.zeros((H, Wd), np.float32); hi = np.zeros((H, Wd), np.float32); fine = noise(H, Wd, (40, 80), 51); grit = noise(H, Wd, (300, 600), 52, 2); L = np.zeros((H, Wd), np.float32); st = np.zeros_like(L)
    # engine cover: round it (8.4 m) and along it (4 m)
    cx, cy = u * 8.4, (v - 0.02) / 0.46 * 4.1; inC = v < 0.5; px = 8.4 / Wd * 1.6
    col = mix(col, WHITE * 0.98, inC * ink(-(cy - 1.05), px)); col = mix(col, GOLD, inC * line(cy - 1.02, 0.05, px)); col = mix(col, GREY, inC * ink(-(cy - 3.25), px))
    for q in (0.42, 1.55, 2.65, 3.3): L = np.maximum(L, inC * line(cy - q, 0.006, px))
    for q in (0.02, 2.1, 4.2, 6.3, 8.38): L = np.maximum(L, inC * line(cx - q, 0.008, px) * (cy > 0.42))
    for i in range(9): d = rbox(cx - 6.3, cy - (0.6 + i * 0.3), 0.05, 0.04, 0.01); col = mix(col, np.array([0.25, 0.25, 0.26]), inC * ink(d, px)); L = np.maximum(L, inC * line(d, 0.005, px))  # latches underneath
    for x0, y0, w, h in ((1.2, 2.1, 0.3, 0.2), (3.2, 1.9, 0.42, 0.26), (5.1, 2.2, 0.25, 0.3), (7.4, 2.0, 0.34, 0.18), (0.5, 0.75, 0.12, 0.12)): d = rbox(cx - x0, cy - y0, w, h, 0.05); L = np.maximum(L, inC * line(d, 0.006, px)); hi += 0.002 * ink(d, px) * inC
    for x0 in (2.7, 5.7): [L := np.maximum(L, inC * ink(rbox(cx - x0, cy - 2.95 - i * 0.05, 0.22, 0.011, 0.01), px)) for i in range(5)]
    st = np.maximum(st, L * 0.6)
    # spinner: a painted spiral
    s = (v > 0.505) & (v < 0.62); sv = np.clip((v - 0.52) / 0.08, 0, 1); col = np.where(s[..., None], np.array([0.03, 0.032, 0.036]), col); col = np.where((s & (np.abs(((u + sv * 0.75) % 1) - 0.5) < 0.035 + 0.05 * (1 - sv)))[..., None], WHITE, col)
    # fin (left) and tailplane (right): rows run from tip (top) to root
    f = v > 0.62; k = np.clip((0.98 - v) / 0.36, 0, 1); fx = np.clip((u - 0.005) / 0.49, 0, 1); inF = f & (u < 0.5); c = 7.3 + (2.5 - 7.3) * k; X, Yy = -(14.6 + 6.3 * k) - fx * c, 1.75 + 7.15 * k; pf = 0.02
    for i, R in enumerate((2.35, 1.85, 1.35)): d = np.hypot(X + 20.4, Yy - 4.6) - R; ar = inF * line(d, 0.15, pf) * (np.arctan2(Yy - 4.6, X + 20.4) > -0.5 + 0.18 * i) * (np.arctan2(Yy - 4.6, X + 20.4) < 2.75); col = mix(col, [GOLD, WHITE, GOLD][i], ar)
    col = mix(col, GOLD, inF * ink(np.hypot(X + 20.4, Yy - 4.6) - 0.72, pf)); st = np.maximum(st, 0)
    for q in (0.09, 0.33, 0.56, 0.72): L = np.maximum(L, inF * line((fx - q) * c, 0.007, 0.012))
    for q in np.linspace(0.08, 0.95, 8): L = np.maximum(L, inF * line((k - q) * 7.15, 0.006, 0.02) * (fx > 0.09))
    inS = f & (u >= 0.5); sx = np.clip((u - 0.505) / 0.49, 0, 1); cs = 4.3 + (1.6 - 4.3) * k; col = np.where(inS[..., None], hexc(0xB4B8BA), col); met = (inS & (sx < 0.08)) | (inF & (fx < 0.035)); col = np.where(met[..., None], hexc(0xC9CCCE), col); me = np.where(met, 0.92, me); ro = np.where(met, 0.27, ro)
    for q in (0.09, 0.35, 0.7): L = np.maximum(L, inS * line((sx - q) * cs, 0.007, 0.012))
    for q in np.linspace(0.1, 0.92, 7): L = np.maximum(L, inS * line((k - q) * 6, 0.006, 0.02) * (sx > 0.09))
    hi -= 0.004 * L; hi += 0.003 * noise(H, Wd, (24, 40), 55, 2); run = np.where(v < 0.5, streaks(st, 60, 60), np.roll(L, 6, 1) * 0.4); dirt = np.clip(run * 0.5 + 0.4 * step(0.5, 0.9, fine), 0, 1); col = mix(col, hexc(0x3E3832), dirt * 0.4); ro = np.clip(ro + dirt * 0.32 + (grit - 0.5) * 0.1, 0.12, 0.95); col = mix(col, np.array([0.012, 0.014, 0.016]), L * 0.75)
    save(o('plane_tail.webp'), col, None, 86, True); save(o('plane_tail_m.webp'), np.stack([np.ones_like(ro), ro, me], -1), (1024, 512), 88); save(o('plane_tail_n.webp'), normals(hi, 0.0042, 0.0085, 1.4), None, 86)


def run(): fuselage(); wings(); tail()
