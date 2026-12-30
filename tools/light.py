"""Small versions of the game's pictures for the Low setting: half the width and height, written to public/assets/s with the same names.
  python tools/light.py          only what is missing or older than its original
Relief and masks stay JPEG without colour thinning, because every channel means something of its own. Needs Pillow."""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'assets'); OUT = os.path.join(ROOT, 's')
SETS = {'foes': 0.5, 'army': 0.5, 'deep': 0.5, 'plants': 0.5, 'mat': 512, 'home': 512, 'hero': 0.5, 'crowd': 0.5, 'props': 0.5, 'missions': 0.5}
SKIP = {'home/hall_light.jpg', 'missions/jet.jpg', 'missions/fire.jpg', 'missions/warhead.jpg', 'missions/starfall.jpg', 'missions/train.jpg', 'missions/race.jpg', 'missions/chase.jpg', 'missions/ace.jpg'}
def one(job):
    rel, size = job; src = os.path.join(ROOT, rel); dst = os.path.join(OUT, rel)
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src): return rel, os.path.getsize(src), os.path.getsize(dst)
    im = Image.open(src); w = size if size > 1 else max(4, int(im.width * size)); h = size if size > 1 else max(4, int(im.height * size)); im = im.resize((int(w), int(h)), Image.LANCZOS) if im.mode != 'P' else im.convert('RGBA').resize((int(w), int(h)), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if rel.endswith('.webp'): im.save(dst, quality=84, method=6, exact=False)
    else: im.convert('RGB' if im.mode != 'L' else 'L').save(dst, quality=84, subsampling=0, optimize=True, progressive=True)
    return rel, os.path.getsize(src), os.path.getsize(dst)
jobs = [(f'{d}/{f}', s) for d, s in SETS.items() for f in sorted(os.listdir(os.path.join(ROOT, d))) if f.endswith(('.jpg', '.webp')) and f'{d}/{f}' not in SKIP]
with ThreadPoolExecutor(4) as ex: done = list(ex.map(one, jobs))
sums = {}
for r, a, b in done: d = r.split('/')[0]; x = sums.setdefault(d, [0, 0]); x[0] += a; x[1] += b
for d, (a, b) in sums.items(): print(f'{d}: {a / 1e6:.1f} -> {b / 1e6:.1f} MB')
print(f'all: {sum(a for a, _ in sums.values()) / 1e6:.1f} -> {sum(b for _, b in sums.values()) / 1e6:.1f} MB, {len(done)} files')
