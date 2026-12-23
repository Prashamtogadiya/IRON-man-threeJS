"""Packs each person's three pictures (body, head, hair) into one small sheet for public/assets/crowd.
python tools/crowd.py <folder with avatars> [output folder]   (needs pillow, numpy)"""
import sys, os, glob
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'public/assets/crowd'
for name in sorted(os.listdir(src)):
    pic = lambda k: Image.open(glob.glob(os.path.join(src, name, f'*_{k}_color.tga'))[0])
    rgb = Image.new('RGB', (1280, 768)); a = Image.new('L', (1280, 768), 255)
    rgb.paste(pic('body').convert('RGB').resize((768, 768), Image.LANCZOS), (0, 0)); rgb.paste(pic('head').convert('RGB').resize((512, 512), Image.LANCZOS), (768, 0))
    if not glob.glob(os.path.join(src, name, '*_opacity_color.tga')): hair = Image.new('RGBA', (512, 256))
    else: hair = pic('opacity').convert('RGBA').resize((512, 256), Image.LANCZOS)
    rgb.paste(hair.convert('RGB'), (768, 512)); a.paste(hair.getchannel('A'), (768, 512))
    rgb.putalpha(a); rgb.save(os.path.join(out, name + '.webp'), quality=80, method=6, exact=True)
