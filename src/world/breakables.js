import * as THREE from 'three';
import { G, groups } from '../core/physics.js';
import { rand } from '../core/util.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), CELL = 24, MAX = 44;
const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
/** Street things that give way: lamps, traffic lights, hydrants, benches, bins, air conditioners. Until something hits them they are only pictures with a post in them; then they become loose bodies. */
export class Breakables {
  constructor(world) { this.w = world; this.grid = new Map(); this.loose = []; this.down = []; this.jets = []; this.look = 0; }
  /** o: place (x, y, z at its foot, ry), half sizes hx hh hz, mass, need (how hard it must be hit), kind, move(matrix or null): draws it somewhere else, or back in its place. */
  add(o) { const k = key(o.x, o.z); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(o); return o; }
  near(x, z, r, f) { const a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const l = this.grid.get(i * 4096 + j); if (l) for (const o of l) if (!o.off) f(o); } }
  blast(p, r, force) {
    const F = Math.abs(force); if (F >= 2) this.near(p.x, p.z, r + 1, (o) => { const y = Math.min(Math.max(p.y, o.y), o.y + o.hh * 2), dx = o.x - p.x, dy = y - p.y, dz = o.z - p.z, d = Math.hypot(dx, dy, dz); if (d > r) return; const k = (1 - d / (r + 1)) * F; if (k < o.need) return; const l = Math.max(d, 0.5), s = Math.min(16, 2 + k * 1.5); this.hit(o, V.set((dx / l) * s, s * 0.35 + (dy / l) * s * 0.5, (dz / l) * s)); });
    for (const o of this.loose) { const t = o.b.translation(), dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz); if (d > r || o.t < 0.05) continue; const k = ((1 - d / (r + 1)) * force * 1.1) / Math.max(d, 0.5), L = o.b.linvel(); o.b.setLinvel({ x: L.x + dx * k, y: L.y + Math.abs(k) * 1.5 + dy * k, z: L.z + dz * k }, true); }
  }
  /** v: how fast it leaves. */
  hit(o, v) {
    if (o.off || this.loose.length >= MAX) return; o.off = true; o.t = 0; const F = this.w.physics, P = F.world, g = this.w.game; o.post = F.unpost(o.x, o.z); Q.setFromAxisAngle(UP, o.ry); const tall = o.hh > 1.5, b = P.createRigidBody(F.R.RigidBodyDesc.dynamic().setTranslation(o.x, o.y + o.hh + 0.03, o.z).setRotation(Q).setLinearDamping(0.2).setAngularDamping(tall ? 0.5 : 0.8)); // a tall pole tips over from its foot, a small thing flies
    P.createCollider(F.R.ColliderDesc.cuboid(o.hx, o.hh, o.hz).setMass(o.mass).setFriction(0.8).setRestitution(0.15).setCollisionGroups(groups(G.RUBBLE, G.WORLD | G.GROUND | G.PROP | G.RUBBLE)), b); const k = tall ? 0.35 : 1; b.setLinvel({ x: v.x * k, y: v.y * k * (tall ? 0.4 : 1), z: v.z * k }, true); const s = tall ? 0.22 : 0.9; b.setAngvel({ x: v.z * s + rand(-1, 1) * (1 - k), y: rand(-2, 2) * k, z: -v.x * s + rand(-1, 1) * (1 - k) }, true); o.b = b; this.loose.push(o); if (g) this.show(o, g);
  }
  /** What else happens when this kind of thing breaks. */
  show(o, g) {
    const fx = g.fx, at = O.set(o.x, o.y + Math.min(o.hh, 1), o.z).clone(), n = g.near(at, 90); g.sound.play(o.kind === 'planter' ? 'stone' : 'scrap', n, at); g.goals?.bump('smashed');
    if (o.kind === 'hydrant') { this.jets.push({ p: new THREE.Vector3(o.x, o.y + 0.12, o.z), t: 24, n: 0 }); g.sound.play('splash', n, at); }
    if (o.kind === 'planter') fx.debris.burst(at, UP, Math.ceil(7 * fx.scale), 5, 0.2, 'stone'); if (o.kind === 'cabinet' || o.kind === 'lamp' || o.kind === 'ac') { const s = o.kind === 'lamp' ? V.set(o.x, o.y + o.hh * 2 - 0.2, o.z) : at; fx.sparks(s, 22, 0xffd08a, 8, 0.1); fx.flash(s, 0.9, 0xfff0d0, 0.12); g.sound.play('spark', n, at); }
    if (o.kind === 'bin' || o.kind === 'bag') for (let i = 0; i < 6 * fx.scale; i++) fx.debris.put({ p: at.clone(), v: new THREE.Vector3(rand(-4, 4), rand(2, 6), rand(-4, 4)), set: 2, c: [0xd8d3c6, 0x7a1f1a, 0x2c5a86, 0x3f6b3a][i & 3], s: [rand(0.06, 0.14), 0.1, rand(0.05, 0.12)], d: rand(15, 30), w: rand(4, 12) });
    fx.dust(at, 4);
  }
  /** Fast suits, heavy monsters and flying cars go straight through the furniture. */
  ram(x, y, z, r, vx, vz, need) { this.near(x, z, r + 1.5, (o) => { if (y < o.y - 0.6 || y > o.y + o.hh * 2 + 0.9 || o.need > need || Math.hypot(o.x - x, o.z - z) > r + Math.max(o.hx, o.hz) * 0.8) return; this.hit(o, V.set(vx * 0.75, 2 + Math.hypot(vx, vz) * 0.16, vz * 0.75)); this.rammed = o; }); }
  step(dt, game) {
    const P = game.player, s = Math.hypot(P.vel.x, P.vel.z); if (s > 13 && P.altitude < 7) { this.rammed = null; this.ram(P.pos.x + P.vel.x * dt, P.pos.y, P.pos.z + P.vel.z * dt, 0.55 + s * dt * 1.4, P.vel.x, P.vel.z, 9); if (this.rammed) { P.vel.multiplyScalar(0.94); P.shake = Math.max(P.shake, 0.22); game.sound.play('smack', 0.6, P.pos); game.input.rumble(0.5, 90); } }
    this.look = (this.look + 1) % 6; if (this.look === 0) for (const e of game.enemies.list) if (e.solid && !e.dead && e.spd > 0.8) this.ram(e.pos.x, e.pos.y + 1, e.pos.z, e.radius, Math.sin(e.yaw) * 5, Math.cos(e.yaw) * 5, 9); if (this.look === 3) for (const c of this.w.cars) if (!c.drive && !c.held && c.body && !c.body.isSleeping()) { const L = c.body.linvel(), q = Math.hypot(L.x, L.z); if (q > 5) { const t = c.body.translation(); this.ram(t.x, t.y, t.z, 1.7, L.x * 0.7, L.z * 0.7, 9); } }
    if (this.loose.length) this.loose = this.loose.filter((o) => { o.t += dt; const t = o.b.translation(); if ((o.t < 14 && !o.b.isSleeping()) && t.y > -60) return true; this.draw(o); this.w.physics.world.removeRigidBody(o.b); o.b = null; this.down.push(o); return false; });
    if (this.down.length) { const o = this.down[Math.floor(Math.random() * this.down.length)]; o.t += dt * this.down.length; if (o.t > 80 && Math.hypot(o.x - P.pos.x, o.z - P.pos.z) > 260) { this.down.splice(this.down.indexOf(o), 1); o.off = false; o.move(null); if (o.post) this.w.physics.repost(o.post); } } // repaired behind your back
    if (this.jets.length) this.jets = this.jets.filter((j) => { j.t -= dt; if (Math.abs(j.p.x - P.pos.x) + Math.abs(j.p.z - P.pos.z) < 130) { const k = Math.min(1, j.t / 4), fx = game.fx; j.n += dt * 60 * fx.scale; while (j.n > 1) { j.n -= 1; const h = (7 + 3 * Math.random()) * (0.35 + 0.65 * k); fx.streak.emit(j.p, rand(-1.1, 1.1), h, rand(-1.1, 1.1), 0.55, 0.66, 0.74, rand(0.7, 1.3), 0.02, -14, j.p.y - 0.1); if (Math.random() < 0.34) fx.puffs.emit(j.p, rand(-0.7, 0.7), h * 0.75, rand(-0.7, 0.7), { size: 0.16, to: rand(0.6, 1.2), life: rand(0.7, 1.2), a: 0.3, color: [0.75, 0.8, 0.84], lift: -3.4, floor: j.p.y }); } } return j.t > 0; });
  }
  draw(o) { const t = o.b.translation(), q = o.b.rotation(); Q.set(q.x, q.y, q.z, q.w); V.set(0, -o.hh, 0).applyQuaternion(Q); o.move(M.compose(W.set(t.x + V.x, t.y + V.y, t.z + V.z), Q, ONE)); }
  render() { for (const o of this.loose) this.draw(o); }
}
