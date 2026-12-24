import * as THREE from 'three';
import { chunk, rebar, stoneMat } from '../fx/debris.js';
import { MAT } from '../core/assets.js';
import { rng } from '../core/util.js';
import { N } from './wounds.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), RIM = 16, BAR = 8, PITS = 9, SLAB = 34, OFF = new THREE.Matrix4().makeScale(0, 0, 0);
/** What the ground under each world breaks into: scanned layer, colour, or nothing at all on sand. */
const GROUND = { prime: [MAT.asphalt, 0x3a3937], neon: [MAT.asphalt, 0x2c2e33], cinder: [MAT.rock, 0x4a4340], cryon: [MAT.snow, 0xdfe8ee], xanthe: [MAT.rock, 0x6a5a72], dune: null };
/** Solid edges for the holes that the wall shader draws: torn concrete and bent bars that stand out of the wall. And craters: slabs of road pushed up in a ring. */
export class Breach {
  constructor(world) {
    this.w = world; const d = world.detail, stone = stoneMat(d), add = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); for (let i = 0; i < n; i++) o.setMatrixAt(i, OFF); o.setColorAt(0, C.set(0xffffff)); o.count = 0; o.frustumCulled = false; o.castShadow = d; o.receiveShadow = true; o.userData.moves = true; world.group.add(o); return o; };
    this.rim = add(chunk(17, 13, 0.75, 0.5), stone, N * RIM); this.bars = add(rebar(9), stoneMat(d, MAT.rust, 0.9, 0.7), N * BAR); const G = GROUND[world.id]; this.slab = G && add(chunk(53, 16, 0.2, 0.42), stoneMat(d, G[0], 0.45, 0.9), PITS * SLAB); this.tint = G?.[1]; this.pits = [];
  }
  /** Torn edge round hole number i. h: { b, p, n, r } from wound(). */
  tear(h) {
    const { b, p, n, r: R, i } = h, r = rng(Math.floor(p.x * 7 + p.y * 13 + p.z * 29) + 7), hole = R * 0.4; T.set(n.z, 0, -n.x); const half = (b.round ? 1e3 : Math.abs(n.x) > 0.5 ? b.sz : b.sx) / 2, mid = Math.abs(n.x) > 0.5 ? (b.z - p.z) * T.z : (b.x - p.x) * T.x;
    const at = (a, k, out) => { const x = Math.cos(a) * k, y = Math.sin(a) * k; V.copy(p).addScaledVector(T, x).addScaledVector(n, out); if (b.round) { W.set(V.x - b.x, 0, V.z - b.z); const l = W.length(); V.x -= (W.x / l) * (l - b.sx / 2 - out); V.z -= (W.z / l) * (l - b.sx / 2 - out); } V.y += y; return Math.abs(x - mid) < half - 0.15 && V.y > b.y + 0.1 && V.y < b.y + b.sy - 0.1; };
    for (let k = 0; k < RIM; k++) { const a = ((k + r() * 0.8) / RIM) * 6.283, s = Math.min(0.62, R * (0.045 + 0.075 * r() * r())), ok = R > 2.2 && at(a, hole * (0.94 + 0.3 * r()), -s * 0.25); Q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(); this.rim.setMatrixAt(i * RIM + k, ok ? M.compose(V, Q, S.set(s, s * (0.6 + 0.5 * r()), s * (0.7 + 0.5 * r()))) : OFF); this.rim.setColorAt(i * RIM + k, C.set(r() < 0.35 ? b.color : 0x8f8a80).multiplyScalar(0.45 + 0.4 * r())); }
    for (let k = 0; k < BAR; k++) { const a = r() * 6.283, ok = R > 3 && at(a, hole * (0.9 + 0.12 * r()), -0.06); W.copy(n).multiplyScalar(0.55 + 0.6 * r()).addScaledVector(T, -Math.cos(a) * 0.9).addScaledVector(UP, -Math.sin(a) * 0.7 - 0.35).normalize(); Q.setFromUnitVectors(UP, W).multiply(Q2.setFromAxisAngle(UP, r() * 6.283)); const s = 0.5 + r() * Math.min(1, R * 0.16); this.bars.setMatrixAt(i * BAR + k, ok ? M.compose(V, Q, S.set(1.5, s, 1.5)) : OFF); this.bars.setColorAt(i * BAR + k, C.set(0x7d5a44)); }
    this.rim.count = N * RIM; this.bars.count = N * BAR; for (const m of [this.rim, this.bars]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  /** The road bursts upward in a ring. y: height of the ground. */
  crater(x, z, R, flat) {
    if (!this.slab || this.pits.some((o) => Math.hypot(o[0] - x, o[1] - z) < Math.max(o[2], R) * 0.55)) return false; const P = this.w.game?.player.pos ?? V.set(0, 0, 0); let i = this.pits.length; if (i < PITS) this.pits.push([x, z, R]); else { let far = -1; this.pits.forEach((o, k) => { const d = Math.hypot(o[0] - P.x, o[1] - P.z); if (d > far) { far = d; i = k; } }); this.pits[i] = [x, z, R]; }
    const r = rng(Math.floor(x * 31 + z * 17) + 3), H = this.w.physics.height;
    for (let k = 0; k < SLAB; k++) { const inner = k % 2 === 0, a = ((k + r() * 0.7) / SLAB) * 6.283, d = R * (inner ? 0.12 + 0.3 * r() : 0.4 + 0.17 * r()), s = R * (inner ? 0.03 + 0.04 * r() : 0.055 + 0.065 * r()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, tip = inner ? 0.5 * r() : 0.3 + 0.5 * r(); V.set(px, H(px, pz) + (inner ? 0 : s * 0.24), pz); W.set(-Math.cos(a) * Math.sin(tip), Math.cos(tip), -Math.sin(a) * Math.sin(tip)); Q.setFromUnitVectors(UP, W).multiply(Q2.setFromAxisAngle(UP, r() * 6.283)); this.slab.setMatrixAt(i * SLAB + k, M.compose(V, Q, S.set(s * (0.8 + 0.6 * r()), s * (flat ? 0.75 : 1.4), s * (0.7 + 0.5 * r())))); this.slab.setColorAt(i * SLAB + k, C.set(this.tint).multiplyScalar(0.7 + 0.7 * r())); }
    this.slab.count = PITS * SLAB; this.slab.instanceMatrix.needsUpdate = this.slab.instanceColor.needsUpdate = true; return true;
  }
}
