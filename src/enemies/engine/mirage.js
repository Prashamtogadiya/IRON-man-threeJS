import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand } from '../../core/util.js';
import { Walker } from './walker.js';
import { LATTICE as D } from './spec.js';
import { latticeRig } from './rig.js';
// A picture of the Lattice, thrown on the city by its own signs. It aims like the real one and cannot hurt you. One shot, or a scan, and it is gone.
const v = new THREE.Vector3(), w = new THREE.Vector3(), CYAN = 0x39f0d8;
class Phantom {
  constructor(e, E) { this.e = e; this.g = E.g; this.W = new Walker(D, E.g.physics, e.pos); this.look = new THREE.Vector3(0, 0, 1); this.doors = this.mast = 0; this.cables = { list: [] }; this.t = 0; this.aim = rand(1, 2.6); this.life = 11; this.at = new THREE.Vector3(); }
  stand(c, n) { const { W, e } = this; e.pos.copy(c); e.prev.copy(c); W.frame(n, v.copy(this.g.player.pos).sub(c)); W.plant(); W.before(); for (const L of W.legs) if (!L.held) { W.local(L.rest, L.foot); L.foot0.copy(L.foot); L.n.copy(W.up); } }
  after() {}
  step(dt, P) {
    const { e, W, g } = this; this.t += dt; e.falls = 1e9; W.before(); W.springs(dt); e.yaw = Math.atan2(W.fwd.x, W.fwd.z); W.local(v.set(...D.head), w); v.copy(P.pos).sub(w).normalize(); this.look.lerp(v, ease(4, dt)).normalize(); e.ws.forEach((s, i) => W.local(v.fromArray(D.body[i]), s.p)); e.ws.forEach((s, i) => (s.r = D.body[i][3]));
    const k = this.t - this.aim, B = e.rig.beams[0]; e.wind = k > 0 && k < 1 ? k : 0; B.show = k > 0 && k < 1.5; if (B.show) { B.a.copy(w).addScaledVector(this.look, D.eye[2]); if (k < 1) this.at.lerp(P.pos, k < 0.1 ? 1 : ease(5, dt)); v.copy(this.at).sub(B.a).normalize(); B.b.copy(B.a).addScaledVector(v, g.physics.cast(B.a, v, 160)); B.on = k < 1 ? k * 0.9 : 1; } else if (k > 1.5) this.aim = this.t + rand(1.5, 3);
    if (this.t > this.life || P.dead || g.abilities.arsenal.scanT > 0) this.fade();
  }
  fade() { const { e } = this; if (!e.dead) this.g.enemies.damage(e, e.max * 9, e.center, 'crash'); }
}
pack({
  id: 'mirage', stats: { name: 'False signal', hp: 10, dmg: 0, reward: 0, speed: 0 },
  meta: { make: (world) => latticeRig(world, true), r: 4, fly: 1, boom: 0, drop: 30, small: true, wake: 0.5,
    begin(e, E) { e.S = new Phantom(e, E); e.ws = D.body.map(([, , , r]) => ({ p: e.pos.clone(), r, weak: false })); }, stun: () => {}, hurt: (e, n) => Math.max(n, e.max * 2),
    die(e, E) { const { g } = E; for (const B of e.rig.beams) B.show = false; g.fx.ring(e.pos, 9, CYAN, e.S.W.up, 0.4); g.fx.sparks(e.pos, 30, CYAN, 16, 0.12); g.sound.play('zap', g.near(e.pos, 160), e.pos); return true; } },
  mind(e, dt, P) { e.S.step(dt, P); },
});
