import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export const PAINT = 0, GLASS = 1, DARK = 2, CHROME = 3, HEAD = 4, TAIL = 5, SIGN = 6, TYRE = 7, ALLOY = 8, GRILLE = 9, PLATE = 10;
// Each station along the car, nose to tail: z, half width, sill, belt line, roof line, roof half width, cabin (1 = glass between belt and roof)
// seats: first row and how many. seam: door gaps along the side
export const SHAPES = {
  sedan: { at: [[2.3, 0.62, 0.36, 0.6, 0.64, 0.55, 0], [2.22, 0.8, 0.3, 0.64, 0.7, 0.7, 0], [1.95, 0.89, 0.24, 0.7, 0.77, 0.78, 0], [1.35, 0.92, 0.24, 0.78, 0.86, 0.8, 0], [0.98, 0.92, 0.24, 0.84, 0.92, 0.79, 0], [0.22, 0.92, 0.24, 0.88, 1.38, 0.6, 1], [0.12, 0.92, 0.24, 0.88, 1.41, 0.62, 2], [-0.42, 0.92, 0.24, 0.89, 1.45, 0.63, 1], [-0.5, 0.92, 0.24, 0.89, 1.45, 0.63, 2], [-1.08, 0.92, 0.24, 0.9, 1.38, 0.6, 1], [-1.2, 0.92, 0.24, 0.91, 1.34, 0.6, 2], [-1.78, 0.9, 0.26, 0.93, 1.0, 0.74, 1], [-2.12, 0.88, 0.3, 0.9, 0.98, 0.74, 0], [-2.28, 0.8, 0.38, 0.8, 0.86, 0.68, 0]], wheel: [1.4, -1.36, 0.33], hh: 0.72, seats: [-0.12, 2], seam: [0.93, -0.46, -1.0] },
  suv: { at: [[2.28, 0.7, 0.42, 0.72, 0.8, 0.62, 0], [2.2, 0.88, 0.36, 0.78, 0.9, 0.78, 0], [1.9, 0.95, 0.32, 0.86, 0.98, 0.84, 0], [1.1, 0.96, 0.32, 0.96, 1.07, 0.84, 0], [0.45, 0.96, 0.32, 1.02, 1.64, 0.68, 1], [0.33, 0.96, 0.32, 1.02, 1.68, 0.7, 2], [-0.4, 0.96, 0.32, 1.03, 1.72, 0.71, 1], [-0.5, 0.96, 0.32, 1.03, 1.72, 0.71, 2], [-1.3, 0.96, 0.32, 1.04, 1.7, 0.7, 1], [-1.42, 0.96, 0.32, 1.04, 1.69, 0.7, 2], [-2.02, 0.95, 0.34, 1.05, 1.62, 0.66, 1], [-2.2, 0.92, 0.38, 1.04, 1.2, 0.8, 1], [-2.28, 0.84, 0.46, 0.9, 0.98, 0.76, 0]], wheel: [1.42, -1.38, 0.38], hh: 0.86, seats: [0.05, 2], seam: [0.94, -0.45, -1.06], clad: true },
  van: { at: [[2.62, 0.76, 0.42, 0.8, 0.9, 0.66, 0], [2.5, 0.94, 0.36, 0.9, 1.04, 0.84, 0], [2.1, 0.99, 0.34, 1.08, 1.24, 0.86, 0], [1.42, 1.0, 0.34, 1.16, 2.06, 0.8, 1], [1.28, 1.0, 0.34, 1.16, 2.12, 0.82, 2], [0.5, 1.0, 0.34, 1.16, 2.16, 0.83, 1], [0.38, 1.0, 0.34, 1.16, 2.16, 0.83, 2], [-2.5, 1.0, 0.34, 1.16, 2.14, 0.83, 2], [-2.62, 0.96, 0.4, 1.1, 2.04, 0.78, 2]], wheel: [1.72, -1.6, 0.37], hh: 1.08, seats: [0.95, 1], seam: [1.32, 0.44, -0.85], clad: true },
  bus: { at: [[5.1, 1.1, 0.42, 1.0, 1.1, 1.0, 0], [5.02, 1.22, 0.34, 1.05, 2.86, 1.12, 1], [4.86, 1.25, 0.32, 1.05, 2.98, 1.16, 2], ...[3.6, 2.4, 1.2, 0, -1.2, -2.4, -3.6].flatMap((z) => [[z + 0.06, 1.25, 0.32, 1.05, 3.02, 1.16, 1], [z - 0.06, 1.25, 0.32, 1.05, 3.02, 1.16, 2]]), [-4.7, 1.25, 0.32, 1.05, 3.02, 1.16, 1], [-4.94, 1.22, 0.36, 1.05, 2.94, 1.12, 2], [-5.05, 1.12, 0.44, 1.05, 2.8, 1.02, 2]], wheel: [3.2, -2.9, 0.48], hh: 1.5, seats: [3.5, 9], seam: [4.55, 3.95, -4.1], clad: true },
};
SHAPES.taxi = { ...SHAPES.sedan, taxi: true };

const mix = (a, b, t) => a + (b - a) * t;
/** Gathers parts. Every vertex carries what it is made of and three numbers its material needs. */
class Kit {
  constructor() { this.parts = []; }
  add(g, kind, a = 0, b = 0, c = 0) { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); const N = g.attributes.position.count, K = new Float32Array(N * 4); for (let i = 0; i < N; i++) { K[i * 4] = kind; K[i * 4 + 1] = a; K[i * 4 + 2] = b; K[i * 4 + 3] = c; } g.setAttribute('aK', new THREE.BufferAttribute(K, 4)); this.parts.push(g); }
  soup(t, kind, crease, ...k) { if (!t.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); this.add(toCreasedNormals(g, crease), kind, ...k); }
  box(kind, x, y, z, w, h, d, rx = 0, ry = 0, round = 0, ...k) { const g = round ? new RoundedBoxGeometry(w, h, d, 2, round) : new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); this.add(g, kind, ...k); }
  done(hh) { const g = mergeGeometries(this.parts); g.translate(0, -hh, 0); this.parts.forEach((p) => p.dispose()); return g; } // origin at the middle of the body
}
/** Far away: one skin over the stations, boxes for lamps, plain wheels. */
export function simple(s) {
  const kit = new Kit(), tri = [[], [], []], ring = ([z, w, y0, belt, roof, rw, cab]) => [[w * 0.84, y0], [w * 0.985, y0 + 0.1], [w, (y0 + belt) * 0.52], [w * 0.985, belt - 0.05], [w * 0.955, belt], [rw + (cab ? 0 : 0.04), roof - (cab ? 0.05 : 0.012)], [rw * 0.93, roof], [0, roof + (cab ? 0.035 : 0.02)]].map(([x, y]) => [x, y, z]);
  const quad = (k, a, b, c, d) => { tri[k].push(...a, ...b, ...c, ...a, ...c, ...d); }, R = s.at.map(ring), mir = ([x, y, z]) => [-x, y, z];
  for (let i = 0; i + 1 < R.length; i++) { const A = R[i], B = R[i + 1], ca = s.at[i][6], cb = s.at[i + 1][6], jump = Math.abs(s.at[i + 1][4] - s.at[i][4]) > 0.2; for (let j = 0; j < 7; j++) { let k = 0; if (j === 4 && (cb === 1 || (ca === 1 && jump))) k = 1; if (j >= 5 && jump) k = 1; if (j === 4 && ca === 1 && cb === 2) k = 2; quad(k, A[j], B[j], B[j + 1], A[j + 1]); quad(k, mir(A[j + 1]), mir(B[j + 1]), mir(B[j]), mir(A[j])); } }
  for (const [e, f] of [[R[0], 1], [R.at(-1), 0]]) for (let j = 0; j < 7; j++) { const k = f === 0 && s.at.at(-1)[6] === 2 && j === 4 ? 1 : 0, q = [e[j], e[j + 1], mir(e[j + 1]), mir(e[j])]; if (f) quad(k, q[0], q[1], q[2], q[3]); else quad(k, q[3], q[2], q[1], q[0]); }
  kit.soup(tri[0], PAINT, 0.75, ...s.seam); kit.soup(tri[1], GLASS, 0.75); kit.soup(tri[2], DARK, 0.75);
  const F = s.at[2], T = s.at.at(-2), [zf, zr, r] = s.wheel, W = s.at[4][1], big = s === SHAPES.bus, nose = s.at[0], tail = s.at.at(-1), ly = (F[3] + F[2]) * 0.62 + 0.06;
  for (const z of big ? [zf, zr, zr - 1.05] : [zf, zr]) for (const x of [-1, 1]) for (const [q, w, kind] of [[r, 0.2, TYRE], [r * 0.62, 0.21, CHROME]]) { const g = new THREE.CylinderGeometry(q, q, w, 10); g.rotateZ(Math.PI / 2); g.translate(x * (W - 0.095), r, z); kit.add(g, kind); }
  for (const x of [-1, 1]) { kit.box(HEAD, x * F[1] * 0.72, ly + (big ? 0.1 : 0.02), nose[0] - (big ? 0.02 : 0.065), 0.3, 0.11, 0.1, -0.2); kit.box(TAIL, x * T[1] * 0.78, T[3] - 0.1, tail[0] + 0.035, 0.26, big ? 0.3 : 0.13, 0.1); kit.box(DARK, x * (W + 0.09), s.at[4][3] + 0.1, s.at[4][0] - (big ? -0.05 : 0.1), 0.18, big ? 0.36 : 0.12, 0.1); }
  kit.box(DARK, 0, ly - 0.02, nose[0] - 0.03, F[1] * 0.8, 0.13, 0.08); kit.box(DARK, 0, nose[2] + 0.01, nose[0] - 0.08, nose[1] * 1.8, 0.1, 0.16); kit.box(DARK, 0, tail[2] + 0.01, tail[0] + 0.08, tail[1] * 1.7, 0.1, 0.16); if (s.taxi) kit.box(SIGN, 0, 1.55, -0.35, 0.5, 0.17, 0.2); if (big) { kit.box(SIGN, 0, 2.78, 5.06, 1.5, 0.2, 0.06); kit.box(DARK, 0, 3.12, -1, 1.7, 0.2, 2.4); }
  return kit.done(s.hh);
}
/** Very far away: about a hundred and fifty triangles, still with windows, wheels and lamps. */
export function tiny(s) {
  const kit = new Kit(), at = s.at.filter((p, i, l) => i === 0 || i === l.length - 1 || p[6] === 0 || Math.abs(p[4] - l[i - 1][4]) > 0.15 || (p[6] === 1 && l[i - 1][6] !== 1 && Math.abs(p[0] - l[i - 1][0]) > 0.3)).filter((p, i, l) => i === 0 || i === l.length - 1 || Math.abs(p[0] - l[i - 1][0]) > 0.12 || Math.abs(p[4] - l[i - 1][4]) > 0.15), tri = [[], []], ring = ([z, w, y0, belt, roof, rw, cab]) => [[w * 0.97, y0], [w * 0.97, belt], [cab ? rw : rw + 0.02, roof], [0, roof + 0.03]].map(([x, y]) => [x, y, z]), R = at.map(ring), mir = ([x, y, z]) => [-x, y, z], quad = (k, a, b, c, d) => tri[k].push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < R.length; i++) { const A = R[i], B = R[i + 1], cab = at[i][6] || at[i + 1][6], jump = Math.abs(at[i + 1][4] - at[i][4]) > 0.2, box = at[i][6] === 2 && at[i + 1][6] === 2; for (let j = 0; j < 3; j++) { const k = (j === 1 && cab && !box) || (j === 2 && jump) ? 1 : 0; quad(k, A[j], B[j], B[j + 1], A[j + 1]); quad(k, mir(A[j + 1]), mir(B[j + 1]), mir(B[j]), mir(A[j])); } }
  for (const [e, f] of [[R[0], 1], [R.at(-1), 0]]) for (let j = 0; j < 3; j++) { const q = [e[j], e[j + 1], mir(e[j + 1]), mir(e[j])]; if (f) quad(0, ...q); else quad(0, ...q.reverse()); }
  kit.soup(tri[0], PAINT, 0.75, ...s.seam); kit.soup(tri[1], GLASS, 0.75); const [zf, zr, r] = s.wheel, W = s.at[4][1], F = s.at[2], T = s.at.at(-2), ly = (F[3] + F[2]) * 0.62 + 0.06;
  for (const x of [-1, 1]) { for (const z of [zf, zr]) for (const [q, o, kind] of [[r, 0.012, TYRE], [r * 0.6, 0.02, CHROME]]) kit.add(new THREE.CircleGeometry(q, 8).rotateY((x * Math.PI) / 2).translate(x * (W + o), r, z), kind); kit.add(new THREE.PlaneGeometry(0.3, 0.12).translate(x * F[1] * 0.72, ly, s.at[0][0] + 0.02), HEAD); kit.add(new THREE.PlaneGeometry(0.26, 0.14).rotateY(Math.PI).translate(x * T[1] * 0.78, T[3] - 0.1, s.at.at(-1)[0] - 0.02), TAIL); }
  if (s.taxi) kit.box(SIGN, 0, 1.55, -0.35, 0.5, 0.17, 0.2); return kit.done(s.hh);
}
/** Stations close together, on smooth curves through the given ones. Windscreens stay straight. */
function refine(at, step) {
  const n = at.length, jump = (i) => Math.abs(at[i + 1][4] - at[i][4]) > 0.2, out = [], slope = (i, k) => (at[i + 1][k] - at[i][k]) / (at[i + 1][0] - at[i][0]);
  const tangent = (i, k) => { const top = k >= 4, a = i > 0 && !(top && jump(i - 1)) ? slope(i - 1, k) : null, b = i < n - 1 && !(top && jump(i)) ? slope(i, k) : null; if (a === null) return b ?? 0; if (b === null) return a; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  for (let i = 0; i + 1 < n; i++) {
    const A = at[i], B = at[i + 1], h = B[0] - A[0], J = jump(i), m = Math.max(1, Math.ceil(Math.abs(h) / step)); for (let e = 0; e < m; e++) {
      const t = e / m, t2 = t * t, t3 = t2 * t, p = [mix(A[0], B[0], t)]; for (let k = 1; k < 6; k++) p[k] = J && k >= 4 ? mix(A[k], B[k], t) + (k === 4 ? 0.028 * Math.sin(t * Math.PI) : 0) : A[k] * (2 * t3 - 3 * t2 + 1) + h * tangent(i, k) * (t3 - 2 * t2 + t) + B[k] * (3 * t2 - 2 * t3) + h * tangent(i + 1, k) * (t3 - t2);
      p[6] = mix(Math.min(1, A[6]), Math.min(1, B[6]), t); p.i = i; p.J = J; out.push(p);
    }
  }
  const e = [...at[n - 1]]; e[6] = Math.min(1, e[6]); e.i = n - 1; out.push(e); return out;
}
/** A car as it looks from arm's length: smooth skin with cut wheel arches, tyres on rims, lamps with lenses, a cabin to look into. */
export function shape(s) {
  const kit = new Kit(), big = s.at[0][0] > 4, S = refine(s.at, big ? 0.2 : 0.11), [zf, zr, r] = s.wheel, axles = big ? [zf, zr, zr - 1.05] : [zf, zr], RA = r + (big ? 0.075 : 0.06), mir = ([x, y, z]) => [-x, y, z];
  const wide = (z) => { for (let i = 0; i + 1 < S.length; i++) if (z <= S[i][0] && z >= S[i + 1][0]) return mix(S[i][1], S[i + 1][1], (S[i][0] - z) / (S[i][0] - S[i + 1][0] || 1)); return S[0][1]; };
  const ring = ([z, w, y0, belt, roof, rw, c]) => { const H = belt - y0, G = [rw + (1 - c) * 0.04, roof - 0.012 - 0.038 * c], B = [w * 0.948, belt + 0.014 * c], g = (t) => [mix(B[0], G[0], t) + 0.016 * c * Math.sin(t * Math.PI), mix(B[1], G[1], t)]; return [[w * 0.8, y0], [w * 0.93, y0 + 0.012], [w * 0.975, y0 + 0.05], [w * 0.99, y0 + H * 0.22], [w, y0 + H * 0.42], [w * 1.002, y0 + H * 0.62], [w * 1.001, y0 + H * 0.72], [w * 0.987, y0 + H * 0.79], [w * 0.977, belt - 0.03], [w * 0.955, belt], B, g(0.33), g(0.67), G, [mix(G[0], rw * 0.93, 0.45), mix(G[1], roof, 0.7)], [rw * 0.93, roof], [rw * 0.62, roof + 0.013 + 0.01 * c], [rw * 0.3, roof + 0.018 + 0.014 * c], [0, roof + 0.02 + 0.015 * c]].map(([x, y]) => [x, y, z]); };
  const tri = [[], [], []], R = S.map(ring);
  // wheel arches: skin inside the circle goes, skin that crosses it is pulled back to its edge
  const off = (p) => { for (const z of axles) { const dy = Math.max(0, p[1] - r), dz = p[2] - z, d = Math.hypot(dy, dz); if (d < RA - 1e-4) return [z, dy, dz, d]; } return null; }, cut = (p) => { const o = off(p); if (!o) return p; const [z, dy, dz, d] = o; return p[1] <= r ? [p[0], p[1], z + (dz < 0 ? -RA : RA)] : [p[0], r + (dy / (d || 1)) * RA, z + (dz / (d || 1)) * RA]; };
  const put = (k, body, a, b, c) => { if (body) { if (off(a) && off(b) && off(c)) return; a = cut(a); b = cut(b); c = cut(c); } tri[k].push(...a, ...b, ...c); tri[k].push(...mir(c), ...mir(b), ...mir(a)); }, quad = (k, body, a, b, c, d) => { put(k, body, a, b, c); put(k, body, a, c, d); };
  for (let i = 0; i + 1 < R.length; i++) {
    const A = R[i], B = R[i + 1], q = S[i].i, ca = s.at[q][6], cb = s.at[q + 1][6], J = S[i].J, side = cb === 1 || (ca === 1 && J) ? GLASS : ca === 1 && cb === 2 ? DARK : PAINT;
    for (let j = 0; j < 18; j++) { const k = j < 9 ? PAINT : j === 9 ? (side ? DARK : PAINT) : j < 13 ? side : j < 15 ? PAINT : J ? GLASS : PAINT; quad(k, j < 10, A[j], B[j], B[j + 1], A[j + 1]); }
  }
  const cap = (e, f, kind) => { for (let j = 0; j < 18; j++) { const k = kind(j), q = f ? [e[j], e[j + 1], mir(e[j + 1]), mir(e[j])] : [mir(e[j]), mir(e[j + 1]), e[j + 1], e[j]]; tri[k].push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); } }; cap(R[0], true, () => PAINT); cap(R.at(-1), false, (j) => (s.at.at(-1)[6] === 2 && j >= 10 && j < 13 ? GLASS : PAINT));
  { const f = []; for (let i = 0; i + 1 < R.length; i++) { const a = R[i][0], b = R[i + 1][0], y = 0.02, x = 0.62 / 0.8; f.push(-a[0] * x, a[1] + y, a[2], -b[0] * x, b[1] + y, b[2], b[0] * x, b[1] + y, b[2], -a[0] * x, a[1] + y, a[2], b[0] * x, b[1] + y, b[2], a[0] * x, a[1] + y, a[2]); } kit.soup(f, DARK, 0.5); } // floor
  const belt = s.at[5][3] - s.hh; kit.soup(tri[PAINT], PAINT, 0.62, ...s.seam); kit.soup(tri[GLASS], GLASS, 0.7, s.seats[0], s.seats[1], belt); kit.soup(tri[DARK], DARK, 0.7);
  for (const z of axles) {
    const N = 22, lip = [], hub = wide(z) - (big ? 0.17 : 0.125), arc = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; arc.push([r + Math.sin(a) * RA, z + Math.cos(a) * RA]); } arc.unshift([s.at[4][2] + 0.01, z + RA]); arc.push([s.at[4][2] + 0.01, z - RA]);
    const t = [], deep = hub - 0.2; for (let i = 0; i + 1 < arc.length; i++) { const [y1, z1] = arc[i], [y2, z2] = arc[i + 1], x1 = wide(z1) * 0.985, x2 = wide(z2) * 0.985; const a = [x1, y1, z1], b = [x2, y2, z2], c = [deep, y2, z2], d = [deep, y1, z1], m = [deep, r, z]; for (const [u, v, w] of [[a, d, c], [a, c, b], [d, m, c]]) { t.push(...u, ...v, ...w); t.push(...mir(w), ...mir(v), ...mir(u)); } }
    kit.soup(t, DARK, 0.5);
    for (const x of [1, -1]) {
      const c = new THREE.CatmullRomCurve3(arc.map(([y, q]) => new THREE.Vector3(x * wide(q) * 0.992, y, q))); kit.add(new THREE.TubeGeometry(c, 30, s.clad ? 0.03 : 0.013, 6), s.clad ? DARK : PAINT, 9, 9, 9);
      const w = big ? 0.14 : 0.105, spin = [z, r - s.hh, r], place = (g) => { if (x < 0) g.rotateY(Math.PI); g.translate(x * hub, r, z); return g; }, lathe = (pts, n = 30) => { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n); g.rotateZ(-Math.PI / 2); return place(g); };
      kit.add(lathe([[r * 0.68, -w * 0.9], [r * 0.78, -w], [r * 0.92, -w * 0.97], [r * 0.98, -w * 0.78], [r, -w * 0.45], [r, w * 0.45], [r * 0.98, w * 0.78], [r * 0.92, w * 0.97], [r * 0.78, w], [r * 0.68, w * 0.9]]), TYRE, ...spin);
      kit.add(lathe([[r * 0.69, w * 0.9], [r * 0.665, w * 0.96], [r * 0.64, w * 0.8], [r * 0.6, w * 0.1], [r * 0.6, -w * 0.5], [r * 0.05, -w * 0.5]].reverse()), ALLOY, ...spin); { const g = new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.02, 24); g.rotateZ(Math.PI / 2); g.translate(w * 0.1, 0, 0); kit.add(place(g), CHROME); kit.box(DARK, x * (hub + w * 0.1), r + r * 0.1, z - r * 0.4, 0.06, r * 0.42, r * 0.2); }
      const n = big ? 8 : s.clad ? 6 : 5; for (let k = 0; k < n; k++) for (const e of big ? [0] : [-1, 1]) { const g = new THREE.BoxGeometry(0.028, r * 0.56, r * (big ? 0.2 : 0.085), 1, 2, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / (r * 0.56) + 0.5; p.setX(i, p.getX(i) + w * mix(0.55, 0.8, y * y)); p.setZ(i, p.getZ(i) * mix(1.25, 0.85, y) + e * r * mix(0.05, 0.13, y)); p.setY(i, r * mix(0.09, 0.655, y)); } g.rotateX((k / n) * 6.2832); g.computeVertexNormals(); kit.add(place(g), ALLOY, ...spin); }
      { const g = new THREE.CylinderGeometry(r * 0.13, r * 0.17, w * 0.5, 14); g.rotateZ(-Math.PI / 2); g.translate(w * 0.5, 0, 0); kit.add(place(g), ALLOY, ...spin); }
    }
  }
  const F = s.at[2], T = s.at.at(-2), nose = s.at[0], tail = s.at.at(-1), W = s.at[4][1], ly = (F[3] + F[2]) * 0.62 + 0.06, tz = tail[0], P = -s.hh;
  for (const x of [-1, 1]) {
    const hx = F[1] * (big ? 0.78 : 0.74), hy = ly + (big ? 0.12 : 0.045), hz = nose[0] - (big ? 0.07 : 0.13), hw = big ? 0.2 : 0.21; kit.box(HEAD, x * hx, hy, hz, hw * 2, big ? 0.2 : 0.13, 0.22, -0.16, x * (big ? 0.1 : 0.3), 0.045, hx, hy + P, hw);
    const ty = T[3] - (big ? 0.12 : 0.1), tw = big ? 0.12 : 0.17, tx = T[1] * (big ? 0.86 : 0.8); kit.box(TAIL, x * tx, ty, tz + (big ? 0.02 : 0.075), tw * 2, big ? 0.42 : 0.15, 0.18, 0, -x * (big ? 0 : 0.22), 0.035, tx, ty + P, tw);
    const mz = s.at[4][0] - (big ? -0.35 : 0.16), my = s.at[4][3] + (big ? 0.9 : 0.12); kit.box(big ? DARK : PAINT, x * (W + 0.13), my, mz, big ? 0.2 : 0.2, big ? 0.42 : 0.13, 0.12, 0, x * 0.12, 0.045, 9, 9, 9); kit.box(DARK, x * (W + 0.02), my - 0.05, mz, 0.16, 0.035, 0.05); kit.box(CHROME, x * (W + 0.135), my, mz - 0.058, 0.155, big ? 0.36 : 0.095, 0.012, 0, x * 0.12);
    if (!big) for (const z of s.seam.slice(1)) if (z > zr + RA - 0.12 || s.clad) kit.box(s.clad ? DARK : PAINT, x * (wide(z + 0.14) * 0.975 + 0.012), s.at[6][3] - 0.095, z + 0.14, 0.03, 0.03, 0.17, 0, 0, 0.012, 9, 9, 9);
  }
  const plate = (y, z, ry) => kit.box(PLATE, 0, y, z, 0.5, 0.115, 0.018, 0, ry, 0, 0, y + P, 0.25);
  if (big) { kit.box(GRILLE, 0, 0.62, nose[0] + 0.005, 1.1, 0.16, 0.05, 0, 0, 0.02); kit.box(DARK, 0, 0.4, nose[0] - 0.03, 2.2, 0.16, 0.16, 0, 0, 0.05); kit.box(DARK, 0, 0.42, tz + 0.03, 2.2, 0.18, 0.14, 0, 0, 0.05); kit.box(SIGN, 0, 2.78, 5.06, 1.5, 0.2, 0.06); kit.box(DARK, 0, 3.12, -1, 1.7, 0.2, 2.4, 0, 0, 0.08); kit.box(GRILLE, 0, 0.75, tz - 0.01, 1.5, 0.4, 0.04); plate(0.43, nose[0] + 0.058, 0); plate(0.44, tz - 0.048, Math.PI); } else {
    const gw = F[1] * (s.clad ? 0.92 : 0.8); kit.box(GRILLE, 0, ly + 0.0, nose[0] - 0.012, gw, s.clad ? 0.2 : 0.12, 0.05, -0.05, 0, 0.02); kit.box(CHROME, 0, ly + (s.clad ? 0.108 : 0.068), nose[0] + 0.004, gw * 1.02, 0.014, 0.04, 0, 0, 0.006); { const q = new THREE.CylinderGeometry(0.05, 0.05, 0.02, 18); q.rotateX(Math.PI / 2); q.translate(0, ly + 0.005, nose[0] + 0.018); kit.add(q, CHROME); }
    kit.box(GRILLE, 0, nose[2] + 0.06, nose[0] - 0.02, nose[1] * 1.35, 0.1, 0.06, 0.1, 0, 0.02); kit.box(DARK, 0, nose[2] - 0.03, nose[0] - 0.09, nose[1] * 1.75, 0.05, 0.2, 0, 0, 0.02); kit.box(s.clad ? DARK : PAINT, 0, tail[2] + 0.06, tz + 0.01, tail[1] * 1.9, 0.15, 0.13, 0, 0, 0.045, 9, 9, 9); kit.box(DARK, 0, tail[2] - 0.05, tz + 0.05, tail[1] * 1.7, 0.09, 0.16, 0, 0, 0.03);
    plate(nose[2] + 0.17, nose[0] + 0.016, 0); plate(tail[3] - (s.at.at(-1)[6] === 2 ? 0.32 : 0.16), tz - 0.012, Math.PI); for (const x of s.clad ? [-0.55] : [-0.52, 0.52]) { const q = new THREE.CylinderGeometry(0.035, 0.035, 0.14, 12); q.rotateX(Math.PI / 2); q.translate(x, tail[2] - 0.05, tz + 0.03); kit.add(q, CHROME); }
    const c = s.at.findIndex((o) => o[6] === 1), [zc, , , , rc] = s.at[c], [zb, , , , rb] = s.at[c - 1]; for (const x of [0.36, -0.16]) { const l = 0.5, a = Math.atan2(rc - rb, zb - zc), g = new THREE.BoxGeometry(l, 0.012, 0.018); g.rotateZ(0.14); g.rotateX(Math.PI / 2 - (Math.PI / 2 - a)); g.translate(x, rb + 0.075, zb - 0.045); kit.add(g, DARK); } // wipers
    if (s.taxi) kit.box(SIGN, 0, 1.56, -0.35, 0.52, 0.17, 0.2, 0, 0, 0.05); else { const q = new THREE.ConeGeometry(0.05, 0.1, 6); q.scale(0.35, 1, 1.4); const e = S.find((o) => o[0] < s.seam[2] + 0.02); q.translate(0, e[4] + 0.075, e[0]); kit.add(q, DARK); } if (s === SHAPES.suv) for (const x of [-1, 1]) kit.box(CHROME, x * 0.6, 1.755, -0.65, 0.03, 0.03, 1.7, 0, 0, 0.012);
  }
  return kit.done(s.hh);
}
/** A burnt-out shell: no glass, lamps or tyres, roof sagging, panels bent. Stands on y = 0. */
export function wreck(kind = 'sedan', seed = 1, far = false) {
  const g = (far ? simple : shape)(SHAPES[kind]), p = g.attributes.position, k = g.attributes.aK, P = [], h = (x, y, z) => { const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed * 7.1) * 43758.5; return s - Math.floor(s) - 0.5; }, hh = SHAPES[kind].hh, roof = hh * 1.55;
  const soft = (x, y, z) => { const i = [x, y, z].map(Math.floor), f = [x - i[0], y - i[1], z - i[2]].map((t) => t * t * (3 - 2 * t)); let s = 0; for (let n = 0; n < 8; n++) { const a = n & 1, b = (n >> 1) & 1, c = n >> 2; s += h(i[0] + a, i[1] + b, i[2] + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]); } return s; };
  for (let i = 0; i < p.count; i += 3) { const K = Math.round(k.getX(i)); if (K !== PAINT && K !== DARK && K !== ALLOY) continue; for (let j = 0; j < 3; j++) { let x = p.getX(i + j), y = p.getY(i + j) + hh, z = p.getZ(i + j); const q = [x * 3, y * 3, z * 2.2]; if (y > roof) y -= 0.1 + 0.16 * Math.abs(Math.cos(z * 1.3 + seed)) * (1 - Math.abs(x) * 0.6); x += soft(...q) * 0.13; y += soft(q[1] + 9, q[2], q[0]) * 0.1 + (z > 1.2 ? Math.sin(x * 3 + seed) * 0.05 : 0); z += soft(q[2] + 5, q[0], q[1]) * 0.13; P.push(x, y - 0.13, z); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.dispose(); if (far) { o.computeVertexNormals(); return o; } return toCreasedNormals(o, 0.6);
}
