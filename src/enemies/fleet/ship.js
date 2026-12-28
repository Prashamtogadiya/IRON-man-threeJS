import * as THREE from 'three';
import { clamp, lerp, rand, smooth, segSphere, angDiff } from '../../core/util.js';
import { Hull, SPLIT, plan, room, near, skin, deck, keel, V3 } from './hull.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), eu = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), HP = new THREE.Vector3(), HQ = new THREE.Quaternion();
export const EMBER = 0xff4a22, HINGE = V3([0, -6, SPLIT]);
const LONG = 260, BOW = 140, TIME = { core: 27, fall: 13 };
const COURSE = { prime: [30, 160, 215], neon: [0, 0, 235], cinder: [110, 110, 225] };
/** Where the ship comes out of the sky, and the wide circle it then flies above the roofs. */
export function course(g) {
  const [x, z, R] = COURSE[g.world.id] ?? [0, 0, 225], P = g.player, f = P.view(v.set(0, 0, 0)).setY(0).normalize(), top = Math.max(60, ...g.world.buildings.map((o) => o.y + o.sy).filter((h) => h < 260)), y = clamp(top + 54, 172, 292); let best = null, score = 1e9;
  for (const dir of [1, -1]) for (let i = 0; i < 24; i++) {
    const t = (i / 24) * 6.2832, hx = -Math.sin(t) * dir, hz = Math.cos(t) * dir, tx = x + Math.cos(t) * R, tz = z + Math.sin(t) * R, qx = tx - hx * LONG, qz = tz - hz * LONG; if (Math.max(Math.abs(qx), Math.abs(qz)) > 660 || g.physics.height(qx, qz) > y - 70) continue;
    const dx = qx - P.pos.x, dz = qz - P.pos.z, d = Math.hypot(dx, dz) || 1, k = clamp(-(dx * hx + dz * hz) / LONG), pass = Math.hypot(dx + hx * LONG * k, dz + hz * LONG * k), s = Math.abs(d - 300) * 0.7 + Math.abs(pass - 50) * 0.35 - ((dx * f.x + dz * f.z) / d) * 170; if (s < score) { score = s; best = { x, z, R, y, dir, a: t, hx, hz, tx, tz, qx, qz }; }
  }
  return best ?? { x, z, R, y, dir: 1, a: 0, hx: 0, hz: 1, tx: x + R, tz: z, qx: x + R, qz: z - LONG };
}
/** Open ground or water outside the built-up part, big enough to come down on. */
export function grave(g, p, hx, hz) {
  let best = null, score = 1e9; const B = g.world.buildings; for (const R of [660, 710]) for (let i = 0; i < 48; i++) {
    const t = (i / 48) * 6.2832, x = Math.cos(t) * R, z = Math.sin(t) * R, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, water = g.world.span?.(x, z) < -5, yaw = Math.atan2(dx, dz); let lo = 1e9, hi = -1e9; for (const k of [-120, -60, 0, 60, 120]) { const h = g.physics.height(x + Math.sin(yaw) * k, z + Math.cos(yaw) * k); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (B.some((o) => o.sy > 5 && Math.abs(o.x - x) < 95 + o.sx / 2 && Math.abs(o.z - z) < 95 + o.sz / 2)) continue; const s = d + Math.abs(d - 330) * 0.6 - ((dx * hx + dz * hz) / d) * 120 + (water ? -260 : (hi - lo) * 9); if (s < score) { score = s; best = { x, z, y: water ? -9 : (lo * 2 + hi) / 3, water, yaw }; }
  }
  return best ?? { x: 0, z: 690, y: g.physics.height(0, 690), water: false, yaw: 0 };
}

/** The dreadnought while it lives: course, solid hull, guns, the way in, the reactor, the fall. One of these per ship; `e` is its entry in the list of enemies. */
export class Ship {
  constructor(e, E, C) {
    Object.assign(this, { e, E, g: E.g, rig: e.rig, C, small: !E.g.quality.tier.detail }); this.stage = 'enter'; this.st = 0; this.t = 0; this.s = -LONG - BOW; this.v = 46; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.p0 = new THREE.Vector3(); this.q0 = new THREE.Quaternion(); this.yaw = Math.atan2(C.hx, C.hz); this.roll = this.pitch = 0; this.split = this.bend = 0; this.m = new THREE.Matrix4(); this.mi = new THREE.Matrix4(); this.was = new THREE.Matrix4(); this.lp = new THREE.Vector3(); this.room = null;
    this.hull = new Hull(this.g.physics); this.fires = []; this.hunters = []; this.pops = 0; this.tokens = 0; this.gap = 2; this.podT = 7; this.dartT = 16; this.flakT = 3; this.wake = 0; this.L = { phase: 'wait', t: 13, dir: new THREE.Vector3(0, -0.3, 1).normalize(), A: new THREE.Vector3(), B: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), on: 0, k: 0 }; this.doors = plan.doors.map(([x, y, z, ww, h]) => ({ x, y, z, w: ww, h, k: 0, want: 0, t: 0, cols: [-1, 1].map((s) => this.hull.box(x + (s * ww) / 4, y, z, ww / 4, h / 2, 0.5)) }));
    this.fields = [[24.6, -6.5, 26, 0.5, 5.5, 18], [-24.6, -6.5, 26, 0.5, 5.5, 18], [0, -1.5, -137, 4.5, 4.5, 0.5]].map((o) => ({ c: this.hull.box(...o), k: 1, on: true })); this.exit = { c: this.hull.box(0, -1.5, plan.tunnelDoor, 4.5, 4.5, 0.6), k: 0 }; this.grid = { t: 0, up: 0, low: 0 }; this.R = { phase: 'open', t: 7, k: 1, n: 0, waves: [] };
    const P = (t, list, o) => list.map((L) => this.part(t, L, o)); this.guns = P('dn_gun', plan.guns); this.flak = P('dn_flak', plan.flak); this.pods = P('dn_pod', plan.pods); this.emit = P('dn_emit', plan.emitters); this.lance = this.part('dn_lance', [...plan.lance, -1]); this.vents = P('dn_vent', plan.vents, { hide: true }); this.core = this.part('dn_core', [...plan.core, 0], { hide: true }); this.sentries = P('dn_sentry', plan.sentries, { hide: true }); this.parts = [...this.guns, ...this.flak, ...this.pods, ...this.emit, this.lance, ...this.vents, this.core, ...this.sentries];
    this.fly(0); this.place(0, true); this.hull.solid(false); this.rig.reset(this); e.bar = 1; e.name = 'Dreadnought';
  }
  part(type, L, o = {}) { const e = this.E.spawn(type, 0, 0, -900), up = L[3] ?? 0; Object.assign(e, { ship: this, L: V3(L), up, yaw: up ? (L[2] < -40 ? Math.PI : 0) : Math.sign(L[0]) * 1.5708, pit: 0, want: [0, 0], pv: V3(L), kick: 0, heat: 0, grow: 1, cd: rand(2, 7), reward: 0, max: e.max, ph: 'idle', pt: 0, hide: false, ...o }); if (type !== 'dn_vent' && type !== 'dn_core') { const h = { dn_gun: 2.4, dn_flak: 0, dn_pod: 2.2, dn_emit: 3.4, dn_lance: 0, dn_sentry: 0 }[type]; if (up) e.pv.y += up * h; else e.pv.x += Math.sign(L[0]) * (type === 'dn_emit' ? 3 : type === 'dn_flak' ? 1.6 : 0); } e.solid = up === 1 && /gun|pod/.test(type) ? 3.4 : 0; return e; }
  to(l, o) { return o.copy(l).applyMatrix4(this.m); }
  from(p, o) { return o.copy(p).applyMatrix4(this.mi); }
  say(t, s, warn) { this.g.hud.say(t, s, warn); }
  snd(n, p, r = 420, k = 1) { this.g.sound.play(n, this.g.near(p, r) * k, p); }

  // ---------------------------------------------------------------- motion
  fly(dt) {
    const { C } = this; if (this.stage === 'fall' || this.stage === 'wreck') return;
    if (this.stage === 'enter') { const left = -this.s; this.v = clamp((left - 40) * 0.24 + 6, 6, 46); } else { const want = this.stage === 'escape' ? 15 : this.room ? 2.4 : 6; this.v += (want - this.v) * (1 - Math.exp(-0.7 * dt)); }
    const y0 = this.yaw; if (this.stage === 'escape') { const S = this.site, to = Math.atan2(S.x - this.p.x, S.z - this.p.z); this.yaw += clamp(angDiff(this.yaw, to), -0.05 * dt, 0.05 * dt); this.p.x += Math.sin(this.yaw) * this.v * dt; this.p.z += Math.cos(this.yaw) * this.v * dt; this.p.y += (C.y + 6 - this.p.y) * dt * 0.1; }
    else { this.s += this.v * dt; if (this.s < 0) { this.p.set(C.tx + C.hx * this.s, C.y, C.tz + C.hz * this.s); this.yaw = Math.atan2(C.hx, C.hz); } else { const t = C.a + (C.dir * this.s) / C.R; this.p.set(C.x + Math.cos(t) * C.R, C.y, C.z + Math.sin(t) * C.R); this.yaw = Math.atan2(-Math.sin(t) * C.dir, Math.cos(t) * C.dir); } }
    this.dyaw = angDiff(y0, this.yaw); const k = this.stage === 'enter' ? 0.3 : 1, list = this.stage === 'escape' ? smooth(this.st / 24) : 0; this.p.y += this.bob === undefined ? 0 : 0; this.bob = Math.sin(this.t * 0.31) * 1.1 * k; this.pitch = Math.sin(this.t * 0.23) * 0.006 * k + list * 0.03; this.roll = Math.sin(this.t * 0.19 + 1) * 0.008 * k + (this.s > 0 && this.stage !== 'escape' ? 0.012 * C.dir : 0) + list * 0.09;
  }
  /** Moves the solid hull, its parts and whoever stands on it or is inside. */
  place(dt, jump) {
    this.p0.copy(this.pp ?? this.p); this.q0.copy(this.q); this.pp ??= new THREE.Vector3(); this.pp.copy(this.p); this.pp.y += this.bob ?? 0; this.was.copy(this.mi); this.q.setFromEuler(eu.set(this.pitch, this.yaw, this.roll, 'YXZ')); this.m.compose(this.pp, this.q, ONE); this.mi.copy(this.m).invert(); this.hull.move(this.pp, this.q, jump); if (jump) { this.p0.copy(this.pp); this.q0.copy(this.q); }
    const P = this.g.player; if (!jump && this.hull.on) { w.copy(P.pos).applyMatrix4(this.was); this.room = room(w, 0.4); if (this.room || (P.grounded && near(w) < 26 && this.under(w))) { this.to(w, P.pos); P.char.teleport(P.pos); P.yaw += this.dyaw ?? 0; P.facing += this.dyaw ?? 0; this.aboard = 0.2; } else this.aboard = Math.max(0, (this.aboard ?? 0) - dt); } this.from(P.pos, this.lp);
    for (const e of this.parts) if (!e.dead) { this.to(e.pv, e.pos); e.prev.copy(e.pos); e.center.copy(e.pos); }
  }
  /** Is what is underfoot part of the ship? Only the ship is this high up. */
  under(l) { return l.y > keel(l.z) - 14; }
  /** Someone who ended up inside solid metal is set down on deck. */
  unstick(P) { const l = this.from(P.pos, w); if (room(l) || Math.abs(l.z) > 139 || l.y > deck(l.z) || l.y < keel(l.z) || Math.abs(l.x) > skin(l.z, l.y)) return; l.y = deck(l.z) + 3; if (Math.abs(l.x) < plan.trench.x + 1) l.x = 8; this.to(l, P.pos); P.prev.copy(P.pos); P.char.teleport(P.pos); }

  // ---------------------------------------------------------------- one tick
  step(dt, P) {
    const { e } = this; this.t += dt; this.st += dt; this.fly(dt); this.place(dt); this.tokens = 0; this[this.stage](dt, P); if (this.stage === 'wreck') return; e.radius = 3; e.prev.copy(e.pos); this.doorsStep(dt, P); this.burning(dt); this.follow(dt);
  }
  /** Where the marker points and what the bar shows. */
  aimBar(p, name, bar) { const { e } = this; e.pos.copy(p); e.name = name; e.bar = clamp(bar); e.height = 1; }
  go(stage) { this.stage = stage; this.st = 0; }
  enter(dt, P) {
    this.aimBar(this.to(v.set(0, 0, 60), a), 'Dreadnought', 1); const out = -LONG - this.s; if (this.g.near(this.pp, 700)) P.shake = Math.max(P.shake, 0.13 + 0.3 * this.g.near(this.pp, 340) * (this.v > 20 ? 1 : 0.3)); if ((this.hornT ??= 0.7) > 0 && (this.hornT -= dt) <= 0) this.horn(); if (this.st > 5.2 && !this.horn2) { this.horn2 = 1; this.horn(); }
    if (out > BOW + 4 && !this.hull.on) { this.hull.solid(true); this.unstick(P); } if (this.s < -44) return; this.go('siege'); this.say('Dreadnought Cinderwake', 'Break the four shield emitters on its hull', true);
  }
  horn() { const s = this.g.sound; for (const [n, k] of [['leviathan', 1], ['rumble', 1], ['bigoff', 0.45]]) s.play(n, k, this.pp); this.g.player.shake = Math.max(this.g.player.shake, 0.5); }
  siege(dt, P) {
    this.fight(dt, P); const left = this.emit.filter((o) => !o.dead); let hp = 0, max = 0; for (const o of this.emit) { hp += Math.max(0, o.dead ? 0 : o.hp); max += o.max; } if (!left.length) return this.down();
    const n = left.reduce((x, y) => (x.pos.distanceToSquared(P.pos) < y.pos.distanceToSquared(P.pos) ? x : y)); this.aimBar(n.pos, left.length === 1 ? 'Last shield emitter' : `Shield emitters, ${left.length} left`, hp / max);
  }
  /** The shield is gone: the hangar opens and the heat vents start to breathe. */
  down() {
    const { g } = this; this.go('open'); g.slow(0.6); for (const f of this.fields.slice(0, 2)) { f.on = false; f.c.setEnabled(false); } g.sound.play('wellpop', 1, this.pp); g.sound.play('time', 1); g.player.shake = 0.6;
    for (let i = 0; i < 16; i++) g.fx.after(i * 0.07, () => { if (this.gone) return; const z = 120 - i * 16, s = i % 2 ? 1 : -1; g.fx.bolt(this.to(v.set(s * (skin(z, 5) + 1), 5, z), a), this.to(v.set(-s * 8, deck(z) + 1, z - 14), b), EMBER, 0.5); g.fx.ring(a, 7, EMBER, undefined, 0.4); });
    this.say('Shield down', 'Fly in through the hangar and destroy the reactor. Or hit the heat vents in the deck trench', true);
  }
  open(dt, P) {
    const R = this.room, inside = R && R !== 'hangar'; if (!inside) this.fight(dt, P, 0.75); else { this.gunsRest(dt); this.L.on = 0; } const c = this.core, hall = R === 'hall'; c.hide = !(hall || R === 'race'); for (const o of this.sentries) o.hide = !hall; for (const o of this.vents) o.hide = !!inside; this.ventsStep(dt); this.lasers(dt, P); this.reactor(dt, P, hall);
    if (hall || c.hp < c.max * 0.15) this.aimBar(hall ? c.pos : this.vents[0].pos, 'Reactor', c.hp / c.max); else this.aimBar(this.way(P, a), R ? 'Reactor this way' : c.hp < c.max ? 'Reactor' : 'Hangar', c.hp / c.max);
    if (hall && !this.told) { this.told = 1; this.say('Reactor', 'Hit it while the blades are open. Fly over or under the waves', true); }
  }
  /** Next point on the way in. */
  way(P, out) {
    const l = this.lp, W = plan.path; if (!this.room) return this.to(v.set(Math.sign(l.x || 1) * 27, -6, 26), out); const at = { hangar: 1, gate: 3, cross: l.x < 5 ? 4 : 5, race: 6 }[this.room] ?? 6; v.set(...W[at]); if (this.room === 'hangar') v.set(-8.5, -7, 6); return this.to(v, out);
  }

  // ---------------------------------------------------------------- guns outside
  fight(dt, P, k = 1) { const far = near(this.lp); this.gap -= dt; if (P.dead) { this.gunsRest(dt); this.L.on = 0; return; } this.shootGuns(dt, P, k, far); this.shootFlak(dt, P, k, far); this.shootPods(dt, P, k, far); this.shootLance(dt, P, k); if ((this.dartT -= dt) <= 0) { this.dartT = 34; if (this.E.alive.filter((o) => o.type === 'dart').length < 2) this.launch(this.st < 40 ? 2 : 3); } }
  launch(n) { const s = Math.sign(this.lp.x) || 1; for (let i = 0; i < n; i++) { const p = this.to(v.set(s * 18, -7 + (i % 2) * 2.4, 26 + (i - (n - 1) / 2) * 9), new THREE.Vector3()), e = this.E.add('dart', p.x, p.z, p.y); e.ship = this; e.grow = 1; e.state = 'launch'; e.st = -i * 0.5; e.yaw = this.yaw + s * 1.5708; e.vel.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(20); } this.snd('launch', this.to(v.set(s * 26, -6, 26), a), 500); }
  /** Direction in ship space from a mount to where the hero will be when a shot of this speed arrives. */
  lead(e, P, speed, out, skill = 0.9) { const T = (e.pos.distanceTo(P.pos) / speed) * skill; out.copy(P.pos).addScaledVector(P.vel, T); if (this.aboard > 0) out.addScaledVector(P.vel, -T * 0.3); return out.applyMatrix4(this.mi).sub(e.pv).normalize(); }
  /** Can this mount point that way, or is the ship in between? */
  can(e, d) { return e.up > 0 ? d.y > -0.1 : e.up < 0 ? d.y < 0.1 : d.x * Math.sign(e.L.x) > 0.15; }
  slew(e, d, rate, dt) { const y = Math.atan2(d.x, d.z), p = Math.asin(clamp(d.y, -1, 1)); e.yaw += clamp(angDiff(e.yaw, y), -rate * dt, rate * dt); e.pit += clamp(p - e.pit, -rate * 0.8 * dt, rate * 0.8 * dt); return Math.abs(angDiff(e.yaw, y)) + Math.abs(p - e.pit) < 0.09; }
  dir(e, out) { const c = Math.cos(e.pit); return out.set(Math.sin(e.yaw) * c, Math.sin(e.pit), Math.cos(e.yaw) * c); }
  muzzle(e, len, side, out) { this.dir(e, out); const x = Math.cos(e.yaw) * side, z = -Math.sin(e.yaw) * side; return out.multiplyScalar(len).add(e.pv).add(b.set(x, 0, z)).applyMatrix4(this.m); }
  gunsRest(dt) { for (const e of [...this.guns, ...this.flak]) { e.ph = 'idle'; e.heat = Math.max(0, e.heat - dt); e.kick = Math.max(0, e.kick - dt * 3); } }
  shootGuns(dt, P, k, far) {
    const { g } = this, busy = this.guns.filter((e) => e.ph !== 'idle' && !e.dead).length, most = far > 20 ? 2 : 1; for (const e of this.guns) {
      if (e.dead) continue; e.kick = Math.max(0, e.kick - dt * 2.6); e.cd -= dt * k; const dist = e.pos.distanceTo(P.pos); this.lead(e, P, 135, u); const can = this.can(e, u) && dist < 330, on = can && this.slew(e, u, e.ph === 'fire' ? 0.5 : 0.85, dt);
      if (e.ph === 'idle') { e.heat = Math.max(0, e.heat - dt * 1.5); if (on && e.cd <= 0 && this.gap <= 0 && busy + this.tokens < most && dist > 12 && g.physics.clear(this.muzzle(e, 11, 0, a), P.pos)) { e.ph = 'warm'; e.pt = 0; this.tokens++; this.gap = 1.1; this.E.tell(e); this.snd('charge', e.pos, 380, 0.7); } }
      else if (e.ph === 'warm') { e.pt += dt; e.heat = Math.min(1, e.pt / 0.8); if (e.pt > 0.8) { e.ph = 'fire'; e.pt = 0; e.n = 0; } }
      else if ((e.pt -= dt) <= 0) { if (e.n++ < 4) { e.pt = 0.24; const s = e.n % 2 ? 0.95 : -0.95, p = this.muzzle(e, 10.6, s, new THREE.Vector3()); this.dir(e, w).transformDirection(this.m); const z = 0.012; w.x += rand(-z, z); w.y += rand(-z, z); w.z += rand(-z, z); g.shots.add({ own: false, p, v: w.multiplyScalar(135), dmg: e.dmg, life: 3.2, color: EMBER, size: 0.42, len: 6, from: e }); e.kick = 1; g.fx.flash(p, 3.4, 0xff8a4a, 0.09); g.fx.puffs.emit(p, w.x * 0.05, 1, w.z * 0.05, { size: 0.8, to: 3.4, life: 0.9, a: 0.4, color: [0.3, 0.28, 0.27], hot: 0.6 }); this.snd('cannon', p, 460, 0.55); } else { e.ph = 'idle'; e.cd = rand(4, 7.5); } }
    }
  }
  /** Shells that burst where the hero is about to be. Changing direction is the answer. */
  shootFlak(dt, P, k, far) {
    const { g } = this; for (const e of this.flak) if (!e.dead) { e.kick = Math.max(0, e.kick - dt * 5); e.heat = Math.max(0, e.heat - dt * 2); this.lead(e, P, 160, u, 0.6); if (this.can(e, u)) this.slew(e, u, 1.7, dt); }
    if (this.burst) { const B = this.burst; if (B.e.dead) this.burst = null; else if ((B.t -= dt) <= 0) { B.t = 0.13; const e = B.e, i = B.n++, p = this.muzzle(e, 4.6, i % 2 ? 0.6 : -0.6, new THREE.Vector3()), T = clamp(p.distanceTo(P.pos) / 170, 0.85, 1.9); w.copy(P.pos).addScaledVector(P.vel, T * 0.92); w.x += rand(-10, 10); w.y += rand(-7, 7); w.z += rand(-10, 10); const s = w.sub(p).length() / T; g.shots.add({ own: false, p, v: w.normalize().multiplyScalar(s), dmg: e.dmg, life: T, color: 0xffa24a, size: 0.26, len: 3, blast: 7, from: e }); e.kick = 1; e.heat = 1; g.fx.flash(p, 1.8, 0xffa24a, 0.07); this.snd('dshot', p, 260); if (i % 2) this.snd('heavy', p, 330, 0.35); if (B.n >= 7) this.burst = null; } return; }
    if ((this.flakT -= dt * k) > 0 || far > 210 || far < 5 || P.vel.length() < 9) return; const L = this.flak.filter((e) => !e.dead && this.can(e, this.lead(e, P, 160, u)) && g.physics.clear(this.muzzle(e, 4.6, 0, a), P.pos)); this.flakT = 1; if (!L.length) return; this.flakT = rand(4.2, 6.5); const e = L[Math.floor(rand(L.length))]; this.E.tell(e); this.burst = { e, n: 0, t: 0.55 }; this.snd('servo', e.pos, 200);
  }
  shootPods(dt, P, k, far) {
    const { g } = this; for (const e of this.pods) if (!e.dead) { e.open_ = clamp((e.open_ ?? 0) + (e.ph === 'idle' ? -dt : dt) * 1.6); if (e.ph !== 'idle') { e.pt += dt; if (e.pt > 0.75 + e.n * 0.3) { const p = this.to(v.copy(e.pv).add(b.set((e.n % 2 ? 1 : -1) * 0.8, 1.6, 0)), new THREE.Vector3()), s = Math.sign(e.L.x); a.set(s * 0.5, 1, rand(-0.3, 0.3)).normalize().transformDirection(this.m); g.shots.hunter(p, a.clone().multiplyScalar(34), e.dmg, { from: e, rise: 0.9, life: 13 }); const o = (g.shots.born ?? g.shots.list).at(-1); if (o?.seek) this.hunters.push(o); g.fx.ignite(p, a, 1.6); if (++e.n >= e.m) { e.ph = 'idle'; } } } }
    if ((this.podT -= dt * k) > 0 || far > 380 || g.shots.hunters.length > 3) return; const L = this.pods.filter((e) => !e.dead); this.podT = L.length ? rand(10, 14) : 1e9; if (!L.length) return; const e = L[Math.floor(rand(L.length))]; e.ph = 'fire'; e.pt = 0; e.n = 0; e.m = this.emit.filter((o) => !o.dead).length > 2 ? 2 : 3; this.E.tell(e); this.snd('rack', e.pos, 300);
  }
  /** Its own hunters: led back into the hull they tear off whatever is near. */
  follow() {
    const { g } = this; for (let i = this.hunters.length - 1; i >= 0; i--) { const o = this.hunters[i]; if (g.shots.list.includes(o) && !o.gone) continue; this.hunters.splice(i, 1); if (o.gone || o.t < o.rise + 0.4 || this.gone || this.stage === 'fall') continue; const l = this.from(o.p, w); if (near(l) > 3) continue; const L = this.parts.filter((e) => !e.dead && !e.hide && e !== this.core && e.type !== 'dn_vent' && e.pos.distanceTo(o.p) < 34).sort((x, y) => (x.type === 'dn_emit' ? 0 : 1) - (y.type === 'dn_emit' ? 0 : 1) || x.pos.distanceTo(o.p) - y.pos.distanceTo(o.p)); this.blast(o.p, 6); if (L[0]) { this.E.damage(L[0], 320, L[0].pos, 'crit'); g.fx.bolt(o.p, L[0].pos, EMBER, 0.4); } g.hud.toast('Its own missile hit the ship', true); }
  }
  /** Main gun: a long charge, a line of light where it will burn, then the beam walks along that line. */
  shootLance(dt, P, k) {
    const { g, L } = this, e = this.lance; e.heat = L.k; if (e.dead) { L.on = 0; return; } const from = this.to(v.copy(L.dir).multiplyScalar(34).add(e.pv), L.from); this.to(v.copy(L.dir).multiplyScalar(7).add(e.pv), e.pos); e.center.copy(e.pos); L.t -= dt * (L.phase === 'wait' ? k : 1); let goal = null;
    if (L.phase === 'wait') { L.on = 0; L.k = Math.max(0, L.k - dt); if (L.t > 0) return; const d = near(this.lp); a.copy(P.pos).addScaledVector(P.vel, 1.5).sub(from); const y = a.y / a.length(); if (d < 12 || d > 430 || y > -0.05 || this.room) { L.t = 2; return; }
      const T = Math.min(620 / a.length(), (from.y - g.physics.height(P.pos.x, P.pos.z)) / -a.y); a.multiplyScalar(T).add(from); a.y = g.physics.height(a.x, a.z); b.set(a.z - from.z, 0, from.x - a.x).normalize().multiplyScalar((Math.random() < 0.5 ? 1 : -1) * 78); L.A.copy(a).add(b); L.B.copy(a).sub(b); L.phase = 'charge'; L.t = 3.4; L.hp = e.hp; this.E.tell(e); g.sound.play('windup', 1, from); g.sound.play('horn', 0.6, from); if (!L.told) { L.told = 1; this.say('Main gun charging', 'Leave the glowing line, or hit the gun to choke it', true); } else g.hud.toast('Main gun charging');
      for (let i = 0; i <= 8; i++) { b.lerpVectors(L.A, L.B, i / 8); b.y = g.physics.height(b.x, b.z); g.fx.zone(b, 7, EMBER, 3.4 + i * 0.36); } }
    if (L.phase === 'charge') { L.k = 1 - L.t / 3.4; goal = L.A; L.on = 0.12; if (Math.random() < 0.4 * g.fx.scale) { a.randomDirection().multiplyScalar(9).add(from); g.fx.streak.emit(a, (from.x - a.x) * 2.6, (from.y - a.y) * 2.6, (from.z - a.z) * 2.6, 1.6, 0.4, 0.15, 0.36, 0.06, 0, -1e4); } if (e.hp < L.hp - e.max * 0.22) { L.phase = 'wait'; L.t = 15; L.k = 0; L.on = 0; g.fx.explode(from, 7, EMBER); this.snd('boom', from, 500); g.hud.toast('Main gun choked', true); return; } if (L.t <= 0) { L.phase = 'fire'; L.t = 3.6; L.hit = 0; L.mark = 0; g.sound.play('lance', 1, from); g.sound.play('arc', 0.8, from); } }
    else if (L.phase === 'fire') { goal = a.lerpVectors(L.A, L.B, smooth(1 - L.t / 3.6)); L.on = 1; if (L.t <= 0) { L.phase = 'wait'; L.t = rand(15, 20); L.on = 0; } }
    if (goal) { this.from(goal, w).sub(e.pv).normalize(); w.y = Math.min(w.y, 0.02); L.dir.lerp(w, 1 - Math.exp(-(L.phase === 'fire' ? 12 : 3) * dt)).normalize(); }
    u.copy(L.dir).transformDirection(this.m); const l = g.physics.cast(from, u, 900); L.to.copy(from).addScaledVector(u, l); if (L.phase !== 'fire') return;
    P.shake = Math.max(P.shake, 0.4 * g.near(L.to, 140)); if ((L.mark -= dt) <= 0) { L.mark = 0.1; g.world.blast(L.to, 7, 9); g.fx.sparks(L.to, 10, 0xffa060, 20, 0.2); g.fx.fireAt(L.to, 3); g.fx.scorch(L.to, 5); g.fx.flash(L.to, 6, EMBER, 0.12); if (Math.random() < 0.3) { g.fx.explode(L.to, 5, 0xff8a40); this.snd('boom', L.to, 260, 0.7); } }
    if ((L.hit -= dt) <= 0 && segSphere(from, L.to, P.pos, 3) >= 0) { L.hit = 0.25; P.damage(e.dmg, L.to, 6); }
  }

  // ---------------------------------------------------------------- the way in
  doorsStep(dt, P) {
    const l = this.lp, go = this.stage === 'open', free = this.stage === 'escape'; for (const [i, D] of this.doors.entries()) {
      const close = Math.hypot(l.x - D.x, l.z - D.z) < 5.5 && Math.abs(l.y - D.y) < 6, seen = Math.hypot(l.x - D.x, l.z - D.z) < 46; D.t += dt; if (free) D.want = 1; else if (!go) D.want = 0; else if (!seen) { D.want = 0.25; D.t = i; } else { const c = D.t % 5; D.want = close || c < 3.1 ? 1 : 0; if (c > 2.5 && c - dt <= 2.5 && !close) this.snd('servo', this.to(v.set(D.x, D.y, D.z), a), 70, 1.4); }
      const was = D.k; D.k += clamp(D.want - D.k, -dt * 1.5, dt * 2.2); if (was !== D.k) { if (D.k === 0) this.snd('snap', this.to(v.set(D.x, D.y, D.z), a), 80); for (const [j, c] of D.cols.entries()) this.hull.slide(c, D.x + (j ? 1 : -1) * (D.w / 4 + (D.k * D.w) / 2.05), D.y, D.z); }
    }
    const X = this.exit; if (free && X.k < 1) { X.k = Math.min(1, X.k + dt * 1.2); if (X.k > 0.5) X.c.setEnabled(false); } if (free && this.fields[2].on) { this.fields[2].on = false; this.fields[2].c.setEnabled(false); } for (const f of this.fields) f.k += ((f.on ? 1 : 0) - f.k) * (1 - Math.exp(-5 * dt));
  }
  /** Beams across the corridor: always one half free, with a flicker before they change over. */
  lasers(dt, P) {
    const G = this.grid, [x, y, z, ww, h] = plan.grid, l = this.lp; G.t += dt; const c = G.t % 4.4; G.up = c < 1.7 ? 1 : c > 3.9 ? 0.25 : 0; G.low = c >= 2.2 && c < 3.9 ? 1 : c >= 1.7 && c < 2.2 ? 0.25 : 0; if (this.room !== 'race') { G.pz = l.z; return; }
    const pz = G.pz ?? l.z; G.pz = l.z; if ((pz - z) * (l.z - z) > 0 && Math.abs(l.z - z) > 0.7) return; const top = l.y > y + 0.2; if ((top ? G.up : G.low) < 1 || (G.hit ?? 0) > this.t || Math.abs(l.x - x) > ww / 2) return; G.hit = this.t + 0.8; if (P.damage(900, this.to(v.set(x, l.y, z - 1), a), 0)) { this.g.fx.sparks(P.pos, 26, EMBER, 12); this.snd('zap', P.pos, 40); }
  }
  ventsStep(dt) { for (const [i, e] of this.vents.entries()) { const c = (this.t + i * 2.4) % 7.2, was = e.k ?? 0; e.k = clamp(c < 0.5 ? c * 2 : c < 4.4 ? 1 : 1 - (c - 4.4) * 2.5); if (was < 0.02 && e.k >= 0.02) this.snd('whine', e.pos, 130); if (e.k > 0.5 && Math.random() < 0.5 * this.g.fx.scale) { a.copy(e.pos); a.x += rand(-2, 2); a.z += rand(-2, 2); this.g.fx.puffs.emit(a, 0, rand(9, 16), 0, { size: 1, to: 5, life: rand(0.9, 1.7), a: 0.3, color: [0.35, 0.3, 0.28], hot: 0.5, lift: 3 }); } } }
  reactor(dt, P, hall) {
    const { g, R } = this, c = this.core, l = this.lp; R.t -= dt; const rage = c.hp < c.max * 0.5; if (!hall) { R.k += (1 - R.k) * dt; R.waves.length = 0; R.phase = 'open'; R.t = Math.max(R.t, 3); return; }
    if (R.phase === 'open') { R.k = Math.min(1, R.k + dt * 1.8); if (R.t <= 0) { R.phase = 'warn'; R.t = 1.15; R.band = R.n++ % 2; this.E.tell(c); this.snd('windup', c.pos, 90); } }
    else if (R.phase === 'warn') { R.k = Math.max(0, R.k - dt * 1.1); if (R.t <= 0) { R.phase = 'shut'; R.t = rage ? 1.7 : 2.4; R.waves.push({ r: 3, band: R.band }); this.snd('lance', c.pos, 90, 0.7); P.shake = Math.max(P.shake, 0.5); R.more = rage; } }
    else { R.k = 0; if (R.more && R.t < 1.1) { R.more = false; R.waves.push({ r: 3, band: 1 - R.band }); this.snd('lance', c.pos, 90, 0.5); } if (R.t <= 0) { R.phase = 'open'; R.t = rage ? 4.2 : 5.6; this.snd('servo', c.pos, 60); } }
    for (const o of R.waves) { const d = Math.hypot(l.x - c.L.x, l.z - c.L.z), r0 = o.r; o.r += 21 * dt; if (!o.hit && r0 - 0.6 <= d && o.r + 0.6 >= d && (o.band ? l.y > 0.6 : l.y < -0.6)) { o.hit = true; P.damage(950, c.pos, 12); } } R.waves = R.waves.filter((o) => o.r < 26);
    for (const e of this.sentries) { if (e.dead) continue; e.kick = Math.max(0, e.kick - dt * 6); this.lead(e, P, 70, u, 0.8); this.slew(e, u, 2.2, dt); e.cd -= dt; if (e.ph === 'idle') { e.heat = 0; if (e.cd <= 0 && this.gap <= 0) { e.ph = 'fire'; e.pt = 0.6; e.n = 0; this.gap = 0.8; } } else if ((e.pt -= dt) <= 0) { const p = this.muzzle(e, 1.8, 0, new THREE.Vector3()); this.dir(e, w).transformDirection(this.m); g.shots.add({ own: false, p, v: w.multiplyScalar(70), dmg: e.dmg, life: 1.4, color: EMBER, size: 0.2, len: 2.4, from: e }); g.fx.flash(p, 0.7, EMBER, 0.06); this.snd('dshot', p, 60, 2); e.pt = 0.12; e.kick = 1; if (++e.n > 3) { e.ph = 'idle'; e.cd = rand(2.4, 4.2); } } else e.heat = 1 - e.pt / 0.6; } this.gap -= dt;
  }
  /** Damage on its way to one of the parts. */
  hurt(e, n, at) {
    if (this.stage === 'enter' && e.type !== 'dn_lance') return n * 0.5; if (this.stage === 'escape' || this.stage === 'fall' || this.stage === 'wreck') return 0;
    if (e.type === 'dn_vent') { if (this.stage !== 'open' || !((e.k ?? 0) > 0.4)) { if ((this.dullT ?? 0) < this.t) { this.dullT = this.t + 2; this.g.hud.toast('The vent is shut. Wait until it opens'); } return 0; } const c = this.core; this.g.fx.fireAt(at, 1.5); this.vent = true; this.E.damage(c, n * 0.5, at, 'crit'); this.vent = false; return 0; }
    if (e === this.core) { if (this.stage !== 'open') return 0; if (this.vent) return n; if (this.room !== 'hall' && this.room !== 'race') return 0; if (this.R.k < 0.35) return n * 0.15; return n; }
    return n;
  }
  /** A part breaks off. */
  lost(e) {
    const { g } = this, big = e.radius; g.fx.explode(e.pos, big * 2.1, 0xff8a3a); g.fx.debris.burst(e.pos, UP, 16, 17, 0.9, 'metal', 0x2a2b2e); g.fx.sparks(e.pos, 40, 0xffb060, 22, 0.25); this.snd('crash', e.pos, 500); if (e === this.core) return this.coreDead(); this.fires.push({ p: e.pv.clone(), k: big * 0.55, t: 1e9 }); this.rig.broke?.(e, this);
    if (e.type === 'dn_emit') { g.sound.play('snap', 1, e.pos); g.hud.toast(`Shield emitter destroyed, ${this.emit.filter((o) => !o.dead).length} left`, true); g.fx.bolt(e.pos, this.pp, EMBER, 0.6); } else if (e.type === 'dn_lance') { this.L.on = 0; g.hud.toast('Main gun destroyed', true); this.blast(e.pos, 13); } else if (e.type !== 'dn_sentry') { const pay = Math.round(60 * g.world.def.threat); g.save.credits += pay; g.hud.toast(`${e.name} destroyed  +${pay}`, true); g.hud.cash(); }
  }
  blast(p, r, c = 0xff8a3a) { this.g.fx.explode(p, r, c); this.snd('boom', p, 480); }
  burning(dt) { const s = this.g.fx.scale; for (const f of this.fires) { if ((f.t -= dt) < 0) continue; if (Math.random() < 0.55 * s) { this.to(f.p, a); a.x += rand(-1, 1) * f.k; a.z += rand(-1, 1) * f.k; this.g.fx.fireAt(a, f.k * 1.5); } } if (this.fires.length > 14) this.fires.shift(); }

  // ---------------------------------------------------------------- the end
  coreDead() {
    const { g } = this, P = g.player; this.go('escape'); this.left = TIME.core; this.site = grave(g, this.p, Math.sin(this.yaw), Math.cos(this.yaw)); this.out = 0; g.shots.clear(); this.R.waves.length = 0; for (const e of this.parts) if (!e.dead) e.hide = true; this.L.on = 0; g.slow(0.8); P.shake = 1; g.sound.play('huge', 1, this.core.pos); g.sound.play('wellpop', 1, this.core.pos); for (let i = 0; i < 6; i++) { this.to(v.set(rand(-13, 13), rand(-9, 10), -62 + rand(-18, 18)), a); g.fx.explode(a, 5, EMBER); }
    for (const e of this.E.list) if (e.type === 'dart' && !e.dead) e.lost = true; this.say('Get out', this.room ? 'The exhaust tunnel behind the reactor is open' : 'The reactor is going up. Get clear of the ship', true);
  }
  escape(dt, P) {
    const { g } = this, R = this.room; this.left -= dt; if (Math.floor(this.left / 1.6) !== Math.floor((this.left + dt) / 1.6)) g.sound.play('alert', R ? 0.7 : 0.3, this.pp);
    if (R) { const out = plan.out, z = this.lp.z, n = R === 'hall' || R === 'tunnel' ? out.find((o) => o[2] < z - 6) ?? out.at(-1) : null; this.aimBar(n ? this.to(v.set(...n), a) : this.to(R === 'hangar' ? v.set(Math.sign(this.lp.x || 1) * 34, -6, 26) : R === 'race' ? v.set(8, -4, -46) : v.set(...plan.path[{ gate: 1, cross: 2 }[R] ?? 1]), a), `Get out: ${Math.max(0, Math.ceil(this.left))}`, this.left / TIME.core); }
    else this.aimBar(this.pp, `Get clear: ${Math.max(0, Math.ceil(this.left))}`, this.left / TIME.core);
    // explosions walk along the hull and through the corridors
    if ((this.pops -= dt) <= 0) { this.pops = lerp(0.2, 0.55, clamp(this.left / TIME.core)) / (this.small ? 0.7 : 1); const z = rand(-130, 118), s = Math.random() < 0.5 ? 1 : -1, y = rand(-12, 14); this.blast(this.to(v.set(s * (skin(z, y) + 0.5), y, z), a), rand(4, 10)); if (R) { const l = this.lp; this.to(v.set(l.x + rand(-7, 7), l.y + rand(-3, 5), l.z + rand(8, 24)), a); g.fx.explode(a, rand(2.5, 4.5), 0xff8a3a); g.sound.play('boom', 0.5, a); P.shake = Math.max(P.shake, 0.35); } }
    if (Math.random() < 0.02 && this.fires.length < 14) { const z = rand(-110, 100); this.fires.push({ p: new THREE.Vector3(rand(-14, 14), deck(z), z), k: rand(2, 4), t: 40 }); }
    if (!R && near(this.lp) > 16) this.out += dt; else if (R) this.out = 0; if (this.left <= 0) { if (R || near(this.lp) < 14) this.eject(P); this.collapse(); } else if (this.out > 1.6 && this.st > 6) this.collapse();
  }
  /** Too late: the blast throws the hero clear. It hurts, but it never kills. */
  eject(P) {
    const { g } = this, l = this.lp, s = Math.sign(l.x) || 1; let best = null; for (const [x, y, z] of [[s * 72, 26, l.z], [-s * 72, 26, l.z], [s * 72, 60, l.z], [0, 70, clamp(l.z, -100, 100)]]) { this.to(v.set(x, y, z), a); a.y = Math.max(a.y, g.physics.height(a.x, a.z) + 20); if (!g.world.buildings.some((o) => Math.abs(o.x - a.x) < o.sx / 2 + 4 && Math.abs(o.z - a.z) < o.sz / 2 + 4 && a.y < o.y + o.sy + 4)) { best = a.clone(); break; } } best ??= a.clone();
    P.dash = P.evade = null; P.pos.copy(best); P.prev.copy(best); P.char.teleport(P.pos); P.grounded = false; P.mode = 'hover'; P.vel.copy(best).sub(this.pp).setY(0).normalize().multiplyScalar(46); P.vel.y = 8; P.hp = Math.max(Math.min(P.hp, P.st.hp * 0.15), P.hp - P.st.hp * 0.4); P.hurtT = 0; P.invuln = 2; P.shake = 1; this.room = null; g.fx.flash(best, 14, 0xffc890, 0.3); g.blendFrom(0.4); g.sound.play('huge', 1); g.hud.say('Blown clear', 'The blast took a good part of your hull', true);
  }
  collapse() {
    const { g } = this, S = this.site; this.go('fall'); this.hull.solid(false); this.room = null; this.aboard = 0; this.F = { x: this.p.x, y: this.p.y, z: this.p.z, yaw: this.yaw, pitch: this.pitch, roll: this.roll, d: Math.hypot(S.x - this.p.x, S.z - this.p.z), side: Math.random() < 0.5 ? 1 : -1 }; this.F.T = TIME.fall + clamp((this.F.d - 380) / 60, 0, 6); this.horn(); for (const f of this.fields) f.k = 0; for (let i = 0; i < 9; i++) g.fx.after(i * 0.11, () => { if (!this.gone) this.blast(this.to(v.set(rand(-20, 20), rand(-14, 14), -14 + rand(-7, 7)), a), rand(9, 17)); }); this.fires.push({ p: new THREE.Vector3(0, 6, -14), k: 11, t: 99 }, { p: new THREE.Vector3(0, -8, -14), k: 9, t: 99 }); this.rig.film?.(this);
  }
  /** It lists, breaks its back and goes down outside the city. */
  fall(dt, P) {
    const { g, F } = this, S = this.site, k = clamp(this.st / F.T), e = this.e; const h = k * k * (2 - k) , y = k ** 2.6; this.p.set(lerp(F.x, S.x, lerp(k, h, 0.6)), lerp(F.y, S.y + (S.water ? 9 : 14), y), lerp(F.z, S.z, lerp(k, h, 0.6))); this.yaw = F.yaw + angDiff(F.yaw, S.yaw) * smooth(k * 0.9); this.roll = F.roll + F.side * 0.42 * smooth(k * 1.2); this.pitch = F.pitch + 0.13 * smooth(k * 1.5) * (1 - smooth((k - 0.7) * 3)); this.split = smooth((k - 0.12) * 1.3); this.bend = this.split * (0.15 + 0.2 * Math.sin(k * 3.1416)); this.bob = 0;
    this.aimBar(this.pp, 'Going down', 1 - k); P.shake = Math.max(P.shake, 0.3 * g.near(this.pp, 420)); if ((this.pops -= dt) <= 0) { this.pops = 0.16 / (this.small ? 0.6 : 1); const z = rand(-130, 120), s = Math.random() < 0.5 ? 1 : -1; this.at(v.set(s * skin(z, 0) * rand(0.3, 1), rand(-10, 14), z), a); this.blast(a, rand(6, 15)); }
    if (k >= 1) this.impact();
  }
  /** A point on the hull once it has broken in two. */
  at(l, out) { this.half(l.z < SPLIT ? 1 : 0, HP, HQ); return out.copy(l).sub(HINGE).applyQuaternion(HQ).add(HP).applyMatrix4(this.m); }
  /** Where one half stands in ship space: turned about the break. p: place of the hinge, q: turn. */
  half(i, p, q) { const k = this.bend; p.copy(HINGE); if (i) { p.y -= this.split * 3; p.z -= this.split * 9; q.setFromEuler(eu.set(-k * 0.75, 0, this.split * 0.13)); } else q.setFromEuler(eu.set(k, 0, 0)); }
  impact() {
    const { g, e } = this, S = this.site, P = g.player, c = this.pp; this.go('wreck'); this.done = this.t; const near_ = g.near(c, 900); g.sound.play('huge', Math.max(0.5, near_), c); g.sound.play('bigoff', 1, c); g.sound.play('rumble', 1, c); if (S.water) g.sound.play('splash', 1, c); P.shake = Math.max(P.shake, 0.4 + 0.6 * near_);
    for (let i = 0; i < 13; i++) { const z = 126 - i * 21; g.fx.after(i * 0.06, () => { if (this.gone) return; this.at(v.set(0, -4, z), a); a.y = S.y + 3; g.fx.explode(a, rand(13, 22), 0xff8a3a); this.plume(a, S.water); }); } for (const r of [40, 90, 160]) g.fx.wave(a.set(c.x, S.y + 1, c.z), r, S.water ? 0xd8e4ea : undefined); g.world.blast(a.set(c.x, S.y, c.z), 90, 7); const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); g.fx.after(clamp(d / 340, 0, 2), () => { if (!this.gone) { P.shake = Math.max(P.shake, 0.9 * g.near(c, 800)); if (d < 170 && !P.dead) { v.copy(P.pos).sub(c).normalize(); P.vel.addScaledVector(v, 40); if (P.pos.y - S.y < 60) P.damage(1500, c, 20); } } });
    e.pos.copy(c); e.prev.copy(c); e.boss = false; e.radius = 9; e.reward = Math.round(e.reward); this.E.kill(e);
  }
  /** Water or earth thrown up by the hull. */
  plume(p, water) { const { fx } = this.g, n = Math.ceil((water ? 26 : 20) * fx.scale); for (let i = 0; i < n; i++) { const t = rand(6.28), s = rand(4, 20), k = rand(0.8, 1.15); b.set(p.x + Math.cos(t) * rand(12), p.y, p.z + Math.sin(t) * rand(12)); fx.puffs.emit(b, Math.cos(t) * s, water ? rand(18, 46) : rand(8, 28), Math.sin(t) * s, { size: 4, to: rand(14, 26), life: rand(3, 6), a: water ? 0.75 : 0.7, color: water ? [0.8 * k, 0.86 * k, 0.9 * k] : [0.33 * k, 0.29 * k, 0.25 * k], lift: water ? -9 : -2.5, floor: p.y - 1 }); } }
  /** Seconds after the crash. */
  wreck() {}
  /** The wreck burns, then sinks away. Called while the ship counts as dead. */
  smoulder(dt) {
    const { g } = this, t = this.e.dead; if (dt <= 0) return; const S = this.site, end = 58; this.sink = t > end ? (t - end) * 2.6 : 0; if (!this.hull.on && t > 0.4 && t < end && this.hull.bodies) this.rest(); if (t > end && this.hull.on) this.hull.solid(false); if ((this.pops -= dt) <= 0 && t < end) { this.pops = t < 8 ? 0.4 : rand(2, 5); const z = rand(-110, 110); this.at(v.set(rand(-12, 12), 6, z), a); this.blast(a, rand(4, t < 8 ? 12 : 7)); }
    const n = 0.5 * g.fx.scale * (t < end ? 1 : 0.4); for (let i = 0; i < 6; i++) if (Math.random() < n) { const z = [-14, -14, 60, -80, 20, -110][i]; this.at(v.set(rand(-9, 9), 5, z + rand(-8, 8)), a); a.y = Math.max(a.y - this.sink, S.y); g.fx.fireAt(a, i < 2 ? 9 : 6); if (Math.random() < 0.3) g.fx.puffs.emit(a, rand(-1, 3), rand(9, 15), rand(-1, 3), { size: 6, to: rand(22, 38), life: rand(7, 12), a: 0.5, color: [0.07, 0.066, 0.064], hot: 0.25, lift: 2.4 }); }
  }
  /** Lying still, the hull is solid again. */
  rest() { this.hull.solid(true); for (const i of [0, 1]) { this.half(i, HP, HQ); a.copy(HINGE).negate().applyQuaternion(HQ).add(HP).applyMatrix4(this.m); this.hull.pose(i, a, q.copy(this.q).multiply(HQ), true); } }
  /** Everything goes: colliders, parts, sounds. Safe to call at any time. */
  drop() { if (this.gone) return; this.gone = true; for (const o of this.hunters) o.lock = false; this.hull.drop(); for (const e of this.parts) if (!e.dead) { e.dead = 1; e.hide = true; } this.rig.reset(null); this.e.bar = undefined; this.e.height = 2; }
}
