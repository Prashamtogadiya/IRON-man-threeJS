import * as THREE from 'three';
import { Suit } from './suit.js';
import { clamp, ease, rand, angDiff } from '../core/util.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
const TIME = 40, REST = 45;
/** Vesper: a second suit that fights beside you for a while. She shoots, dives in with her fists, and cannot be hurt. */
export class Ally {
  constructor(game) { this.g = game; this.glow = 0x8fe0ff; this.spot = { a: 0, k: 1, y: 0 }; this.i = 0; this.dmg = 1; this.on = false; this.t = 0; this.cd = 0; this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.r = new THREE.Vector3(); }
  get owned() { return this.g.save.story.includes('c2'); }
  call() {
    const { g } = this; if (!this.owned) return g.abilities.deny('Finish story chapter 2 to meet Vesper'); if (this.on) return this.leave(); if (this.cd > 0) return g.abilities.deny(`Vesper is refuelling, ${Math.ceil(this.cd)} s`);
    this.dress('vesper'); this.on = true; this.t = TIME; const P = g.player; this.pos.set(P.pos.x - Math.sin(P.yaw) * -26, P.pos.y + 24, P.pos.z + Math.cos(P.yaw) * 26); this.prev.copy(this.pos); this.vel.copy(P.pos).sub(this.pos).normalize().multiplyScalar(50); this.yaw = P.facing; this.suit.root.visible = true; this.fire = 1; this.hand = 0; this.dash = null; this.dashT = 4; g.voice.line('vesper', 'call', true); g.sound.play('boost'); g.goals.bump('ally');
  }
  /** Built when first needed, and always mirroring the sky it flies under. */
  dress(skin) { const { g } = this; if (!this.suit) { this.suit = new Suit(skin); g.scene.add(this.suit.root); } this.suit.setSky(g.scene.environment, 0.7 + g.world.def.env * 0.95); this.suit.setDetail(g.quality.tier.detail); }
  hitLine() { this.g.voice.line('vesper', 'hit'); }
  leave() { this.on = false; this.cd = REST; this.g.voice.line('vesper', 'bye'); this.g.fx.ring(this.pos, 4, 0x8fe0ff); this.up = 2; }
  reset() { this.on = false; this.cd = 0; this.up = 0; if (this.suit) this.suit.root.visible = false; }
  step(dt) {
    this.cd = Math.max(0, this.cd - dt); this.prev.copy(this.pos); const { g } = this, P = g.player; if (this.up > 0) { this.up -= dt; this.vel.lerp(w.set(0, 75, 0), ease(3, dt)); this.pos.addScaledVector(this.vel, dt); if (this.up <= 0) this.suit.root.visible = false; return; } if (!this.on) return; if ((this.t -= dt) <= 0) return this.leave();
    const F = g.physics, foes = g.enemies.alive.filter((e) => e.grow >= 1 && !e.held && !e.flung), near = foes.sort((a, b) => a.center.distanceToSquared(this.pos) - b.center.distanceToSquared(this.pos))[this.i % Math.min(3, foes.length || 1)]; this.foe = near && near.center.distanceTo(this.pos) < 110 ? near : null; const e = this.foe; this.dashT -= dt;
    if (this.dash) { const D = this.dash; D.t -= dt; w.copy(D.e.center).sub(this.pos); const l = w.length(); if (D.e.dead || D.t <= 0) this.dash = null; else if (l < D.e.radius + 1.6) { g.abilities.hit(D.e, 120 * this.dmg * g.abilities.mult('pulse'), v.copy(D.e.center).lerp(this.pos, 0.4), 'strike'); if (!D.e.solid && !D.e.boss) g.enemies.stun(D.e, 0.8); g.fx.sparks(v, 26, 0xffd9a0, 14, 0.13); g.fx.flash(v, 1.2, 0xfff2dc, 0.1); g.sound.play('smash', g.near(v, 80), v); this.punch = 1; this.vel.multiplyScalar(-0.25); this.vel.y = 7; this.dash = null; if (D.e.dead) this.hitLine(); } else this.vel.copy(w).multiplyScalar(52 / l); }
    else {
      const O = this.spot, a = P.yaw + (e ? 0.9 : 0.6) + O.a, k = (P.mode === 'boost' ? 5 : 4.2) * O.k; u.set(P.pos.x + Math.cos(a) * k, P.pos.y + 1.2 + O.y + Math.sin(g.world.time * 1.3 + this.i) * 0.5, P.pos.z - Math.sin(a) * k); if (e && P.mode !== 'boost') { w.copy(e.center).sub(P.pos).setY(0).normalize(); u.addScaledVector(w, 3); u.y += 2; } w.copy(u).sub(this.pos); const l = w.length(), sp = Math.min(l * 2.6, Math.max(30, P.vel.length() * 1.15 + l * 0.4)); this.vel.lerp(w.multiplyScalar(sp / (l || 1)), ease(5, dt)); if (l > 260) { this.pos.copy(u); this.prev.copy(u); }
      if (e && this.dashT <= 0 && F.clear(this.pos, e.center) && e.center.distanceTo(this.pos) < 45) { this.dashT = rand(5, 8); this.dash = { e, t: 1.1 }; g.sound.play('ignite', g.near(this.pos, 90), this.pos); }
      if (e && (this.fire -= dt) <= 0) { this.fire = this.n % 6 === 5 ? 0.9 : 0.16; this.n = (this.n ?? 0) + 1; if (F.clear(this.pos, e.center)) { this.hand ^= 1; this.suit[this.hand ? 'palmR' : 'palmL'].getWorldPosition(v); w.copy(e.center).addScaledVector(e.vel, v.distanceTo(e.center) / 180).sub(v).normalize().multiplyScalar(180); g.shots.add({ own: true, p: v, v: w, dmg: 11 * this.dmg * g.abilities.mult('pulse'), life: 1.4, color: this.glow, size: 0.12, len: 1.5 }); g.fx.flash(v, 0.28, this.glow, 0.08); g.sound.play('dshot', g.near(v, 70), v); } }
    }
    const s = this.vel.length(); if (s > 1) { v.copy(this.vel).multiplyScalar(1 / s); const h = F.castNormal(this.pos, v, s * dt + 0.9); if (h) { const k = this.vel.x * h.n.x + this.vel.y * h.n.y + this.vel.z * h.n.z; if (k < 0) this.vel.addScaledVector(w.set(h.n.x, h.n.y, h.n.z), -k * 1.05); this.vel.y += 14 * dt * 10; } } this.pos.addScaledVector(this.vel, dt); this.pos.y = Math.max(this.pos.y, F.height(this.pos.x, this.pos.z) + 1.1);
  }
  render(dt, alpha) {
    if (!this.suit?.root.visible) return; const S = this.suit, V = this.vel, sp = V.length(), fast = sp > 24, e = this.foe, p = this.r.lerpVectors(this.prev, this.pos, alpha); (this.aim ??= new THREE.Vector3()).copy(e ? e.center : p).sub(p).normalize(); const want = fast || !e ? Math.atan2(V.x, V.z) : Math.atan2(this.aim.x, this.aim.z); if (sp > 1.5 || e) this.yaw += angDiff(this.yaw, want) * ease(9, dt); this.punch = Math.max(0, (this.punch ?? 0) - dt * 3);
    const f = (V.x * Math.sin(this.yaw) + V.z * Math.cos(this.yaw)) * 0.02; qt.setFromEuler(eu.set(fast ? clamp(Math.atan2(Math.hypot(V.x, V.z), V.y), 0, 2.4) : clamp(f, -0.5, 0.5), this.yaw, 0, 'YXZ')); S.root.position.copy(p); S.root.quaternion.slerp(qt, ease(9, dt)); const shoot = e && !this.dash && !fast ? 1 : 0;
    S.update(dt, { mode: fast ? 'boost' : 'hover', speed: 0, moveAngle: 0, v: V, yaw: this.yaw, lookYaw: 0, lookPitch: 0, launchT: 0, evade: false, alt: 9, hurt: 0, power: 0, sole: p.y - 1, ground: null, thrust: fast ? 1 : 0.5, aim: this.aim, aimL: this.hand ? 0 : shoot, aimR: this.hand ? shoot : 0, landT: 0, landHard: 0, strikeT: this.punch, vy: V.y, beam: false, bank: 0 });
  }
}
