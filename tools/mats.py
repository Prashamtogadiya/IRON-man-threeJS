"""Packs scanned ground materials (Poly Haven, CC0) into the game's layers: <layer>_c.jpg is colour x shade, <layer>_n.jpg is normal xy and roughness.
python tools/mats.py <folder with <name>_diffuse/_nor_gl/_rough/_ao.jpg>"""
import sys, os, numpy as np
from PIL import Image
LAYERS = {10: 'snow_02', 11: 'rock_ground_02', 13: 'asphalt_02', 14: 'concrete_pavement_02', 15: 'forest_leaves_03', 16: 'rust_coarse_01', 17: 'large_square_pattern_01', 18: 'mud_cracked_dry_riverbed_002', 19: 'granite_tile_04'}
src = sys.argv[1]
for i, n in LAYERS.items():
    o = lambda k, m='RGB': np.asarray(Image.open(f'{src}/{n}_{k}.jpg').convert(m), 'float32') / 255
    ao = o('ao', 'L')[..., None] if os.path.exists(f'{src}/{n}_ao.jpg') else 1
    c = o('diffuse') * (.35 + .65 * ao); m = o('nor_gl')
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save(f'public/assets/mat/{i}_c.jpg', quality=88)
    Image.fromarray((np.dstack([m[..., 0], m[..., 1], o('rough', 'L')]) * 255).astype('uint8')).save(f'public/assets/mat/{i}_n.jpg', quality=88)
    print(i, n, [os.path.getsize(f'public/assets/mat/{i}_{k}.jpg') // 1024 for k in 'cn'])
