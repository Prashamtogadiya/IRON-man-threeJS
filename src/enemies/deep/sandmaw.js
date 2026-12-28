import * as THREE from 'three';
import { clamp, ease, rand, smooth, angDiff } from '../../core/util.js';
import { pack } from '../packs.js';
import { glowOf } from '../models.js';
import { worm, plainParts, RINGS, GAP, HEAD, LENGTH, girth } from './worm.js';
import { veer } from './spine.js';
import { deep } from './bodies.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 }, HIDE = new THREE.Vector3(0, -900, 0), G = 22, AMBER = 0xffa03a, RED = 0xff4a30;
const NEXT = { 1: [1, 1, 1], 2: [2, 2, 1], 3: [3, 3, 1] }; // how many leaps, breaches and spits in a row

/**
 * Sandmaw: a worm as long as a train that lives under the dunes of Sahrakan and hunts by sound.
 * e.w holds its mind; the body itself is rig.spine. The hero is only ever hit after the sand has swollen, a lane has been drawn or the mouth has opened.
 */
const maw = {
  // ------------------------------------------------ what it knows
  /** Loud things draw it: a hard landing, an explosion. Otherwise it listens for the pilot. */
  hear(e, p, loud) { const W = e.w; if (loud < W.noise.k) return; W.noise.p.copy(p); W.noise.k = loud; W.noise.t = 0; },
  listen(e, dt, P) {
    const W = e.w; W.noise.t += dt; W.noise.k = Math.max(0, W.noise.k - dt * 0.22); if (W.visit !== P.visit) { if (W.visit !== undefined && W.fell < -13) this.hear(e, P.pos, 1.1); W.visit = P.visit; } W.fell = P.vel.y;
  },
  /** Where it will strike next, and whether something fooled it. */
  prey(e, P, out, t) { const W = e.w; if (W.noise.k > 0.35 && W.noise.p.distanceTo(P.pos) > 9) { W.fooled = true; return out.copy(W.noise.p); } W.fooled = false; return out.copy(P.pos).addScaledVector(P.vel, t); },
  /** Is there a building, a column or an arch over this place? Then it will break its head on it. */
  roof(x, z, r = 4.2) { const { g } = this, y = g.physics.height(x, z); for (let i = 0; i < 9; i++) { const a = i * 0.785, k = i === 8 ? 0 : r, px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k, top = y + 90, h = g.physics.cast({ x: px, y: top, z: pz }, DOWN, 120); if (top - h > g.physics.height(px, pz) + 3) return true; } return false; },
  rocky(x, z) { return this.g.world.land ? this.g.world.land.normal(x, z, u).y < 0.78 : false; },
  /** An open place to stand up, at a fair distance from the pilot. */
  stage_(e, P, near, far, out) { const S = e.rig.spine, a0 = Math.atan2(S.head.x - P.pos.x, S.head.z - P.pos.z); for (let i = 0; i < 26; i++) { const a = a0 + (i % 2 ? 1 : -1) * i * 0.24, r = rand(near, far), x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r; if (Math.hypot(x, z) > 700 || this.rocky(x, z) || this.roof(x, z, 6)) continue; out.set(x, this.g.physics.height(x, z), z); v.copy(out); v.y += 18; if (i < 18 && !this.g.physics.clear(v, P.pos)) continue; return true; } return false; },

  // ------------------------------------------------ the tick
  maw_tick(e, dt, P) {
    const { g } = this, W = e.w, R = e.rig, S = R.spine; W.t += dt; W.hit -= dt; this.listen(e, dt, P); R.jolt.forEach((x, i) => (R.jolt[i] = Math.max(0, x - dt * 4))); R.wave += dt * (3 + W.speed * 0.12); R.shiver = 0; W.swal = Math.max(0, W.swal - dt);
    R.heat += (W.heat - R.heat) * ease(3, dt); R.throat += (W.throat - R.throat) * ease(4, dt); R.gape += (W.gape - R.gape) * ease(W.gape > R.gape ? 6 : 9, dt); R.bristle += (W.bristle - R.bristle) * ease(5, dt); R.aimK += ((W.look ? 1 : 0) - R.aimK) * ease(4, dt);
    if (R.gulp >= 0 && (R.gulp += dt * 0.8) > 1.1) R.gulp = -1; W.gape = 0.05; W.heat = 0.12; W.throat = 0.1; W.bristle = 0; W.look = false; if (P.dead && W.busy) W.quit = true;
    if (W.t > 16) { W.quit = true; } this['maw_' + e.state] ? this['maw_' + e.state](e, dt, P, W, R, S) : this.maw_deep(e, dt, P, W, R, S);
    this.after_(e, dt, P);
  },
  go_(e, state) { e.state = state; e.w.t = 0; e.w.n = 0; e.w.hitP = false; },
  /** Deep: it circles below, and only the ridge gives it away. */
  maw_deep(e, dt, P, W, R, S) {
    const g = this.g, fast = 30 + e.stage * 4; W.busy = false; W.quit = false; const D = Math.hypot(P.pos.x - S.head.x, P.pos.z - S.head.z); W.orbit += (dt * fast * W.dirn) / 58; const r = 58 + 9 * Math.sin(e.t * 0.4);
    v.set(P.pos.x + Math.cos(W.orbit) * r, 0, P.pos.z + Math.sin(W.orbit) * r); v.x = clamp(v.x, -720, 720); v.z = clamp(v.z, -720, 720); this.swim(e, dt, v, D > 160 ? 62 : fast, 1.25, 5.4 + Math.sin(e.t * 0.9) * 0.8);
    if (P.dead || e.cd > 0 || W.seen > 0 || W.more) return; this.choose(e, P);
  },
  choose(e, P) {
    const W = e.w, A = P.altitude, n = e.stage, D = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z), lure = W.noise.k > 0.35, o = []; W.busy = true; if (!lure && D > 230) { e.cd = 1; return; }
    const add = (k, x) => { if (x > 0) o.push([k, k === W.last ? x * 0.25 : x]); }; if (lure) add('under', 9); if (A < 40) add('under', A < 16 ? 3 : 1.4); if (A < 62) add('lane', 3); add('spit', A > 40 ? 5 : 1.8); if (n > 1) { if (A < 55) add('inhale', 3); if (A < 26) add('coil', 2.4); }
    let r = rand(o.reduce((a, q) => a + q[1], 0)), k = o[0]?.[0] ?? 'spit'; for (const [q, x] of o) if ((r -= x) <= 0) { k = q; break; } W.last = k; W.left = NEXT[n][k === 'lane' ? 0 : k === 'under' ? 1 : 2]; this.start(e, k, P);
  },
  start(e, k, P) {
    const { g } = this, W = e.w; W.busy = true;
    if (k === 'under') { this.go_(e, 'under'); W.mound = null; W.lock = false; }
    else if (k === 'lane') { this.go_(e, 'lane'); W.set = false; }
    else if (k === 'coil') { this.go_(e, 'coil'); W.set = false; }
    else if (this.stage_(e, P, k === 'inhale' ? 38 : 46, k === 'inhale' ? 52 : 66, (W.base ??= new THREE.Vector3()))) { this.go_(e, 'rear'); W.act = k; W.set = false; } else { e.cd = 1.5; W.busy = false; }
  },
  /** Swims through the sand at a depth, towards a place. */
  swim(e, dt, goal, speed, rate, depth) {
    const W = e.w, S = e.rig.spine, F = this.g.physics, x = S.head.x, z = S.head.z, a = 16 / (Math.hypot(S.dir.x, S.dir.z) || 1), y0 = Math.min(F.height(x, z), F.height(x + S.dir.x * a, z + S.dir.z * a), F.height(x + S.dir.x * a * 2, z + S.dir.z * a * 2)); W.speed += (speed - W.speed) * ease(1.6, dt);
    d.set(goal.x - x, 0, goal.z - z); const l = d.length() || 1; d.multiplyScalar(1 / l); d.y = clamp((y0 - depth - S.head.y) / 14, -1.6, 1.1); d.normalize(); S.turn(d, rate * dt, 0.05); S.go(W.speed * dt);
  },

  // ------------------------------------------------ straight up from below
  maw_under(e, dt, P, W, R, S) {
    const { g } = this, warn = [1.45, 1.25, 1.05][e.stage - 1]; if (W.quit && !W.mound?.open) return this.calm(e, 1.5);
    if (W.t < 0.75) { S.turn(w.copy(DOWN), 1.2 * dt); S.go(W.speed * dt); return; } // it dives; for a moment there is nothing at all
    if (!W.mound) { this.prey(e, P, (W.at ??= new THREE.Vector3()), 0.35); W.at.y = g.physics.height(W.at.x, W.at.z); W.mound = R.sand.mound(W.at.x, W.at.z, 9); S.lay(v.copy(W.at).setY(W.at.y - 34), UP); R.read(true); W.speed = 0; W.m0 = W.t; this.say_(e, 'under', 'The sand is rising', 'It comes up from below. Get away from the glow'); this.warn(e, W.at, 9, warn); if (W.fooled) { g.hud.toast('It heard that', true); g.goals.bump('bait'); } }
    const k = (W.t - W.m0) / warn, M = W.mound; if (k < 0.45 && !W.fooled) { v.copy(P.pos).addScaledVector(P.vel, 0.25).sub(M).setY(0); const l = Math.hypot(P.pos.x - M.x, P.pos.z - M.z), m = Math.min(l, 11 * dt) / (l || 1); M.x += (P.pos.x - M.x) * m; M.z += (P.pos.z - M.z) * m; M.dirty = true; }
    W.at.set(M.x, g.physics.height(M.x, M.z), M.z); M.swell = smooth(k) * (1 + 0.06 * Math.sin(W.t * 40)); M.glow = 0.15 + 1.1 * k * k; W.heat = 0.6; W.gape = 0.9; W.throat = 1; this.tremble(e, W.at, 0.35 + k * 0.65, dt); const c = R.sand.c; if (Math.random() < (0.3 + k) * g.fx.scale) { const a = rand(6.28), q = rand(9); v.set(M.x + Math.cos(a) * q, W.at.y + 1 + 2 * k, M.z + Math.sin(a) * q); g.fx.puffs.emit(v, Math.cos(a) * 3, rand(2, 6), Math.sin(a) * 3, { size: 0.5, to: rand(2, 4), life: rand(0.8, 1.5), a: 0.5, color: c, lift: -2 }); }
    S.head.y += (W.at.y - 11 - S.head.y) * ease(2.5, dt); S.lay(v.set(M.x, S.head.y, M.z), UP);
    if (k < 1) return;
    // out it comes
    const H = 30 + e.stage * 5, vy = Math.sqrt(2 * G * (H + 8)); W.roof = this.roof(M.x, M.z); w.copy(P.vel).setY(0); if (w.lengthSq() < 9) w.set(rand(-1, 1), 0, rand(-1, 1)); w.normalize(); (W.v ??= new THREE.Vector3()).set(w.x * 10, vy, w.z * 10); S.lay(v.set(M.x, W.at.y - 8, M.z), UP); R.read(true); this.go_(e, 'air'); W.kind = 'breach'; W.up.copy(w).negate(); S.up.copy(W.up); for (const q of S.u) q.copy(W.up); W.land = null; W.burst = false; W.speed = vy;
  },
  /** A ridge races in, then the whole animal jumps over the dunes. */
  maw_lane(e, dt, P, W, R, S) {
    const { g } = this; if (W.quit) return this.calm(e, 1.2);
    if (!W.set) { if (W.t < 0.5 && W.left === NEXT[e.stage][0]) { S.turn(w.copy(DOWN), 1.2 * dt); S.go(W.speed * dt); return; } W.set = true; W.t = 0; const far = 104; u.copy(S.head).sub(P.pos).setY(0); if (u.lengthSq() < 1) u.set(1, 0, 0); u.normalize(); let a = Math.atan2(u.x, u.z), ok = false; for (let i = 0; i < 9 && !ok; i++) { const b = a + (i % 2 ? 1 : -1) * i * 0.33; v.set(P.pos.x + Math.sin(b) * 58, 0, P.pos.z + Math.cos(b) * 58); ok = !this.rocky(v.x, v.z) && !this.roof(v.x, v.z, 5); if (ok) a = b; }
      u.set(Math.sin(a), 0, Math.cos(a)); v.copy(P.pos).addScaledVector(u, far); v.y = g.physics.height(v.x, v.z) - 11; (W.dirL ??= new THREE.Vector3()).copy(u).negate(); S.lay(v, W.dirL); R.read(true); W.speed = 40; W.roared = false; this.say_(e, 'lane', 'It is coming straight at you', 'Step out of the lane, or lead it into rock'); }
    const D = Math.hypot(P.pos.x - S.head.x, P.pos.z - S.head.z); if (!W.roared) (W.goal ??= new THREE.Vector3()).copy(P.pos).addScaledVector(P.vel, 0.8); v.copy(W.goal).addScaledVector(W.dirL, 40); this.swim(e, dt, v, 58, 0.9, 5); W.heat = 0.7; W.gape = 0.4; this.tremble(e, S.head, 0.8, dt);
    if (!W.roared && W.t > 0.12) { W.roared = true; v.copy(S.head); v.y = g.physics.height(v.x, v.z); w.copy(W.goal).sub(S.head).setY(0).normalize(); g.fx.lane(v.addScaledVector(w, 8), w, 125, 11, RED, 1.35); this.roar(e, 0.8); g.sound.play('tell', 1, S.head); }
    const G2 = Math.hypot(W.goal.x - S.head.x, W.goal.z - S.head.z); if (G2 > 46 && W.t < 2.4 && D > 34) return;
    const y = g.physics.height(S.head.x, S.head.z), H = clamp(W.goal.y - y + 3, 15, 44), vy = Math.sqrt(2 * G * (H + 4)), T = vy / G; w.copy(W.goal).sub(S.head).setY(0); const l = w.length() || 1; w.multiplyScalar(clamp(l / T, 20, 46) / l); (W.v ??= new THREE.Vector3()).set(w.x, vy, w.z); this.go_(e, 'air'); W.kind = 'leap'; W.land = null; W.burst = false; W.roof = false; W.up.set(0, 1, 0);
  },
  /** In the air: thrown like a stone, body in tow. */
  maw_air(e, dt, P, W, R, S) {
    const { g } = this, F = g.physics, V = W.v, y = F.height(S.head.x, S.head.z), above = S.head.y > y; W.gape = W.kind === 'breach' ? (W.t < 1.2 ? 1 : 0.25) : W.t < 1.4 ? 0.85 : 0.2; W.throat = W.gape; W.heat = 0.7; W.bristle = 0.6;
    const sp = V.length(); w.copy(V).multiplyScalar(1 / sp); if (!above && !W.burst) veer(S.dir, w, 5.5 * dt); else { V.y -= G * dt; S.dir.copy(w); } S.square(0.01); W.speed = sp;
    if (W.roof && above && S.head.y > y + 11) return this.smash(e, v.copy(S.head).clone(), { x: 0, y: -1, z: 0 });
    if (W.burst && above && !W.roof && !W.gate) { // does its head meet anything hard?
      const h = F.castNormal(S.head, S.dir, sp * dt + 1.5); if (h) { v.copy(S.head).addScaledVector(S.dir, h.t); const gy = F.height(v.x, v.z), wall = h.n.y < 0.55; if (v.y > gy + 2.2 || (wall && this.rocky(v.x, v.z) && V.y > -14)) return this.smash(e, v.clone(), h.n); }
    }
    S.go(sp * dt);
    if (!W.burst && S.head.y > y + 1) { W.burst = true; W.t = 0; const M = W.mound ?? (W.mound = R.sand.mound(S.head.x, S.head.z, 8)); M.open = 1; M.swell = 0; M.glow = 0.9; M.hold = false; W.mound = null; this.splash(e, v.set(S.head.x, y, S.head.z), 1.25, W.kind === 'breach' ? UP : S.dir); this.roar(e, 1); if (Math.hypot(P.pos.x - S.head.x, P.pos.z - S.head.z) < 8.5 && P.feet - y < 9) this.bite(e, P, 1.5, 30); }
    if (W.burst && !W.land && V.y < 6) { let t = 0, p = u.copy(S.head), vy = V.y; while (t < 5) { t += 0.05; vy -= G * 0.05; p.x += V.x * 0.05; p.z += V.z * 0.05; p.y += vy * 0.05; if (p.y < F.height(p.x, p.z)) break; } W.land = new THREE.Vector3(p.x, F.height(p.x, p.z), p.z); g.fx.zone(W.land, 13, RED, t); g.sound.play('charge', g.near(W.land, 200), W.land); }
    if (W.burst && !above && V.y < 0 && W.t > 0.4) { v.set(S.head.x, y, S.head.z); const M = R.sand.mound(v.x, v.z, 8.5); M.open = 1; M.hold = false; this.splash(e, v, 1.5, UP); this.pound(e, v, 14, 1.1); this.go_(e, 'deep'); e.cd = [2.6, 2.1, 1.6][e.stage - 1]; W.dirn = Math.random() < 0.5 ? 1 : -1; W.orbit = Math.atan2(S.head.z - P.pos.z, S.head.x - P.pos.x) + W.dirn * 0.8; if (--W.left > 0 && !P.dead) { W.more = W.kind === 'leap' ? 'lane' : 'under'; e.cd = 0.4; } else W.more = null; }
    if (W.t > 7) this.calm(e, 1);
  },
  calm(e, cd) { const W = e.w; if (W.mound) { W.mound.hold = false; W.mound = null; } W.busy = false; W.quit = false; W.more = null; this.go_(e, 'deep'); e.cd = Math.max(e.cd, cd); },

  // ------------------------------------------------ standing up out of the sand
  maw_rear(e, dt, P, W, R, S) {
    const { g } = this, B = W.base, inhale = W.act === 'inhale'; if (!W.set) { if (W.t < 0.7) { S.turn(w.copy(DOWN), 1.2 * dt); S.go(W.speed * dt); return; } W.set = true; W.t = 0; W.mound = R.sand.mound(B.x, B.z, 8); W.mound.glow = 0.6; S.lay(v.copy(B).setY(B.y - 12), UP); R.read(true); W.tip = new THREE.Vector3(B.x, B.y - 9, B.z); W.tv = new THREE.Vector3(); W.face = new THREE.Vector3(0, 1, 0); W.gag = 0; W.shots = 0; W.stage = 0; W.speed = 0; this.warn(e, B, 8, 0.9); }
    const M = W.mound, t = W.t - 0.9; if (t < 0) { M.swell = smooth(W.t / 0.9); this.tremble(e, B, 0.6 * M.swell, dt); return; } if (!W.up_) { W.up_ = true; M.open = 1; M.swell = 0; this.splash(e, B, 1, UP); this.roar(e, 0.8); if (Math.hypot(P.pos.x - B.x, P.pos.z - B.z) < 8 && P.feet - B.y < 9) this.bite(e, P, 1.2, 26); }
    const T = inhale ? 6.4 : 3.4 + e.stage * 0.9, out = t > T || W.quit, down = out ? (W.out ??= t, clamp((t - W.out) / 1.5)) : 0, up = smooth(t / 1.15); u.copy(P.pos).sub(B).setY(0); const flat = u.length() || 1; u.multiplyScalar(1 / flat); const suck = inhale && !out && t > 1.5;
    const Hh = (inhale ? 9.5 : 23) * up * (1 - down) - 12 * down, reach = (inhale ? 15 : 7) * up * (1 - down * 0.7); v.copy(B).addScaledVector(u, reach); v.y += Hh; const sway = Math.sin(e.t * 1.3) * 2.2 * up * (1 - down); v.x += -u.z * sway; v.z += u.x * sway; v.y += Math.sin(e.t * 1.9) * 0.9 * up; if (W.back > 0) { v.addScaledVector(u, -5 * W.back); v.y += 3 * W.back; }
    w.copy(v).sub(W.tip).multiplyScalar(down ? 26 : 34).addScaledVector(W.tv, down ? -8 : -7.5); W.tv.addScaledVector(w, dt); W.tip.addScaledVector(W.tv, dt); // a heavy spring, so it overshoots and settles
    w.copy(P.pos).sub(W.tip).normalize(); w.lerp(UP, 1 - smooth((t - 0.5) / 0.9)).normalize(); veer(W.face, down ? DOWN_ : w, (down ? 1 : 2.2) * dt); if (down) W.face.lerp(UP, 0.0); v.copy(u).negate(); S.stand(u.copy(B).setY(B.y - 6), W.tip, W.face, v, inhale ? 1.0 : 0.8); W.back = Math.max(0, (W.back ?? 0) - dt * 2.2);
    this.pour(e, dt); if (Math.random() < 0.05) g.sound.play('stone', g.near(B, 120) * 0.4, B);
    if (down >= 1) { S.lay(v.copy(B).setY(B.y - 16), w.set(Math.sin(e.t), 0, Math.cos(e.t))); R.read(true); M.hold = false; W.mound = null; W.up_ = false; W.out = undefined; W.speed = 20; this.go_(e, 'deep'); e.cd = [2, 1.6, 1.2][e.stage - 1]; W.orbit = Math.atan2(B.z - P.pos.z, B.x - P.pos.x); return; }
    if (out) return; if (inhale) { if (suck) this.inhale(e, dt, P, t - 1.5); else { W.gape = smooth((t - 0.7) / 0.8); W.throat = W.gape; if (t > 0.7 && W.stage === 0) { W.stage = 1; this.tell(e, 'Inhale'); g.sound.play('whine', 1, S.head); this.say_(e, 'inhale', 'It is breathing in', 'Fly away hard, or shoot into its throat'); } } } else this.spit(e, dt, P, t);
  },
  spit(e, dt, P, t) {
    const { g } = this, W = e.w, S = e.rig.spine, q = (t - 1.1) % 1.05, n = Math.floor((t - 1.1) / 1.05); if (t < 0.6) return; if (W.stage === 0) { W.stage = 1; this.tell(e, 'Burning glass'); this.say_(e, 'spit', 'It spits burning glass', 'Keep moving sideways, or raise your shield'); }
    W.throat = 1; W.gape = 0.35 + 0.6 * smooth(q / 0.8); W.heat = 0.9; W.back = Math.max(W.back, q > 0 && q < 0.8 ? q * 1.2 : 0); if (t < 1.1 || q < 0.8 || W.shots > n || n > e.stage) return; W.shots = n + 1; W.back = 0; W.tv.addScaledVector(W.face, 22);
    const from = v.copy(S.head).addScaledVector(W.face, 1.5).clone(), N = 7 + e.stage * 2; this.predict(from, 62, u, 0.7).sub(from).normalize(); d.crossVectors(u, UP).normalize(); for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 0.62, b = rand(-0.05, 0.09) + (i % 2) * 0.04; w.copy(u).addScaledVector(d, a).addScaledVector(UP, b).normalize().multiplyScalar(rand(56, 66)); g.shots.add({ own: false, p: from.clone(), v: w.clone(), dmg: e.dmg * 0.42, life: 4, color: AMBER, size: rand(0.3, 0.5), len: 2.6, gravity: 3 }); }
    g.fx.flash(from, 6, AMBER, 0.16); g.fx.light(from, AMBER, 900); g.sound.play('spit', 1, from); g.sound.play('glass', 0.7, from); for (let i = 0; i < 22 * g.fx.scale; i++) { w.copy(u).multiplyScalar(rand(8, 26)); g.fx.puffs.emit(from, w.x + rand(-5, 5), w.y + rand(-4, 4), w.z + rand(-5, 5), { size: 0.7, to: rand(2, 4), life: rand(0.7, 1.3), a: 0.55, color: e.rig.sand.c, hot: 0.6, lift: -3 }); }
  },
  /** Everything loose goes down its throat. The one moment when the throat lies open. */
  inhale(e, dt, P, t) {
    const { g } = this, W = e.w, S = e.rig.spine, R = e.rig; W.gape = 1.12 + 0.05 * Math.sin(t * 21); W.throat = 1.25; W.heat = 0.5; R.shiver = 1; if (W.stage < 2) { W.stage = 2; this.roar(e, 0.7); } if ((W.snd = (W.snd ?? 0) - dt) <= 0) { W.snd = 0.55; g.sound.play('whoosh', g.near(S.head, 160), S.head); g.sound.play('rumble', g.near(S.head, 160) * 0.8, S.head); }
    const mouth = u.copy(S.head), k = smooth(t / 0.7) * (1 - smooth((t - 4.4) / 0.5)); v.copy(mouth).sub(P.pos); const D = v.length() || 1; v.multiplyScalar(1 / D); const face = -v.dot(W.face);
    if (D < 95 && face > 0.35 && !P.dead && W.swal <= 0) { const f = k * (26 + 34 * (1 - D / 95)) * smooth((face - 0.35) / 0.3); P.vel.addScaledVector(v, f * dt); if (P.mode === 'ground' && f > 12) { P.mode = 'air'; P.grounded = false; P.cut = false; P.vel.y = Math.max(P.vel.y, 3); } P.shake = Math.max(P.shake, 0.12 * k); if (D < 5.2 && !P.evade && !P.dash) return this.swallow(e, P); }
    if ((W.pull = (W.pull ?? 0) - dt) <= 0) { W.pull = 0.12; g.fx.debris.push(mouth, 70, -3.2 * k); } const n = 6 * g.fx.scale; for (let i = 0; i < n; i++) { const a = rand(-0.75, 0.75), r = rand(14, 58), cs = Math.cos(a), sn = Math.sin(a); w.set(mouth.x + (W.face.x * cs - W.face.z * sn) * r, 0, mouth.z + (W.face.z * cs + W.face.x * sn) * r); w.y = g.physics.height(w.x, w.z) + rand(0.2, 2.5); d.copy(mouth).sub(w); const l = d.length(), s = rand(24, 42); d.multiplyScalar(s / l); const life = Math.min(1.5, l / s); g.fx.puffs.emit(w, d.x * 1.9 * 0.9, d.y * 1.9 * 0.9, d.z * 1.9 * 0.9, { size: rand(1.2, 2.6), to: 0.7, life, a: 0.4 * k, color: R.sand.c, lift: 0, stretch: 4 }); }
  },
  /** Too much fire in the throat: it chokes and falls. */
  choke(e) { const { g } = this, W = e.w; W.gag = 0; g.hud.say('It is choking', 'Its throat is open. Hit it now', true); g.fx.explode(e.rig.spine.head, 6, AMBER); g.goals.bump('bait'); g.slow(0.4); for (let i = 0; i < 50 * g.fx.scale; i++) { w.copy(W.face).multiplyScalar(rand(6, 30)); g.fx.puffs.emit(e.rig.spine.head, w.x + rand(-6, 6), w.y + rand(-5, 5), w.z + rand(-6, 6), { size: 1, to: rand(3, 6), life: rand(1, 2.2), a: 0.6, color: e.rig.sand.c, hot: 0.5, lift: -4 }); } this.flop(e, 5.2, v.copy(W.face).multiplyScalar(-9).setY(4)); },
  swallow(e, P) { const W = e.w; W.swal = 6; W.quit = true; P.damage(e.dmg * 1.2, e.rig.spine.head, 0); w.copy(W.face).multiplyScalar(30); w.y = 14; P.vel.copy(w); e.rig.gulp = 0; },

  // ------------------------------------------------ a ring of its own body
  maw_coil(e, dt, P, W, R, S) {
    const { g } = this, F = g.physics, r = 31; if (!W.set) { if (W.t < 0.6) { S.turn(w.copy(DOWN), 1.2 * dt); S.go(W.speed * dt); return; } W.set = true; W.t = 0; (W.at ??= new THREE.Vector3()).copy(P.pos); W.at.y = F.height(P.pos.x, P.pos.z); W.a = Math.atan2(S.head.z - P.pos.z, S.head.x - P.pos.x); w.set(-Math.sin(W.a) * W.dirn, 0.12, Math.cos(W.a) * W.dirn); v.set(W.at.x + Math.cos(W.a) * r, 0, W.at.z + Math.sin(W.a) * r); v.y = F.height(v.x, v.z) - 9; S.lay(v, w); R.read(true); W.speed = 34; this.tell(e, 'Coil'); this.say_(e, 'coil', 'It is closing a ring around you', 'Leave upwards before the sand closes over you'); R.sand.raise(W.at.x, W.at.z, r, 17); }
    const T = 6.6, out = W.t > T || W.quit; W.at.x += clamp(P.pos.x - W.at.x, -3 * dt, 3 * dt); W.at.z += clamp(P.pos.z - W.at.z, -3 * dt, 3 * dt); R.sand.wx = W.at.x; R.sand.wz = W.at.z; W.a = Math.atan2(S.head.z - W.at.z, S.head.x - W.at.x) + (W.dirn * 13) / r; v.set(W.at.x + Math.cos(W.a) * r, 0, W.at.z + Math.sin(W.a) * r);
    this.swim(e, dt, v, out ? 34 : 50, 2.4, out ? 12 : clamp(5 - W.t * 6, -1.6, 5)); W.heat = 0.55; W.bristle = 1; W.gape = 0.3 + 0.12 * Math.sin(e.t * 6); R.sand.wall += ((out ? 0 : smooth((W.t - 0.9) / 1.6)) - R.sand.wall) * ease(2.4, dt); this.tremble(e, S.head, 0.7, dt);
    const c = R.sand.c; for (let i = 0; i < 3 * g.fx.scale; i++) { const a = rand(6.28), k = r + rand(-3, 3); w.set(W.at.x + Math.cos(a) * k, 0, W.at.z + Math.sin(a) * k); w.y = F.height(w.x, w.z) + rand(1, 13) * R.sand.wall; g.fx.puffs.emit(w, -Math.sin(a) * 26 * W.dirn, rand(1, 7), Math.cos(a) * 26 * W.dirn, { size: 1.5, to: rand(4, 7), life: rand(0.8, 1.6), a: 0.35 * R.sand.wall, color: c, lift: 0.5, stretch: 2 }); }
    if (R.sand.wall > 0.45) { const dx = P.pos.x - W.at.x, dz = P.pos.z - W.at.z, D = Math.hypot(dx, dz) || 1, low = P.feet < W.at.y + 15 * R.sand.wall; if (low && D > r - 5 && D < r + 4) { const s = Math.hypot(P.vel.x, P.vel.z); if (s < 38 || (P.vel.x * dx + P.vel.z * dz) < 0) { P.vel.x += (-dx / D) * 90 * dt + (-dz / D) * W.dirn * 50 * dt; P.vel.z += (-dz / D) * 90 * dt + (dx / D) * W.dirn * 50 * dt; } if ((W.grind = (W.grind ?? 0) - dt) <= 0) { W.grind = 0.4; P.damage(e.dmg * 0.22, S.head, 0); g.fx.sparks(P.pos, 8, 0xffd9a0, 8); } } }
    if (out && W.seen === 0 && R.sand.wall < 0.1) { R.sand.wall = 0; W.left = 1; if (e.stage > 2 && !W.quit && P.altitude < 40) { this.start(e, 'under', P); return; } this.calm(e, 1.6); }
    if (W.t > 14) { R.sand.wall = 0; this.calm(e, 1); }
  },

  // ------------------------------------------------ knocked out, and getting away again
  /** Its head met something that did not give way. */
  smash(e, at, n) {
    const { g } = this, W = e.w; g.fx.impact(at, n, 9, 0xffb070); g.world.heard = null; g.world.blast(at, 15, 13); g.world.heard = W.ear; g.sound.play('crash', 1, at); g.sound.play('stone', 1, at); g.player.shake = Math.max(g.player.shake, g.near(at, 140)); g.goals.bump('bait'); g.slow(0.45); g.hud.toast('Sandmaw broke its head on the stone. Hit it now', true); g.abilities.charge = Math.min(1, g.abilities.charge + 0.12);
    for (let i = 0; i < 3; i++) g.fx.debris.burst(v.copy(at).add(w.randomDirection().multiplyScalar(3)), n, 16, 15, 1.1, 'stone', 0xc99a6b); for (let i = 0, k = 0; i < RINGS && k < 3; i++) if (!e.rig.off[i]) { k++; this.shed(e, i); } this.damage(e, e.max * 0.06, at, 'crash'); if (!e.dead) this.flop(e, 6.2, v.set(n.x * 10, Math.min(0, n.y) * 6, n.z * 10));
  },
  flop(e, time, push) { const W = e.w, S = e.rig.spine; if (W.mound) { W.mound.hold = false; W.mound = null; } W.up_ = false; W.out = undefined; W.set = false; e.rig.sand.wall = 0; this.go_(e, 'limp'); W.time = time; W.thud = 0; e.open = time; S.drop((x, z) => this.g.physics.height(x, z)); S.kick(0, 24, push, 1 / 60); },
  maw_limp(e, dt, P, W, R, S) {
    const { g } = this; S.limp(dt, (x, z) => g.physics.height(x, z), 26, girth); W.speed = 0; W.gape = 0.55 + 0.14 * Math.sin(e.t * 2.6); W.throat = 0.7 + 0.25 * Math.sin(e.t * 5); W.heat = 0.3; if (W.t > W.time - 1) { R.shiver = 1; W.bristle = 1; }
    const y = g.physics.height(S.head.x, S.head.z), fall = S.p[2].y - S.o[2].y; if (!W.thud && S.head.y < y + 4.6 && W.t > 0.15) { W.thud = 1; this.pound(e, v.copy(S.head).setY(y), 11, 0, true); }
    if (W.t < W.time) return; this.go_(e, 'flee'); W.speed = 8; e.open = 0; W.dirn *= -1; S.up.copy(UP); if (W.rage) this.fury(e);
  },
  maw_flee(e, dt, P, W, R, S) { const { g } = this, y = g.physics.height(S.head.x, S.head.z), k = smooth(W.t / 0.9); W.speed += (40 - W.speed) * ease(1.4, dt); d.copy(S.dir).setY(0); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize(); d.y = W.t < 0.55 ? 0.5 : -1.3; d.normalize(); S.turn(d, (1.4 + k * 1.6) * dt, 0.04); S.go(W.speed * dt); W.gape = 0.3; if (!W.in && W.t > 0.5 && S.head.y < y) { W.in = true; const M = R.sand.mound(S.head.x, S.head.z, 8); M.open = 1; M.hold = false; this.splash(e, v.set(S.head.x, y, S.head.z), 0.8, UP); } if (S.head.y < y - 9 || W.t > 4) { W.in = false; this.calm(e, 1.4); } },
  /** End of a stage: thrown out of the sand, helpless for a moment. */
  stageOf(e) {
    const { g } = this, W = e.w, S = e.rig.spine; e.stage++; W.rage = true; e.broken = 5; g.slow(0.7); this.roar(e, 1, 'rage'); g.voice.say('stagger'); g.player.shake = Math.max(g.player.shake, 0.6); g.hud.say('Off balance', `Get close and press ${g.input.label('KeyV')}`); g.goals.bump('stages'); g.fx.explode(e.center, 9, 0xffb070); for (let i = 0, k = 0; i < RINGS && k < 5; i++) if (!e.rig.off[i] && i % 2 === e.stage % 2) { k++; this.shed(e, i); } this.flop(e, 5.2, v.copy(S.dir).multiplyScalar(-7).setY(3));
  },
  fury(e) { const { g } = this; e.w.rage = false; e.broken = 0; e.speed *= 1.1; this.roar(e, 1, 'rage'); g.hud.say(`${e.name}, stage ${e.stage} of 3`, e.stage === 2 ? 'It breathes in now, and closes rings of sand' : 'It strikes again and again. Lure it into stone', true); },

  // ------------------------------------------------ what it does to the world
  say_(e, k, a, b) { const W = e.w; if (W.told[k]) return; W.told[k] = 1; this.g.hud.say(a, b, true); },
  warn(e, at, r, t) { const { g } = this; g.fx.zone(at, r, RED, t); g.sound.play('tell', g.near(at, 170), at); g.sound.play('charge', g.near(at, 170) * 0.8, at); e.told = 'Breach'; e.tellT = 1; },
  roar(e, k, kind = 'idle') { const { g } = this, p = e.rig.spine.head; g.sound.play('roar', k * Math.max(0.35, g.near(p, 260)), p); g.sound.play('leviathan', k * 0.7 * Math.max(0.3, g.near(p, 260)), p); },
  /** The ground hums under your feet; it grows as it comes closer. */
  tremble(e, at, k, dt) { const { g } = this, P = g.player, n = g.near(at, 130) * k; if (P.altitude < 14) P.shake = Math.max(P.shake, n * 0.34); if ((e.w.hum = (e.w.hum ?? 0) - dt) <= 0) { e.w.hum = 0.42; g.sound.play('rumble', n, at); if (n > 0.3) g.input.rumble(n * 0.4, 140); } },
  /** Sand thrown up by something as wide as a house. */
  splash(e, at, k, dir) {
    const { g } = this, S = g.fx.scale, c = e.rig.sand.c, lit = [c[0] * 1.25, c[1] * 1.25, c[2] * 1.25]; g.fx.wave(v.copy(at).setY(at.y + 0.6), 20 * k); g.fx.dust(at, 40 * k); g.sound.play('slam', g.near(at, 220), at); g.sound.play('boom', g.near(at, 220) * 0.8, at); g.sound.play('splash', g.near(at, 160) * 0.5, at); g.player.shake = Math.max(g.player.shake, g.near(at, 130) * 0.9 * k); g.world.heard = null; g.world.blast(at, 12 * k, 7); g.world.heard = e.w.ear;
    const jet = (n, r0, r1, up0, up1, out0, out1, o) => { for (let i = 0; i < n * k * S; i++) { const a = rand(6.283), q = rand(r0, r1), s = rand(up0, up1) * k, h = rand(out0, out1) * k, x = Math.cos(a), z = Math.sin(a); v.set(at.x + x * q, at.y + rand(0, 1.5), at.z + z * q); g.fx.puffs.emit(v, x * h + dir.x * 12, s, z * h + dir.z * 12, { size: rand(1, 2), to: rand(o.to * 0.6, o.to) * k, life: rand(o.life * 0.6, o.life), a: o.a, color: i % 3 ? c : lit, lift: -rand(o.fall * 0.7, o.fall), stretch: o.st ?? 0, floor: at.y }); } };
    jet(34, 3, 6, 44, 82, 1, 8, { to: 5.5, life: 2.6, a: 0.75, fall: 15, st: 1.8 }); jet(46, 5, 8, 26, 50, 14, 34, { to: 6, life: 3, a: 0.7, fall: 15, st: 1 }); jet(30, 6, 9, 1, 6, 24, 52, { to: 9, life: 4, a: 0.5, fall: -0.4 }); jet(12, 2, 12, 6, 24, 2, 12, { to: 15, life: 6.5, a: 0.28, fall: 0.6 }); g.fx.debris.burst(v.copy(at).setY(at.y + 1), UP, Math.ceil(14 * k), 17, 0.5, 'stone', 0xb98a5c);
  },
  /** Sand runs off its back. */
  pour(e, dt) { const { g } = this, W = e.w, R = e.rig; if (W.seen < 1) return; const n = 5 * g.fx.scale * (W.wet ?? 1); for (let i = 0; i < n; i++) { const k = 1 + Math.floor(Math.random() * (R.cur.length - 1)), c = R.cur[k]; if (c.p.y < g.physics.height(c.p.x, c.p.z) - 1) continue; const r = girth(HEAD + (k - 1) * GAP), a = rand(6.28); v.set(c.p.x + Math.cos(a) * r * 0.9, c.p.y - rand(0, r * 0.6), c.p.z + Math.sin(a) * r * 0.9); g.fx.puffs.emit(v, rand(-0.8, 0.8), -rand(3, 8), rand(-0.8, 0.8), { size: rand(0.3, 0.6), to: rand(0.9, 1.9), life: rand(0.8, 1.7), a: 0.5, color: R.sand.c, lift: -rand(9, 15), stretch: 3.4, floor: g.physics.height(v.x, v.z) }); } },
  pound(e, at, r, k, soft) { const { g } = this, P = g.player; g.fx.ring(v.copy(at).setY(at.y + 0.5), r, 0xffd9a0, UP, 0.55); if (soft) { g.sound.play('slam', g.near(at, 180), at); g.fx.wave(v, r * 1.3); g.fx.dust(at, 50); g.player.shake = Math.max(g.player.shake, g.near(at, 100) * 0.8); } if (k && Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < r && P.feet - at.y < 5) P.damage(e.dmg * k, at, 20); },
  bite(e, P, k, knock) { const W = e.w; if (W.hit > 0) return; W.hit = 1.3; P.damage(e.dmg * k, e.rig.spine.head, knock); },

  // ------------------------------------------------ after every step
  after_(e, dt, P) {
    const { g } = this, W = e.w, R = e.rig, S = R.spine, F = g.physics; if (W.more && e.state === 'deep' && e.cd <= 0 && !W.seen) { const k = W.more; W.more = null; if (!P.dead) { const n = W.left; this.start(e, k, P); W.left = n; } }
    R.read(); R.sand.step(dt); { const x = S.head.x, z = S.head.z, y = F.height(x, z), dep = y - S.head.y, up = e.state === 'deep' || e.state === 'lane' || e.state === 'coil' ? clamp(1 - (dep - 5) / 8) * clamp((dep + 3) / 5) : 0, stone = this.rocky(x, z) ? 0.3 : 1, h = 3.1 * up * stone * (e.state === 'lane' ? 1.3 : 1); R.sand.plough(x, z, S.dir.x, S.dir.z, h); if (h > 0.4) this.plume(e, x, y, z, h, dt); }
    // which parts can be seen and hit
    let seen = 0, near = 1e9; const ws = e.ws, tip = R.cur[0].p, neck = R.cur[1].p, open = R.gape > 0.42; for (let i = 0; i < ws.length; i++) { const q = ws[i]; let r; if (i === 0) { q.p.copy(tip).lerp(neck, 0.42); r = 2.9; } else if (i === 1) { q.p.copy(tip).lerp(neck, 0.66); r = 4.4; } else { const a = R.cur[i - 1].p, b = R.cur[i].p; q.p.copy(a).add(b).multiplyScalar(0.5); r = girth(HEAD + (i - 1.5) * GAP); q.weak = !!R.off[i - 2]; }
      const vis = q.p.y > F.height(q.p.x, q.p.z) - r * 0.45 && (!R.hide || R.hide(q.p) > 0.5); q.r = r; if (vis) { seen++; const D = q.p.distanceTo(P.pos); if (D < near) near = D; } else { q.p.copy(HIDE); q.weak = false; } if (i === 0) { q.weak = vis && open; if (!open) q.p.copy(HIDE); } } W.seen = seen;
    e.pos.copy(ws[1].p.y > -500 ? ws[1].p : S.head); if (ws[1].p.y < -500) { let best = null, D = 1e9; for (const q of ws) if (q.p.y > -500) { const l = q.p.distanceToSquared(P.pos); if (l < D) { D = l; best = q; } } if (best) e.pos.copy(best.p); else e.pos.y = Math.max(F.height(S.head.x, S.head.z) + 0.5, S.head.y); }
    e.center.copy(e.pos); e.yaw = Math.atan2(S.dir.x, S.dir.z); e.vel.copy(S.dir).multiplyScalar(W.speed); if (seen && e.state !== 'rear') this.pour(e, dt); if (seen) this.touch(e, P, dt); if (!seen && W.busy === false) this.tremble(e, S.head, 0.45, dt);
  },
  plume(e, x, y, z, h, dt) { const { g } = this, S = e.rig.spine, c = e.rig.sand.c, n = h * 1.5 * g.fx.scale; for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? 1 : -1, b = rand(-3, 9); v.set(x - S.dir.x * b + S.dir.z * s * rand(0.5, 6), 0, z - S.dir.z * b - S.dir.x * s * rand(0.5, 6)); v.y = this.g.physics.height(v.x, v.z) + h * 0.6; g.fx.puffs.emit(v, S.dir.z * s * rand(2, 8) + S.dir.x * 5, rand(1.5, 5.5), -S.dir.x * s * rand(2, 8) + S.dir.z * 5, { size: rand(0.5, 1.1), to: rand(2, 4.6), life: rand(0.9, 2.4), a: 0.42, color: c, lift: -1.2, floor: y }); } },
  /** Nobody walks through a worm: the hide pushes you out, and at speed it hurts. */
  touch(e, P, dt) {
    if (P.dead) return; const W = e.w, C = e.rig.cur; let best = 0, D = 1e9, at = 0; for (let i = 0; i < C.length - 1; i++) { const a = C[i].p, b = C[i + 1].p; u.copy(b).sub(a); const l = u.lengthSq() || 1, t = clamp(v.copy(P.pos).sub(a).dot(u) / l); v.copy(a).addScaledVector(u, t); const q = v.distanceTo(P.pos) - girth(i ? HEAD + (i - 1 + t) * GAP : t * HEAD); if (q < D) { D = q; best = i; at = t; w.copy(P.pos).sub(v); } }
    if (D > 0.9) return; const l = w.length() || 1; w.multiplyScalar(1 / l); if (w.lengthSq() < 0.5) w.set(0, 1, 0); const fast = W.speed > 12 && e.state !== 'limp'; if (fast && best < 1) this.bite(e, P, 1.6, 24); else if (fast && W.hit <= 0) { W.hit = 0.9; P.damage(e.dmg * 0.4, v.copy(P.pos).sub(w), 9); }
    const k = P.vel.dot(w); if (k < 6) P.vel.addScaledVector(w, Math.min(6 - k, 60 * dt + (k < 0 ? -k : 0))); if (D < 0.2) { const m = Math.min(0.9 - D, 14 * dt); P.char.move(P.pos, { x: w.x * m, y: w.y * m, z: w.z * m }, false); } if (P.mode === 'ground' && w.y < 0.3) { /* slides along the ground */ }
  },
  /** One plate of armour bursts off the body. */
  shed(e, i) { const { g } = this, R = e.rig; if (R.off[i]) return; R.off[i] = 1; const c = R.cur[i + 1].p, n = R.cur[i + 2].p; v.copy(c).add(n).multiplyScalar(0.5); if (v.y < g.physics.height(v.x, v.z) - 3) return; const at = v.clone(), r = girth(HEAD + (i + 0.5) * GAP); g.sound.play('stone', g.near(at, 200), at); g.sound.play('snap', g.near(at, 200), at); g.fx.flash(at, r * 1.8, AMBER, 0.14); d.copy(c).sub(n).normalize(); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; w.copy(R.cur[i + 1].u).applyAxisAngle(d, a); g.fx.debris.burst(u.copy(at).addScaledVector(w, r), w, 3, rand(7, 13), 0.95, 'stone', 0x8a6242); } g.fx.dust(at, 16); this.shards?.(e, i, at, d, r); },
  /** What a hit does, by where it lands. */
  wormHurt(e, n, at, kind) {
    const W = e.w, R = e.rig, big = kind === 'crash'; if (e.state === 'inside') return n; let k = -1, D = 1e9; for (let i = 0; i < e.ws.length; i++) { const q = e.ws[i], l = q.p.distanceTo(at) - q.r - (q.weak ? 0.6 : 0); if (l < D) { D = l; k = i; } } if (big) return n;
    if (k === 0) { W.gag += n; if (e.state === 'rear' && W.act === 'inhale' && W.gag > e.max * 0.05) { const m = n * 1.3; this.g.fx.after(0, () => !e.dead && e.state === 'rear' && this.choke(e)); return m; } return n * 1.3; } if (k < 2) return n * 0.55;
    const i = k - 2; R.jolt[i] = 1; if (R.off[i]) return n * 1.1; const soft = kind === 'strike' || kind === 'slam' || kind === 'missile' || kind === 'lance', x = n * (soft ? 0.6 : 0.34); W.plate[i] += n; this.g.fx.sparks(at, 3, 0xffe0b0, 7); if (W.plate[i] > e.max * 0.028) { this.shed(e, i); this.g.hud.toast('Plate broken', true); return x + e.max * 0.014; } this.say_(e, 'plate', 'Its plates turn your shots', 'Break one, and shoot the flesh below'); return x;
  },
};
const DOWN_ = new THREE.Vector3(0, -1, 0);

const dying = {
  /** It rears up once more, falls, and the desert takes it back. */
  begin(e, E) { const { g } = E, W = e.w, S = e.rig.spine; e.rig.sand.wall = 0; if (W.mound) { W.mound.hold = false; W.mound = null; } const up = W.seen > 2; if (!up) { const x = S.head.x, z = S.head.z; S.lay(v.set(x, g.physics.height(x, z) + 14, z), w.set(0.2, 1, 0.1)); e.rig.read(true); E.splash(e, v.set(x, g.physics.height(x, z), z), 1.3, UP); } S.drop((x, z) => g.physics.height(x, z)); S.kick(0, 26, v.set(rand(-4, 4), 15, rand(-4, 4)), 1 / 60); W.sink = 0; W.pop = 0; E.roar(e, 1, 'die'); g.hud.toast('Sandmaw is dead', true); },
  step(e, dt, E) {
    const { g } = E, W = e.w, R = e.rig, S = R.spine, t = e.dead; S.limp(dt, (x, z) => g.physics.height(x, z) - W.sink, 24, girth); R.wave += dt * 2; const k = Math.exp(-t * 0.7); R.gape += (0.7 * k + 0.35 - R.gape) * ease(4, dt); R.throat = Math.max(0, 1.4 * (1 - t / 3.5)); R.heat = Math.max(0, 1.3 * Math.sin(Math.min(1, t / 2.4) * 3.14)); R.shiver = k; R.bristle = k;
    if (t < 2.6 && (W.pop -= dt) <= 0) { W.pop = 0.17; const i = RINGS - 1 - Math.floor((t / 2.6) * RINGS); if (i >= 0) { const c = R.cur[i + 1].p; if (c.y > g.physics.height(c.x, c.z) - 2) { g.fx.explode(c, 4.5, AMBER); g.sound.play('pop', g.near(c, 200), c); } } }
    const y = g.physics.height(S.head.x, S.head.z); if (!W.thump && t > 0.4 && S.head.y < y + 4.7) { W.thump = true; E.pound(e, v.copy(S.head).setY(y), 16, 0, true); }
    if (t > 4) { W.sink = (t - 4) * 3.4; for (const p of S.p) if (p.y > -400) p.y -= dt * 3.2; for (const p of S.o) p.y -= dt * 3.2; if (Math.random() < 0.8 * g.fx.scale) { const c = R.cur[1 + Math.floor(Math.random() * 20)].p; if (c.y > g.physics.height(c.x, c.z) - 6) for (let i = 0; i < 3; i++) { v.set(c.x + rand(-5, 5), g.physics.height(c.x, c.z) + 0.4, c.z + rand(-5, 5)); g.fx.puffs.emit(v, rand(-2, 2), rand(0.5, 3), rand(-2, 2), { size: 0.8, to: rand(3, 5), life: rand(1.2, 2.4), a: 0.5, color: R.sand.c, lift: -0.6 }); } } }
    for (const m of R.mats) if (m.userData.dust) m.userData.dust.value = clamp((t - 2.5) / 3); R.read(); R.sand.step(dt); e.center.copy(R.cur[1].p);
  },
};

pack({
  id: 'worm', stats: { name: 'Sandmaw', hp: 3300, dmg: 520, reward: 2700, speed: 36 },
  meta: {
    r: 4.4, fly: 1, boss: 1, boom: 12, up: 6, drop: 24, wake: 7.5, calm: true,
    make: () => worm(deep.low, (deep.worm ?? plainParts)(deep.low)),
    begin(e, E) {
      const { g } = E, R = e.rig, S = R.spine; e.grow = 1; e.solid = 0; E.maw ??= Object.assign(Object.create(E), maw); for (const k of [R.off, R.jolt]) k.fill(0); R.gulp = -1; R.sand.enter(g.world, g.scene); for (const m of R.mats) if (m.userData.dust) m.userData.dust.value = 0;
      const W = e.w = { t: 0, n: 0, speed: 26, hit: 0, noise: { p: new THREE.Vector3(), k: 0, t: 99 }, orbit: rand(6.28), dirn: e.dir, plate: new Float32Array(RINGS), gag: 0, told: {}, seen: 0, swal: 0, up: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(), gape: 0, heat: 0, throat: 0, bristle: 0, left: 1 };
      // out of the rift, head first, and straight into the sand
      const P = g.player.pos; w.set(P.x - e.pos.x, 0, P.z - e.pos.z).normalize(); W.gate = e.pos.clone(); W.gateN = w.clone(); S.lay(v.copy(e.pos).addScaledVector(w, 1), w); W.v.copy(w).multiplyScalar(17).setY(5); R.hide = (p) => { if (!W.gate) return 1; const k = q.copy(p).sub(W.gate).dot(W.gateN); return k > 2 || q.addScaledVector(W.gateN, -k).lengthSq() > 90 ? 1 : smooth((k + 1.5) / 3.5) || 1e-3; }; e.state = 'air'; W.kind = 'gate'; W.burst = true; e.ws = Array.from({ length: RINGS + 2 }, () => ({ p: HIDE.clone(), r: 1, weak: false })); R.read(true); R.shadow = true;
      W.ear = (p, r, f) => { if (f >= 5 && r >= 4) E.maw.hear(e, p, clamp(f / 9, 0.4, 1)); }; g.world.heard = W.ear;
    },
    hurt: (e, n, at, kind, E) => E.maw.wormHurt(e, n, at, kind), stage(e, E) { E.maw.stageOf(e); }, stun(e, t, E) { const W = e.w; e.rig.jolt.fill(0.6); if (e.state === 'rear' && t > 1 && W.act === 'inhale') W.gag += e.max * 0.015; },
    die(e, E) { dying.begin(e, E.maw); return true; }, dying: (e, dt, E) => dying.step(e, dt, E.maw), end(e, E) { e.rig.sand.leave(); e.rig.hide = null; if (E.g.world.heard === e.w?.ear) E.g.world.heard = null; },
  },
  mind(e, dt, P) { const W = e.w; if (W.gate && ((W.gt = (W.gt ?? 0) + dt) > 14 || v.copy(e.rig.cur.at(-1).p).sub(W.gate).dot(W.gateN) > 3)) W.gate = null; this.maw.maw_tick(e, dt, P); },
  squads: { worm: ['Sandmaw', 'Boss. It hunts by sound. Lure it up under stone', [['worm', 1]], 200, 12] }, worlds: { dune: { boss: ['worm'] } },
});
