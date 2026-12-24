import * as THREE from 'three';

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
export const hero = { ready: false, joints: {}, normal: null, mask: null, moves: null, big: null };
export async function loadHero(base) {
  if (hero.ready) return hero; const get = (f) => fetch(`${base}hero/${f}`), tex = async (f) => { const t = await new THREE.TextureLoader().loadAsync(`${base}hero/${f}`); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
  const [meta, bin, mm, mb, n, m, meta2, bin2, n2, m2] = await Promise.all([get('suit.json').then((r) => r.json()), get('suit.bin').then((r) => r.arrayBuffer()), get('moves.json').then((r) => r.json()), get('moves.bin').then((r) => r.arrayBuffer()), tex('n.jpg'), tex('m.jpg'), get('big.json').then((r) => r.json()), get('big.bin').then((r) => r.arrayBuffer()), tex('bn.jpg'), tex('bm.jpg')]);
  hero.joints = unpack(meta, bin); hero.big = { joints: unpack(meta2, bin2), normal: n2, mask: m2 };
  hero.moves = new Moves(mm, mb); hero.normal = n; hero.mask = m; hero.ready = true; return hero;
}
function unpack(meta, bin) {
  const out = {}; for (const [j, h] of Object.entries(meta)) {
    let at = h.at; const V = h.v, next = (T, n) => { const a = new T(bin, at, n); at += Math.ceil((n * T.BYTES_PER_ELEMENT) / 4) * 4; return a; }, pos = next(Int16Array, V * 3), nor = next(Int16Array, V * 3), uv = next(Uint16Array, V * 2), id = next(Uint8Array, V * 2), tri = next(Uint16Array, h.t * 3);
    out[j] = { V, pos, nor, uv, id, tri, plates: h.plates };
  }
  return out;
}
const made = new Map();
/** Geometry for one joint, made once and shared by every suit. side -1 mirrors it. light: only the lamps, or everything else. */
export function limb(j, side, light, big = false) {
  const key = `${big}|${j}|${side}|${light}`; if (made.has(key)) return made.get(key); const want = light ? (t) => t === 4 : (t) => t < 4, h = (big ? hero.big : hero).joints[j]; if (!h) return null; const g = new THREE.BufferGeometry(), P = new Float32Array(h.V * 3), N = new Float32Array(h.V * 3), U = new Float32Array(h.V * 2), A = new Float32Array(h.V * 2), C = new Float32Array(h.V * 4), I = [];
  for (let i = 0; i < h.V; i++) { for (let e = 0; e < 3; e++) { const s = e ? 1 : side; P[i * 3 + e] = (h.pos[i * 3 + e] / 32000) * s; N[i * 3 + e] = (h.nor[i * 3 + e] / 32767) * s; } U[i * 2] = h.uv[i * 2] / 65535; U[i * 2 + 1] = h.uv[i * 2 + 1] / 65535; A[i * 2] = h.id[i * 2] & 127; A[i * 2 + 1] = h.id[i * 2] > 127 ? -side : side; /* 128: the mirrored half of a part, which reads the same baked surface */ const p = h.plates[h.id[i * 2 + 1]]; C[i * 4] = p[1] * side; C[i * 4 + 1] = p[2]; C[i * 4 + 2] = p[3]; C[i * 4 + 3] = p[0].startsWith('u_') || p[0].endsWith('_d') || p[0] === 'neck' || p[0] === 'palm' || p[0] === 'thumb' ? -1 : (h.id[i * 2 + 1] * 0.618034 + side * 0.21 + 1) % 1; }
  for (let i = 0; i < h.tri.length; i += 3) { const a = h.tri[i], b = h.tri[i + 1], c = h.tri[i + 2]; if (!want(h.id[a * 2] & 127)) continue; if (side < 0) I.push(a, c, b); else I.push(a, b, c); }
  if (!I.length) { made.set(key, null); return null; } made.set(key, g); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aT', new THREE.BufferAttribute(A, 2)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setIndex(I); return g;
}
