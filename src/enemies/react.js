import * as THREE from 'three';
import { glowOf } from './models.js';
import { clamp, rand } from '../core/util.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
const LOOSE = /^(head|jaw|neck|up|fo|ha|tail|wing|tip|rag|lo|sh|chest|torso|ab|rack)/;
/** Bones of a body, without its skin. */
const bones = (R) => (R.list ??= Object.entries(R.B ?? {}).filter(([n, b]) => n !== 'mesh' && b.isObject3D).map(([n, b]) => ({ n, b, home: b.quaternion.clone(), at: b.position.clone() })));

/** How monsters take a hit: the part that was struck gives way, the whole body rocks, too much at once makes them reel. And how they die: they drop, lie there, and burn away. */
export const react = {
  /** at: where it was hit, n: damage. */
  flinch(e, n, at) {
    const R = e.rig; if (!R.B) return; v.copy(e.center).sub(at); if (v.lengthSq() < 0.05) v.copy(e.center).sub(this.g.player.pos); v.normalize(); const F = (e.fl ??= { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0, pvx: 0, pvz: 0, tw: [], sum: 0, cd: 0 }), size = e.boss ? 0.3 : e.solid ? 0.55 : 1, k = clamp(n / (e.max * 0.05 + 45), 0.06, 1.4), s = Math.sin(e.yaw), c = Math.cos(e.yaw), lx = v.x * c - v.z * s, lz = v.x * s + v.z * c; (e.hitD ??= new THREE.Vector3()).copy(v);
    F.vx += lz * k * size * 3.4; F.vz -= lx * k * size * 3.4; F.pvx += v.x * k * size * 5; F.pvz += v.z * k * size * 5;
    let best = null, near = 1e9; for (const o of bones(R)) { o.b.getWorldPosition(w); const d = w.distanceToSquared(at) * (o.n === 'b' || o.n === 'pelvis' ? 1.6 : 1); if (d < near) { near = d; best = o; } } if (!best) return;
    best.b.getWorldPosition(w); w.subVectors(at, w); u.crossVectors(w, v); if (u.lengthSq() < 1e-3) u.set(v.z, 0, -v.x); u.normalize(); if (best.b.parent) { best.b.parent.getWorldQuaternion(q).invert(); u.applyQuaternion(q); }
    let T = F.tw.find((t) => t.o === best); if (!T) { if (F.tw.length > 4) F.tw.shift().o.b.quaternion.copy(F.tw[0]?.q0 ?? best.b.quaternion); F.tw.push((T = { o: best, axis: u.clone(), a: 0, v: 0, q0: null })); } else T.axis.lerp(u, 0.6).normalize(); T.v += clamp(k, 0.15, 1) * (e.boss ? 3 : 7.5);
    F.sum += n / e.max; if (F.sum > (e.solid ? 0.2 : 0.3) && F.cd <= 0 && !e.boss && e.type !== 'wraith' && e.state !== 'leap' && e.hp > 0) { F.sum = 0; F.cd = 4.5; F.vx += lz * 2.6; F.vz -= lx * 2.6; this.stun(e, 0.55); this.call(e, 'hurt'); } // too much at once; a wraith blinks away instead
    if (n > 14) this.g.fx.wound?.(at, v, glowOf(this.g.world.id), k);
  },
  /** Before the walk is posed, take yesterday's twitch off again, so it never adds up. */
  unflinch(e) { const F = e.fl; if (F) for (const t of F.tw) if (t.q0) t.o.b.quaternion.copy(t.q0); },
  /** After the walk is posed: springs on top of it. */
  reel(e, dt) {
    const F = e.fl; if (!F) return; const r = e.rig.root, h = Math.min(dt, 1 / 30); F.cd -= dt; F.sum = Math.max(0, F.sum - dt * 0.12);
    for (const [a, b, k] of [['x', 'vx', 95], ['z', 'vz', 95], ['px', 'pvx', 60], ['pz', 'pvz', 60]]) { F[b] += (-k * F[a] - 11 * F[b]) * h; F[a] = clamp(F[a] + F[b] * h, -0.55, 0.55); }
    if (!e.rig.free) { r.rotation.x += F.x; r.rotation.z += F.z; r.position.x += F.px; r.position.z += F.pz; }
    F.tw = F.tw.filter((t) => { t.v += (-150 * t.a - 12 * t.v) * h; t.a = clamp(t.a + t.v * h, -0.7, 0.7); if (Math.abs(t.a) < 0.004 && Math.abs(t.v) < 0.05) { t.q0 = null; return false; } (t.q0 ??= new THREE.Quaternion()).copy(t.o.b.quaternion); t.o.b.quaternion.premultiply(q.setFromAxisAngle(t.axis, t.a)); return true; });
  },
  /** The body of a dead monster. Returns false for those that leave none. */
  fall(e) {
    const R = e.rig; if (!R.B || e.type === 'vael') return false; const air = e.fly, ghost = e.type === 'wraith' || e.type === 'warden' || R.free, D = (e.hitD ??= new THREE.Vector3(0, 0, 1)), l = Math.hypot(D.x, D.z) || 1, s = Math.sin(e.yaw), c = Math.cos(e.yaw); this.unflinch(e); e.fl = null;
    // two-legged ones go over backwards or forwards the way they were pushed; the rest roll onto a side
    const lx = (D.x * c - D.z * s) / l, lz = (D.x * s + D.z * c) / l, two = /^(brute|titan|harrower)$/.test(e.type), side = Math.sign(lx) || 1, axis = two ? new THREE.Vector3(Math.sign(lz) || 1, 0, clamp(-lx, -0.5, 0.5)).normalize() : new THREE.Vector3(0, 0, -side), end = two ? 1.5 : air ? 1.1 : 1.28; q.setFromAxisAngle(axis, end);
    const G = R.B.mesh?.geometry.attributes.position, H = []; if (G) for (let i = 0, d = Math.max(1, Math.floor(G.count / 500)); i < G.count; i += d) { v.fromBufferAttribute(G, i).multiplyScalar(R.S?.scale.x ?? 1); if (v.y > R.height * (two ? 0.4 : 0.3)) H.push(v.applyQuaternion(q).y); } H.sort((a, b) => a - b); const low = H[Math.floor(H.length * 0.1)] ?? 0; // the trunk rests on the ground, a little of it pressed in
    const o = { e, R, t: 0, axis, end, a: 0.02, w: two ? 0.35 : 0.9, rise: -low, low: 0, ghost, air, vy: air ? Math.min(2, e.vel.y) : 0, vx: clamp(e.vel.x * 0.5 + D.x * 4, -14, 14), vz: clamp(e.vel.z * 0.5 + D.z * 4, -14, 14), hit: false, spin: air ? rand(-2.4, 2.4) : 0, yaw: e.yaw, life: e.boss ? 9 : 5.5, pos: e.pos.clone(), height: R.height, pose: [] };
    for (const b of bones(R)) if (LOOSE.test(b.n)) { const k = /^(head|jaw|neck|tail)/.test(b.n) ? 0.5 : /^(torso|chest|rack|ab)/.test(b.n) ? 0.22 : 0.75; o.pose.push({ b: b.b, from: b.b.quaternion.clone(), to: b.b.quaternion.clone().multiply(q2.setFromEuler(eu.set(rand(-k, k), rand(-k, k) * 0.5, rand(-k, k)))), lag: rand(0.25, 0.8) }); }
    this.bodies.push(o); if (this.bodies.length > 7) { const old = this.bodies.find((b) => b.t < b.life && b !== o); if (old) old.t = old.life; } return true;
  },
  stepBodies(dt) {
    if (!this.bodies.length) return; const { g } = this, grav = 20 * g.world.def.gravity;
    this.bodies = this.bodies.filter((o) => {
      o.t += dt; const p = o.pos, R = o.R; if (o.ghost) { o.vy -= 5 * dt; if (o.t < 0.25) o.t = Math.max(o.t, 0.25); o.life = 0.5; }
      if (o.air || p.y > (o.gy ?? -1e9) + 0.05) { const y0 = p.y, gy = (o.gy = p.y + 1 - g.physics.cast({ x: p.x, y: p.y + 1, z: p.z }, DOWN, 200)); o.vy -= (o.ghost ? 0 : grav) * dt; p.y = Math.max(gy, p.y + o.vy * dt); if (p.y <= gy && y0 > gy) { if (o.vy < -7 && !o.ghost) this.thump(o, -o.vy); o.vy = 0; o.air = false; o.vx *= 0.4; o.vz *= 0.4; o.spin = 0; } }
      const f = Math.exp(-(o.air ? 0.3 : 4) * dt), nx = o.vx * dt, nz = o.vz * dt; if (Math.abs(nx) + Math.abs(nz) > 0.002) { v.set(nx, 0, nz); const l = v.length(); v.multiplyScalar(1 / l); w.copy(p); w.y += 1.2; if (g.physics.cast(w, v, l + o.e.radius) >= l + o.e.radius) { p.x += nx; p.z += nz; } else o.vx = o.vz = 0; } o.vx *= f; o.vz *= f; o.yaw += o.spin * dt;
      if (o.a < o.end || o.w < 0) { o.w += ((13 * g.world.def.gravity) / Math.max(1.2, o.height * 0.6)) * Math.sin(Math.min(1.4, o.a + 0.12)) * dt * (o.air ? 0.4 : 1.5); o.a += o.w * dt; if (o.a >= o.end) { o.a = o.end; if (!o.air) { if (!o.hit) { o.hit = true; this.thump(o, 5 + o.height * 1.4); } o.w = o.w > 0.8 ? -o.w * 0.16 : 0; if (!o.w) o.w = 0; } else o.w = 0; } }
      const U = R.mat.userData.gone; if (U) { U.value = Math.min(1, o.t / 1.6) + clamp((o.t - o.life) / 1.7); if (o.t > o.life && Math.random() < 0.75 * g.fx.scale) { const s = R.spheres[Math.floor(Math.random() * R.spheres.length)]; v.set(s[0], s[1], s[2]).applyQuaternion(R.root.quaternion).add(R.root.position); if (R.free) v.copy(o.e.ws[Math.floor(Math.random() * o.e.ws.length)].p); w.randomDirection().multiplyScalar(s[3]); v.add(w); const c = (this.ash ??= new THREE.Color()).set(glowOf(g.world.id)); g.fx.hot.emit(v, rand(-0.6, 0.6), rand(0.8, 2.6), rand(-0.6, 0.6), c.r, c.g, c.b, rand(0.6, 1.5), rand(0.06, 0.16), 0.6); } }
      if (o.t < o.life + 1.75) return true; this.rigs.give(R); return false;
    });
  },
  /** A dead weight meets the ground. */
  thump(o, s) { const { g } = this, big = o.e.radius, k = clamp(s / 14); v.copy(o.pos); v.y += 0.4; g.fx.wave(v, 2 + big * 1.6 * k); g.fx.dust(v, 8 + big * 6); g.sound.play(big > 1.4 ? 'slam' : 'stomp', g.near(o.pos, 40 + big * 30) * (0.4 + 0.6 * k), o.pos); g.player.shake = Math.max(g.player.shake, g.near(o.pos, 20 + big * 16) * (big > 3 ? 0.9 : 0.3) * k); if (big > 1.4) g.world.blast(v, big * 2.2, big > 3 ? 9 : 3.5); },
  renderBodies() {
    for (const o of this.bodies) { const r = o.R.root; for (const p of o.pose) { const k = clamp(o.t / p.lag); p.b.quaternion.slerpQuaternions(p.from, p.to, k * k * (3 - 2 * k)); } if (o.R.free) continue; const k = clamp(o.a / o.end); r.scale.setScalar(1); r.position.set(o.pos.x, o.pos.y + Math.max(0, o.rise) * (o.air ? 0 : k * k), o.pos.z); r.quaternion.setFromAxisAngle(UP, o.yaw).multiply(q.setFromAxisAngle(o.axis, Math.max(0, o.a))); const m = o.R.B.mesh; if (m) m.castShadow = o.t < o.life + 0.7; o.R.mat.emissiveIntensity = Math.max(0, 0.6 - o.t * 3); }
  },
  /** Everything back in its place before a body is used again. */
  tidy(R) { for (const o of R.list ?? []) { o.b.quaternion.copy(o.home); o.b.position.copy(o.at); } if (R.mat.userData.gone) R.mat.userData.gone.value = 0; R.root.rotation.set(0, 0, 0); if (R.B?.mesh) R.B.mesh.castShadow = true; },
  remember: bones,
};
