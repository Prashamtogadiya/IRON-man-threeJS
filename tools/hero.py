"""Builds the hero suit: python tools/hero.py [out folder]. With MODEL=colossus in the environment it builds the giant one instead. Needs Blender 5 (set BLENDER to its path) and Pillow.
Shapes are in tools/blender/suit.py and colossus.py. The fine parts are cut in three processes and kept in a cache, so a small change is quick."""
import os, sys, glob, time, subprocess, tempfile
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../public/assets/hero')); BIG = os.environ.get('MODEL') == 'colossus'; TMP = os.path.join(tempfile.gettempdir(), 'riftward-big' if BIG else 'riftward-suit'); NAMES = ('bn.jpg', 'bm.jpg', 'big.bin', 'big.json') if BIG else ('n.jpg', 'm.jpg', 'suit.bin', 'suit.json'); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
EXE = os.environ.get('BLENDER') or next(iter(sorted(glob.glob(os.path.expanduser('~/Blender/app/*/blender.exe')), reverse=True)), 'blender')
def go(*a): return subprocess.Popen([EXE, '-b', '--factory-startup', '--offline-mode', '--python-exit-code', '3', '-P', os.path.join(HERE, 'blender/make.py'), '--', *map(str, a)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
def end(P):
    for p in P:
        o = p.communicate()[0]; print('\n'.join(l[:300] for l in o.split('\n') if ' s' in l and l[:1].isdigit() or l.startswith('cut') or 'Error' in l or 'File "' in l or p.returncode and l.strip()))
        if p.returncode: sys.exit('Blender stopped with an error')
t = time.time(); end([go('cut', TMP, i, 3) for i in range(3)]); end([go('sheet', TMP, TMP)]); z = np.load(f'{TMP}/sheet.npz'); d = np.clip(z['d'], -1, 1); d = np.sign(d) * np.sqrt(np.abs(d)) # small bends get more of the 8 bits
Image.fromarray((128 + d * 127).round().clip(0, 255).astype(np.uint8)).save(f'{OUT}/{NAMES[0]}', quality=88 if BIG else 93, subsampling=0); Image.fromarray((z['m'] * 255).round().clip(0, 255).astype(np.uint8)).save(f'{OUT}/{NAMES[1]}', quality=84 if BIG else 88, subsampling=0)
for f, to in zip(('suit.bin', 'suit.json'), NAMES[2:]): open(f'{OUT}/{to}', 'wb').write(open(f'{TMP}/{f}', 'rb').read())
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in NAMES}, 'KB', round(time.time() - t, 1), 's')
