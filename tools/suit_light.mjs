// The hero's suit for the Low setting (about a quarter of the triangles) and for display stands seen from some way off (about a sixteenth): same places on the pictures, same plates.   node tools/suit_light.mjs   Reads and writes public/assets/hero.
import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'; import { readFileSync, writeFileSync } from 'node:fs';
await S.ready; const DIR = new URL('../public/assets/hero/', import.meta.url), meta = JSON.parse(readFileSync(new URL('suit.json', DIR))), bin = readFileSync(new URL('suit.bin', DIR)), buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
for (const [name, face, helm, rest, err] of [['low', 0.72, 0.5, 0.22, 0.004], ['far', 0.16, 0.12, 0.05, 0.012]]) {
const head = {}, parts = []; let at = 0, was = 0, now = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); parts.push(b); at += b.length; const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } };
for (const [j, h] of Object.entries(meta)) {
  let p = h.at; const V = h.v, next = (T, n) => { const a = new T(buf, p, n); p += Math.ceil((n * T.BYTES_PER_ELEMENT) / 4) * 4; return a; }, pos = next(Int16Array, V * 3), nor = next(Int16Array, V * 3), uv = next(Uint16Array, V * 2), id = next(Uint8Array, V * 2), tri = Uint32Array.from(next(Uint16Array, h.t * 3));
  const P = Float32Array.from(pos, (x) => x / 32000), A = new Float32Array(V * 5); for (let i = 0; i < V; i++) { for (let e = 0; e < 3; e++) A[i * 5 + e] = nor[i * 3 + e] / 32767; A[i * 5 + 3] = uv[i * 2] / 65535; A[i * 5 + 4] = uv[i * 2 + 1] / 65535; }
  const want = Math.floor((tri.length * (j === 'face' ? face : j === 'head' ? helm : rest)) / 3) * 3, [ix] = S.simplifyWithAttributes(tri, P, 3, A, 5, [0.05, 0.05, 0.05, 0.12, 0.12], null, want, err / S.getScale(P, 3), []);
  const map = new Int32Array(V).fill(-1), keep = []; for (const a of ix) if (map[a] < 0) { map[a] = keep.length; keep.push(a); } const n = keep.length, pick = (T, a, w) => { const o = new T(n * w); keep.forEach((s, i) => { for (let e = 0; e < w; e++) o[i * w + e] = a[s * w + e]; }); return o; };
  head[j] = { ...h, at, v: n, t: ix.length / 3 }; put(pick(Int16Array, pos, 3)); put(pick(Int16Array, nor, 3)); put(pick(Uint16Array, uv, 2)); put(pick(Uint8Array, id, 2)); put(Uint16Array.from(ix, (a) => map[a])); was += h.t; now += ix.length / 3;
}
writeFileSync(new URL(`suit_${name}.bin`, DIR), Buffer.concat(parts)); writeFileSync(new URL(`suit_${name}.json`, DIR), JSON.stringify(head)); console.log(name, 'triangles', was, '->', now, ', bytes', bin.length, '->', at);
}
