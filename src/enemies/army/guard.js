import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand, angDiff } from '../../core/util.js';
import { guard } from './rig.js';
// The Hollow Guard: Vael's soldiers. They work as a team. Lancers go first and hold the shields, troopers shoot from behind them, raptors come down from two sides, and a marksman watches from a roof.
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), RED = 0xff3a20, DOWN = { x: 0, y: -1, z: 0 }, UP = new THREE.Vector3(0, 1, 0), SHOT = 0xff5030;
export const roof = (g, x, z, y = 400) => y - g.physics.cast({ x, y, z }, DOWN, y + 60);
const MEN = /^(trooper|lancer|marksman|goliath)$/, up3 = (e, y = 1.35) => a.set(e.pos.x, e.pos.y + y, e.pos.z);

/** Who is here and who does what. Worked out twice a second for the whole unit. */
export function unit(E) {
  const S = (E.unit ??= { t: -9, men: [], lance: [], guns: 0 }); if (E.t - S.t < 0.5 && E.t >= S.t) return S; S.t = E.t; S.men = E.list.filter((o) => !o.dead && MEN.test(o.type)); S.lance = S.men.filter((o) => o.type === 'lancer' && o.block); S.guns = 0;
  S.men.filter((o) => o.type === 'trooper').forEach((o, i) => { o.no = i; const L = S.lance; o.behind = L.length && i < L.length * 2 ? L[i % L.length] : null; o.wing = i % 2 ? 1 : -1; }); return S;
}
/** How many are shooting this moment: a few at a time, so that it can be read and dodged. */
const busy = (E, type, state) => E.list.reduce((n, o) => n + (!o.dead && o.type === type && state.test(o.state) ? 1 : 0), 0);
const begin = (e, E) => { e.game = E.g; e.look3 = new THREE.Vector3(); e.aiming = false; e.low = false; e.pose = 'idle'; e.cd = rand(1.5, 3.5); e.cd2 = rand(5, 9); e.hop = rand(6, 12); e.mag = 3; e.side = Math.random() < 0.5 ? 1 : -1; e.sideT = 0; e.cloak = 0; e.carry = true; e.throwV = null; e.dodge = 0; };
/** How he goes down: the last hit decides whether he folds up or is thrown. */
function die(e, E) {
  const { g } = E, h = e.hitD ?? v.set(0, 0, 1), k = e.last ?? 40, far_ = k > 95 || e.lastKind === 'crash' || e.lastKind === 'missile'; e.fall = Math.random() < 0.5 ? 'dieB' : 'dieC'; if (far_ && e.type !== 'goliath') e.throwV = new THREE.Vector3(h.x, 0, h.z).normalize().multiplyScalar(clamp(5 + k * 0.045, 7, 17)).setY(clamp(4 + k * 0.02, 5, 10));
  e.line = 0; g.fx.explode(e.center, far_ ? 1.9 : 1.1, RED); g.fx.sparks(e.center, 26, 0xffb070, 10, 0.12); g.fx.debris.burst(e.center, UP, Math.ceil(5 * g.fx.scale), 6, 0.16, 'metal'); g.sound.play('metal', g.near(e.center, 90), e.center); g.sound.play('zap', g.near(e.center, 70) * 0.7, e.center); return true;
}
/** Metal takes light hits with a clang; hard ones make him stagger. */
function hurt(e, n, at, kind, E) {
  e.last = n; e.lastKind = kind; const R = e.rig, { g } = E; if (Math.random() < 0.6) g.fx.sparks(at, 5, 0xffc080, 7, 0.09); if (n > 26 && !R.busy && e.stun <= 0 && Math.random() < 0.7) R.play(Math.random() < 0.5 ? 'hitc' : 'hith', { up: true, speed: 1.1 }); return n;
}
/** Shots are coming his way: step aside. */
function duck(E, e, dt) {
  const { g } = E; if ((e.dodge -= dt) > 0 || e.air) return false; e.dodge = 0.14; for (const o of g.shots.list) { if (!o.own || o.gone) continue; v.copy(e.center).sub(o.p); const l = v.length(); if (l > 16 || l < 1.5) continue; w.copy(o.v).normalize(); if (v.dot(w) / l < 0.96) continue; e.dodge = rand(2.5, 5); if (Math.random() > 0.55) return false;
    const s = Math.random() < 0.5 ? 1 : -1; e.state = 'roll'; e.st = 0; e.rolls = s; e.rig.play(s > 0 ? 'dodgel' : 'dodger', { speed: 1.35 }); g.sound.play('whoosh', g.near(e.pos, 40) * 0.6, e.pos); return true; } return false;
}
const rolling = (E, e, dt) => { const k = clamp(1 - e.st / 0.62), c = Math.cos(e.yaw), s = Math.sin(e.yaw); e.wind = 0; E.ground(e, c * e.rolls * 11 * k, -s * e.rolls * 11 * k, dt); if (e.st > 0.62) e.state = 'move'; };
/** Jump jets carry them onto roofs and across streets. */
function jets(E, e) { const { g } = E, s = Math.sin(e.yaw), k = Math.cos(e.yaw); for (const x of [0.12, -0.12]) { v.set(e.pos.x + k * x - s * 0.24, e.pos.y + 1.25, e.pos.z - s * x - k * 0.24); g.fx.jets.push([{ x: v.x, y: v.y, z: v.z }, { x: -s * 0.2, y: -1, z: -k * 0.2 }, 0.16, 1.6 + Math.random() * 0.5, 1, 0.5, 0.2, 0]); } }
export function hopTo(E, e, x, y, z) { const { g } = E; E.leap(e, x, 0, z); e.to.y = y; e.arc = Math.max(5, (y - e.pos.y) * 0.4 + 7); e.T = clamp(Math.hypot(x - e.pos.x, z - e.pos.z) / 26, 1, 2.6); e.jets = true; e.aiming = false; e.wind = 0; e.line = 0; g.sound.play('ignite', g.near(e.pos, 110) * 0.7, e.pos); }
/** A flat place on a roof near a point, or nothing. */
export function perch(g, c, r0, r1, lo, hi) { for (let i = 0; i < 9; i++) { const t = rand(6.28), r = rand(r0, r1), x = c.x + Math.sin(t) * r, z = c.z + Math.cos(t) * r, y = roof(g, x, z), h = g.physics.height(x, z); if (y - h < 4 || y < lo || y > hi) continue; if (Math.abs(roof(g, x + 1.2, z) - y) + Math.abs(roof(g, x - 1.2, z) - y) + Math.abs(roof(g, x, z + 1.2) - y) + Math.abs(roof(g, x, z - 1.2) - y) < 0.4) return { x, y, z }; } return null; }

/** Common to those on foot: watches the hero, keeps apart from the others, comes along when he is left behind. */
function march(E, e, dt, P, { hold, speed, goal, face = true }) {
  const { g } = E; let gx = 0, gz = 0, sp = 0; e.look3.copy(P.pos);
  if (goal) { gx = goal.x - e.pos.x; gz = goal.z - e.pos.z; const l = Math.hypot(gx, gz); if (l > 0.9) { gx /= l; gz /= l; sp = Math.min(speed, l * 1.6); } else gx = gz = 0; }
  else if (!hold) { const y = E.steer(e, P, dt); gx = Math.sin(y); gz = Math.cos(y); sp = speed; }
  for (const o of E.list) { if (o === e || o.dead || o.fly) continue; const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, q = dx * dx + dz * dz, m = 2.4 + o.radius; if (q < m * m && q > 1e-4) { const l = Math.sqrt(q), k = ((m - l) / m) * 1.6; gx += (dx / l) * k; gz += (dz / l) * k; sp = Math.max(sp, 1.6); } }
  const l = Math.hypot(gx, gz); if (l > 1) { gx /= l; gz /= l; } const quick = sp > 3.4 && !face; E.turn(e, quick && l > 0.1 ? Math.atan2(gx, gz) : e.toYaw, quick ? 6 : 5, dt); E.ground(e, gx * sp, gz * sp, dt); return sp * l;
}

// ------------------------------------------------------------------------------------------------ trooper
function trooper(e, dt, P) {
  const { g } = this, T = unit(this), dist = e.center.distanceTo(P.pos), see = (e.seeT = (e.seeT ?? 0) - dt) > 0 ? e.sees : ((e.seeT = 0.22), (e.sees = dist < 135 && g.physics.clear(up3(e, 1.6), P.pos)));
  if (e.state === 'roll') return rolling(this, e, dt); if (e.air && !e.jets) { this.ground(e, e.vel.x, e.vel.z, dt); return; } e.jets = false; e.hop -= dt; e.pose = 'idle';
  if (e.state === 'aim' || e.state === 'burst') {
    e.aiming = true; e.look3.copy(P.pos); this.turn(e, e.toYaw, 4, dt); const s = T.guns ? 0 : 1.1 * e.side; this.ground(e, Math.cos(e.yaw) * s, -Math.sin(e.yaw) * s, dt); if (duck(this, e, dt)) { e.wind = 0; e.cd = 0.8; return; }
    if (e.state === 'aim') { e.wind = clamp(e.st / 0.6); if (e.st > 0.6) { e.state = 'burst'; e.st = 0; e.shots = 5; e.ft = 0; } return; }
    e.wind = 0.4; if ((e.ft -= dt) <= 0) { e.ft = 0.105; e.shots--; e.rig.point(e.rig.muzzle, v); const p = v.clone(), sp = 135; this.predict(p, sp, u, 0.85).sub(p); const l = u.length(), er = 0.012 + (P.vel.length() > 30 ? 0.012 : 0); u.multiplyScalar(1 / l); u.x += rand(-er, er); u.y += rand(-er, er); u.z += rand(-er, er); g.shots.add({ own: false, p, v: u.normalize().multiplyScalar(sp), dmg: e.dmg, life: 1.4, color: SHOT, size: 0.1, len: 3.2, from: e }); g.fx.flash(p, 0.5, 0xffa070, 0.05); g.sound.play('dshot', g.near(p, 130) * 1.2, p); e.rig.recoil = 1; if (e.shots <= 0) { e.state = 'move'; e.wind = 0; e.cd = rand(1.6, 3.2); e.side *= Math.random() < 0.5 ? 1 : -1; if (--e.mag <= 0) { e.state = 'reload'; e.st = 0; e.rig.play('reload', { up: true, speed: 1.25 }); g.sound.play('servo', g.near(e.pos, 40), e.pos); } } } return;
  }
  if (e.state === 'reload') { e.aiming = false; e.low = true; e.open = Math.max(e.open, 0.1); march(this, e, dt, P, { hold: true }); if (e.st > 2.1) { e.state = 'move'; e.mag = 3; e.low = false; } return; }
  if (e.state === 'nade') { e.aiming = false; this.turn(e, e.toYaw, 6, dt); this.ground(e, 0, 0, dt); e.wind = clamp(e.st / 0.9); if (e.st > 0.95 && !e.done) { e.done = true; e.wind = 0; const p = e.rig.joint('handR', new THREE.Vector3()), t = clamp(p.distanceTo(P.pos) / 22, 0.7, 1.7); u.copy(P.pos).addScaledVector(P.vel, t * 0.45); u.y = Math.min(u.y, g.physics.height(u.x, u.z) + 1.2); const V = u.clone().sub(p).multiplyScalar(1 / t); V.y += 9 * t; g.shots.add({ own: false, p, v: V, gravity: 18, dmg: e.dmg * 3.2, blast: 5, life: t + 0.25, color: RED, size: 0.16, rock: true, hp: 1, from: e }); g.fx.zone(u.setY(g.physics.height(u.x, u.z) + 0.1), 5, RED, t); g.sound.play('throw', g.near(p, 60), p); } if (e.st > 1.7) e.state = 'move'; return; }
  if (duck(this, e, dt)) return;
  // where to be: behind a shield, or on his own arc round the hero
  const L = e.behind; let goal = null, hold = false; if (L && !L.dead && L.block && L.pos.distanceTo(e.pos) < 40) { const s = Math.sin(L.yaw), k = Math.cos(L.yaw); goal = a.set(L.pos.x - s * 2.6 + k * 1.1 * e.wing, 0, L.pos.z - k * 2.6 - s * 1.1 * e.wing).clone(); } else if (e.dist < 30 && see) hold = true;
  e.aiming = see && dist < 70; if ((e.sideT -= dt) < 0) { e.sideT = rand(1.5, 3); e.side = -e.side; } if (hold && !goal && e.dist > 9) { const s = e.side * 1.5; goal = a.set(e.pos.x + Math.cos(e.yaw) * s, 0, e.pos.z - Math.sin(e.yaw) * s).clone(); } else if (hold && e.dist < 9) goal = a.set(e.pos.x - Math.sin(e.toYaw) * 4, 0, e.pos.z - Math.cos(e.toYaw) * 4).clone();
  const sp = march(this, e, dt, P, { hold, goal, speed: L || hold ? 3 : e.speed, face: !!L || hold }); if (!hold && this.hunt(e, P, sp > 1, dt)) { e.jets = true; return; }
  if (e.hop <= 0 && !P.dead) { e.hop = rand(9, 16); const high = P.pos.y - e.pos.y; if (high > 7 || !see) { const q = perch(g, P.pos, 14, 40, e.pos.y + 3, P.pos.y + 14); if (q) return hopTo(this, e, q.x, q.y, q.z); } else if (e.pos.y > g.physics.height(e.pos.x, e.pos.z) + 4 && high < -8) { const c = g.world.crossing(P.pos.x, P.pos.z); return hopTo(this, e, c.x + rand(-6, 6), this.floor(c.x, c.z), c.z + rand(-6, 6)); } }
  if (P.dead || !see) return; if (e.cd2 <= 0 && dist > 9 && dist < 42 && P.feet - g.physics.height(P.pos.x, P.pos.z) < 9 && busy(this, 'trooper', /nade/) < 1) { e.cd2 = rand(9, 15); e.state = 'nade'; e.st = 0; e.done = false; e.rig.play('nade', { up: true, speed: 1.05 }); this.tell(e, 'Grenade'); return; }
  if (e.cd <= 0 && dist < 120 && busy(this, 'trooper', /aim|burst/) < 2 + Math.min(2, Math.floor(g.save.wins / 10))) { e.state = 'aim'; e.st = 0; if (busy(this, 'trooper', /aim|burst/) === 1) this.tell(e, 'Burst'); }
}

// ------------------------------------------------------------------------------------------------ lancer
function lancer(e, dt, P) {
  const { g } = this, dist = e.center.distanceTo(P.pos), level = Math.abs(P.feet - e.pos.y) < 3.2; e.pose = 'poleidle'; e.look3.copy(P.pos); e.aiming = true; e.unarmed = Math.max(0, (e.unarmed ?? 0) - dt); if ((e.down_ = (e.down_ ?? 0) - dt) <= 0 && !e.block && e.state === 'move') { e.block = true; e.plate = e.plateMax ??= 420; }
  if (e.air) { this.ground(e, e.vel.x, e.vel.z, dt); return; }
  if (e.state === 'thrust') { this.turn(e, e.toYaw, e.st < 0.45 ? 6 : 1.5, dt); const k = e.st > 0.42 && e.st < 0.62 ? 9 : 0; this.ground(e, Math.sin(e.yaw) * k, Math.cos(e.yaw) * k, dt); e.wind = clamp(e.st / 0.5) * (e.st < 0.55 ? 1 : 0); if (e.st > 0.52 && !e.done) { e.done = true; g.sound.play('swing', g.near(e.pos, 50), e.pos); e.rig.point(e.rig.muzzle, v); const ang = Math.abs(angDiff(e.yaw, e.toYaw)); if (e.dist < 4.4 && ang < 0.75 && level) { P.damage(e.dmg, e.pos, 11); g.fx.sparks(P.pos, 24, RED, 11); } g.fx.flash(v, 0.7, 0xff8060, 0.08); } if (e.st > 1.05) { e.state = 'move'; e.wind = 0; e.cd = rand(1.2, 2.4); } return; }
  if (e.state === 'charge') {
    if (e.st < 0.65) { e.wind = clamp(e.st / 0.65); this.turn(e, e.toYaw, 8, dt); this.ground(e, 0, 0, dt); e.cy = e.yaw; if (Math.random() < 0.4) g.fx.sparks(v.set(e.pos.x, e.pos.y + 0.1, e.pos.z), 2, 0xffa060, 4); return; } if (!e.done) { e.done = true; e.rig.play('dash', { speed: 1, hold: true, till: 9 }); g.sound.play('boost', g.near(e.pos, 90) * 0.7, e.pos); } e.wind = 0; this.turn(e, e.toYaw, 0.7, dt); const s = Math.sin(e.yaw), k = Math.cos(e.yaw), sp = 23; jets(this, e); g.fx.dust(v.set(e.pos.x, e.pos.y + 0.2, e.pos.z), 1);
    const wall = g.physics.castNormal(up3(e, 1), w.set(s, 0, k), sp * dt + 1.1); if (wall && Math.abs(wall.n.y) < 0.5) { e.rig.stop(); e.state = 'move'; e.block = false; e.down_ = 6; e.shoveT = 0; this.crash(e, wall, 2.4); e.rig.play('broke', { speed: 0.9 }); return; }
    this.ground(e, s * sp, k * sp, dt); e.vel.set(s * sp, 0, k * sp); if (e.dist < 2.3 && level && !e.struck) { e.struck = true; P.damage(e.dmg * 1.25, e.pos, 19); g.sound.play('slam', g.near(e.pos, 80), e.pos); g.fx.wave(up3(e, 0.4), 4); P.shake = Math.max(P.shake, 0.6); } if (e.st > 1.75 || e.struck) { e.rig.stop(); e.state = 'move'; e.cd = rand(2, 3.4); e.vel.multiplyScalar(0.3); } return;
  }
  if (e.state === 'hurl') { this.turn(e, e.toYaw, 7, dt); this.ground(e, 0, 0, dt); e.wind = clamp(e.st / 0.62) * (e.done ? 0 : 1); e.block = false; if (e.st > 0.66 && !e.done) { e.done = true; e.unarmed = 2.6; const p = e.rig.point(e.rig.muzzle, new THREE.Vector3()), sp = 88; this.predict(p, sp, u, 0.9).sub(p).normalize(); g.shots.add({ own: false, p, v: u.multiplyScalar(sp), dmg: e.dmg * 1.5, blast: 2.6, life: 2.6, color: RED, size: 0.2, len: 5.5, hp: 1, from: e, tr: g.fx.trails.get(RED, 0.22) }); g.sound.play('lance', g.near(p, 160) * 0.8, p); g.fx.flash(p, 1, 0xff9070, 0.09); } if (e.st > 1.2) { e.state = 'move'; e.down_ = 0; e.cd = rand(2.4, 4); } return; }
  const see = (e.seeT = (e.seeT ?? 0) - dt) > 0 ? e.sees : ((e.seeT = 0.25), (e.sees = dist < 120 && g.physics.clear(up3(e, 1.7), P.pos))), close = e.dist < 3 && level, sp = march(this, e, dt, P, { hold: close, speed: e.block ? (e.dist < 34 ? 3.4 : e.speed) : e.speed }); if (this.hunt(e, P, !close && sp > 1, dt)) { e.jets = true; return; }
  if (e.cd > 0 || P.dead || !see) return; if (e.dist < 4.2 && level) { e.state = 'thrust'; e.st = 0; e.done = false; e.rig.play('thrust', { speed: 1.15 }); this.tell(e, 'Thrust'); }
  else if (level && e.dist > 8 && e.dist < 30 && busy(this, 'lancer', /charge/) < 1) { e.state = 'charge'; e.st = 0; e.done = e.struck = false; this.tell(e, 'Shield charge'); this.call(e, 'rage'); }
  else if (!e.unarmed && dist < 95 && busy(this, 'lancer', /hurl/) < 1) { e.state = 'hurl'; e.st = 0; e.done = false; e.rig.play('hurl', { speed: 1.05 }); this.tell(e, 'Spear'); }
}
/** The shield stops what comes from the front until it gives way. */
function shield(e, n, at, kind, E) {
  const { g } = E, P = g.player; if (e.block && e.stun <= 0 && !/crash/.test(kind)) { const s = Math.sin(e.yaw), k = Math.cos(e.yaw), x = P.pos.x - e.pos.x, z = P.pos.z - e.pos.z, l = Math.hypot(x, z) || 1, front = (x * s + z * k) / l, over = (P.pos.y - e.pos.y) / l; if (front > 0.3 && over < 1.6) { e.plate = (e.plate ?? 420) - n * (kind === 'strike' ? 2.4 : 1); e.last = n * 0.12; v.set(e.pos.x + s * 0.75, clamp(at.y, e.pos.y + 0.4, e.pos.y + 2), e.pos.z + k * 0.75); g.fx.sparks(v, 9, 0xffb080, 9, 0.1); g.fx.flash(v, 0.6, 0xff8060, 0.06); g.sound.play('block', g.near(v, 60) * 0.55, v); if (E.t - (E.shT ?? -9) > 6) { E.shT = E.t; g.hud.toast('His shield holds. Hit him from the side, from above, or with your fists'); }
      if (e.plate <= 0) { e.block = false; e.down_ = 7; e.stun = 1.9; e.open = 2.2; e.state = 'move'; e.wind = 0; e.rig.play('broke', { speed: 0.85 }); g.fx.debris.burst(v, w.set(s, 0.4, k), Math.ceil(9 * g.fx.scale), 8, 0.25, 'metal'); g.fx.ring(v, 3, RED, w, 0.3); g.sound.play('snap', 1, v); g.hud.toast('Shield broken. Hit him now', true); } return n * 0.1; } } return hurt(e, n, at, kind, E);
}

// ------------------------------------------------------------------------------------------------ raptor
function raptor(e, dt, P) {
  const { g } = this, p = P.pos, dist = e.pos.distanceTo(p); e.look3.copy(p); e.brake = 0; if ((e.jt = (e.jt ?? 0) - dt) <= 0) { e.jt = 0; const s = Math.sin(e.yaw), k = Math.cos(e.yaw), f = clamp(e.spd / 30, 0.25, 1); for (const x of [0.14, -0.14]) g.fx.jets.push([{ x: e.pos.x + k * x - s * 0.3, y: e.pos.y + 0.25, z: e.pos.z - s * x - k * 0.3 }, { x: -s * f, y: -1 + f * 0.7, z: -k * f }, 0.15, 1.1 + f * 1.6, 1, 0.45, 0.18, 0]); }
  if (e.state === 'dive') {
    if (e.st < 0.55) { e.wind = clamp(e.st / 0.55); e.brake = 1; e.vel.multiplyScalar(Math.exp(-4 * dt)); e.vel.y += 9 * dt; e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 10, dt); e.spd = e.vel.length(); return; }
    if (!e.done) { e.done = true; e.rig.play('flyfast', { hold: true, till: 9 }); e.vel.copy(p).addScaledVector(P.vel, 0.3).sub(e.pos).normalize().multiplyScalar(38); g.sound.play('blade', g.near(e.pos, 120) * 0.8, e.pos); g.sound.play('flyby', g.near(e.pos, 120) * 0.6, e.pos); } e.wind = 0.6; e.tr ??= g.fx.trails.get(RED, 0.18);
    const hit = this.chase(e, dt, u.copy(p).addScaledVector(P.vel, 0.12), clamp(P.vel.length() * 1.12 + 8, 46, 88), 1.75, 0.5), end = (cd) => { e.state = 'move'; e.st = 0; e.cd = cd; e.wind = 0; e.rig.stop(); g.fx.trails.drop(e.tr); e.tr = null; e.climb = 1.3; }; if (hit) { end(3); return this.crash(e, hit, 2); }
    if (dist < 2.5) { e.rig.play(['cutA', 'cutC'][Math.random() < 0.5 ? 0 : 1], { speed: 1.3 }); if (P.damage(e.dmg, e.pos, 9)) { g.fx.sparks(p, 30, RED, 13); g.fx.flash(p, 1.4, 0xff9070, 0.08); } g.sound.play('slash', g.near(p, 60), p); end(rand(3, 5)); e.vel.multiplyScalar(0.8); } else if (e.st > 3.4 || (e.st > 1.2 && v.copy(p).sub(e.pos).dot(e.vel) < 0 && dist > 14)) end(rand(2.5, 4)); return;
  }
  if (e.state === 'fan') { e.wind = clamp(e.st / 0.5) * (e.done ? 0 : 1); e.brake = 0.6; this.cruise(e, dt, u.set(e.pos.x, Math.max(e.pos.y, p.y + 3), e.pos.z), 6, 3); this.turn(e, e.toYaw, 8, dt); if (e.st > 0.5 && !e.done) { e.done = true; const q = new THREE.Vector3(e.pos.x + Math.sin(e.yaw) * 0.7, e.pos.y + 0.4, e.pos.z + Math.cos(e.yaw) * 0.7); this.predict(q, 72, u, 0.8).sub(q).normalize(); const side = w.crossVectors(UP, u).normalize().clone(); for (let i = -2; i <= 2; i++) g.shots.add({ own: false, p: q, v: v.copy(u).addScaledVector(side, i * 0.085).normalize().multiplyScalar(72), dmg: e.dmg * 0.55, life: 2.2, color: RED, size: 0.16, len: 1.7, from: e }); g.sound.play('swing', g.near(q, 80), q); g.sound.play('dshot', g.near(q, 120) * 1.4, q); g.fx.flash(q, 1, 0xff8060, 0.08); } if (e.st > 1) { e.state = 'move'; e.cd = rand(2, 3.4); } return; }
  // between attacks: wide circles, each on his own side of the hero
  const all = this.list.filter((o) => o.type === 'raptor' && !o.dead), i = all.indexOf(e); e.orbit += e.dir * dt * 0.55; const t = (all[0].orbit ?? 0) + (i * 6.283) / Math.max(1, all.length), r = 26 + i * 3; if ((e.climb = (e.climb ?? 0) - dt) > 0) u.copy(e.pos).addScaledVector(e.vel, 0.8).setY(Math.max(e.pos.y, p.y) + 14); else u.set(p.x + Math.cos(t) * r, Math.max(p.y + 7 + Math.sin(e.t * 0.9 + i) * 4, g.physics.height(p.x, p.z) + 9), p.z + Math.sin(t) * r);
  this.cruise(e, dt, u, dist > 60 ? 52 : e.speed, 2.6); this.turn(e, e.spd > 16 && dist > 34 ? Math.atan2(e.vel.x, e.vel.z) : e.toYaw, 6, dt); if (e.spd > 20 !== !!e.fast) { e.fast = e.spd > 20; if (e.fast) e.rig.play('fly', { hold: true, till: 1e9 }); else e.rig.stop(); }
  if (e.cd > 0 || P.dead || dist > 75 || !g.physics.clear(e.pos, p)) return; if (dist < 44 && Math.random() < 0.4) { e.state = 'fan'; e.st = 0; e.done = false; e.fast = false; e.rig.play('cutB', { speed: 0.8 }); this.tell(e, 'Blades'); return; }
  if (busy(this, 'raptor', /dive/) < 1) { let n = 0; for (const o of all) if (o === e || (o.cd < 2.5 && n < 1 && o.state === 'move')) { if (o !== e) n++; o.state = 'dive'; o.st = o === e ? 0 : -0.75; o.done = false; o.fast = false; o.rig.stop(); } this.tell(e, n ? 'Two from both sides' : 'Dive'); this.call(e, 'rage'); } // his partner follows from the other side
}

// ------------------------------------------------------------------------------------------------ marksman
function marksman(e, dt, P) {
  const { g } = this, dist = e.center.distanceTo(P.pos); e.look3.copy(P.pos); e.pose = 'idle'; e.cloak += ((e.hideT > 0 ? 1 : 0) - e.cloak) * ease(5, dt); if (e.cloak < 0.02) e.cloak = 0; e.hideT = (e.hideT ?? 0) - dt; if (e.air && !e.jets) { this.ground(e, e.vel.x, e.vel.z, dt); return; } e.jets = false;
  const [hx, hy, hz] = e.rig.hand, s = Math.sin(e.yaw), k = Math.cos(e.yaw), eye = u.set(e.pos.x + hx * k + hz * s, e.pos.y + hy, e.pos.z - hx * s + hz * k);
  if (e.state === 'aim') { e.aiming = true; e.low = e.dist > 40; this.ground(e, 0, 0, dt); this.turn(e, Math.atan2(e.at.x - e.pos.x, e.at.z - e.pos.z), 6, dt); const lock = e.st > 1.55; e.wind = clamp(e.st / 1.55); if (!lock) { w.copy(P.pos).addScaledVector(P.vel, dist / 420); e.at.lerp(w, ease(3.2 + e.st * 3.4, dt)); if (!g.physics.clear(eye, P.pos)) { e.lost = (e.lost ?? 0) + dt; if (e.lost > 0.9) { e.state = 'move'; e.line = 0; e.wind = 0; e.cd = 1.2; e.lost = 0; } } else e.lost = 0; e.locked = false; } else if (!e.locked) { e.locked = true; g.sound.play('lock', g.near(P.pos, 100), null, 1.6); }
    e.look3.copy(e.at); if (e.st > 1.95) { const d = v.copy(e.at).sub(eye).normalize().clone(); g.shots.add({ own: false, p: eye.clone(), v: d.multiplyScalar(420), dmg: e.dmg, life: 0.7, color: 0xff6a40, size: 0.2, len: 16, from: e }); g.fx.flash(eye, 1.6, 0xffb080, 0.09); g.fx.ring(eye, 1.6, RED, w.copy(d).normalize(), 0.22); g.sound.play('cannon', g.near(eye, 260) * 0.9, eye); e.rig.recoil = 2.4; e.state = 'move'; e.st = 0; e.line = 0; e.wind = 0; e.cd = rand(2.6, 4); e.gone = (e.gone ?? 0) + 1; } return; }
  e.aiming = dist < 160; e.low = false; this.turn(e, e.toYaw, 4, dt); this.ground(e, 0, 0, dt); const see = (e.seeT = (e.seeT ?? 0) - dt) > 0 ? e.sees : ((e.seeT = 0.3), (e.sees = dist < 190 && g.physics.clear(up3(e, 1.6), P.pos)));
  // a new roof after every second shot, or when the hero comes close or slips out of sight
  e.blind = see ? 0 : (e.blind ?? 0) + dt; if ((e.gone >= 2 || e.dist < 17 || e.blind > 3.5 || e.first === undefined) && (e.moveT = (e.moveT ?? 0) - dt) <= 0) { e.moveT = 1; const q = perch(g, P.pos, 45, 95, P.pos.y - 45, P.pos.y + 30) ?? (e.blind > 6 || e.dist < 17 ? g.world.spawnPoint(P.pos, 40, 80) : null); if (q) { e.first = 1; e.gone = 0; e.blind = 0; e.hideT = 2.4; e.cd = Math.max(e.cd, 2.2); hopTo(this, e, q.x, q.y ?? this.floor(q.x, q.z), q.z); if (dist < 90) g.fx.puffs.emit(e.center, 0, 0.4, 0, { size: 0.8, to: 3, life: 1.3, a: 0.4, color: [0.1, 0.1, 0.12], hot: 0, lift: 0.3 }); return; } }
  if (e.cd <= 0 && see && !P.dead && !this.list.some((o) => o.line && !o.dead)) { e.state = 'aim'; e.st = 0; (e.at ??= new THREE.Vector3()).copy(P.pos).add(v.randomDirection().multiplyScalar(5)); e.line = 1; this.tell(e, 'Marksman'); g.sound.play('whine', g.near(P.pos, 100) * 0.5, e.pos); }
}

const step = (r) => (sp) => { const e = r.e, g = e?.game; if (!g || e.pos.distanceTo(g.player.pos) > 34) return; g.sound.play('step', g.near(e.pos, 30) * 0.7, e.pos); if (sp > 5) g.sound.play('servo', g.near(e.pos, 18) * 0.12, e.pos); };
const make = (k) => { const f = guard(k); return (w_) => { const r = f(w_); r.onStep = step(r); return r; }; };
const foot = { r: 0.5, hh: 0.57, boom: 2, mid: 1.25, wake: 6.5, begin, die };
/** Their leap is a jet jump: flames on the way, dust when they land. */
export function flight(f) { return function (e, dt, P) { if (e.wasLeap) { e.wasLeap = false; const { g } = this; e.rig.play('land', { speed: 1.5, till: 0.9 }); g.fx.dust(v.set(e.pos.x, e.pos.y + 0.15, e.pos.z), 9); g.sound.play('stomp', g.near(e.pos, 60) * 0.7, e.pos); } f.call(this, e, dt, P); if (e.state === 'leap') { e.wasLeap = true; e.rig.play('jump', { speed: 1.3, hold: true, till: 1e9 }); } }; }
export { trooper, lancer, raptor, marksman, shield, hurt, die, begin, busy, jets };

const W = (o) => Object.fromEntries(['prime', 'neon', 'cinder', 'cryon', 'dune', 'xanthe'].map((k, i) => [k, { bias: Object.fromEntries(Object.entries(o).map(([n, l]) => [n, l[i]]).filter(([, x]) => x)) }]));
pack({ id: 'trooper', stats: { name: 'Hollow Trooper', hp: 190, dmg: 62, reward: 95, speed: 6.4 }, meta: { ...foot, make: make('trooper'), hurt }, mind: flight(trooper) });
pack({ id: 'lancer', stats: { name: 'Hollow Lancer', hp: 430, dmg: 240, reward: 210, speed: 5.6 }, meta: { ...foot, make: make('lancer'), hurt: shield, begin(e, E) { begin(e, E); e.block = true; e.plate = 420; e.unarmed = 0; e.pose = 'poleidle'; e.carry = false; } }, mind: flight(lancer) });
pack({ id: 'raptor', stats: { name: 'Hollow Raptor', hp: 280, dmg: 190, reward: 230, speed: 27 }, meta: { make: make('raptor'), r: 0.85, fly: 1, boom: 2.4, up: 6, drop: 16, wake: 6.5, hurt, die, begin(e, E) { begin(e, E); e.pose = 'hover'; e.carry = false; } }, mind: raptor });
pack({ id: 'marksman', stats: { name: 'Hollow Marksman', hp: 200, dmg: 780, reward: 260, speed: 5 }, meta: { ...foot, make: make('marksman'), hurt }, mind: flight(marksman),
  squads: {
    patrol: ['Hollow Guard patrol', 'Soldiers. They shoot in turns, so close in while they reload', [['trooper', 5]], 50, 7],
    phalanx: ['Hollow Guard phalanx', 'Shields in front, rifles behind. Come from above or the side', [['lancer', 2], ['trooper', 4]], 75, 8],
    talons: ['Raptor wing', 'They dive from both sides. Turn past a corner and they hit it', [['raptor', 3]], 55, 8],
    deadeye: ['Marksman and escort', 'Watch for the red line, and move when it locks', [['marksman', 1], ['trooper', 3], ['raptor', 1]], 75, 8],
  },
  worlds: W({ patrol: [4, 3, 3, 3, 4, 2], phalanx: [4, 2, 4, 3, 3, 3], talons: [3, 4, 3, 3, 2, 4], deadeye: [3, 4, 2, 3, 3, 3] }) });
