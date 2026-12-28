import * as THREE from 'three';
import { Mission, clamp, ease, lerp, rand } from './kit.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), END = 512, LINES = ['Not so hard! People are falling in there.', 'You are slowing it. Keep going!', 'The end of the line is close!', 'Hold it steady, right in the middle.'];

/** The monorail has no brakes left. Get in front of it, plant yourself against its nose, and stop it before the line ends. */
export class RunawayTrain extends Mission {
  id = 'train'; title = 'Runaway train'; about = 'Get in front of a train without brakes and stop it before the line ends.'; intro = 'The monorail cannot brake, and the line ends at the edge of the city'; worlds = ['neon']; pay = 540; limit = 90; range = 620; keep = 14; weight = 1.3;
  setup() {
    const { g } = this, R = g.world.rail, P = g.player.pos; if (!R?.pose) return false; this.R = R; R.own = this; this.dir = P.z > 0 ? 1 : -1; if (Math.abs(P.z) < 60) this.dir = Math.random() < 0.5 ? 1 : -1; this.dir *= -1; // it comes from the far side
    this.z = -this.dir * (END - R.half - 6); this.v = 9; this.top = 33 + this.level * 1.1; this.grab = null; this.force = 0; this.want = 0.6; this.slip = 0; this.kick = 0; this.kickT = 2.5; this.calm = 1; this.off = 0; this.first = undefined; this.n = 0; this.lost_ = 0; this.fall_ = 0; this.at = new THREE.Vector3(R.x, R.y - 3, this.z); this.nose = new THREE.Vector3(); this.front(this.nose); this.line = 'Get in front of the train'; this.note = 'Fly to its nose and stand against it'; R.pose(this.z, 0.2, 0, this.dir);
    this.shot({ at: null, e: { center: this.nose }, d: 2.8, R: 24, H: 4, turn: 0.8, sweep: 0.6, low: 0.2, fov: 50 }); g.sound.siren?.(0.3, this.nose); this.radio('Monorail two has lost its brakes. Two hundred people on board!', 'Control', 5); return true;
  }
  front(out) { return out.set(this.R.x, this.R.y - 3.5, this.z + this.dir * (this.R.half - 0.35)); }
  get left() { return Math.max(0, END - this.dir * this.z - this.R.half); }
  near() { const P = this.g.player; a.copy(P.pos).sub(this.nose); return !this.over && !this.grab && this.off <= 0 && this.phase !== 'down' && a.length() < 11 && a.z * this.dir > -3; }
  get hint() { if (this.over || !this.on) return ''; if (this.grab) return `${this.key_('KeyW')}: push   ${this.key_('KeyA')} ${this.key_('KeyD')}: stay in the middle   ${this.key_('KeyG')}: let go`; return this.near() ? `${this.key_('KeyG')}  Stand against it` : ''; }
  use() {
    if (this.over || !this.on) return false; const { g } = this, P = g.player; if (this.grab) { this.let(1); return true; } if (!this.near()) return false; this.grab = this.take('brace', { dist: 9.5, side: 3.6, up: 0.9, q: new THREE.Quaternion() }); this.from = P.pos.clone(); this.k = 0; this.force = 0.25; this.slip = 0; this.first ??= this.time; g.view = null; P.yaw = this.dir > 0 ? Math.PI * 0.86 : Math.PI * -0.14; P.pitch = -0.06; g.sound.play('grab', 1); g.sound.play('slam', 0.8); g.sound.play('groan', 1); P.shake = Math.max(P.shake, 0.6); g.input.rumble(1, 320); g.fx.sparks(this.nose, 40, 0xffd090, 14); g.fx.ring(this.nose, 6, 0xbfe6ff, c.set(0, 0, this.dir), 0.35); return true;
  }
  let(hop) { const P = this.g.player; this.grab = null; this.release(); this.gauge(null); this.off = 0.9; P.vel.set(rand(-1, 1) * 6, hop ? 13 : 7, this.dir * (this.v + 8)); }
  // ---------------------------------------------------------------- 60 times a second
  tick(dt) {
    const { g } = this, { fx } = g, P = g.player, I = g.input, D = this.dir, R = this.R, lv = this.level; this.off -= dt; let slow = 0;
    if (this.grab) {
      const on = g.state === 'play', W = on && (I.down('KeyW') || I.down('Space')), S = on && I.down('KeyS'), side = on ? (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0) : 0, view = Math.cos(P.yaw) * D > 0 ? 1 : -1; this.force = clamp(this.force + (W ? 0.62 : S ? -0.9 : -0.42) * dt); this.want = 0.58 + 0.12 * Math.sin(this.time * 0.9) + 0.05 * Math.sin(this.time * 2.3); const lo = this.want - 0.15 + lv * 0.008, hi = this.want + 0.15 - lv * 0.008, hard = this.force > hi, weak = this.force < lo;
      slow = hard ? 1.6 : weak ? lerp(0.05, 0.8, this.force / lo) : 1.25; if (hard) { this.calm = Math.max(0, this.calm - dt * 0.1 * (1 + (this.force - hi) * 4)); if (Math.random() < dt) this.radio(LINES[0], 'Driver', 5); }
      if ((this.kickT -= dt) <= 0) { this.kickT = rand(1.5, 2.8); this.kick = (Math.random() < 0.5 ? -1 : 1) * rand(0.45, 0.75 + lv * 0.05); g.sound.play('snap', 0.6, this.nose); P.shake = Math.max(P.shake, 0.35); } this.kick *= Math.exp(-0.9 * dt); this.slip += (this.kick + side * view * -1.15 + this.slip * 0.35) * dt; if (Math.abs(this.slip) > 1) { this.lost_++; g.hud.toast('You slipped off. Get back in front of it'); g.sound.play('scrap', 1, P.pos); fx.sparks(P.pos, 30, 0xffd090, 12); P.shake = 0.8; this.let(0); }
      this.gauge('Push', this.force, lo, hi, hard ? 'Too hard for the people inside' : weak ? 'Harder' : 'Just right'); if (this.left < 160) this.radio(LINES[2], 'Control', 40); else if (Math.random() < dt * 0.12) this.radio(LINES[1 + (this.n++ % 3 === 2 ? 2 : 0)], 'Driver', 7);
    } else { this.force = 0; if (this.first === undefined) this.v += (this.top - this.v) * (1 - Math.exp(-0.16 * dt)); else this.v = Math.min(this.top, this.v + 1.1 * dt); }
    this.v = Math.max(0, this.v - slow * dt); this.z += D * this.v * dt; this.sway = 0.4 + (this.grab ? 0.5 + Math.abs(this.slip) : this.v / 60); R.pose(this.z, this.sway * clamp(this.v / 6), this.time, D); this.front(this.nose); this.at.set(R.x, R.y - 3, this.z); if (this.grab) this.carry(dt);
    if ((this.noise = (this.noise ?? 0) - dt) <= 0) { this.noise = this.grab ? 0.42 : 0.7; g.sound.play(this.grab ? 'scrape' : 'whoosh', g.near(this.nose, 150) * (this.grab ? 0.8 : 0.5) * clamp(this.v / 14), this.nose); }
    if (this.v > 1) for (let i = 0; i < 5; i++) if (Math.random() < (this.grab ? 0.8 : 0.16)) { const o = (i - 2) * 13.7; fx.sparks(b.set(R.x + (Math.random() < 0.5 ? -0.9 : 0.9), R.y + 0.3, this.z + o + rand(-4, 4)), this.grab ? 6 : 3, 0xffc070, 7 + this.v * 0.3, 0.08); }
    const s = this.left / Math.max(3, this.v); this.line = this.grab ? 'Stop the train' : this.first === undefined ? 'Get in front of the train' : 'Get back in front of it'; this.note = this.grab ? 'Hold the push in the bright part of the scale' : 'Stand against its nose'; this.point = this.grab ? { p: c.set(R.x, R.y - 3, D * END).clone(), name: `End of the line, ${Math.round(this.left)} m` } : { p: this.nose, name: `Train, ${Math.round(s)} s` };
    if (this.grab && this.v <= 0.05) return this.stopped(); if (this.left <= 0.5) return this.crash();
  }
  /** Against the nose, feet towards the end of the line. */
  carry(dt) {
    const { g } = this, P = g.player, r = P.rig, D = this.dir, k = clamp(this.force * 1.25); this.k = Math.min(1, this.k + dt * 5); this.grab.k += (k - this.grab.k) * ease(7, dt); this.grab.lr = clamp(this.slip * -D * 0.8, -1, 1); a.set(this.R.x + this.slip * 1.25, this.R.y - 4.15 - 0.1 * k, this.z + D * (this.R.half + 0.55)); if (this.k < 1) { this.from.z += D * this.v * dt; a.lerp(this.from, 1 - this.k * this.k * (3 - 2 * this.k)); } r.q.setFromAxisAngle(UP, D > 0 ? Math.PI : 0).multiply(new THREE.Quaternion().setFromAxisAngle(c.set(1, 0, 0), 0.26 + 0.12 * k)); this.pin(a, b.set(0, 0, D * this.v)); P.facing = D > 0 ? Math.PI : 0; P.thrust = Math.max(P.thrust ?? 0, 0.4 + 0.6 * k); P.shake = Math.max(P.shake, 0.07 + 0.1 * k * clamp(this.v / 20)); if (Math.random() < 0.5 * k) g.fx.sparks(b.copy(this.nose).add(c.set(this.slip * 1.2 + rand(-0.5, 0.5), rand(-0.6, 0.2), D * 0.2)), 3, 0xbfe6ff, 5, 0.05);
  }
  stopped() {
    const { g } = this, P = g.player, D = this.dir, s = clamp(0.5 * this.calm + 0.35 * clamp(this.left / 150 + 0.25) + 0.15 * (this.lost_ ? 0.3 : 1)); this.grab = null; this.release(); this.gauge(null); P.vel.set(D * 3, 5, D * 9); this.point = null; g.sound.play('snap', 0.8, this.nose); g.fx.puffs.emit(this.nose, 0, -1, D * 2, { size: 1, to: 6, life: 2.2, a: 0.5, color: [0.8, 0.82, 0.85], lift: 0.6, floor: -1e4 }); this.at = new THREE.Vector3(this.R.x, this.R.y - 3, this.z + D * this.R.half); this.shot({ at: this.at.clone(), d: 3.4, R: 22, H: -3, turn: 1, sweep: 0.6, low: 0.4, fov: 46 }); this.radio('We have stopped. We have stopped! Look out of the window, it is him!', 'Driver', 0); const m = Math.round(this.left); this.done(true, s, this.left < 25 ? 'Stopped at the very last moment' : 'The train stands still', [`${m} m before the end`, `${Math.round(this.calm * 100)} % of the people unhurt`, ...(this.lost_ ? [`Slipped off ${this.lost_} time${this.lost_ > 1 ? 's' : ''}`] : [])]); if (g.world.people) g.world.people.cheer(this.at, 120);
  }
  crash() {
    const { g } = this, P = g.player, p = this.nose.clone(); if (this.grab) { this.let(1); P.damage(1400, p, 20); } this.v = 0; g.fx.explode(p, 9, 0xffa050); g.fx.sparks(p, 120, 0xffd090, 24, 0.2); g.fx.debris.burst(p, c.set(0, 0.3, this.dir), 22, 16, 0.3, 'metal', 0xc8d0de, 0.4); g.world.blast(p, 16, 12); g.sound.play('huge', 1, p); g.sound.play('groan', 1, p); P.shake = Math.max(P.shake, g.near(p, 300)); this.point = null; this.done(false, 0, 'It ran into the buffers. Rescue teams are on their way');
  }
  rest(dt) { this.R.pose(this.z, 0, this.time, this.dir); }
  draw() { const s = this.left / Math.max(3, this.v); this.bars = this.over ? [] : [['Speed', this.v / this.top, this.v > 20 ? 'hot' : 'cool', `${Math.round(this.v * 3.6)} km/h`], ['To the end of the line', this.left / (END * 2 - 70), 'hot', `${Math.round(this.left)} m`, s < 9], ['Passengers', this.calm, 'cool', `${Math.round(this.calm * 100)} %`, this.calm < 0.4]]; }
  get all() { return [this.nose]; }
  /** The train goes back to work, from where it stands. */
  tidy() { const R = this.R; if (R?.own === this) { R.own = null; const s = clamp(this.z / 455, -1, 1); R.t = (this.dir > 0 ? Math.PI - Math.asin(s) : Math.asin(s) + Math.PI * 2) / 0.055; } this.grab = null; this.point = null; this.phase = null; }
}
