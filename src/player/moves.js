import * as THREE from 'three';
import { at, bin, group, json } from '../core/depot.js';

/** Captured human movement (Universal Animation Library by Quaternius, CC0), already fitted to the suit's joints. */
export class Moves {
  constructor(meta, buf) { this.order = meta.order; this.clips = meta.clips; this.n = meta.order.length; this.data = new Int16Array(buf); this.w = this.n * 4 + 3; for (const c of Object.values(this.clips)) c.at /= 2; }
  /** Add one clip at time t (seconds) into a blend with weight w. */
  mix(B, name, t, w) {
    if (w <= 0.001) return; const c = this.clips[name], D = this.data, W = this.w, f = (c.loop ? (((t / c.t) % 1) + 1) % 1 : Math.min(1, Math.max(0, t / c.t))) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), k = f - i, a = c.at + i * W, b = a + W, q = B.q, s = w / 32767;
    for (let j = 0; j < this.n; j++) { const o = j * 4; let d = 0; for (let e = 0; e < 4; e++) d += q[o + e] * D[a + o + e]; const g = d < 0 ? -s : s; for (let e = 0; e < 4; e++) q[o + e] += (D[a + o + e] * (1 - k) + D[b + o + e] * k) * g; }
    for (let e = 0; e < 3; e++) B.h[e] += (D[a + W - 3 + e] * (1 - k) + D[b + W - 3 + e] * k) * s;
  }
  blank() { return { q: new Float32Array(this.n * 4), h: [0, 0, 0] }; }
  clear(B) { B.q.fill(0); B.h[0] = B.h[1] = B.h[2] = 0; return B; }
  /** Read one joint out of a blend. */
  read(B, j, out) { const o = j * 4, q = B.q; return out.set(q[o], q[o + 1], q[o + 2], q[o + 3]).normalize(); }
}

/** The sculpted suit: geometry per joint, two baked sheets, and the movement clips. */
export const hero = { ready: false, joints: {}, normal: null, mask: null, moves: null, big: null, far: null };
const sheet = async (f, small) => { const t = await new THREE.TextureLoader().loadAsync(at(`hero/${f}`, small)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
/** A sharper picture in the place of the one that is in use. */
const swap = (old, t) => { if (!old) return t; old.image = t.image; old.dispose(); old.needsUpdate = true; return old; };
export async function loadHero(small) {
  const [n, m] = await Promise.all([sheet('n.jpg', small), sheet('m.jpg', small)]); hero.normal = swap(hero.normal, n); hero.mask = swap(hero.mask, m); const body = small ? 'hero/suit_low' : 'hero/suit'; if (hero.ready && (small || !hero.light)) return;
  if (hero.ready) { hero.joints = unpack(...(await Promise.all([json(`${body}.json`), bin(`${body}.bin`)]))); hero.light = false; for (const [key, g] of [...made]) { const [big, j, side, light] = key.split('|'); if (big !== 'false' || !g) continue; made.delete(key); const n = limb(j, +side, light === 'true'); const { two } = g.userData; g.dispose(); g.copy(n); made.set(key, g); if (two) halves(g, two); } return; }
  const [meta, buf, mm, mb] = await Promise.all([json(`${body}.json`), bin(`${body}.bin`), json('hero/moves.json'), bin('hero/moves.bin')]); hero.light = small; hero.joints = unpack(meta, buf); hero.moves = new Moves(mm, mb); hero.ready = true;
}
/** The suit for display stands seen from some way off. */
export async function loadFar() { hero.far ??= { joints: unpack(...(await Promise.all([json('hero/suit_far.json'), bin('hero/suit_far.bin')]))) }; }
/** Colossus. */
group('big', async (small) => { const [n, m] = await Promise.all([sheet('bn.jpg', small), sheet('bm.jpg', small)]); if (hero.big) { swap(hero.big.normal, n); swap(hero.big.mask, m); return; } const [meta, buf] = await Promise.all([json('hero/big.json'), bin('hero/big.bin')]); hero.big = { joints: unpack(meta, buf), normal: n, mask: m }; });
function unpack(meta, bin) {
  const out = {}; for (const [j, h] of Object.entries(meta)) {
    let at = h.at; const V = h.v, next = (T, n) => { const a = new T(bin, at, n); at += Math.ceil((n * T.BYTES_PER_ELEMENT) / 4) * 4; return a; }, pos = next(Int16Array, V * 3), nor = next(Int16Array, V * 3), uv = next(Uint16Array, V * 2), id = next(Uint8Array, V * 2), tri = next(Uint16Array, h.t * 3);
    out[j] = { V, pos, nor, uv, id, tri, plates: h.plates };
  }
  return out;
}
const made = new Map();
/** Where each joint lies in the standing body. */
const REST = { legs: [0, 0, 0], torso: [0, 0.12, 0], chest: [0, 0.32, 0], head: [0, 0.655, 0.012], face: [0, 0.655, 0.012], fin: [0.108, 0.568, -0.136], arm: [0.214, 0.535, -0.012], fore: [0.214, 0.235, -0.012], hand: [0.214, -0.04, -0.012], fing: [0.214, -0.122, -0.012], tip: [0.214, -0.165, -0.012], thigh: [0.098, -0.01, 0], shin: [0.098, -0.485, 0], foot: [0.098, -0.955, 0] };
/** How far the armour has to flow from the reactor to a point, along the body: over the chest, down arms and legs, over the back of the head, the face last. 0 at the reactor, 1 in the middle of the face. */
export function flow(j, x, y, z) {
  const [ox, oy, oz] = REST[j]; x = Math.abs(x + ox); y += oy; z += oz; let d;
  if (j === 'face') d = 1.17 + 0.13 * Math.max(0, 1 - Math.hypot(x / 0.062, (y - 0.765) / 0.1));
  else if (j === 'head') d = 0.62 + 0.42 * Math.min(1, Math.max(0, (z + 0.12) / 0.22)) + 0.55 * Math.max(0, y - 0.68);
  else if (/^(arm|fore|hand|fing|tip)$/.test(j)) d = 0.25 + (0.6 - y) * 0.86; else if (/^(thigh|shin|foot)$/.test(j)) d = 0.5 + Math.max(0, -y) * 0.66 + Math.max(0, 0.05 - z) * 0.35;
  else { d = Math.hypot(x, y - 0.478); if (d < 0.0585 && z > 0.1 && j === 'chest') return -1; /* the reactor itself is always there */ d += Math.max(0, 0.13 - z) * 0.75; }
  return Math.min(1, d / 1.3);
}
/** The head in two pieces: the front of the inner helmet leaves with the faceplate. old: fill these again instead of making new ones. */
export function halves(g, old = null) {
  const h = hero.joints.head, I = g.index.array, A = [], B = []; for (let i = 0; i < I.length; i += 3) (h.plates[h.id[I[i] * 2 + 1]][0] === 'u_head' ? B : A).push(I[i], I[i + 1], I[i + 2]);
  return (g.userData.two = [A, B].map((ix, i) => { const n = old?.[i] ?? new THREE.BufferGeometry(); if (old) n.dispose(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(ix); return n; }));
}
/** Geometry for one joint, made once and shared by every suit. side -1 mirrors it. light: only the lamps, or everything else. */
export function limb(j, side, light, big = false) {
  const key = `${big}|${j}|${side}|${light}`; if (made.has(key)) return made.get(key); const want = light ? (t) => t === 4 : (t) => t < 4, h = (big === 'far' ? hero.far : big ? hero.big : hero).joints[j]; if (!h) return null; const g = new THREE.BufferGeometry(), P = new Float32Array(h.V * 3), N = new Float32Array(h.V * 3), U = new Float32Array(h.V * 2), A = new Float32Array(h.V * 2), C = new Float32Array(h.V * 4), I = [];
  for (let i = 0; i < h.V; i++) { for (let e = 0; e < 3; e++) { const s = e ? 1 : side; P[i * 3 + e] = (h.pos[i * 3 + e] / 32000) * s; N[i * 3 + e] = (h.nor[i * 3 + e] / 32767) * s; } U[i * 2] = h.uv[i * 2] / 65535; U[i * 2 + 1] = h.uv[i * 2 + 1] / 65535; A[i * 2] = h.id[i * 2] & 127; A[i * 2 + 1] = h.id[i * 2] > 127 ? -side : side; /* 128: the mirrored half of a part, which reads the same baked surface */ const p = h.plates[h.id[i * 2 + 1]]; C[i * 4] = p[1] * side; C[i * 4 + 1] = p[2]; C[i * 4 + 2] = p[3]; C[i * 4 + 3] = p[0].startsWith('u_') || p[0].endsWith('_d') || p[0] === 'neck' || p[0] === 'palm' || p[0] === 'thumb' ? -1 : big === true ? (h.id[i * 2 + 1] * 0.618034 + side * 0.21 + 1) % 1 : flow(j, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
  for (let i = 0; i < h.tri.length; i += 3) { const a = h.tri[i], b = h.tri[i + 1], c = h.tri[i + 2]; if (!want(h.id[a * 2] & 127)) continue; if (side < 0) I.push(a, c, b); else I.push(a, b, c); }
  if (!I.length) { made.set(key, null); return null; } made.set(key, g); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aT', new THREE.BufferAttribute(A, 2)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setIndex(I); return g;
}
