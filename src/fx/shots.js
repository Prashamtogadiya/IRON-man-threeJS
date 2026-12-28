import * as THREE from 'three';
import { ease, segSphere, rand, clamp } from '../core/util.js';
import { TRAITS } from '../config.js';
import { MISSILES } from './missiles.js';
import { dart } from './chase.js';
import { turnTo } from './turn.js';
export { turnTo };
const MAX = 220, Z = new THREE.Vector3(0, 0, 1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3(), C = new THREE.Color(), want = new THREE.Vector3(), n_ = new THREE.Vector3();

/** All projectiles. Each step sweeps the full path travelled, so fast shots cannot skip a target. */
export class Shots {
  constructor(game) {
    this.g = game; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
    this.mesh.setColorAt(0, C); this.mesh.count = 0; this.mesh.frustumCulled = false; game.scene.add(this.mesh);
    // soft halo around every bolt
    this.halo = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,e,c; void main(){ mat4 m=modelViewMatrix*instanceMatrix; vec4 p=m*vec4(position,1.); n=normalize(mat3(m)*(position/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)))); e=normalize(-p.xyz); c=instanceColor; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 n,e,c; void main(){ float f=max(dot(normalize(n),normalize(e)),0.); gl_FragColor=vec4(c*pow(f,3.)*.55,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), MAX);
    this.darts = new THREE.InstancedMesh(dart(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4, flatShading: true }), 40); this.darts.count = 0; this.darts.frustumCulled = false; game.scene.add(this.darts); this.hunters = []; this.pools = []; this.beep = 0;
    this.halo.setColorAt(0, C); this.halo.count = 0; this.halo.frustumCulled = false; this.halo.renderOrder = 6; game.scene.add(this.halo);
  }
  add(o) { if (this.list.length >= MAX) this.g.fx.trails.drop(this.list.shift().tr); (this.born ?? this.list).push({ ...o, p: o.p.clone(), prev: o.p.clone(), v: o.v.clone(), t: 0 }); }
  clear() { for (const o of this.list) this.g.fx.trails.drop(o.tr); this.list.length = 0; this.pools.length = 0; this.hunters.length = 0; }
  /** A hunter: a little faster than the suit, but it turns wider, so a tight corner makes it hit the building. */
  hunter(p, v, dmg, o = {}) { const { g } = this, T = TRAITS[g.world.id], sand = T.id === 'sand'; this.add({ own: false, seek: true, hp: 1, p, v, dmg, life: 12, rise: 0.7, rate: sand ? 0.88 : 1.02, quick: sand ? 1.16 : 1.07, lock: true, near: 1e9, blast: 3.6, color: T.glow, size: 0.3, tr: g.fx.trails.get(T.glow, 0.34), ...o }); g.sound.play('launch', g.near(p, 170), p); }
  /** Dodging close to a hunter makes it lose you. */
  breakLock(r) { let n = 0; const P = this.g.player; for (const o of this.list) if (o.seek && o.lock && o.p.distanceTo(P.pos) < r) { o.lock = false; o.life = Math.min(o.life, o.t + 1.6); n++; } return n; }
  /** The beam and other solid things destroy hostile projectiles in their path. */
  cut(p, q, r) { for (const o of this.list) if (!o.own && o.hp && segSphere(p, q, o.p, r + o.size + 0.5) >= 0) this.shotDown(o); }
  shotDown(o) { if (o.gone) return; o.gone = true; const { g } = this; g.goals.bump('intercept'); g.hud.toast(o.seek ? 'Hunter shot down' : 'Shot down'); g.abilities.charge = Math.min(1, g.abilities.charge + 0.02); }
  steer(o, dt) {
    const { g } = this, P = g.player; if (o.bait) { // it has fallen for a flare
      want.copy(o.bait.p).sub(o.p); const l = want.length(); if (l < 3.5 || o.bait.dead) { o.gone = true; return; } d.copy(o.v).normalize(); turnTo(d, want.multiplyScalar(1 / l), 4.5 * dt); o.v.copy(d).multiplyScalar(Math.max(38, o.v.length() * 0.995)); return; }
    d.copy(o.v).normalize(); const dist = o.p.distanceTo(P.pos), sp = o.v.length();
    if (o.t > o.rise && o.lock && !P.dead) {
      want.copy(P.pos).addScaledVector(P.vel, Math.min(0.25, dist / 220)).sub(o.p).normalize(); if (dist < 58) o.close = true;
      if (!o.close && g.physics.cast(o.p, d, 34) < 34) want.set(d.x, 1.4, d.z).normalize(); // still approaching: climb over roofs. Once on the tail it only has eyes for you
      // it flew past: carry straight on, then come round again, instead of circling a target it cannot reach
      if (dist < 34 && d.dot(want) < -0.1) o.past = true; else if (dist > 46) o.past = false;
      const lazy = 1 - Math.min(1, Math.max(0, (g.player.vel.length() - 14) / 28)); // it corners tightly against a slow pilot: speed is what lets you out-turn it
      if (!o.past) turnTo(d, want, o.rate * (g.player.perk?.shy ?? 1) * (1 + 1.3 * lazy) * (dist < 11 ? 0.55 + 0.45 * lazy : 1) * dt);
      if (dist < o.near) o.near = dist; else if (o.near < 7 && dist > o.near + 3) { o.near = 1e9; g.sound.play('flyby', 1, o.p); g.goals.bump('near'); }
      if (TRAITS[g.world.id].id === 'void' && !o.split && dist < 38 && !o.child) { o.split = true; for (const s of [1, -1]) { n_.set(d.z, 0.25, -d.x).multiplyScalar(s * 0.55).add(d).normalize(); this.spawned.push([o, n_.clone().multiplyScalar(sp)]); } o.gone = o.quiet = true; }
    } else if (!o.lock) d.y -= dt * 0.25;
    const go = o.t < o.rise ? sp : clamp(P.vel.length() * o.quick + 2, o.min ?? 44, 96); o.v.copy(d.normalize()).multiplyScalar(sp + (go - sp) * ease(1.7, dt));
  }
  step(dt) {
    const { g } = this, P = g.player, ab = g.abilities, slow = ab.timeT > 0 ? 0.22 : 1, full = dt;
    this.spawned = []; this.born = []; const prey = this.list.filter((o) => !o.own && o.hp && !o.gone);
    this.list = this.list.filter((o) => {
      if (o.gone) { g.fx.trails.drop(o.tr); if (!o.quiet) { g.fx.explode(o.p, o.seek ? 2.6 : 2.2, o.color); g.sound.play('boom', g.near(o.p, 130) * 0.5, o.p); } return false; }
      dt = o.own ? full : full * slow; o.prev.copy(o.p); o.t += dt; if (o.t > o.life) { if (o.blast) this.boom(o); g.fx.trails.drop(o.tr); return false; }
      if (o.gravity) o.v.y -= o.gravity * dt;
      if (o.k !== undefined) { const r = g.missiles.fly(o, dt); if (r === 'gone') return false; if (r === 'fuse') { this.boom(o); return false; } }
      else if (o.seek) this.steer(o, dt);
      else if (o.turn && o.t > (o.delay ?? 0)) { // homing
        if (o.target?.dead) o.target = g.enemies.pickTarget(P, 0);
        const goal = o.own ? o.target?.center ?? o.aim : P.pos;
        if (goal) { d.copy(goal).sub(o.p).normalize().multiplyScalar(o.speed); o.v.lerp(d, ease(o.turn, dt)); if (o.own) o.turn += dt * 9; }
      }
      const l = o.v.length() * dt || 1e-4; d.copy(o.v).normalize(); a.copy(o.p).addScaledVector(d, l);
      let t = g.physics.cast(o.p, d, l) / l, hit = t < 1 ? 'wall' : null, who = null;
      if (o.own) { for (const x of prey) if (!x.gone && segSphere(o.p, a, x.p, x.size + 1) >= 0) { this.shotDown(x); if (!o.blast) return false; }
        const e = g.enemies.ray(o.p, d, l * t, o.size + 0.15); if (e) { t = e.t / l; who = e.enemy; hit = 'enemy'; o.weak = e.weak; } }
      else if (!(o.seek && (P.evade || !o.lock))) { s.copy(P.pos); const k = segSphere(o.p, a, s, (ab.shield > 0 ? 1.5 : 0.75) + o.size * 0.7); if (k >= 0 && k <= t) { t = k; hit = 'player'; } }
      if (!o.own && (o.seek || o.rock) && o.t > 1.1 && hit !== 'player') { const e = g.enemies.ray(o.p, d, l * t, 0.3); if (e && e.enemy !== o.from) { o.p.addScaledVector(d, e.t); g.enemies.damage(e.enemy, 260, o.p, 'crit'); g.hud.toast('Hit its own side', true); g.goals.bump('shaken'); this.boom(o); g.fx.trails.drop(o.tr); return false; } }
      if (!hit) { o.p.copy(a); if (o.lit) g.missiles.smoke(o); return true; }
      o.p.addScaledVector(d, l * Math.max(0, t));
      if (hit === 'player' && ab.shield > 0) { // blocked, or sent back if the shield has only just gone up
        g.fx.px.struck(o.p); g.fx.sparks(o.p, 12, P.suit.glowHex, 9); if (ab.parry <= 0) { g.sound.play('block'); return false; }
        const t = g.enemies.pickTarget(P, 0) ?? g.enemies.alive[0]; if (t) d.copy(t.center).sub(o.p).normalize(); else d.copy(P.aimDir); o.own = true; o.v.copy(d).multiplyScalar(110); o.dmg = Math.max(60, o.dmg * 5); o.gravity = 0; o.turn = 0; o.t = 0; o.life = 3; o.color = P.suit.glowHex; o.rock = o.seek = o.hook = false; o.hp = 0; g.fx.trails.drop(o.tr); o.tr = null; g.sound.play('parry'); g.fx.ring(o.p, 3, P.suit.glowHex, d, 0.3); g.goals.bump('parry'); g.hud.toast('Returned'); g.slow(0.1); return true;
      }
      if (o.tr) g.fx.trails.drop(o.tr);
      if (hit === 'player' && o.hook) { P.damage(o.dmg, o.prev); g.enemies.latch(o.hook); return false; }
      if (o.seek && hit === 'wall') this.crashed(o, d.clone(), l);
      else if (o.blast) this.boom(o, hit === 'wall' ? g.physics.castNormal(s.copy(o.p).addScaledVector(d, -0.4), d, 2)?.n : null);
      else if (who) { g.abilities.hit(who, o.dmg, o.p, 'pulse', o.weak); g.fx.sparks(o.p, o.dmg > 40 ? 22 : 8, o.color, o.dmg > 40 ? 15 : 10); g.fx.flash(o.p, o.dmg > 40 ? 1.3 : o.weak ? 0.75 : 0.45, o.color, 0.1); if (o.dmg > 40 && o.big) { g.fx.ring(o.p, 2.4, o.color, d.negate(), 0.25); g.slow(0.035); } }
      else { g.fx.sparks(o.p, 7, o.color, 9, 0.13); if (hit === 'wall' && o.own && o.dmg > 9) g.fx.burn(o.p, d, o.color, o.size); if (hit === 'player') P.damage(o.dmg, o.prev); if (o.own) g.world.blast(o.p, 1.8, 0.8); }
      return false;
    });
    this.list.push(...this.born); this.born = null; for (const [o, vel] of this.spawned) this.hunter(o.p, vel, o.dmg * 0.6, { child: true, rise: 0.12, t: 0, size: 0.24, lesson: o.lesson, from: o.from });
    // what is chasing the player right now, nearest first; the beep quickens as it closes in
    this.hunters = this.list.filter((o) => o.seek && o.lock && o.t > o.rise * 0.6 && !o.gone).sort((x, y) => x.p.distanceToSquared(P.pos) - y.p.distanceToSquared(P.pos));
    if (this.hunters.length > (this.had ?? 0) && !P.dead) g.voice.say('hunter'); this.had = this.hunters.length; if (this.hunters.length && !P.dead && (this.beep -= full) <= 0) { const k = clamp(this.hunters[0].p.distanceTo(P.pos) / 90); this.beep = 0.07 + 0.5 * k; g.sound.play('lock', 0.5 + 0.5 * (1 - k), null, 1.5 - 0.5 * k); }
    this.pools = this.pools.filter((q) => { q.t -= full; if (!q.f) q.f = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)).multiplyScalar(q.r * 0.82 * Math.sqrt((i + 0.4) / 7)).add(q.p)); for (const f of q.f) g.fx.blazes.at(f, 0.5 + q.r * 0.13, 0.12); if (Math.random() < 0.5 * g.fx.scale) { a.set(q.p.x + rand(-q.r, q.r) * 0.7, q.p.y + 0.2, q.p.z + rand(-q.r, q.r) * 0.7); g.fx.hot.emit(a, rand(-1, 1), rand(2, 5), rand(-1, 1), 1, 0.35, 0.08, rand(0.3, 0.7), rand(0.4, 0.9), 1); } if ((q.k -= full) <= 0 && q.p.distanceTo(P.pos) < q.r + 0.8) { q.k = 0.4; P.damage(90, q.p); } return q.t > 0; });
  }
  /** A hunter has hit a wall. If it was on the player's tail, that was the player's doing. */
  crashed(o, dir, l) {
    const { g } = this, P = g.player, n = g.physics.castNormal(d.copy(o.p).addScaledVector(dir, -0.5), dir, l + 2)?.n, dist = o.p.distanceTo(P.pos); d.copy(n ?? { x: -dir.x, y: -dir.y, z: -dir.z }); g.fx.impact(o.p, d, o.child ? 3 : 4.2, o.color); g.world.blast(o.p, 7, 8); g.sound.play('crash', g.near(o.p, 190), o.p); P.shake = Math.max(P.shake, g.near(o.p, 60) * 0.55);
    if (!o.lock || o.t < o.rise + 0.3 || dist > 85 || P.dead) return; this.streak = g.world.time - (this.lastT ?? -99) < 5 ? this.streak + 1 : 1; this.lastT = g.world.time; g.goals.bump('shaken'); g.voice.say('shaken'); g.input.rumble(0.5, 140); const pay = Math.round(20 * g.world.def.threat * this.streak); g.save.credits += pay; g.hud.toast(this.streak > 1 ? `Shaken off x${this.streak}  +${pay}` : `Shaken off  +${pay}`, true); g.hud.cash(); g.abilities.charge = Math.min(1, g.abilities.charge + 0.06); P.energy = Math.min(P.st.energy, P.energy + 10); if (dist < 34) g.slow(0.22);
  }
  /** A singularity eats hostile shots. */
  swallow(p, r) { this.list = this.list.filter((o) => o.own || o.p.distanceTo(p) > r); }
  /** n: the way the wall it struck is facing, so the blast is thrown back off it. */
  boom(o, n = null) {
    const { g } = this, M = MISSILES[o.missile], big = o.missile === 'heavy'; g.fx.explode(o.p, o.blast, o.color, n); if (big && n) g.fx.impact(o.p, d.copy(n), 3.4, o.color); g.world.blast(o.p, o.blast * 1.4, big ? 12 : 7); g.sound.play(M?.boom ?? (o.bit ? 'pop' : 'boom'), g.near(o.p, big ? 330 : 220) * (big ? 1 : 0.85), o.p); if (big) { const k = g.near(o.p, 130); g.player.shake = Math.max(g.player.shake, 0.25 + 0.6 * k); g.player.punch.kick(-12 * k); g.input.rumble(0.9 * k, 320); if (g.enemies.within(o.p, o.blast).length) g.slow(0.1); }
    if (o.own) { for (const e of g.enemies.within(o.p, o.blast)) { g.abilities.hit(e, o.dmg, o.p, o.kind ?? 'missile'); if (o.push && !e.dead) { g.enemies.shove(e, s.copy(e.center).sub(o.p).setY(0).normalize().lerp(want.copy(o.v).setY(0).normalize(), 0.6), o.push); if (!e.boss) g.enemies.stun(e, 0.5); } } }
    else { const k = 1 - Math.max(0, o.p.distanceTo(g.player.pos) - 1) / o.blast; if (k > 0 && g.player.damage(o.dmg * (0.4 + 0.6 * k), o.p, 9 * k)) g.player.afflict(); if (TRAITS[g.world.id].id === 'burn' && o.p.y - g.physics.height(o.p.x, o.p.z) < 3 && this.pools.length < 6) { this.pools.push({ p: o.p.clone(), r: 3.6, t: 4, k: 0.3 }); g.fx.scorch(o.p, 4, 0xff6a20); } }
  }
  render(alpha) {
    let i = 0, h = 0, j = 0; const F = this.g.fx.plumes, X = this.g.fx.jets; F.begin(); for (const o of X) F.add(...o); X.length = 0;
    for (const o of this.list) {
      a.lerpVectors(o.prev, o.p, alpha); q.setFromUnitVectors(Z, d.copy(o.v).normalize()); if (o.tr) o.tr.head.copy(a).addScaledVector(d, -0.6);
      if (o.k !== undefined) continue; if (o.seek) { if (j < 40) this.darts.setMatrixAt(j++, m.compose(a, q, s.setScalar(o.child ? 1 : 1.35))); a.addScaledVector(d, -0.75); this.halo.setMatrixAt(h, m.compose(a, q, s.set(1, 1, 1.9))); this.halo.setColorAt(h++, C.set(o.color).multiplyScalar(1.6)); C.set(o.color); F.add(a, d.negate(), 0.3, 2.6 + 0.5 * Math.sin(o.t * 80), C.r, C.g, C.b); continue; }
      if (o.rock) { this.mesh.setMatrixAt(i, m.compose(a, q, s.setScalar(o.size))); this.mesh.setColorAt(i++, C.set(o.color).multiplyScalar(0.8)); continue; }
      const l = Math.min((o.len ?? o.size * 2) * 1.5, o.t * o.v.length() + 0.3); C.set(o.color); a.addScaledVector(d, -l); F.add(a, d, o.size * 2.1, l, C.r, C.g, C.b, 1); // a bolt of light with a bright head and a tail that thins out
    }
    this.g.missiles.render(this.list, alpha); F.end(); this.darts.count = j; this.darts.instanceMatrix.needsUpdate = true; this.halo.count = h; this.halo.instanceMatrix.needsUpdate = true; this.halo.instanceColor.needsUpdate = true; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}
