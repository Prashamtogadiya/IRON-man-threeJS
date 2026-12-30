// Lists every spoken line with its file name, for voices.py.
import { allLines, lineId } from '../src/core/lines.js';
import { readFileSync } from 'node:fs';
// The scenes are written in src/game/scenes.js; that file needs a browser, so its lines are read from the text.
const scenes = [...readFileSync(new URL('../src/game/scenes.js', import.meta.url), 'utf8').matchAll(/\['(suit|juno|vesper|vael)', '([^']+)'\]/g)].map((m) => [m[1], m[2]]);
console.log(JSON.stringify([...allLines(), ...scenes].filter(([w, t], i, l) => l.findIndex((q) => q[0] === w && q[1] === t) === i).map(([w, t]) => [w, t, lineId(w, t)])));
