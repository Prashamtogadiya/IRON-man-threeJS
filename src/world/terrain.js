import * as THREE from 'three';
import { CITY } from '../config.js';
import { clamp, smooth, lerp } from '../core/util.js';
import { drop, SHEET } from './pavement.js';
import { erode, slump, hollows } from './erode.js';

const h2 = (x, y, s) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), f), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), f), g); }
export const fbm = (x, y, s, o = 4) => { let a = 0.5, t = 0, n = 0; for (let i = 0; i < o; i++) { t += a * noise(x, y, s + i); n += a; a *= 0.5; x = x * 2.03 + 17; y = y * 2.03 - 9; } return t / n; };
const ridge = (x, y, s, o = 5) => { let a = 0.5, t = 0, n = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(noise(x, y, s + i) * 2 - 1); r *= r; t += a * r * w; n += a; w = clamp(r * 1.6); a *= 0.5; x = x * 2.07 + 11; y = y * 2.07 + 5; } return t / n; };

/** Mountain chains: each size of ridge runs in its own direction, and all are bent a little, so no line follows the grid. */
const peaks = (x, z, s) => { const u = x + (noise(x * 0.9 + 3, z * 0.9, s + 20) - 0.5) * 0.7, v = z + (noise(x * 0.9 + 8, z * 0.9 + 5, s + 21) - 0.5) * 0.7; let a = 0.5, t = 0, n = 0, w = 1, p = u, q = v; for (let i = 0; i < 5; i++) { let r = 1 - Math.abs(noise(p, q, s + i) * 2 - 1); r *= r; t += a * r * w; n += a; w = clamp(r * 1.6); a *= 0.5; [p, q] = [(p * 0.8 - q * 0.6) * 2.07 + 11, (p * 0.6 + q * 0.8) * 2.07 + 5]; } return t / n; };

/** Distance from any point to a smooth path; 60 m and beyond all count as 60. */
export function track(pts, n = 70, reach = 60) {
  const L = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(n).map((p) => [p.x, p.z]);
  const near = new Map(), W = 60; for (let i = 0; i < n; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1]; for (let u = Math.floor((Math.min(ax, bx) - reach) / W); u <= (Math.max(ax, bx) + reach) / W; u++) for (let v = Math.floor((Math.min(az, bz) - reach) / W); v <= (Math.max(az, bz) + reach) / W; v++) { const k = u * 4096 + v; near.has(k) ? near.get(k).push(i) : near.set(k, [i]); } }
  const f = (x, z) => { const l = near.get(Math.floor(x / W) * 4096 + Math.floor(z / W)); if (!l) return reach; let b = reach * reach; for (const i of l) { const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az, px = x - ax, pz = z - az, t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz)), qx = px - dx * t, qz = pz - dz * t; b = Math.min(b, qx * qx + qz * qz); } return Math.sqrt(b); }; f.points = L; return f;
}
/** Cinder Reach: a volcano, and two rivers of lava that leave it. */
export const VOLCANO = { x: -470, z: -540, R: 350, H: 318, r: 46, floor: 214 };
export const LAVA = [[[-330, -420], [-222, -300], [-196, -150], [-152, 10], [-64, 156], [92, 214], [262, 252], [430, 336], [640, 520], [900, 700]], [[-330, -420], [-130, -436], [60, -336], [212, -300], [332, -186], [520, -160], [760, -240], [980, -300]]].map((p) => track(p));
/** Sahrakan: a canyon through high ground, and the place where its wall was carved. */
export const CANYON = track([[-800, 330], [-560, 300], [-410, 372], [-250, 452], [-70, 408], [90, 470], [250, 440], [370, 520], [560, 480], [800, 560]], 70, 170);
export const CARVED = (() => { const P = CANYON.points, i = 37, [x, z] = P[i], [a, b] = P[i + 1], h = Math.atan2(a - x, b - z); return { x: x + Math.cos(h) * 17, z: z - Math.sin(h) * 17, yaw: h - Math.PI / 2 }; })();
/** Cryon Drift: where the ice cliff runs, and the ravine cut through the glacier behind it. */
export const coast = (x) => -218 + 52 * Math.sin(x / 150 + 1) + 26 * Math.sin(x / 61);
export const RAVINE = track([[-420, -140], [-338, -262], [-216, -372], [-60, -432], [118, -428], [262, -352], [350, -222], [430, -110]]);
export const TOWN = { x: -340, z: 170, r: 150 };

/** Height in metres for each kind of land. The middle stays flat for the gate. */
const SHAPES = {
  city(x, z, s) { const m = Math.max(Math.abs(x), Math.abs(z)) - (CITY.HALF + CITY.ROAD / 2 + 14); if (m <= 0) return 0; const e = smooth(m / 150), far = smooth((Math.hypot(x, z) - 860) / 520); return e * fbm(x / 170, z / 170, s) * 34 * smooth(m / 60) + far * (40 + peaks(x / 420, z / 420, s + 9) * 330); },
  bay(x, z, s) { // the same city ground, with a river through it and the sea on one side
    const m = Math.max(Math.abs(x), Math.abs(z)) - (CITY.HALF + CITY.ROAD / 2 + 14), d = Math.abs(x - 215), wide = Math.abs(x) > 562, sea = wide ? smooth((z - 500) / 110) : z > 597 ? 1 : 0; if (sea >= 1) return -10.2; if (!wide && z > 533) return d < 31 ? -10.2 : -1.6; if (m <= 0) return d < 31 ? -10.2 : 0;
    const e = smooth(m / 150), away = smooth((330 - z) / 420), far = smooth((Math.hypot(x, z) - 860) / 520) * away; let h = e * fbm(x / 170, z / 170, s) * 34 * smooth(m / 60) * smooth((470 - z) / 200) + far * (40 + peaks(x / 420, z / 420, s + 9) * 330); if (z < -541) h = lerp(-10.2 + 14 * smooth((-z - 1020) / 240), h, smooth((d - 30 + 90 * fbm(x / 90, z / 90, s + 5) - 45) / (60 - (z + 541) * 0.85))); return lerp(h, -10.2, sea); // up in the hills it widens into a lake
  },
  dunes(x, z, s) {
    const r = Math.hypot(x, z), wx = x + (fbm(x / 210, z / 210, s) - 0.5) * 170, wz = z + (fbm(x / 210 + 9, z / 210, s + 3) - 0.5) * 120;
    const dune = (u, len) => { const p = u / len - Math.floor(u / len); return p < 0.68 ? smooth(p / 0.68) : 1 - smooth((p - 0.68) / 0.32); }; // long windward side, steep lee
    const big = dune(wx * 0.93 + wz * 0.37, 150) * (0.35 + 0.65 * fbm(x / 260, z / 260, s + 5)) * 25, small = dune(wx * 0.75 - wz * 0.5 + 40, 47) * 4.2 * fbm(x / 90, z / 90, s + 7);
    const far = smooth((r - 840) / 500); let h = smooth((r - 34) / 120) * (big + small); const e = CANYON(x, z);
    if (e < 170) { const mesa = 40 + fbm(x / 120, z / 120, s + 15) * 26, w = smooth((168 - e) / (46 + 40 * noise(x / 60, z / 60, s + 16))); h = lerp(h, mesa, w); if (e < 46) h = lerp(3 + noise(x / 18, z / 18, s) * 2, h, smooth((e - 12 - 9 * noise(x / 34, z / 34, s + 17)) / 15) * 0.55 + smooth((e - 27 - 6 * noise(x / 21, z / 21, s + 18)) / 10) * 0.45); } // two steps, like real canyon walls
    return h + far * (30 + peaks(x / 470, z / 470, s + 11) * 210);
  },
  ash(x, z, s) {
    const r = Math.hypot(x, z), k = smooth((r - 70) / 120), V = VOLCANO, d = Math.hypot(x - V.x, z - V.z); let h = (fbm(x / 150, z / 150, s, 5) * 34 - 13) * k + (fbm(x / 28, z / 28, s + 4, 3) * 3.4 - 1.7) * k; h = Math.max(h, -2.2 + h * 0.08);
    if (d < V.R) { const q = 1 - d / V.R, a = Math.atan2(z - V.z, x - V.x), g = (ridge(Math.cos(a) * 3.1 + d / 260, Math.sin(a) * 3.1 + 5, s + 6, 4) - 0.45) * 62 * q * (1 - q) * 2.2; h = h * (1 - smooth(q * 3)) + V.H * q ** 1.8 + g; if (d < V.r + 12) { const rim = V.H * (1 - V.r / V.R) ** 1.8 + 8; h = d < V.r ? lerp(V.floor - 6, rim, smooth((d / V.r - 0.45) / 0.55)) : lerp(rim, h, smooth((d - V.r) / 12)); } }
    const e = Math.min(LAVA[0](x, z), LAVA[1](x, z)); if (e < 46) h = Math.min(h, lerp(-6.2, h, smooth((e - 11 - 5 * noise(x / 23, z / 23, s + 8)) / 24)));
    const far = smooth((r - 850) / 480); return h + far * (30 + peaks(x / 380, z / 380, s + 12) * 270);
  },
  ice(x, z, s) {
    const r = Math.hypot(x, z), k = smooth((r - 66) / 90), c = coast(x) - z; let h = fbm(x / 40, z / 40, s, 3) * 0.7 * k;
    const pr = ridge(x / 105, z / 105, s + 2, 4); h += smooth((pr - 0.6) / 0.22) * 3.6 * k * (0.5 + 0.5 * noise(x / 60, z / 60, s + 7)); // pressure ridges
    if (z > 70 && r > 130) { const l = Math.abs(noise(x / 130, z / 95, s + 21) - 0.5); h = lerp(-2.9, h, smooth((l - 0.012) / 0.022)); } // open water between the floes
    const T = Math.hypot(x - TOWN.x, z - TOWN.z); if (T < TOWN.r + 90) h = Math.max(h, 0) + smooth(1 - (T - 40) / (TOWN.r + 50)) * (7.5 + fbm(x / 34, z / 34, s + 5, 3) * 5.5);
    if (c > -20) { const ramp = smooth(1 - Math.abs(x + 30) / 120), up = smooth(clamp((c + 4) / lerp(13, 260, ramp))), top = 44 + fbm(x / 190, z / 190, s + 3) * 36 + smooth((c - 160) / 500) * 90; h = lerp(h, top, up) + up * (1 - up) * (noise(x / 9, z / 9, s + 4) - 0.5) * 16; }
    const e = RAVINE(x, z); if (e < 40 && h > 3) h = lerp(3 + noise(x / 20, z / 20, s) * 1.6, h, smooth((e - 13 - 5 * noise(x / 26, z / 26, s + 8)) / 9));
    const far = smooth((r - 850) / 480); return h + far * (40 + peaks(x / 420, z / 420, s + 9) * 300) * lerp(1, 0.25, smooth((z - 60) / 420));
  },
  cosmic(x, z, s) {
    const r = Math.hypot(x, z), k = smooth((r - 36) / 90); let h = fbm(x / 200, z / 200, s, 5) * 62 - 26; const t = 9, q = h / t, f = q - Math.floor(q); h = lerp(h, (Math.floor(q) + smooth((f - 0.25) / 0.5)) * t, 0.62); // terraces
    h += fbm(x / 26, z / 26, s + 4, 3) * 2.4 - 1.2; const far = smooth((r - 860) / 480); return k * Math.max(h, -5 + h * 0.08) + far * peaks(x / 340, z / 340, s + 13) * 300;
  },
};

const CACHE = new Map();
/** Lets rain work on the part of a landform that mask(x, z, i) names. Returns the traces it leaves. */
function weather(h, w, cell, mask, drops) { const R = ((w - 1) * cell) / 2, m = new Float32Array(h.length); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) m[j * w + i] = mask(i * cell - R, j * cell - R, j * w + i); const flow = erode(h, w, cell, m, drops); slump(h, w, cell, m, 1.15); return { flow, hollow: hollows(h, w, cell) }; }
export class Terrain {
  constructor(shape, seed) {
    seed = 7; // one landform per kind of world, so revisits are instant
    this.flatInside = shape === 'city'; this.streets = shape === 'city' || shape === 'bay';
    this.cell = 5; this.n = 600; this.half = 1500; const { n, cell, half } = this, w = n + 1, hit = CACHE.get(shape); this.shape = shape; if (hit) { this.h = hit.h.slice(); this.aux = hit.aux; this.wide = hit.wide; return; }
    const H = this.h = new Float32Array(w * w), fn = SHAPES[shape];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) H[j * w + i] = fn(i * cell - half, j * cell - half, seed);
    this.aux = weather(H, w, cell, (x, z, i) => smooth((Math.hypot(x, z) - 835) / 110) * smooth((half - 12 - Math.max(Math.abs(x), Math.abs(z))) / 70) * (H[i] > -5 ? 1 : 0), 90000);
    { const c = 30, m = 400, v = m + 1, R = (m * c) / 2, h = new Float32Array(v * v); for (let j = 0; j < v; j++) for (let i = 0; i < v; i++) { const x = i * c - R, z = j * c - R, o = Math.max(Math.abs(x), Math.abs(z)) - half; if (o < -120) continue; const b = fn(x, z, seed); h[j * v + i] = b <= 0 ? b : lerp(b, clamp(b / 50) * (50 + peaks(x / 1250, z / 1250, 23) * 1050), smooth(o / 1500) * 0.85); } // the ranges behind, higher the further they are
      this.wide = { h, c, w: v, R, aux: weather(h, v, c, (x, z, i) => smooth((Math.max(Math.abs(x), Math.abs(z)) - half) / 240) * (h[i] > 0 ? 1 : 0), 42000) }; }
    CACHE.set(shape, { h: H.slice(), aux: this.aux, wide: this.wide });
  }
  /** Raise or lower the land to a level around a structure. */
  level(x, z, r, y) { const { cell, half, n } = this, w = n + 1, o = r + 16; for (let j = Math.floor((z - o + half) / cell); j <= (z + o + half) / cell; j++) for (let i = Math.floor((x - o + half) / cell); i <= (x + o + half) / cell; i++) { if (i < 0 || j < 0 || i > n || j > n) continue; const d = Math.hypot(i * cell - half - x, j * cell - half - z); const k = 1 - smooth((d - r) / 16); this.h[j * w + i] = lerp(this.h[j * w + i], y, k); } }
  /** Exactly the drawn surface under (x, z), so feet meet what is seen. Streets lie a little below the pavements. */
  at(x, z) { const y = this.raw(x, z); return y === 0 && this.streets && Math.abs(x) < SHEET && Math.abs(z) < SHEET ? -drop(x, z) : y; }
  raw(x, z) {
    const { cell, half, n, h } = this, w = n + 1, u = clamp((x + half) / cell, 0, n - 0.001), v = clamp((z + half) / cell, 0, n - 0.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * w + i;
    const a = h[k], d = h[k + 1], b = h[k + w], c = h[k + w + 1]; return f + g <= 1 ? a + (d - a) * f + (b - a) * g : c + (b - c) * (1 - f) + (d - c) * (1 - g);
  }
  /** What the rain left at a place: how hollow it is, and how much water passed. */
  trace(x, z, a) { const w = this.n + 1; return this.aux[a][clamp(Math.round((z + this.half) / this.cell), 0, this.n) * w + clamp(Math.round((x + this.half) / this.cell), 0, this.n)]; }
  normal(x, z, out) { const e = 1.5; return out.set(this.raw(x - e, z) - this.raw(x + e, z), 2 * e, this.raw(x, z - e) - this.raw(x, z + e)).normalize(); }
  /** Same heights for the GPU, so grass roots sit on the drawn surface. */
  texture() { const w = this.n + 1, t = new THREE.DataTexture(this.h, w, w, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  build(material, group, shadow, fine = true) {
    const { n, cell, half, h } = this, w = n + 1, S = fine || n % 120 ? 60 : 120, nv = new THREE.Vector3(); this.chunks = []; const { hollow, flow } = this.aux, town = (i, j) => this.streets && Math.abs((i + 0.5) * cell - half) < SHEET && Math.abs((j + 0.5) * cell - half) < SHEET, level = (i, j) => h[j * w + i] === 0 && h[j * w + i + 1] === 0 && h[(j + 1) * w + i] === 0 && h[(j + 1) * w + i + 1] === 0; // level ground in town is drawn by the streets
    for (let cj = 0; cj < n; cj += S) for (let ci = 0; ci < n; ci += S) {
      const mx = (ci + S / 2) * cell - half, mz = (cj + S / 2) * cell - half; const city = this.streets && Math.abs(mx) < SHEET + 150 && Math.abs(mz) < SHEET + 150; let flat = true; for (let j = cj; j <= cj + S && flat; j += 1) for (let i = ci; i <= ci + S; i++) if (h[j * w + i] !== 0) { flat = false; break; }
      if (flat && city && Math.abs(mx) + 150 <= SHEET && Math.abs(mz) + 150 <= SHEET) continue; if (city) flat = false; const st = flat ? S : Math.hypot(mx, mz) > (fine ? 1500 : 1100) ? 4 : Math.hypot(mx, mz) > (fine ? 1180 : S > 60 ? 700 : 1000) ? 2 : 1, m = S / st, P = [], N = [], I = [], A = [];
      const vert = (i, j, drop) => { const y = h[j * w + i] - (town(i, j) && town(i - 1, j - 1) && h[j * w + i] === 0 ? 0.3 : 0), X = (q, r) => h[clamp(r, 0, n) * w + clamp(q, 0, n)]; nv.set(X(i - 1, j) - X(i + 1, j), 2 * cell, X(i, j - 1) - X(i, j + 1)).normalize(); P.push(i * cell - half, y - drop, j * cell - half); N.push(nv.x, nv.y, nv.z); A.push(hollow[j * w + i], flow[j * w + i]); return P.length / 3 - 1; };
      for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) vert(ci + i * st, cj + j * st, 0);
      const q = m + 1; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { if (city && town(ci + i, cj + j) && level(ci + i, cj + j)) continue; const a = j * q + i, b = a + q, c = b + 1, d = a + 1; I.push(a, b, d, b, c, d); }
      if (!flat) { // skirts hide cracks between detail levels
        const edge = (f) => { let p = null; for (let i = 0; i <= m; i++) { const [x, y] = f(i), t = y * q + x, u = vert(ci + x * st, cj + y * st, 14); if (p) I.push(p[0], p[1], t, p[1], u, t, p[0], t, p[1], p[1], t, u); p = [t, u]; } }; edge((i) => [i, 0]); edge((i) => [i, m]); edge((i) => [0, i]); edge((i) => [m, i]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, material); o.receiveShadow = true; o.castShadow = shadow; o.renderOrder = 2; group.add(o); this.chunks.push(o);
    }
  }
  /** The ranges beyond the edge of the map, out to six kilometres. Nobody can go there, so they are drawn in rings seen from the middle. */
  beyond(material, group, fine) {
    const { h, c, w, R, aux } = this.wide, n = fine ? 1152 : 480, m = fine ? 58 : 26, S = 8, nv = new THREE.Vector3(), at = (a, x, z) => { const u = clamp((x + R) / c, 0, w - 1.001), v = clamp((z + R) / c, 0, w - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * w + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + w] * (1 - f) + a[k + w + 1] * f) * g; };
    const H = (x, z) => { const y = at(h, x, z); return y < 0 ? y : y + (fbm(x / 60, z / 60, 31, 3) - 0.5) * 26 * smooth(y / 60); }, inner = (x, z) => this.raw(clamp(x, -this.half, this.half), clamp(z, -this.half, this.half));
    for (let s = 0; s < S; s++) {
      const P = [], N = [], A = [], I = [], q = n / S + 1; for (let j = 0; j <= m; j++) for (let i = 0; i < q; i++) {
        const a = ((s * (n / S) + i) / n) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), edge = this.half / Math.max(Math.abs(ca), Math.abs(sa)), k = j < 1 ? 0 : (j - 1) / (m - 1), r = j < 1 ? edge - 1 : lerp(edge - 1, 5900, k ** 1.55), x = ca * r, z = sa * r, e = 14 + r * 0.004;
        const y = j < 2 ? inner(x, z) - (j < 1 ? 40 : 0.5) : lerp(inner(x, z), H(x, z), smooth((r - edge) / 160)); nv.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize(); P.push(x, y, z); N.push(nv.x, nv.y, nv.z); A.push(at(aux.hollow, x, z), at(aux.flow, x, z)); }
      for (let j = 0; j < m; j++) for (let i = 0; i < q - 1; i++) { const a = j * q + i, b = a + 1, d = a + q, e = d + 1; if (P[a * 3 + 1] < -8 && P[b * 3 + 1] < -8 && P[d * 3 + 1] < -8 && P[e * 3 + 1] < -8) continue; I.push(a, b, d, b, e, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, material); o.renderOrder = 3; o.matrixAutoUpdate = false; group.add(o); (this.ranges ??= []).push(o);
    }
  }
}
