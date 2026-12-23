// Lists every spoken line with its file name, for voices.py.
import { allLines, lineId } from '../src/core/lines.js';
console.log(JSON.stringify(allLines().map(([w, t]) => [w, t, lineId(w, t)])));
