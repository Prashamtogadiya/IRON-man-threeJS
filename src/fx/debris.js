import * as THREE from 'three';
import { rand } from '../core/util.js';
const N = 150, M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(), D = { x: 0, y: -1, z: 0 };
/** Broken concrete, bent metal and glass: chunks that fly, bounce once or twice and lie there for a moment. */
export class Debris {
  constructor(scene, physics) {
    this.F = physics; const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.4 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 11.3) * Math.cos(p.getZ(i) * 5.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } g.computeVertexNormals();
    this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.05, flatShading: true }), N); this.m.setColorAt(0, C.set(0xffffff)); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = true; scene.add(this.m); this.l = [];
  }
  /** n: which way it is thrown. kind: stone, metal or glass. */
  burst(p, n, count, speed, size, kind = 'stone') {
    for (let i = 0; i < count; i++) { if (this.l.length >= N) this.l.shift(); const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * rand(0.25, 0.8)).addScaledVector(n, speed * rand(0.3, 1)); v.y += speed * rand(0, 0.5); const s = size * rand(0.25, 1) ** 1.6 + 0.04, g = kind === 'glass'; this.l.push({ p: new THREE.Vector3(p.x + rand(-1, 1) * size * 2 + n.x * 0.4, p.y + rand(-1, 1) * size * 2, p.z + rand(-1, 1) * size * 2 + n.z * 0.4), v, q: new THREE.Quaternion().random(), a: new THREE.Vector3().randomDirection(), w: rand(3, 14), s: g ? [s * 0.9, s * 0.12, s * 0.7] : kind === 'metal' ? [s * 1.7, s * 0.28, s * 0.8] : [s, s * rand(0.6, 1), s * rand(0.7, 1.2)], t: 0, d: rand(3.5, 6.5), y: null, c: g ? 0x8fb0b8 : kind === 'metal' ? 0x3c3e41 : [0x77726a, 0x8c867c, 0x5e5a55, 0x86604c][Math.floor(rand(4))], n: 0 }); }
  }
  clear() { this.l.length = 0; this.m.count = 0; }
  step(dt) {
    if (!this.l.length) return; for (const o of this.l) { o.t += dt; if (o.rest) continue; o.v.y -= 19 * dt; if (o.y === null || (o.v.y < 0 && (o.k = (o.k ?? 0) - dt) <= 0)) { o.k = 0.5; const h = this.F.cast({ x: o.p.x, y: o.p.y + 0.3, z: o.p.z }, D, 160); o.y = o.p.y + 0.3 - h; } o.p.addScaledVector(o.v, dt); const r = o.s[1] * 0.6; if (o.p.y < o.y + r && o.v.y < 0) { o.p.y = o.y + r; if (o.n++ > 2 || o.v.y > -2) { o.rest = true; o.w = 0; } else { o.v.y *= -0.32; o.v.x *= 0.55; o.v.z *= 0.55; o.w *= 0.6; o.y = null; } } } this.l = this.l.filter((o) => o.t < o.d);
  }
  render(dt) { const L = this.l; this.m.count = L.length; if (!L.length) return; const q = new THREE.Quaternion(); L.forEach((o, i) => { if (o.w) o.q.premultiply(q.setFromAxisAngle(o.a, o.w * dt)); const k = Math.min(1, (o.d - o.t) * 2.5); this.m.setMatrixAt(i, M.compose(o.p, o.q, S.set(o.s[0] * k, o.s[1] * k, o.s[2] * k))); this.m.setColorAt(i, C.set(o.c)); }); this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}
