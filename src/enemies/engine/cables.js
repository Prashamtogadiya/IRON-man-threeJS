import * as THREE from 'three';
import { clamp, rand } from '../../core/util.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), o = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), LIVE = 15, WARN = 0.95;
/** Shortest distance between two line pieces; s and t say where. */
export function between(a, b, c, d, out) {
  v.subVectors(b, a); w.subVectors(d, c); u.subVectors(a, c); const A = v.dot(v), E = w.dot(w), F = w.dot(u), C = v.dot(u), B = v.dot(w), D = A * E - B * B; let s = D > 1e-6 && A > 1e-6 ? clamp((B * F - C * E) / D) : 0, t = E > 1e-6 ? (B * s + F) / E : 0;
  if (t < 0) { t = 0; s = A > 1e-6 ? clamp(-C / A) : 0; } else if (t > 1) { t = 1; s = A > 1e-6 ? clamp((B - C) / A) : 0; } out.s = s; out.t = t; p1.copy(a).addScaledVector(v, s); p2.copy(c).addScaledVector(w, t); return p1.distanceTo(p2);
}
const hit = { s: 0, t: 0 };

/** Live wires between buildings. They are announced by a red line, then shot across. Flying into one shocks and slows you; shots, the beam and blows cut them. */
export class Cables {
  constructor(boss) { this.B = boss; this.list = []; }
  get count() { return this.list.filter((c) => c.st < 3).length; }
  /** Finds walls on both sides of the place the hero is heading for. */
  plan(P, n) {
    const { F } = this.B; for (let i = 0, k = 0; i < 70 && k < n; i++) {
      o.copy(P.pos).addScaledVector(P.vel, 0.8); w.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)).normalize(); o.addScaledVector(w, rand(5, 24)); if (o.y < F.height(o.x, o.z) + 2.5 || !F.clear(P.pos, o)) continue;
      u.set(rand(-1, 1), rand(-0.32, 0.32), rand(-1, 1)).normalize(); const f = F.cast(o, u, 62); if (f >= 62) continue; v.copy(u).negate(); const b = F.cast(o, v, 62); if (b >= 62 || f + b < 13) continue; const A = o.clone().addScaledVector(u, f), C = o.clone().addScaledVector(v, b);
      if (this.list.some((c) => c.st < 3 && c.a.distanceTo(A) < 5 && c.b.distanceTo(C) < 5)) continue; if (Math.random() < 0.5) this.list.push({ a: A, b: C, t: -k * 0.07, st: 0, k: 0, cut: 0 }); else this.list.push({ a: C, b: A, t: -k * 0.07, st: 0, k: 0, cut: 0 }); k++;
    }
  }
  snap(c, at, why) { if (c.st > 2) return; c.st = 3; c.t = 0; c.at = c.a.distanceTo(at) / (c.a.distanceTo(c.b) || 1); const g = this.B.g; g.fx.sparks(at, 26, 0x9fe8ff, 13, 0.12); g.fx.flash(at, 1.5, 0x9fe8ff, 0.12); g.sound.play('snap', g.near(at, 120), at); if (why) g.hud.toast(why, true); }
  drop() { for (const c of this.list) if (c.st < 3) this.snap(c, v.copy(c.a).lerp(c.b, 0.5).clone()); }
  clear() { this.list.length = 0; }
  step(dt, P) {
    if (!this.list.length) return; const { g, e } = this.B, S = g.shots.list, ab = g.abilities;
    for (const c of this.list) {
      c.t += dt; if (c.st === 0) { if (c.t > WARN) { c.st = 1; c.t = 0; g.sound.play('harpoon', g.near(c.a, 150) * 0.7, c.a); g.fx.sparks(c.a, 8, 0xffc080, 9); } continue; }
      if (c.st === 1) { c.k = Math.min(1, c.t / 0.22); if (c.k >= 1) { c.st = 2; c.t = 0; g.fx.sparks(c.b, 14, 0xffc080, 10); g.sound.play('spark', g.near(c.b, 110), c.b); } continue; }
      if (c.st === 3) continue; if (c.t > LIVE) { this.snap(c, v.copy(c.a).lerp(c.b, 0.5).clone()); continue; }
      if (Math.random() < 0.02) { o.copy(c.a).lerp(c.b, Math.random()); g.fx.sparks(o, 3, 0x9fe8ff, 5, 0.08); }
      if (!P.dead && between(P.prev, P.pos, c.a, c.b, hit) < 0.95) { const at = p2.clone(); if (P.damage(e.dmg * 0.4, at)) { P.chill = Math.max(P.chill, 1.7); P.energy = Math.max(0, P.energy - 15); P.vel.multiplyScalar(0.3); g.fx.bolt(c.a, P.pos, 0x9fe8ff, 0.4); g.fx.bolt(c.b, P.pos, 0x9fe8ff, 0.4); g.sound.play('zap', 1, at); g.hud.toast('Shocked by a cable'); } this.snap(c, at); continue; }
      if (ab.melee.active && between(P.prev, P.pos, c.a, c.b, hit) < 2.8) { this.snap(c, p2.clone(), 'Cable cut'); g.goals.bump('cut'); continue; }
      if (P.beam && ab.beamEnd && between(P.pos, ab.beamEnd, c.a, c.b, hit) < 0.8) { this.snap(c, p2.clone(), 'Cable cut'); g.goals.bump('cut'); continue; }
      for (const s of S) if (s.own && between(s.prev, s.p, c.a, c.b, hit) < 0.55 + s.size) { this.snap(c, p2.clone(), 'Cable cut'); g.goals.bump('cut'); break; }
    }
    if (this.list.some((c) => c.st === 3 && c.t > 0.55)) this.list = this.list.filter((c) => c.st < 3 || c.t <= 0.55);
  }
}
