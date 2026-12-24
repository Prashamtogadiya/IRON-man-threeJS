import * as THREE from 'three';
import { Ally } from './ally.js';
import { SKINS } from '../config.js';
const TIME = 26, MAX = 5, v = new THREE.Vector3();
/** One empty suit, flown by the computer. */
class Drone extends Ally {
  constructor(game, i) { super(game); this.i = i; this.dmg = 0.8; const n = i + 1; this.spot = { a: [2.2, 0.9, 3.4, -0.5, 1.55][i], k: [1.5, 1.7, 1.7, 1.8, 2.3][i], y: [0.6, 2.2, 2, 0.4, 3.4][i] }; this.slot = n; }
  start(skin, secs) {
    const { g } = this, P = g.player; this.dress(skin); if (this.skin !== skin) { this.skin = skin; this.suit.setSkin(skin); } this.glow = this.suit.glowHex; this.suit.visorTo = this.suit.visor = 0; this.on = true; this.up = 0; this.t = secs; const a = P.yaw + this.spot.a; this.pos.set(P.pos.x + Math.cos(a) * 30, P.pos.y + 60 + this.i * 9, P.pos.z - Math.sin(a) * 30); this.prev.copy(this.pos); this.vel.copy(P.pos).sub(this.pos).normalize().multiplyScalar(72); this.yaw = P.facing; this.suit.root.visible = true; this.fire = 0.9 + this.i * 0.13; this.hand = 0; this.n = this.i; this.dash = null; this.dashT = 1.6 + this.i * 0.9; this.tr = g.fx.trails.get(this.glow, 0.2); this.trT = 1.3;
  }
  hitLine() {}
  leave() { this.on = false; this.up = 2 + this.i * 0.12; this.g.fx.ring(this.pos, 3, this.glow); this.untrail(); }
  untrail() { this.g.fx.trails.drop(this.tr); this.tr = null; }
  reset() { super.reset(); this.untrail(); }
  step(dt) { super.step(dt); if (this.tr) { this.tr.head.copy(this.pos); if ((this.trT -= dt) <= 0) this.untrail(); } }
}
/** Every spare suit in the hangar answers at once: they fall out of the sky, fight for a while, and fly home. */
export class Legion {
  constructor(game) { this.g = game; this.list = []; this.t = 0; }
  get on() { return this.t > 0; }
  /** The colours you own come first, then the rest of the catalogue. */
  skins(n) { const s = this.g.save, own = s.skins.filter((k) => k !== s.skin && SKINS[k]), rest = Object.keys(SKINS).filter((k) => k !== s.skin && !own.includes(k)); return [...own, ...rest].slice(0, n); }
  call() {
    const { g } = this, n = g.quality.tier.detail ? MAX : 3, P = g.player, skins = this.skins(n); this.t = TIME; while (this.list.length < skins.length) this.list.push(new Drone(g, this.list.length)); this.live = skins.length;
    skins.forEach((k, i) => g.fx.after(0.5 + i * 0.16, () => { if (this.t <= 0) return; this.list[i].start(k, this.t); g.sound.play('flyby', 0.9, this.list[i].pos); })); P.suit.clip = null; if (!g.abilities.melee.active) P.suit.act = { name: 'summon', t: 0, d: 1.1 }; g.sound.play('legion'); g.voice.say('legion', true); g.hud.say('Legion', `${skins.length} suits inbound`); g.fx.ring(P.pos, 7, P.suit.glowHex, undefined, 0.6);
  }
  reset() { this.t = 0; for (const d of this.list) d.reset(); }
  step(dt) { if (this.t > 0) this.t = Math.max(0, this.t - dt); for (const d of this.list) { d.step(dt); if (d.on && this.t <= 0) d.leave(); } }
  render(dt, alpha) { for (const d of this.list) d.render(dt, alpha); }
}
