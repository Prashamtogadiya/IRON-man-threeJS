import * as THREE from 'three';
import { CITY } from '../config.js';
import { clamp, ease, rand } from '../core/util.js';
import { store } from '../core/save.js';
import { glowOf } from '../enemies/models.js';
import { MISSIONS } from './missions/index.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), DOWN = { x: 0, y: -1, z: 0 };
const PODS = 5, POD_PAY = 60, RUN_PAY = 320, RUN_TIME = 55;

/**
 * Things that happen between rifts and are won by flying, not shooting: escape pods that must be caught before
 * they hit the ground, and a courier drone that must be run down through the streets.
 */
export class Events {
  constructor(game) {
    this.more = []; this.old = [];
    this.g = game; this.kind = null; this.last = null; this.quiet = 0; this.group = new THREE.Group(); game.scene.add(this.group); this.glow = new THREE.MeshBasicMaterial({ color: 0xffc46a });
    const shell = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.35, metalness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.5, metalness: 0.6 }), mk = (geo, mat, y = 0, p) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; p.add(m); return m; };
    const cap = new THREE.CapsuleGeometry(0.85, 1.1, 6, 18), belt = new THREE.CylinderGeometry(0.9, 0.9, 0.16, 20), nose = new THREE.ConeGeometry(0.62, 0.7, 18), fin = new THREE.BoxGeometry(0.1, 0.7, 2.3), win = new THREE.BoxGeometry(0.5, 0.42, 1.76);
    this.pods = Array.from({ length: PODS }, () => { const o = new THREE.Group(); mk(cap, shell, 0, o); mk(belt, dark, -0.35, o); mk(belt, this.glow, 0.42, o).scale.set(0.97, 0.5, 0.97); mk(nose, dark, -1.45, o).rotation.x = Math.PI; mk(fin, dark, 1.1, o); mk(win, this.glow, 0.02, o).scale.set(1, 0.6, 1); o.visible = false; this.group.add(o); return { o, p: new THREE.Vector3(), v: new THREE.Vector3(), on: false, wait: 0 }; });
    const d = this.drone = new THREE.Group(); mk(new THREE.OctahedronGeometry(0.75, 0).scale(1, 0.45, 1.7), dark, 0, d); mk(new THREE.OctahedronGeometry(0.42, 0).scale(1, 0.6, 1.9), this.glow, 0.16, d); mk(new THREE.BoxGeometry(2.9, 0.06, 0.55), shell, 0, d); mk(new THREE.BoxGeometry(0.06, 0.6, 0.6), shell, 0.2, d).position.z = -1; d.visible = false; this.group.add(d); this.dp = new THREE.Vector3(); this.dv = new THREE.Vector3(); this.way = []; this.more = MISSIONS.map((M) => new M(this));
  }
  get active() { return !!this.kind; }
  /** The mission from src/game/missions that is running, if any. */
  get own() { return this.kind && this.more.find((m) => m.id === this.kind); }
  get mood() { return this.own?.mood ?? 'tense'; }
  clear() { this.own?.clear(); this.tail?.clear(); this.tail = null; this.kind = null; this.drone.visible = false; for (const p of this.pods) { p.on = false; p.o.visible = false; } }
  /** Called by the director whenever a rift is due. Returns true when an event takes its place. */
  /** sure: somebody has already called, so something must happen. */
  offer(sure = false) { const { g } = this; if (!sure && (g.save.wins < 1 || this.quiet-- > 0)) return false; if (!sure && ((this.row ?? 0) > 1 || Math.random() > 0.48)) { this.row = 0; return false; } this.row = (this.row ?? 0) + 1; this.quiet = this.more.length ? 0 : 1; /* a little under half, never three in a row */ const l = [['pods', 1], ['runner', 1], ...this.more.filter((m) => m.weight !== 0 && (!m.worlds || m.worlds.includes(g.world.id))).map((m) => [m.id, m.weight ?? 1])], keep = Math.min(5, l.length - 1); for (let n = 0; n < 4; n++) { const o = l.filter(([k]) => !this.old.slice(-keep).includes(k)); let r = rand(o.reduce((a, [, x]) => a + x, 0)); const k = (o.find(([, x]) => (r -= x) <= 0) ?? o[0])[0]; this.old.push(k); if (this.start(k)) return true; } return false; }
  start(k) { this.clear(); const m = this.more.find((q) => q.id === k), ok = m ? m.start() : k === 'pods' ? this.startPods() : this.startRunner(); if (!ok) m?.clear(); if (ok) { this.kind = this.last = k; this.g.sound.play('alert', 0.7); } return ok; }

  // ---------------------------------------------------------------- falling pods
  startPods() {
    const { g } = this, P = g.player.pos; let n = 0; this.saved = this.lost = 0;
    for (const p of this.pods) for (let i = 0; i < 14; i++) {
      const s = g.world.spawnPoint(P, 20, 125), h = g.physics.height(s.x, s.z), y = h + 175 + n * 12; if (g.physics.cast({ x: s.x, y, z: s.z }, DOWN, y - h) < y - h - 4 || this.pods.slice(0, n).some((q) => q.p.distanceTo(v.set(s.x, q.p.y, s.z)) < 24)) continue;
      p.p.set(s.x, y, s.z); p.v.set(0, -15, 0); p.on = true; p.wait = n * 3.4; p.y = h; n++; break;
    }
    this.count = n; if (n < 3) { this.clear(); return false; }
    g.hud.say('Escape pods falling', 'Fly into each pod before it lands'); g.voice.say('rescue', true); return true;
  }
  stepPods(dt) {
    const { g } = this, P = g.player; let left = 0;
    for (const p of this.pods) {
      if (!p.on) continue; left++; if ((p.wait -= dt) > 0) continue; p.p.addScaledVector(p.v, dt); p.v.y = Math.max(p.v.y - 0.9 * dt, -24);
      if (p.p.distanceTo(P.pos) < 4.6 && !P.dead) { this.saved++; p.on = false; const pay = Math.round(POD_PAY * g.world.def.threat); g.save.credits += pay; g.goals.bump('pods'); g.sound.play('catch', 1, null); g.fx.ring(p.p, 6, 0xffd58a); g.fx.flash(p.p, 2.4, 0xffd58a, 0.25); g.fx.sparks(p.p, 30, 0xffd58a, 9); g.hud.toast(`Pod ${this.saved} of ${this.count} safe`, true); g.hud.cash(); P.energy = P.st.energy; if (left > 0) g.voice.say('saved'); }
      else if (p.p.y < p.y + 1.4) { this.lost++; p.on = false; g.fx.explode(p.p, 4.5, 0xffa050); g.sound.play('boom', g.near(p.p, 200), p.p); g.world.blast(p.p, 9, 7); g.hud.toast('A pod was lost'); }
    }
    if (!this.pods.some((p) => p.on)) this.end(this.saved > 0, this.saved === this.count ? Math.round(200 * g.world.def.threat) : 0, `${this.saved} of ${this.count} pods saved`);
  }

  // ---------------------------------------------------------------- courier drone
  /** The next turning point: along a street in the cities, round a wide circle in open country. */
  leg() {
    const { g } = this, W = g.world, a = this.way.at(-1) ?? null, P = CITY.PITCH;
    if (!W.wild) {
      const lim = CITY.HALF - P, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, z]) => Math.abs(a.x + x * P) <= lim && Math.abs(a.z + z * P) <= lim && !(this.dir && x === -this.dir[0] && z === -this.dir[1]) && Math.hypot(a.x + x * P, a.z + z * P) > 40);
      let d = dirs[Math.floor(rand(dirs.length))] ?? [-(this.dir?.[0] ?? 1), -(this.dir?.[1] ?? 0)]; if (this.dir && Math.random() < 0.35 && dirs.some((q) => q[0] === this.dir[0] && q[1] === this.dir[1])) d = this.dir; this.dir = d;
      return new THREE.Vector3(a.x + d[0] * P, clamp(a.y + rand(-16, 16), 10, 62), a.z + d[1] * P);
    }
    this.ang += rand(0.35, 0.75) * this.turn; const r = clamp(Math.hypot(a.x, a.z) + rand(-70, 70), 120, 420), q = new THREE.Vector3(Math.cos(this.ang) * r, 0, Math.sin(this.ang) * r); q.y = g.physics.height(q.x, q.z) + rand(14, 40); for (let i = 0; i < 14 && !(g.physics.castBall(q, v.set(0, 1, 0), 6) >= 6 && g.physics.clear(a, q)); i++) q.y += 9; return q;
  }
  startRunner() {
    const { g } = this, P = g.player.pos, W = g.world, a = P.clone().addScaledVector(g.player.forward(v).setY(0).normalize(), 90), lim = CITY.HALF - CITY.PITCH; this.dir = null;
    if (!W.wild) { const c = W.crossing(clamp(a.x, -lim, lim), clamp(a.z, -lim, lim)); a.set(c.x, clamp(P.y + 10, 16, 50), c.z); } else { this.ang = Math.atan2(a.z, a.x); this.turn = Math.random() < 0.5 ? 1 : -1; a.y = Math.max(P.y + 8, g.physics.height(a.x, a.z) + 18); }
    this.way = [a]; this.dp.copy(a); this.way.push(this.leg()); this.way.push(this.leg()); this.i = 1; this.dv.set(0, 0, 0); this.t = RUN_TIME; this.drone.visible = true; g.hud.say('Courier drone', 'It carries rift data. Catch it before it gets away'); g.voice.say('runner', true); return true;
  }
  stepRunner(dt) {
    const { g } = this, P = g.player, d = this.dp.distanceTo(P.pos), to = v.copy(this.way[this.i]).sub(this.dp), l = to.length(); this.t -= dt;
    if (l < 15) { this.i++; this.way.push(this.leg()); if (this.i > 3) { this.way.shift(); this.i--; } }
    const sp = clamp(60 - d * 0.22, 27, 52); w.copy(to).multiplyScalar(sp / (l || 1)); { const s = this.dv.length(); if (s > 5) { const r = g.physics.castBall(this.dp, v.copy(this.dv).multiplyScalar(1 / s), 22); if (r < 22) w.y += 95 * (1 - r / 22); } } /* a rock on the way: over it */ this.dv.lerp(w, ease(3.4, dt)); this.dp.addScaledVector(this.dv, dt);
    if (d < 5.2 && !P.dead) { g.goals.bump('couriers'); g.fx.explode(this.dp, 4, glowOf(g.world.id)); g.sound.play('catch'); g.slow(0.3); this.end(true, Math.round((RUN_PAY + Math.max(0, this.t) * 5) * g.world.def.threat), 'Courier drone caught'); }
    else if (this.t <= 0 || d > 520) this.end(false, 0, 'The courier drone got away');
  }
  /** tail: a mission that is over, but still to be seen. */
  end(ok, pay, text) {
    const { g } = this, m = this.own; if (m?.after) { this.kind = null; this.tail = m; } else this.clear(); g.director.t = Math.max(g.director.t, rand(7, 12)); g.save.credits += pay; store(g.save); g.hud.cash(); if (m?.card) return m.card(ok, pay, text);
    if (ok) { g.sound.play('win'); g.hud.banner(text, pay ? 'Bonus paid' : 'Every one counts', pay); g.voice.say('done'); } else { g.sound.play('deny'); g.hud.banner(text, 'There will be another'); g.voice.say('fail'); }
  }

  step(dt) { if (this.tail && !this.tail.after(dt)) { this.tail.clear(); this.tail = null; } if (!this.kind) return; if (this.own) { this.own.step(dt); return; } if (this.g.player.dead > 0 && this.kind === 'runner') { this.end(false, 0, 'The courier drone got away'); return; } if (this.kind === 'pods') this.stepPods(dt); else this.stepRunner(dt); }
  /** What the HUD should point at. */
  get marker() {
    if (this.own) return this.own.marker ?? null;
    if (this.kind === 'runner') return { p: this.dp, name: `Courier, ${Math.ceil(this.t)} s` }; if (this.kind !== 'pods') return null;
    let best = null; for (const p of this.pods) if (p.on && p.wait <= 0 && (!best || p.p.y - p.y < best.p.y - best.y)) best = p; return best && { p: best.p, name: `Pod, ${Math.max(0, Math.ceil((best.p.y - best.y) / Math.max(1, -best.v.y)))} s to impact` };
  }
  get all() { if (this.own) return this.own.all ?? []; return this.kind === 'runner' ? [this.dp] : this.kind === 'pods' ? this.pods.filter((p) => p.on && p.wait <= 0).map((p) => p.p) : []; }
  render(dt, t, alpha = 1) {
    this.tail?.render?.(dt, t, alpha); if (!this.kind) return; if (this.own) { this.own.render?.(dt, t, alpha); return; } const { fx } = this.g, n = 1.6 + Math.sin(t * 9) * 0.6; this.glow.color.setRGB(2.6 * n, 1.5 * n, 0.5 * n);
    for (const p of this.pods) { p.o.visible = p.on && p.wait <= 0; if (!p.o.visible) continue; p.o.position.copy(p.p); p.o.rotation.set(Math.sin(t * 2.1 + p.y) * 0.16, t * 0.9, Math.cos(t * 1.7) * 0.16); if (dt > 0 && Math.random() < 34 * dt) { w.copy(p.p).setY(p.p.y + 1.6); fx.smoke.emit(w, rand(-1, 1), 3, rand(-1, 1), 0.16, 0.15, 0.15, rand(1.2, 2.2), rand(1.2, 2.2), 0.3); fx.hot.emit(w, rand(-2, 2), rand(1, 5), rand(-2, 2), 1, 0.45, 0.12, 0.6, 0.4, 0); } }
    if (this.kind === 'runner') { const d = this.drone; d.position.copy(this.dp); if (this.dv.lengthSq() > 1) d.lookAt(w.copy(this.dp).add(this.dv)); if (dt > 0) for (let i = 0; i < 3; i++) fx.hot.emit(w.copy(this.dp).addScaledVector(this.dv, -0.03 - i * dt * 0.33), rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.5, 0.26, 0.08, 0.7, 0.7, 0); }
  }
}
