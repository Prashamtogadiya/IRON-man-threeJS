import * as THREE from 'three';
import { CITY } from '../../config.js';
import { foe, has, need } from '../../core/depot.js';
import { dartRig } from '../../enemies/fleet/model.js';
import { platingMaterial } from '../../world/plating.js';
import { far } from '../../world/sunshadow.js';
import { Mission, clamp, ease, lerp, rand } from './kit.js';
// Three missions that are won by flying: a race, a chase under the bridges, and a dogfight.
const { N, PITCH, HALF } = CITY, MID = N / 2, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), S = new THREE.Vector3(), line = (i) => -HALF + i * PITCH, RIVER = 215;
/** A smooth closed or open line through the streets. Points lie on street crossings and in the middle of streets, so the line keeps to open air; where it does not, it goes higher. */
export function course(g, pts, closed = false) {
  const F = g.physics, P = pts.map((p) => p.clone()); for (let n = 0; n < 7; n++) { const L = new THREE.CatmullRomCurve3(P, closed, 'centripetal'); let bad = false; for (let i = 0; i < P.length; i++) { const seg = closed ? P.length : P.length - 1; if (i >= seg) break; for (let k = 0; k < 6; k++) { L.getPoint((i + k / 6) / seg, a); L.getPoint((i + (k + 1) / 6) / seg, b); c.copy(b).sub(a); const l = c.length(); if (F.castBall(a, c.multiplyScalar(1 / l), l) < l - 0.05 || a.y < F.height(a.x, a.z) + 2.4) { bad = true; for (const j of [i, (i + 1) % P.length]) if (!P[j].low) P[j].y += 7; break; } } } if (!bad) return L; } return new THREE.CatmullRomCurve3(P, closed, 'centripetal');
}
/** A walk from crossing to crossing: never back, never through the park. low, high: how high it flies. */
export function streets(g, from, n, low, high) {
  let i = clamp(Math.round((from.x + HALF) / PITCH), 1, N - 1), j = clamp(Math.round((from.z + HALF) / PITCH), 1, N - 1), d = null; if (i === MID && j === MID) i++; const P = [new THREE.Vector3(line(i), rand(low, high), line(j))];
  while (P.length < n * 2) { const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => !(d && x === -d[0] && z === -d[1]) && i + x >= 1 && i + x < N && j + z >= 1 && j + z < N && (x ? j !== MID : i !== MID)), e = o.filter((k) => !d || k[0] !== d[0] || k[1] !== d[1]), k = (Math.random() < 0.6 && e.length ? e : o)[Math.floor(Math.random() * (Math.random() < 0.6 && e.length ? e : o).length)] ?? o[0]; if (!k) break; const y0 = P.at(-1).y, y1 = rand(low, high); P.push(new THREE.Vector3(line(i) + k[0] * PITCH * 0.5, (y0 + y1) / 2, line(j) + k[1] * PITCH * 0.5)); i += k[0]; j += k[1]; d = k; P.push(new THREE.Vector3(line(i), y1, line(j))); } return P;
}
const low = (x, y, z) => Object.assign(new THREE.Vector3(x, y, z), { low: true });
/** Down the river and under its bridges, from one crossing to another. */
const river = (z0, z1) => { const P = [], n = Math.round(Math.abs(z1 - z0) / 43), s = Math.sign(z1 - z0); for (let i = 0; i <= n; i++) P.push(low(RIVER + Math.sin(i * 1.7) * 4, -5.2, z0 + s * i * 43)); return P; };
/** A small racing craft: the frame of a fighter in bright paint. */
const craft = (color, size) => { const R = dartRig(), o = R.root, m = platingMaterial(!far.fast, { hull: color, trim: 0xf2efe6, glow: 0xffb060, rust: 0, dirt: 0.35, key: 'race' }); R.dispose(); o.scale.setScalar(size); o.traverse((k) => { if (k.isMesh) { k.material = m; k.castShadow = true; k.frustumCulled = false; } }); return o; };

/** Three rivals and two laps through the streets, under the river bridges and round the tower. */
export class SkyRace extends Mission {
  id = 'race'; title = 'City race'; about = 'Fly through every gate before the other racers do.'; intro = 'Three racers are waiting at the first gate'; worlds = ['prime', 'neon']; pay = 460; limit = 200; range = 900; weight = 0; /* only from the menu: it begins at its own starting line */ mood = 'tense'; keep = 7;
  build() { if (this.gates) return; this.gates = new THREE.InstancedMesh(new THREE.TorusGeometry(6.4, 0.24, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }), 32); this.gates.frustumCulled = false; this.gates.setColorAt(0, new THREE.Color(1, 1, 1)); this.root.add(this.gates); this.cars = [['Kestrel', 0xe0a92e], ['Juno-4', 0x3fb7c9], ['Red Finch', 0xc4312a]].map(([name, col]) => { const o = craft(col, 0.72); this.root.add(o); return { name, o, col, p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1) }; }); }
  setup() {
    const { g } = this, P = g.player.pos; if (g.world.wild) return false; this.build(); let pts; if (g.world.id === 'prime') { const s = Math.random() < 0.5; pts = [new THREE.Vector3(129, 26, line(MID + 1)), new THREE.Vector3(172, 14, line(MID + 1)), low(RIVER, 5.5, line(MID + 1) - 20), ...river(line(MID + 1) - 62, line(1) + 30), new THREE.Vector3(RIVER - 6, 14, line(1) - 14), new THREE.Vector3(172, 26, line(1)), ...[4, 3, 2].map((k) => new THREE.Vector3(line(k + 4) - 20, 30, line(1))), new THREE.Vector3(line(6), 40, line(2) + 30), new THREE.Vector3(line(6) + 4, 74, line(4)), new THREE.Vector3(44, 60, line(5) + 20), new THREE.Vector3(line(7), 36, line(6) - 18)]; if (s) pts.reverse(); } else pts = streets(g, P, 17, 14, 46);
    const loop = g.world.id === 'prime'; this.laps = loop ? 2 : 1; this.path = course(g, pts, loop); this.path.arcLengthDivisions = 500; this.path.updateArcLengths(); this.lap = this.path.getLength(); this.len = this.lap * this.laps; if (this.len < 700) return false; this.n = clamp(Math.round(this.len / 92), 10, 32); this.spot = Array.from({ length: this.n }, (_, i) => { const u = Math.min(1, (i + 0.35) / (this.n - 0.3)) * this.len; return { p: this.pt(u, new THREE.Vector3()), d: this.tg(u, new THREE.Vector3()), u }; });
    this.i = 0; this.go = 3.6; this.beep = 4; this.t = 0; const s0 = this.pt(0, new THREE.Vector3()), d0 = this.tg(0, new THREE.Vector3()); this.cars.forEach((k, i) => { k.s = 2 + i * 5; k.v = 0; k.off = (i - 1) * 4.2; k.wob = rand(6); k.best = 47 + i * 1.6 + this.level * 1.1; k.done = 0; k.o.visible = true; });
    b.copy(s0).addScaledVector(d0, -6); b.y = Math.max(b.y, g.physics.height(b.x, b.z) + 3); const H = g.player; H.pos.copy(b); H.prev.copy(b); H.char.teleport(b); H.vel.set(0, 0, 0); H.mode = 'hover'; H.grounded = false; H.throttle = 0; H.yaw = Math.atan2(-d0.x, -d0.z); H.pitch = clamp(Math.asin(d0.y), -0.6, 0.6); H.pilot.reset(); g.blendFrom(0.7); this.line = 'Get ready'; this.note = 'Fly through every gate'; this.at = null; this.place = 1; return true;
  }
  /** Place and direction after so many metres. */
  pt(s, out) { return this.path.getPointAt(this.laps > 1 ? (s / this.lap) % 1 : clamp(s / this.lap), out); }
  tg(s, out) { return this.path.getTangentAt(this.laps > 1 ? (s / this.lap) % 1 : clamp(s / this.lap), out); }
  /** How far along the course somebody is. */
  mine() { const G = this.spot[this.i]; return G ? G.u - this.g.player.pos.distanceTo(G.p) : this.len + 99; }
  tick(dt) {
    const { g } = this, P = g.player; if (this.go > 0) { this.go -= dt; const n = Math.ceil(this.go); if (n !== this.beep && n <= 3) { this.beep = n; g.sound.play(n ? 'tick' : 'horn', 1); g.hud.say(n > 0 ? String(n) : 'Go', ''); } P.vel.multiplyScalar(0.8); P.pos.copy(P.prev); P.char.teleport(P.pos); return; } this.t += dt; const me = this.mine();
    for (const k of this.cars) { if (k.done) { k.s = Math.min(this.len - 0.01, k.s + 20 * dt); continue; } const gap = k.s - me, want = k.best * clamp(1 - gap / 520, 0.8, 1.2); k.v += clamp(want - k.v, -30 * dt, 24 * dt); k.s += k.v * dt; if (k.s >= this.len) { k.s = this.len - 0.01; k.done = this.t; } }
    const G = this.spot[this.i], pr = a.copy(P.prev).sub(G.p).dot(G.d), nw = b.copy(P.pos).sub(G.p).dot(G.d); if ((pr * nw <= 0 && P.pos.distanceTo(G.p) < 7.6) || P.pos.distanceTo(G.p) < 3.5) { this.i++; g.sound.play('ring', 1, null, 0.9 + this.i * 0.02); g.fx.ring(G.p, 10, 0xffd58a, G.d, 0.4); P.energy = Math.min(P.st.energy, P.energy + 20); g.abilities.charge = Math.min(1, g.abilities.charge + 0.02); }
    this.place = 1 + this.cars.filter((k) => k.done || k.s > me).length; if (this.i >= this.n) return this.finish(); const N_ = this.spot[this.i]; this.point = { p: N_.p.clone(), name: `Gate ${this.i + 1} of ${this.n}` }; this.line = `${['', 'First', 'Second', 'Third', 'Last'][this.place]} place`; this.note = `Gate ${this.i + 1} of ${this.n}`; this.bars = [['Course', this.i / this.n, 'cool', `${this.t.toFixed(0)} s`]];
    if (this.cars.every((k) => k.done) && this.t - Math.max(...this.cars.map((k) => k.done)) > 14) this.done(false, 0, 'All the others are home', [`${this.i} of ${this.n} gates`]);
  }
  finish() { const m = this.place; this.point = null; this.done(m < 4, m === 1 ? 1 : m === 2 ? 0.7 : 0.3, ['', 'You won the race', 'Second place', 'Third place', 'Last place'][m], [`${this.t.toFixed(1)} seconds`, m > 1 ? 'The next one is yours' : `${(Math.min(...this.cars.map((k) => (this.len - k.s) / 50)) || 0).toFixed(1)} seconds ahead`]); }
  late() { this.done(false, 0, 'Out of time', [`${this.i} of ${this.n} gates`]); }
  draw(dt, t) {
    const C = new THREE.Color(); this.spot?.forEach((G, i) => { const on = !this.over && i >= this.i && i < this.i + 3, k = i === this.i ? 1 + 0.03 * Math.sin(t * 9) : 0.94; this.gates.setMatrixAt(i, M.compose(G.p, q.setFromUnitVectors(Z, G.d), S.setScalar(on ? k : 0))); this.gates.setColorAt(i, i === this.i ? C.setRGB(4.4, 2.6, 0.9) : C.setRGB(0.5, 0.8, 1)); }); this.gates.count = this.n ?? 0; this.gates.instanceMatrix.needsUpdate = true; this.gates.instanceColor.needsUpdate = true;
    for (const k of this.cars ?? []) { this.pt(k.s, k.p); this.tg(k.s, k.d); a.crossVectors(k.d, UP).normalize(); const w = k.off * 0.6 + Math.sin(t * 0.9 + k.wob) * 1.2; k.p.addScaledVector(a, w); k.p.y += Math.sin(t * 1.3 + k.wob) * 0.6; k.o.position.copy(k.p); this.tg(k.s + 14, b); const lean = clamp((b.x * k.d.z - b.z * k.d.x) * 14, -1.1, 1.1); k.o.quaternion.setFromUnitVectors(Z, k.d); q.setFromAxisAngle(Z, -lean); k.o.quaternion.multiply(q); if (dt > 0 && k.v > 5) for (const s of [-1, 1]) this.g.fx.hot.emit(c.set(s * 0.62, 0.05, -2.5).applyQuaternion(k.o.quaternion).add(k.p), -k.d.x * 6, -k.d.y * 6, -k.d.z * 6, 1, 0.55, 0.2, 0.2, 0.22, 0); }
  }
  tidy() { for (const k of this.cars ?? []) k.o.visible = false; if (this.gates) this.gates.count = 0; }
}

/** A smuggler races through the streets and under the bridges. Get close and tear an engine off; three times, and he is down. */
export class Smuggler extends Mission {
  id = 'chase'; title = 'Smuggler'; about = 'Chase a smuggler under the bridges and tear his engines off.'; intro = 'He flies low and he knows every street'; worlds = ['prime', 'neon']; pay = 520; limit = 170; range = 1e9; mood = 'fight'; keep = 9;
  build() { if (this.ship) return; this.ship = craft(0x8a2be2, 1); this.root.add(this.ship); this.mines = []; }
  /** From where he is now, on through the city. */
  plan(first) { const { g } = this, from = first ?? this.p; if (g.world.id === 'prime' && !this.wet && Math.abs(from.x - RIVER) < 260 && Math.abs(from.z) < 380) { this.wet = true; const down = from.z < 0, z0 = clamp(from.z + (down ? 40 : -40), line(2), line(10)), z1 = down ? line(10) : line(2); return course(g, [from.clone(), new THREE.Vector3(lerp(from.x, RIVER, 0.5), 22, line(Math.round((from.z + HALF) / PITCH))), low(RIVER, 6, z0), ...river(z0 + (down ? 42 : -42), z1), low(RIVER, 6, z1 + (down ? 34 : -34)), new THREE.Vector3(172, 20, down ? line(11) : line(1))]); } const S_ = streets(g, from, 6, 12, 40); if (from.distanceTo(S_[0]) > 6) S_.unshift(from.clone()); return course(g, S_); }
  setup() {
    const { g } = this, P = g.player; if (g.world.wild) return false; this.build(); this.wet = false; const d = P.forward(a).setY(0).normalize(), c0 = g.world.crossing(clamp(P.pos.x + d.x * 110, line(1), line(11)), clamp(P.pos.z + d.z * 110, line(1), line(11))), y = clamp(P.pos.y, 16, 46); this.p = new THREE.Vector3(c0.x, y, c0.z); if (Math.hypot(c0.x, c0.z) < 60) this.p.x += PITCH; this.d = new THREE.Vector3(0, 0, 1); this.path = this.plan(this.p.clone()); this.s = 0; this.len = this.path.getLength(); this.hp = 3; this.v = 34; this.stun = 0; this.mineT = 4; this.hot = 0; this.near = 0; this.down = 0; this.away_ = 0; this.ship.visible = true; this.at = this.p; this.line = 'Get close to him'; this.note = 'Boost, and cut the corners'; this.shot({ at: this.p.clone(), d: 2, R: 16, H: 6, turn: 0.8, sweep: 0.5, low: 0.2, fov: 46 }); return true;
  }
  get hint() { return !this.over && this.on && this.reach() ? `${this.key_('KeyG')}  Tear an engine off` : ''; }
  reach() { return this.stun <= 0 && this.p.distanceTo(this.g.player.pos) < 9.5; }
  use() { if (this.over || !this.on || !this.reach()) return false; const { g } = this, P = g.player; this.hp--; this.stun = 2.6; P.vel.copy(this.d).multiplyScalar(this.v * 0.8); P.suit.act = { name: 'palms', t: 0, d: 0.55 }; g.sound.play('grab', 1); g.sound.play('scrap', 1, this.p); g.sound.play('boom', 0.6, this.p); g.fx.explode(b.copy(this.p).addScaledVector(this.d, -2), 3, 0xb070ff); g.slow(0.3); g.input.rumble(0.8, 220); P.shake = Math.max(P.shake, 0.5); if (this.hp <= 0) this.fall_(); else { this.radio(this.hp === 2 ? 'One engine gone. He is still flying.' : 'One left. Stay on him!', 'Control', 0); g.hud.toast(`${this.hp} to go`, true); } return true; }
  fall_() { this.down = 0.01; this.point = null; this.vel = this.d.clone().multiplyScalar(this.v * 0.8).setY(4); this.g.hud.say('He is going down', ''); }
  tick(dt) {
    const { g } = this, P = g.player; if (this.down) { this.down += dt; this.vel.y -= 13 * dt; const sp = this.vel.length(), h = sp > 0 ? g.physics.castNormal(this.p, b.copy(this.vel).multiplyScalar(1 / sp), sp * dt + 1) : null; this.p.addScaledVector(this.vel, dt); g.fx.fireAt(this.p, 1.6); if (h || this.p.y < g.physics.height(this.p.x, this.p.z) + 0.8 || this.down > 6) { g.fx.explode(this.p, 5, 0xb070ff); g.sound.play('boom', g.near(this.p, 260), this.p); g.world.blast(this.p, 8, 7); this.ship.visible = false; this.done(true, clamp(1.15 - this.time / 120), 'The smuggler is down', [`${Math.round(this.time)} seconds`, `${3} engines torn off`]); } return; }
    const dist = this.p.distanceTo(P.pos); this.stun = Math.max(0, this.stun - dt); const want = this.stun > 0 ? 62 : clamp(62 - dist * 0.16, 36, 56) + this.level; this.v += clamp(want - this.v, -26 * dt, 30 * dt); this.s += this.v * dt; if (this.s >= this.len - 1) { this.path = this.plan(); this.len = this.path.getLength(); this.s = 0; } const u = clamp(this.s / this.len); this.path.getPointAt(u, this.p); this.path.getTangentAt(u, this.d);
    if (this.stun <= 0 && dist < 46 && (this.mineT -= dt) <= 0) { this.mineT = 3.2; this.mines.push({ p: this.p.clone().addScaledVector(this.d, -4), t: 0 }); g.sound.play('tick', 0.8, this.p); }
    for (let i = this.mines.length - 1; i >= 0; i--) { const m = this.mines[i]; m.t += dt; const near = m.p.distanceTo(P.pos); if (near < 4.6 || m.t > 5) { this.mines.splice(i, 1); g.fx.explode(m.p, 3, 0xb070ff); g.sound.play('pop', g.near(m.p, 120), m.p); if (near < 5.5) { P.damage(380, m.p, 9); } } }
    this.away_ = dist > 260 ? this.away_ + dt : 0; if (this.away_ > 9) return this.done(false, 0, 'You lost him'); this.point = { p: this.p, name: `Smuggler, ${3 - this.hp} of 3` }; this.line = this.reach() ? 'Now! Take hold of him' : dist < 60 ? 'Closer' : 'Do not lose him'; this.note = dist < 46 ? 'Look out for his mines' : 'Boost, and cut the corners'; this.bars = [['Distance', 1 - clamp(dist / 220), 'cool', `${Math.round(dist)} m`], ['Engines', this.hp / 3, 'hot', `${this.hp}`]];
  }
  late() { this.done(false, 0, 'He got away'); }
  get all() { return this.on && !this.over ? [this.p] : []; }
  draw(dt, t) {
    const { g } = this, k = this.ship; if (!k.visible) return; k.position.copy(this.p); if (this.down) { k.rotateZ(dt * 6); k.rotateX(dt * 2); return; } k.quaternion.slerp(q.setFromUnitVectors(Z, this.d), dt > 0 ? ease(9, dt) : 1); if (this.stun > 0) k.rotateZ(Math.sin(t * 22) * 0.12); if (dt > 0) { if (this.hp < 3 && Math.random() < 0.3 + 0.25 * (3 - this.hp)) g.fx.puffs.emit(c.copy(this.d).multiplyScalar(-3).add(this.p), rand(-1, 1), rand(0, 2), rand(-1, 1), { size: 0.5, to: rand(2, 3.4), life: rand(0.7, 1.5), a: 0.5, color: [0.1, 0.09, 0.1], lift: 0.8, floor: -1e4 }); for (const s of [-1, 1]) g.fx.hot.emit(c.set(s * 0.9, 0.08, -3.4).applyQuaternion(k.quaternion).add(this.p), -this.d.x * 8, -this.d.y * 8, -this.d.z * 8, 0.7, 0.35, 1, 0.3, 0.26, 0); for (const m of this.mines) g.fx.hot.emit(m.p, 0, 0, 0, 1, Math.sin(m.t * 18) > 0 ? 0.3 : 0.05, 0.9, 0.45, 0.07, 0); if (this.p.y < -2 && Math.random() < 0.7) this.spray(b.copy(this.p).setY(-9), 1.2); }
  }
  tidy() { if (this.ship) this.ship.visible = false; this.mines = []; }
}

/** Fighters over the city, wave after wave. Get behind them, or lead them into a wall. */
export class Dogfight extends Mission {
  id = 'ace'; title = 'Dogfight'; about = 'Shoot down three waves of fighters over the city.'; intro = 'Fighters without markings are coming in'; worlds = ['prime', 'neon', 'dune', 'xanthe', 'cryon', 'cinder']; pay = 560; limit = 210; range = 1e9; weight = 0.8; mood = 'fight'; keep = 6;
  setup() { if (!foe('dart').every(has)) { need(foe('dart')); return false; } const { g } = this; this.wave = 0; this.mineT = 0; this.foes = []; this.kills = 0; this.rest_ = 2.2; this.hp0 = 0; this.hull = 1; this.line = 'They are coming'; this.note = 'Climb, and keep your speed'; g.save.opt.clear && g.tip('ace', 'Dogfight', `Press ${g.input.label('KeyS')} twice to turn round in the air and shoot at whoever is behind you`); return true; }
  send() {
    const { g } = this, P = g.player, n = 1 + this.wave + (this.level > 2 ? 1 : 0), t = rand(6.28), base = Math.max(P.pos.y, g.physics.height(P.pos.x, P.pos.z) + 45) + 25; for (let i = 0; i < n; i++) { const x = P.pos.x + Math.cos(t) * 170 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 9 * Math.sin(t), z = P.pos.z + Math.sin(t) * 170 - (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 9 * Math.cos(t), e = g.enemies.add('dart', x, z, Math.max(base - g.physics.height(x, z), 40)); e.pos.y = base + i * 1.5; e.grow = 1; e.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); e.vel.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(44); g.enemies.center?.(e); this.foes.push(e); }
    g.hud.say(`Wave ${this.wave} of 3`, `${n} fighters`, true); g.sound.play('alert', 0.6); g.sound.play('flyby', 0.9);
  }
  tick(dt) {
    const { g } = this, P = g.player; this.hull = Math.min(this.hull, P.hp / P.st.hp); const l = this.foes.filter((e) => !e.dead && g.enemies.list.includes(e)); this.kills = this.foes.length - l.length;
    if (!l.length) { if (this.wave >= 3) return this.done(true, clamp(0.55 * clamp(1.25 - this.time / 150) + 0.45 * this.hull), 'The sky is clear', [`${this.foes.length} fighters down`, `${Math.round(this.time)} seconds`]); if ((this.rest_ -= dt) <= 0) { this.rest_ = 3; this.wave++; this.send(); } this.point = null; this.line = this.wave ? 'More of them are coming' : 'They are coming'; return; }
    const n = l.sort((x, y) => x.center.distanceToSquared(P.pos) - y.center.distanceToSquared(P.pos))[0]; this.point = { p: b.copy(n.center).setY(n.center.y + 2).clone(), name: `Fighter${l.length > 1 ? ` (${l.length})` : ''}` }; this.line = `Wave ${this.wave} of 3`; this.note = l.some((e) => e.state === 'tail' || e.state === 'run') ? 'One is behind you: turn hard round a tower' : 'Get behind them'; this.bars = [['Fighters', l.length / (1 + this.wave + (this.level > 2 ? 1 : 0)), 'hot', String(l.length)]];
  }
  get all() { return this.on && !this.over ? (this.foes ?? []).filter((e) => !e.dead).map((e) => e.center) : []; }
  late() { this.done(this.kills >= 3, 0.2, this.kills >= 3 ? 'The rest of them turned back' : 'They got through', [`${this.kills} fighters down`]); }
  tidy() { for (const e of this.foes ?? []) if (!e.dead) { e.dead = 1; e.hp = 0; } this.foes = []; }
}
