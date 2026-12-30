import * as THREE from 'three';
import { angDiff, clamp, ease, smooth } from '../core/util.js';
const UP = new THREE.Vector3(0, 1, 0), go = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), c = new THREE.Vector3(), best = new THREE.Vector3(), R = Math.PI / 180;
/** Ways out, as turns away from where he wants to go: degrees to the side, degrees up. Over it, round it, or both. */
const WAYS = [[0, 14], [0, 28], [0, 44], [0, 62], [0, 84], [16, 0], [-16, 0], [32, 4], [-32, 4], [52, 8], [-52, 8], [78, 10], [-78, 10], [24, 26], [-24, 26], [46, 38], [-46, 38], [100, 24], [-100, 24]];
/** Looks a good second ahead in fast flight. When something solid is in the way he pulls up over it or banks round it, whichever is the smaller turn, and comes back to his course behind it. */
export class Pilot {
  constructor(player) { this.p = player; this.late = 0.55; /* seconds he looks ahead then */ this.way = new THREE.Vector3(); this.reset(); }
  reset() { this.down = 0; this.flare = 0; this.k = 0; this.t = 0; this.on = false; this.free = 9; this.still = 9; this.pitch = null; }
  /** The mouse moved: the view belongs to the player again. */
  touched() { this.still = 0; this.pitch = null; }
  /** With a missile or a diving monster on his tail he turns late and tight, so that they fly into the wall. */
  chased() { const { g, pos } = this.p; return g.shots.hunters.some((h) => h.p.distanceToSquared(pos) < 8100) || g.enemies.list.some((e) => !e.dead && (e.state === 'dive' || e.state === 'ram') && e.center.distanceToSquared(pos) < 8100); }
  /** dir: where he wants to go; it is turned out of the way. speed in m/s. low: he wants to come down, so neither the ground nor a roof is an obstacle. Returns how urgent it is, 0 to 1. */
  clear(dir, speed, dt, low) {
    const { p } = this, F = p.g.physics, ball = (this.ball ??= new F.R.Ball(1.15)), reach = 9 + speed * (this.chased() ? this.late : 1.15), look = (d) => F.world.castShape(p.pos, Q, d, ball, 0, reach, false, undefined, F.walls), far = (d) => { const h = look(d); return h ? h.time_of_impact ?? h.timeOfImpact ?? h.toi : low && d.y < 0 ? reach : floor(F, p.pos, d, reach); };
    this.t -= dt; if (speed > 6) go.copy(p.vel).multiplyScalar(1 / speed); else go.copy(dir); let near = Math.min(far(go), far(dir)); this.still += dt; this.flare = 0; this.down = low ? 0.5 : Math.max(0, this.down - dt);
    if (this.down > 0) { const h = F.castNormal(p.pos, go, reach); if (h?.n?.y > 0.6) { near = reach; this.flare = clamp(1.15 - h.t / (4 + speed * 0.8)); } } // coming down on purpose: a roof or a deck is the place to land, so he brakes and sets down on it
    if (near > reach - 0.5) { this.k *= 1 - ease(5, dt); this.free += dt; if (this.free > 0.25) this.on = false; return this.k; }
    const k = 1 - clamp((near - 3) / (reach - 3)); if (!this.on || this.t <= 0) { this.t = 0.07; this.pick(dir, reach, far); } this.free = 0;
    this.k = Math.max(k, this.k * (1 - ease(3, dt))); const w = smooth(clamp((this.k - 0.1) / 0.45)); if (w > 0.2) { this.on = true; this.p.g.tip('clear', 'He steers clear of walls', 'You can turn this off under Settings, Control'); } dir.lerp(this.way, w).normalize(); return this.k;
  }
  pick(dir, reach, far) {
    r.crossVectors(dir, UP); if (r.lengthSq() < 0.01) r.set(Math.cos(this.p.yaw), 0, -Math.sin(this.p.yaw)); r.normalize(); u.crossVectors(r, dir).normalize(); let least = 1e9;
    for (const [side, up] of WAYS) {
      c.copy(dir).applyAxisAngle(u, -side * R).applyAxisAngle(r, up * R); const d = far(c), turn = Math.acos(clamp(c.dot(dir), -1, 1)), bend = Math.acos(clamp(c.dot(go), -1, 1)), keep = this.on ? Math.acos(clamp(c.dot(this.way), -1, 1)) : 0, cost = turn + bend * 0.5 + keep * 0.45 + (1 - d / reach) * 4 + (d < reach * 0.4 ? 3 : 0);
      if (cost < least) { least = cost; best.copy(c); }
    }
    this.way.copy(best);
  }
  /** The camera swings along, softly, unless the player holds the mouse. Behind the obstacle it goes back to the old height. */
  view(dt) {
    const { p } = this; if (this.still < 0.35 || p.back || p.g.lock?.e) { this.pitch = null; return; }
    if (this.on && this.k > 0.25) { this.pitch ??= p.pitch; const e = ease(2.4 * this.k, dt); p.yaw += angDiff(p.yaw, Math.atan2(-this.way.x, -this.way.z)) * (Math.abs(this.way.y) < 0.9 ? e : 0); p.pitch += (clamp(Math.asin(clamp(this.way.y, -1, 1)), -0.6, 0.75) - p.pitch) * e * 0.8; }
    else if (this.pitch !== null && this.free > 0.2) { p.pitch += (this.pitch - p.pitch) * ease(2.2, dt); if (Math.abs(p.pitch - this.pitch) < 0.01) this.pitch = null; }
  }
}
const Q = { x: 0, y: 0, z: 0, w: 1 };
/** The land is a height field: walk along it. */
function floor(F, p, d, reach) { if (d.y >= 0.25) return reach; for (let i = 1; i <= 6; i++) { const t = (reach * i) / 6; if (p.y + d.y * t < F.height(p.x + d.x * t, p.z + d.z * t) + 2.2) return (reach * (i - 0.5)) / 6; } return reach; }
