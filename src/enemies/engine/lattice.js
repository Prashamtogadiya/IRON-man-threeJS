import * as THREE from 'three';
import { pack } from '../packs.js';
import { META } from '../forms.js';
import { clamp, ease, rand, smooth, segSphere } from '../../core/util.js';
import { Walker, arc } from './walker.js';
import { LATTICE as D } from './spec.js';
import { latticeRig } from './rig.js';
import { Cables } from './cables.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), h = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const HOT = 0xff3b20, ARC = 0x39f0d8;
/** Rotation with this up and, as well as it goes, this forward. */
const facing = (up, fwd, out) => { Y.copy(up).normalize(); Z.copy(fwd).addScaledVector(Y, -fwd.dot(Y)); if (Z.lengthSq() < 1e-3) Z.set(Y.y, Y.z, -Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y - Y.x * Y.z)); Z.normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };

/**
 * The Lattice: a cable-laying machine on eight legs that walks on the city itself.
 * How to beat it: its hull is armoured, its knees are not. Break knees, or hit it hard while it hangs on a wall, and it falls on its back with the core open.
 * modes: drop (out of the rift), walk, crouch (about to jump), jump, lunge (at a flying hero), fall, down (on its back), rise.
 */
export class Lattice {
  constructor(e, E) {
    this.e = e; this.E = E; this.g = E.g; this.F = E.g.physics; const W = (this.W = new Walker(D, this.F, e.pos)); this.mode = 'drop'; this.t = 0; this.vy = 0; this.vel = new THREE.Vector3(); this.act = null; this.last = ''; this.look = new THREE.Vector3(0, 0, 1); this.doors = 0; this.mast = 0; this.heat = 0; this.grip = 1; this.lost = 0; this.stay = 0; this.blind = 0; this.push = new THREE.Vector3(); this.qa = new THREE.Quaternion(); this.qb = new THREE.Quaternion(); this.rageOn = false; this.rageGo = false; this.daze = 0; this.cables = new Cables(this); this.steps = 0; this.spark = 0;
    for (const L of W.legs) { L.hp = L.max = e.max * 0.058; L.jolt = 0; } W.onFoot = (L, lift) => this.foot(L, lift); W.frame(UP, v.set(Math.sin(e.yaw), 0, Math.cos(e.yaw))); W.dangle(1, this.tuck, 60); W.before();
    // hit spheres: the core, a copy of the nearest whole knee for the scan, eight knees, two per leg, the hull
    const S = (p, r, o) => ({ p: new THREE.Vector3(), r, weak: false, at: p, ...o }); e.ws = [S(null, D.core[3], { kind: 'core' }), S(null, 0.01, { kind: 'mark' }), ...W.legs.map((L) => S(null, 1.25, { kind: 'knee', L })), ...W.legs.flatMap((L) => [S(null, 0.85, { kind: 'limb', L, f: 0.5 }), S(null, 0.75, { kind: 'shin', L, f: 0.45 })]), ...D.body.map(([x, y, z, r]) => S(new THREE.Vector3(x, y, z), r, { kind: 'hull' }))];
    // the rest of the game stuns and enrages monsters; this one has its own way to go down
    Object.defineProperties(e, { stun: { get: () => 0, set: (t) => this.shaken(t), configurable: true }, rage: { get: () => this.rageGo, set: (on) => { if (on) this.rageOn = true; else this.rageGo = this.rageOn = false; }, configurable: true } });
    this.spheres();
  }
  get wall() { return this.W.up.y < 0.6; }
  get live() { let n = 0; for (const L of this.W.legs) if (!L.off) n++; return n; }
  tuck = (L, out) => out.set(L.rest.x * 0.42, -1.5 + Math.sin(this.t * 9 + L.i * 2) * 0.15, L.rest.z * 0.42);
  open = (L, out) => out.set(L.rest.x * 0.95, -2.2 + Math.sin(this.t * 7 + L.i) * 0.5, L.rest.z * 0.95);
  curl = (L, out) => { const k = this.mode === 'down' ? clamp(this.t * 1.6) : 0, s = Math.max(0, Math.sin(this.t * 5.3 + L.i * 2.4)) ** 6; return out.set(L.rest.x * (0.8 - 0.42 * k + s * 0.2), -D.ride * (0.5 + 0.62 * k) + s * 1.5, L.rest.z * (0.8 - 0.4 * k)); };
  say(title, text) { this.told ??= {}; if (this.told[title]) return; this.told[title] = 1; this.g.hud.say(title, text, true); }
  sound(n, vol, range = 220, p = this.e.pos) { this.g.sound.play(n, vol * this.g.near(p, range), p); }
  to(mode) { this.mode = mode; this.t = 0; }

  step(dt, P) {
    const { e, W } = this; this.t += dt; e.falls = 1e9; W.before(); this.heat = Math.max(0, this.heat - dt * 0.5); this.daze = Math.max(0, this.daze - dt); if (this.mode !== 'fall') this.grip = Math.min(1, this.grip + dt * 0.11); for (const L of W.legs) L.jolt = Math.max(0, L.jolt - dt * 3);
    this['m_' + this.mode](dt, P); W.springs(dt, this.push); this.push.set(0, 0, 0); this.cables.step(dt, P); this.wrecks(); this.spheres(P); this.bump(P, dt);
    const F = W.fwd; if (Math.hypot(F.x, F.z) > 0.05) e.yaw = Math.atan2(F.x, F.z); e.vel.copy(W.vel); e.spd = W.vel.length(); const open = this.act?.name === 'mines' || this.mode === 'down' || this.mode === 'lunge' ? 1 : 0; this.doors += (open - this.doors) * ease(open ? 5 : 3, dt); if (this.act?.name !== 'hack') this.mast += (0 - this.mast) * ease(3, dt);
    this.head(v); w.copy(P.pos).sub(v).normalize(); this.look.lerp(w, ease(this.act?.lock ? 1 : 5, dt)).normalize(); // the head follows you; how far it can turn is up to the drawing
    if (this.lost && (this.spark -= dt) < 0) { this.spark = rand(0.12, 0.5); const L = W.legs.filter((l) => l.off)[Math.floor(rand(this.lost))]; if (L) { this.g.fx.sparks(L.K, 7, 0xffc070, 7, 0.1); if (Math.random() < 0.25) this.sound('spark', 0.5, 90, L.K); } }
  }
  head(out) { return this.W.local(v.set(...D.head), out).addScaledVector(this.look, D.eye[2]); }
  spheres(P) {
    const { e, W } = this, S = e.ws, open = this.doors > 0.35; W.local(v.set(D.core[0], D.core[1], D.core[2]), S[0].p); S[0].weak = open; S[0].r = open ? D.core[3] : 0.9; let near = 1e9, best = null;
    for (let i = 0; i < 8; i++) { const L = W.legs[i], k = S[2 + i]; W.solve(L, W.pos, W.q, L.foot); k.p.copy(L.K); k.weak = !L.off; k.r = L.off ? 0.5 : 1.25; S[10 + i * 2].p.copy(L.J).lerp(L.K, 0.5); S[11 + i * 2].p.copy(L.off ? L.K : v.copy(L.K).lerp(L.A, 0.45)); if (P && !L.off) { const d = L.K.distanceToSquared(P.pos) * (0.4 + 0.6 * (L.hp / L.max)); if (d < near) { near = d; best = k; } } }
    S[1].weak = !open && !!best; if (best) S[1].p.copy(best.p); for (let i = 26; i < S.length; i++) W.local(S[i].at, S[i].p);
  }
  /** Nobody flies through the hull. */
  bump(P) { for (let i = 26; i < this.e.ws.length; i++) { const s = this.e.ws[i]; v.copy(P.pos).sub(s.p); const l = v.length(), m = s.r + 0.7; if (l >= m) continue; v.multiplyScalar(1 / (l || 1)); const k = P.vel.dot(v) - this.vel.dot(v) * (this.mode === 'lunge' ? 1 : 0); if (k < 9) P.vel.addScaledVector(v, Math.min(26, 9 - k)); } }

  /** A foot comes down: dust, grit, a scratch, and you feel it. */
  foot(L, lift) {
    const { g } = this, fx = g.fx, k = g.near(L.foot, 95); this.steps++; if (k > 0) { v.copy(L.foot).addScaledVector(L.n, 0.3); if (L.n.y > 0.6) { fx.dust(v, 5 + lift); if (this.steps % 3 === 0) fx.crack(v, 1.3); } else { for (let i = 0; i < 3; i++) fx.puffs.emit(v, L.n.x * 2 + rand(-1, 1), rand(-1.5, 0.5), L.n.z * 2 + rand(-1, 1), { size: 0.25, to: rand(0.8, 1.7), life: rand(0.8, 1.7), a: 0.42, color: [0.4, 0.39, 0.38], lift: -1, floor: -1e4 }); this.debris(L.foot, L.n, 2); } fx.sparks(v, 4 + lift * 2, 0xffc890, 7, 0.09); g.sound.play(this.steps % 2 ? 'stomp' : 'scrap', k * (0.2 + lift * 0.09), L.foot); if (k > 0.45) g.player.shake = Math.max(g.player.shake, (k - 0.45) * 0.34); }
    if (L.foot.y < 5) g.world.blast(L.foot, 2.2, 4);
  }
  debris(p, n, k) { v.set(n.x, n.y, n.z); this.g.fx.debris?.burst?.(p, v, k, 4, 0.16, 'stone', 0x6a6f7c); }

  // ---------------------------------------------------------------- modes
  m_drop(dt) { const { W, e } = this, h0 = this.F.cast(W.pos, DOWN, 300); this.vy -= 20 * dt; W.dangle(dt, h0 < 22 ? this.open : this.tuck, 9); if (h0 + this.vy * dt <= D.ride * 0.62) { W.pos.y += D.ride * 0.62 - h0; this.landed(13, 0.5); } else W.pos.y += this.vy * dt; }
  /** Feet out, weight down. R: how far the shock reaches, k: share of its strike. */
  landed(R, k) {
    const { e, W, g } = this; W.vel.set(0, 0, 0); for (const L of W.legs) if (!L.off) W.stride(L, 0.13); W.dipV = -13; this.to('walk'); this.stay = 0; this.blind = 0; e.cd = Math.max(e.cd, 0.9); this.shock(W.pos, W.up, R, e.dmg * k);
  }
  shock(p, n, R, dmg) {
    const { g } = this, P = g.player, fx = g.fx; v.copy(p).addScaledVector(n, -D.ride * 0.75); const s = v.clone(); fx.ring(s, R, ARC, n, 0.55); fx.wave(s, R * 0.7); fx.sparks(s, 40, 0xffd0a0, 16); if (n.y > 0.6) { fx.scorch(s, R * 0.5, 0x202020); fx.crack(s, R * 0.45); } else this.debris(s, n, 12); this.sound('slam', 1, 200, s); this.sound('scrap', 0.8, 160, s); g.world.blast(s, R * 0.8, 10); P.shake = Math.max(P.shake, g.near(s, 100) * 0.9);
    const d = P.pos.distanceTo(s), off = u.copy(P.pos).sub(s).dot(n); if (d < R && off < 6 && dmg > 0) P.damage(dmg, s, 16);
  }

  m_walk(dt, P) {
    const { e, W, F } = this, A = this.act, far = P.pos.distanceTo(W.pos), eye = this.head(h), see = far < 190 && F.clear(eye, P.pos); this.see = see; this.blind = see ? Math.max(0, this.blind - dt * 2) : this.blind + dt; this.stay += dt; W.sink += ((this.lost > 3 ? 1.6 : this.lost * 0.28) - W.sink) * ease(2, dt);
    // crawl: come closer, circle, or back away, always along the surface
    const still = A?.hold || this.daze > 0; e.orbitT = (e.orbitT ?? 0) - dt; if (e.orbitT <= 0) { e.orbitT = rand(2.5, 6); e.dir = Math.random() < 0.5 ? 1 : -1; } u.copy(P.pos).sub(W.pos); const l = u.length() || 1; u.multiplyScalar(1 / l); a.crossVectors(W.up, u); if (a.lengthSq() > 1e-3) a.normalize(); w.copy(u).multiplyScalar(clamp((l - 40) / 25, -0.8, 1)).addScaledVector(a, e.dir * 0.75); if (this.wall && W.pos.y < 14) w.y += 0.8; // never crowd the pavement when there is a wall to climb
    const lim = 485; if (Math.abs(W.pos.x) > lim) w.x -= Math.sign(W.pos.x) * 2; if (Math.abs(W.pos.z) > lim) w.z -= Math.sign(W.pos.z) * 2;
    const speed = still ? 0 : e.speed * (this.live / 8) ** 0.7; if (!W.walk(dt, w, speed, u)) { this.vel.copy(W.vel); this.fall('slip'); return; }
    if (this.lost) { W.leanV.addScaledVector(this.sag(v), dt * 14); if (Math.random() < 0.02) this.push.set(rand(-1, 1), 0, rand(-1, 1)); }
    if (this.daze > 0) { if (Math.random() < 0.3) this.zap(); return; }
    if (A) { this[A.name](dt, P, A); return; }
    if (e.cd > 0) return;
    const slow = this.along < 0.05; if (this.blind > 2.6 || far > 120 || this.stay > (e.stage > 1 ? 9 : 13) || slow) { if (this.relocate(P)) return; e.cd = 0.8; this.stay = 0; }
    if (see) this.choose(P, far);
  }
  /** Towards the missing legs. */
  sag(out) { out.set(0, 0, 0); for (const L of this.W.legs) if (L.off) out.x += L.side, out.z += L.hip.z * 0.4; return out.applyQuaternion(this.W.q).multiplyScalar(0.16); }
  zap() { const S = this.e.ws, p = S[2 + Math.floor(rand(8))].p, r = S[26 + Math.floor(rand(4))].p; this.g.fx.bolt(r, p, 0x9fd4ff, 0.2); this.g.fx.sparks(p, 4, 0x9fd4ff, 8); }
  choose(P, far) {
    const { e } = this, S = e.stage, T = [['cut', 3, far > 18 && far < 130], ['pounce', far < 95 ? 2.2 : 0, far > 16], ['mines', META.tick ? 1.6 : 0, far < 100 && this.E.list.filter((o) => o.type === 'tick' && !o.dead).length < 4], ['web', S > 1 ? 2.4 : 0, far < 110 && this.cables.count < 4], ['hook', S > 1 ? 1.8 : 0, far > 20 && far < 82 && !this.E.tether && !P.dead], ['hack', S > 2 ? 2.4 : 0, (this.hackT ?? 0) < e.t && META.mirage]].filter(([n, k, ok]) => ok && k > 0 && n !== this.last); if (!T.length) return;
    if (T.length > 2) for (const o of T) if (o[0] === this.last2) o[1] *= 0.25; this.last2 = this.last; // not the same two all the time
    this.used ??= {}; const least = Math.min(...T.map((o) => this.used[o[0]] ?? 0)); for (const o of T) o[1] /= (1 + (this.used[o[0]] ?? 0) - least) ** 1.6; // what it has not done for long comes first
    let r = rand(T.reduce((s, [, k]) => s + k, 0)), pick = T[0][0]; for (const [n, k] of T) if ((r -= k) <= 0) { pick = n; break; } this.last = pick; this.used[pick] = (this.used[pick] ?? 0) + 1; if (pick === 'pounce') return this.pounce_(P); this.begin(pick);
  }
  begin(name) { this.act = { name, t: 0, hold: true, lock: false }; const label = { cut: 'Cutting light', web: 'Cables', hook: 'Harpoon', mines: 'Crawlers', hack: 'Signal' }[name]; this.E.tell(this.e, label); }
  done(cd) { this.act = null; this.e.wind = 0; this.e.state = 'move'; this.e.line = 0; this.e.cd = rand(cd * 0.8, cd * 1.2) / (0.85 + this.e.stage * 0.15); }

  // ---------------------------------------------------------------- jumping
  /** A place to go to that sees the hero: a wall, a roof, the underside of a road. */
  perch(P, min = 26, max = 90) {
    const { F, W } = this, out = [], down = this.live < 5; h.copy(P.pos); h.y = Math.max(h.y, F.height(h.x, h.z) + 4);
    for (let i = 0; i < 26; i++) {
      const an = rand(6.283); a.set(Math.cos(an), rand(-0.45, 0.6), Math.sin(an)).normalize(); const r = F.castNormal(h, a, max); if (!r || r.t < min) continue; const n = b.set(r.n.x, r.n.y, r.n.z); if (a.dot(n) > -0.2 || (down && n.y < 0.7)) continue;
      const s = h.clone().addScaledVector(a, r.t), c = s.clone().addScaledVector(n, D.ride), up = n.clone(); if (Math.abs(c.x) > 500 || Math.abs(c.z) > 500) continue; v.copy(s).addScaledVector(n, 0.4); if (F.cast(v, up, D.ride + 5) < D.ride + 5) continue; // room for the body
      u.set(up.y, up.z, up.x).cross(up).normalize(); w.crossVectors(up, u); X.copy(up).negate(); let ok = 0; for (const [p, k] of [[u, 1], [u, -1], [w, 1], [w, -1]]) { v.copy(c).addScaledVector(p, k * 6.5); if (F.cast(v, X, D.ride * 1.7) < D.ride * 1.7) ok++; } if (ok < 3) continue; // and for the feet
      out.push({ c, n: up, score: rand(0.9) - Math.abs(r.t - 48) * 0.022 + (1 - Math.abs(up.y)) * 0.9 + (up.y < -0.6 ? 1.4 : 0) - (c.distanceTo(W.pos) < 18 ? 3 : 0) - (c.y < 7 && up.y < 0.6 ? 0.8 : 0) });
    }
    return out.sort((x, y) => y.score - x.score);
  }
  clearArc(f) { let ok = true; f(0.06, a); for (let i = 1; i <= 7 && ok; i++) { f(0.06 + (i / 7) * 0.88, b); w.copy(b).sub(a); const l = w.length() || 1; if (this.F.castBall(a, w.multiplyScalar(1 / l), l) < l) ok = false; a.copy(b); } return ok; }
  relocate(P) { for (const o of this.perch(P).slice(0, 6)) { const L = o.c.distanceTo(this.W.pos), f = arc(this.W.pos, this.W.up, o.c, o.n, clamp(L * 0.16, 3, 16)); if (!this.clearArc(f)) continue; this.crouch_({ f, c: o.c, n: o.n, T: clamp(L / 52, 0.75, 2.2), R: 12, k: 0.55, wind: 0.75, label: 'Leap' }); return true; } return false; }
  /** Straight at you. On the ground it lands where you were; in the air it only has the wall behind you to hold on to. */
  pounce_(P) {
    const { W, F } = this, fl = F.cast(P.pos, DOWN, 13); if (fl < 13) { const n = F.castNormal(P.pos, DOWN, 14)?.n ?? UP, c = P.pos.clone().addScaledVector(DOWN, fl); const up = new THREE.Vector3(n.x, n.y, n.z); if (up.y < 0.7) up.copy(UP); c.addScaledVector(up, D.ride); const L = c.distanceTo(W.pos), f = arc(W.pos, W.up, c, up, clamp(L * 0.3, 6, 22)); if (this.clearArc(f)) { this.crouch_({ f, c, n: up, T: clamp(L / 58, 0.7, 1.7), R: 15, k: 1.15, wind: 1, label: 'Pounce', hit: true }); return; } }
    if (!this.see) return this.done(1); this.say('It jumps at you', 'Over open ground it has nothing to hold on to'); this.crouch_({ lunge: true, wind: 1, label: 'Pounce' });
  }
  crouch_(J) { this.J = J; this.act = null; this.to('crouch'); this.E.tell(this.e, J.label); this.sound('windup', 0.9); this.sound('servo', 0.8); if (!J.lunge) { v.copy(J.c).addScaledVector(J.n, -D.ride); if (J.n.y > 0.7) this.g.fx.zone(v, J.R, J.hit ? HOT : 0xffa040, J.wind + J.T); else this.mark = 0; } }
  m_crouch(dt, P) {
    const { W, J, e, g } = this, k = clamp(this.t / J.wind); e.wind = k; W.sink += (2.7 * smooth(k) - W.sink) * ease(8, dt); u.copy(J.lunge ? P.pos : J.c).sub(W.pos); if (!W.walk(dt, u, 0, u)) return this.fall('slip'); if (!J.lunge && J.n.y <= 0.7 && (this.mark -= dt) <= 0) { this.mark = 0.3; v.copy(J.c).addScaledVector(J.n, 0.4 - D.ride); g.fx.ring(v, 6, HOT, J.n, 0.4); }
    if (this.t < J.wind) return; e.wind = 0; W.sink = 0; W.dipV = 9; this.sound('launch', 0.9); this.sound('whoosh', 0.9); const s = v.copy(W.pos).addScaledVector(W.up, -D.ride).clone(); g.fx.wave(s, 7); this.debris(s, W.up, 8); g.world.blast(s, 7, 8); this.from = W.pos.clone(); this.qa.copy(W.q);
    if (J.lunge) { const T = clamp(P.pos.distanceTo(W.pos) / 60, 0.45, 1.5); a.copy(P.pos).addScaledVector(P.vel, T * 0.55); this.T = T; this.vel.copy(a).sub(W.pos).multiplyScalar(1 / T); this.vel.y += 0.5 * 16 * T; this.hitP = false; this.to('lunge'); return; }
    u.copy(J.c).sub(W.pos); if (J.n.y < 0.6) { a.copy(P.pos).sub(J.c); if (Math.abs(a.clone().normalize().dot(J.n)) < 0.93) u.copy(a); else u.copy(UP); } facing(J.n, u, this.qb);
    { const p = W.pos.clone(); W.pos.copy(J.c); W.pose(this.qb); W.vel.set(0, 0, 0); for (const L of W.legs) if (!L.off) { L.land ??= new THREE.Vector3(); L.got = W.hold(L, 0, L.land, L.n1); } W.pos.copy(p); W.pose(this.qa); } this.hitP = false; this.to('jump');
  }
  m_jump(dt, P) {
    const { W, J, e } = this, k = Math.min(1, this.t / J.T); W.vel.copy(W.pos); J.f(k, W.pos); W.vel.subVectors(W.pos, W.vel).multiplyScalar(1 / Math.max(dt, 1e-3)); W.pose(q.slerpQuaternions(this.qa, this.qb, smooth(clamp(k * 1.25 - 0.12))));
    if (k < 0.72) W.dangle(dt, k < 0.12 ? this.open : k < 0.5 ? this.tuck : this.open, 8); else for (const L of W.legs) { if (L.off) continue; if (L.got) { L.foot.lerp(L.land, ease(6 + 22 * k, dt)); L.n.lerp(L.n1, 0.2).normalize(); } }
    if (!this.hitP && k > 0.2 && P.pos.distanceTo(W.pos) < 5.6) { this.hitP = true; P.damage(e.dmg * 0.8, W.pos, 20); }
    if (k < 1) return; W.pos.copy(J.c); W.pose(this.qb); this.landed(J.R, J.k); if (J.hit) { this.stay = 6; e.cd = 1.6; }
  }
  m_lunge(dt, P) {
    const { W, e, F } = this, V = this.vel; V.y -= 16 * dt; const s = V.length(), d = a.copy(V).multiplyScalar(1 / s); W.vel.copy(V); // belly first, legs wide
    if (this.t < this.T + 0.15) { u.copy(d).negate().addScaledVector(UP, 0.75).normalize(); b.copy(UP).addScaledVector(d, 0.6); facing(u, b, this.qb); W.pose(q.copy(W.q).slerp(this.qb, ease(5, dt))); } W.dangle(dt, this.open, 8); e.open = Math.max(e.open, 0.1);
    if (!this.hitP && P.pos.distanceTo(W.pos) < 6.4) { this.hitP = true; P.damage(e.dmg * 1.25, W.pos, 26); this.sound('smash', 1); this.g.fx.sparks(P.pos, 40, 0xffd0a0, 16); V.multiplyScalar(0.55); }
    const r = F.castNormal(W.pos, d, s * dt + D.ride + 0.5); if (r && r.n.y < 0.6 && this.t > this.T * 0.5 && this.t < this.T + 1.1) { // caught the wall behind you
      u.set(r.n.x, r.n.y, r.n.z); W.pos.addScaledVector(d, Math.max(0, r.t - D.ride)); W.pose(facing(u, UP, this.qb)); this.landed(10, 0.4); return; }
    if (r && this.t > 0.2) { this.fell = 'miss'; this.crash_(); return; } W.pos.addScaledVector(V, dt); if (this.t > 6) this.crash_();
  }

  // ---------------------------------------------------------------- falling and lying
  fall(why) { const { e, W } = this; if (this.mode === 'fall' || this.mode === 'down') return; this.fell = why; this.act = null; e.wind = 0; e.state = 'move'; e.line = 0; this.axis = (this.axis ?? new THREE.Vector3()).copy(W.up).cross(UP); if (this.axis.lengthSq() < 0.05) this.axis.copy(W.left); this.axis.normalize(); if (why !== 'slip') this.vel.copy(W.up).multiplyScalar(5); this.vel.y = Math.min(this.vel.y, 2); this.sound('screech', 1); this.sound('scrap', 1); this.E.cutTether(e === this.E.tether?.e ? 'Chain broken' : undefined); this.to('fall'); if (why !== 'slip') this.g.hud.toast('It loses its grip', true); }
  m_fall(dt) { const { W, F } = this, V = this.vel; V.y -= 24 * dt; const s = V.length() || 1; a.copy(V).multiplyScalar(1 / s); const r = F.castNormal(W.pos, a, s * dt + 3.4); if (r && r.n.y < 0.6) { b.set(r.n.x, r.n.y, r.n.z); const k = V.dot(b); if (k < 0) V.addScaledVector(b, -k * 1.25); if (s > 9) { this.g.fx.sparks(W.pos, 16, 0xffc080, 14); this.sound('scrap', 0.7); } } else if (r) return this.crash_(); W.pos.addScaledVector(V, dt); facing(u.set(0, -1, 0).addScaledVector(W.fwd, 0.15), W.fwd, this.qb); W.pose(q.copy(W.q).slerp(this.qb, ease(this.fell === 'slip' ? 0.5 : 2.6, dt))); W.dangle(dt, this.open, 4); const lo = F.height(W.pos.x, W.pos.z) + 2.6; if (W.pos.y < lo) { W.pos.y = lo; this.crash_(); } }
  crash_(T = 6.6) {
    const { W, e, g, F } = this, P = g.player, speed = this.vel.length(); if (this.fell === 'slip' && speed < 26) { const y = W.pos.y - F.cast(W.pos, DOWN, 40); W.frame(UP, W.fwd); W.pos.y = y + D.ride * 0.7; return this.landed(9, 0.3); } // a short drop: it lands on its feet
    const r = F.cast(W.pos, DOWN, 60), s = W.pos.clone(); s.y -= Math.min(r, 59); this.rest = s; g.fx.impact(v.copy(s).setY(s.y + 0.5), UP, 8, 0xffb070); g.fx.wave(s, 16); g.fx.crack(s, 8); this.debris(s, UP, 20); g.world.blast(s, 13, 12); this.sound('crash', 1, 260); this.sound('slam', 1, 260); P.shake = Math.max(P.shake, g.near(s, 120)); if (P.pos.distanceTo(s) < 10) P.damage(e.dmg * 0.6, s, 18);
    this.vel.set(0, 0, 0); W.vel.set(0, 0, 0); this.downT = T; this.to('down'); e.open = T; this.say('It is on its back', 'The core is open. Hit it now'); if (this.fell === 'miss') { g.goals.bump('bait'); g.hud.toast('It missed. The core is open', true); } if (P.pos.distanceTo(s) < 60) g.slow(0.35); if (!this.rageOn) this.E.damage(e, e.max * 0.035, e.ws[27].p, 'crash');
  }
  m_down(dt, P) {
    const { W, e } = this, s = this.rest; e.open = Math.max(e.open, 0.1); w.set(Math.sin(this.t * 2.1) * 0.05, -1, 0.16 + Math.sin(this.t * 3.4) * 0.04 * Math.max(0, 1 - this.t / 3)); facing(w, W.fwd, this.qb); W.pose(q.copy(W.q).slerp(this.qb, ease(7, dt))); v.copy(s); v.y += 3.0 + Math.abs(Math.sin(Math.min(this.t * 5, Math.PI))) * 0.8 * Math.max(0, 1 - this.t); W.pos.lerp(v, ease(12, dt)); W.dangle(dt, this.curl, 6); if (Math.random() < 0.12) this.zap(); if (Math.random() < 0.2) this.g.fx.puffs.emit(v.copy(e.ws[0].p), rand(-1, 1), rand(1, 3), rand(-1, 1), { size: 0.3, to: rand(1, 2), life: rand(1, 2), a: 0.4, color: [0.12, 0.13, 0.14], lift: 1.5, floor: -1e4 });
    if (this.t > this.downT - 1.05 && !this.warned) { this.warned = true; this.g.fx.zone(s, 12, HOT, 1.6); this.sound('servo', 1); this.sound('charge', 0.7); this.E.tell(e, 'Getting up'); }
    if (this.t > this.downT) { this.warned = false; e.open = 0; this.qa.copy(W.q); this.from = W.pos.clone(); if (this.rageOn) this.rageGo = true; this.to('rise'); }
  }
  /** Rolls over in the air with a kick of all legs. */
  m_rise(dt) { const { W } = this, k = Math.min(1, this.t / 0.75), s = this.rest; facing(UP, u.copy(W.fwd).setY(0), this.qb); W.pose(q.slerpQuaternions(this.qa, this.qb, smooth(k))); W.pos.lerpVectors(this.from, v.copy(s).setY(s.y + D.ride * 0.75), k); W.pos.y += Math.sin(k * Math.PI) * 5.5; W.dangle(dt, this.open, 9); if (k >= 1) { W.frame(UP, W.fwd); this.grip = 1; this.landed(12, 0.45); this.e.cd = 1.2; } }

  // ---------------------------------------------------------------- being hit
  shaken(t) { if (t >= 4) { this.fell = 'stage'; if (this.mode === 'down') { this.t = 0; this.downT = Math.max(t, 6.6); this.warned = false; } else if (this.wall || this.mode === 'jump' || this.mode === 'lunge') this.fall('stage'); else this.topple('stage'); } else if (t > 0.15) { this.daze = Math.max(this.daze, Math.min(1.2, t)); if (this.act && this.act.t < (this.act.fire ?? 0)) this.done(1.4); } }
  /** Its legs give way on level ground: it goes over sideways. */
  topple(why) { const { W } = this; this.fell = why; this.act = null; this.e.wind = 0; this.e.state = 'move'; this.e.line = 0; this.sag(v); if (v.lengthSq() < 0.01) v.copy(W.left); this.vel.copy(v).normalize().multiplyScalar(5).addScaledVector(UP, 7); this.axis = W.left.clone(); this.to('fall'); this.t = 0; this.sound('screech', 1); }
  hurt(n, at, kind) {
    const { e, W, g } = this; if (this.mode === 'drop') return 0; let part = null, near = 1e9; for (const s of e.ws) { if (s.kind === 'mark') continue; const d = s.p.distanceTo(at) - s.r; if (d < near) { near = d; part = s; } }
    u.copy(at).sub(g.player.pos).normalize(); this.push.addScaledVector(u, clamp(n / 260, 0.02, 2.4)); const heavy = kind === 'strike' || kind === 'missile' || kind === 'slam' || kind === 'lance' || kind === 'well', L = part.L;
    if (this.mode === 'walk' || this.mode === 'crouch') { this.grip -= (n * (heavy ? 1 : 0.12)) / (e.max * 0.075) * (this.wall ? 1 : 0); if (this.wall && this.grip <= 0) { this.fall('hit'); g.goals.bump('bait'); } }
    if (part.kind === 'core') return this.doors > 0.35 ? n * 1.15 : n * 0.2; if (part.kind === 'hull') { if (Math.random() < 0.5) g.fx.sparks(at, 6, 0xffe0b0, 12, 0.1); if (kind !== 'strike') this.say('Armour', 'Break its knees, or knock it off the wall'); return n * (this.mode === 'down' ? 0.55 : 0.28); }
    if (L.off) return n * 0.3; L.jolt = 1; L.hp -= n * (part.kind === 'knee' ? 1 : 0.4); if (L.hp <= 0) { if (this.live > 3) this.snap(L, u); else L.hp = 1; } return n * 0.5;
  }
  /** A knee breaks: the lower leg falls and stays where it lands. */
  snap(L, dir) {
    const { g, W, F } = this; L.off = true; this.lost++; const at = L.K.clone(); g.fx.explode(at, 3.4, 0xffb060); g.fx.ring(at, 6, ARC, undefined, 0.35); this.sound('crash', 0.9); this.sound('snap', 1); g.hud.toast(this.live > 3 ? `Leg broken. ${this.live} left` : 'Leg broken. It can barely stand', true); g.goals.bump('limb'); g.slow(0.12);
    v.copy(L.A).sub(L.K).normalize(); q.setFromUnitVectors(UP, v); const c = L.K.clone().lerp(L.A, 0.5), B = F.dynamicBox(c.x, c.y, c.z, 0, 0.55, D.tibia * 0.46, 0.55, 60); B.setRotation(q, true); B.setLinvel({ x: dir.x * 5 + W.up.x * 5, y: 3, z: dir.z * 5 + W.up.z * 5 }, true); B.setAngvel({ x: rand(-2, 2), y: rand(-1, 1), z: rand(-2, 2) }, true); L.wreck = { B, world: F.world, p: c, q: q.clone(), p0: c.clone(), q0: q.clone(), hit: false, v: 0 };
    this.push.addScaledVector(dir, 2.5); if (this.wall) { this.grip -= 0.55; if (this.grip <= 0) this.fall('hit'); } else if (this.lost === 3 || this.lost === 5) { if (this.mode === 'walk' || this.mode === 'crouch') this.topple('legs'); }
  }
  wrecks() { for (const L of this.W.legs) { const R = L.wreck; if (!R) continue; R.p0.copy(R.p); R.q0.copy(R.q); const t = R.B.translation(), r = R.B.rotation(), l = R.B.linvel(), s = Math.hypot(l.x, l.y, l.z); R.p.set(t.x, t.y, t.z); R.q.set(r.x, r.y, r.z, r.w); if (R.v - s > 5 && !R.hit) { R.hit = true; this.g.fx.wave(R.p, 5); this.g.fx.sparks(R.p, 24, 0xffc080, 12); this.sound('crash', 0.8, 150, R.p); this.g.world.blast(R.p, 5, 6); } R.v = s; } }

  // ---------------------------------------------------------------- attacks
  /** Cutting light: a thin line shows the path, then the cut follows it. Leave the plane: over, under, or behind a corner. */
  cut(dt, P, A) {
    const { e, W, g, F } = this, S = e.stage; A.t += dt; A.fire = 1.25; const eye = this.head(h).clone();
    if (!A.dir) { A.n = 0; A.beams = this.e.rig.beams; A.cuts = S === 1 ? [['h', 1]] : S === 2 ? [['h', 1], [Math.random() < 0.5 ? 'v' : 'h', -1]] : [['x', 1], ['x', -1]]; A.start = 0; A.dir = new THREE.Vector3(); A.ax = [new THREE.Vector3(), new THREE.Vector3()]; A.hit = [false, false]; this.sound('charge', 1); }
    const c = A.cuts[A.n], t = A.t - A.start, warn = A.n ? 0.95 : 1.25, sweep = 1.15 - S * 0.06, half = 0.6, two = c[0] === 'x' ? 2 : 1; e.wind = clamp(t / warn);
    if (t < warn * 0.45) { A.dir.copy(P.pos).sub(eye).normalize(); A.ax[0].copy(UP).addScaledVector(A.dir, -A.dir.y).normalize(); if (c[0] === 'v') A.ax[0].cross(A.dir).normalize(); if (two > 1) { A.ax[1].copy(A.ax[0]).applyAxisAngle(A.dir, -0.62); A.ax[0].applyAxisAngle(A.dir, 0.62); } A.lock = false; A.hit[0] = A.hit[1] = false; } else A.lock = true;
    const k = t < warn ? clamp((t / warn - 0.45) / 0.5) : clamp((t - warn) / sweep), on = t >= warn; for (let i = 0; i < two; i++) {
      const s = c[1] * (i ? -1 : 1), an = (k * 2 - 1) * half * s, B = A.beams[i]; w.copy(A.dir).applyAxisAngle(A.ax[i], an); if (t < warn * 0.45) w.copy(A.dir).applyAxisAngle(A.ax[i], -half * s); const len = F.cast(eye, w, 170); B.a.copy(eye); B.b.copy(eye).addScaledVector(w, len); B.on = on ? 1 : 0.12; B.show = true;
      if (!on) continue; const was = (A.old ??= [])[i] ?? an; A.old[i] = an; const far = P.pos.distanceTo(eye);
      if (!A.hit[i] && far < len + 2) { u.copy(P.pos).sub(eye); const off = Math.abs(u.dot(A.ax[i])), at = Math.atan2(u.dot(a.crossVectors(A.ax[i], A.dir)), u.dot(A.dir)), pad = 1.2 / Math.max(4, far); if (off < 1.25 && at > Math.min(was, an) - pad && at < Math.max(was, an) + pad) { A.hit[i] = true; if (P.damage(e.dmg * 1.05, eye, 12)) g.fx.sparks(P.pos, 30, HOT, 14); } }
      if ((this.burnT = (this.burnT ?? 0) - dt) <= 0) { this.burnT = 0.035; if (len < 168) { g.fx.melt(B.b, w, 0xff7a30, 1.1); g.fx.sparks(B.b, 6, 0xffb060, 13); g.fx.light(B.b, HOT, 160); } } if ((this.cutT = (this.cutT ?? 0) - dt) <= 0) { this.cutT = 0.14; g.world.blast(B.b, 3, 5); this.sound('ray', 0.9, 230); }
    }
    if (t > warn + sweep) { A.old = null; if (++A.n >= A.cuts.length) { for (const B of A.beams) B.show = false; return this.done(2.6); } A.start = A.t; for (const B of A.beams) B.show = false; this.sound('charge', 0.8); }
  }
  /** Crawlers from the belly. The doors are open meanwhile. */
  mines(dt, P, A) { const { e, W, E } = this; A.t += dt; e.wind = clamp(A.t / 0.8); if (!A.n) { A.n = 1; this.sound('rack', 1); this.say('The belly opens', 'It drops crawlers. The core shows while it does'); } W.sink += (-1.2 - W.sink) * ease(3, dt); e.open = Math.max(e.open, 0.12); if (A.t > 0.55 + A.n * 0.35 && A.n < 3 + Math.min(1, e.stage - 1)) { A.n++; const s = e.ws[0].p; const o = E.add('tick', s.x, s.z, s.y); o.pos.copy(s); o.prev.copy(s); o.toss?.(v.copy(W.up).multiplyScalar(-7).add(w.set(rand(-6, 6), 2, rand(-6, 6)))); this.sound('eject', 0.8); } if (A.t > 2.3) this.done(2.4); }
  /** Harpoon: a line shows where it aims. Dodge it, or put a corner between you. */
  hook(dt, P, A) { const { e, E, g } = this; A.t += dt; A.fire = 0.95; if (E.tether?.e === e) { e.wind = 0; e.line = 0; this.head(h); if (P.pos.distanceTo(h) < 8.5) { E.cutTether(); e.state = 'move'; A.bite = 0.4; E.tell(e, 'Bite'); } return; } if (A.bite) { A.bite -= dt; e.wind = 1; if (A.bite <= 0) { this.head(h); if (P.pos.distanceTo(h) < 9) P.damage(e.dmg * 1.1, h, 22); g.fx.sparks(h, 30, 0xffd0a0, 14); this.sound('smash', 1); this.done(2); } return; }
    if (A.shot) { if (A.t > A.shot + 1.3) this.done(1.6); return; } e.wind = clamp(A.t / 0.95); e.state = 'aim'; e.line = 1; this.head(h); this.hand(h); if (A.t < 0.68) E.predict(h, 95, (e.at ??= new THREE.Vector3()), 0.45); if (A.t > 0.95) { e.line = 0; e.state = 'move'; w.copy(e.at).sub(h).normalize().multiplyScalar(95); E.shoot(e, h.clone(), { v: w, size: 0.4, len: 3, hook: e, life: 1, dmg: e.dmg * 0.35 }); this.sound('harpoon', 1); A.shot = A.t; e.wind = 0; } }
  /** The chain and the aim line leave from here. They are drawn in the frame of a monster that only turns about the upright. */
  hand(p) { const { e } = this, s = Math.sin(e.yaw), k = Math.cos(e.yaw), x = p.x - e.pos.x, z = p.z - e.pos.z; e.rig.hand[0] = x * k - z * s; e.rig.hand[1] = p.y - e.pos.y; e.rig.hand[2] = x * s + z * k; }
  /** It plugs into the city, and the signs throw false ones on the walls around you. */
  hack(dt, P, A) {
    const { e, E, W, g } = this; A.t += dt; e.wind = clamp(A.t / 1.1); this.mast += (1 - this.mast) * ease(4, dt); if (!A.n) { A.n = 1; this.sound('servo', 1); this.sound('type', 1); this.say('It takes over the signs', 'Only one of them is real. Scan, or shoot: false ones break at once'); }
    if (A.t > 0.5 && Math.random() < 0.35) { W.local(v.set(0, 5.2, -1), h); g.fx.bolt(h, w.copy(h).add(u.set(rand(-9, 9), rand(2, 9), rand(-9, 9))), ARC, 0.15); this.sound('zap', 0.4); }
    if (A.t > 1.25 && A.n === 1) { A.n = 2; this.hackT = e.t + 26; W.local(v.set(0, 5.2, -1), h); g.fx.ring(h, 34, ARC, W.up, 0.7); g.fx.flash(h, 6, ARC, 0.14); this.sound('warp', 1); const spots = [], fits = (o) => spots.length < 3 && spots.every((s) => s.c.distanceTo(o.c) > 24) && o.c.distanceTo(W.pos) > 26; for (let i = 0; i < 4 && spots.length < 3; i++) for (const o of this.perch(P, 22, 95 + i * 25)) if (fits(o)) spots.push(o); for (let i = 0; i < 12 && spots.length < 2; i++) { const s = g.world.spawnPoint(P.pos, 35, 80), o = { c: new THREE.Vector3(s.x, this.F.height(s.x, s.z) + D.ride, s.z), n: UP }; if (fits(o)) spots.push(o); } for (const o of spots) { const m = E.add('mirage', o.c.x, o.c.z, o.c.y); m.S.stand(o.c, o.n); g.fx.flash(o.c, 7, ARC, 0.18); } }
    if (A.t > 1.9) this.done(0.7);
  }
  /** Cables between the buildings around you. */
  web(dt, P, A) { A.t += dt; A.fire = 0.9; this.e.wind = clamp(A.t / 0.9); if (!A.n) { A.n = 1; this.say('Cables', 'Red lines show where they will hang. Shoot them down or fly between them'); this.sound('type', 1); this.cables.plan(P, this.e.stage > 2 ? 8 : 5); } if (A.t > 1.9) this.done(2.2); }

  die() { const { e, W, E } = this; this.act = null; for (const B of e.rig.beams) B.show = false; this.cables.drop(); for (const o of E.list) if (!o.dead && (o.type === 'mirage' || o.type === 'tick')) E.damage(o, o.max * 9, o.center, 'crash'); if (E.tether?.e === e) E.cutTether(); this.deadT = 0; if (this.mode !== 'down') { this.fell = 'dead'; this.vel.copy(W.up).multiplyScalar(4); this.mode = 'fall'; this.t = 0; } return true; }
  /** After its death it still falls and curls up. Called while it is drawn. */
  after(now) { const dt = Math.min(0.05, now - this.deadT); this.deadT = now; if (!(dt > 0)) return; const { W, g } = this; this.t += dt; W.before(); if (this.mode === 'fall') { const V = this.vel; V.y -= 24 * dt; const s = V.length() || 1, r = this.F.castNormal(W.pos, a.copy(V).multiplyScalar(1 / s), s * dt + 3.2); if (r && r.n.y < 0.6) { b.set(r.n.x, r.n.y, r.n.z); V.addScaledVector(b, -Math.min(0, V.dot(b)) * 1.2); } else if (r || W.pos.y < this.F.height(W.pos.x, W.pos.z) + 2.6) { this.rest = W.pos.clone(); this.rest.y -= Math.min(20, this.F.cast(W.pos, DOWN, 20)); this.mode = 'down'; this.t = 0; g.fx.explode(v.copy(this.rest).setY(this.rest.y + 1.5), 9, 0xffa050); g.fx.wave(this.rest, 16); this.sound('crash', 1, 300); this.sound('huge', 0.8, 300); g.player.shake = Math.max(g.player.shake, g.near(this.rest, 130)); } W.pos.addScaledVector(V, dt); facing(u.set(0, -1, 0).addScaledVector(W.fwd, 0.15), W.fwd, this.qb); W.pose(q.copy(W.q).slerp(this.qb, ease(2.6, dt))); W.dangle(dt, this.open, 4); }
    else { this.warned = true; this.downT = 1e9; const s = this.rest; w.set(0.04, -1, 0.16); facing(w, W.fwd, this.qb); W.pose(q.copy(W.q).slerp(this.qb, ease(7, dt))); v.copy(s); v.y += 2.9; W.pos.lerp(v, ease(12, dt)); if (this.t < 1.5) W.dangle(dt, this.curl, 6 - this.t * 2); if (Math.random() < 0.3 * Math.max(0.1, 1 - this.t / 8)) g.fx.fireAt(v.copy(this.e.ws[0].p).add(w.set(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), 1.5); if (Math.random() < 0.05) this.zap(); }
    this.doors += (1 - this.doors) * ease(3, dt); W.springs(dt); this.cables.step(dt, g.player); this.wrecks(); this.spheres(); }
  /** Everything it brought with it goes. */
  end() { this.cables.clear(); for (const L of this.W.legs) if (L.wreck) { if (this.F.world === L.wreck.world) this.F.world.removeRigidBody(L.wreck.B); L.wreck = null; } }
}
pack({
  id: 'lattice', stats: { name: 'Lattice', hp: 4400, dmg: 540, reward: 2700, speed: 9.5 },
  meta: { make: latticeRig, r: 5.2, fly: 1, boss: 1, boom: 12, drop: 34, up: 16, wake: 11,
    begin(e, E) { e.S = new Lattice(e, E); e.height = 9; }, hurt: (e, n, at, kind) => e.S.hurt(n, at, kind), die: (e) => e.S.die(), end(e) { e.S.end(); } },
  mind(e, dt, P) { e.S.step(dt, P); },
  squads: { lattice: ['Lattice', 'Boss. It walks on the buildings. Break its knees, knock it off the wall, then hit the core', [['lattice', 1]], 210, 26] },
  worlds: { neon: { boss: ['lattice'] } },
});
