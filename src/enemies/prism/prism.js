import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand, lerp, smooth } from '../../core/util.js';
import { army } from '../army/kit.js';
import { BLADE, N, RAYS, HUES, prismRig } from './glass.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3(), o = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const ICE = 0xbfe6ff;
/** Rotation with y along this, and z as near as it goes to that. */
const along = (y, z, out) => { Y.copy(y).normalize(); Z.copy(z).addScaledVector(Y, -z.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(Y.y, Y.z, -Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y - Y.x * Y.z)); Z.normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
/** Shortest way from a point to a line between two points. */
const toLine = (p, A, B) => { o.copy(B).sub(A); const s = o.lengthSq() || 1, k = clamp(o.dot(X.copy(p).sub(A)) / s); return p.distanceTo(X.copy(A).addScaledVector(o, k)); };

/**
 * The Prism: a heart of white light in a flower of crystal. It has no body, only light and mirrors.
 * How to beat it: closed, its blades bend your shots away. It has to open to use its light, and it stands bare while its blades are away: hit it then.
 * shapes: bud (closed, it flies), spectrum (a fan of rays that shuts like scissors), lances (its blades fly at you one by one and get stuck),
 * mirrors (its light jumps from blade to blade around you), drill (it dives at you), cage (blades close in on you), beacon (rays in every direction), bare (it lost hold).
 */
export class Prism {
  constructor(e, E) {
    e.wind = 0; this.e = e; this.E = E; this.g = E.g; this.F = E.g.physics; this.H = e.pos.clone(); this.H0 = this.H.clone(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.aim = new THREE.Vector3(0, 0, 1); this.mode = 'bud'; this.t = 0; this.last = this.last2 = ''; this.size = 0.1; this.glow = 0.4; this.open = 0; this.openTo = 0; this.spin = 0; this.roll = 0.5; this.dead = 0; this.lost = 0; this.out = new THREE.Vector3(); this.high = 9;
    this.L = BLADE.map((z, i) => { const p = e.pos.clone().add(v.randomDirection().multiplyScalar(rand(14, 30))), r = new THREE.Quaternion().random(); return { i, r: (z[0] + z[1] * 0.45) * 0.95, p, p0: p.clone(), q: r, q0: r.clone(), v: new THREE.Vector3(), T: new THREE.Vector3(), Q: new THREE.Quaternion(), w: new THREE.Vector3(), mode: 'on', soft: 1, t: 0, k: 0, hot: 0, max: (90 + i * -2) * Math.sqrt(E.g.world.def.threat), hp: 0 }; }); for (const s of this.L) s.hp = s.max;
    this.rays = Array.from({ length: RAYS }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), a0: new THREE.Vector3(), b0: new THREE.Vector3(), d: new THREE.Vector3(), w: 0.1, k: 0, to: 0, c: HUES[7], on: false, fx: 0 }));
    e.ws = [...this.L.map((s) => ({ p: s.p, r: s.r, weak: false })), { p: this.H, r: 1.7, weak: true }]; e.cd = 3; e.height = 9; this.sound('shard', 1, 260); this.say('The Prism', 'Closed, it bends your shots away. Hit the white heart when it opens');
  }
  say(t, x) { this.told ??= {}; if (!this.told[t]) { this.told[t] = 1; this.g.hud.say(t, x, true); } }
  sound(n, vol, range = 200, p = this.H) { this.g.sound.play(n, vol * this.g.near(p, range), p); }
  hear(k, p, range = 110) { const P = this.g.player; P.shake = Math.max(P.shake, k * this.g.near(p, range)); }
  get bare() { return this.open > 0.55 || this.mode === 'bare' || this.L.filter((s) => s.mode === 'on' && s.i < 12).length < 6; }

  // ---------------------------------------------------------------- every tick
  step(dt, P) {
    const { e } = this; this.t += dt; this.H0.copy(this.H); for (const s of this.L) { s.p0.copy(s.p); s.q0.copy(s.q); } for (const r of this.rays) { r.a0.copy(r.a); r.b0.copy(r.b); r.to = 0; }
    this.size += (1 - this.size) * ease(1.6, dt); this.open += (this.openTo - this.open) * ease(this.openTo > this.open ? 5 : 3, dt); this.glow += ((this.bare ? 1 : 0.45) + e.wind * 0.7 - this.glow) * ease(4, dt); this.spin += dt * this.roll; this.roll += (0.5 + 0.2 * e.stage - this.roll) * ease(1.5, dt);
    this['m_' + this.mode](dt, P); this.blades(dt, P); this.light(dt, P); e.pos.copy(this.H); e.vel.copy(this.vel); e.spd = this.vel.length(); e.yaw = Math.atan2(this.aim.x, this.aim.z); if (this.bare) e.open = Math.max(e.open, 0.05); this.e.ws[N].r = this.bare ? 2.1 : 1.3;
    if (Math.random() < 0.25 * this.g.fx.scale && this.g.near(this.H, 120) > 0) { v.copy(this.H).add(w.randomDirection().multiplyScalar(2.5)); const c = HUES[Math.floor(rand(7))]; this.g.fx.hot.emit(v, w.x, w.y + 0.5, w.z, c[0], c[1], c[2], rand(0.6, 1.4), rand(0.05, 0.12), -0.3); }
  }
  form(mode) { this.mode = mode; this.t = 0; this.n = 0; this.k = 0; this.cool = 0; this.over = 0; this.hitP = false; this.e.wind = 0; this.e.line = 0; this.e.state = 'move'; for (const s of this.L) if (s.mode === 'on') { s.soft = 1; s.t = 0; } this.sound('shard', 0.7); }
  /** Back to the closed bud. */
  rest(cd = 1.5) { const { e } = this; for (const s of this.L) if (['mirror', 'cage', 'crown'].includes(s.mode)) this.back(s); if (this.mode !== 'bud') this.form('bud'); this.openTo = 0; e.wind = 0; e.line = 0; e.state = 'move'; e.cd = rand(cd, cd * 1.4) / (0.8 + e.stage * 0.2); }
  back(s) { s.mode = 'on'; s.soft = 1; s.t = 0; }
  /** Looks at a point; rate in radians a second. */
  face(p, rate, dt) { v.copy(p).sub(this.H).normalize(); const c = clamp(this.aim.dot(v), -1, 1), an = Math.acos(c); if (an > 1e-3) { if (an > 3) v.x += 0.1; this.aim.lerp(v, clamp((rate * dt) / an)).normalize(); } }
  /** Flies around the hero at this distance and height, and keeps off the walls. */
  fly(dt, P, far, up, speed = 9) {
    const { e, F } = this, y0 = F.height(this.H.x, this.H.z); w.copy(this.H).sub(P.pos).setY(0); const d = w.length() || 1; w.multiplyScalar(1 / d); a.set(w.z, 0, -w.x).multiplyScalar(e.dir * speed * 0.6).addScaledVector(w, clamp(far - d, -speed * (d > 90 ? 4 : 1.4), speed)); a.y = clamp((Math.max(y0 + 8, Math.min(P.pos.y + up, y0 + 60)) - this.H.y) * 0.9, -12, 12);
    this.vel.lerp(a, ease(2.2, dt)); this.move(dt, 6);
    if (d > 200) { this.g.fx.ring(this.H, 10, ICE); const s = this.g.world.spawnPoint(P.pos, 40, 80); this.H.set(s.x, F.height(s.x, s.z) + 18, s.z); this.H0.copy(this.H); for (const x of this.L) if (x.mode === 'on') { x.p.copy(this.H).add(v.randomDirection().multiplyScalar(6)); x.p0.copy(x.p); } this.vel.set(0, 0, 0); this.g.fx.flash(this.H, 9, ICE, 0.2); this.sound('blink', 1, 260); }
  }
  move(dt, r) { const s = this.vel.length(); if (s > 0.3) { v.copy(this.vel).multiplyScalar(1 / s); const h = this.F.castNormal(this.H, v, r + s * dt); if (h) { w.set(h.n.x, h.n.y, h.n.z); const k = this.vel.dot(w); if (k < 0) this.vel.addScaledVector(w, -k * 1.1 + 2); this.e.dir *= Math.random() < 0.06 ? -1 : 1; } } this.H.addScaledVector(this.vel, dt); const lo = this.F.height(this.H.x, this.H.z) + 4; if (this.H.y < lo) { this.H.y += (lo - this.H.y) * ease(6, dt); this.vel.y = Math.max(0, this.vel.y); } }

  // ---------------------------------------------------------------- bud
  m_bud(dt, P) {
    const { e } = this; this.fly(dt, P, 34, 5, 10); this.face(P.pos, 2.4, dt); this.flower(); this.openTo = 0; if (this.t > 0.9 && e.cd <= 0 && !P.dead && e.dist < 140) this.choose(P);
  }
  choose(P) {
    const S = this.e.stage, see = this.F.clear(this.H, P.pos), many = this.L.filter((s) => s.mode === 'on').length, T = [['spectrum', see ? 2.6 : 0.6], ['lances', see && many > 11 ? 2.6 : 0], ['mirrors', many > 11 ? 2.4 : 0], ['drill', see ? 2.2 : 0], ['cage', S > 1 && many > 13 ? 2.3 : 0], ['beacon', S > 2 ? 2.6 : 0]].filter((x) => x[1] > 0 && x[0] !== this.last); this.used ??= {}; const least = Math.min(...T.map((x) => this.used[x[0]] ?? 0)); for (const x of T) { if (x[0] === this.last2) x[1] *= 0.2; x[1] /= (1 + (this.used[x[0]] ?? 0) - least) ** 2; } // what it has not done for long comes first
    let r = rand(T.reduce((n, x) => n + x[1], 0)), id = T[0][0]; for (const x of T) if ((r -= x[1]) <= 0) { id = x[0]; break; } this.begin(id);
  }
  begin(id) {
    this.last2 = this.last; this.last = id; (this.used ??= {})[id] = (this.used[id] ?? 0) + 1; this.E.tell(this.e, { spectrum: 'Spectrum', lances: 'Lances', mirrors: 'Mirrors', drill: 'Drill', cage: 'Cage', beacon: 'Beacon' }[id]); this.form(id); this.flat = Math.random() < 0.5;
    const T = { spectrum: ['The fan shuts on you', 'Leave the plane of the rays before they meet'], lances: ['It throws its blades', 'Turn at the last moment. Blades stuck in a wall leave the heart bare'], mirrors: ['Light jumps between the mirrors', 'Thin lines show the way it will take. Break a mirror and it ends there'], drill: ['It dives at you', 'Turn hard with a wall behind you'], cage: ['The blades close in', 'Fly out between two of them, or break one'], beacon: ['Rays in every direction', 'Get behind something solid, or move with the rays'] }[id]; this.say(...T);
  }
  /** Places of the blades as a flower: closed over the heart at 0, flat and wide at 1. */
  flower(twist = this.spin) {
    along(UP, this.aim, q); l.set(this.aim.z, 0, -this.aim.x); if (l.lengthSq() < 1e-4) l.set(1, 0, 0); l.normalize(); u.crossVectors(this.aim, l).normalize(); const k = this.open;
    for (const s of this.L) { if (s.mode !== 'on') continue; const g = Math.floor(s.i / 6), c = ((s.i % 6) + (g === 1 ? 0.5 : 0)) * 1.0472 + twist * (g === 2 ? -1.3 : 1), th = g === 0 ? lerp(0.3, 1.45, k) : g === 1 ? lerp(0.55, 1.05, k) : lerp(2.75, 2.2, k), R = g === 0 ? lerp(1.5, 1.7, k) : g === 1 ? lerp(1.9, 2.3, k) : 0.9, len = BLADE[s.i][1]; a.copy(l).multiplyScalar(Math.cos(c)).addScaledVector(u, Math.sin(c)); b.copy(a).multiplyScalar(Math.sin(th)).addScaledVector(this.aim, Math.cos(th)); s.T.copy(this.H).addScaledVector(a, R).addScaledVector(this.aim, g === 0 ? lerp(-2.4, -0.4, k) : g === 1 ? lerp(-1.7, 0.6, k) : -1.6).addScaledVector(b, len * 0.9); along(b, a, s.Q); }
  }

  // ---------------------------------------------------------------- rays
  /** Sets a ray for this tick. Without a wall in the way it reaches as far as it is told. */
  cast(i, from, dir, k, width, hue, len = 170) { const r = this.rays[i]; if (!r.on) r.fresh = true; r.on = true; const d = this.F.cast(from, dir, len); r.wall = d < len; r.a.copy(from); r.b.copy(from).addScaledVector(dir, Math.min(len, d)); r.d.copy(dir); r.to = k; r.w = width; r.c = HUES[hue]; return r; }
  light(dt, P) {
    const { e, g } = this; let any = 0; this.sore = Math.max(0, (this.sore ?? 0) - dt); for (const r of this.rays) {
      if (r.fresh) { r.a0.copy(r.a); r.b0.copy(r.b); r.fresh = false; } r.k += (r.to - r.k) * ease(r.to > r.k ? 24 : 14, dt); if (!r.to) { r.on = false; continue; } if (r.to < 0.5) continue; any = Math.max(any, r.to);
      if (r.wall && (r.fx -= dt) <= 0) { r.fx = 0.07; if (g.near(r.b, 110) > 0) { g.fx.sparks(r.b, 3, 0xffffff, 9, 0.1); g.fx.burn(r.b, r.d, 0xffd9a0, 0.7, 1); } }
      if (this.sore <= 0 && !P.dead && toLine(P.pos, r.a, r.b) < 0.75 + r.w) { this.sore = 0.4; if (P.damage(e.dmg * r.dmg, r.a, 9)) { g.fx.sparks(P.pos, 14, 0xffffff, 12); this.sound('zap', 0.9, 200, P.pos); } }
    }
    if (any && (this.hum = (this.hum ?? 0) - dt) <= 0) { this.hum = 0.34; this.sound('ray', 0.5 * any, 170); } if (any) this.hear(0.1 * any, this.H, 60);
  }

  // ---------------------------------------------------------------- spectrum: a fan of rays that shuts
  m_spectrum(dt, P) {
    const { e } = this, warm = 1.15, shut = 2.5 - e.stage * 0.15, end = warm + shut, two = e.stage > 1; this.vel.multiplyScalar(Math.exp(-2 * dt)); this.move(dt, 6); this.openTo = 1; this.flower(this.spin); this.roll = 2.2; e.wind = clamp(this.t / warm); this.face(P.pos, this.t < warm - 0.3 ? 1.6 : this.t < warm + 0.12 || this.t > end - 0.5 ? 0 : 0.3 + 0.06 * e.stage, dt); /* it holds still just before it fires and just before it shuts: time to get away */ if (!this.n) { this.n = 1; this.sound('charge', 1, 260); }
    if (this.t > warm && this.n === 1) { this.n = 2; this.sound('lance', 1, 280); this.g.fx.flash(this.H, 6, 0xffffff, 0.15); this.g.fx.light(this.H, 0xffffff, 200); }
    if (this.t < end + 0.32) { const k = clamp((this.t - warm) / shut), half = lerp(0.95, 0, smooth(k)), last = this.t > end - 0.12, many = e.stage > 2 ? 7 : 5; l.set(this.aim.z, 0, -this.aim.x).normalize(); u.crossVectors(this.aim, l).normalize(); a.copy(this.H).addScaledVector(this.aim, 2.2); let z = 0; for (const flat of two ? [true, false] : [this.flat]) for (let i = 0; i < many; i++) { const x = (i / (many - 1)) * 2 - 1, an = x * half; b.copy(this.aim).multiplyScalar(Math.cos(an)).addScaledVector(flat ? l : u, Math.sin(an)); const r = this.cast(z++, a, b, this.t < warm ? 0.12 : last ? 1.7 : 1, this.t < warm ? 0.05 : last ? 0.55 : 0.2, last ? 7 : many === 5 ? [0, 2, 3, 4, 6][i] : i); r.dmg = last ? 0.95 : 0.4; } if (last && this.n === 2) { this.n = 3; this.sound('huge', 0.6, 260); this.hear(0.5, this.H); } return; }
    if (this.t > end + 2) this.rest(1.6);
  }

  // ---------------------------------------------------------------- lances: its blades, one after another
  m_lances(dt, P) {
    const { e, g } = this, many = [7, 10, 12][e.stage - 1], warm = 1.1; this.fly(dt, P, 42, 8, 7); this.face(P.pos, 2.6, dt); this.openTo = 1; this.flower();
    along(UP, this.aim, q); l.set(this.aim.z, 0, -this.aim.x).normalize(); u.crossVectors(this.aim, l).normalize(); for (const s of this.L) if (s.i < 12 && s.mode === 'on') { const c = (s.i / 12) * 6.2832 + this.spin * 0.7; s.T.copy(this.H).addScaledVector(l, Math.cos(c) * 6.4).addScaledVector(u, Math.sin(c) * 6.4).addScaledVector(this.aim, 1.5); b.copy(P.pos).sub(s.T).normalize(); along(b, a.copy(s.T).sub(this.H), s.Q); }
    e.wind = this.over ? 0 : clamp(this.t / warm); if (this.t < warm || P.dead) { if (this.t > 9) this.rest(1); return; }
    if (this.k < many && (this.cool -= dt) <= 0) { const s = this.L.filter((x) => x.i < 12 && x.mode === 'on' && !(x.aim > 0)).sort((x, y) => x.i * 7 % 12 - y.i * 7 % 12)[0]; if (!s) { this.k = many; return; } this.cool = 0.4 - e.stage * 0.04; this.k++; s.aim = 0.34; s.hot = 1; this.sound('tell', 0.5, 170, s.p); }
    for (const s of this.L) if (s.aim > 0) { s.aim -= dt; s.hot = 1.6; if (s.aim <= 0) { this.E.predict(s.p, 88, v, 0.7 + 0.08 * e.stage); v.sub(s.p).normalize(); s.mode = 'lance'; s.t = 0; s.done = false; s.v.copy(v).multiplyScalar(88); this.sound('blade', 0.9, 190, s.p); this.sound('whoosh', 0.7, 190, s.p); g.fx.flash(s.p, 2, ICE); g.fx.ring(s.p, 2.6, ICE, v, 0.25); } }
    if (this.k >= many && !this.over && !this.L.some((s) => s.mode === 'lance' || s.aim > 0)) { this.over = this.t; const st = this.L.filter((s) => s.mode === 'stuck').length; if (st > 3) g.hud.toast('Its blades are stuck. The heart is bare', true); } if (this.over && this.t > this.over + 2.6) this.rest(1.4);
  }

  // ---------------------------------------------------------------- mirrors: light that jumps from blade to blade
  m_mirrors(dt, P) {
    const { e, F, g } = this, many = 4 + e.stage, warm = 1.05, lit = 0.42, one = warm + lit + 0.35; this.fly(dt, P, 40, 12, 5); this.face(P.pos, 2, dt); this.openTo = 0.75; this.flower();
    if (this.k < 2 + e.stage && (this.t < 0.02 || this.t > this.next)) { // new places: a star around the hero, so that the light has to cross the middle
      this.next = this.t + one + (this.k ? 0 : 0.5); this.fire = this.next - lit - 0.35; this.shown = this.fire - warm * 0.8; this.k++; this.lit = false; this.set ??= []; this.set = this.set.filter((s) => s.mode === 'mirror'); for (const s of this.L) if (this.set.length < many && s.i < 12 && s.mode === 'on') { s.mode = 'mirror'; s.hp = s.max; s.t = 0; this.set.push(s); }
      E3.copy(P.pos).addScaledVector(P.vel, 0.5); const turn = rand(6.28), n = this.set.length; this.set.forEach((s, i) => { const c = turn + ((i * 2 + (n % 2 ? 0 : i >= n / 2 ? 1 : 0)) % n) * (6.2832 / n), R = rand(13, 19); v.set(Math.cos(c), rand(-0.22, 0.34), Math.sin(c)); const d = F.cast(E3, v, R + 1.5); s.T.copy(E3).addScaledVector(v, Math.min(R, Math.max(4, d - 1.5))); s.T.y = Math.max(s.T.y, F.height(s.T.x, s.T.z) + 2.4); }); this.sound('scan', 0.8);
    }
    const S = (this.set ?? []).filter((s) => s.mode === 'mirror'); e.wind = this.lit ? 0 : clamp((this.t - this.shown) / warm);
    if (S.length && this.t > this.shown && this.t < this.fire + lit) { const hot = this.t > this.fire; if (hot && !this.lit) { this.lit = true; this.sound('lance', 1, 260); this.sound('lasers', 0.8, 260); for (const s of S) { g.fx.flash(s.p, 2.4, 0xffffff, 0.12); s.hot = 2; } }
      a.copy(this.H); let z = 0; for (const s of [...S, null]) { b.copy(s ? s.p : v.copy(a).add(E3.clone().sub(a).multiplyScalar(4))).sub(a); const len = b.length(); if (len < 0.5) continue; b.multiplyScalar(1 / len); const r = this.cast(z, a, b, hot ? 1.15 : 0.14, hot ? 0.3 : 0.05, s ? z % 7 : 7, s ? len : 120); r.dmg = 0.7; if (s) { r.wall = r.wall && r.b.distanceTo(s.p) > 1.5; if (r.wall) break; } a.copy(r.b); z++; } }
    for (let i = 0; i < S.length; i++) { const s = S[i], p = i ? S[i - 1].p : this.H, n = S[i + 1]?.p ?? P.pos; v.copy(p).sub(s.p).normalize(); w.copy(n).sub(s.p).normalize(); v.add(w); if (v.lengthSq() < 0.01) v.copy(UP); along(UP, v, s.Q); s.hot = Math.max(s.hot, 0.5); }
    if (this.k >= 2 + e.stage && this.t > this.next) { if (!this.over) { this.over = this.t; for (const s of S) this.back(s); } this.openTo = 1; if (this.t > this.over + 2.2) this.rest(1.4); }
  }

  // ---------------------------------------------------------------- drill: all of it, point first
  m_drill(dt, P) {
    const { e, g, F } = this; along(UP, this.aim, q); l.set(this.aim.z, 0, -this.aim.x).normalize(); u.crossVectors(this.aim, l).normalize(); this.openTo = this.stuck ? 1 : 0;
    if (this.stuck) { this.flower(this.spin); this.vel.set(0, 0, 0); if (this.t > this.stuck + 3.4) { this.stuck = 0; this.vel.copy(this.out).multiplyScalar(12); this.rest(1.3); } else if (Math.random() < 0.1) { this.g.fx.sparks(v.copy(this.H).addScaledVector(this.aim, 3), 6, ICE, 9); this.hear(0.12, this.H, 50); } return; }
    const wound = clamp(this.t / 0.9); this.roll = lerp(1, 17, wound); for (const s of this.L) { const g_ = Math.floor(s.i / 6), c = ((s.i % 6) + g_ * 0.33) * 1.0472 + this.spin, y = [3.6, 0.2, -2.6][g_], R = [1.15, 2.3, 2.7][g_], th = [0.24, 0.3, 0.2][g_]; a.copy(l).multiplyScalar(Math.cos(c)).addScaledVector(u, Math.sin(c)); b.copy(this.aim).multiplyScalar(Math.cos(th)).addScaledVector(a, -Math.sin(th)); s.T.copy(this.H).addScaledVector(a, R).addScaledVector(this.aim, y); along(b, a, s.Q); s.hot = Math.max(s.hot, 0.4 * wound); }
    if (!this.n) { e.wind = wound; e.state = 'aim'; e.line = 1; this.fly(dt, P, 40, 4, 5); this.E.predict(this.H, 80, (e.at ??= new THREE.Vector3()), 0.75); this.face(e.at, 6, dt); if (this.t > (this.k ? 0.85 : 1.25)) { this.n = 1; e.line = 0; e.wind = 0; e.state = 'move'; this.v = 24; this.gone = 0; this.hitP = false; this.sound('whoosh', 1, 280); this.sound('screech', 0.8, 260); this.hear(0.3, this.H); } return; }
    this.v += (86 - this.v) * ease(4, dt); this.gone += this.v * dt; const past = v.copy(P.pos).sub(this.H).dot(this.aim) < 0; if (!past) this.face(P.pos, 0.5 + 0.12 * e.stage, dt); else if (this.H.y - F.height(this.H.x, this.H.z) < 16) { this.aim.y -= 2.4 * dt; this.aim.normalize(); } this.roll = 17; this.vel.copy(this.aim).multiplyScalar(this.v); const h = F.castNormal(this.H, this.aim, this.v * dt + 5);
    if (h) { w.set(h.n.x, h.n.y, h.n.z); v.copy(this.H).addScaledVector(this.aim, h.t); this.H.addScaledVector(this.aim, Math.max(0, h.t - 4.6)); this.out.copy(w); this.stuck = this.t; this.n = 2; this.vel.set(0, 0, 0); this.roll = 0; g.fx.impact(v, w, 6, ICE); g.fx.crack(v, 5); g.world.blast(v, 10, 13); this.sound('crash', 1, 300, v); this.sound('glass', 1, 300, v); this.hear(0.9, v, 130); g.hud.toast('It is stuck in the wall. The heart is bare', true); g.goals.bump('bait'); if (e.dist < 60) g.slow(0.3); this.E.damage(e, e.max * 0.03, this.H, 'crash'); return; }
    this.H.addScaledVector(this.vel, dt); if (Math.random() < 0.7) g.fx.sparks(v.copy(this.H).addScaledVector(this.aim, -4), 3, ICE, 6, 0.1); if (!this.hitP && toLine(P.pos, a.copy(this.H).addScaledVector(this.aim, -4), b.copy(this.H).addScaledVector(this.aim, 7)) < 3) { this.hitP = true; if (P.damage(e.dmg * 1.15, this.H, 34)) this.sound('smash', 1); }
    if (past ? this.gone > 110 || this.H.distanceTo(P.pos) > 56 : this.gone > 160) { this.vel.multiplyScalar(0.3); if (++this.k < e.stage) { this.n = 0; this.t = 0; } else this.rest(1.7); }
  }

  // ---------------------------------------------------------------- cage: the blades close in from all sides
  m_cage(dt, P) {
    const { e, g, F } = this, warm = 1.3, shut = 3.6 - e.stage * 0.25, many = 14; this.fly(dt, P, 38, 10, 5); this.face(P.pos, 2, dt); this.openTo = 1; this.flower(); const C = (this.C ??= new THREE.Vector3());
    if (!this.n) { this.n = 1; C.copy(P.pos); this.turn = rand(6.28); this.set = this.L.filter((s) => s.mode === 'on').slice(0, many); for (const s of this.set) { s.mode = 'cage'; s.hp = s.max; s.t = 0; s.hit = false; } this.sound('charge', 1, 240); }
    const live = this.set.filter((s) => s.mode === 'cage'), k = clamp((this.t - warm) / shut), R = lerp(17, 3, k * k * (3 - 2 * k)), room = this.t < warm ? 9 : 1.5 + 3 * (1 - k); if (!this.over) { v.copy(P.pos).sub(C); const d = v.length(); if (d < R + 3) C.addScaledVector(v, clamp((room * dt) / Math.max(d, 0.1))); e.wind = clamp(this.t / (warm + shut)); this.turn += dt * (0.35 + k * 1.2);
      this.set.forEach((s, i) => { if (s.mode !== 'cage') return; const y = 1 - (2 * (i + 0.5)) / many, r = Math.sqrt(1 - y * y), c = i * 2.39996 + this.turn; v.set(Math.cos(c) * r, y, Math.sin(c) * r); s.T.copy(C).addScaledVector(v, R); s.T.y = Math.max(s.T.y, F.height(s.T.x, s.T.z) + 0.6); along(a.copy(v).multiplyScalar(-1), UP, s.Q); s.hot = 0.25 + k; if (this.t > warm && !s.hit && P.pos.distanceTo(s.p) < s.r * 0.7 + 0.5) { s.hit = true; P.damage(e.dmg * 0.35, s.p, 10); this.sound('slash', 0.8, 150, s.p); } });
      if ((this.cool -= dt) < 0) { this.cool = lerp(0.5, 0.12, k); this.sound('tick', 0.6, 120, C); }
      if (this.t > warm + shut) { this.over = this.t; const d = P.pos.distanceTo(C), all = live.length > 5; g.fx.impact(C, UP, 5, ICE); g.fx.ring(C, 12, ICE); g.fx.light(C, 0xffffff, 260); g.world.blast(C, 6, 9); this.sound('glass', 1, 240, C); this.sound('smash', 1, 240, C); this.hear(0.7, C, 90); if (d < 5 && all) P.damage(e.dmg * 1.3, C, 26); else { g.goals.bump('shaken'); } for (const s of live) { s.v.copy(s.p).sub(C).normalize().multiplyScalar(-rand(6, 12)); s.mode = 'loose'; s.t = 0; s.w.randomDirection().multiplyScalar(rand(3, 9)); } } }
    else if (this.t > this.over + 2.8) this.rest(1.5);
  }

  // ---------------------------------------------------------------- beacon: rays in every direction
  m_beacon(dt, P) {
    const { e } = this, warm = 1.6, last = 5.2, many = 12; this.openTo = 1; this.roll = 3; const y0 = this.F.height(this.H.x, this.H.z), on = this.t > warm && this.t < warm + last; v.set(0, clamp(Math.max(P.pos.y + 1, y0 + 9) - this.H.y, -9, 9), 0); this.vel.lerp(v, ease(2, dt)); this.move(dt, 6); this.flower(); this.face(P.pos, 1.2, dt);
    for (const s of this.L) if (s.mode === 'on') { const g_ = s.i % 3, i = Math.floor(s.i / 3), c = i * 1.0472 + this.spin * (g_ ? -0.6 : 0.6); a.set(Math.cos(c), 0, Math.sin(c)); b.set(-a.z, 0, a.x); q.setFromAxisAngle(v.set(g_ === 0 ? 1 : 0.4, 0, g_ === 2 ? 1 : 0.2).normalize(), g_ * 1.05 + 0.2 * Math.sin(this.t)); a.applyQuaternion(q); b.applyQuaternion(q); s.T.copy(this.H).addScaledVector(a, 5.4 + g_ * 0.9); along(b, a, s.Q); }
    e.wind = on ? 1 : clamp(this.t / warm) * (this.t < warm ? 1 : 0); if (!this.n) { this.n = 1; this.sound('charge', 1, 300); this.sign = Math.random() < 0.5 ? -1 : 1; } if (on && this.n === 1) { this.n = 2; this.sound('huge', 0.7, 300); this.sound('lance', 1, 300); this.g.fx.flash(this.H, 10, 0xffffff, 0.2); this.g.fx.light(this.H, 0xffffff, 400); }
    if (this.t < warm + last) { const s = this.t < warm ? 0 : this.t - warm, t = this.sign * (s * 0.36 + 0.09 * Math.sin(s * 1.3)); f.copy(P.pos).sub(this.H); const base = this.base ??= Math.atan2(f.x, f.z) + 0.26; for (let i = 0; i < many; i++) { const low = i % 2, c = base + (i / many) * 6.2832 + t * (low ? 1 : 1.0), el = (low ? 1 : -1) * 0.16 + 0.22 * Math.sin(s * 0.8 + i * 2.1); b.set(Math.sin(c) * Math.cos(el), Math.sin(el) * 0.6 + clamp(f.y / 60, -0.5, 0.5), Math.cos(c) * Math.cos(el)).normalize(); const r = this.cast(i, a.copy(this.H).addScaledVector(b, 1.6), b, on ? 1 : 0.13, on ? 0.26 : 0.05, i % 7, 150); r.dmg = 0.45; } return; }
    this.base = null; if (this.t > warm + last + 2.4) this.rest(1.5);
  }

  // ---------------------------------------------------------------- it loses hold
  burst(T, n = null) { const { g } = this; this.form('bare'); this.bareT = T; this.openTo = 1; this.stuck = 0; this.base = null; this.sound('glass', 1, 280); this.sound('boom', 0.8, 260); g.fx.flash(this.H, 12, 0xffffff, 0.2); g.fx.ring(this.H, 18, ICE); g.fx.light(this.H, 0xffffff, 340); for (const s of this.L) if (s.mode !== 'gone') { v.copy(s.p).sub(this.H).normalize(); s.mode = 'loose'; s.t = 0; s.aim = 0; s.v.copy(v).multiplyScalar(rand(9, 18)); s.v.y += rand(2, 9); if (n) s.v.addScaledVector(n, 8); s.w.randomDirection().multiplyScalar(rand(3, 9)); } }
  m_bare(dt, P) { const { e } = this, y = this.F.height(this.H.x, this.H.z); this.vel.set(Math.sin(this.t * 1.3) * 2, clamp(y + 5 + Math.sin(this.t * 2) * 0.5 - this.H.y, -9, 4), Math.cos(this.t * 1.1) * 2); this.move(dt, 3); this.face(P.pos, 1, dt); this.flower(); this.roll = 2; if (Math.random() < 0.12) this.g.fx.bolt(this.H, v.randomDirection().multiplyScalar(4).add(this.H), 0xffffff, 0.15); if (this.t > this.bareT) { for (const s of this.L) if (s.mode === 'loose') this.back(s); this.rest(1.4); this.g.fx.ring(this.H, 12, ICE); this.sound('warp', 0.8); if (P.pos.distanceTo(this.H) < 8) P.damage(e.dmg * 0.35, this.H, 24); } }

  // ---------------------------------------------------------------- blades
  blades(dt, P) {
    const { g, F } = this, G = 22 * g.world.def.gravity; for (const s of this.L) {
      s.t += dt; s.hot += ((this.bare ? 0.35 : 0.08) + this.e.wind * 0.35 - s.hot) * ease(3, dt); const len = BLADE[s.i][1];
      if (s.mode === 'on' || s.mode === 'mirror' || s.mode === 'cage') { s.k = Math.min(1, s.k + dt * 1.6); v.copy(s.T).sub(s.p); const d = v.length(); const on = s.mode === 'on', far = clamp(d / 30), k = !on ? clamp((58 * dt) / Math.max(d, 1e-3) + ease(7, dt)) : !s.soft ? 1 : clamp(ease(4, dt) + (s.t / (0.8 + far * 0.7)) ** 3); s.p.addScaledVector(v, k); s.q.slerp(s.Q, on ? Math.max(k, ease(6, dt)) : ease(16, dt)); if (on && k >= 1) s.soft = 0; if (s.mode === 'on') s.hp = Math.min(s.max, s.hp + dt * 20); }
      else if (s.mode === 'lance') {
        v.copy(s.v).normalize(); if (s.t < 0.75 && !P.dead) { w.copy(P.pos).sub(s.p).normalize(); const c = clamp(v.dot(w), -1, 1), an = Math.acos(c); if (an < 1 && an > 1e-3) { v.lerp(w, clamp(((0.55 + 0.2 * this.e.stage) * dt) / an)).normalize(); s.v.copy(v).multiplyScalar(88); } } along(v, UP, s.q); s.hot = 1.5; const step = 88 * dt, h = F.castNormal(a.copy(s.p).addScaledVector(v, len * 0.5), v, step + len * 0.4);
        if (!s.done && !P.dead && toLine(P.pos, s.p0, b.copy(s.p).addScaledVector(v, len)) < 1.1 + BLADE[s.i][0] * 0.5) { s.done = true; if (P.damage(this.e.dmg * 0.6, s.p, 20)) { this.sound('slash', 1, 200, s.p); this.shatter(s, v.clone().negate()); continue; } }
        if (h) { w.set(h.n.x, h.n.y, h.n.z); s.p.addScaledVector(v, Math.max(0, h.t - len * 0.1)); b.copy(s.p).addScaledVector(v, len * 0.8); s.mode = 'stuck'; s.t = 0; s.shake = 1; g.fx.impact(b, w, 2.2, ICE); g.fx.burn(b, v, 0xbfe6ff, 0.8); g.world.blast(b, 3, 6); this.sound('ice', 0.9, 190, b); this.sound('stone', 0.6, 170, b); this.hear(0.25, b, 45); if (P.pos.distanceTo(b) < 26 && w.y < 0.5) g.goals.bump('shaken'); }
        else { s.p.addScaledVector(s.v, dt); if (Math.random() < 0.6) g.fx.hot.emit(s.p, rand(-1, 1), rand(-1, 1), rand(-1, 1), ...HUES[s.i % 7], 0.35, 0.1, 0); if (s.t > 2.2) this.back(s); }
      } else if (s.mode === 'stuck') { s.shake *= Math.exp(-5 * dt); s.q.premultiply(q.setFromAxisAngle(v.set(1, 0, 0), Math.sin(s.t * 70) * 0.03 * s.shake)); s.hot = Math.max(s.hot, 0.8 - s.t * 0.3); if (s.t > 3.6) this.shatter(s); }
      else if (s.mode === 'loose') { s.v.y -= G * dt * (this.dead ? 1 : 0.6); const sp = s.v.length(); if (sp > 0.4) { v.copy(s.v).multiplyScalar(1 / sp); const h = F.castNormal(s.p, v, sp * dt + s.r * 0.5); if (h) { w.set(h.n.x, h.n.y, h.n.z); const k = s.v.dot(w); if (this.dead && k < -5) { this.shatter(s, w.clone()); continue; } if (k < 0) { if (k < -4) this.sound('shard', 0.6, 120, s.p); s.v.addScaledVector(w, -1.35 * k).multiplyScalar(0.7); s.w.multiplyScalar(0.6); } } } s.p.addScaledVector(s.v, dt); const lo = F.height(s.p.x, s.p.z) + 0.5; if (s.p.y < lo) { s.p.y = lo; s.v.y = Math.abs(s.v.y) * 0.2; s.v.x *= 0.9; s.v.z *= 0.9; s.w.multiplyScalar(0.8); } const tw = s.w.length(); if (tw > 0.05) s.q.premultiply(q.setFromAxisAngle(v.copy(s.w).multiplyScalar(1 / tw), tw * dt)); if (this.mode !== 'bare' && !this.dead && s.t > 2.4) this.back(s); }
      else if (s.mode === 'gone') { s.k = 0; if (s.t > 0 && !this.dead) { s.p.copy(this.H); s.p0.copy(s.p); s.hp = s.max; this.back(s); } }
    }
    for (let i = 0; i < N; i++) { const s = this.L[i]; this.e.ws[i].r = s.k > 0.5 ? s.r * (s.mode === 'on' ? 0.8 : 1) : 0.01; this.e.ws[i].p = s.k > 0.5 ? s.p : this.H; }
  }
  shatter(s, n = UP) { const { g } = this; g.fx.debris?.burst?.(s.p, n, Math.round(12 * g.fx.scale + 4), 9, 0.26, 'glass', 0xcfeaff, 1); g.fx.sparks(s.p, 18, ICE, 12, 0.12); g.fx.flash(s.p, 2.2, ICE); this.sound('glass', 0.8, 170, s.p); s.mode = 'gone'; s.t = -rand(8, 12) / (0.7 + 0.3 * this.e.stage); s.k = 0; s.aim = 0; this.lost++; }

  // ---------------------------------------------------------------- damage
  hurt(n, at, kind) {
    if (kind === 'crash') return n; let near = at.distanceTo(this.H) - this.e.ws[N].r, hit = null; if (near > 0.2) for (const s of this.L) { if (s.k <= 0.5) continue; const d = at.distanceTo(s.p) - s.r; if (d < near) { near = d; hit = s; } }
    if (!hit) return this.bare ? n * 1.25 : n * 0.5; hit.hot = 1.8; if (hit.mode === 'on') { if (!this.bare) { this.bend = (this.bend ?? 0) + n; if (this.t - (this.bt ?? -9) > 0.15 || this.t < this.bt) { this.bt = this.t; const c = HUES[Math.floor(rand(7))]; this.g.fx.sparks(at, 5, new THREE.Color(c[0], c[1], c[2]).getHex(), 11, 0.12); } return n * (kind === 'strike' ? 0.6 : 0.25); } return n * 0.55; }
    hit.hp -= n * (kind === 'strike' ? 2 : 1); if (hit.hp <= 0) { this.shatter(hit, v.copy(at).sub(hit.p).normalize()); return n * 0.7; } return n * 0.4;
  }
  stage() { const { e, g } = this; e.stage++; g.slow(0.6); g.voice.say('stagger'); g.goals.bump('stages'); this.E.call(e, 'rage'); this.burst(4.2); this.hear(0.9, this.H, 160); g.hud.say(e.stage > 2 ? 'It shines in every direction' : 'It learns new shapes', 'The heart is bare. Hit it now'); }
  die() { this.e.line = 0; this.burst(99); this.dead = 1e-4; this.vel.set(0, 0, 0); return true; }
  /** After its death: the heart flares, goes out, and every blade falls and breaks. */
  after(dt) {
    const { g } = this, P = g.player; this.H0.copy(this.H); for (const s of this.L) { s.p0.copy(s.p); s.q0.copy(s.q); } for (const r of this.rays) { r.a0.copy(r.a); r.b0.copy(r.b); r.to = 0; } this.dead += dt; this.t += dt; const k = this.dead, was = this.size; this.H.y += dt * (k < 1.6 ? 1.2 : 0); this.glow = k < 1.6 ? 1 + k * 1.4 + 0.6 * Math.sin(k * 40) : 0;
    if (k < 1.6) for (let i = 0; i < Math.min(RAYS, Math.floor(k * 13)); i++) { const c = i * 2.39996, y = 1 - (2 * i + 1) / RAYS, r = Math.sqrt(1 - y * y); b.set(Math.cos(c + k) * r, y, Math.sin(c + k) * r); this.cast(i, this.H, b, 0.4 + k * 0.4, 0.12 + k * 0.1, i % 7, 60).dmg = 0; } for (const r of this.rays) { if (r.fresh) { r.a0.copy(r.a); r.b0.copy(r.b); r.fresh = false; } r.k += (r.to - r.k) * ease(14, dt); if (!r.to) r.on = false; }
    this.size = k < 1.6 ? 1 + 0.3 * k : 0; if (was > 0 && !this.size) { g.fx.flash(this.H, 26, 0xffffff, 0.3); g.fx.explode(this.H, 12, 0xcfe6ff); for (let i = 0; i < 7; i++) { const c = HUES[i]; g.fx.after(i * 0.05, () => g.fx.ring(this.H, 12 + i * 3.2, new THREE.Color(c[0], c[1], c[2]).getHex(), UP, 0.8)); } g.fx.light(this.H, 0xffffff, 600); this.sound('glass', 1, 360); this.sound('huge', 1, 360); this.hear(1, this.H, 180); g.world.blast(this.H, 14, 12); for (const s of this.L) if (s.mode === 'loose') { v.copy(s.p).sub(this.H); const d = v.length() || 1; if (d < 30) { s.v.addScaledVector(v.multiplyScalar(1 / d), 16 - d * 0.4); s.v.y += 7; } } }
    this.e.wind = 0; this.blades(dt, P);
  }
}
const E3 = new THREE.Vector3();
pack({
  id: 'prism', stats: { name: 'The Prism', hp: 4300, dmg: 520, reward: 2800, speed: 9 },
  meta: { make: (world) => prismRig(world, !army.small), r: 4, fly: 1, boss: 1, boom: 12, drop: 20, up: 14, wake: 7, fixed: 1, calm: 1,
    begin(e, E) { e.S = new Prism(e, E); }, stage: (e) => e.S.stage(), hurt: (e, n, at, kind) => e.S.hurt(n, at, kind), die: (e) => e.S.die(), dying: (e, dt) => e.S.after(dt) },
  mind(e, dt, P) { e.S.step(dt, P); },
  squads: { prism: ['The Prism', 'Boss. Closed, it bends your shots away. Hit the white heart when it opens or when its blades are stuck', [['prism', 1]], 210, 26] },
  worlds: { xanthe: { boss: ['prism'] } },
});
