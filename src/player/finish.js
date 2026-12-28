import * as THREE from 'three';
import { clamp, lerp, rand, smooth } from '../core/util.js';
import { POSES } from './poses.js';
// Finishing moves. Each has its own body work, its own way of moving the hero, and its own blow.
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const crest = (e) => (/brute|titan/.test(e.type) ? 0.76 : 0.9); // they stoop: how high the head is, as a part of the full height
const dir = (p, out = v) => out.set(Math.sin(p.facing), 0, Math.cos(p.facing));
/** act: pose. first: the grip or the first blow. hit: the last blow. fits(e, M): when it can be used. drive: moves the hero, true when it did. tick: every step. land: the blow itself. */
export const FINISH = [
  { act: 'finish', end: 1.55, first: 0.3, hit: 0.98, fits: () => true },
  { // held by the throat, and a full charge into the face
    act: 'choke', end: 1.8, first: 0.24, hit: 1.2, push: 34, fits: (e) => !e.ws && e.radius < 2.5 && e.height < 5.5,
    begin(M, e) { const p = M.g.player; if (!e.solid && !e.boss) M.hold_(e); M.g.sound.play('grab', 1); M.g.sound.play('windup', 1); p.shake = Math.max(p.shake, 0.25); },
    tick(M, e, dt) { const { g } = M, p = g.player; if (!M.first || M.done) return; if (M.held) { const k = smooth((M.t - 0.24) / 0.3); dir(p); M.carry(e, w.copy(p.pos).addScaledVector(v, 0.46 + e.radius * 0.5).setY(p.pos.y + lerp(-0.5, 0.12, k) - (e.fly ? 0 : e.height * 0.45) + Math.sin(M.t * 60) * 0.02)); } if ((M.fx = (M.fx ?? 0) - dt) <= 0) { M.fx = 0.07; p.suit.palmR.getWorldPosition(u); const k = clamp((M.t - 0.24) / 0.9); g.fx.flash(u, 0.25 + 0.7 * k, p.suit.glowHex, 0.1); g.fx.light(u, p.suit.glowHex, 20 + 70 * k); g.fx.sparks(u, 2, p.suit.glowHex, 4, 0.07); } },
    land(M, b, e) { const { g } = M, p = g.player, c = p.suit.glowHex; M.free(); p.suit.palmR.getWorldPosition(u); const at = u.clone(), d = dir(p).clone(); g.sound.play('cannon', 1); g.fx.flash(at, 2.6, 0xffffff, 0.12); g.fx.light(at, c, 260); g.fx.ring(at, 5, c, d, 0.4); for (let i = 1; i < 6; i++) { w.copy(at).addScaledVector(d, i * 1.6); g.fx.sparks(w, 12, i % 2 ? c : 0xffffff, 16, 0.14); if (i < 4) g.fx.ring(w.clone(), 1.2 + i * 0.7, c, d, 0.25 + i * 0.06); } g.world.blast(w, 5, 14); M.land(b, e); p.vel.addScaledVector(d, -9); },
  },
  { // up into the sky with it, and back down head first
    act: 'dive', end: 2.1, first: 0.26, hit: 1.34, push: 6, fits: (e, M) => !e.ws && !e.boss && !e.solid && e.radius < 1.9 && M.g.physics.castBall(M.g.player.pos, UP, 13) > 12,
    begin(M, e) { const { g } = M, p = g.player; M.hold_(e); M.fall = 0; p.mode = 'hover'; p.grounded = false; g.sound.play('grab', 1); g.sound.play('liftoff', 1); g.fx.wave(v.copy(p.pos).setY(g.physics.height(p.pos.x, p.pos.z)), 5); g.fx.dust(p.pos, 16); },
    drive(M, p, e, dt) { if (!M.first || M.done) return false; const V = p.vel, up = M.t < 0.88; dir(p); if (up) { V.x += (0 - V.x) * Math.min(1, dt * 10); V.z += (0 - V.z) * Math.min(1, dt * 10); V.y += (19 - V.y) * Math.min(1, dt * 9); } else { V.x += (v.x * 5 - V.x) * Math.min(1, dt * 8); V.z += (v.z * 5 - V.z) * Math.min(1, dt * 8); V.y += (-54 - V.y) * Math.min(1, dt * 9); } p.mode = 'hover'; return true; },
    tick(M, e, dt) {
      const { g } = M, p = g.player; if (!M.first || M.done) return; const k = smooth((M.t - 0.84) / 0.16); dir(p); M.carry(e, w.copy(p.pos).addScaledVector(v, lerp(0.6 + e.radius * 0.4, 0.5, k)).setY(p.pos.y - lerp(0.75, 1.5, k) - (e.fly ? 0 : e.height * 0.3)));
      if (M.t > 1.2) { const low = p.pos.y - g.physics.land(p.pos.x, p.pos.z) < 2.4 || p.grounded; M.fall += dt; if (!low && M.fall < 2.2) M.t = Math.min(M.t, 1.23); else M.t = Math.max(M.t, 1.335); if (p.suit.act) p.suit.act.t = M.t; } if (Math.random() < 0.7) g.fx.sparks(p.pos, 2, 0xffe0b0, 5, 0.08);
    },
    land(M, b, e) { const { g } = M, p = g.player, y = g.physics.land(p.pos.x, p.pos.z); M.free(); u.set(p.pos.x, y, p.pos.z).addScaledVector(dir(p), 0.6); const at = u.clone(); e.pos.y = Math.max(y, e.pos.y); g.fx.impact(at, UP, 6, 0xffc080); g.fx.crack(at, 4.5); g.fx.wave(at, 13); g.fx.debris?.burst?.(at, UP, 14, 9, 0.4, 'stone', 0x6a6660, 1); g.world.blast(at, 8, 12); g.sound.play('slam', 1, at); g.sound.play('crash', 0.9, at); p.vel.set(0, 0, 0); p.shake = Math.max(p.shake, 0.8); for (const o of g.enemies.within(at, 7)) if (o !== e) { g.abilities.hit(o, 180 * M.power, o.center, 'strike'); g.enemies.shove(o, w.copy(o.center).sub(at).setY(0).normalize(), 16); } M.land(b, e); },
  },
  { // on top of its head, both feet, and one fist straight down
    act: 'crown', end: 1.6, first: 0.44, hit: 0.96, push: 0, fits: (e) => !e.ws && !e.fly && (e.solid || e.height > 3.2),
    begin(M, e) { const { g } = M; g.sound.play('stomp', 1); g.player.shake = Math.max(g.player.shake, 0.3); g.fx.sparks(u.copy(e.pos).setY(e.pos.y + e.height), 24, 0xffd9a0, 10, 0.12); },
    drive(M, p, e, dt) { const V = p.vel, t = M.t, top = e.pos.y + e.height * crest(e) + 0.95 * M.size; p.mode = 'hover'; p.grounded = false; if (M.done) { dir(p); V.x += (-v.x * 7 - V.x) * Math.min(1, dt * 8); V.z += (-v.z * 7 - V.z) * Math.min(1, dt * 8); V.y += (3 - V.y) * Math.min(1, dt * 8); return true; } dir(p); const y = t < 0.4 ? top + 0.9 : t < 0.84 ? top : top - 0.35, k = t < 0.3 ? 9 : 16; w.set(e.pos.x - v.x * 0.35 - p.pos.x, y - p.pos.y, e.pos.z - v.z * 0.35 - p.pos.z).multiplyScalar(k); if (p.pos.y < top - 0.6) { w.x *= 0.25; w.z *= 0.25; } w.clampLength(0, 44); V.lerp(w, Math.min(1, dt * 24)); return true; },
    land(M, b, e) { const { g } = M, p = g.player; u.set(e.pos.x, e.pos.y + e.height, e.pos.z); const at = u.clone(); g.fx.impact(at, UP, 4, 0xffc080); g.fx.ring(at, 7, p.suit.glowHex, UP, 0.45); g.fx.light(at, p.suit.glowHex, 200); w.copy(e.pos); g.fx.wave(w, 9); g.fx.crack(w, 4); g.sound.play('slam', 1, at); M.land(b, e); },
  },
  { // a stance, one step, and it notices too late
    act: 'through', end: 1.7, first: 0.34, hit: 1.06, push: 2, cut: true, fits: (e, M) => M.g.abilities.arsenal.bladeT > 0.3 && !e.ws && !e.solid && !e.boss,
    begin(M, e) { const { g } = M, p = g.player; M.way = w.copy(e.center).sub(p.pos).setY(0).normalize().clone(); M.from = p.pos.clone(); M.far = 2 * (e.radius + 2.4) + 0.6; g.sound.play('slash', 1); g.sound.play('whoosh', 1); g.fx.flash(p.pos, 1.6, p.suit.glowHex, 0.1); },
    drive(M, p, e, dt) { const V = p.vel; if (!M.first) { V.multiplyScalar(Math.exp(-14 * dt)); return true; } const go = Math.hypot(p.pos.x - M.from.x, p.pos.z - M.from.z) < M.far && M.t < 0.55; if (go) { V.x = M.way.x * 58; V.z = M.way.z * 58; V.y = p.mode === 'ground' ? -2 : 0; } else { V.x *= Math.exp(-22 * dt); V.z *= Math.exp(-22 * dt); if (p.mode !== 'ground') V.y *= Math.exp(-9 * dt); } return true; },
    tick(M, e) { if (M.first && !M.done) { M.g.enemies.stun(e, 0.4); if (M.t < 0.5) M.g.fx.sparks(M.g.player.pos, 3, M.g.player.suit.glowHex, 3, 0.1); } },
    land(M, b, e) { const { g } = M, c = g.player.suit.glowHex, at = e.center.clone(), s = v.set(-M.way.z, 0.45, M.way.x).normalize().multiplyScalar(2.2 + e.radius).clone(); for (let i = 0; i < 3; i++) g.fx.bolt(at.clone().add(s), at.clone().sub(s), i ? c : 0xffffff, 0.22 + i * 0.08); g.fx.flash(at, 1.8, 0xffffff, 0.12); g.fx.ring(at, 5, c, M.way, 0.4); g.fx.sparks(at, 46, c, 18, 0.14); g.sound.play('cutin', 1, at); g.sound.play('snap', 1, at); M.land(b, e); },
  },
];
for (const b of FINISH) b.fin = true;
/** One that suits this monster, and not the one before. */
export function pick(M, e) { const blade = FINISH[4], L = blade.fits(e, M) && M.lastFin !== blade ? [blade] : FINISH.filter((b) => b.act !== 'through' && b.fits(e, M)), N = L.length > 1 ? L.filter((b) => b !== M.lastFin) : L; return (M.lastFin = N[Math.floor(rand(N.length))]); }

Object.assign(POSES, {
  /** Left hand on its throat, right palm drawn back and charging, then straight ahead. */
  choke(a, P, A, suit, k) {
    const s = (x, y) => smooth((k - x) / (y - x)), g = s(0.02, 0.13) * (1 - s(0.72, 0.82)), c = s(0.12, 0.3) * (1 - s(0.62, 0.665)), h = s(0.62, 0.665) * (1 - s(0.84, 1)), q = Math.sin(suit.t * 38) * 0.025 * c;
    A('L', { x: lerp(-0.3, -1.52, g) + q, out: 0.1, bend: lerp(1.2, 0.14, g), tw: 0.5, ext: 0.25 * g, grip: 0.9 }); A('R', { x: 0.62 * c - 1.5 * h, out: lerp(0.35, 0.08, h), bend: 0.3 + 1.85 * c - 0.24 * h, tw: 0.92, ext: 1.2 * Math.max(c * 0.7, h), grip: 0.3 * (1 - h) });
    P('torso', 0.08 * c + 0.14 * h, -0.5 * c + 0.42 * h + q); P('chest', -0.05, -0.28 * c + 0.22 * h); P('head', -0.06, 0.7 * c - 0.55 * h); const l = Math.max(g, h); P('thighL', -0.62 * l, 0, 0.16); P('shinL', 0.72 * l + 0.08); P('footL', -0.12 * l); P('thighR', 0.42 * l, 0, -0.16); P('shinR', 0.42 * l + 0.06); P('footR', -0.34 * l);
  },
  /** Lifts it, turns over at the top, drives it down, and lands on one knee. */
  dive(a, P, A, suit, k) {
    const s = (x, y) => smooth((k - x) / (y - x)), up = s(0.08, 0.16) * (1 - s(0.4, 0.46)), dn = s(0.4, 0.47) * (1 - s(0.63, 0.66)), kn = s(0.63, 0.66) * (1 - s(0.86, 1)), q = Math.sin(suit.t * 31) * 0.03 * Math.max(up, dn);
    for (const n of ['L', 'R']) A(n, { x: -1.2 * up - 1.0 * dn - (n === 'R' ? 0.95 : 0.2) * kn + q, out: 0.12 + 0.3 * kn, bend: 0.3 + 0.55 * up + 0.3 * dn + 0.4 * kn, tw: 0.6, ext: 0.3, grip: 0.85 });
    P('torso', -0.12 * up + 0.95 * dn + 0.6 * kn + q); P('chest', -0.06 * up + 0.25 * dn + 0.12 * kn); P('head', -0.4 * up - 0.55 * dn - 0.2 * kn); P('thighL', 0.1 * up + 0.5 * dn - 1.35 * kn, 0, 0.08); P('shinL', 0.35 * up + 0.35 * dn + 1.5 * kn); P('footL', 0.75 * (up + dn) - 0.15 * kn); P('thighR', -0.14 * up + 0.3 * dn - 0.05 * kn, 0, -0.1); P('shinR', 0.55 * up + 0.8 * dn + 1.55 * kn); P('footR', 0.75 * (up + dn) + 0.5 * kn);
  },
  /** Knees up on the way, feet on its head, the fist high, then all of it down. */
  crown(a, P, A, suit, k) {
    const s = (x, y) => smooth((k - x) / (y - x)), j = s(0.02, 0.14) * (1 - s(0.22, 0.29)), c = s(0.12, 0.34) * (1 - s(0.545, 0.6)), h = s(0.545, 0.6) * (1 - s(0.8, 1)), l = Math.max(c, h);
    A('R', { x: -2.75 * c - 0.95 * h, out: lerp(0.3, 0.05, h), bend: 0.3 + 1.05 * c - 0.2 * h, tw: 0.5, grip: 1 }); A('L', { x: -1.1 * c + 0.45 * h, out: 0.4, bend: 0.9, tw: 0.5, grip: 0.8 }); P('torso', -0.22 * c + 0.72 * h + 0.25 * j, -0.4 * c + 0.35 * h); P('chest', -0.12 * c + 0.26 * h, -0.2 * c + 0.2 * h); P('head', 0.35 * c - 0.2 * h, 0.5 * c - 0.4 * h);
    P('thighL', -1.25 * j - 0.55 * l - 0.35 * h, 0, 0.2); P('shinL', 1.7 * j + 0.85 * l + 0.4 * h); P('footL', -0.3 * l); P('thighR', -0.8 * j - 0.2 * l - 0.45 * h, 0, -0.2); P('shinR', 1.8 * j + 0.75 * l + 0.55 * h); P('footR', -0.45 * l);
  },
  /** Low, hand at the hip; the cut; then still, with its back to what it cut. */
  through(a, P, A, suit, k) {
    const s = (x, y) => smooth((k - x) / (y - x)), w = s(0.01, 0.14) * (1 - s(0.2, 0.25)), c = s(0.2, 0.26) * (1 - s(0.7, 0.95)), l = Math.max(w, c);
    A('R', { x: -0.62 * w - 1.25 * c, out: -0.62 * w + 1.35 * c + 0.12, bend: 1.45 * w + 0.06 * c + 0.2, tw: lerp(0.45, 0.9, w), grip: 1 }); A('L', { x: 0.2 * w + 0.7 * c, out: 0.4, bend: 1.5 * w + 0.5 * c, tw: 0.5, grip: 1 }); P('torso', 0.42 * w + 0.3 * c, 0.62 * w - 0.55 * c); P('chest', 0.12 * l, 0.3 * w - 0.35 * c); P('head', -0.35 * l, -0.8 * w + 0.7 * c);
    P('thighL', -1.0 * l, 0.1, 0.2 * l); P('shinL', 1.15 * l); P('footL', -0.15 * l); P('thighR', 0.55 * l, -0.1, -0.22 * l); P('shinR', 0.6 * l); P('footR', -0.6 * l);
  },
});
