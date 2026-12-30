import * as THREE from 'three';
import './calls.css';
import { CITY } from '../config.js';
import { angDiff, clamp, ease, lerp, rand } from '../core/util.js';
import { store } from '../core/save.js';
import { crowd } from '../world/people.js';
import { Flames } from './missions/kit.js';
const { N, PITCH, HALF } = CITY, MID = N / 2, KERB = 0.14, UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 }, a = new THREE.Vector3(), b = new THREE.Vector3(), c3 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), line = (i) => -HALF + i * PITCH;

/** The districts of the two living cities. at(x, z) says which one a place belongs to. */
const DISTRICTS = {
  prime: { names: ['Park Row', 'Harbour', 'Riverside', 'Northgate', 'West End'], at: (x, z) => (Math.hypot(x, z) < 190 ? 0 : z > 250 ? 1 : x > 120 ? 2 : z < -170 ? 3 : 4) },
  neon: { names: ['Gate Plaza', 'Lower Market', 'Lantern Hill', 'Signal Yard', 'The Stacks'], at: (x, z) => (Math.hypot(x, z) < 170 ? 0 : z > 200 ? 1 : x > 150 ? 2 : z < -160 ? 3 : 4) },
};
/** Helped so many times: how the district stands to the hero. */
export const TRUST = [[0, 'They have heard of you', 'Help here to earn their trust'], [2, 'They know you', '15% more pay for everything you do here'], [5, 'They count on you', 'Your hull heals twice as fast here'], [9, 'One of their own', 'People cheer wherever you go. One skill point']];
export const level = (n = 0) => TRUST.reduce((l, [k], i) => (n >= k ? i : l), 0);
const SAY = {
  getaway: ['Getaway car stopped in {d}', 'Bank robbers hand over the money after a talk with the armour'], fall: ['Window cleaner caught in mid air over {d}', 'He says he is taking the rest of the day off'], blaze: ['Burning {k} in {d}: everyone got out', 'The fire brigade arrived to find nothing left to do'], edge: ['Car pulled back from the edge of the river bridge', 'The driver would like to thank her brakes for nothing, and you for everything'],
};

/**
 * Small emergencies in the living cities. They come up near the hero while he flies about; he may help or fly on.
 * Each one: start() -> bool, step(dt), draw(dt, t), clear(), point (what the marker shows), hint and use() for the G key.
 */
class Call {
  constructor(calls) { this.C = calls; this.g = calls.g; this.root = new THREE.Group(); this.root.visible = false; calls.root.add(this.root); this.folk = []; }
  get crew() { return this.g.world.people; }
  person(x, y, z, clip) { const p = this.crew?.add(x, y, z, clip); if (p) this.folk.push(p); return p; }
  won(text) { this.over = true; this.left = 11; this.C.done(this, true, text); }
  lost(text) { this.over = true; this.left = 9; this.C.done(this, false, text); }
  /** Give the arms back. */
  free() { const S = this.g.player.suit; if (S.act?.call) S.act = null; if (this.took) { this.took = false; this.g.player.hold = false; } }
  pose(name) { const S = this.g.player.suit; if (S.act?.name !== name) { S.clip = null; S.act = { name, t: 0, d: 1e9, k: 0.5, lr: 0, call: true }; } }
  clear() { this.free(); for (const p of this.folk) this.crew?.remove(p); this.folk = []; this.root.visible = false; this.tidy?.(); }
  get hint() { return ''; } use() { return false; } draw() {}
}

/** Robbers race through the streets at the head of two police cars. Grab the car, stand in its way, or shoot its tyres. */
class Getaway extends Call {
  id = 'getaway'; title = 'Getaway car'; tip = 'Grab it, block the road, or shoot its tyres'; pay = 260;
  start() {
    const { g } = this, T = g.world.traffic, P = g.player.pos, far = (c) => Math.hypot(c.x - P.x, c.z - P.z), ok = (c) => c.drive && !c.drive.turn && !c.held && !c.puppet && !c.boomed && c.kind !== 'bus' && c.kind !== 'taxi' && c.kind !== 'van' && Math.abs(c.x) < HALF - 60 && Math.abs(c.z) < HALF - 60, L = T?.list.filter(ok) ?? [], car = L.filter((c) => far(c) > 60 && far(c) < 230).sort(() => Math.random() - 0.5)[0]; if (!car) return false;
    const cops = L.filter((c) => c !== car && far(c) > 170).slice(0, 2); if (cops.length < 2) return false; const d = car.drive, n = d.dir > 0 ? Math.ceil((d.s + HALF) / PITCH) : Math.floor((d.s + HALF) / PITCH);
    this.car = car; this.cops = cops; this.p = { x: car.x, z: car.z }; this.to = d.axis ? [n, d.i] : [d.i, n]; this.dir = d.axis ? [d.dir, 0] : [0, d.dir]; this.v = d.v; this.yaw = car.yaw; this.turn = null; this.state = 'run'; this.t = 0; this.trail = []; for (let k = 90; k > 0; k--) this.trail.push([car.x - this.dir[0] * k * 0.9, car.z - this.dir[1] * k * 0.9, car.yaw]); car.puppet = (c, dt) => this.drive(c, dt); car.struck = 0; this.spin = 0;
    cops.forEach((c, k) => { c.puppet = (o, dt) => this.follow(o, dt, k); c.lag = 22 + k * 15; c.m.setColorAt(c.i, new THREE.Color(k ? 0xe8eaec : 0x0d1420)); c.m.instanceColor.needsUpdate = true; }); this.bars ??= [0, 1].map(() => { const o = new THREE.Group(), mk = (x, col) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.26), new THREE.MeshBasicMaterial({ color: col })); m.position.x = x; o.add(m); return m; }; o.add(new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.34).translate(0, -0.07, 0), new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.5 }))); o.l = mk(-0.28, 0xff2010); o.r = mk(0.28, 0x1040ff); this.root.add(o); return o; });
    this.root.visible = true; return true;
  }
  /** Where to at the next crossing: never back, never into the park. */
  next() { const [i, j] = this.to, [dx, dz] = this.dir, o = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => !(x === -dx && z === -dz) && i + x >= 1 && i + x < N && j + z >= 1 && j + z < N && (x ? j !== MID : i !== MID)); return o.find(([x, z]) => x === dx && z === dz && Math.random() < 0.45) ?? o[Math.floor(Math.random() * o.length)] ?? [-dx, -dz]; }
  put(c, x, z, yaw, dt, v) { const R = c.m.roll; R[c.i] = (R[c.i] + (v * dt) / 2.1) % 1; c.x = x; c.z = z; c.yaw = yaw; c.body.setNextKinematicTranslation(a.set(x, c.hh - 0.02 - KERB, z)); c.body.setNextKinematicRotation(q.setFromAxisAngle(UP, yaw)); }
  drive(c, dt) {
    if (this.state === 'done') return this.put(c, this.p.x, this.p.z, this.yaw, dt, 0); const { p } = this, X = line(this.to[0]), Z = line(this.to[1]), left = Math.abs(X - p.x) * Math.abs(this.dir[0]) + Math.abs(Z - p.z) * Math.abs(this.dir[1]), stop = this.state === 'stop', want = stop ? 0 : this.turn ? 14 : Math.min(27, 13 + Math.max(0, left - 11) * 0.55); this.v += clamp(want - this.v, -(stop ? 17 : 15) * dt, 8.5 * dt); this.v = Math.max(0, this.v); const s = this.v * dt;
    if (this.turn) { const T = this.turn; T.k = Math.min(1, T.k + s / T.len); const u = 1 - T.k, k = T.k; p.x = u * u * T.a[0] + 2 * u * k * T.b[0] + k * k * T.c[0]; p.z = u * u * T.a[1] + 2 * u * k * T.b[1] + k * k * T.c[1]; if (s > 0) this.yaw = Math.atan2(u * (T.b[0] - T.a[0]) + k * (T.c[0] - T.b[0]), u * (T.b[1] - T.a[1]) + k * (T.c[1] - T.b[1])); if (k >= 1) { this.dir = T.d; this.to = [this.to[0] + T.d[0], this.to[1] + T.d[1]]; this.turn = null; } }
    else { p.x += this.dir[0] * s; p.z += this.dir[1] * s; p.x += (this.dir[0] ? 0 : X - p.x) * Math.min(1, dt * 2.2); p.z += (this.dir[1] ? 0 : Z - p.z) * Math.min(1, dt * 2.2); if (!stop) this.yaw += angDiff(this.yaw, Math.atan2(this.dir[0], this.dir[1])) * Math.min(1, dt * 8); if (left < 10) { const d = this.next(); if (d[0] === this.dir[0] && d[1] === this.dir[1]) this.to = [this.to[0] + d[0], this.to[1] + d[1]]; else this.turn = { k: 0, a: [p.x, p.z], b: [X, Z], c: [X + d[0] * 10, Z + d[1] * 10], d, len: 16.5 }; } }
    if (stop) this.spin += (this.side - this.spin) * ease(2.6, dt); this.put(c, p.x, p.z, this.yaw + this.spin, dt, this.v); const l = this.trail.at(-1); if (!l || Math.hypot(l[0] - p.x, l[1] - p.z) > 0.9) { this.trail.push([p.x, p.z, this.yaw]); if (this.trail.length > 120) { this.trail.shift(); for (const o of this.cops) o.at = Math.max(0, (o.at ?? 0) - 1); } }
  }
  /** The police drive exactly where the robbers drove, a little later. */
  follow(c, dt, k) {
    const T = this.trail, end = T.length - 1 - (this.state === 'run' ? c.lag : 9 + k * 8), v = c.pv ?? 0; c.at ??= Math.max(0, end); const gap = end - c.at; c.pv = v + clamp(clamp(gap * 1.5, 0, 34) - v, -20 * dt, 12 * dt); c.at = clamp(c.at + (c.pv * dt) / 0.9, 0, Math.max(0, end)); const i = Math.min(T.length - 2, Math.floor(c.at)), f = c.at - i, A = T[Math.max(0, i)], B = T[Math.max(0, i) + 1] ?? A; this.put(c, lerp(A[0], B[0], f), lerp(A[1], B[1], f), A[2] + angDiff(A[2], B[2]) * f, dt, c.pv);
  }
  halt(how) { if (this.state !== 'run') return; const { g } = this; this.state = 'stop'; this.how = how; this.side = (Math.random() < 0.5 ? -1 : 1) * rand(0.7, 1.15); g.sound.play('skid', g.near(this.point.p, 160), this.point.p); }
  get at() { return this.car ? c3.set(this.car.x, 1, this.car.z) : null; }
  get point() { return { p: new THREE.Vector3(this.car.x, 3, this.car.z), name: this.title }; }
  step(dt) {
    const { g, car } = this, P = g.player; this.t += dt; if ((this.wail = (this.wail ?? 0) - dt) <= 0) { this.wail = 3.4; g.sound.siren?.(0.3 * g.near(this.at, 260), this.at); }
    if (this.over) return; const d = Math.hypot(P.pos.x - car.x, P.pos.z - car.z);
    if (car.held) { car.puppet = null; this.held = true; this.catch_('You picked the whole car up'); return; }
    if (this.state === 'run') { const f = (P.pos.x - car.x) * Math.sin(this.yaw) + (P.pos.z - car.z) * Math.cos(this.yaw), s = Math.abs((P.pos.x - car.x) * Math.cos(this.yaw) - (P.pos.z - car.z) * Math.sin(this.yaw)); if (P.altitude < 2.6 && f > 0 && f < 26 && s < 5) this.halt('They would not run you over'); else if (car.struck > 12) this.halt('Tyres gone'); if (this.t > 80) { g.hud.toast('The getaway car got away'); return this.lost('The robbers slipped away'); } }
    else if (this.v < 0.3) { this.state = 'done'; this.yaw += this.spin; this.spin = 0; this.catch_(this.how); }
    if (this.v > 8 && this.state === 'stop' && dt > 0) { a.set(car.x, 0.2, car.z); g.fx.dust(a, 2); } this.d = d;
  }
  catch_(text) { const { car } = this, r = this.yaw + this.spin; for (const s of [-1, 1]) { const p = this.held ? null : this.person(car.x + Math.cos(r) * s * 1.9, 0, car.z - Math.sin(r) * s * 1.9, 'cower'); if (p) { p.yaw = r + Math.PI / 2 + s; p.y = this.g.world.span?.(p.x, p.z) ?? 0; } } this.won(text); }
  draw(dt, t) { const on = Math.floor(t * 5) % 2; this.cops?.forEach((c, k) => { const o = this.bars[k], p = c.body.translation(), r = c.body.rotation(); o.quaternion.set(r.x, r.y, r.z, r.w); o.position.set(p.x, p.y, p.z).add(b.set(0, c.hh + 0.1, -0.15).applyQuaternion(o.quaternion)); o.l.material.color.setRGB(on ? 7 : 0.25, 0.06, 0.04); o.r.material.color.setRGB(0.04, 0.14, on ? 0.25 : 8); }); }
  tidy() { const T = this.g.world.traffic; for (const c of [this.car, ...(this.cops ?? [])]) if (c && T?.list.includes(c)) { c.puppet = null; c.at = c.pv = undefined; c.struck = 0; c.m.setColorAt(c.i, c.color); c.m.instanceColor.needsUpdate = true; if (c.drive && !c.held) { c.route = c.drive; c.drive = null; c.m.man[c.i] = 0; c.away = 0; c.body.setBodyType(0, true); } } this.car = this.cops = null; }
}

/** A window cleaner hangs from a broken cradle high on a tower. Take him off it, or catch him on the way down. */
class Falling extends Call {
  id = 'fall'; title = 'Broken cradle'; tip = 'Take him off, or catch him when he falls'; pay = 300;
  build() { if (this.box) return; const steel = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.5, metalness: 0.4 }), o = (this.box = new THREE.Group()), add = (w, h, d, x, y, z, m = steel) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); e.castShadow = true; o.add(e); }; add(4.4, 0.1, 0.9, 0, 0, 0, new THREE.MeshStandardMaterial({ color: 0x80868c, roughness: 0.6, metalness: 0.6 })); for (const z of [-0.42, 0.42]) for (const y of [0.55, 1.05]) add(4.4, 0.05, 0.05, 0, y, z); for (const x of [-2.18, 0, 2.18]) for (const z of [-0.42, 0.42]) add(0.05, 1.1, 0.05, x, 0.55, z); this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x1a1c1f })); this.root.add(o, this.rope); }
  start() {
    const { g } = this, W = g.world, F = g.physics, P = g.player.pos; if (!this.crew || !crowd.ready) return false; const L = W.buildings.filter((o) => !o.ghost && !o.round && !o.plain && o.y === 0 && o.sy > 42 && o.sy < 150 && Math.min(o.sx, o.sz) > 12 && Math.hypot(o.x - P.x, o.z - P.z) > 55 && Math.hypot(o.x - P.x, o.z - P.z) < 240).sort(() => Math.random() - 0.5);
    for (const o of L.slice(0, 14)) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5)) { const X = o.x + x * (o.sx / 2 + 1), Z = o.z + z * (o.sz / 2 + 1), y = o.sy * rand(0.62, 0.8), hit = F.cast({ x: X + x * 1.2, y, z: Z + z * 1.2 }, DOWN, y); if (F.cast({ x: X + x * 9, y, z: Z + z * 9 }, { x: -x, y: 0, z: -z }, 14) > 12 || y - hit > 3 || !F.clear({ x: X + x * 2, y, z: Z + z * 2 }, { x: X + x * 24, y, z: Z + z * 24 })) continue; this.build(); this.n = [x, z]; this.p = new THREE.Vector3(X, y, Z); this.top = o.sy; const m = this.person(X, y + 0.05, Z, 'cower'); if (!m) return false; this.m = m; m.yaw = Math.atan2(x, z); this.vel = new THREE.Vector3(); this.state = 'hang'; this.t = 0; this.tilt = 0; this.wait = null; this.root.visible = true; return true; }
    return false;
  }
  get at() { return c3.set(this.m?.x ?? this.p.x, (this.m?.y ?? this.p.y) + 1, this.m?.z ?? this.p.z); }
  get point() { return this.state === 'arms' ? null : { p: this.at.clone().setY(this.at.y + 1.2), name: this.state === 'fall' ? 'Falling' : this.title }; }
  close() { return this.state === 'hang' && this.at.distanceTo(this.g.player.pos) < 4.4; }
  get hint() { return this.over ? '' : this.state === 'arms' ? 'Land gently and set him down' : this.close() ? `${this.g.input.label('KeyG')}  Take him in your arms` : ''; }
  use() { if (this.over || !this.close()) return false; this.take(); return true; }
  take(caught) { const { g } = this; this.state = 'arms'; this.caught = caught; this.m.want = 'cower'; this.pose('hug'); g.sound.play(caught ? 'catch' : 'grab', 0.8); g.input.rumble(0.4, 160); if (caught) { g.slow(0.35); g.hud.toast('Got him', true); } }
  step(dt) {
    const { g, m } = this, P = g.player; this.t += dt; if (this.over) return; const d = this.at.distanceTo(P.pos);
    if (this.state === 'hang') { if (this.wait === null && d < 190) { this.wait = 13; g.sound.play('screech', 0.5 * g.near(this.p, 200), this.p); } const left = this.wait ?? 13; this.tilt += ((this.wait === null ? 0.12 : 0.18 + 0.5 * (1 - left / 13)) - this.tilt) * ease(1.6, dt); m.y = this.p.y + 0.05 - Math.sin(this.tilt) * 0.9; if (this.wait !== null && (this.wait -= dt) <= 0) { this.state = 'fall'; this.vel.set(this.n[0] * 2.6, 3, this.n[1] * 2.6); m.want = 'run'; g.sound.play('stone', g.near(this.p, 220), this.p); if (d < 220) g.hud.say('He is falling', 'Catch him', true); } }
    else if (this.state === 'fall') { this.vel.y = Math.max(-26, this.vel.y - 11 * dt); m.x += this.vel.x * dt; m.y += this.vel.y * dt; m.z += this.vel.z * dt; m.yaw += dt * 2; if (d < 3.6 && P.dead <= 0) { P.vel.y = Math.min(P.vel.y, this.vel.y * 0.6); return this.take(true); } const h = g.physics.height(m.x, m.z); if (m.y < h + 0.5) { m.y = h; m.want = 'cower'; g.fx.dust(a.set(m.x, h + 0.3, m.z), 18); g.sound.play('pop', g.near(this.p, 180), a); this.lost('An awning broke his fall. He will be all right'); } }
    else if (this.state === 'arms') { if (P.dead > 0) { this.free(); m.y = g.physics.height(m.x, m.z); return this.lost('He got away with a fright'); } this.pose('hug'); const low = P.altitude < 1.9; if (low && P.vel.length() < 9 && this.t > 0.5) { this.free(); const f = P.facing; m.x = P.pos.x + Math.sin(f) * 1.5; m.z = P.pos.z + Math.cos(f) * 1.5; m.y = g.physics.height(m.x, m.z); m.yaw = f + Math.PI; m.want = 'cheer'; this.state = 'safe'; g.goals.bump('rescued'); this.won(this.caught ? 'Caught in mid air' : 'Safe on the ground'); } }
  }
  draw(dt, t) {
    const { p, n } = this; this.box.position.copy(p); this.box.rotation.set(0, Math.atan2(n[0], n[1]), 0); this.box.rotateZ(this.tilt + Math.sin(t * 1.3) * 0.02); this.box.visible = true; b.set(2.1, 1.1, 0).applyQuaternion(this.box.quaternion).add(p); this.rope.position.copy(b); this.rope.scale.y = Math.max(1, this.top - b.y);
    if (this.state === 'arms') { const P = this.g.player, f = P.facing; this.m.x = P.rpos.x + Math.sin(f) * 0.44; this.m.z = P.rpos.z + Math.cos(f) * 0.44; this.m.y = P.rpos.y - 0.72; this.m.yaw = f + Math.PI; }
  }
}

/** A van or a bus stands in flames with people in it. Rip the door off, then blow the fire out by flying past at speed. */
class Blaze extends Call {
  id = 'blaze'; title = 'Burning car'; tip = 'Rip the door off, then blow the fire out by flying past fast'; pay = 280;
  start() {
    const { g } = this, T = g.world.traffic, P = g.player.pos, L = (T?.list ?? []).filter((c) => !c.drive && !c.held && !c.boomed && !c.thrown && !c.puppet && Math.hypot(c.x - P.x, c.z - P.z) > 45 && Math.hypot(c.x - P.x, c.z - P.z) < 210 && c.body.translation().y < 2).sort((x, y) => (y.kind === 'bus') * 2 + (y.kind === 'van') - (x.kind === 'bus') * 2 - (x.kind === 'van') + rand(-1, 1)); const c = L[0]; if (!c || !this.crew || !crowd.ready) return false;
    this.f ??= new Flames(this.root, 26); this.c = c; this.k = 0.55; this.kind = { bus: 'bus', van: 'van' }[c.kind] ?? 'car'; this.title = `Burning ${this.kind}`; this.t = 0; this.pass = 0; this.state = 'in'; this.door ??= new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.95), new THREE.MeshStandardMaterial({ color: 0x7a7f85, roughness: 0.4, metalness: 0.7 })); this.door.visible = false; this.root.add(this.door); this.dv = new THREE.Vector3(); this.n = c.kind === 'bus' ? 3 : 2; c.puppet = () => {}; this.root.visible = true; return true;
  }
  get at() { return this.c ? c3.set(this.c.x, 1, this.c.z) : null; }
  get point() { return { p: new THREE.Vector3(this.c.x, 4, this.c.z), name: this.title }; }
  close() { return this.state === 'in' && this.at.distanceTo(this.g.player.pos) < 4.6 + (this.kind === 'bus' ? 3 : 0); }
  get hint() { return this.over ? '' : this.close() ? `${this.g.input.label('KeyG')}  Rip the door off` : this.state === 'out' ? 'Fly past fast to blow the fire out' : ''; }
  use() {
    if (this.over || !this.close()) return false; const { g, c } = this, P = g.player, r = c.body.rotation(), side = b.set(1, 0, 0).applyQuaternion(q2.set(r.x, r.y, r.z, r.w)); if (side.dot(a.copy(P.pos).sub(this.at)) < 0) side.negate(); this.state = 'out'; P.suit.act = { name: 'palms', t: 0, d: 0.6 }; g.sound.play('scrap', 1, this.at); g.sound.play('grab', 1); g.input.rumble(0.6, 180); this.door.visible = true; this.door.position.set(c.x, 1, c.z).addScaledVector(side, 1); this.dv.copy(side).multiplyScalar(9).setY(6);
    for (let i = 0; i < this.n; i++) { const m = this.person(c.x + side.x * (1.6 + i * 0.5) + side.z * (i - 1) * 0.9, 0, c.z + side.z * (1.6 + i * 0.5) - side.x * (i - 1) * 0.9, 'run'); if (!m) break; m.y = g.world.span?.(m.x, m.z) ?? 0; m.yaw = Math.atan2(side.x, side.z) + (i - 1) * 0.4; m.go = 2.2 + i * 0.3; } g.goals.bump('rescued'); g.hud.toast(`${this.folk.length} people are out`, true); return true;
  }
  step(dt) {
    const { g, c } = this, P = g.player; this.t += dt; for (const m of this.folk) if (m.go > 0) { m.go -= dt; m.x += Math.sin(m.yaw) * 4.4 * dt; m.z += Math.cos(m.yaw) * 4.4 * dt; if (m.go <= 0) { m.want = this.over ? 'cheer' : 'idle'; m.yaw += Math.PI; } }
    if (this.door.visible) { this.dv.y -= 14 * dt; this.door.position.addScaledVector(this.dv, dt); this.door.rotation.x += dt * 7; if (this.door.position.y < 0.1) { this.door.position.y = 0.1; this.dv.set(0, 0, 0); this.door.rotation.set(0, this.door.rotation.y, Math.PI / 2); } } if (this.over) { this.k = Math.max(0, this.k - dt * 0.5); return; }
    if ((this.cry = (this.cry ?? 0) - dt) <= 0) { this.cry = 3; this.crew?.alarm(this.at, 17); }
    this.k = Math.min(1, this.k + dt * 0.008); this.pass -= dt; const d = this.at.distanceTo(P.pos), v = P.vel.length(), slam = P.slam && d < 14;
    if (this.pass <= 0 && ((v > 30 && d < 10) || slam)) { this.pass = 0.9; this.k -= 0.42; g.fx.ring(this.at, 9, 0xffffff, UP, 0.4); g.sound.play('whoosh', 1, this.at); for (let i = 0; i < 14; i++) g.fx.puffs.emit(b.copy(this.at).add(a.set(rand(-1.5, 1.5), rand(0, 1.5), rand(-1.5, 1.5))), P.vel.x * 0.12 + rand(-2, 2), rand(1, 5), P.vel.z * 0.12 + rand(-2, 2), { size: 0.7, to: rand(2.4, 4), life: rand(1.2, 2.2), a: 0.5, color: [0.5, 0.49, 0.48], lift: 1.2, floor: -1e4 }); if (this.k <= 0.1) { this.k = 0; if (this.state === 'in') { this.state = 'none'; for (let i = 0; i < 2; i++) { const m = this.person(c.x + 1.8 + i, 0, c.z + 1.8 * (i ? 1 : -1), 'cheer'); if (m) m.y = g.world.span?.(m.x, m.z) ?? 0; } } return this.won('The fire is out'); } g.hud.toast('Blown back. Once more'); }
    if (d < 2.6 && (this.burn = (this.burn ?? 0) - dt) <= 0) { this.burn = 0.6; P.damage(70, this.at); }
    if (this.t > 75) { c.puppet = null; g.world.traffic.hurt(c, 99); if (this.state === 'in') return this.lost('A passer-by pulled them out in time'); return this.won('Everyone got out'); }
  }
  draw(dt, t) {
    const { c, f, k } = this, r = c.body.rotation(), p = c.body.translation(), long = this.kind === 'bus' ? 4 : 1.7; q2.set(r.x, r.y, r.z, r.w); f.begin(); if (k > 0.03) for (let i = 0; i < 16; i++) { const u = ((i * 0.618) % 1) * 2 - 1, s = Math.sin(t * 5 + i * 1.9); a.set(Math.sin(i * 7.1) * 0.7, c.hh * 0.6 + ((i * 0.37) % 1) * 1.1, u * long).applyQuaternion(q2).add(p); f.add(a, (1.1 + 0.35 * s) * (0.5 + k), s * 0.5, 2.6 + 2 * k, 0, clamp(k * 1.5 - 0.1 * (i % 5))); } f.end();
    const { fx } = this.g; if (dt > 0 && k > 0.05 && this.g.near(this.at, 420) > 0 && (this.sm = (this.sm ?? 0) - dt) <= 0) { this.sm = 0.09 / (0.4 + k); const s = rand(0.05, 0.1); fx.puffs.emit(a.set(p.x + rand(-1, 1), p.y + 2.2, p.z + rand(-1, 1)), rand(-0.5, 0.5), rand(4, 7), rand(-0.5, 0.5), { size: 0.9, to: rand(3, 6), life: rand(4, 7), a: 0.45, color: [s, s, s], hot: 0.4 * k, lift: 1.3, floor: -1e4 }); }
  }
  tidy() { if (this.c?.puppet) this.c.puppet = null; this.c = null; this.f?.begin(); this.f?.end(); }
}

/** A car has gone through the rail of a river bridge and tips over the edge. Take hold and pull it back. */
class Edge extends Call {
  id = 'edge'; title = 'Car on the edge'; tip = 'Take hold of it with G and pull it back'; pay = 320; worlds = ['prime'];
  start() {
    const { g } = this, T = g.world.traffic, P = g.player.pos, S = g.world.span; if (!S || !this.crew || !crowd.ready) return false; const L = []; for (let j = 1; j < N; j++) if (j !== MID) for (const s of [1, -1]) { const z = line(j), d = Math.hypot(215 - P.x, z - P.z); if (d > 50 && d < 420 && S(215, z) > -0.5 && S(215, z + s * 16) < -4) L.push([d, z, s]); } if (!L.length) return false; L.sort((x, y) => x[0] - y[0] + rand(-60, 60)); const [, z, s] = L[0], c = T.list.filter((o) => (o.kind === 'sedan' || o.kind === 'suv') && !o.held && !o.puppet && !o.boomed && !(Math.hypot(o.x - P.x, o.z - P.z) < 150) && Math.hypot(o.x - 215, o.z - z) > 40)[0]; if (!c) return false;
    let e = 5; while (e < 14 && S(215, z + s * e) > -0.5) e += 0.25; this.c = c; this.s = s; this.x = 215 + rand(-9, 9); this.z0 = z + s * (e - 0.4); this.z1 = z + s * (e - 6.2); this.k = 0; this.t = 0; this.wait = null; this.state = 'hang'; if (!c.drive) { this.was = c.slot; } c.puppet = (o, dt) => this.place(o, dt); c.body.setBodyType(2, true); this.root.visible = true; return true;
  }
  place(c, dt) { const k = this.k * this.k * (3 - 2 * this.k), z = lerp(this.z0, this.z1, k), tip = (1 - k) * (0.2 + 0.05 * Math.sin(this.t * 2.2) + 0.1 * clamp(this.t / 40)), h = c.hh - 0.02 - KERB + (1 - k) * 0.42; c.x = this.x; c.z = z; c.yaw = this.s > 0 ? 0 : Math.PI; c.body.setNextKinematicTranslation(a.set(this.x, h, z)); c.body.setNextKinematicRotation(q.setFromAxisAngle(UP, c.yaw).multiply(q2.setFromAxisAngle(b.set(1, 0, 0), tip))); if (dt < 0) c.body.setTranslation(a, true); }
  get at() { return this.c ? c3.set(this.x, 1, this.c.z) : null; }
  get point() { return { p: new THREE.Vector3(this.x, 3.6, this.c.z), name: this.title }; }
  grip() { return a.set(this.x, 0.97, this.c.z - this.s * (this.c.hl + 0.55)); }
  close() { return this.state === 'hang' && this.grip().distanceTo(this.g.player.pos) < 3.4; }
  get hint() { return this.over ? '' : this.state === 'pull' ? `Hold ${this.g.input.label('KeyS')} to pull` : this.close() ? `${this.g.input.label('KeyG')}  Take hold` : ''; }
  use() { if (this.over || !this.close()) return false; this.state = 'pull'; this.took = true; const P = this.g.player; P.hold = true; P.vel.set(0, 0, 0); this.pose('cradle'); this.g.sound.play('grab', 1); this.g.sound.play('servo', 0.8); return true; }
  step(dt) {
    const { g, c } = this, P = g.player; this.t += dt; if (this.over) return; if (this.wait === null && this.at.distanceTo(P.pos) < 170) { this.wait = 45; g.sound.play('screech', 0.6 * g.near(this.at, 200), this.at); }
    if (this.state === 'pull') {
      this.pose('cradle'); const on = g.input.keys.has('KeyS'), was = this.k; this.k = clamp(this.k + (on ? dt / 3 : -dt / 14)); if (on && (this.n = (this.n ?? 0) - dt) <= 0) { this.n = 0.5; g.sound.play('scrap', 0.35, this.at); g.fx.sparks(b.set(this.x, 0.3, c.z + this.s), 8, 0xffc070, 5, 0.06); g.input.rumble(0.3, 120); } const G = this.grip(); P.pos.set(G.x, Math.max(G.y, (g.world.span?.(G.x, G.z) ?? 0) + 0.97), G.z); P.char.teleport(P.pos); P.vel.set(0, 0, 0); P.mode = 'ground'; P.grounded = true; P.facing = this.s > 0 ? 0 : Math.PI; if (was < 0.5 && this.k >= 0.5) g.hud.toast('It is coming', true);
      if (this.k >= 1) { this.free(); this.state = 'safe'; const m = this.person(this.x + 1.9, 0, c.z, 'cheer'); if (m) { m.y = g.world.span?.(m.x, m.z) ?? 0; m.yaw = Math.PI / 2; } g.goals.bump('rescued'); this.won('Pulled back onto the road'); } return;
    }
    if (this.wait !== null && (this.wait -= dt) <= 0) { c.puppet = null; c.route = c.drive ?? {}; c.drive = null; c.away = 0; c.m.man[c.i] = 0; c.body.setBodyType(0, true); c.body.setLinvel({ x: 0, y: -1, z: this.s * 3 }, true); g.sound.play('splash', g.near(this.at, 200), this.at); this.lost('The car went into the river. The driver swam ashore'); }
  }
  tidy() { const { c } = this; if (c?.puppet) { c.puppet = null; c.route = c.drive ?? {}; c.drive = null; c.away = 0; c.m.man[c.i] = 0; c.body.setBodyType(0, true); } this.c = null; }
}

export class Calls {
  constructor(game) { this.g = game; this.root = new THREE.Group(); game.scene.add(this.root); this.all = [Getaway, Falling, Blaze, Edge].map((K) => new K(this)); this.now = null; this.t = 22; this.last = ''; this.old = []; this.el = document.createElement('div'); this.el.id = 'news'; this.el.innerHTML = '<b></b><span></span>'; document.getElementById('hud').append(this.el); }
  /** The living cities only: cars, people, streets. */
  get here() { const W = this.g.world; return !!DISTRICTS[W.id] && !!W.traffic && !!W.people; }
  get names() { return DISTRICTS[this.g.world.id]?.names ?? []; }
  district(p = this.g.player.pos) { const D = DISTRICTS[this.g.world.id]; return D ? D.names[D.at(p.x, p.z)] : null; }
  helped(name, id = this.g.world.id) { return this.g.save.trust?.[`${id}:${name}`] ?? 0; }
  trust(p) { const d = this.district(p); return d ? level(this.helped(d)) : 0; }
  get busy() { const { g } = this; return g.story.active || g.modes.active || g.goals.run || g.goals.lesson || g.events.active || g.director.state === 'fight' || g.director.state === 'warn' || g.player.dead > 0; }
  start(id) { const l = this.all.filter((k) => (id ? k.id === id : k.id !== this.last) && (!k.worlds || k.worlds.includes(this.g.world.id)) && !this.old.includes(k)).sort(() => Math.random() - 0.5); for (const k of l) { k.over = false; k.clear(); if (!k.start()) { k.clear(); continue; } this.now = k; this.last = k.id; this.away = 0; const { g } = this; g.sound.play('call', 0.7); g.hud.subtitle(`${k.title} in ${this.district(k.at)}. ${k.tip}.`, 'Control'); g.tip('call', 'Somebody needs help', 'Fly to the amber marker, or fly on. It is up to you'); return true; } return false; }
  step(dt) {
    const { g } = this; for (let i = this.old.length - 1; i >= 0; i--) { const k = this.old[i]; k.step(dt); if ((k.left -= dt) <= 0 && (!k.at || k.at.distanceTo(g.player.pos) > 90 || k.left < -25)) { k.clear(); this.old.splice(i, 1); } }
    const k = this.now; if (k) { k.step(dt); if (this.now !== k) return; if (g.story.active || g.modes.active) return this.end(); const d = k.at.distanceTo(g.player.pos); this.away = d > 480 ? this.away + dt : 0; if (this.away > 9) this.end(); return; }
    if (!this.here || this.busy || g.save.opt.calls === 'off' || g.world.base?.onDeck(g.player.pos)) return; if ((this.t -= dt) > 0) return; this.t = this.start() ? 0 : 6;
  }
  end() { this.now?.clear(); this.now = null; this.t = this.gap(); }
  gap() { return this.g.save.opt.calls === 'some' ? rand(90, 160) : rand(24, 48); }
  clear() { this.now?.clear(); for (const k of this.old) k.clear(); this.old = []; this.now = null; this.t = 20; }
  done(k, won, text) {
    const { g } = this, d = this.district(k.at), s = g.save; this.old.push(k); this.now = null; this.t = this.gap(); if (!won) { g.hud.toast(text); return; } const key = `${g.world.id}:${d}`, was = level(this.helped(d)); s.trust ??= {}; s.trust[key] = (s.trust[key] ?? 0) + 1; const l = level(s.trust[key]), pay = Math.round((k.pay * g.world.def.threat * (was > 0 ? 1.15 : 1) * g.sign.pay) / 10) * 10; s.credits += pay; g.goals.bump('calls'); g.sound.play('win'); g.voice.say('done'); g.hud.cash(); g.hud.banner(text, `${d} trusts you more`, pay); g.world.people?.cheer(k.at, 70);
    if (l > was) { g.hud.banner(d, TRUST[l][1]); if (l === 3) s.gift = (s.gift ?? 0) + 1; } store(s); const [A, B] = SAY[k.id]; this.news(A.replace('{d}', d).replace('{k}', k.kind ?? 'car'), B);
  }
  /** The city talks about it. */
  news(a, b = '') { const n = { prime: 'Meridian News', neon: 'Umbra Late' }[this.g.world.id]; if (!n) return; const e = this.el; e.children[0].textContent = n; e.children[1].textContent = b ? `${a}. ${b}.` : a; e.className = ''; void e.offsetWidth; e.className = 'on'; clearTimeout(this.newsT); this.newsT = setTimeout(() => (e.className = ''), 9000); }
  get hint() { return this.now?.hint ?? ''; }
  use() { return this.now?.use() ?? false; }
  get marker() { return this.now && !this.busy ? this.now.point : null; }
  render(dt, t) { for (const k of this.old) k.draw(dt, t); this.now?.draw(dt, t); }
}
