import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand } from '../../core/util.js';
import { Walker } from './walker.js';
import { army, build, plating } from '../army/kit.js';
// Ticks: six-legged mines, as big as a dog. They run along walls and ceilings, jump on you, hold on, and count down. Shake them off with a dodge or a punch: what they hit then is their problem.
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), HOT = 0xff3b20;
const D = Math.PI / 180, SPEC = { ride: 0.72, coxa: 0.18, femur: 0.86, tibia: 1.02, ankle: 0.04, span: 1.9, trig: 0.4, turn: 6, tilt: 9, push: 5, legs: [48, 92, 138].flatMap((a) => [1, -1].map((s) => ({ hip: [s * 0.3, 0, Math.cos(a * D) * 0.34], rest: [s * Math.sin(a * D) * 1.25, Math.cos(a * D) * 1.25] }))) };
const HOLD = [[0.12, 0.38, -0.42, 0], [-0.36, 0.3, -0.18, -1.2], [0.1, -0.1, 0.4, 3.1], [0.34, 0.1, 0.22, 1.9]];
/** Feet of something this small only have to look busy. */
class Scuttler extends Walker { steps(dt) { this.gait = (this.gait ?? 0) + dt * (4 + this.vel.length() * 2.2); this.dangle(dt, this.run, 40); } run = (L, out) => { const a = this.gait * 3 + (L.i % 2) * Math.PI + (L.i >> 1) * 2.1, k = clamp(this.vel.length() / 4); return out.set(L.rest.x, L.rest.y + Math.max(0, Math.sin(a)) * 0.34 * k, L.rest.z - Math.cos(a) * 0.36 * k); }; }

export class Tick {
  constructor(e, E) { this.e = e; this.E = E; this.g = E.g; this.F = E.g.physics; this.W = new Scuttler(SPEC, this.F, e.pos); this.W.frame(UP, v.set(Math.sin(e.yaw), 0, Math.cos(e.yaw))); this.vel = new THREE.Vector3(0, -4, 0); this.mode = 'air'; this.t = 0; this.beep = 0; this.lamp = 0; this.wait = rand(0.2, 1.4); this.W.dangle(1, this.tuck, 60); this.W.before(); }
  tuck = (L, out) => out.set(L.rest.x * 0.5, -0.5, L.rest.z * 0.5);
  grab = (L, out) => out.set(L.rest.x * 0.34, -0.62 + Math.sin(this.t * 22 + L.i) * 0.03, L.rest.z * 0.4);
  to(m) { this.mode = m; this.t = 0; }
  near(r) { return this.g.near(this.e.pos, r); }
  tone(hz) { if ((this.beep -= 1 / 60) <= 0) { this.beep = 1 / hz; this.lamp = 1; this.g.sound.play('tick', this.near(60) * 1.4, this.e.pos); } }
  step(dt, P) {
    const { e, W, F, g } = this; this.t += dt; e.falls = 1e9; this.lamp = Math.max(0, this.lamp - dt * 7); W.before(); this['m_' + this.mode](dt, P); e.vel.copy(this.mode === 'crawl' ? W.vel : this.vel); e.spd = e.vel.length(); e.yaw = Math.atan2(W.fwd.x, W.fwd.z); if (Math.abs(e.pos.x) > 640 || Math.abs(e.pos.z) > 640) this.burst();
  }
  /** Falls or flies until it touches something it can hold on to. */
  fly(dt, grav) { const { e, W, F } = this, V = this.vel; V.y -= grav * dt; const s = V.length() || 1; u.copy(V).multiplyScalar(1 / s); const h = F.castNormal(e.pos, u, s * dt + 0.35); if (h) { v.set(h.n.x, h.n.y, h.n.z); e.pos.addScaledVector(u, Math.max(0, h.t - 0.3)); return h; } e.pos.addScaledVector(V, dt); const lo = F.land(e.pos.x, e.pos.z) + 0.3; if (e.pos.y < lo) { e.pos.y = lo; v.copy(UP); return { n: UP, t: 0 }; } return null; }
  land(n) { const { W, e } = this; w.copy(this.vel); W.frame(n, w.lengthSq() > 1 ? w : W.fwd); W.vel.set(0, 0, 0); e.pos.addScaledVector(n, SPEC.ride * 0.6); this.to('crawl'); this.wait = rand(0.35, 1); this.g.sound.play('plate', this.near(50) * 0.6, e.pos); }
  m_air(dt) { const h = this.fly(dt, 18); this.W.frame(this.W.up, this.W.fwd); this.W.dangle(dt, this.tuck, 14); if (h) this.land(v.clone()); }
  m_crawl(dt, P) {
    const { e, W, F, g } = this; w.copy(P.pos).sub(e.pos); const l = w.length() || 1; w.multiplyScalar(1 / l); v.crossVectors(W.up, w); w.addScaledVector(v, Math.sin(e.t * 1.7 + e.orbit) * 0.5); if (!W.walk(dt, w, e.speed * (l > 60 ? 1.7 : 1), w)) { this.vel.copy(W.vel); this.to('air'); return; }
    this.wait -= dt; if (l < 45) this.tone(l < 24 ? 3 : 1.4); if (this.wait < 0 && l < 26 && !P.dead && F.clear(v.copy(e.pos).addScaledVector(W.up, 0.5), P.pos)) { this.to('crouch'); this.E.tell(e, 'Jump'); }
  }
  m_crouch(dt, P) { const { e, W } = this; this.tone(12); W.vel.set(0, 0, 0); w.copy(P.pos).sub(e.pos).normalize(); W.walk(dt, v.set(0, 0, 0), 0, w); W.sink = Math.min(0.4, this.t * 1.2); e.wind = clamp(this.t / 0.5); if (this.t > 0.5) { W.sink = 0; e.wind = 0; const s = 31, T = e.pos.distanceTo(P.pos) / s; this.vel.copy(P.pos).addScaledVector(P.vel, T * 0.8).sub(e.pos).normalize().multiplyScalar(s); this.vel.y += 4.5 * T; this.g.sound.play('whoosh', this.near(60), e.pos); this.to('leap'); } }
  m_leap(dt, P) {
    const { e, W, g } = this, h = this.fly(dt, 9); w.copy(this.vel).normalize(); W.frame(v.copy(w).negate().addScaledVector(UP, 0.4), w); W.dangle(dt, this.tuck, 14); if (!P.dead && e.pos.distanceTo(P.pos) < 1.7) { if (P.invuln > 0 || P.dash || P.evadeT > 0) { g.goals.bump('shaken'); this.vel.multiplyScalar(0.7); this.to('air'); return; } const used = this.E.list.filter((o) => o.S?.mode === 'hold').length; this.seat = HOLD[used % HOLD.length]; this.to('hold'); g.sound.play('grab', 0.9, P.pos); g.sound.play('plate', 1, P.pos); g.hud.toast('A tick holds on to you. Dodge or punch to shake it off', true); g.input.rumble(0.5, 160); return; }
    if (h) this.land(v.clone()); else if (this.t > 1.6) this.to('air');
  }
  /** On your back. Two seconds to get rid of it. */
  m_hold(dt, P) {
    const { e, W, g } = this, [x, y, z, a] = this.seat, s = Math.sin(P.yaw), c = Math.cos(P.yaw); e.pos.set(P.pos.x + x * c + z * s, P.pos.y + y, P.pos.z - x * s + z * c); u.set(e.pos.x - P.pos.x, 0.1, e.pos.z - P.pos.z).normalize(); W.frame(u, w.set(Math.sin(P.yaw + a) * 0.2, 1, Math.cos(P.yaw + a) * 0.2)); e.pos.addScaledVector(u, 0.3); W.dangle(dt, this.grab, 30); this.tone(4 + this.t * 7); P.shake = Math.max(P.shake, 0.04); this.vel.copy(P.vel);
    if (P.evadeT > 0 || P.dash || P.invuln > 0.05 || g.abilities.melee.active) { const t = this.E.ranked(P, 60).find((o) => o !== e && o.type !== 'tick'); if (t) w.copy(t.center).sub(e.pos).normalize(); else w.copy(u); this.vel.copy(w).multiplyScalar(36); this.vel.y += 3; this.to('thrown'); g.sound.play('snap', 0.9, P.pos); g.goals.bump('shaken'); return; }
    if (this.t > 2.1 || P.dead) { if (!P.dead) P.damage(e.dmg, e.pos, 14); this.burst(); }
  }
  m_thrown(dt) { const { e, E, W } = this, h = this.fly(dt, 7); W.spin_ = (W.spin_ ?? 0) + dt; W.pose(q.setFromAxisAngle(v.set(1, 0.3, 0).normalize(), dt * 16).multiply(W.q)); W.dangle(dt, this.tuck, 20); this.tone(16); let hit = !!h || this.t > 1.7; for (const o of E.list) if (o !== e && !o.dead && o.type !== 'tick' && (o.ws ? o.ws.some((s) => s.p.distanceTo(e.pos) < s.r + 0.9) : o.center.distanceTo(e.pos) < o.radius + 1.1)) hit = true; if (hit) this.burst(true); }
  burst(mine) { const { e, E, g } = this; if (e.dead) return; if (mine) { for (const o of E.within(e.pos, 5.5)) if (o !== e && !o.dead) E.damage(o, 260, e.pos, 'crit'); g.hud.toast('Return to sender', true); } E.damage(e, e.max * 9, e.pos, 'crash'); }
}

const made = {};
function shapes() { const k = army.small ? 1 : 0, l = army.small ? 2 : 1; if (made[k]) return made[k]; const G = { body: build('lattice_head', 'lattice', [['head', 0, 1, 8]])[k], femur: build('lattice_femur', 'lattice', [['femur', 0, 1, 8]])[l], tibia: build('lattice_tibia', 'lattice', [['tibia', 0, 1, 8]])[l] }; for (const g of Object.values(G)) for (const a of ['skinIndex', 'skinWeight']) g.deleteAttribute(a); return (made[k] = G); }
export function tickRig(world) {
  const root = new THREE.Group(), G = shapes(), mat = plating('lattice', world, { grain: 0.5, pal: [0x59616c, 0xc8741a, 0x24272d, 0xb4b9be, 0xff2a10, 0x101318] }), n = SPEC.legs.length, on = (o) => { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; root.add(o); return o; }, body = on(new THREE.Mesh(G.body, mat)); body.matrixAutoUpdate = false; const F = on(new THREE.InstancedMesh(G.femur, mat, n)), T = on(new THREE.InstancedMesh(G.tibia, mat, n)), J = new THREE.Vector3(), K = new THREE.Vector3(), A = new THREE.Vector3(), P0 = new THREE.Vector3(), foot = new THREE.Vector3(), Q = new THREE.Quaternion();
  const limb = (a, b, out, len, wide) => { Y.copy(b).sub(a); const l = Y.length() || 1; Y.multiplyScalar(1 / l); Z.copy(out).addScaledVector(Y, -out.dot(Y)).normalize(); X.crossVectors(Y, Z); return M.makeBasis(X, Y, Z).scale(S.set(wide, l / len, wide)).setPosition(a); };
  const R = { root, mat, free: true, spheres: [[0, 0.1, 0, 0.75]], height: 0.9, hand: [0, 0, 0], anim() {}, meshes: [body] };
  R.place = (e, c, back, now) => { const B = e.S, W = B.W; Q.copy(W.q0).slerp(W.q, 1); const g = Math.min(1, e.grow * 1.5); P0.copy(c); body.visible = F.visible = T.visible = !e.dead; if (e.dead) return; body.matrix.compose(P0, Q, S.setScalar(0.4 * g)); mat.userData.u.uLit.value = 0.6 + 3 * B.lamp; for (const L of W.legs) { foot.lerpVectors(L.foot0, L.foot, 1).sub(e.pos).add(c); W.solve(L, P0, Q, foot, J, K, A); v.copy(L.P); F.setMatrixAt(L.i, limb(J, K, v, 8.4, 0.2 * g)); T.setMatrixAt(L.i, limb(K, A, v, 10, 0.2 * g)); } F.instanceMatrix.needsUpdate = T.instanceMatrix.needsUpdate = true; };
  R.dispose = () => { root.removeFromParent(); mat.dispose(); F.dispose(); T.dispose(); }; return R;
}
pack({
  id: 'tick', stats: { name: 'Tick', hp: 46, dmg: 230, reward: 35, speed: 10.5 },
  meta: { make: tickRig, r: 0.75, fly: 1, boom: 3.4, drop: 30, small: true,
    begin(e, E) { e.S = new Tick(e, E); e.toss = (V) => { e.S.vel.copy(V); }; }, stun: () => {}, hurt: (e, n) => n,
    die(e, E) { const { g } = E; g.fx.explode(e.pos, 3.2, HOT); g.world.blast(e.pos, 4, 6); g.sound.play('pop', g.near(e.pos, 120) * 1.3, e.pos); for (const o of E.within(e.pos, 4)) if (o !== e && o.type === 'tick' && !o.dead) g.fx.after(0.09 + Math.random() * 0.12, () => { if (!o.dead) E.damage(o, o.max * 9, o.pos, 'crash'); }); return true; } },
  mind(e, dt, P) { e.S.step(dt, P); },
  squads: { ticks: ['Ticks', 'Mines on legs. They run along the walls. Shoot them early, shake them off with a dodge', [['tick', 7]], 0] },
  worlds: { neon: { bias: { ticks: 2 } }, prime: { bias: { ticks: 1 } } },
});
