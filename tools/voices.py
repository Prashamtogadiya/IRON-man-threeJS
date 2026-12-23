"""Records every line of src/core/lines.js into public/assets/vo with an open voice model that runs on this computer.

Needs: pip install kokoro-onnx soundfile, plus the two model files from
https://github.com/thewh1teagle/kokoro-onnx/releases (kokoro-v1.0.onnx or the fp16 one, and voices-v1.0.bin). The model is Apache-2.0.
Run: node tools/voices.mjs > lines.json ; python tools/voices.py <model.onnx> <voices.bin> lines.json public/assets/vo
Lines already recorded are kept; delete a file to record it again."""
import json, os, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

model, voices, lines, out = sys.argv[1:5]
k = Kokoro(model, voices); os.makedirs(out, exist_ok=True)
def mix(*parts): return sum(k.get_voice_style(n) * w for n, w in parts).astype(np.float32)
WHO = {'suit': (mix(('bm_george', .75), ('bm_lewis', .25)), 1.06, 'en-gb'), 'juno': (mix(('af_heart', 1)), 1.08, 'en-us'), 'vesper': (mix(('bf_emma', .7), ('af_bella', .3)), 1.06, 'en-gb'), 'vael': (mix(('am_onyx', .6), ('bm_lewis', .4)), .9, 'en-gb')}
for i, (who, text, name) in enumerate(json.load(open(lines, encoding='utf8'))):
    path = os.path.join(out, name + '.ogg')
    if os.path.exists(path): continue
    style, speed, lang = WHO[who]; a, rate = k.create(text, voice=style, speed=speed, lang=lang); a = np.asarray(a, np.float32)
    on = np.where(np.abs(a) > .012)[0]; a = a[max(0, on[0] - int(.03 * rate)): on[-1] + int(.12 * rate)]
    loud = np.sqrt(np.mean(np.square(a[np.abs(a) > .02]))); a = np.tanh(a * .16 / loud * 1.1) / 1.1
    n = int(.02 * rate); a[-n:] *= np.linspace(1, 0, n); sf.write(path, a, rate, format='OGG', subtype='VORBIS', compression_level=.55)
    print(i, who, round(len(a) / rate, 1), text[:50], flush=True)
want = [x[2] for x in json.load(open(lines, encoding='utf8'))]
for f in os.listdir(out):
    if f.endswith('.ogg') and f[:-4] not in want: os.remove(os.path.join(out, f))
json.dump(want, open(os.path.join(out, 'index.json'), 'w'))
