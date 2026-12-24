"""Packs the bark of palm trunks from a scan (ambientCG, CC0). python tools/bark.py <folder with Bark007>"""
import sys, os
import numpy as np
from PIL import Image
src = sys.argv[1]
d = f'{src}/Bark007/Bark007_1K-JPG_'; o = lambda n, k='RGB': np.asarray(Image.open(d + n + '.jpg').convert(k), float) / 255
c = o('Color') * (.35 + .65 * o('AmbientOcclusion', 'L')[..., None]); g = c.mean(-1, keepdims=True); c = g + (c - g) * .55; Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save('public/assets/mat/12_c.jpg', quality=88)
n = o('NormalGL'); Image.fromarray((np.dstack([n[..., 0], n[..., 1], o('Roughness', 'L')]) * 255).astype('uint8')).save('public/assets/mat/12_n.jpg', quality=90); print({f: os.path.getsize('public/assets/mat/' + f) // 1024 for f in ('12_c.jpg', '12_n.jpg')})
