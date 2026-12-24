import * as THREE from 'three';
import { CITY } from '../config.js';
// The streets lie a kerb's height below the pavements. This is the shape of both: for the picture, for feet and for wheels.
const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF, SIDE = ROAD / 2 - 4, BEND = 3, CORE = PITCH - SIDE, BEVEL = 0.035;
export const KERB = 0.14, SHEET = 530;
/** Metres onto the road, counted from the kerb. Negative on a pavement. */
export function kerb(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az), dx = Math.abs(x - Math.round((x + HALF) / PITCH) * PITCH + HALF), dz = Math.abs(z - Math.round((z + HALF) / PITCH) * PITCH + HALF), ex = SIDE + BEND - dx, ez = SIDE + BEND - dz;
  let k = Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0) - BEND; k = Math.min(k, HALF + SIDE - m); if (Math.min(ax, az) < PITCH / 2) k = Math.min(k, m - CORE); return k;
}
/** The same for shaders. */
export const KERB_GLSL = `float kerb_(vec2 q){ vec2 a=abs(q), d=abs(q-floor((q+${HALF}.)/${PITCH}.+.5)*${PITCH}.+${HALF}.), e=${SIDE + BEND}.-d; float m=max(a.x,a.y), k=length(max(e,0.))+min(max(e.x,e.y),0.)-${BEND}.; k=min(k,${HALF + SIDE}.-m); return min(a.x,a.y)<${PITCH / 2}.?min(k,m-${CORE}.):k; }`;
export const drop = (x, z) => (kerb(x, z) > 0 ? KERB : 0);
const line = (i) => -HALF + i * PITCH;

class Sheet {
  constructor() { this.tiles = new Map(); }
  tile(x, z) { const k = `${Math.floor(x / 270)},${Math.floor(z / 270)}`; let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = { p: [], n: [] })); this.t = t; }
  tri(a, b, c, n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], s = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; if (Math.abs(s) < 1e-9) return; this.t.p.push(...a, ...(s > 0 ? [...b, ...c] : [...c, ...b])); this.t.n.push(...n, ...n, ...n); }
  quad(a, b, c, d, n) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  flat(x0, z0, x1, z1, y) { this.tile((x0 + x1) / 2, (z0 + z1) / 2); this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0]); }
  /** Raised pavement. faces: which of its sides (north, east, south, west) have a kerb. round: which corners (nw, ne, se, sw) are curved. */
  island(x0, z0, x1, z1, faces = [1, 1, 1, 1], round = [1, 1, 1, 1]) {
    this.tile((x0 + x1) / 2, (z0 + z1) / 2); const C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], Nn = [[0, -1], [1, 0], [0, 1], [-1, 0]], out = []; // outline: [x, z, inset x, inset z, edge after this point: null or its two normals]
    C.forEach(([x, z], i) => {
      const before = Nn[(i + 3) % 4], after = Nn[i], fb = faces[(i + 3) % 4], fa = faces[i];
      if (round[i] && fa && fb) { const cx = x - (before[0] + after[0]) * BEND, cz = z - (before[1] + after[1]) * BEND, m = 7; for (let q = 0; q <= m; q++) { const a = (q / m) * Math.PI / 2, nx = before[0] * Math.cos(a) + after[0] * Math.sin(a), nz = before[1] * Math.cos(a) + after[1] * Math.sin(a); out.push([cx + nx * BEND, cz + nz * BEND, nx, nz, true]); if (q) { const p = out[out.length - 2]; this.tri([x, -KERB, z], [p[0], -KERB, p[1]], [cx + nx * BEND, -KERB, cz + nz * BEND], [0, 1, 0]); } } out[out.length - 1][4] = fa; }
      else out.push([x, z, (fb ? before[0] : 0) + (fa ? after[0] : 0), (fb ? before[1] : 0) + (fa ? after[1] : 0), fa]);
    });
    const mid = [(x0 + x1) / 2, 0, (z0 + z1) / 2], top = out.map(([x, z, nx, nz]) => [x - nx * BEVEL, 0, z - nz * BEVEL]);
    out.forEach((a, i) => { const j = (i + 1) % out.length, b = out[j]; this.tri(mid, top[i], top[j], [0, 1, 0]); if (!a[4]) return; let nx = b[1] - a[1], nz = a[0] - b[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l; const lo = -KERB - 0.02, hi = -BEVEL, r = Math.SQRT1_2; this.quad([a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], hi, b[1]], [a[0], hi, a[1]], [nx, 0, nz]); this.quad([a[0], hi, a[1]], [b[0], hi, b[1]], top[j], top[i], [nx * r, r, nz * r]); });
  }
  meshes(material) { return [...this.tiles.values()].map((t) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.renderOrder = 2; return m; }); }
}
/** All streets and pavements. skip(i, j): blocks that lie over water. decks: [x0, z0, x1, z1] streets carried on something else. */
export function pave(physics, skip, decks = []) {
  const s = new Sheet(), a = SIDE, e = HALF + SIDE, wet = (i) => skip(i, 0), solid = (x0, z0, x1, z1, y, own) => own ? physics.box((x0 + x1) / 2, y - 0.4, (z0 + z1) / 2, (x1 - x0) / 2, 0.4, (z1 - z0) / 2) : physics.slabTop(x0, z0, x1, z1);
  const inner = (i, j) => (i === N / 2 || i === N / 2 - 1) && (j === N / 2 || j === N / 2 - 1), isle = (x0, z0, x1, z1, f, r) => { s.island(x0, z0, x1, z1, f, r); solid(x0, z0, x1, z1); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!inner(i, j) && !skip(i, j)) isle(line(i) + a, line(j) + a, line(i + 1) - a, line(j + 1) - a); isle(-CORE, -CORE, CORE, CORE);
  const mid = (i) => i === N / 2; // no street runs through the central park
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { if (mid(i) && mid(j)) continue; s.flat(line(i) - a, line(j) - a, line(i) + a, line(j) + a, -KERB); if (j < N && !(mid(i) && inner(i, j))) s.flat(line(i) - a, line(j) + a, line(i) + a, line(j + 1) - a, -KERB); if (i < N && !(mid(j) && inner(i, j)) && !wet(i)) s.flat(line(i) + a, line(j) - a, line(i + 1) - a, line(j) + a, -KERB); }
  const gap = Array.from({ length: N }, (_, i) => i).filter(wet), cuts = [-SHEET]; for (const i of gap) cuts.push(line(i) + a, line(i + 1) - a); cuts.push(SHEET);
  for (let i = 0; i < cuts.length; i += 2) { isle(cuts[i], -SHEET, cuts[i + 1], -e, [0, 0, 1, 0]); isle(cuts[i], e, cuts[i + 1], SHEET, [1, 0, 0, 0]); } isle(-SHEET, -e, -e, e, [0, 1, 0, 0]); isle(e, -e, SHEET, e, [0, 0, 0, 1]);
  for (const [x0, z0, x1, z1] of decks) { // cut where a street crosses
    const at = (x) => Array.from({ length: N + 1 }, (_, i) => line(i)).some((l) => Math.abs(Math.abs(x - l) - a) < 0.01), w = at(x0) ? 1 : 0, o = at(x1) ? 1 : 0; let z = z0; for (let j = 0; j <= N + 1; j++) {
      const l = j <= N ? line(j) : 1e9, to = Math.min(z1, l - a); if (to > z + 0.01) { const n = z > z0 ? 1 : 0, sth = to < z1 ? 1 : 0, rim = z >= e || to <= -e; s.island(x0, z, x1, to, [n, rim ? 0 : o, sth, rim ? 0 : w]); solid(x0, z, x1, to, 0, true); } if (l > z1) break; const r0 = Math.max(z0, l - a), r1 = Math.min(z1, l + a); if (r1 > r0) { s.flat(x0, r0, x1, r1, -KERB); solid(x0, r0, x1, r1, -KERB, true); z = r1; }
    }
  }
  return s;
}
