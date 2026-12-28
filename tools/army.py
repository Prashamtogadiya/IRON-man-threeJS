"""Builds the Hollow Guard:  python tools/army.py [guard | lattice]   Needs Blender 5 (BLENDER = its path; RUN = words to put in front of the command), Pillow and node.
Shapes: tools/blender/guard.py, which also holds the cannon and rockets of the Goliath. Blender cuts the fine parts (kept in a cache), bakes them onto the light ones, and army_pack.mjs thins those out for a distance."""
import os, sys, glob, time, subprocess, tempfile, shlex
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); WHAT = sys.argv[1] if len(sys.argv) > 1 else 'guard'; OUT = os.path.join(HERE, '../public/assets/army'); TMP = os.environ.get('CACHE') or os.path.join(tempfile.gettempdir(), f'riftward-army-{WHAT}'); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
EXE = shlex.split(os.environ.get('RUN', '')) + [os.environ.get('BLENDER') or next(iter(sorted(glob.glob(os.path.expanduser('~/Blender/app/*/blender.exe')), reverse=True)), 'blender')]
def go(*a):
    p = subprocess.run([*EXE, '-b', '--factory-startup', '--offline-mode', '--python-exit-code', '3', '-P', os.path.join(HERE, 'blender/make.py'), '--', *map(str, a)], capture_output=True, text=True, errors='replace', env={**os.environ, 'MODEL': WHAT}); o = p.stdout + p.stderr
    print('\n'.join(l[:300] for l in o.split('\n') if ' s ' in l and l[:1].isdigit() or l.startswith('cut') or 'Error' in l or 'File "' in l or p.returncode and l.strip())[-6000:], flush=True)
    if p.returncode: sys.exit('Blender stopped with an error')
t = time.time()
if 'pack' not in sys.argv:
    go('cut', TMP, 0, 1); go('sheet', TMP, TMP); z = np.load(f'{TMP}/sheet.npz'); d = np.clip(z['d'], -1, 1); d = np.sign(d) * np.sqrt(np.abs(d))
    Image.fromarray((128 + d * 127).round().clip(0, 255).astype(np.uint8)).save(f'{OUT}/{WHAT}_n.jpg', quality=90, subsampling=0); Image.fromarray((z['m'] * 255).round().clip(0, 255).astype(np.uint8)).save(f'{OUT}/{WHAT}_m.jpg', quality=85, subsampling=1)
subprocess.run(['node', os.path.join(HERE, 'army_pack.mjs'), TMP, OUT, WHAT], check=True); print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)}, 'KB', round(time.time() - t, 1), 's')
