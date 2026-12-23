"""Composes leafy branches from scanned leaves (ambientCG, CC0) and packs the bark. python tools/leaves.py <folder with LeafSet024, Bark007>"""
import sys, math, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage
src, rnd = sys.argv[1], np.random.default_rng(5)
def cut(name):
    d = f'{src}/{name}/{name}_1K-JPG_'; c = np.asarray(Image.open(d + 'Color.jpg').convert('RGB'), float) / 255; a = np.asarray(Image.open(d + 'Opacity.jpg').convert('L'), float) / 255
    lab, n = ndimage.label(a > .5); out = []
    for i, s in enumerate(ndimage.find_objects(lab)):
        if (lab[s] == i + 1).sum() < 6000: continue
        m = np.where(lab[s] == i + 1, a[s], 0); out.append(Image.fromarray((np.dstack([c[s], m]) * 255).astype('uint8'), 'RGBA'))
    return out
leaves = [l for l in cut('LeafSet024')]; print('leaves', len(leaves), leaves[0].size)
N = 1024
def branch(seed):
    r = np.random.default_rng(seed); im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); tw = []
    def grow(x, y, a, l, w, depth):
        n = int(l / 22); px, py = x, y
        for i in range(n):
            a += r.normal(0, .075); qx, qy = px + math.cos(a) * 22, py - math.sin(a) * 22; tw.append(((px, py, qx, qy), max(1.5, w * (1 - i / n) + 1.5), depth)); px, py = qx, qy
            if depth < 2 and i > 1 and r.random() < (.62 if depth == 0 else .3): grow(px, py, a + (1 if (i % 2) else -1) * r.uniform(.5, 1.05), l * r.uniform(.42, .68) * (1 - i / n * .45), w * .55, depth + 1)
            if i > (5 if depth == 0 else 1): put.append((px, py, a + (1 if i % 2 else -1) * r.uniform(.45, 1.25), r.uniform(.8, 1.15)))
        put.append((px, py, a, 1.1))
    put = []
    for s in (-.62, -.2, .22, .6): grow(N / 2 + s * 40, N * .97, math.pi / 2 - s * 1.25, N * r.uniform(.66, .86) * (1 - abs(s) * .25), 9, 0)
    r.shuffle(put); k = len(put)
    put = [p for p in put if ((p[0] - 512) / 490) ** 2 + ((p[1] - 480) / 470) ** 2 < r.uniform(.62, 1.05)]; k = len(put)
    for j, (x, y, a, s) in enumerate(put):
        if j == int(k * .45):
            d = ImageDraw.Draw(im); [d.line(t, fill=(70, 74, 44, 255), width=int(w)) for t, w, _ in tw if ((t[2] - 512) / 480) ** 2 + ((t[3] - 480) / 470) ** 2 < .9 or t[3] > 800]
        l = leaves[r.integers(len(leaves))]; h = int(66 * s); w = max(8, int(l.width / l.height * h * r.uniform(.55, 1))); q = l.resize((w, h), Image.LANCZOS); pad = Image.new('RGBA', (w + 8, 2 * h), (0, 0, 0, 0)); pad.paste(q, (4, 0))  # stem at the middle of the pad
        q = pad.rotate(math.degrees(a) - 90, Image.BICUBIC, expand=True); g = (.46 + .54 * (j / k)) * r.uniform(.86, 1.14); v = np.asarray(q, float).copy(); v[..., :3] = np.clip(v[..., :3] * g * np.array([1 + r.uniform(-.05, .1), 1, 1 - r.uniform(0, .1)]), 0, 255); q = Image.fromarray(v.astype('uint8'), 'RGBA')
        X, Y = int(x - q.width / 2), int(y - q.height / 2); bb = q.getbbox()
        if not bb or X + bb[0] < 6 or Y + bb[1] < 6 or X + bb[2] > N - 6 or Y + bb[3] > N - 6 or X < 0 or Y < 0: continue
        al = q.split()[3].filter(ImageFilter.GaussianBlur(4)).point(lambda t: int(t * .5)); base = im.crop((X, Y, X + q.width, Y + q.height)); ba = base.split()[3]
        dark = Image.composite(Image.new('RGBA', q.size, (10, 16, 6, 255)), base, al); dark.putalpha(ba); im.paste(dark, (X, Y)); im.alpha_composite(q, (max(0, X), max(0, Y)), (max(0, -X), max(0, -Y)))
    return im
sheet = Image.new('RGBA', (N * 2, N)); [sheet.paste(branch(s), (i * N, 0)) for i, s in enumerate((3, 12))]
v = np.asarray(sheet, float) / 255; m = v[..., 3] > .5; print('cover', m.mean().round(3)); lin = v[..., :3] ** 2.2; mean = lin[m].mean(0); lin = lin / mean * .42; lum = lin.mean(-1, keepdims=True); lin = lum + (lin - lum) * .8  # neutral: the game's palette gives the hue
rgb = np.clip(lin, 0, 1) ** (1 / 2.2)
# bleed colour outwards so distant mip levels have no dark rims
i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); rgb = rgb[i[0], i[1]]
Image.fromarray((np.dstack([rgb, v[..., 3]]) * 255).astype('uint8'), 'RGBA').save('public/assets/mat/leaf.webp', quality=88, method=6, exact=True)
d = f'{src}/Bark007/Bark007_1K-JPG_'; o = lambda n, k='RGB': np.asarray(Image.open(d + n + '.jpg').convert(k), float) / 255
c = o('Color') * (.35 + .65 * o('AmbientOcclusion', 'L')[..., None]); g = c.mean(-1, keepdims=True); c = g + (c - g) * .55; Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save('public/assets/mat/12_c.jpg', quality=88)
n = o('NormalGL'); Image.fromarray((np.dstack([n[..., 0], n[..., 1], o('Roughness', 'L')]) * 255).astype('uint8')).save('public/assets/mat/12_n.jpg', quality=90); print({f: os.path.getsize('public/assets/mat/' + f) // 1024 for f in ('leaf.webp', '12_c.jpg', '12_n.jpg')})
