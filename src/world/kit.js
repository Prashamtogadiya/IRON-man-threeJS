import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rocks, pebbles, textured, MAT } from '../core/assets.js';
import { part, buildParts, clamp } from '../core/util.js';
import { matte } from './sunshadow.js';
import { wreck } from './cars.js';
const M = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), I = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), CELL = 230;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), join = (l) => { const n = l.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k); return o; }); return mergeGeometries(n); };
/** Building pieces, one metre in size and standing on y = 0 unless noted. */
const SHAPE = {
  box: () => box(1, 1, 1, 0, 0.5, 0),
  pipe: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0), cone: () => new THREE.ConeGeometry(0.5, 1, 14).translate(0, 0.5, 0), bulb: () => new THREE.SphereGeometry(0.5, 8, 5), ball: () => new THREE.SphereGeometry(0.5, 20, 14), dome: () => new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 0, 1.5708), icicle: () => new THREE.ConeGeometry(0.5, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0),
  panel: () => join([box(0.2, 1, 1, -0.4, 0.5), box(0.2, 1, 1, 0.4, 0.5), box(0.6, 0.27, 1, 0, 0.135), box(0.6, 0.15, 1, 0, 0.925)]), // wall with a window hole
  beam: () => join([box(1, 0.16, 1, 0, 0.92), box(1, 0.16, 1, 0, 0.08), box(1, 0.68, 0.24, 0, 0.5)]), // steel girder lying along X
  gable: () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); },
  husk0: () => wreck('sedan', 1), husk1: () => wreck('suv', 2), husk2: () => wreck('sedan', 5), husk3: () => wreck('van', 3),
  palmT: () => { const l = []; for (let i = 0; i < 7; i++) { const t = i / 7, x = t * t * 0.12; l.push(new THREE.CylinderGeometry(0.02 - t * 0.006, 0.027 - t * 0.006, 0.15, 7).rotateZ(-t * 0.22).translate(x, 0.07 + t * 0.92, 0)); } return join(l); },
  palmL: (fine) => {
    if (fine) { const p = [], up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3(); for (let i = 0; i < 27; i++) { const a = i * 2.39996, tier = i / 26, rise = 0.62 - tier * 0.95, len = 0.33 + 0.07 * ((i * 5) % 7) / 7, at = (t, o) => o.set(0.12 + Math.cos(a) * len * (t - 0.22 * t * t * (1 + tier * 0.6)), 0.975 + 0.012 * (1 - tier) + rise * len * t - (0.62 + tier * 0.25) * len * t * t, Math.sin(a) * len * (t - 0.22 * t * t * (1 + tier * 0.6))), n = 19; s.set(-Math.sin(a), 0, Math.cos(a)); for (let j = 0; j < n; j++) { const t = (j + 0.8) / n; at(t, A); at(t + 0.06, B); d.copy(B).sub(A).normalize(); const L = 0.105 * Math.sin(Math.min(1, t * 0.86 + 0.16) * Math.PI) ** 0.7 + 0.012; for (const q of [-1, 1]) { T.copy(A).addScaledVector(s, q * L * 0.78).addScaledVector(d, L * 0.6).addScaledVector(up, -L * (0.28 + 0.22 * ((i * 3 + j) % 4))); W.copy(A).lerp(T, 0.45).addScaledVector(up, L * 0.12).addScaledVector(d, 0.0085); q > 0 ? p.push(...A, ...W, ...B.copy(A).addScaledVector(d, 0.013), ...A, ...T, ...W) : p.push(...A, ...B.copy(A).addScaledVector(d, 0.013), ...W, ...A, ...W, ...T); } if (j) { at((j - 0.2) / n, B); W.copy(A).addScaledVector(s, 0.0035); p.push(...B, ...A, ...W); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { d.fromBufferAttribute(N, i); if (d.y < 0) d.negate(); d.y += 0.5; d.normalize(); N.setXYZ(i, d.x, d.y, d.z); } return g; } // long narrow leaves that hang from bent ribs
    const p = [], cx = 0.12, cy = 0.985; for (let i = 0; i < 13; i++) { const a = i * 2.39996, up = 0.35 + 0.65 * ((i * 7) % 13) / 13, len = 0.34 + 0.08 * ((i * 5) % 7) / 7, at = (t) => [cx + Math.cos(a) * len * t, cy + up * 0.3 * t - 0.42 * t * t, Math.sin(a) * len * t], n = 11; for (let j = 0; j < n; j++) { const t = (j + 0.4) / n, A = at(t), B = at(t + 0.75 / n), w = 0.1 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 0.012; for (const s of [-1, 1]) { const tip = [A[0] - Math.sin(a) * w * s + Math.cos(a) * w * 0.55, A[1] - w * 0.42, A[2] + Math.cos(a) * w * s + Math.sin(a) * w * 0.55]; s > 0 ? p.push(...A, ...tip, ...B) : p.push(...A, ...B, ...tip); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; },
  reed: () => { const p = []; for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.08 + (i % 4) * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.6 + ((i * 5) % 7) * 0.06; p.push(x - 0.02, 0, z, x + 0.02, 0, z, x * 1.9, h, z * 1.9); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; },
  crate: () => { const g = [box(1, 1, 1, 0, 0.5, 0)]; for (let i = 0; i < 12; i++) for (const s of [-1, 1]) g.push(box(0.012, 0.86, 0.035, s * 0.505, 0.5, -0.46 + i * 0.0836)); return join(g); }, // shipping container, 1 m each way
  rock0: () => rocks[0], rock1: () => rocks[1], rock2: () => rocks[2], stone0: () => pebbles[0], stone1: () => pebbles[1], stone2: () => pebbles[2],
};
/** Collects pieces, then draws each kind once per part of the map, so anything out of view costs nothing. Everything placed also gets a collider. */
export class Kit {
  constructor(w) { this.w = w; this.F = w.physics; this.base = I; this.sets = new Map(); this.mats = {}; this.geos = {}; this.loose = {}; }
  mat(name, make) { return (this.mats[name] ??= make()); }
  /** A scanned surface. o: layer name, scale, top (layer on upward faces), rough, metal. */
  surface(name, { layer, scale = 0.2, top, topColor, rough = 0.95, metal = 0, tint = 1, vertexColors = false, normal = 1, extra = '', local = false, ...o }) { const d = this.w.detail; return this.mat(name, () => textured(matte(d, { roughness: rough, metalness: metal, vertexColors, ...o }), { layer: MAT[layer], top: top ? MAT[top] : -1, topColor, scale, tint, normal, extra, local, detail: d, key: name })); }
  /** Everything after this is placed relative to (x, y, z), turned by yaw and leaning by (lx, lz). */
  at(x, y, z, yaw = 0, lx = 0, lz = 0) { this.base = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lx, yaw, lz, 'YXZ')), new THREE.Vector3(1, 1, 1)); return this; }
  put(shape, mat, x, y, z, sx, sy, sz, rot = 0, color = 0xffffff, shade = 1, shadow = true) {
    if (typeof rot === 'number') Q.setFromEuler(E.set(0, rot, 0)); else if (rot.isQuaternion) Q.copy(rot); else Q.setFromEuler(E.set(rot[0], rot[1], rot[2], 'YXZ')); M.multiplyMatrices(this.base, L.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)));
    const e = M.elements, key = `${shape}|${mat}|${shadow}|${Math.floor(e[12] / CELL)}|${Math.floor(e[14] / CELL)}`; let l = this.sets.get(key); if (!l) this.sets.set(key, (l = { shape, mat, shadow, m: [], c: [] })); for (let i = 0; i < 16; i++) l.m.push(e[i]); C.set(color).multiplyScalar(shade); l.c.push(C.r, C.g, C.b); return M;
  }
  /** Solid box standing at (x, y, z). thin: draw it without a collider. */
  block(mat, x, y, z, sx, sy, sz, rot = 0, color = 0xffffff, shade = 1, solid = true, shape = 'box') { const m = this.put(shape, mat, x, y, z, sx, sy, sz, rot, color, shade); if (solid) this.solid(m, sx, sy, sz); return m; }
  solid(m, sx, sy, sz) { m.decompose(P, Q, S); const u = new THREE.Vector3(0, sy / 2, 0).applyQuaternion(Q); this.F.slab(P.x + u.x, P.y + u.y, P.z + u.z, sx / 2, sy / 2, sz / 2, Q); }
  /** A row of windows along X (or Z when side) with its middle at (x, y, z); out: which way they face. */
  panes(x, y, z, len, out = 1, side = false, { w = 0.95, h = 1.05, gap = 1.7, lit = 0.12, glow = 'warm', r = Math.random } = {}) { const n = Math.max(1, Math.floor(len / gap)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap; this.put('box', r() < lit ? glow : 'dark', side ? x + out * 0.03 : x + o, y, side ? z + o : z + out * 0.03, side ? 0.08 : w, h, side ? w : 0.08, 0, 0xffffff, 1, false); } }
  /** Railing around a rectangle at height y. */
  rail(x, y, z, sx, sz, color = 0xdfe3e6, mat = 'bare') { for (const [a, b, l, s] of [[0, sz / 2, sx, 0], [0, -sz / 2, sx, 0], [sx / 2, 0, sz, 1], [-sx / 2, 0, sz, 1]]) { for (const h of [0.55, 1.05]) this.put('box', mat, x + a, y + h, z + b, s ? 0.05 : l, 0.05, s ? l : 0.05, 0, color, 1, false); const n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i < n; i++) { const o = (i / n - 0.5) * l; this.put('box', mat, x + a + (s ? 0 : o), y, z + b + (s ? o : 0), 0.06, 1.08, 0.06, 0, color, 1, false); } } }
  /** Collider only, in local space. */
  wall(x, y, z, sx, sy, sz, yaw = 0) { this.solid(M.multiplyMatrices(this.base, L.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(1, 1, 1))), sx, sy, sz); }
  /** Tells the map, the far shadows and the monsters that something big stands here. */
  mass(x, y, z, sx, sy, sz, round = false) { P.set(x, y, z).applyMatrix4(this.base); this.w.buildings.push({ x: P.x, y: P.y, z: P.z, sx, sy, sz, round, plain: true, ghost: true, trim: 0 }); }
  /** Round bar from one point to another. */
  link(mat, ax, ay, az, bx, by, bz, r, color = 0xffffff, solid = false) { const d = new THREE.Vector3(bx - ax, by - ay, bz - az), l = d.length(); if (l < 1e-3) return; const q = new THREE.Quaternion().setFromUnitVectors(UP, d.multiplyScalar(1 / l)), m = this.put('pipe', mat, ax, ay, az, r, l + r * 0.3, r, q, color, 1, r > 0.3); if (solid) this.solid(m, r * 0.86, l, r * 0.86); }
  join(l) { return join(l); }
  /** One-off geometry in local space. solid: 'tri' follows the surface exactly, 'hull' wraps it. */
  mesh(mat, geo, solid = 'tri', shadow = true) { const g = geo.clone().applyMatrix4(this.base); (this.loose[`${mat}|${shadow}`] ??= { mat, shadow, l: [] }).l.push(g); const p = g.attributes.position.array; if (solid === 'hull') this.F.hull(new Float32Array(p)); else if (solid) this.F.tri(new Float32Array(p), g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: p.length / 3 }, (_, i) => i)); return g; }
  /** Scanned boulder with a matching solid shape. */
  boulder(mat, x, y, z, s, squash = 1, color = 0xffffff, shade = 1, seed = 0) { const k = Math.floor(seed * 2.999), big = s > 9, n = (big ? 'rock' : 'stone') + k, m = this.put(n, mat, x, y, z, s, s * squash, s, [(seed - 0.5) * 0.5, seed * 40, (seed * 7) % 1 * 0.4 - 0.2], color, shade); if (s > 1) { const p = (big ? rocks : pebbles)[k].attributes.position, st = big ? 5 : 1, out = new Float32Array(Math.ceil(p.count / st) * 3); for (let i = 0, j = 0; i < p.count; i += st) { P.fromBufferAttribute(p, i).applyMatrix4(m); out[j++] = P.x; out[j++] = P.y; out[j++] = P.z; } this.F.hull(out); } }
  build() {
    const { group } = this.w; this.fine ??= []; const tiny = new Set(['trim', 'iron', 'steel', 'cloth', 'bare']); // too small to miss in a wet street's reflection
    for (const { shape, mat, shadow, m, c } of this.sets.values()) { const n = m.length / 16, g = (this.geos[shape] ??= SHAPE[shape](this.w.detail)), o = new THREE.InstancedMesh(g, this.mats[mat], n); o.instanceMatrix.array.set(m); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c), 3); o.castShadow = shadow; o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); if (tiny.has(mat)) this.fine.push(o); }
    for (const { mat, shadow, l } of Object.values(this.loose)) for (const g of l) { const o = new THREE.Mesh(g, this.mats[mat]); o.castShadow = shadow; o.receiveShadow = true; group.add(o); }
    this.sets.clear(); this.loose = {}; this.base = I;
  }
}

/** A tower after the fire: bare columns, broken floors and walls with empty windows, all cut by one jagged break. Local space, standing at the origin. nx, nz: bays, n: floors. */
export function ruin(k, r, { nx = 5, nz = 5, n = 14, walls = 0.8, mat = 'concrete', color = 0xffffff, bay = 4.6, high = 3.5, cut = 1 }) {
  const X = (i) => (i - nx / 2) * bay, Z = (j) => (j - nz / 2) * bay, a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), K = [], steep = (0.35 + r() * 1.1) * cut, tone = 0.8 + r() * 0.35;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const d = ((i + 0.5) / nx - 0.5) * ca + ((j + 0.5) / nz - 0.5) * sa; K.push(clamp(Math.round(n * (1 - Math.max(0, d + 0.18) * steep) - r() * r() * 5 * cut), 1, n)); } const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : K[j * nx + i]);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const h = Math.max(at(i, j), at(i - 1, j), at(i, j - 1), at(i - 1, j - 1)); k.put('box', mat, X(i), -1, Z(j), 0.55, h * high + 1 + (r() < 0.5 ? r() * 2.6 : 0), 0.55, 0, color, tone * 0.85); if (h < n && r() < 0.6) for (let q = 0; q < 3; q++) k.put('box', 'steel', X(i) + (q - 1) * 0.16, h * high, Z(j), 0.05, 1.2 + r() * 1.8, 0.05, [r() * 0.5 - 0.25, r() * 6, r() * 0.5 - 0.25], 0x5a3a2a, 1, false); }
  for (let f = 1; f <= n; f++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (at(i, j) < f) continue; let e = i; while (e + 1 < nx && at(e + 1, j) >= f) e++; const w = (e - i + 1) * bay; k.put('box', mat, (X(i) + X(e + 1)) / 2, f * high - 0.3, Z(j) + bay / 2, w + 0.1, 0.34, bay + 0.1, 0, color, tone * (0.72 + r() * 0.2)); i = e; }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = at(i, j); k.wall(X(i) + bay / 2, -1, Z(j) + bay / 2, bay + 0.3, h * high + 1.05, bay + 0.3); // solid up to the floor you can see
    for (const [di, dj, yaw] of [[1, 0, 1.5708], [-1, 0, 1.5708], [0, 1, 0], [0, -1, 0]]) { const o = at(i + di, j + dj), cx = X(i) + bay / 2 + (di * bay) / 2, cz = Z(j) + bay / 2 + (dj * bay) / 2, edge = i + di < 0 || j + dj < 0 || i + di >= nx || j + dj >= nz;
      if (edge) for (let f = 0; f < h; f++) { if (r() > walls * clamp((h - f + 1.5) / 3)) continue; k.put('panel', mat, cx, f * high + 0.02, cz, bay - 0.5, high - 0.3, 0.26, yaw, color, tone * (0.86 + r() * 0.28)); }
      else if (o < h && r() < 0.3) { const f = h - Math.floor(r() * Math.min(2, h - o)); k.put('box', mat, cx + di * 1.3, f * high - 0.4, cz + dj * 1.3, bay * 0.8, 0.3, bay * 0.8, [dj * (0.7 + r() * 0.6), 0, -di * (0.7 + r() * 0.6)], color, tone * 0.8); } } }
  k.mass(0, 0, 0, nx * bay, n * high * 0.8, nz * bay); const R = Math.max(nx, nz) * bay * 0.5; // rubble below the break
  for (let i = 0; i < 26; i++) { const t = a + (r() - 0.5) * 2.2, d = R * (0.95 + r() * 0.85), s = 0.6 + r() * r() * 3.2; if (i % 4 === 0) k.block(mat, Math.cos(t) * d, -0.3, Math.sin(t) * d, 2 + r() * 3.5, 0.32, 1.6 + r() * 2.5, [r() * 0.9 - 0.45, r() * 6, r() * 0.9 - 0.45], color, tone * 0.8); else k.boulder(mat, Math.cos(t) * d, 0, Math.sin(t) * d, s, 0.7, color, tone * 0.75, r()); }
}
/** Bare steel frame that you can fly through. */
export function frame(k, r, { nx = 4, nz = 4, n = 12, bay = 5.4, high = 4, color = 0x6a4a3a }) {
  const X = (i) => (i - nx / 2) * bay, Z = (j) => (j - nz / 2) * bay; const H = (i, j) => Math.max(2, n - Math.floor(((i / nx) * 0.5 + (j / nz) * 0.5) * n * 0.6 + r() * 2)), h = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const v = H(i, j); h.push(v); k.block('steel', X(i), -1, Z(j), 0.42, v * high + 1 + r(), 0.42, 0, color, 0.8 + r() * 0.3); }
  const at = (i, j) => h[j * (nx + 1) + i]; for (let f = 1; f <= n; f++) { for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) if (Math.min(at(i, j), at(i + 1, j)) >= f && r() > 0.07) k.block('steel', (X(i) + X(i + 1)) / 2, f * high - 0.4, Z(j), bay, 0.4, 0.28, 0, color, 0.75 + r() * 0.3, true, 'beam'); for (let i = 0; i <= nx; i++) for (let j = 0; j < nz; j++) if (Math.min(at(i, j), at(i, j + 1)) >= f && r() > 0.07) k.block('steel', X(i), f * high - 0.4, (Z(j) + Z(j + 1)) / 2, bay, 0.4, 0.28, 1.5708, color, 0.75 + r() * 0.3, true, 'beam'); }
  for (let f = 0; f < n; f += 2) for (const [i, j, ax] of [[0, 0, 0], [nx - 1, nz, 0], [0, 0, 1], [nx, nz - 1, 1]]) if (ax ? Math.min(at(i, j), at(i, j + 1)) > f : Math.min(at(i, j), at(i + 1, j)) > f) { const l = Math.hypot(bay, high), t = Math.atan2(high, bay); k.put('beam', 'steel', ax ? X(i) : (X(i) + X(i + 1)) / 2, f * high + high / 2, ax ? (Z(j) + Z(j + 1)) / 2 : Z(j), l, 0.25, 0.2, ax ? [0, 1.5708, t] : [0, 0, t], color, 0.7); }
}
/** Ship's hull lofted from bow (+Z) to stern: [length, beam, depth]. y = 0 is the keel. */
export function hull(len, beam, depth, { paint = 0x7a2b22, side = 0x2f4a5c, line = 0.42, sheer = 0.22, box: full = 0.72 } = {}) {
  const n = 56, prof = [[0, 0], [0.62, 0.015], [0.93, 0.12], [1, 0.34], [1, 0.42], [1, 0.72], [1.02, 1]], m = prof.length, pos = [], col = [], idx = [], A = new THREE.Color(paint), B = new THREE.Color(side);
  for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * len, bow = clamp((t - full) / (1 - full)), st = clamp((0.12 - t) / 0.12), up = 1 + sheer * bow * bow + 0.06 * st; for (let s = -1; s <= 1; s += 2) prof.forEach(([a, b]) => { const flare = Math.pow(bow, 1.8), w = (1 - flare * (1 - 0.18 * b * b * (1 - bow))) * (1 - st * st * 0.35 * (1 - b)); const y = (b * up + (1 - b) * bow ** 3 * 0.45 + (1 - b) * st * 0.25) * depth; pos.push((s * a * w * beam) / 2, y, z + bow * bow * b * len * 0.045); const c = b < line ? A : B; col.push(c.r, c.g, c.b); }); }
  const R = m * 2; for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) for (let j = 0; j < m - 1; j++) { const a = i * R + s * m + j, b = a + 1, c = a + R, d = c + 1; if (s) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  for (let i = 0; i < n; i++) { const a = i * R + m - 1, b = i * R + 2 * m - 1; idx.push(a, b, a + R, b, b + R, a + R); } for (let j = 0; j < m - 1; j++) idx.push(j, m + j, j + 1, m + j, m + j + 1, j + 1);
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return crease(g, 0.6);
}
/** Smooth where the surface is nearly flat, sharp at real edges. */
export const crease = (g, angle = 0.6) => toCreasedNormals(g, angle);
/** Even points along a smooth path: [x, z, heading, distance so far]. */
export function walk(pts, step) { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = Math.max(2, Math.round(c.getLength() / step)), P2 = c.getSpacedPoints(n); return P2.map((p, i) => { const a = P2[Math.max(0, i - 1)], b = P2[Math.min(n, i + 1)]; return [p.x, p.z, Math.atan2(b.x - a.x, b.z - a.z), i * step]; }); }
/** A picture of the ground, 1.6 km wide: red is road surface, green is anything else the land shader wants to know. */
export class Paint {
  constructor() { const c = (this.c = document.createElement('canvas')); c.width = c.height = 1024; const g = (this.g = c.getContext('2d')); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.setTransform(0.64, 0, 0, 0.64, 512, 512); g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; }
  line(pts, w, color = '#f00') { const { g } = this; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
  disc(x, z, r, color = '#f00') { const { g } = this; g.fillStyle = color; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); }
  rect(x, z, w, d, yaw = 0, color = '#f00') { const { g } = this; g.save(); g.translate(x, z); g.rotate(-yaw); g.fillStyle = color; g.fillRect(-w / 2, -d / 2, w, d); g.restore(); }
  done() { const t = new THREE.CanvasTexture(this.c); t.flipY = false; t.anisotropy = 4; return t; }
}
