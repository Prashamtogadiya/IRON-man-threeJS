import { has, need } from '../core/depot.js';
import * as THREE from 'three';
import { Suit } from './suit.js';
import { clamp, rand, smooth } from '../core/util.js';
export const SIZE = 1.9;
const TIME = 45, HULL = 12000, DROP = 0.85, BUILD = 1.5, OUT = 0.9, v = new THREE.Vector3(), w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
/** Colossus: a second, much bigger armour that falls from the sky and closes round the suit. It has its own hull, walks through street furniture, and hits like a truck. */
export class Colossus {
  constructor(game) { this.g = game; this.phase = null; this.t = 0; this.k = 0; this.hull = 0; this.max = HULL; }
  get on() { return !!this.phase && this.phase !== 'out'; }
  get full() { return this.phase === 'on'; }
  call() {
    const { g } = this, p = g.player; if (this.phase) return; if (!has('big')) { need(['big']); return g.abilities.deny('Still on its way. Try again in a moment'); } if (!this.suit) { this.suit = new Suit('colossus', 'colossus'); g.scene.add(this.suit.root); this.suit.root.scale.setScalar(SIZE); this.suit.size = SIZE; this.suit.motion.onServo = (k) => g.sound.play('servo', k * 1.5); this.suit.onStep = (r) => this.foot(r); }
    this.suit.setSky(g.scene.environment, 0.7 + g.world.def.env * 0.95); this.suit.setDetail(g.quality.tier.detail); this.suit.root.visible = false; this.suit.dmg.value = 0; for (const s of this.suit.scars) s.w = 0;
    this.phase = 'drop'; this.k = 0; this.t = TIME; this.hull = this.max = Math.round(HULL * (1 + g.save.up.armor * 0.12)); p.hold = true; p.slam = false; p.dash = p.evade = null; g.abilities.melee.reset(); if (p.mode === 'boost') p.mode = 'hover'; p.suit.clip = null; p.suit.act = { name: 'summon', t: 0, d: 1 }; g.sound.play('colossus'); g.voice.say('colossus', true); g.fx.zone(w.copy(p.pos).setY(p.feet + 0.1), 4.5, 0xffc060, DROP);
  }
  /** Out of the way: everything as it was, at once. */
  off(now = false) {
    const { g } = this, p = g.player; if (!p || !this.phase) { this.phase = null; return; } const was = this.phase, big = this.suit; p.hold = false; p.size = 1; p.might = 1; if (this.own) { p.suit = this.own; this.own.root.visible = true; this.own = null; } if (now) { this.phase = null; if (big) big.root.visible = false; this.t = 0; return; }
    if (was !== 'on') { this.phase = null; big.root.visible = false; this.t = 0; return; }
    this.phase = 'out'; this.k = 0; this.t = 0; p.invuln = 1.2; p.mode = 'hover'; p.grounded = false; p.vel.set(p.vel.x * 0.3, 17, p.vel.z * 0.3); p.launchT = 0.5; p.orient.copy(big.root.quaternion); v.copy(p.pos); v.y += 0.9; g.fx.explode(v, 3.4, 0xffb060); g.fx.ring(v, 9, 0xffd9a0, undefined, 0.5); g.fx.sparks(v, 60, 0xffc070, 17, 0.2); g.fx.debris.burst(v, UP, Math.ceil(14 * g.fx.scale), 9, 0.4, 'metal'); g.world.blast(v, 7, 6); g.sound.play('bigoff', 1, v); g.voice.say('colossusout', true); p.shake = Math.max(p.shake, 0.5);
  }
  /** Damage goes into the big hull first. */
  soak(n) { this.hull = Math.max(0, this.hull - n); if (this.hull <= 0) this.spent = true; }
  foot(r) {
    const { g } = this, p = g.player, S = this.suit; g.sound.play('bigstep', 0.8 + r * 0.4); p.shake = Math.max(p.shake, 0.14 + r * 0.16); p.dip.kick(-0.3 - r * 0.3); this.lr = !this.lr; S.joints[this.lr ? 'footL' : 'footR'].getWorldPosition(v); v.y = p.feet + 0.15; g.fx.dust(v, 5); g.fx.crack(v, 1.5 + r * 0.8); if (r > 0.25) g.world.blast(v, 2.6, 4.5);
  }
  step(dt) {
    if (!this.phase) return; const { g } = this, p = g.player; this.k += dt; if (p.dead > 0) return this.off(true);
    if (this.phase === 'drop') {
      p.invuln = 0.2; const k = clamp(this.k / DROP), h = 190 * (1 - k * k); v.copy(p.pos); v.x += h * 0.16; v.z += h * 0.1; v.y += h + 1; w.set(0.16, 1, 0.1).normalize(); g.fx.jets.push([{ x: v.x, y: v.y, z: v.z }, { x: w.x, y: w.y, z: w.z }, 1.5, 24, 1, 0.62, 0.25, 0]); for (let i = 0; i < 2; i++) g.fx.puffs.emit(v, rand(-1, 1), rand(1, 4), rand(-1, 1), { size: 1, to: rand(3, 5), life: rand(0.8, 1.6), a: 0.5, color: [0.5, 0.48, 0.46], hot: 0.8, lift: 1 });
      if (k >= 1) this.arrive();
    } else if (this.phase === 'build') {
      p.invuln = 0.2; const k = clamp(this.k / BUILD); this.suit.build.value = k; if ((this.clank = (this.clank ?? 0) - dt) <= 0 && k < 0.9) { this.clank = 0.075; g.sound.play('plate', rand(0.7, 1.3), p.pos); const J = Object.values(this.suit.joints); J[Math.floor(rand(J.length))].getWorldPosition(v); g.fx.sparks(v, 6, 0xffc890, 5, 0.08); }
      if (k >= 1) { this.phase = 'on'; this.k = 0; this.suit.build.value = 1; this.own.root.visible = false; p.hold = false; g.sound.play('power'); g.fx.ring(p.pos, 8, this.suit.glowHex, UP, 0.5); g.fx.ring(p.pos, 6, 0xffffff, UP, 0.35); p.punch.kick(-8); g.input.rumble(1, 260); g.hud.say('Colossus', 'Hull locked. Everything hits harder'); }
    } else if (this.phase === 'on') { this.t -= dt; if (this.t <= 0 || this.spent) { this.spent = false; this.off(); } }
    else { this.suit.build.value = 1 - smooth(this.k / OUT); if (this.k >= OUT) { this.phase = null; this.suit.root.visible = false; this.suit.build.value = 1; } }
  }
  /** It hits the ground round the pilot and starts to close. */
  arrive() {
    const { g } = this, p = g.player, big = this.suit; this.phase = 'build'; this.k = 0; this.own = p.suit; big.build.value = 0; big.root.visible = true; big.root.quaternion.copy(p.orient); p.suit = big; p.size = SIZE; p.might = 1.7; big.motion.reset(); big.act = null; big.clip = null; big.land = 0; big.t = 0;
    v.copy(p.pos); v.y = p.feet + 0.4; const low = p.altitude < 3; g.fx.flash(v, 6, 0xffc070, 0.25); g.fx.ring(v, 16, 0xffc070, undefined, 0.6); g.fx.sparks(v, 70, 0xffc070, 20, 0.24); if (low) { g.fx.wave(v, 13); g.fx.crack(v, 6); g.fx.debris.burst(v, UP, Math.ceil(16 * g.fx.scale), 12, 0.35); g.world.blast(v, 9, 9); } for (const e of g.enemies.within(v, 11)) { g.abilities.hit(e, 160 * g.abilities.mult('pulse'), e.center, 'slam'); w.copy(e.center).sub(v).setY(0).normalize(); g.enemies.shove(e, w, 20); }
    g.sound.play('slam', 1, v); g.sound.play('smash', 1, v); p.shake = Math.max(p.shake, 0.95); p.dip.kick(-3); g.input.rumble(1, 380); g.slow(0.12); g.world.people?.alarm(v, 45);
  }
  render() {
    if (!this.phase || !this.own) return; const p = this.g.player, S = this.own.root; if (this.phase === 'build') { const k = clamp(this.k / BUILD); S.visible = k < 0.8 && !p.fp; S.position.copy(p.rpos); S.position.y += 1 * smooth(k * 2); S.quaternion.copy(this.suit.root.quaternion); } else { S.visible = false; S.position.copy(this.suit.root.position); S.quaternion.copy(this.suit.root.quaternion); S.scale.setScalar(SIZE); S.updateMatrixWorld(true); S.scale.setScalar(1); }
  }
}
