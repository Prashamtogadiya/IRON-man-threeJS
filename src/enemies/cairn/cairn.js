import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand, lerp, smooth, angDiff, segSphere } from '../../core/util.js';
import { army } from '../army/kit.js';
import { SIZE, N, TIE, JETS, cairnRig } from './stones.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3(), o = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), E3 = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const HOT = 0xff5a14, STAND = 7.9, R_WHEEL = 5.3;
/** Rotation with y along this, and z as near as it goes to that. */
const along = (y, z, out) => { Y.copy(y).normalize(); Z.copy(z).addScaledVector(Y, -z.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(Y.y, Y.z, -Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y - Y.x * Y.z)); Z.normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
/** Trunk of the body: place from the heart, and how it is turned. */
const TRUNK = { 0: [0, 0.35, -2.0, -0.08, 0, 0], 1: [1.75, 0.3, 0.75, 0.1, 0.28, -0.12], 2: [-1.75, 0.3, 0.75, 0.1, -0.28, 0.12], 3: [0, 2.05, -0.5, 0.2, 0, 0], 4: [0, 3.35, 0.55, 0.12, 0, 0], 5: [0, -2.05, -0.15, 0, 0, 0], 6: [0, -3.55, -0.25, 0, 0, 0], 7: [3.45, 1.55, -0.2, 0, 0, -0.3], 8: [-3.45, 1.55, -0.2, 0, 0, 0.3], 21: [1.15, 2.5, -2.5, -0.65, 0, -0.3], 22: [-1.15, 1.9, -2.8, -0.8, 0, 0.35], 23: [4.1, 2.75, -0.5, -0.3, 0, -0.55], 24: [-4.2, 2.7, -0.3, -0.2, 0, 0.6], 25: [0.2, 3.2, -2.1, -0.4, 0, 0.1], 26: [0.35, 4.55, -0.1, -0.5, 0, -0.2], 27: [-1.6, -3.0, 0.9, 0.3, 0, 0.3] };
const FIST = [[-1.9, -3.2, 1.6], [-0.1, -3.4, 1.7], [1.7, -3.2, 1.6], [3.2, -2.7, 1.3], [-1.8, -3.1, -0.9], [0, -3.3, -1.0], [1.8, -3.1, -0.9], [3.2, -2.5, -1.0], [-1.7, -0.7, 2.2], [0.2, -0.7, 2.4], [2.0, -0.7, 2.1], [-3.2, -1.7, 1.0], [-3.1, -0.4, -0.4], [3.4, -0.3, 0.3], [-1.6, -0.4, -2.2], [0.5, -0.4, -2.4], [2.2, -0.3, -2.0], [-2.2, 1.9, 1.2], [2.2, 1.9, 1.2], [-2.2, 1.9, -1.2], [2.2, 1.9, -1.2], [0, 2.2, 2.3], [0, 2.2, -2.3], [-2.5, 4, 0], [2.5, 4, 0], [0, 4.2, 2.4], [0, 4.2, -2.4], [-1.8, 5.6, 1.4], [1.8, 5.6, -1.4], [0, 6.2, 0]];
const LIST = [13, 14, 7, 8, 0, 1, 2, 3, 19, 20, 11, 12, 5, 6, 15, 16, 4, 17, 18, 9, 10, 21, 22, 23, 24, 25, 26, 27, 28, 29], ORDER = []; LIST.forEach((x, i) => (ORDER[x] = i)); // which place in a fist, a ring or a wall a stone takes: the big ones first

/**
 * Cairn: a burning heart that wears the rocks around it, and puts them on in a new way for every attack.
 * How to beat it: the stones stop your shots, the heart does not. Break stones, make it break them on the buildings, or get to the side where it has none.
 * shapes: giant, wheel (rolls at you), halo (throws its stones), wall (hides behind them and splits the ground), hammer (all of it falls on you), loose (it has lost hold).
 */
export class Cairn {
  constructor(e, E) { e.wind = 0;
    this.e = e; this.E = E; this.g = E.g; this.F = E.g.physics; this.H = e.pos.clone(); this.H.y += 2; this.H0 = this.H.clone(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.mode = 'giant'; this.t = 0; this.formT = 3; this.act = null; this.last = this.last2 = ''; this.size = 0.4; this.glow = 1; this.jets = []; this.high = 2.4; this.lean = 0; this.leanTo = 0; this.twist = 0; this.dead = 0; this.spin = 0; this.gone = 0; this.lost = 0; this.steps = 0;
    this.hands = [0, 1].map(() => ({ at: new THREE.Vector3(), on: 0, want: 0 })); this.feet = [0, 1].map((i) => ({ p: e.pos.clone().add(v.set(i ? -1.6 : 1.6, 0, 0)), a: new THREE.Vector3(), b: new THREE.Vector3(), k: 1, lift: 0, i }));
    this.L = SIZE.map((z, i) => { const s = Math.cbrt(z[0] * z[1] * z[2]), c = i * 2.4, p = e.pos.clone().add(v.set(Math.cos(c) * rand(3, 13), -2 - rand(3), Math.sin(c) * rand(3, 13))), qr = new THREE.Quaternion().random(); return { i, z, r: s * 0.95, p, p0: p.clone(), q: qr, q0: qr.clone(), v: new THREE.Vector3(), T: new THREE.Vector3(), T0: new THREE.Vector3(), Q: new THREE.Quaternion(), w: new THREE.Vector3(), mode: 'wait', t: -0.3 - i * 0.07, hp: 0, max: (70 + 95 * s) * Math.sqrt(E.g.world.def.threat), k: 0, hot: 0.8, tied: false, tie: TIE[i], soft: 0 }; }); for (const s of this.L) s.hp = s.max;
    e.ws = [...this.L.map((s) => ({ p: s.p, r: s.r, weak: false })), { p: this.H, r: 1.6, weak: true }]; e.cd = 3.4; this.e.height = STAND / 0.62; this.sound('rumble', 1, 260); this.say('Cairn', 'It wears the rocks. Break them, or make it break them on the walls, and hit the heart');
  }
  say(t, x) { this.told ??= {}; if (!this.told[t]) { this.told[t] = 1; this.g.hud.say(t, x, true); } }
  sound(n, vol, range = 200, p = this.H) { this.g.sound.play(n, vol * this.g.near(p, range), p); }
  floor(x, z) { return this.F.land(x, z); }
  hear(k, p, range = 110) { const P = this.g.player; P.shake = Math.max(P.shake, k * this.g.near(p, range)); }

  // ---------------------------------------------------------------- every tick
  step(dt, P) {
    const { e } = this; this.t += dt; this.H0.copy(this.H); e.falls = 1e9; for (const s of this.L) { s.p0.copy(s.p); s.q0.copy(s.q); s.T0.copy(s.T); } this.size += (1 - this.size) * ease(0.8, dt); this.glow += ((this.mode === 'loose' ? 1.25 : 1) + e.wind * 0.8 - this.glow) * ease(4, dt);
    this['m_' + this.mode](dt, P); this.stones(dt, P); this.vents(dt, P); this.smoke(dt); e.spd = Math.hypot(e.vel.x, e.vel.z); this.e.ws[N].r = this.mode === 'loose' ? 2 : 1.6;
    const gone = this.L.filter((s) => s.mode === 'gone').length; if (gone >= 13 && this.mode === 'giant' && !this.act) { this.g.hud.toast('It has too few stones left. Hit the heart', true); this.burst(5); }
  }
  form(mode, T = 0.9) { this.mode = mode; this.t = 0; this.formT = T; this.act = null; this.e.wind = 0; this.e.line = 0; this.e.state = 'move'; for (const s of this.L) if (s.mode === 'on') { s.soft = 1; v.copy(s.p).sub(this.H); s.v.add(w.set(-v.z, rand(1, 6), v.x).multiplyScalar(0.5)); } this.sound('stone', 1); this.sound('rumble', 0.7); }
  /** Back on its feet. */
  stand(cd = 1.6) { const { e } = this; if (this.mode !== 'giant') this.form('giant', 1.1); this.act = null; e.wind = 0; e.line = 0; e.state = 'move'; for (const h of this.hands) h.want = 0; this.leanTo = 0; e.cd = rand(cd, cd * 1.35) / (0.8 + e.stage * 0.2); for (const x of this.feet) { v.set(x.i ? -1.7 : 1.7, 0, 0).applyAxisAngle(UP, e.yaw).add(e.pos); x.p.set(v.x, this.floor(v.x, v.z), v.z); x.k = 1; } }
  /** The capsule goes where the heart is. */
  carry(y) { const { e } = this; e.pos.set(this.H.x, y, this.H.z); e.cp.copy(e.pos); e.cp.y += e.off; e.char?.teleport(e.cp); e.vy = 0; e.air = true; e.height = Math.max(1, this.H.y - y) / 0.62; }
  aimYaw(P) { return Math.atan2(P.pos.x - this.H.x, P.pos.z - this.H.z); }

  // ---------------------------------------------------------------- giant
  m_giant(dt, P) {
    const { e, E, F } = this, busy = this.act, ready = this.t > this.formT, d = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z), go = ready && !busy && d > 13 ? 1 : 0, dir = E.steer(e, P, dt); E.turn(e, busy?.yaw ?? (e.goal && go ? dir : this.aimYaw(P)), busy ? (busy.slow ?? 1.2) : 1.5, dt);
    const sp = go * e.speed * (d > 90 ? 1.9 : 1) * clamp(1 - Math.abs(angDiff(e.yaw, dir)) * 0.6, 0.15, 1); E.ground(e, Math.sin(e.yaw) * sp, Math.cos(e.yaw) * sp, dt); if (!busy && e.dist > 210) { const s = this.g.world.spawnPoint(P.pos, 45, 95); this.H.set(s.x, 3, s.z); this.carry(this.floor(s.x, s.z) + 0.2); for (const x of this.L) if (x.mode === 'on') { x.p.set(s.x + rand(-9, 9), -3, s.z + rand(-9, 9)); x.p0.copy(x.p); x.T.copy(x.p); x.T0.copy(x.p); x.v.set(0, 0, 0); x.soft = 1; } this.t = 0; this.stand(1); return; }
    const mid = (this.feet[0].p.y + this.feet[1].p.y) / 2, bob = Math.sin(this.t * 1.7) * 0.12 - (this.crouch ?? 0); this.high += (STAND - this.high) * ease(this.formT > 1.5 ? 1.1 : 3.2, dt); v.set(e.pos.x, Math.max(e.pos.y, mid - 0.6) + this.high + bob, e.pos.z); this.H.lerp(v, ease(14, dt)); e.height = Math.max(3, this.H.y - e.pos.y) / 0.62;
    this.lean += (this.leanTo + clamp(e.spd / 60) - this.lean) * ease(6, dt); this.twist += ((busy?.twist ?? Math.sin(this.gait ?? 0) * 0.12 * clamp(e.spd / 5)) - this.twist) * ease(7, dt); this.q.setFromEuler(E3.set(this.lean, e.yaw, 0)); this.walk(dt); this.body();
    if (busy) { busy.t += dt; this[busy.id](dt, P, busy); } else if (ready && e.cd <= 0 && !P.dead && e.dist < 130) this.choose(P, d);
  }
  choose(P, d) {
    const { e } = this, S = e.stage, high = P.pos.y - this.floor(P.pos.x, P.pos.z) > 15, see = this.F.clear(this.H, P.pos), T = [['slam', d < 19 && !high ? 4 : 0], ['punch', d < 52 && see ? 2.8 : 0], ['heave', d > 16 && see ? 2.3 : 0], ['fissure', !high && d < 75 ? 2.4 : 0], ['wheel', d > 15 ? 2.4 : 0], ['halo', S > 1 ? 2.2 : 0], ['wall', S > 1 && d < 80 ? 1.9 : 0], ['hammer', S > 2 ? 2.8 : 0]].filter((x) => x[1] > 0 && x[0] !== this.last); this.used ??= {}; const least = Math.min(...T.map((x) => this.used[x[0]] ?? 0)); for (const x of T) { if (x[0] === this.last2) x[1] *= 0.2; x[1] /= (1 + (this.used[x[0]] ?? 0) - least) ** 2; } // what it has not done for long comes first
    let r = rand(T.reduce((n, x) => n + x[1], 0)); for (const x of T) if ((r -= x[1]) <= 0) return this.begin(x[0]); if (T.length) this.begin(T[0][0]);
  }
  begin(id) {
    const { e, E } = this; this.last2 = this.last; this.last = id; (this.used ??= {})[id] = (this.used[id] ?? 0) + 1; E.tell(e, { slam: 'Slam', punch: 'Fist', heave: 'Boulder', fissure: 'Fissure', wheel: 'Wheel', halo: 'Halo', wall: 'Wall', hammer: 'Hammer' }[id]);
    if (id === 'wheel' || id === 'halo' || id === 'wall' || id === 'hammer') { this.form(id, id === 'wheel' ? 0.95 : 1.1); this.n = 0; this.k = 0; this.turnT = 0; this.cool = 0; this.wheelYaw = e.yaw; } else this.act = { id, t: 0, n: 0 };
    if (id === 'wheel') this.say('It rolls', 'Turn hard at the last moment, with a wall behind you'); if (id === 'halo') this.say('It throws its own stones', 'Every stone that hits a building is lost to it'); if (id === 'wall') this.say('It hides behind a wall', 'Fly round it or over it: the heart is bare on the other side'); if (id === 'hammer') this.say('All of it, from above', 'Leave the circle, then hit the heart while it is stuck');
  }
  /** Feet that stay where they are put down. */
  walk(dt) {
    const { e, g } = this; this.gait = (this.gait ?? 0) + dt * 3; for (const x of this.feet) {
      v.set(x.i ? -1.75 : 1.75, 0, 0).applyAxisAngle(UP, e.yaw).add(e.pos).addScaledVector(e.vel, 0.38); v.y = this.floor(v.x, v.z); if (Math.abs(v.y - e.pos.y) > 3.5) v.y = e.pos.y; const other = this.feet[1 - x.i];
      if (x.k >= 1) { if (other.k > 0.85 && Math.hypot(v.x - x.p.x, v.z - x.p.z) > (e.spd > 1 ? 2.3 : 1.1)) { x.k = 0; x.a.copy(x.p); x.b.copy(v); this.gait = x.i ? Math.PI / 2 : -Math.PI / 2; } }
      else { x.b.lerp(v, ease(5, dt)); x.k = Math.min(1, x.k + dt / 0.56); const k = smooth(x.k); x.p.lerpVectors(x.a, x.b, k); x.p.y += Math.sin(Math.PI * Math.min(1, x.k * 1.04)) * 1.5; if (x.k >= 1) { x.p.y = x.b.y; this.steps++; this.hear(0.42, x.p, 75); g.fx.dust(x.p, 12); if (this.steps % 2) g.fx.crack(x.p, 2.2); this.sound('slam', 0.55, 130, x.p); g.world.blast(x.p, 2.8, 5); const P = g.player; if (Math.hypot(P.pos.x - x.p.x, P.pos.z - x.p.z) < 2.6 && P.feet - x.p.y < 2.5) P.damage(e.dmg * 0.4, x.p, 16); } }
    }
  }
  /** Places of all stones while it stands. */
  body() {
    const { L, H } = this; q2.copy(this.q).multiply(q.setFromAxisAngle(UP, this.twist)); const breathe = 1 + 0.03 * Math.sin(this.t * 2.2); f.set(0, 0, 1).applyQuaternion(q2);
    for (const k in TRUNK) { const s = L[k], T = TRUNK[k], low = k === '6' || k === '27', R = low ? this.q : q2; s.T.set(T[0] * breathe, T[1], T[2] * breathe).applyQuaternion(R).add(H); s.Q.setFromEuler(E3.set(T[3], T[4], T[5])).premultiply(R); } const P = this.g.player; v.copy(P.pos).sub(L[4].T).normalize(); const face = clamp(angDiff(this.e.yaw, Math.atan2(v.x, v.z)), -1, 1); L[4].Q.setFromEuler(E3.set(clamp(-v.y, -0.6, 0.6) + 0.1, this.e.yaw + face, 0));
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1; l.set(side, 0, 0).applyQuaternion(q2); const x = this.feet[i]; v.set(side * 1.05, -4.0, -0.2).applyQuaternion(this.q).add(H); w.copy(x.p); w.y += 1.15; this.limb(v, w, f, 2.15, 2.15, L[15 + i], L[17 + i], 0.5); a.set(0, 0, 1).applyAxisAngle(UP, this.e.yaw); L[19 + i].T.copy(x.p).addScaledVector(a, 0.45); L[19 + i].T.y += 0.55; along(UP, a, L[19 + i].Q);
      const h = this.hands[i], sw = Math.sin((this.gait ?? 0) + i * Math.PI) * 0.9 * clamp(this.e.spd / 5); h.on += (h.want - h.on) * ease(h.fast ?? 6, 1 / 60); v.set(side * 3.75, 1.0, 0).applyQuaternion(q2).add(H); w.set(side * 4.7, -3.4 + 0.15 * Math.sin(this.t * 1.7 + i), 1.1 + sw * 1.4).applyQuaternion(q2).add(H); w.lerp(h.at, h.on); b.copy(f).multiplyScalar(-1).addScaledVector(l, 0.8); this.limb(v, w, b, 2.5, 2.9, L[9 + i], L[11 + i], 0.52); L[13 + i].T.copy(w); L[13 + i].Q.copy(L[11 + i].Q);
      L[28 + i].T.copy(L[11 + i].T).addScaledVector(l, 0.9); L[28 + i].Q.copy(L[11 + i].Q);
    }
  }
  /** Two stones between two points, bent towards 'out'. When they are too far apart the melt stretches. */
  limb(A, B, out, la, lb, sa, sb, m) { u.copy(B).sub(A); const d = u.length() || 1; u.multiplyScalar(1 / d); const k = Math.min(d, (la + lb) * 0.995), c = clamp((la * la + k * k - lb * lb) / (2 * la * k), -1, 1); o.copy(out).addScaledVector(u, -out.dot(u)).normalize(); Y.copy(A).addScaledVector(u, la * c * (d / k)).addScaledVector(o, la * Math.sqrt(1 - c * c)); const K = (this.K ??= new THREE.Vector3()).copy(Y); sa.T.copy(A).lerp(K, m); sb.T.copy(K).lerp(B, m * 0.92); along(v.copy(K).sub(A), out, sa.Q); along(v.copy(B).sub(K), out, sb.Q); }

  // ---------------------------------------------------------------- blows of the giant
  slam(dt, P, A) {
    const { e, g } = this, many = e.stage > 2 ? 3 : 1, warn = A.n ? 0.62 : 1.05; e.wind = clamp(A.t / warn); A.yaw = this.aimYaw(P); A.slow = A.t < warn * 0.6 ? 2 : 0.2; f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); l.set(f.z, 0, -f.x);
    if (!A.at) A.at = new THREE.Vector3(); if (A.t < warn * 0.62) { v.copy(P.pos).addScaledVector(P.vel, 0.4).sub(e.pos).setY(0); v.clampLength(5, 17); A.at.copy(e.pos).add(v); A.at.y = this.floor(A.at.x, A.at.z); } else if (!A.zone) { A.zone = true; g.fx.zone(A.at, 7, HOT, warn * 0.45); }
    for (let i = 0; i < 2; i++) { const h = this.hands[i], one = many > 1 && A.n < 2, on = !one || A.n === i; h.fast = A.hit ? 30 : 7; if (!on) { h.want = 0; continue; } h.want = 1; if (A.hit) h.at.copy(A.at).addScaledVector(l, one ? 0 : i ? -1.3 : 1.3).setY(A.at.y + 1); else h.at.copy(this.H).addScaledVector(f, -0.5).addScaledVector(l, i ? -1.9 : 1.9).setY(this.H.y + 7.2); } this.leanTo = A.hit ? 0.42 : -0.2;
    if (!A.hit && A.t > warn) { A.hit = A.t; e.wind = 0; this.sound('whoosh', 1); }
    if (A.hit && !A.done && A.t > A.hit + 0.13) { A.done = true; const big = A.n === many - 1; this.quake(A.at, big ? 7 : 5.5, big ? 15 : 11, e.dmg); if (e.stage > 1) for (let i = 0; i < 6; i++) { const k = i * 1.047 + rand(0.5); this.vent(v.set(A.at.x + Math.cos(k) * 9, 0, A.at.z + Math.sin(k) * 9), 0.55 + i * 0.05, 9, 1.8); } }
    if (A.hit && A.t > A.hit + (A.n < many - 1 ? 0.45 : 0.95)) { if (++A.n < many) { A.t = 0; A.hit = A.done = A.zone = 0; } else this.stand(1.5); }
  }
  /** Something heavy lands. R: who stands there is under it. far: who stands on the ground is thrown. */
  quake(p, R, far, dmg) {
    const { g } = this, P = g.player; v.copy(p); v.y += 0.4; g.fx.impact(v, UP, R * 0.9, 0xffa050); g.fx.wave(p, far); g.fx.crack(p, R); g.fx.ring(v, far, HOT, UP, 0.5); g.fx.light(v, HOT, 260); g.fx.debris?.burst?.(v, UP, 16, 9, 0.5, 'stone', 0x3a3432, 1); g.world.blast(p, R * 1.6, 12); this.sound('crash', 1, 260, p); this.sound('huge', 0.7, 260, p); this.hear(0.95, p, 120); g.input.rumble(g.near(p, 70), 260);
    if (g.shots.pools.length < 10) { g.shots.pools.push({ p: p.clone(), r: R * 0.7, t: 5, k: 0.5 }); g.fx.scorch(p, R * 0.75, HOT); } const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z), y = P.feet - p.y; if (d < R && y < R * 0.8) P.damage(dmg, p, 24); else if (d < far && y < 1.2 && P.mode === 'ground') P.damage(dmg * 0.45, p, 18);
  }
  punch(dt, P, A) {
    const { e, E } = this, many = e.stage > 1 ? 2 : 1, i = A.n % 2 ? 0 : 1, h = this.hands[i], fist = this.L[13 + i], fore = this.L[11 + i]; if (fist.mode !== 'on') { if (fist.mode !== 'shot' || A.t > 2.4) { if (++A.n >= 4 || A.shot) return this.stand(1); } A.shot || (A.t = 0); if (A.shot && A.t > A.shot + (A.n + 1 < many ? 0.5 : 1.3)) { if (++A.n < many) { A.t = 0; A.shot = 0; } else this.stand(1.4); } this.leanTo = 0.2; return; }
    if (A.shot) { if (A.t > A.shot + 0.6) { if (++A.n < many) { A.t = 0; A.shot = 0; } else this.stand(1.4); } return; }
    A.yaw = this.aimYaw(P); A.slow = 2.4; e.wind = clamp(A.t / 0.95); e.state = 'aim'; e.line = 1; (e.at ??= new THREE.Vector3()); if (A.t < 0.75) E.predict(fist.p, 72, e.at, 0.8); f.copy(e.at).sub(this.H).normalize(); h.want = 1; h.fast = 9; h.at.copy(this.H).addScaledVector(f, -3.4); l.set(f.z, 0, -f.x).normalize(); h.at.addScaledVector(l, i ? -4.4 : 4.4); h.at.y += 1.6; A.twist = i ? -0.75 : 0.75; fist.hot = 1.4; fore.hot = 1.1; this.hand(fist.p);
    if (A.t > 0.95) { e.line = 0; e.state = 'move'; e.wind = 0; h.want = 0; A.twist = i ? 0.6 : -0.6; A.shot = A.t; v.copy(e.at).sub(fist.p).normalize(); this.fire(fist, v, 72, e.dmg * 1.05, 0.85); this.fire(fore, v, 66, e.dmg * 0.6, 0.85); this.sound('smash', 0.9); this.sound('whoosh', 1); this.hear(0.3, this.H); }
  }
  heave(dt, P, A) {
    const { e, E, g } = this, s = this.L[21]; f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); l.set(f.z, 0, -f.x); A.yaw = this.aimYaw(P); A.slow = 1.8; e.wind = clamp(A.t / 1.5); if (!A.up) { A.up = new THREE.Vector3(); s.mode = 'held'; s.hp = s.max * 1.6; }
    const k = A.t < 0.55 ? 0 : smooth(clamp((A.t - 0.55) / 0.6)); a.copy(this.H).addScaledVector(f, 5).setY(this.floor(this.H.x + f.x * 5, this.H.z + f.z * 5) + 0.4); b.copy(this.H).addScaledVector(f, -0.4); b.y += 7; A.up.lerpVectors(a, b, k); this.leanTo = lerp(0.75, -0.25, k); this.crouch = 2.2 * (1 - k); for (let i = 0; i < 2; i++) { const h = this.hands[i]; h.want = 1; h.fast = 8; h.at.copy(A.up).addScaledVector(l, i ? -2.1 : 2.1); }
    if (A.n === 0 && A.t > 0.5) { A.n = 1; s.big = 0.4; s.p.copy(a); s.p.y -= 1.5; g.fx.dust(a, 30); g.fx.crack(a, 4); this.sound('crash', 0.8); this.hear(0.4, a); } if (A.n === 1) { s.big += (2.5 - s.big) * ease(4, dt); s.p.lerp(A.up, ease(16, dt)); s.v.set(0, 0, 0); s.hot = 1; s.k = 1; }
    if (A.t > 1.5 && A.n === 1) { A.n = 2; e.wind = 0; E.predict(s.p, 62, v, 0.85); const T = s.p.distanceTo(v) / 62; w.copy(v).sub(s.p).normalize(); this.fire(s, w, 62, e.dmg * 1.25, 1.6); s.v.y += 6 * T; s.grav = 12; s.life = 4; s.lose = true; this.sound('whoosh', 1); this.leanTo = 0.5; for (const h of this.hands) { h.fast = 14; h.at.copy(this.H).addScaledVector(f, 5); } A.twist = 0; }
    if (A.t > 2.1) { this.crouch = 0; this.stand(1.5); }
  }
  fissure(dt, P, A) {
    const { e, g } = this; A.yaw = this.aimYaw(P); A.slow = A.t < 0.6 ? 2 : 0.1; e.wind = clamp(A.t / 0.9); this.leanTo = A.t < 0.9 ? -0.22 : 0.25; const h = this.hands; for (let i = 0; i < 2; i++) { f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); l.set(f.z, 0, -f.x); h[i].want = 1; h[i].fast = A.n ? 26 : 7; h[i].at.copy(this.H).addScaledVector(f, A.n ? 4 : 1).addScaledVector(l, i ? -3.6 : 3.6); h[i].at.y = A.n ? this.floor(h[i].at.x, h[i].at.z) + 1 : this.H.y + 5; }
    if (A.t > 0.95 && !A.n) { A.n = 1; e.wind = 0; const lines = e.stage > 1 ? 3 : 1, len = clamp(Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) + 16, 34, 70); this.sound('crash', 1); this.sound('rumble', 1, 260); this.hear(0.7, this.H); v.copy(h[0].at).lerp(h[1].at, 0.5); g.fx.wave(v, 9); g.fx.crack(v, 5); for (let j = 0; j < lines; j++) { const y = e.yaw + (j - (lines - 1) / 2) * 0.42; for (let x = 8, i = 0; x < len; x += 5.4, i++) this.vent(w.set(e.pos.x + Math.sin(y) * x, 0, e.pos.z + Math.cos(y) * x), 0.42 + i * 0.1, 13, 1.9); } }
    if (A.t > 1.9) this.stand(1.5);
  }
  /** The line to the aim starts here. It is drawn in the frame of a monster that only turns about the upright. */
  hand(p) { const { e } = this, s = Math.sin(e.yaw), k = Math.cos(e.yaw), x = p.x - e.pos.x, z = p.z - e.pos.z; e.rig.hand[0] = x * k - z * s; e.rig.hand[1] = p.y - e.pos.y; e.rig.hand[2] = x * s + z * k; }

  // ---------------------------------------------------------------- wheel
  m_wheel(dt, P) {
    const { e, E, F, g } = this, up = this.t < this.formT; this.high += (R_WHEEL - this.high) * ease(6, dt); if (!e.air) this.hop = 0; e.wind = up ? this.t / this.formT : 0; const want = this.aimYaw(P);
    if (up) { this.wheelYaw += clamp(angDiff(this.wheelYaw, want), -3 * dt, 3 * dt); this.k += dt * 14 * this.t; E.ground(e, 0, 0, dt); if (!this.lane && this.t > this.formT * 0.55) { this.lane = true; f.set(Math.sin(this.wheelYaw), 0, Math.cos(this.wheelYaw)); g.fx.lane(e.pos, f, 70, 7, 0xff4030, 0.6); } if (Math.random() < 0.5) { v.copy(this.H); v.y -= R_WHEEL - 0.4; g.fx.sparks(v, 4, 0xffa040, 12); } }
    else {
      this.lane = false; if (!this.turnT) { this.turnT = this.t; this.v = 14; this.hitP = false; this.sound('roar', 0.5, 260); } const roll = this.t - this.turnT, top = 37 + e.stage * 4, off = angDiff(this.wheelYaw, want), past = Math.abs(off) > 1.7 && e.dist > 24; this.v += ((past ? 6 : top) - this.v) * ease(past ? 1.9 : 1.5, dt); const bend = (past ? 2.6 : 0.95) * dt; this.wheelYaw += clamp(off, -bend, bend); f.set(Math.sin(this.wheelYaw), 0, Math.cos(this.wheelYaw));
      E.ground(e, f.x * this.v, f.z * this.v, dt); this.k += (this.v / R_WHEEL) * dt; if (past && !this.was) { this.n++; this.hitP = false; } this.was = past; const hd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
      if (!e.air && !this.hop && Math.abs(off) < 0.35 && hd < 40 && hd > 12 && P.pos.y > this.H.y + 5) { this.hop = 1; const y = Math.min(30, P.pos.y - this.H.y + 2); e.vy = Math.sqrt(60 * g.world.def.gravity * y); e.air = true; v.copy(e.pos); g.fx.wave(v, 8); this.sound('slam', 1); } if (e.air) this.airT = (this.airT ?? 0) + dt; else { if ((this.airT ?? 0) > 0.5) this.quake(e.pos, 4, 9, e.dmg * 0.6); this.airT = 0; }
      if (!this.hitP && P.pos.distanceTo(this.H) < R_WHEEL + 1.2) { this.hitP = true; if (P.damage(e.dmg * 1.15, this.H, 34)) { this.sound('smash', 1); this.v *= 0.7; } }
      if ((this.cool -= dt) < 0) { this.cool = 0.16; v.copy(e.pos); if (!e.air) { g.fx.dust(v, 5); v.y += 0.3; g.fx.sparks(v, 9, 0xffa040, 14); if (g.shots.pools.length < 10 && Math.random() < 0.6) g.shots.pools.push({ p: v.clone(), r: 1.9, t: 3.5, k: 0.4 }); this.sound('stone', 0.6, 140); this.hear(0.2, v, 60); } g.world.blast(v, 4.4, 9); }
      const wall = this.v > 22 && F.castNormal(v.copy(this.H).setY(Math.max(this.H.y - 1, e.pos.y + 2.5)), f, R_WHEEL + this.v * dt + 0.8); if (wall && wall.n.y < 0.5) { v.addScaledVector(f, wall.t); w.set(wall.n.x, wall.n.y, wall.n.z); g.fx.impact(v, w, 7, 0xffa050); g.world.blast(v, 13, 16); this.sound('huge', 1, 300); this.sound('crash', 1, 300); this.hear(1, v, 140); g.hud.toast('It broke on the wall. The heart is open', true); g.goals.bump('bait'); if (e.dist < 60) g.slow(0.35); this.E.damage(e, e.max * 0.03, this.H, 'crash'); if (!e.dead && this.mode === 'wheel') this.burst(5.4, w); return; }
      if (this.n > 1 + e.stage || roll > 15 || F.height(e.pos.x, e.pos.z) < -30) { e.yaw = this.wheelYaw; this.stand(1.6); return; }
    }
    this.H.set(e.pos.x, e.pos.y + this.high, e.pos.z); e.height = this.high / 0.62; e.yaw = this.wheelYaw; q2.setFromAxisAngle(UP, this.wheelYaw); q.setFromAxisAngle(v.set(1, 0, 0), this.k); q2.multiply(q); this.q.copy(q2);
    for (const s of this.L) { const i = ORDER[s.i], rim = i < 21, n = rim ? 21 : 9, c = ((rim ? i : i - 21) / n) * 6.2832, r = rim ? R_WHEEL - 1.0 : 2.6; s.T.set(rim ? (i % 2 ? 0.32 : -0.32) : i % 2 ? 0.7 : -0.7, Math.sin(c) * r, Math.cos(c) * r); s.Q.copy(along(v.set(0, Math.cos(c), -Math.sin(c)), w.set(rim ? 1 : 0, Math.sin(c) * 0.2, Math.cos(c) * 0.2), q)).premultiply(q2); s.T.applyQuaternion(q2).add(this.H); }
  }

  // ---------------------------------------------------------------- halo
  m_halo(dt, P) {
    const { e, E, g } = this, many = 5 + e.stage * 2, y0 = this.floor(this.H.x, this.H.z), end = this.k >= many; w.copy(this.H).sub(P.pos).setY(0); const d = w.length() || 1; w.multiplyScalar(1 / d); a.set(w.z, 0, -w.x).multiplyScalar(e.dir * 5); a.addScaledVector(w, clamp(34 - d, -9, 9)); a.y = clamp((end && this.t > this.over + 0.6 ? y0 + 5 : Math.max(y0 + 15, Math.min(P.pos.y + 4, y0 + 34))) - this.H.y, -14, 9);
    this.vel.lerp(a, ease(2.2, dt)); const s0 = this.vel.length(); if (s0 > 0.5) { v.copy(this.vel).multiplyScalar(1 / s0); if (this.F.cast(this.H, v, 7) < 6.8) { this.vel.multiplyScalar(0.4); e.dir *= -1; this.vel.y += 3; } } this.H.addScaledVector(this.vel, dt); e.vel.copy(this.vel); this.carry(this.H.y - 5); E.turn(e, this.aimYaw(P), 2, dt); this.spin += dt * (1.5 + e.stage * 0.3);
    for (const s of this.L) { const i = ORDER[s.i], big = i < 14, n = big ? 14 : 16, c = ((big ? i : i - 14) / n) * 6.2832 + this.spin * (big ? 1 : -1.4), r = big ? 7.4 : 4.9; s.T.set(Math.cos(c) * r, 0, Math.sin(c) * r).applyEuler(E3.set(big ? 0.5 : -0.9, e.yaw + 0.6, big ? 0.25 : 0.4)); s.T.add(this.H); s.Q.setFromEuler(E3.set(c, c * 1.7, i)); if (s.aim > 0) { s.aim -= dt; s.hot = 1.6; v.copy(P.pos).sub(this.H).normalize(); s.T.addScaledVector(v, 2.5); if (s.aim <= 0) { E.predict(s.p, 76, v, 0.62 + 0.12 * e.stage); v.sub(s.p).normalize(); this.fire(s, v, 76, e.dmg * 0.62, 0.7); s.lose = true; this.sound('whoosh', 0.8); g.fx.flash(s.p, 2.2, HOT, 0.12); } } }
    if (this.t > this.formT && !end && (this.cool -= dt) < 0 && !P.dead) { this.cool = 0.62 - e.stage * 0.08; const l_ = this.L.filter((s) => s.mode === 'on' && !(s.aim > 0) && ORDER[s.i] < 22); if (l_.length) { const s = l_[Math.floor(rand(l_.length))]; s.aim = 0.5; this.sound('tell', 0.5, 170, s.p); } if (++this.k >= many) this.over = this.t; }
    e.wind = end ? 0 : 0.3; if (end && this.t > this.over + 0.6) { e.open = Math.max(e.open, 0.1); if (this.t > this.over + 4.2 || this.H.y - y0 < 6) this.land(); }
  }
  /** Out of the air, onto its feet. */
  land() { const y = this.floor(this.H.x, this.H.z); this.high = Math.max(1.5, this.H.y - y); this.vel.set(0, 0, 0); this.carry(y + 0.05); this.e.vel.set(0, 0, 0); this.stand(1.6); }

  // ---------------------------------------------------------------- wall
  m_wall(dt, P) {
    const { e, E, g } = this; E.ground(e, 0, 0, dt); this.high += (4.6 - this.high) * ease(3, dt); this.H.lerp(v.set(e.pos.x, e.pos.y + this.high + Math.sin(this.t * 2) * 0.3, e.pos.z), ease(8, dt)); e.height = this.high / 0.62; E.turn(e, this.aimYaw(P), 0.62 + e.stage * 0.08, dt); const pitch = clamp(Math.atan2(P.pos.y - this.H.y, Math.max(6, Math.hypot(P.pos.x - this.H.x, P.pos.z - this.H.z))), -0.1, 0.75); this.k += (pitch - this.k) * ease(0.9, dt); q2.setFromEuler(E3.set(-this.k, e.yaw, 0));
    for (const s of this.L) { const i = ORDER[s.i], c = i * 2.39996, r = Math.sqrt((i + 0.5) / N), th = r * 1.05; s.T.set(Math.sin(th) * Math.cos(c) * 7.6, Math.sin(th) * Math.sin(c) * 6.4 + 0.6, Math.cos(th) * 7.2).applyQuaternion(q2).add(this.H); s.Q.setFromEuler(E3.set(0, 0, c + 0.4 * Math.sin(this.t + i))).premultiply(q2); }
    if (this.t > this.formT && (this.cool -= dt) < 0 && this.t < 8 && !P.dead) { this.cool = 1.25 - e.stage * 0.15; this.n++; e.wind = 1; v.copy(P.pos).addScaledVector(P.vel, 0.55); const many = e.stage > 2 ? 5 : 3; for (let i = 0; i < many; i++) { const c = i * 2.4 + this.n; this.vent(w.set(v.x + (i ? Math.cos(c) * 6.5 : 0), 0, v.z + (i ? Math.sin(c) * 6.5 : 0)), 0.75 + i * 0.07, Math.max(13, P.pos.y - this.floor(v.x, v.z) + 6), 2.3); } this.sound('rumble', 0.8); }
    e.wind = Math.max(0, e.wind - dt * 1.5); if (this.t > 9) this.stand(1.3);
  }

  // ---------------------------------------------------------------- hammer
  m_hammer(dt, P) {
    const { e, g, F } = this; if (!this.n) { // gather above you, then lock
      const T = this.formT + 1.1, lock = this.t > T; e.wind = clamp(this.t / T); if (!lock) { v.copy(P.pos).addScaledVector(P.vel, 0.35); const y = this.floor(v.x, v.z); v.y = Math.max(P.pos.y + 19, y + 27); this.vel.copy(v).sub(this.H).multiplyScalar(2.6).clampLength(0, 58); this.H.addScaledVector(this.vel, dt); } else if (!this.lane) { this.lane = true; this.vel.set(0, 0, 0); v.set(this.H.x, this.floor(this.H.x, this.H.z), this.H.z); g.fx.zone(v, 9, 0xff3b20, 0.6); this.sound('charge', 1, 300); }
      if (this.t > T + 0.5) { this.n = 1; this.lane = false; this.v = 30; this.sound('whoosh', 1, 300); } this.carry(this.H.y - 5);
    } else if (this.n === 1) { // down
      this.v += 190 * dt; const s = this.v * dt, r = F.cast(this.H, DOWN, s + 5.6); if (P.pos.distanceTo(v.copy(this.H).setY(this.H.y - 2)) < 5.8 && !this.hitP) { this.hitP = true; P.damage(e.dmg * 1.4, this.H, 30); } if (r < s + 5.6) { this.H.y -= Math.max(0, r - 5.2); this.n = 2; this.t = 0; this.hitP = false; v.copy(this.H); v.y -= 5.2; const at = v.clone(); this.quake(at, 9.5, 20, e.dmg * 1.3); for (let i = 0; i < 8; i++) { const c = i * 0.785; this.vent(w.set(at.x + Math.cos(c) * 13, 0, at.z + Math.sin(c) * 13), 0.35 + (i % 2) * 0.3, 15, 2.2); } this.carry(at.y); if (e.dist < 40) g.slow(0.25); g.hud.toast('It is stuck. Hit the heart', true); } else { this.H.y -= s; this.carry(this.H.y - 5); }
    } else { e.open = Math.max(e.open, 0.1); if (this.t > 3.2) { this.high = 5; this.stand(1.6); return; } if (this.t > 2.4) this.hear(0.2, this.H, 60); }
    q2.setFromEuler(E3.set(0, e.yaw, 0)); for (const s of this.L) { const T = FIST[ORDER[s.i]], out = this.n > 1 && T[1] > 3 ? 2.2 : 1; s.T.set(T[0] * out, T[1] * (out > 1 ? 0.5 : 1) + (this.n > 1 ? 0 : -0.5), T[2] * out).applyQuaternion(q2).add(this.H); s.Q.setFromEuler(E3.set(0, (s.i * 1.3) % 0.7, (s.i * 0.9) % 0.5)).premultiply(q2); }
  }

  // ---------------------------------------------------------------- it loses hold
  burst(T, n = null) {
    const { e, g } = this; this.form('loose', 0); this.looseT = T; e.open = T; this.sound('boom', 1, 260); g.fx.explode(this.H, 7, 0xff9040); g.fx.light(this.H, HOT, 300);
    for (const s of this.L) if (s.mode === 'on' || s.mode === 'held') { v.copy(s.p).sub(this.H).normalize(); s.mode = 'loose'; s.t = 0; s.tied = false; s.aim = 0; s.big = 1; s.v.copy(v).multiplyScalar(rand(7, 15)); s.v.y += rand(4, 11); if (n) s.v.addScaledVector(n, rand(4, 12)); s.w.randomDirection().multiplyScalar(rand(2, 6)); } this.vel.set(0, 0, 0);
  }
  m_loose(dt, P) {
    const { e, E, g } = this, y = this.floor(this.H.x, this.H.z); this.H.y += clamp(y + 2.4 + Math.sin(this.t * 2.4) * 0.3 - this.H.y, -9 * dt * Math.min(3, 1 + this.t * 3), 5 * dt); w.copy(this.H).sub(P.pos).setY(0).normalize().multiplyScalar(3); this.vel.lerp(w, ease(1, dt)); v.copy(this.vel).normalize(); if (this.F.cast(this.H, v, 3) > 2.9) this.H.addScaledVector(this.vel, dt); this.carry(Math.min(this.H.y - 1, y + 0.1)); e.open = Math.max(e.open, 0.1);
    if (Math.random() < 0.5) g.fx.fireAt(v.copy(this.H).add(w.randomDirection()), 1.5); if (this.t > this.looseT - 0.9 && !this.lane) { this.lane = true; g.fx.zone(v.set(this.H.x, y, this.H.z), 9, HOT, 0.9); this.sound('charge', 0.7); this.E.tell(e, 'Gathering'); } if (this.t > this.looseT) { this.lane = false; e.open = 0; this.high = 2.4; this.land(); this.formT = 1.7; if (P.pos.distanceTo(this.H) < 9) P.damage(e.dmg * 0.4, this.H, 26); g.fx.wave(v.copy(this.H).setY(y), 10); for (const s of this.L) if (s.mode === 'loose') { s.mode = 'back'; s.t = -s.i * 0.018; } }
  }

  // ---------------------------------------------------------------- stones
  fire(s, dir, speed, dmg, reach) { s.mode = 'shot'; s.t = 0; s.v.copy(dir).multiplyScalar(speed); s.w.randomDirection().multiplyScalar(5); s.dmg = dmg; s.life = reach; s.tied = false; s.done = false; s.grav = 0; s.hot = 1.5; s.lose = false; s.aim = 0; }
  stones(dt, P) {
    const { g, F } = this, G = 24 * g.world.def.gravity, form = clamp(this.t / Math.max(0.3, this.formT)); for (const s of this.L) {
      s.t += dt; let hot = 0.35 + this.e.wind * 0.55;
      if (s.mode === 'on') { s.tied = true; s.k = Math.min(1, s.k + dt * 2); const k = s.soft > 0 ? lerp(26, 300, form * form) : 300, c = 2 * Math.sqrt(k) * 0.82; if (form >= 1) s.soft = 0; v.copy(s.T).sub(s.p); const far = v.length(); w.copy(s.T).sub(s.T0).multiplyScalar(1 / dt); if (s.soft || w.lengthSq() > 3600) w.multiplyScalar(0); s.v.sub(w).addScaledVector(v, k * dt).multiplyScalar(1 / (1 + c * dt)).add(w); const top = far > 30 ? 140 : 95; s.v.clampLength(0, top); s.p.addScaledVector(s.v, dt); s.q.slerp(s.Q, ease(s.soft ? 6 : 16, dt)); }
      else if (s.mode === 'held') { s.tied = true; s.q.slerp(s.Q, ease(4, dt)); hot = 1; }
      else if (s.mode === 'back') { s.tied = s.p.distanceTo(this.H) < 13; if (s.t > 0) { v.copy(s.T).sub(s.p); const d = v.length() || 1, sp = Math.min(42, 8 + s.t * 26); v.multiplyScalar(1 / d); v.y += clamp(d / 40, 0, 0.5) * (1 - clamp(s.t)); s.v.lerp(v.multiplyScalar(sp), ease(5, dt)); s.p.addScaledVector(s.v, dt); s.q.slerp(s.Q, ease(3, dt)); hot = 0.9; if (d < 2.2 || s.t > 4) { s.mode = 'on'; s.soft = 0; s.big = 1; this.clack(s); } } }
      else if (s.mode === 'wait') { s.k = 0; if (s.t > 0) { s.k = 1e-3; s.mode = 'back'; s.t = 0; s.v.set(rand(-3, 3), rand(9, 15), rand(-3, 3)); s.p.y = this.floor(s.p.x, s.p.z) - 0.6; s.p0.copy(s.p); if (g.near(s.p, 90) > 0) { v.copy(s.p); v.y += 0.8; g.fx.dust(v, 6); g.fx.debris?.burst?.(v, UP, 3, 5, 0.2, 'stone', 0x3a3432, 1); } } }
      else if (s.mode === 'gone') { s.k = 0; if (s.t > 0 && this.mode !== 'loose') { s.hp = s.max; const c = rand(6.28); s.p.set(this.H.x + Math.cos(c) * rand(6, 14), 0, this.H.z + Math.sin(c) * rand(6, 14)); s.mode = 'wait'; s.t = 0; s.p.y = -3; s.p0.copy(s.p); } }
      else { // shot or loose: it flies on its own
        if (s.mode === 'loose') s.v.y -= G * dt; else s.v.y -= (s.grav || 0) * dt; const sp = s.v.length(), r = s.r * (s.big ?? 1); hot = s.mode === 'shot' ? 1.5 : Math.max(0.12, 0.8 - s.t * 0.4);
        if (sp > 0.6) { v.copy(s.v).multiplyScalar(1 / sp); const h = F.castNormal(s.p, v, sp * dt + r * 0.7); if (h) { w.set(h.n.x, h.n.y, h.n.z); if (s.mode === 'shot') { this.smash(s, w); continue; } s.p.addScaledVector(v, Math.max(0, h.t - r * 0.7)); const k = s.v.dot(w); if (k < 0) { if (k < -6) { g.fx.dust(s.p, 5); this.sound('stone', Math.min(1, -k / 18), 120, s.p); } s.v.addScaledVector(w, -k * 1.3).multiplyScalar(0.72); s.w.multiplyScalar(0.6); if (s.v.lengthSq() < 2) { s.v.set(0, 0, 0); s.w.set(0, 0, 0); } } } }
        s.p.addScaledVector(s.v, dt); const lo = this.floor(s.p.x, s.p.z) + r * 0.55; if (s.p.y < lo) { if (s.mode === 'shot') { s.p.y = lo; this.smash(s, UP); continue; } s.p.y = lo; if (s.v.y < 0) s.v.y *= -0.25; s.v.x *= 0.9; s.v.z *= 0.9; s.w.multiplyScalar(0.85); }
        const tw = s.w.length(); if (tw > 0.05) s.q.premultiply(q.setFromAxisAngle(v.copy(s.w).multiplyScalar(1 / tw), tw * dt));
        if (s.mode === 'shot') { if (Math.random() < 0.8) g.fx.fireAt(v.copy(s.p).addScaledVector(w.randomDirection(), r * 0.6), 0.9); u.copy(s.v).normalize(); const t = segSphere(s.p0, u, P.pos, r + 0.9); if (!s.done && !P.dead && (P.pos.distanceTo(s.p) < r + 0.9 || (t >= 0 && t < sp * dt + 0.5))) { s.done = true; if (P.damage(s.dmg, s.p, 20)) { this.sound('smash', 1, 200, s.p); if (s.lose) { this.smash(s, v.copy(u).negate()); continue; } } } if (s.t > s.life) { s.mode = 'back'; s.t = 0.25; s.big = 1; } }
      }
      s.hot += (Math.max(hot, 0) - s.hot) * ease(5, dt);
    }
    for (let i = 0; i < N; i++) { const s = this.L[i]; this.e.ws[i].r = s.k > 0.5 ? s.r * (s.big ?? 1) : 0.01; if (s.k <= 0.5) this.e.ws[i].p = this.H; else this.e.ws[i].p = s.p; }
  }
  clack(s) { if ((this.clackT ?? -1) > this.g.world.time - 0.05) return; this.clackT = this.g.world.time; this.sound('stone', 0.5, 120, s.p); this.g.fx.sparks(s.p, 6, 0xffa040, 7); }
  /** A thrown stone meets a wall: it is gone for a while. */
  smash(s, n) {
    const { g } = this, r = s.r * (s.big ?? 1); g.fx.impact(s.p, n, 1.6 + r * 1.4, 0xff9040); g.world.blast(s.p, 3 + r * 3, 7 + r * 2); this.sound('crash', 0.9, 190, s.p); this.hear(0.3 + 0.2 * r, s.p, 60); const P = g.player, d = P.pos.distanceTo(s.p), R = 2.2 + r * 1.8; if (d < R && !s.done) P.damage(s.dmg * 0.5 * (1 - d / R * 0.5), s.p, 12); else if (d < 26 && this.mode === 'halo' && n.y < 0.5) g.goals.bump('shaken');
    if (n.y > 0.6 && g.shots.pools.length < 10) g.shots.pools.push({ p: s.p.clone(), r: 1.6 + r, t: 3.5, k: 0.4 }); this.shatter(s, n);
  }
  shatter(s, n = UP) { const { g } = this, r = s.r * (s.big ?? 1); g.fx.debris?.burst?.(s.p, n, Math.round(7 + r * 7), 8, r * 0.5, 'stone', 0x3a3432, 1); g.fx.sparks(s.p, 22, 0xff9a40, 13, 0.14); g.fx.dust(s.p, 10); this.sound('stone', 1, 170, s.p); s.mode = 'gone'; s.t = -rand(11, 16) / (0.7 + 0.3 * this.e.stage); s.k = 0; s.big = 1; s.aim = 0; s.tied = false; this.lost++; if (this.lost === 3) this.say('Its stones are breaking', 'Without them nothing covers the heart'); }

  // ---------------------------------------------------------------- jets of fire out of the ground
  vent(p, T, h, r) { if (this.jets.length >= JETS) return; const y = this.floor(p.x, p.z), at = new THREE.Vector3(p.x, y, p.z); this.jets.push({ p: at, t: 0, T, h, r, last: 0.95, seed: Math.random(), hit: false }); this.g.fx.zone(at, r * 1.5, HOT, T); }
  vents(dt, P) {
    const { g } = this; for (const j of this.jets) {
      const was = j.t; j.t += dt; if (was < j.T && j.t >= j.T) { v.copy(j.p); v.y += 0.4; g.fx.scorch(j.p, j.r * 1.3, HOT); g.fx.sparks(v, 20, 0xffa040, 20, 0.16); g.fx.dust(v, 8); g.fx.debris?.burst?.(v, UP, 3, 12, 0.25, 'stone', 0x3a3432, 1); if (Math.random() < 0.6) g.fx.light(v, HOT, 170); this.sound('blast', 0.55, 130, v); this.hear(0.25, v, 45); g.world.blast(j.p, 3, 6); }
      const k = j.t - j.T; if (k > 0 && k < j.last) { if (Math.random() < 0.7) g.fx.hot.emit(v.set(j.p.x + rand(-1, 1) * j.r * 0.5, j.p.y + rand(1), j.p.z + rand(-1, 1) * j.r * 0.5), rand(-2, 2), rand(16, 34), rand(-2, 2), 1, 0.4, 0.09, rand(0.3, 0.6), rand(0.5, 1.2), 1); if (!j.hit && k > 0.05 && k < j.last * 0.8 && Math.hypot(P.pos.x - j.p.x, P.pos.z - j.p.z) < j.r + 0.8 && P.pos.y < j.p.y + j.h && P.pos.y > j.p.y - 2) { j.hit = true; if (P.damage(this.e.dmg * 0.55, j.p, 8)) P.vel.y += 14; } }
    } this.jets = this.jets.filter((j) => j.t < j.T + j.last);
  }
  smoke(dt) { const { g } = this; if (g.near(this.H, 160) <= 0) return; if (Math.random() < 0.5 * g.fx.scale) { const s = this.L[Math.floor(rand(N))]; if (s.k > 0.5) g.fx.fireAt(v.copy(s.p).add(w.randomDirection().multiplyScalar(s.r * 0.8)), 0.8); } if (Math.random() < 0.16) g.fx.puffs.emit(v.copy(this.H).setY(this.H.y + 1.5), rand(-1, 1), rand(2, 4), rand(-1, 1), { size: 0.7, to: rand(2.4, 4), life: rand(2, 3.4), a: 0.34, color: [0.11, 0.09, 0.085], lift: 1.6, floor: -1e4 }); }

  // ---------------------------------------------------------------- damage
  hurt(n, at, kind) {
    let s = this.e.ws[N], near = at.distanceTo(this.H) - s.r, k = N; if (near > 0.15) for (let i = 0; i < N; i++) { if (this.L[i].k <= 0.5) continue; const d = at.distanceTo(this.L[i].p) - this.e.ws[i].r; if (d < near) { near = d; k = i; } } if (k === N) return n * 1.2;
    const L = this.L[k]; if (kind !== 'crash') { L.hp -= n * (kind === 'strike' ? 1.8 : 1); L.hot = 1.6; if (L.hp <= 0) { this.shatter(L, v.copy(at).sub(L.p).normalize()); return n * 0.6; } } return kind === 'crash' ? n : n * 0.36;
  }
  stage() { const { e, g } = this; e.stage++; g.slow(0.6); g.voice.say('stagger'); g.goals.bump('stages'); this.E.call(e, 'rage'); for (const s of this.L) { s.hp = s.max; } this.burst(4.2); g.fx.ring(this.H, 24, HOT, UP, 0.7); this.hear(0.9, this.H, 160); g.hud.say(e.stage > 2 ? 'It burns hotter' : 'It learns new shapes', 'The heart is open. Hit it now'); }
  die() { this.act = null; this.e.line = 0; this.jets.length = 0; if (this.mode !== 'loose') this.burst(99); this.looseT = 99; this.dead = 1e-4; return true; }
  /** After its death: the stones lie where they fell, and the heart goes out. */
  after(dt) {
    const { g } = this, P = g.player; this.H0.copy(this.H); for (const s of this.L) { s.p0.copy(s.p); s.q0.copy(s.q); if (s.mode === 'back' || s.mode === 'on' || s.mode === 'wait' || s.mode === 'held' || s.mode === 'shot') { s.mode = 'loose'; s.tied = false; } } this.dead += dt; this.t += dt; const k = this.dead; this.glow = k < 1.5 ? 1 + k * 1.2 + 0.5 * Math.sin(k * 34) : 0; const was = this.size; this.size = k < 1.5 ? 1 - 0.35 * k : 0; this.H.y += dt * (k < 1.5 ? 1.6 : 0);
    if (was > 0 && !this.size) { g.fx.explode(this.H, 13, 0xffa050); g.fx.wave(v.copy(this.H).setY(this.floor(this.H.x, this.H.z)), 22); g.fx.light(this.H, 0xffc080, 500); this.sound('huge', 1, 360); this.hear(1, this.H, 180); g.world.blast(this.H, 14, 12); for (const s of this.L) { v.copy(s.p).sub(this.H); const d = v.length() || 1; if (d < 26) { s.v.addScaledVector(v.multiplyScalar(1 / d), 18 - d * 0.5); s.v.y += 6; } } }
    for (const s of this.L) if (s.mode === 'gone') s.t = -9; this.e.wind = 0; this.stones(dt, P); for (const s of this.L) if (k > 6 && s.mode === 'loose') { s.p.y -= dt * 0.5; s.p0.y = s.p.y; }
  }
}
pack({
  id: 'cairn', stats: { name: 'Cairn', hp: 4500, dmg: 560, reward: 2800, speed: 6.6 },
  meta: { make: (world) => cairnRig(world, !army.small), r: 2.4, hh: 2.2, boss: 1, boom: 12, drop: 1.2, wake: 8.5, fixed: 1,
    begin(e, E) { e.S = new Cairn(e, E); }, stage: (e) => e.S.stage(), hurt: (e, n, at, kind) => e.S.hurt(n, at, kind), die: (e) => e.S.die(), dying: (e, dt) => e.S.after(dt) },
  mind(e, dt, P) { e.S.step(dt, P); },
  squads: { cairn: ['Cairn', 'Boss. A heart that wears the rocks. Break its stones, or make it break them on the walls', [['cairn', 1]], 210, 26] },
  worlds: { cinder: { boss: ['cairn'] } },
});
