import * as THREE from 'three';
import { clamp, ease, rand, angDiff, segSphere } from '../core/util.js';
import { glowOf } from './models.js';
import { turnTo } from '../fx/shots.js';
/** Divers turn tighter against a slow pilot, so hovering still is no escape. At flight speed they stay clumsy and corners work. */
const grip = (P) => 1 + 1.3 * (1 - clamp((P.vel.length() - 12) / 22, 0, 1));
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), d = new THREE.Vector3(), end = new THREE.Vector3(), DOWN = { x: 0, y: -1, z: 0 };

/**
 * Attacks you can read and beat. Rules every one of them follows:
 *  - a visible and audible tell comes first (this.tell)
 *  - once committed, the attacker turns wider than the suit
 *  - meeting a wall at speed hurts the attacker (this.crash)
 */
export const beasts = {
  tell(e, label) { const g = this.g; g.fx.tell(e.center, e.radius); g.sound.play('tell', g.near(e.center, 170), e.center); e.told = label; e.tellT = 1; },
  /** Turn-limited flight. Returns the wall it hit, if any. */
  chase(e, dt, goal, speed, rate, r = e.radius * 0.7) {
    const g = this.g, s0 = e.vel.length(); if (s0 > 0.5) d.copy(e.vel).multiplyScalar(1 / s0); else d.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); w.copy(goal).sub(e.pos).normalize(); turnTo(d, w, rate * dt);
    const s = s0 + (speed - s0) * ease(2.2, dt), hit = g.physics.castNormal(e.pos, d, s * dt + r); e.vel.copy(d).multiplyScalar(s); e.spd = s; e.yaw = Math.atan2(d.x, d.z);
    if (hit) { const n = hit.n; if (n.y > 0.75 && d.y > -0.5) { e.vel.y = Math.max(e.vel.y, 6); e.pos.y += 0.2; return null; } e.pos.addScaledVector(d, Math.max(0, hit.t - r)); return hit; } // skims the ground, breaks on walls
    e.pos.addScaledVector(e.vel, dt); const lo = g.physics.height(e.pos.x, e.pos.z) + e.radius * 0.6 + 0.3; if (e.pos.y < lo) { e.pos.y = lo; e.vel.y = Math.max(0, e.vel.y); } return null;
  },
  /** Easy flight between attacks: climbs over buildings instead of hitting them. */
  cruise(e, dt, goal, speed, k = 2.2) {
    const g = this.g; w.copy(goal).sub(e.pos); const l = w.length() || 1; e.vel.lerp(w.multiplyScalar(Math.min(speed, l * 1.2) / l), ease(k, dt)); const s = e.vel.length() || 1; v.copy(e.vel).multiplyScalar(1 / s);
    if (s > 4 && g.physics.cast(e.pos, v, 10 + s * 0.4) < 10 + s * 0.4) e.vel.y += (45 + s) * dt * 1.6;
    const h = g.physics.castNormal(e.pos, v, s * dt + e.radius); if (h) { const n = h.n, m = e.vel.x * n.x + e.vel.y * n.y + e.vel.z * n.z; if (m < 0) { e.vel.x -= n.x * m * 1.4; e.vel.y -= n.y * m * 1.4; e.vel.z -= n.z * m * 1.4; } }
    e.pos.addScaledVector(e.vel, dt); const lo = g.physics.height(e.pos.x, e.pos.z) + e.radius + 1.4; if (e.pos.y < lo) { e.pos.y = lo; e.vel.y = Math.max(0, e.vel.y); } e.spd = s;
  },
  /** It chased or charged into a wall: stunned, exposed, and hurt. */
  crash(e, hit, time) {
    const { g } = this, P = g.player, n = v.copy(hit.n ?? { x: 0, y: 0, z: 1 }).clone(), at = e.center.clone().addScaledVector(n, -e.radius * 0.8), big = e.solid || e.type === 'leviathan';
    g.fx.impact(at, n, e.type === 'leviathan' ? 9 : big ? 6.5 : 3.2, glowOf(g.world.id)); g.world.blast(at, 9, 12); g.sound.play('crash', g.near(at, 230), at); P.shake = Math.max(P.shake, g.near(at, 90) * (big ? 0.95 : 0.6)); g.fx.trails.drop(e.tr); e.tr = null;
    e.state = 'move'; e.wind = 0; e.cd = Math.max(e.cd, time + 0.6); e.vel.copy(n).multiplyScalar(e.fly ? 9 : 5); e.open = time + 0.2; g.goals.bump('bait'); const near = e.center.distanceTo(P.pos); if (near < 45) g.slow(big ? 0.4 : 0.22);
    g.hud.toast(e.type === 'stinger' ? 'Stinger smashed' : `${e.name} crashed. Hit it now`, true); g.abilities.charge = Math.min(1, g.abilities.charge + 0.08);
    if (e.type === 'stinger') this.damage(e, e.max * 3, at, 'crash'); else { e.stun = time; this.damage(e, e.max * (e.boss ? 0.07 : 0.16), at, 'crash'); }
  },

  stinger(e, dt, P) {
    const { g } = this;
    if (e.state === 'dive') {
      if (e.st < 0.5) { e.wind = 1; e.vel.multiplyScalar(Math.exp(-5 * dt)); e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 12, dt); return; }
      e.wind = 0; e.tr ??= g.fx.trails.get(glowOf(g.world.id), 0.2); const dist = e.pos.distanceTo(P.pos), hit = this.chase(e, dt, P.pos, clamp(P.vel.length() * 1.1 + 5, 32, 84), 2.1 * grip(P), 0.5);
      if (hit) return this.crash(e, hit, 0);
      if (dist < 1.9) { P.damage(e.dmg, e.pos, 8); this.endDive(e, rand(2.5, 4.5)); e.vel.multiplyScalar(-0.3); e.vel.y = 14; } else if (e.st > 4.8) this.endDive(e, rand(2, 4)); return;
    }
    e.orbit += e.dir * dt * 0.8; u.set(P.pos.x + Math.cos(e.orbit) * (17 + (e.t0 ??= rand(9))), P.pos.y + 7 + Math.sin(e.t * 1.7 + e.t0) * 4, P.pos.z + Math.sin(e.orbit) * (17 + e.t0)); this.cruise(e, dt, u, e.dist > 60 ? 46 : e.speed, 3); this.turn(e, e.dist < 40 ? e.toYaw : Math.atan2(e.vel.x, e.vel.z), 8, dt);
    if (e.cd <= 0 && e.dist < 55 && this.list.filter((o) => o.type === 'stinger' && o.state === 'dive').length < 2 + Math.min(2, Math.floor(g.save.wins / 10)) && g.physics.clear(e.pos, P.pos)) { e.state = 'dive'; e.st = 0; this.tell(e, 'Dive'); g.sound.play('buzz', g.near(e.pos, 90), e.pos); }
  },
  endDive(e, cd) { e.state = 'move'; e.wind = 0; e.cd = cd; this.g.fx.trails.drop(e.tr); e.tr = null; },

  /** Drake: two attacks that need two different answers, plus the chase. */
  drakeAttack(e, dt, P) { // returns true while it is busy chasing
    const { g } = this; if (e.state !== 'dive') return false; e.diving = e.st > 0.6;
    if (e.st < 0.6) { e.wind = 1; e.vel.multiplyScalar(Math.exp(-3 * dt)); e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 6, dt); e.spd = 0; return true; }
    e.wind = 0; e.tr ??= g.fx.trails.get(glowOf(g.world.id), 0.5); const hit = this.chase(e, dt, P.pos, clamp(P.vel.length() * 1.08 + 5, 42, 88), 1.55 * grip(P));
    if (hit) { this.crash(e, hit, 3); e.cd2 = rand(6, 9); } else if (e.pos.distanceTo(P.pos) < 3) { P.damage(e.dmg * 1.5, e.pos, 15); this.endDive(e, 1.5); e.cd2 = rand(6, 9); e.vel.y = 20; } else if (e.st > 6) { this.endDive(e, 1); e.cd2 = rand(5, 8); }
    e.diving = e.state === 'dive'; return true;
  },

  gorehorn(e, dt, P) {
    const { g } = this, high = P.feet - e.pos.y > e.height + 1.5;
    if (e.state === 'brace') { e.wind = Math.min(1, e.st / 0.85); this.ground(e, 0, 0, dt); this.turn(e, e.cy, 9, dt); if (e.st > 0.85) { e.state = 'charge'; e.st = 0; e.wind = 0; e.hitP = false; g.sound.play('roar', g.near(e.pos, 160), e.pos); } return; }
    if (e.state === 'charge') {
      this.turn(e, e.toYaw, e.st < 1 ? 0.55 : 0.15, dt); const sp = 47, s = Math.sin(e.yaw), k = Math.cos(e.yaw); e.vel.x = s * sp; e.vel.z = k * sp; this.ground(e, s * sp, k * sp, dt); if (Math.random() < 0.7 * g.fx.scale) g.fx.dust(e.pos, 2); P.shake = Math.max(P.shake, g.near(e.pos, 50) * 0.3);
      if (!e.hitP && Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < e.radius + 2 && P.feet < e.pos.y + e.height) { e.hitP = true; P.damage(e.dmg * 2, e.pos, 28); }
      v.set(e.pos.x, e.pos.y + 1.8, e.pos.z); w.set(s, 0, k); const h = g.physics.castNormal(v, w, 3.6); if ((h && Math.abs(h.n.y) < 0.6 && e.st > 0.12) || (e.spd < sp * 0.3 && e.st > 0.25)) { this.crash(e, h ?? { n: { x: -s, y: 0, z: -k } }, 4.2); return; }
      if (e.st > 2.4) { e.state = 'move'; e.cd = rand(1.6, 2.8); } return;
    }
    if (e.state === 'fling') { // target is too high to ram: kick up three rocks
      e.wind = Math.min(1, e.st / 0.7); this.ground(e, 0, 0, dt); this.turn(e, e.toYaw, 5, dt);
      if (e.st > 0.7) { const s = Math.sin(e.yaw), k = Math.cos(e.yaw), G = 14; v.set(e.pos.x + s * 3, e.pos.y + 3.4, e.pos.z + k * 3); const T = clamp(v.distanceTo(P.pos) / 50, 0.5, 2.2); for (let i = -1; i <= 1; i++) { w.copy(P.pos).addScaledVector(P.vel, T * 0.6).sub(v).multiplyScalar(1 / T); w.x += k * i * 7; w.z -= s * i * 7; w.y += 0.5 * G * T; this.shoot(e, v.clone(), { v: w, size: 0.75, rock: true, color: 0x6a5a50, gravity: G, blast: 4, life: 6, hp: 1, from: e }); } e.state = 'move'; e.wind = 0; e.cd = rand(2.4, 3.6); } return;
    }
    const dir = this.steer(e, P, dt), hold = e.dist < 13 ? 0.15 : 1; this.turn(e, e.goal ? dir : e.toYaw, 3, dt); const f = clamp(Math.cos(angDiff(e.yaw, dir)), 0.1, 1); this.ground(e, Math.sin(dir) * e.speed * hold * f, Math.cos(dir) * e.speed * hold * f, dt); if (this.hunt(e, P, hold > 0.5, dt)) return;
    if (e.cd > 0 || e.dist > 75) return; if (!g.physics.clear(v.set(e.pos.x, e.pos.y + 2.4, e.pos.z), P.pos)) return;
    if (high) { e.state = 'fling'; e.st = 0; this.tell(e, 'Rocks'); } else { this.predict(e.pos, 47, u, 0.5); e.cy = Math.atan2(u.x - e.pos.x, u.z - e.pos.z); e.state = 'brace'; e.st = 0; this.tell(e, 'Charge'); d.set(Math.sin(e.cy), 0, Math.cos(e.cy)); g.fx.lane(e.pos, d, 62, 6, 0xff4030, 0.9); }
  },

  siege(e, dt, P) {
    const { g } = this;
    if (e.state === 'salvo') {
      e.wind = Math.min(1, e.st / 0.9); this.ground(e, 0, 0, dt); this.turn(e, e.toYaw, 1, dt);
      if (e.st > 0.9 && e.left > 0 && (e.ft -= dt) <= 0) { e.ft = 0.2; e.left--; const a = e.left * 2.1 + e.yaw; v.set(e.pos.x + Math.sin(a) * 0.9, e.pos.y + 5.6, e.pos.z + Math.cos(a) * 0.9); w.set(Math.sin(a) * 7, 34, Math.cos(a) * 7); g.shots.hunter(v, w, e.dmg, { from: e, rise: 0.75 + rand(0.25) }); g.fx.flash(v, 1.6, glowOf(g.world.id), 0.14); g.fx.dust(e.pos, 5); }
      if (e.left <= 0 && e.st > 1.6) { e.state = 'move'; e.wind = 0; e.cd = rand(6.5, 9); } return;
    }
    if (e.state === 'slam') { e.wind = e.st < 0.75 ? e.st / 0.75 : 0; this.ground(e, 0, 0, dt); if (e.st >= 0.75) { this.shock(e, 12, e.dmg * 1.2); e.state = 'move'; e.cd2 = 3; } return; }
    const dir = this.steer(e, P, dt), go = e.dist > 60 ? 1 : 0; this.turn(e, e.goal ? dir : e.toYaw, 1.4, dt); this.ground(e, Math.sin(dir) * e.speed * go, Math.cos(dir) * e.speed * go, dt); if (this.hunt(e, P, go, dt)) return;
    if (e.dist < 9 && P.feet - e.pos.y < 5 && e.cd2 <= 0) { e.state = 'slam'; e.st = 0; this.tell(e, 'Slam'); g.fx.zone(v.copy(e.pos), 12, 0xff4a30, 0.75); }
    else if (e.cd <= 0 && e.dist < 190) { e.state = 'salvo'; e.st = 0; e.ft = 0; e.left = 3 + Math.min(3, Math.floor(g.save.wins / 6)); this.tell(e, 'Hunters'); }
  },

  harrower(e, dt, P) {
    const { g } = this, hand = () => { const [hx, hy, hz] = e.rig.hand, s = Math.sin(e.yaw), k = Math.cos(e.yaw); return v.set(e.pos.x + hx * k + hz * s, e.pos.y + hy, e.pos.z - hx * s + hz * k); };
    if (e.state === 'aim') { e.wind = Math.min(1, e.st / 0.8); this.ground(e, 0, 0, dt); this.turn(e, e.toYaw, e.st < 0.6 ? 7 : 0.5, dt); hand(); if (e.st < 0.6) this.predict(v, 85, (e.at ??= new THREE.Vector3()), 0.45); e.line = 1;
      if (e.st > 0.8) { e.line = 0; w.copy(e.at).sub(v).normalize().multiplyScalar(85); this.shoot(e, v, { v: w, size: 0.34, len: 3, hook: e, life: 1.1 }); g.sound.play('harpoon', g.near(e.pos, 140), e.pos); e.state = 'move'; e.wind = 0; e.cd = rand(3.5, 5.5); } return; }
    if (e.state === 'reel') { this.ground(e, 0, 0, dt); this.turn(e, e.toYaw, 8, dt); e.wind = 0; return; }
    if (e.state === 'slash') { e.wind = Math.min(1, e.st / 0.45); this.turn(e, e.toYaw, 5, dt); this.ground(e, 0, 0, dt); if (e.st > 0.45) { if (e.center.distanceTo(P.pos) < 6.5) P.damage(e.dmg * 1.3, e.pos, 16); g.fx.ring(e.center, 5, 0xff5040, w.copy(P.pos).sub(e.center), 0.25); g.sound.play('punch', g.near(e.pos, 60), e.pos); e.state = 'move'; e.wind = 0; e.cd2 = 1.8; } return; }
    const dir = this.steer(e, P, dt), go = e.dist > 26 ? 1 : e.dist < 11 && P.altitude > 4 ? 0 : 0.35; this.turn(e, e.goal ? dir : e.toYaw, 5, dt); const side = e.dist < 26 ? Math.sin(e.t * 0.6 + e.orbit) * e.speed * 0.6 : 0; this.ground(e, Math.sin(dir) * e.speed * go + Math.cos(dir) * side, Math.cos(dir) * e.speed * go - Math.sin(dir) * side, dt); if (this.hunt(e, P, go > 0.5, dt)) return;
    if (e.center.distanceTo(P.pos) < 6 && e.cd2 <= 0) { e.state = 'slash'; e.st = 0; this.tell(e, 'Slash'); } else if (e.cd <= 0 && e.dist < 65 && !this.tether && g.physics.clear(hand(), P.pos)) { e.state = 'aim'; e.st = 0; this.tell(e, 'Harpoon'); }
  },
  latch(e) { if (e.dead || this.tether) return; const { g } = this; this.tether = { e, t: 0, k: 0 }; e.state = 'reel'; e.st = 0; g.player.dragged = true; g.hud.say('Harpooned', 'Dodge, or put a wall between you', true); g.sound.play('snap', 1, e.pos); },
  cutTether(why) { const T = this.tether; if (!T) return; this.tether = null; this.g.player.dragged = false; if (T.e.state === 'reel') { T.e.state = 'move'; T.e.cd = rand(3, 5); } this.g.fx.chain.hide(); if (why) { this.g.hud.toast(why, true); this.g.sound.play('snap', 1, this.g.player.pos); this.g.goals.bump('cut'); this.g.fx.sparks(this.g.player.pos, 20, 0xffd0a0, 10); } },
  stepTether(dt) {
    const T = this.tether; if (!T) return; const { g } = this, P = g.player, e = T.e; T.t += dt; if (P.dead) return this.cutTether(); if (e.dead || e.stun > 0) return this.cutTether('Chain broken'); if (P.evade) return this.cutTether('Slipped the chain');
    v.copy(e.center); const l = v.distanceTo(P.pos); if (T.t > 0.25 && !g.physics.clear(v, P.pos)) return this.cutTether('Chain cut on the wall'); if (l > 85) return this.cutTether('Chain snapped'); if (T.t > 5) return this.cutTether('Chain broken');
    w.copy(v).sub(P.pos).multiplyScalar(1 / (l || 1)); P.vel.addScaledVector(w, 78 * dt); if (P.mode === 'ground') { P.mode = 'air'; P.grounded = false; P.cut = false; P.vel.y = Math.max(P.vel.y, 5); }
    if ((T.k += dt) > 0.5) { T.k = 0; P.damage(e.dmg * 0.25, e.pos); } if (l < 4.5) { this.cutTether(); e.state = 'slash'; e.st = 0.15; this.tell(e, 'Slash'); }
  },

  warden(e, dt, P) {
    const { g } = this, pals = this.list.filter((o) => o !== e && !o.dead && o.type !== 'warden' && o.pos.distanceTo(e.pos) < 65);
    if (e.state === 'seed') { e.wind = Math.min(1, e.st / 0.9); e.vel.multiplyScalar(Math.exp(-3 * dt)); e.pos.addScaledVector(e.vel, dt); if (e.st > 0.9) { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + e.t; w.set(Math.cos(a) * 15, 5, Math.sin(a) * 15); this.shoot(e, e.pos.clone(), { v: w, size: 0.8, turn: 0.9, speed: 13, delay: 0.7, blast: 5.5, life: 11, hp: 1, mine: true, from: e }); } e.state = 'move'; e.wind = 0; e.cd = rand(5, 7.5); } return; }
    if (pals.length) { u.set(0, 0, 0); for (const o of pals) u.add(o.pos); u.multiplyScalar(1 / pals.length); w.copy(u).sub(P.pos).setY(0); const l = w.length() || 1; u.addScaledVector(w, 12 / l); u.y = Math.max(u.y, g.physics.height(u.x, u.z)) + 13 + Math.sin(e.t) * 2; } else { e.orbit += dt * 0.5 * e.dir; u.set(P.pos.x + Math.cos(e.orbit) * 34, P.pos.y + 8, P.pos.z + Math.sin(e.orbit) * 34); }
    this.cruise(e, dt, u, e.speed, 1.8); this.turn(e, e.toYaw, 4, dt); if (e.cd <= 0 && e.dist < 80) { e.state = 'seed'; e.st = 0; this.tell(e, 'Mines'); }
    for (const o of pals) o.guard = 0.3; if ((e.lt = (e.lt ?? 0) - dt) <= 0) { e.lt = 0.32; for (const o of pals.slice(0, 4)) g.fx.bolt(e.pos, o.center, glowOf(g.world.id), 0.42); }
  },

  leviathan(e, dt, P) {
    const { g } = this, half = e.hp < e.max * 0.5; e.path ??= []; const roar = () => g.sound.play('leviathan', Math.max(0.35, g.near(e.pos, 320)), e.pos); e.toYaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
    if (e.state === 'coil') { e.wind = Math.min(1, e.st / 1.2); e.vel.multiplyScalar(Math.exp(-1.6 * dt)); u.copy(P.pos); u.y += 6; this.turn(e, e.toYaw, 3.5, dt); e.look = (P.pos.y - e.pos.y) / Math.max(20, e.dist); e.pos.addScaledVector(e.vel, dt); if (e.st > 1.2) { e.state = 'ram'; e.st = 0; e.wind = 0; e.hitP = 0; e.vel.copy(P.pos).sub(e.pos).normalize().multiplyScalar(38); e.tr = g.fx.trails.get(glowOf(g.world.id), 1.1); } }
    else if (e.state === 'ram') { const hit = this.chase(e, dt, P.pos, clamp(P.vel.length() * 1.06 + 5, 50, 92), 1.12, 3); P.shake = Math.max(P.shake, g.near(e.pos, 45) * 0.45); e.hitP -= dt; if (hit) { this.crash(e, hit, 4.6); e.cd2 = rand(9, 12); } else { if (e.pos.distanceTo(P.pos) < 4.6 && e.hitP <= 0) { e.hitP = 2; P.damage(e.dmg * 2.4, e.pos, 26); } if (e.st > 7.5) { this.endDive(e, 1.5); e.cd2 = rand(8, 11); } } }
    else if (e.state === 'ray') { e.vel.multiplyScalar(Math.exp(-1.2 * dt)); e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 1.6, dt); e.look = (P.pos.y - e.pos.y) / Math.max(20, e.dist); w.set(Math.sin(e.yaw), e.look, Math.cos(e.yaw)).normalize(); this.sweepRay(e, dt, P, v.copy(e.pos).addScaledVector(w, 3.8)); if (e.state !== 'ray') e.cd3 = rand(13, 18); }
    else { // long climbing laps around the player
      e.orbit += e.dir * dt * (e.speed / 58); u.set(P.pos.x + Math.cos(e.orbit) * 58, Math.max(P.pos.y + 16 + Math.sin(e.t * 0.5) * 14, g.physics.height(e.pos.x, e.pos.z) + 14), P.pos.z + Math.sin(e.orbit) * 58); this.cruise(e, dt, u, e.dist > 130 ? 64 : e.speed, 1.5); e.yaw = Math.atan2(e.vel.x, e.vel.z);
      if (e.vol > 0) { if ((e.ft -= dt) <= 0) { e.ft = 0.24; e.vol--; const s = e.ws?.[2 + ((e.vol * 2) % 10)]; if (s) { v.copy(s.p); v.y += 1.6; w.set(rand(-9, 9), 30, rand(-9, 9)); g.shots.hunter(v, w, e.dmg * 0.55, { from: e, rise: 0.7 }); g.fx.flash(v, 1.6, glowOf(g.world.id), 0.14); } } }
      else if (e.cd2 <= 0 && e.dist < 120 && g.physics.clear(e.pos, P.pos)) { e.state = 'coil'; e.st = 0; this.tell(e, 'Ram'); roar(); g.hud.say('It is coming for you', 'Lead it into a building', true); }
      else if (e.cd3 <= 0 && e.dist < 130 && g.physics.clear(e.pos, P.pos)) { e.state = 'ray'; e.st = 0; e.rayAt = P.pos.clone(); g.sound.play('charge', 1, e.pos); g.hud.say('Rift ray', 'Break line of sight or raise your shield', true); }
      else if (e.cd <= 0) { e.cd = half ? rand(6, 8) : rand(8, 11); e.vol = half ? 7 : 5; e.ft = 0.5; this.tell(e, 'Hunters'); }
    }
  },
  /** Body path and hit spheres of the serpent, in world space. */
  trailBody(e) {
    const R = e.rig; e.path ??= []; if (!e.path.length) for (let i = 0; i < 60; i++) e.path.push(new THREE.Vector3(e.pos.x - Math.sin(e.yaw) * i, e.pos.y + i * 0.4, e.pos.z - Math.cos(e.yaw) * i));
    if (e.path[0].distanceToSquared(e.pos) > 1) { const p = e.path.pop(); p.copy(e.pos); e.path.unshift(p); }
    e.ws ??= Array.from({ length: R.seg + 1 }, (_, i) => ({ p: new THREE.Vector3(), r: i ? 2.1 * (1 - (i / R.seg) * 0.62) : 2.4, weak: i === 0 || (i - 1) % 4 === 2 })); e.ws.forEach((s, i) => R.along(e.path, e.pos, i * R.gap, s.p));
  },
  /** A sweeping ray that chases the player slower than they can fly. Shared by both bosses. */
  sweepRay(e, dt, P, from) {
    const g = this.g; e.wind = Math.min(1, e.st / 1.2); w.copy(P.pos).sub(e.rayAt); const far = w.length(), go = e.st < 1.2 ? 60 : 17; e.rayAt.addScaledVector(w.multiplyScalar(1 / (far || 1)), Math.min(far, go * dt)); u.copy(e.rayAt).sub(from).normalize(); const wall = g.physics.cast(from, u, 200); end.copy(from).addScaledVector(u, wall); (e.ray ??= { a: new THREE.Vector3(), b: new THREE.Vector3() }).a.copy(from); e.ray.b.copy(end); e.ray.on = e.st < 1.2 ? 0.12 : 1;
    if (e.st > 1.2 && (e.rt = (e.rt ?? 0) - dt) <= 0) { e.rt = 0.12; const c = glowOf(g.world.id); g.fx.sparks(end, 9, c, 12); g.fx.scorch(end, 1.6, c); g.world.blast(end, 4, 2.5); g.sound.play('ray', g.near(e.pos, 200), e.pos); if (segSphere(from, end, P.pos, 1.15) >= 0) P.damage(e.dmg * 0.12, e.pos, 2); }
    if (e.st > 4.2) { e.state = 'move'; e.wind = 0; e.ray = null; e.cd = 2; e.cd3 = rand(11, 16); }
  },
};
