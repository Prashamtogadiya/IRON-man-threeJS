import * as THREE from 'three';
import { CITY } from '../../config.js';
import { Grove, plants } from '../plants.js';
import { mood } from '../mood.js';
import { kits, solidMaterial, towerGlass, clearGlass, poolMaterial, Mirror } from './parts.js';
const { N, PITCH, HALF } = CITY, I = 5, J = 4, X = -HALF + (I + 0.5) * PITCH, Z = -HALF + (J + 0.5) * PITCH, V = new THREE.Vector3(), M = new THREE.Matrix4();
/** Where the tower stands, and the height of its flight deck. */
export const SITE = { x: X, z: Z, deck: 262, pad: 35, walk: 26 };
/** Ardent Tower: the pilot's own tower at the north edge of the park. Made by tools/home/tower.py. */
export class Tower {
  static claim(w) { w.claimed[J * N + I] = 1; }
  constructor(w) {
    const K = kits.tower, G = this.group = new THREE.Group(), D = w.detail; this.w = w; this.K = K; G.position.set(X, 0, Z); w.group.add(G); this.t = 0;
    const put = (n, m, o = {}) => { const g = K.geo(n); if (!g) return null; const x = new THREE.Mesh(g, m); x.castShadow = o.cast ?? true; x.receiveShadow = true; x.name = n; if (o.order) x.renderOrder = o.order; G.add(x); return x; };
    this.glassMat = towerGlass(D); this.solidMat = solidMaterial(D); this.clear = clearGlass(); this.glass = put('glass', this.glassMat); this.solid = put('solid', this.solidMat); this.near = put('near', this.solidMat, { cast: false }); this.foot = put('foot', this.solidMat); this.plaza = put('plaza', this.solidMat); this.panes = put('clear', this.clear, { cast: false, order: 3 }); this.pool = put('water', poolMaterial(), { cast: false }); this.cradle = put('cradle', this.solidMat, { cast: false }); this.cradle.userData.moves = true;
    const P = w.physics; for (const [x, y, z, a, b, c, qx, qy, qz, qw] of K.J.solids) P.slab(X + x, y, Z + z, a, b, c, { x: qx, y: qy, z: qz, w: qw }); for (const [p, i] of K.J.tris) { const q = Float32Array.from(p, (v, k) => v + (k % 3 === 0 ? X : k % 3 === 2 ? Z : 0)); P.tri(q, Uint32Array.from(i)); }
    w.kit.mass(X, 0, Z, 48, 262, 30, true); w.kit.mass(X, 262, Z - 6, 38, 60, 14, true);
    if (plants.street) w.groves.push(new Grove(w, 'street', K.J.trees.map(([x, y, z, h]) => [X + x, y - 0.1, Z + z, h]), { tint: 0x8fae4e, time: w.wind })); if (plants.scrub) { const l = []; K.J.beds.forEach(([x, z, sx, sz], b) => { for (let i = 0; i < 9; i++) { const u = ((i * 0.618 + b * 0.31) % 1) - 0.5, v = ((i * 0.414 + b * 0.17) % 1) - 0.5; l.push([X + x + u * (sx - 1.2), 0.72, Z + z + v * (sz - 1.2), 0.9 + ((i * 7) % 5) * 0.16]); } }); w.groves.push(new Grove(w, 'scrub', l, { dye: 0.4, tint: 0x7f9a4a, time: w.wind, near: 0.6 })); }
    // red lights that warn aircraft
    const g = new THREE.SphereGeometry(0.34, 10, 8), B = this.lights = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xff2a14 }), K.J.beacons.length); K.J.beacons.forEach(([x, y, z], i) => B.setMatrixAt(i, M.makeTranslation(x, y, z))); B.frustumCulled = false; G.add(B);
    this.sky = new Mirror(w, new THREE.Vector3(X, 176, Z + 44)); G.updateMatrixWorld(true); this.hide = [];
  }
  snap() { this.group.visible = false; this.sky.snap(); this.group.visible = true; const e = this.sky.texture; if (e) this.setSky(e); }
  setSky(e) { if (this.env === e) return; this.env = e; this.glassMat.envMap = e; this.glassMat.needsUpdate = true; }
  render(dt, cam) {
    const e = cam.matrixWorld.elements, dx = e[12] - X, dz = e[14] - Z, d = Math.hypot(dx, dz), k = this.w.hours.k; this.sky.render(dt); this.setSky(this.sky.texture ?? null); this.glassMat.envMapIntensity = this.w.def.env * 1.05; this.glassMat.userData.day.value = Math.max(0.02, k.day + k.dusk * 0.45) * (1 - this.w.hours.storm * 0.5);
    this.near.visible = d < 240 && this.w.detail; this.panes.visible = this.pool.visible = d < 420; this.foot.visible = d < 700; this.t += dt; const a = Math.max(0, Math.sin(this.t * 2.1)) ** 3; this.lights.material.color.setRGB(0.5 + 5.5 * a, 0.05 + 0.5 * a, 0.03 + 0.22 * a);
    const y = 110 + 38 * Math.sin(this.t * 0.021), c = this.cradle; c.visible = d < 300; c.position.set(8.5, y, 0); const s = 8.5 / 24.2, f = Math.sqrt(1 - s * s); c.position.z = 1.35 + 16.3 * f ** 1.7 + 1.1; c.rotation.y = Math.atan2(27.7 * f ** 0.7 * s, 24.2) * 0.95;
  }
  dispose() { this.sky.dispose(); }
}
