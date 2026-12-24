import * as THREE from 'three';
import { buildParts, part, ease, clamp, smooth } from '../core/util.js';
import { slab, blade } from './plates.js';
const PI = Math.PI, q = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** Missile launchers folded into the suit: a six-tube pod behind each shoulder and a single rail on each forearm. They come up when a weapon is fired and fold away after it. */
export class Racks {
  constructor(suit) {
    this.suit = suit; this.k = { pod: 0, rail: 0 }; this.want = { pod: 0, rail: 0 }; this.rec = [0, 0, 0, 0]; this.tube = [0, 0]; this.pods = []; this.rails = [];
    this.paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 });
    const box = (w, h, d, t, p, r) => part(new THREE.BoxGeometry(w, h, d), t, p, r), ring = (x, z, y) => part(new THREE.TorusGeometry(0.0215, 0.0032, 6, 14), 1, [x, y, z], [PI / 2, 0, 0]), hole = (x, z, y) => part(new THREE.CylinderGeometry(0.0195, 0.0195, 0.012, 14), 3, [x, y, z]);
    for (const s of [1, -1]) {
      const g = new THREE.Group(), lift = new THREE.Group(); g.position.set(s * 0.142, 0.262, -0.118); g.rotation.set(-0.2, 0, -s * 0.16); suit.joints.chest.add(g); g.add(lift);
      const T = []; for (const x of [-0.026, 0.026]) for (const z of [-0.05, 0, 0.05]) T.push([x, z]); // tubes open upward, so they also point ahead when the suit lies flat in flight
      const c = [[-0.052, -0.084], [0.052, -0.084], [0.062, -0.074], [0.062, 0.074], [0.052, 0.084], [-0.052, 0.084], [-0.062, 0.074], [-0.062, -0.074]].map(([x, z]) => [x, z]);
      lift.add(new THREE.Mesh(buildParts([slab(c, 0.12, 0, [0, 0, 0], [-PI / 2, 0, 0], 0.005), slab(c.map(([x, z]) => [x * 1.06, z * 1.05]), 0.014, 1, [0, 0.086, 0], [-PI / 2, 0, 0], 0.004), slab(c.map(([x, z]) => [x * 0.9, z * 0.93]), 0.008, 2, [0, 0.118, 0], [-PI / 2, 0, 0], 0.003), ...T.map(([x, z]) => ring(x, z, 0.129)), ...T.map(([x, z]) => hole(x, z, 0.124)), box(0.004, 0.05, 0.1, 1, [s * 0.066, 0.055, 0]), box(0.018, 0.1, 0.018, 2, [-0.03, -0.03, 0.03]), box(0.018, 0.1, 0.018, 2, [0.03, -0.03, -0.03])], [1, 2, 3, 4]), this.paint));
      const tips = T.map(([x, z]) => { const o = new THREE.Mesh(new THREE.ConeGeometry(0.0145, 0.036, 12), this.tip ??= new THREE.MeshStandardMaterial({ color: 0xb02018, metalness: 0.3, roughness: 0.4 })); o.position.set(x, 0.137, z); lift.add(o); return o; });
      const doors = [1, -1].map((d) => { const h = new THREE.Group(); h.position.set(d * 0.064, 0.012, 0); g.add(h); const m = new THREE.Mesh(buildParts([slab([[-0.066, -0.082], [0, -0.09], [0, 0.09], [-0.066, 0.082]].map(([x, z]) => [x * d, z]), 0.009, 0, [0, 0, 0], [-PI / 2, 0, 0], 0.003), box(0.03, 0.004, 0.1, 1, [-d * 0.03, 0.011, 0])], [1, 2, 3, 4]), this.paint); h.add(m); h.userData.d = d; return h; });
      g.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; }); this.pods.push({ g, lift, doors, tips, tubes: T, gone: 0 });
    }
    for (const n of ['L', 'R']) {
      const s = n === 'L' ? 1 : -1, g = new THREE.Group(), arm = new THREE.Group(); g.position.set(s * 0.012, -0.055, -0.066); suit.joints['fore' + n].add(g); arm.rotation.x = 0; g.add(arm); // hinged near the elbow, lying along the forearm; the hand is towards -y
      arm.add(new THREE.Mesh(buildParts([box(0.046, 0.2, 0.016, 0, [0, -0.1, -0.008]), box(0.036, 0.21, 0.01, 2, [0, -0.1, -0.019]), box(0.01, 0.2, 0.02, 1, [0.024, -0.1, -0.02]), box(0.01, 0.2, 0.02, 1, [-0.024, -0.1, -0.02]), box(0.05, 0.024, 0.03, 2, [0, -0.012, -0.012])], [1, 2, 3, 4]), this.paint));
      const load = new THREE.Mesh(buildParts([part(new THREE.CylinderGeometry(0.02, 0.02, 0.15, 14), 0, [0, -0.1, -0.043]), part(new THREE.ConeGeometry(0.02, 0.05, 14), 1, [0, -0.2, -0.043], [PI, 0, 0]), part(new THREE.CylinderGeometry(0.0212, 0.0212, 0.012, 14), 1, [0, -0.15, -0.043]), ...[0, 1, 2, 3].map((i) => blade([[0.0, 0.018], [0.02, 0.045], [-0.012, 0.045], [-0.045, 0.018]], 0.004, 2, [0, -0.04, -0.043], [PI / 2, (i * PI) / 2 + 0.78, 0], 0.001))], [0xc9ccd0, 0xb3231c, 0x2c2f34]), this.shell ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.36, clearcoat: 0.5 })); arm.add(load);
      g.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; }); this.rails.push({ g, arm, load });
    }
    this.step(0);
  }
  /** Same paint as the rest of the suit. */
  colour() { const p = this.suit.pal, slots = [p[0], p[1], new THREE.Color(0x33363b), new THREE.Color(0x07080a)]; for (const o of [...this.pods.flatMap((x) => [x.lift.children[0], ...x.doors.map((d) => d.children[0])]), ...this.rails.map((r) => r.arm.children[0])]) { const g = o.geometry, t = g.attributes.tint, c = g.attributes.color; for (let i = 0; i < t.count; i++) { const k = slots[t.getX(i)]; c.setXYZ(i, k.r, k.g, k.b); } c.needsUpdate = true; } }
  /** part: 'pod' for the shoulders, 'rail' for the forearms. */
  open(part, secs) { const was = this.want[part] > 0; this.want[part] = Math.max(this.want[part], secs); if (!was) { if (part === 'pod') for (const p of this.pods) p.gone = 0; return true; } return false; }
  /** Where the next missile leaves, and which way it points. i counts up through one salvo. */
  muzzle(kind, i, out, dir) {
    if (kind === 'swarm') { const P = this.pods[i % 2], t = P.tubes[Math.floor(i / 2) % 6]; P.gone = Math.max(P.gone, Math.floor(i / 2) + 1); this.rec[i % 2] = 1; P.lift.updateWorldMatrix(true, false); out.set(t[0], 0.17, t[1]).applyMatrix4(P.lift.matrixWorld); dir.copy(Y).transformDirection(P.lift.matrixWorld); return; }
    if (kind === 'cluster') { const P = this.pods[i % 2]; P.gone = 6; this.rec[i % 2] = 1; P.lift.updateWorldMatrix(true, false); out.set(0, 0.2, 0).applyMatrix4(P.lift.matrixWorld); dir.copy(Y).transformDirection(P.lift.matrixWorld); return; }
    const R = this.rails[i % 2]; this.rec[2 + (i % 2)] = 1; R.fired = true; R.arm.updateWorldMatrix(true, false); out.set(0, -0.2, -0.06).applyMatrix4(R.arm.matrixWorld); dir.set(0, -1, -0.12).normalize().transformDirection(R.arm.matrixWorld);
  }
  step(dt) {
    const key = this.suit.pal[0].getHex() + this.suit.pal[1].getHex() * 3; if (key !== this.key) { this.key = key; this.colour(); }
    for (const p of ['pod', 'rail']) { this.want[p] = Math.max(0, this.want[p] - dt); const to = this.want[p] > 0 ? 1 : 0; this.k[p] = clamp(this.k[p] + Math.sign(to - this.k[p]) * Math.min(Math.abs(to - this.k[p]), dt * (to ? 7 : 3.2))); }
    this.rec = this.rec.map((x) => x * (1 - ease(16, dt))); const a = this.k.pod, r = this.k.rail, hide = this.suit.build.value < 0.98;
    this.pods.forEach((p, i) => { p.g.visible = a > 0.002 && !hide; if (!p.g.visible) return; const o = smooth(clamp(a / 0.45)), u = smooth(clamp((a - 0.3) / 0.7)); p.doors.forEach((d) => (d.rotation.z = -d.userData.d * o * 2.05)); p.lift.position.y = -0.125 + 0.13 * u - this.rec[i] * 0.02; p.lift.scale.setScalar(0.82 + 0.18 * u); p.g.scale.setScalar(clamp(a * 8)); p.tips.forEach((t, j) => (t.visible = j >= p.gone)); });
    this.rails.forEach((R, i) => { R.g.visible = r > 0.002 && !hide; if (!R.g.visible) { R.fired = false; return; } const u = smooth(r); R.arm.rotation.x = 0.34 * u; R.g.scale.setScalar(clamp(r * 6)); R.arm.position.z = 0.03 - 0.05 * u + this.rec[2 + i] * 0.012; R.load.visible = !R.fired; });
  }
}
