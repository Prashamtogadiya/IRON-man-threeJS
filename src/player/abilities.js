import * as THREE from 'three';
import { rand, clamp, angDiff } from '../core/util.js';
import { POWERS, HOT } from '../config.js';
import { Melee } from './melee.js';
import { MISSILES } from '../fx/missiles.js';
import { shimmer } from '../fx/haze.js';
import { Arsenal } from './arsenal.js';
const KINDS = Object.keys(MISSILES), V3 = new THREE.Vector3(), UP3 = new THREE.Vector3(0, 1, 0);

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Vector3(), DOWN = { x: 0, y: -1, z: 0 };
export const ABILITIES = [
  { id: 'pulse', key: 'LMB', code: 'M0', name: 'Pulse' }, { id: 'beam', key: 'RMB', code: 'M2', name: 'Nova beam' }, { id: 'missiles', key: 'Q', name: 'Missiles', cd: 6 },
  { id: 'slam', key: 'E', name: 'Slam', cd: 6 }, { id: 'strike', key: 'V', name: 'Strike', cd: 2.2 }, { id: 'shield', key: 'T', name: 'Aegis', cd: 8 }, { id: 'over', key: 'R', name: 'Overdrive' },
  { id: 'blast', key: 'MMB', code: 'M1', name: 'Held blast', cd: 0.7 }, { id: 'flares', key: '`', code: 'Backquote', name: 'Flares', cd: 7 }, { id: 'scan', key: 'Tab', code: 'Tab', name: 'Scan', cd: 17 }, { id: 'sign', key: 'K', code: 'KeyK', name: 'Suit power', cd: 30 },
];
export class Abilities {
  constructor(game) { this.g = game; this.melee = new Melee(game); this.arsenal = new Arsenal(game, this); this.reset(); }
  /** Which missile Q fires. */
  get kind() { return MISSILES[this.g.save.missile] ? this.g.save.missile : 'swarm'; }
  swap(d = 1) { const { g } = this, i = (KINDS.indexOf(this.kind) + d + KINDS.length) % KINDS.length; g.save.missile = KINDS[i]; g.sound.play('select', 1, null, [1, 0.75, 1.25][i]); g.hud.toast(`${MISSILES[this.kind].name} missiles`); this.swapT = 1.6; }
  reset() {
    this.melee.reset(); this.arsenal.reset();
    this.cd = { missiles: 0, slam: 0, strike: 0, shield: 0, blast: 0, flares: 0, scan: 0, sign: 0 }; for (const k in POWERS) this.cd[k] = 0;
    this.hand = 1; this.fireT = this.queue = this.qT = this.overdrive = this.shield = this.parry = this.droneT = this.timeT = 0; this.charge = this.charge ?? 0; this.well = this.lance = null; this.combo = this.comboT = this.best = 0;
    this.g.fx?.hidePowers();
  }
  cool(id) { return POWERS[id].cd * (1 - this.g.save.up.lab * 0.05); }
  owns(id) { return this.g.save.powers.includes(id); }
  mult(k) { return (1 + this.g.save.up[k] * (k === 'lab' ? 0.15 : 0.2)) * (this.overdrive > 0 ? 1.8 : 1); }
  spend(n) { const p = this.g.player; if (this.overdrive > 0) return true; if (p.energy < n) { if (n > 5) this.g.voice.say('energy'); return false; } p.energy -= n; return true; }
  gain(d) { if (this.overdrive <= 0) this.charge = Math.min(1, this.charge + (d / 2200) * (this.g.modes.rule('quick') ? 2 : 1)); }
  /** Say it once, when it fills. */
  ready() { const on = this.charge >= 1; if (on && !this.told) this.g.voice.say('power'); this.told = on; }
  /** weak: the shot landed on a weak point. */
  hit(e, dmg, at, kind, weak = false) {
    dmg *= this.g.sign.blow(); this.last = kind; if (weak) { dmg *= this.arsenal.scanT > 0 ? 2.1 : 1.6; this.g.goals.bump('crit'); }
    const R = this.g.modes; if (R.kind === 'daily') dmg *= R.rule('glass') ? 2 : R.rule('fists') ? (kind === 'strike' ? 3 : 0.5) : R.rule('giants') ? 0.67 : 1;
    const d = this.g.enemies.damage(e, dmg, at, weak ? 'crit' : kind); this.gain(d); if (d > 0) { this.combo++; this.comboT = 3.5; this.best = Math.max(this.best, this.combo); this.g.goals.high('combo', this.combo); }
  }
  breakCombo() { this.combo = 0; }
  deny(why) { this.g.sound.play('deny'); if (why) this.g.hud.toast(why); }

  step(dt) {
    const { g } = this, p = g.player, i = g.input, snd = g.sound;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); this.overdrive = Math.max(0, this.overdrive - dt); this.shield = Math.max(0, this.shield - dt); this.parry = Math.max(0, this.parry - dt); this.timeT = Math.max(0, this.timeT - dt); this.fireT -= dt;
    if ((this.comboT -= dt) <= 0) this.combo = 0; this.ready();
    this.stepField(dt); this.melee.step(dt); this.arsenal.step(dt, p.hold || p.tumble || p.dash || p.evade || this.melee.active || this.melee.load);
    if (p.dead > 0) { p.beam = false; g.fx.beam.visible = false; return; }
    const color = p.suit.glowHex, busy = p.hold || p.tumble || p.dash || p.evade || this.melee.active || this.melee.load || this.arsenal.busy || this.arsenal.wind > 0; if (this.melee.load && i.hit('M0')) this.melee.throw_(); if (i.hit('KeyG')) this.melee.grab();

    // Nova beam: continuous ray from the chest
    p.beam = i.down('M2') && !busy && (p.beam ? p.energy > 1 : p.energy > 12) && this.spend((34 - g.save.up.beam * 1.8) * dt + p.st.regen * dt); if (!p.beam && p.energy < 2) i.latched.delete('M2');
    if (p.beam) {
      p.suit.core.getWorldPosition(v); const d = w.copy(p.aim).sub(v), l = d.length() || 1; d.multiplyScalar(1 / l);
      const wall = g.physics.cast(v, d, Math.min(l + 1, 160)), e = g.enemies.ray(v, d, wall + 0.1, 0.35), len = e ? e.t : wall; u.copy(v).addScaledVector(d, len);
      this.beamK = Math.min(1, (this.beamK ?? 0) + dt * 4); this.beamEnd = (this.beamEnd ?? new THREE.Vector3()).copy(u); this.beamT = (this.beamT ?? 0) - dt;
      if (this.beamK < 1) { g.fx.flash(v, 0.35 + this.beamK * 0.6, color, 0.07); for (let i = 0; i < 2; i++) { q.randomDirection().multiplyScalar(rand(0.6, 1.2)); g.fx.streak.emit(q.clone().add(v), -q.x * 7, -q.y * 7, -q.z * 7, 0.6, 0.85, 1, 0.14, 0.012, 0, -1e4); } }
      // melted stone: a patch every hand's width, and a growing one where the beam rests
      if (!e && len < 159) { const M = this.melt ??= { p: new THREE.Vector3(), t: 0, still: 0 }; M.t -= dt; const far = M.p.distanceTo(u); if (far > 0.26) { const n = far < 3 ? Math.min(5, Math.ceil(far / 0.32)) : 1; for (let i = 1; i < n; i++) g.fx.burn(q.copy(M.p).lerp(u, i / n), d, color, 0.42, 1); M.p.copy(u); M.still = 0; M.t = 0.16; g.fx.melt(u, d, color, 0.46); } else { M.still += dt; if (M.t <= 0) { M.t = 0.22; g.fx.melt(u, d, color, 0.6 + Math.min(0.8, M.still * 0.5)); shimmer.add(u, 1.7, 'heat', 0.5); } } }
      g.shots.cut(v, u, 0.6); if (this.beamT <= 0) { this.beamT = 0.1; if (e) this.hit(e.enemy, 15 * this.mult('beam'), u, 'beam', e.weak); g.world.blast(u, 2.5, 1.4); if (len < 159) { g.fx.sparks(u, e ? 12 : 7, color, 11); g.fx.flash(u, e ? 1 : 1.2, color, 0.14); if (e) shimmer.add(u, 1.6, 'heat', 0.25); } g.fx.light(u, color, e ? 45 : 150); }
    }
    else this.beamK = 0;
    // Pulse: one hand fires, the one on the side of the target, also over the shoulder. In Overdrive both take turns. The shot flies to the exact point under the crosshair.
    if (i.down('M0') && !p.beam && !busy && this.fireT <= 0 && this.spend(3.6)) {
      this.fireT = this.overdrive > 0 ? 0.125 : 0.215; const at = angDiff(p.facing, Math.atan2(p.aimDir.x, p.aimDir.z)); if (this.overdrive > 0) this.hand ^= 1; else if (Math.abs(at) > 0.75 && Math.abs(at) < 2.9) this.hand = at > 0 ? 0 : 1; const heavy = g.skills.on('pierce') && (this.shotN = (this.shotN ?? 0) + 1) % 6 === 0; p.aimHold[this.hand] = 0.6; p.suit.recoil(this.hand, heavy ? 1.7 : 1);
      p.suit[this.hand ? 'palmR' : 'palmL'].getWorldPosition(v); v.lerp(p.pos, 0.15);
      if (p.target) this.lead(p.target, v, 190, w); else w.copy(p.aim); w.sub(v).normalize();
      g.shots.add({ own: true, p: v, v: w.multiplyScalar(190), dmg: 23.5 * this.mult('pulse') * (heavy ? 4 : 1) * (p.might ?? 1), life: 1.6, color: HOT, size: (heavy ? 0.34 : 0.19) * (p.size ?? 1), len: heavy ? 3.6 : 2.1, big: heavy }); g.fx.muzzle(v, q.copy(w).normalize(), HOT, heavy, p.fp); if (heavy) { p.punch.kick(4); p.dip.kick(0.35); } snd.play(heavy ? 'pulsebig' : 'pulse'); g.goals.bump('shots');
    }
    const turn = i.hit('KeyY') ? 1 : g.lock.e ? 0 : Math.sign(i.wheel) * (Math.abs(i.wheel) >= 1); i.wheel = 0; if (turn) this.swap(turn); this.swapT = Math.max(0, (this.swapT ?? 0) - dt);
    if (i.hit('KeyQ')) { const M = MISSILES[this.kind]; if (this.cd.missiles > 0) { if (i.pad) this.swap(1); else this.deny(); } else if (this.spend(M.energy)) { this.cd.missiles = M.cd; this.load = this.kind; this.shot = 0; this.queue = this.load === 'swarm' ? M.n + g.save.up.missiles + (g.skills.on('volley') ? 2 : 0) : this.load === 'cluster' && g.skills.on('volley') ? 2 : 1; this.qT = 0.17; p.racks.open(this.load === 'heavy' ? 'rail' : 'pod', 0.75 + this.queue * M.gap); snd.play('rack', 1, p.pos); if (this.load === 'heavy') p.aimHold[0] = 0.8; } else this.deny('Not enough energy'); }
    if (this.queue > 0 && (this.qT -= dt) <= 0) {
      const M = MISSILES[this.load], up = g.save.up.missiles; this.qT = M.gap; this.queue--; const n = this.shot++, t = n === 0 && p.target && !p.target.dead ? p.target : g.enemies.pickTarget(p, n);
      p.racks.muzzle(this.load, n, v, w); if (this.load === 'heavy') w.lerp(p.aimDir, 0.5); else { q.crossVectors(w, p.aimDir).multiplyScalar(rand(-0.35, 0.35)); w.add(q); w.x += rand(-0.3, 0.3); w.z += rand(-0.3, 0.3); w.y += 0.25; } w.normalize();
      g.missiles.fire(this.load, v, w, { vel: p.vel, target: t, aim: t ? null : p.aim.clone(), up, dmg: M.dmg * (1 + up * (this.load === 'heavy' ? 0.24 : 0.1)) * (this.overdrive > 0 ? 1.8 : 1) }); if (this.load !== 'swarm') { p.dip.kick(0.5); p.punch.kick(5); } if (!this.queue) setTimeout(() => g.state === 'play' && g.sound.play('rackoff', 0.8), 800);
    }
    // Slam: a dive from the air, or a burst when standing
    if (i.hit('KeyE') && !p.hold && !this.arsenal.busy) {
      if (this.cd.slam > 0 || p.slam) this.deny(); else if (this.spend(20)) { if (p.mode === 'ground' || p.altitude < 2) { p.landT = 0.4; p.landHard = 1; this.power = 1; this.slamHit(); } else { p.slam = true; p.mode = 'air'; this.power = Math.min(2.2, 1 + p.altitude / 60); snd.play('ignite'); } } else this.deny('Not enough energy');
    }
    // Strike: punch what is close, or lock on to something further off and lunge
    if (i.hit('KeyV') && !p.dash && !p.hold && !this.arsenal.busy && !this.melee.tap(!!g.enemies.strikeTarget(p, 26))) {
      if (this.cd.strike > 0) this.deny(); else if (this.spend(8)) { this.cd.strike = 2.2; const t = g.enemies.strikeTarget(p, 26); if (t) { p.dash = { e: t, t: 0.8 }; p.evade = null; p.slam = false; if (p.mode === 'ground') p.mode = 'air'; p.grounded = false; p.cut = false; snd.play('ignite'); } else { p.strikeT = 1; snd.play('punch', 0.4); } } else this.deny('Not enough energy');
    }
    // Aegis: blocks everything for three seconds; raised at the last moment it sends shots back
    if (i.hit('KeyT')) { if (this.cd.shield > 0) this.deny(); else if (this.spend(20)) { this.cd.shield = 8; this.shield = g.skills.on('mirror') ? 4.5 : 3; this.parry = g.skills.on('mirror') ? 4.5 : 0.45; snd.play('shield'); g.fx.ring(p.pos, 3, color); g.goals.bump('shield'); } else this.deny('Not enough energy'); }
    if (i.hit('KeyR')) { if (this.charge >= 1) { this.charge = 0; this.overdrive = g.skills.on('surge') ? 14 : 9; snd.play('power'); g.voice.say('over', true); g.input.rumble(0.8, 260); g.fx.ring(p.pos, 9, color); g.fx.ring(p.pos, 6, 0xffffff, p.aimDir, 0.35); shimmer.add(p.pos, 12, 'ring', 0.5); p.punch.kick(-12); g.slow(0.12); for (let j = 0; j < 4; j++) g.fx.after(j * 0.09, () => g.fx.bolt(V3.randomDirection().multiplyScalar(0.7).add(p.pos).clone(), V3.randomDirection().multiplyScalar(2.6).add(p.pos).clone(), color, 0.25)); g.fx.sparks(p.pos, 60, color, 18, 0.25); g.hud.say('Overdrive', 'Damage up, energy unlimited'); } else this.deny('Overdrive is still charging'); }
    let n = 0; for (const id in POWERS) if (i.hit('Digit' + ++n)) this.power_(id);
  }
  power_(id) {
    const { g } = this, p = g.player, P = POWERS[id], A = this.arsenal; if (id === 'blade' && A.bladeT > 0) return A.sheath(); if (id === 'colossus' && A.colossus.on) return A.colossus.full && A.colossus.off(); if (p.hold || A.busy) return this.deny(); if (!this.owns(id)) return this.deny(`${P.name} is locked. Buy it in the Workshop (${this.g.input.label('KeyB')})`); if (this.cd[id] > 0) return this.deny();
    if (id === 'arc' && !g.enemies.ranked(p, 60).length) return this.deny('No monster in range'); if (!this.spend(P.energy)) return this.deny('Not enough energy');
    this.cd[id] = this.cool(id); g.goals.bump('powers'); this[id](p, p.suit.glowHex);
  }
  blade() { this.arsenal.drawBlade(); }
  lasers(p) { this.arsenal.lasers(p); }
  colossus() { this.arsenal.colossus.call(); }
  legion() { this.arsenal.legion.call(); }
  /** Arc storm: lightning jumps between monsters and stuns them. */
  arc(p) {
    const { g } = this, c = 0x9fd4ff; let from = p.suit.palmR.getWorldPosition(new THREE.Vector3()), e = p.target && !p.target.dead && p.target.center.distanceTo(p.pos) < 60 ? p.target : g.enemies.ranked(p, 60)[0], dmg = 95 * this.mult('lab'); const done = new Set(); p.aimHold[1] = 0.6;
    for (let k = 0; k < 7 && e; k++) {
      done.add(e); const at = e.center.clone(), a = from, r = e.radius, foot = at.clone().setY(g.physics.height(at.x, at.z)); // the strike runs from one monster to the next, then into the ground
      g.fx.after(k * 0.055, () => { for (let j = 0; j < 2; j++) g.fx.bolt(a, at, c, 0.34 + j * 0.16); g.fx.flash(at, 1.4 + r * 0.5, c, 0.2); g.fx.sparks(at, 22, c, 15); g.fx.light(at, c, 160); if (k) g.sound.play('zap', g.near(at, 120), at); if (at.y - foot.y < 12) { g.fx.bolt(at, foot.clone().add(V3.set(rand(-3, 3), 0, rand(-3, 3))), c, 0.3); g.fx.scorch(foot, 1.6, c); } }); g.enemies.stun(e, 1.6); this.hit(e, dmg, at, 'arc'); dmg *= 0.86;
      from = at; e = g.enemies.alive.filter((o) => !done.has(o) && o.center.distanceTo(at) < 26).sort((a, b) => a.center.distanceTo(at) - b.center.distanceTo(at))[0];
    }
    g.fx.flash(p.suit.palmR.getWorldPosition(v), 0.9, c, 0.16); g.sound.play('arc'); p.shake = Math.max(p.shake, 0.35); p.punch.kick(7); g.slow(0.05);
  }
  /** Singularity: a thrown well that drags monsters together, then bursts. */
  sing(p) { const at = p.aim.clone().addScaledVector(p.aimDir, -1.5), l = at.distanceTo(p.pos); if (l > 70) at.copy(p.pos).addScaledVector(p.aimDir, 70); at.y = Math.max(at.y, this.g.physics.height(at.x, at.z) + 3); this.well = { p: at, t: 3.4, tick: 0 }; p.aimHold[0] = 0.6; this.g.sound.play('well', 1, at); this.g.fx.ring(at, 14, 0xb07bff, undefined, 0.5); }
  drones() { this.droneT = 16; this.droneF = 0; this.dpos = null; this.g.sound.play('drone'); }
  /** Orbital lance: marks the aim point, then a column of light lands on it. */
  orbit(p) { const { g } = this; v.copy(p.aim); const e = p.target; if (e) v.copy(e.pos); if (v.distanceTo(p.pos) > 160) v.copy(p.pos).addScaledVector(p.aimDir, 160); v.y += 1; const h = g.physics.cast(v, DOWN, 260); v.y -= Math.min(h, 259); this.lance = { p: v.clone(), t: -1.15, tick: 0, e: e ?? null }; g.fx.zone(v, 8, 0x7fe0ff, 1.15); g.sound.play('charge', 1, v); }
  fracture(p, c) { const { g } = this; this.timeT = 5; g.sound.play('time'); g.fx.ring(p.pos, 40, 0x9fc8ff, undefined, 0.8); g.fx.ring(p.pos, 26, c, p.aimDir, 0.6); }

  /** Effects that live on in the world after the button press. */
  stepField(dt) {
    const { g } = this, p = g.player, W = this.well, L = this.lance;
    if (W) {
      W.t -= dt; const R = 21;
      for (const e of g.enemies.within(W.p, R)) { q.copy(W.p).sub(e.center); const d = q.length() || 1, k = e.type === 'titan' ? 0.6 : e.solid ? 5 : 20; e.vel.lerp(q.multiplyScalar(Math.min(d * 5, e.solid ? 12 : 22) / d), 1 - Math.exp(-k * dt)); // steered, not accelerated, so nothing swings past
        if (e.type === 'skitter' && W.p.y - e.pos.y > 2) { e.vy = Math.max(e.vy, 5); e.air = true; } }
      if ((W.tick -= dt) <= 0) { W.tick = 0.25; for (const e of g.enemies.within(W.p, 9)) this.hit(e, 20 * this.mult('lab'), e.center, 'well'); g.world.blast(W.p, R, -2.2); g.shots.swallow(W.p, 9); for (let i = 0; i < 14 * g.fx.scale; i++) { v.randomDirection().multiplyScalar(rand(5, 13)); u.copy(v).multiplyScalar(-1.9); v.add(W.p); g.fx.streak.emit(v, u.x * 1.5, u.y * 1.5, u.z * 1.5, 0.6, 0.32, 1, 0.55, 0.035, 0, -1e4); } for (let i = 0; i < 3 * g.fx.scale; i++) { v.randomDirection().multiplyScalar(rand(6, 10)); v.y = Math.abs(v.y) * 0.4; u.copy(v).multiplyScalar(-1.3); v.add(W.p); g.fx.puffs.emit(v, u.x, u.y, u.z, { size: 0.9, to: 0.3, life: 0.9, a: 0.5, color: [0.34, 0.3, 0.42], stretch: 0.9, lift: 0 }); } }
      if (W.t <= 0) { this.well = null; for (const e of g.enemies.within(W.p, 12)) this.hit(e, 150 * this.mult('lab'), e.center, 'well'); const at = W.p.clone(); g.fx.explode(at, 9, 0xa060ff); g.fx.ring(at, 24, 0xb07bff, undefined, 0.6); for (let i = 0; i < 5; i++) g.fx.bolt(at, V3.randomDirection().multiplyScalar(rand(8, 14)).add(at), 0xb890ff, 0.45); g.world.blast(at, 18, 13); g.sound.play('wellpop', g.near(at, 200), at); const k = g.near(at, 70); p.shake = Math.max(p.shake, 0.7 * k); p.punch.kick(-14 * k); g.slow(0.09); }
    }
    if (L) {
      const was = L.t; L.t += dt; if (L.e && !L.e.dead && L.t < 1.3) L.p.lerp(v.copy(L.e.pos), 1 - Math.exp(-2.5 * dt));
      if (L.t < 0) { const k = -L.t / 1.15; for (let i = 0; i < 6; i++) { const a = i * 1.047 + (1 - k) * 3.4, r = 7 * k; g.fx.jets.push([{ x: L.p.x + Math.cos(a) * r, y: L.p.y + 160, z: L.p.z + Math.sin(a) * r }, DOWN, 0.1 + 0.14 * (1 - k), 160, 0.35, 0.8, 1, 1]); } }
      if (was < 0 && L.t >= 0) { g.sound.play('lance', 1, L.p); g.fx.explode(L.p, 8.6, 0x8fe4ff); g.fx.wave(L.p, 17); V3.copy(L.p).y += 1; g.fx.burn(V3, DOWN, 0x8fe4ff, 5.2, 1); g.fx.ring(L.p, 22, 0x8fe4ff, undefined, 0.7); g.world.blast(L.p, 12, 8); p.punch.kick(-16 * g.near(L.p, 90)); g.slow(0.08); p.shake = Math.max(p.shake, 0.3 + g.near(L.p, 90) * 0.6); }
      if (L.t >= 0 && (L.tick -= dt) <= 0) { L.tick = 0.15; for (const e of g.enemies.within(L.p, 6)) this.hit(e, 105 * this.mult('lab'), e.center, 'lance'); g.world.blast(L.p, 10, 5); g.fx.sparks(L.p, 26, 0x9fe8ff, 20, 0.26); g.fx.light(L.p, 0x8fe4ff, 700); shimmer.add(L.p, 7, 'heat', 0.5); for (let i = 0; i < 2; i++) g.fx.puffs.emit(L.p, rand(-9, 9), rand(2, 7), rand(-9, 9), { size: 0.8, to: rand(2.4, 4), life: rand(1.4, 2.6), a: 0.55, color: [0.6, 0.66, 0.7], hot: 0, lift: 1.4, floor: L.p.y - 1 }); }
      if (L.t > 1.35) this.lance = null;
    }
    if (this.droneT > 0) {
      this.droneT -= dt; this.dpos ??= [p.pos.clone(), p.pos.clone()]; const t = g.world.time;
      this.dpos.forEach((d, i) => { const s = i ? -1 : 1; v.set(Math.cos(p.yaw) * s * 1.9, 1.25 + Math.sin(t * 2.4 + i * 2) * 0.16, -Math.sin(p.yaw) * s * 1.9).add(p.pos).addScaledVector(p.vel, 0.03); d.lerp(v, 1 - Math.exp(-11 * dt)); });
      if ((this.droneF -= dt) <= 0 && !p.dead) { this.droneF = 0.17; const i = (this.di = (this.di ?? 0) ^ 1), t = g.enemies.alive.filter((e) => e.grow >= 1).sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]; if (t && t.center.distanceTo(p.pos) < 130) { v.copy(this.dpos[i]); if (g.physics.clear(v, t.center)) { w.copy(t.center).addScaledVector(t.vel, v.distanceTo(t.center) / 170).sub(v).normalize().multiplyScalar(170); g.shots.add({ own: true, p: v, v: w, dmg: 13 * this.mult('lab'), life: 1.2, color: 0xffd27a, size: 0.09, len: 1.3 }); g.fx.flash(v, 0.22, 0xffd27a, 0.07); g.sound.play('dshot'); } } }
    }
  }
  /** Aim ahead of a moving target; if it is slow this is just its aim point. */
  lead(e, from, speed, out) { const t = from.distanceTo(this.g.player.aim) / speed; return out.copy(this.g.player.aim).addScaledVector(e.vel, t); }
  land(e, d) {
    const p = this.g.player; p.strikeT = 1; if (e.dead || d > e.radius + 5) return;
    v.copy(e.center).lerp(p.pos, 0.4); this.hit(e, 95 * this.mult('pulse') * (p.might ?? 1) * (this.arsenal.bladeT > 0 ? 1.7 : 1), v, 'strike'); this.g.fx.ring(v, 4, p.suit.glowHex, p.aimDir); this.g.fx.sparks(v, 40, p.suit.glowHex, 16, 0.22); this.g.sound.play('punch'); p.shake = Math.max(p.shake, 0.55); this.g.slow(0.07); p.invuln = 0.4;
    v.copy(p.pos).sub(e.center).setY(0).normalize(); p.vel.addScaledVector(v, 2); p.vel.y = 1; p.mode = 'hover'; this.melee.e = e; this.melee.n = 1; this.melee.open = 0.9; this.g.enemies.shove(e, v, e.solid ? -8 : -5);
  }
  slamHit() {
    const { g } = this, p = g.player, R = 13 * Math.sqrt(this.power) * (p.size > 1 ? 1.35 : 1); this.cd.slam = 6;
    v.copy(p.pos); v.y -= 0.8; for (const e of g.enemies.within(v, R)) this.hit(e, 120 * this.power * this.mult('pulse') * (p.might ?? 1), e.center, 'slam');
    for (const e of g.enemies.within(v, R)) { w.copy(e.center).sub(v).setY(0).normalize(); g.enemies.shove(e, w, 16); }
    g.fx.ring(v, R, p.suit.glowHex, undefined, 0.6); g.fx.ring(v, R * 0.6, 0xffffff, undefined, 0.35); g.fx.wave(v, R); g.fx.debris.burst(v, UP3, Math.ceil(12 * g.fx.scale), 11, 0.3); shimmer.add(v, R * 2, 'ring', 0.5); g.fx.fire(g.fx.shells, v, R * 1.2, p.suit.glowHex, 0.34); g.fx.scorch(v, R * 0.75, p.suit.glowHex); g.slow(0.06 + 0.03 * this.power); g.fx.flash(v, R * 0.32, p.suit.glowHex, 0.3); g.fx.sparks(v, 50, p.suit.glowHex, 17, 0.2); g.fx.light(p.pos, p.suit.glowHex, 1800);
    g.world.blast(v, R * 1.1, 11); g.sound.play('slam'); p.shake = Math.max(p.shake, 0.75); g.input.rumble(1, 300); p.dip.kick(-3); p.vel.set(0, 0, 0);
    if (g.skills.on('quake') && this.power > 1) { const at = v.clone(), k = this.power, W = g.world; setTimeout(() => { if (g.world !== W || g.state !== 'play') return; g.fx.ring(at, R * 1.6, p.suit.glowHex, undefined, 0.7); g.fx.wave(at, R * 1.4); g.sound.play('slam', 0.8, at); g.world.blast(at, R * 1.5, 9); for (const e of g.enemies.within(at, R * 1.5)) this.hit(e, 80 * k * this.mult('pulse'), e.center, 'slam'); }, 420); }
  }
  render(dt = 0, alpha = 1) {
    const { g } = this, p = g.player; this.melee.render(); this.arsenal.render(dt, alpha); if (p.beam && this.beamEnd) { p.suit.core.getWorldPosition(v); const k = this.beamK ?? 1; g.fx.setBeam(v, this.beamEnd, p.suit.glowHex, (this.overdrive > 0 ? 1.6 : 1) * (0.18 + 0.82 * k * k * (3 - 2 * k)) * (1 + 0.5 * Math.sin(Math.PI * k))); } else g.fx.beam.visible = false;
    g.fx.powers(this, p);
  }
}
