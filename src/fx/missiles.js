import * as THREE from 'three';
import { buildParts, part, rand, clamp, ease } from '../core/util.js';
import { blade } from '../player/plates.js';
import { turnTo } from './turn.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), UP = V(0, 1, 0), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), s = V(), m = new THREE.Matrix4(), PI = Math.PI;

/** What Q can fire. n: how many, gap: seconds between them, cold: seconds from leaving the rack to ignition. */
export const MISSILES = {
  swarm: { name: 'Swarm', tag: 'Many small missiles, spread over the monsters in view', n: 5, gap: 0.065, dmg: 42, blast: 5, cold: 0.2, top: 118, push: 260, size: 1, turn: 5.5, swirl: 1, cd: 6, energy: 18, boom: 'pop' },
  heavy: { name: 'Hammer', tag: 'One large missile with a very wide blast', n: 1, gap: 0.2, dmg: 265, blast: 12, cold: 0.42, top: 92, push: 120, size: 2.5, turn: 3.6, swirl: 0.22, cd: 6, energy: 18, boom: 'huge' },
  cluster: { name: 'Cluster', tag: 'Splits over the target and covers the ground in small blasts', n: 1, gap: 0.2, dmg: 60, blast: 4, cold: 0.32, top: 96, push: 150, size: 1.8, turn: 3.8, swirl: 0.35, cd: 6, energy: 18, boom: 'pop', split: 9 },
};
/** Nose along +Z, about half a metre long. Slots: 0 body, 1 nose, 2 band, 3 dark metal, 4 light trim. */
function shape(kind) {
  const L = (pts, t, n = 14) => part(new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), n), t, [0, 0, 0], [PI / 2, 0, 0]), P = [], fins = (n, pts, w, t, turn = 0) => { for (let i = 0; i < n; i++) P.push(blade(pts, w, t, [0, 0, 0], [0, 0, (i * 2 * PI) / n + turn], 0.0016)); };
  if (kind === 0) { // small and quick
    P.push(L([[0.12, 0.034], [0.2, 0.031], [0.255, 0.021], [0.285, 0.008], [0.29, 0]], 1), L([[-0.2, 0.034], [0.05, 0.034]], 0), L([[0.05, 0.0355], [0.075, 0.0355]], 2), L([[0.075, 0.034], [0.12, 0.034]], 4), L([[-0.165, 0.0355], [-0.15, 0.0355]], 2), L([[-0.245, 0.024], [-0.235, 0.029], [-0.2, 0.034]], 3), L([[-0.215, 0], [-0.245, 0.022]], 3));
    fins(4, [[-0.235, 0.03], [-0.255, 0.082], [-0.215, 0.082], [-0.13, 0.032]], 0.006, 3, PI / 4); fins(4, [[0.085, 0.032], [0.078, 0.056], [0.095, 0.056], [0.13, 0.032]], 0.005, 3, PI / 4);
  } else if (kind === 1) { // the hammer: thick, ribbed, with a sensor eye
    P.push(L([[0.13, 0.058], [0.19, 0.055], [0.235, 0.044], [0.262, 0.026], [0.27, 0.018]], 1, 20), L([[0.268, 0.02], [0.284, 0.014], [0.288, 0]], 3, 12), L([[-0.2, 0.058], [0.1, 0.058]], 0, 20), L([[0.1, 0.061], [0.13, 0.061]], 2, 20), L([[-0.02, 0.0605], [-0.005, 0.0605]], 3, 20), L([[-0.12, 0.0605], [-0.105, 0.0605]], 3, 20), L([[-0.075, 0.0598], [-0.06, 0.0598]], 4, 20), L([[-0.265, 0.036], [-0.245, 0.048], [-0.2, 0.058]], 3, 20), L([[-0.22, 0], [-0.262, 0.034]], 3, 14));
    fins(6, [[-0.25, 0.048], [-0.275, 0.122], [-0.225, 0.122], [-0.1, 0.056]], 0.009, 3); fins(4, [[0.02, 0.056], [0.008, 0.09], [0.035, 0.09], [0.1, 0.056]], 0.007, 3, PI / 4); for (let i = 0; i < 4; i++) P.push(part(new THREE.BoxGeometry(0.014, 0.008, 0.2), 4, [Math.sin((i * PI) / 2) * 0.06, Math.cos((i * PI) / 2) * 0.06, -0.05], [0, 0, (-i * PI) / 2]));
  } else if (kind === 2) { // the cluster: a fat drum of small ones behind a thin cap
    P.push(L([[0.15, 0.05], [0.2, 0.042], [0.23, 0.024], [0.24, 0]], 1, 18), L([[-0.06, 0.062], [0.0, 0.064], [0.12, 0.064], [0.15, 0.05]], 0, 18), L([[0.02, 0.0665], [0.035, 0.0665]], 2, 18), L([[0.09, 0.0665], [0.105, 0.0665]], 2, 18), L([[-0.21, 0.04], [-0.06, 0.044], [-0.06, 0.062]], 4, 18), L([[-0.26, 0.028], [-0.21, 0.04]], 3, 18), L([[-0.225, 0], [-0.258, 0.026]], 3, 12));
    for (let i = 0; i < 8; i++) P.push(part(new THREE.BoxGeometry(0.01, 0.008, 0.13), 3, [Math.sin((i * PI) / 4) * 0.064, Math.cos((i * PI) / 4) * 0.064, 0.055], [0, 0, (-i * PI) / 4])); fins(4, [[-0.24, 0.036], [-0.262, 0.1], [-0.215, 0.1], [-0.11, 0.042]], 0.007, 3, PI / 4);
  } else P.push(L([[-0.07, 0.018], [-0.05, 0.026], [0.05, 0.026], [0.085, 0.016], [0.1, 0]], 0, 10), L([[0.02, 0.0275], [0.035, 0.0275]], 2, 10), ...[0, 1, 2].map((i) => blade([[-0.075, 0.016], [-0.095, 0.05], [-0.07, 0.05], [-0.03, 0.024]], 0.005, 3, [0, 0, 0], [0, 0, (i * 2 * PI) / 3], 0.001)));
  return buildParts(P, [0xc9ccd0, 0x23262b, 0xb3231c, 0x34383d, 0xd6a03a]);
}

/** The suit's own missiles: how they look, fly and leave smoke. Shots owns the hits; this class owns everything else about them. */
export class Missiles {
  constructor(game) {
    this.g = game; const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 1.25 });
    this.kinds = [0, 1, 2, 3].map((k) => { const o = new THREE.InstancedMesh(shape(k), mat, k === 3 ? 60 : k ? 12 : 60); o.count = 0; o.frustumCulled = false; o.castShadow = true; game.scene.add(o); return o; });
  }
  /** Put one in the air. from: muzzle, out: which way the rack points, o: target, aim, dmg and so on. */
  fire(kind, from, out, o) {
    const M = MISSILES[kind], { g } = this, v = out.clone().multiplyScalar(rand(8.5, 11)).add(o.vel ?? V()); g.fx.puffs.emit(from, out.x * 3, out.y * 3, out.z * 3, { size: 0.08, to: 0.75, life: 0.7, a: 0.55, color: [0.8, 0.82, 0.85], lift: 0.4 });
    g.shots.add({ own: true, missile: kind, k: kind === 'swarm' ? 0 : kind === 'heavy' ? 1 : 2, p: from, v, dir: out.clone(), dmg: o.dmg, life: 6, color: 0xffa050, size: 0.16 * M.size, blast: M.blast, target: o.target, aim: o.aim, cold: M.cold * rand(0.85, 1.2), lit: 0, ph: rand(6.283), hand: Math.random() < 0.5 ? -1 : 1, spin: rand(6.283), sp: 11, loud: M.size > 2 ? 1.5 : 0.8, pitch: M.size > 2 ? 0.72 : rand(0.95, 1.2), up: o.up ?? 0 }); g.sound.play('eject', 1, from);
  }
  /** One step of flight. Returns true when the motor should be left to coast into whatever is ahead (the fuse has seen the target slip past). */
  fly(o, dt) {
    const { g } = this, M = MISSILES[o.missile] ?? BIT, P = g.player; o.spin += dt * 5 * o.hand;
    if (o.missile && o.t < o.cold && o.v.y < 0 && g.physics.cast(o.p, { x: 0, y: -1, z: 0 }, 1.4) < 1.4) { o.cold = o.t; o.dir.y = Math.max(o.dir.y, 0.3); o.dir.normalize(); } // about to touch the ground: start the motor now
    if (o.t < o.cold) { o.v.y -= 15 * dt; o.v.multiplyScalar(1 - 0.9 * dt); if (this.goal(o, c) && o.missile) { d.copy(c).sub(o.p).normalize(); turnTo(o.dir, d, 3.2 * dt); } return; }
    if (!o.lit) { o.lit = o.t; o.sp = Math.max(14, o.v.dot(o.dir)); o.last = o.p.clone(); g.fx.ignite(o.p, o.dir, M.size, P.pos); g.sound.play(o.missile === 'heavy' ? 'heavy' : 'missile', g.near(o.p, 150), o.p); if (o.missile === 'heavy') { P.shake = Math.max(P.shake, 0.3); P.punch.kick(10); } }
    const age = o.t - o.lit, goal = this.goal(o, c), dist = goal ? goal.distanceTo(o.p) : 60; o.sp = Math.min(M.top, o.sp + M.push * dt);
    if (goal) {
      d.copy(goal).sub(o.p).multiplyScalar(1 / (dist || 1)); // a corkscrew that opens after launch and closes on the way in
      const w = M.swirl * 0.62 * clamp(age * 3) * clamp((dist - 9) / 42) * (0.75 + 0.25 * Math.sin(o.t * 3 + o.ph)); if (w > 0.01) { a.crossVectors(d, Math.abs(d.y) < 0.95 ? UP : Z).normalize(); b.crossVectors(d, a); const h = o.ph + o.t * 7.5 * o.hand; d.addScaledVector(a, Math.cos(h) * w).addScaledVector(b, Math.sin(h) * w).normalize(); }
      turnTo(o.dir, d, (M.turn + age * 7 + (dist < 24 ? 9 : 0)) * dt);
      if (o.missile === 'cluster' && dist < 30 && age > 0.12) return this.split(o, goal);
      if (dist < (o.near ?? 1e9)) o.near = dist; else if (o.near < M.blast * 0.7 && dist > o.near + 0.6) return 'fuse'; // it slipped past: go off beside it
    }
    o.v.copy(o.dir).multiplyScalar(o.sp);
  }
  goal(o, out) { if (o.target?.dead) { o.aim = o.target.center.clone(); o.target = o.missile ? this.g.enemies.pickTarget(this.g.player, 0) : null; } if (o.target) { const t = Math.min(0.45, o.p.distanceTo(o.target.center) / 110); return out.copy(o.target.center).addScaledVector(o.target.vel, t); } return o.aim ? out.copy(o.aim) : null; }
  /** The drum opens: a fan of small bombs, each with its own place to land. */
  split(o, goal) {
    const { g } = this, n = MISSILES.cluster.split + (o.up ?? 0), foes = g.enemies.within(goal, 16); g.sound.play('split', g.near(o.p, 170), o.p); g.fx.flash(o.p, 3.2, 0xffc890, 0.16); g.fx.sparks(o.p, 26, 0xffb060, 16); a.crossVectors(o.dir, Math.abs(o.dir.y) < 0.95 ? UP : Z).normalize(); b.crossVectors(o.dir, a);
    for (let i = 0; i < n; i++) { const h = (i / n) * 6.283 + rand(0.4), r = i % 3 === 0 ? 0.25 : rand(0.6, 1), e = foes.length ? foes[i % foes.length] : null, at = goal.clone().addScaledVector(a, Math.cos(h) * r * 8).addScaledVector(b, Math.sin(h) * r * 8), v = o.dir.clone().multiplyScalar(34).addScaledVector(a, Math.cos(h) * r * 22).addScaledVector(b, Math.sin(h) * r * 22); at.y = Math.max(at.y, g.physics.height(at.x, at.z)); if (e && i % 3 < 2) at.copy(e.center); s.copy(v).normalize();
      g.shots.add({ own: true, bit: true, k: 3, p: o.p, v, dir: s.clone(), dmg: o.dmg * 0.5, life: 3, color: 0xffa050, size: 0.12, blast: 4.2, target: e && i % 3 < 2 ? e : null, aim: at, cold: rand(0.1, 0.24), lit: 0, ph: 0, hand: i % 2 ? 1 : -1, spin: rand(6), sp: 34, loud: 0.5, pitch: 1.4 }); }
    for (let i = 0; i < 6; i++) { s.randomDirection().multiplyScalar(5).addScaledVector(o.dir, 9); g.fx.puffs.emit(o.p, s.x, s.y, s.z, { size: 0.5, to: 2.4, life: 1.6, a: 0.6, color: [0.55, 0.54, 0.53], hot: 0.7, lift: 0.6 }); } g.fx.debris.burst(o.p, o.dir, 5, 13, 0.14, 'metal'); return 'gone';
  }
  /** Smoke along the path just flown, evenly spaced whatever the speed. */
  smoke(o) {
    const { g } = this, S = (MISSILES[o.missile] ?? BIT).size, gap = 0.95 + S * 0.35, F = g.fx, l = a.copy(o.p).sub(o.last).length(); if (l < gap) return; const n = Math.min(6, Math.floor(l / gap)), age = o.t - o.lit; a.multiplyScalar(1 / l); const floor = F.ground(o.p);
    for (let i = 1; i <= n; i++) { b.copy(o.last).addScaledVector(a, gap * i); const w = rand(0.86, 1.1), k = o.bit ? 0.62 : 0.8; F.puffs.emit(b, a.x * 2.4, a.y * 2.4, a.z * 2.4, { size: (o.bit ? 0.16 : 0.27) * S ** 0.6, to: (o.bit ? 0.62 : rand(1.05, 1.6)) * S ** 0.62, life: (o.bit ? 1.3 : 2.9 + S * 0.45) * w * (F.scale < 0.6 ? 0.7 : 1), a: k + 0.15, color: [0.62 * w, 0.615 * w, 0.61 * w], hot: age < 0.1 ? 0.6 : 0.28, stretch: gap * 0.62, lift: 0.35, floor }); }
    o.last.addScaledVector(a, gap * n);
  }
  render(list, alpha) {
    const n = [0, 0, 0, 0], F = this.g.fx.plumes;
    for (const o of list) {
      if (o.k === undefined) continue; const K = this.kinds[o.k]; if (n[o.k] >= K.instanceMatrix.count) continue; const M = MISSILES[o.missile] ?? BIT, grow = o.bit ? 1 : 0.42 + 0.58 * clamp(o.t / 0.35); a.lerpVectors(o.prev, o.p, alpha); q.setFromUnitVectors(Z, o.dir); q.multiply(QZ.setFromAxisAngle(Z, o.spin)); const k = M.scale * grow; K.setMatrixAt(n[o.k]++, m.compose(a, q, s.setScalar(k)));
      if (o.lit) { const on = clamp((o.t - o.lit) * 9), fl = 0.86 + 0.14 * Math.sin(o.t * 90 + o.ph * 7), L = (o.bit ? 0.7 : 1.5 + 0.5 * M.size) * on * fl * (1 + 0.8 * Math.exp(-(o.t - o.lit) * 5)); b.copy(a).addScaledVector(o.dir, -0.24 * k); d.copy(o.dir).negate(); F.add(b, d, 0.075 * k * (1 + 0.3 * M.size) + 0.05, L, 1, 0.62, 0.26); }
    }
    this.kinds.forEach((K, i) => { K.count = n[i]; if (n[i]) K.instanceMatrix.needsUpdate = true; K.visible = n[i] > 0; });
  }
}
const QZ = new THREE.Quaternion(), BIT = { size: 0.55, scale: 1.5, top: 62, push: 170, turn: 5, swirl: 0, blast: 4.2 };
MISSILES.swarm.scale = 1.35; MISSILES.heavy.scale = 2.5; MISSILES.cluster.scale = 2;
