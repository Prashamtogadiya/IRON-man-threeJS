import * as THREE from 'three';
import { G } from '../../core/physics.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion();
/** Place and turn of something big that moves in the 60 Hz step, with a smooth picture in between. */
export class Rig {
  constructor() { this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.p0 = new THREE.Vector3(); this.q0 = new THREE.Quaternion(); this.rp = new THREE.Vector3(); this.rq = new THREE.Quaternion(); }
  keep() { this.p0.copy(this.p); this.q0.copy(this.q); }
  snap() { this.keep(); this.rp.copy(this.p); this.rq.copy(this.q); }
  mix(k) { this.rp.lerpVectors(this.p0, this.p, k); this.rq.slerpQuaternions(this.q0, this.q, k); }
  /** A point given in the thing's own metres, now and in the picture. */
  at(p, out) { return out.set(p[0], p[1], p[2]).applyQuaternion(this.q).add(this.p); }
  mid(p, out) { return out.set(p[0], p[1], p[2]).applyQuaternion(this.rq).add(this.rp); }
}
/** Solid boxes that move along with a Rig. list: [half x, half y, half z, x, y, z]. set(null) puts them away. */
export function blocks(g, list) {
  const F = g.physics, world = F.world, B = list.map((l) => ({ l, b: F.mover(l[0], l[1], l[2], G.CRAFT) })); let away = true;
  return { set(rig, on = true) { if (F.world !== world) return; if (!rig || !on) { if (away) return; away = true; for (const o of B) o.b.setTranslation({ x: 0, y: -500, z: 0 }, false); return; } for (const { l, b } of B) { v.set(l[3], l[4], l[5]).applyQuaternion(rig.q).add(rig.p); if (away) { b.setTranslation(v, true); b.setRotation(rig.q, true); } b.setNextKinematicTranslation(v); b.setNextKinematicRotation(rig.q); } away = false; }, free() { if (F.world === world) for (const o of B) world.removeRigidBody(o.b); B.length = 0; } };
}
