import * as THREE from 'three';
import { CITY } from '../../config.js';
import { Grove, plants } from '../plants.js';
import { SITE } from './site.js';
import { Hall } from './hall.js';
import { kits, solidMaterial, towerGlass, clearGlass, poolMaterial, Mirror } from './parts.js';
const { N } = CITY, X = SITE.x, Z = SITE.z, M = new THREE.Matrix4(), V = new THREE.Vector3();
/** Ardent Tower: the pilot's own tower at the north edge of the park, a fluted shaft whose side walls swing out to carry the flight deck, with its name along the rim and a tall fin behind. Made by tools/home/tower.py. */
export class Tower {
  static claim(w) { w.claimed[SITE.j * N + SITE.i] = 1; }
  constructor(w) {
    const K = kits.tower, G = this.group = new THREE.Group(), D = w.detail; this.w = w; this.K = K; G.position.set(X, 0, Z); w.group.add(G); this.t = 0;
    const put = (n, m, o = {}) => { const g = K.geo(n); if (!g) return null; const x = new THREE.Mesh(g, m); x.castShadow = o.cast ?? true; x.receiveShadow = true; x.name = n; if (o.order) x.renderOrder = o.order; G.add(x); return x; };
    this.glassMat = towerGlass(D); this.solidMat = solidMaterial(D); this.clear = clearGlass(); this.glass = put('glass', this.glassMat); this.solid = put('solid', this.solidMat); this.near = put('near', this.solidMat, { cast: false }); this.foot = put('foot', this.solidMat); this.plaza = put('plaza', this.solidMat); this.panes = put('clear', this.clear, { cast: false, order: 3 }); this.pool = put('water', poolMaterial(), { cast: false }); this.cradle = put('cradle', this.solidMat, { cast: false }); this.cradle.userData.moves = true;
    const P = w.physics; for (const [x, y, z, a, b, c, qx, qy, qz, qw] of K.J.solids) P.slab(X + x, y, Z + z, a, b, c, { x: qx, y: qy, z: qz, w: qw }); for (const [p, i] of K.J.tris) { const q = Float32Array.from(p, (v, k) => v + (k % 3 === 0 ? X : k % 3 === 2 ? Z : 0)); P.tri(q, Uint32Array.from(i)); }
    const D0 = SITE.deck; w.kit.mass(X, 0, Z, 40, D0 + 11, 34, true); SITE.out(0, 0, -7, V); w.kit.mass(V.x, D0 + 11, V.z, 16, 43, 24, true); SITE.out(0, 0, 32, V); w.kit.mass(V.x, D0 - 8, V.z, 30, 8, 30, true);
    if (plants.street) w.groves.push(new Grove(w, 'street', K.J.trees.map(([x, y, z, h]) => [X + x, y - 0.1, Z + z, h]), { tint: 0x8fae4e, time: w.wind })); if (plants.scrub) { const l = []; K.J.beds.forEach(([x, z, sx, sz], b) => { for (let i = 0; i < 9; i++) { const u = ((i * 0.618 + b * 0.31) % 1) - 0.5, v = ((i * 0.414 + b * 0.17) % 1) - 0.5; l.push([X + x + u * (sx - 1.2), 0.72, Z + z + v * (sz - 1.2), 0.9 + ((i * 7) % 5) * 0.16]); } }); w.groves.push(new Grove(w, 'scrub', l, { dye: 0.4, tint: 0x7f9a4a, time: w.wind, near: 0.6 })); }
    // red lights that warn aircraft
    const g = new THREE.SphereGeometry(0.34, 10, 8), B = this.lights = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xff2a14 }), K.J.beacons.length); K.J.beacons.forEach(([x, y, z], i) => B.setMatrixAt(i, M.makeTranslation(x, y, z))); B.frustumCulled = false; G.add(B);
    this.sky = new Mirror(w, SITE.out(-46, 74, 26)); G.updateMatrixWorld(true); this.hall = w.base = new Hall(w, this);
  }
  snap() { this.hall.snap(); this.group.visible = false; this.sky.snap(); this.group.visible = true; const e = this.sky.texture; if (e) this.setSky(e); }
  setSky(e) { if (this.env === e) return; this.env = e; this.glassMat.envMap = e; this.glassMat.needsUpdate = true; }
  render(dt, cam) {
    const e = cam.matrixWorld.elements, dx = e[12] - X, dz = e[14] - Z, d = Math.hypot(dx, dz), k = this.w.hours.k; this.sky.render(dt); this.setSky(this.sky.texture ?? null); this.glassMat.envMapIntensity = this.w.def.env * 1.05; this.glassMat.userData.day.value = Math.max(0.02, k.day + k.dusk * 0.45) * (1 - this.w.hours.storm * 0.5);
    this.near.visible = d < 240 && this.w.detail; this.panes.visible = this.pool.visible = d < 420; this.foot.visible = d < 700; { const in_ = this.hall.indoor || this.hall.below(cam.position); this.foot.visible &&= !in_; this.plaza.visible = !in_; this.glass.visible = !in_; this.pool.visible &&= !in_; this.near.visible &&= !in_ || this.w.detail; } this.t += dt; const a = Math.max(0, Math.sin(this.t * 2.1)) ** 3; this.lights.material.color.setRGB(0.5 + 5.5 * a, 0.05 + 0.5 * a, 0.03 + 0.22 * a);
    this.hall.render(dt, cam); const y = 24 + 10 * Math.sin(this.t * 0.03), c = this.cradle; c.visible = d < 300; SITE.out(9.6, y, 19.9 - 0.18 * y, c.position); c.position.x -= X; c.position.z -= Z; c.rotation.y = SITE.turn;
  }
  dispose() { this.sky.dispose(); }
}
