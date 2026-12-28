import * as THREE from 'three';
import { pack } from '../packs.js';
import { clamp, ease, rand } from '../../core/util.js';
import { dartRig } from './model.js';
// Darts: the dreadnought's fighters. They fly in formation, make gun runs, get on your tail, and follow you into streets that are too narrow for them.
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), TRACER = 0xff5a2a;
/** Places in the formation, seen from the leader: right, up, back. */
const SLOT = [[0, 0, 0], [9, 1.5, -8], [-9, 1.5, -8], [18, 3, -16]];
export const mates = (E, e) => E.list.filter((o) => o.type === 'dart' && !o.dead && !o.held && !o.flung && o.state !== 'launch' && !o.lost);

/** Steers the nose toward a direction with a limited turn rate, banks into the turn, and flies on. Returns the wall it hit, if any. */
function steer(e, dt, want, speed, rate, g) {
  const s0 = e.vel.length() || 1, d = v.copy(e.vel).multiplyScalar(1 / s0), t = Math.acos(clamp(d.dot(want), -1, 1)), k = t > 1e-4 ? Math.min(1, (rate * dt) / t) : 1; const side = d.z * want.x - d.x * want.z; if (t > 3) d.x += 0.1; d.lerp(want, k).normalize(); e.bank += (clamp(-side * 2.2, -1.25, 1.25) * Math.min(1, t * 3) - e.bank) * ease(5, dt); const sp = s0 + (speed - s0) * ease(1.6, dt);
  const hit = g.physics.castNormal(e.pos, d, sp * dt + 1.4); if (hit) return hit; e.vel.copy(d).multiplyScalar(sp); e.pos.addScaledVector(e.vel, dt); const lo = g.physics.height(e.pos.x, e.pos.z) + 3; if (e.pos.y < lo) { e.pos.y = lo; e.vel.y = Math.max(2, e.vel.y); } e.yaw = Math.atan2(d.x, d.z); e.pit = Math.asin(clamp(d.y, -1, 1)); e.spd = sp; return null;
}
/** Bends a wish away from walls and ground ahead. look: how many seconds it looks ahead. */
function avoid(e, want, g, look) { const s = e.vel.length() || 1, l = clamp(s * look, 14, 90); u.copy(e.vel).multiplyScalar(1 / s); const h = g.physics.castNormal(e.pos, u, l); if (h) { const k = 1.8 * (1 - h.t / l) + 0.35; want.x += h.n.x * k; want.y += h.n.y * k + 0.6 * k; want.z += h.n.z * k; want.normalize(); return true; } const low = e.pos.y - g.physics.height(e.pos.x + u.x * l * 0.6, e.pos.z + u.z * l * 0.6); if (low < 16) { want.y += (1 - low / 16) * 0.9; want.normalize(); } return false; }

/** Twin guns along the nose: every shot is a tracer you can see coming. */
function strafe(g, e, P, dist) { if (e.gun > 0) return; e.gun = 0.085; e.barrel = (e.barrel ?? 1) * -1; w.copy(e.vel).normalize(); a.set(w.z, 0, -w.x).normalize(); const p = new THREE.Vector3().copy(e.pos).addScaledVector(w, 3.6).addScaledVector(a, e.barrel * 0.9); u.copy(P.pos).addScaledVector(P.vel, (dist / 170) * 0.75).sub(p).normalize(); if (u.dot(w) < 0.95) u.copy(w); const s = 0.016; u.x += rand(-s, s); u.y += rand(-s, s); u.z += rand(-s, s); g.shots.add({ own: false, p, v: u.normalize().multiplyScalar(170), dmg: e.dmg, life: 1.5, color: TRACER, size: 0.13, len: 4.5, from: e }); g.fx.flash(p, 0.6, 0xffa060, 0.05); if (e.barrel > 0) g.sound.play('dshot', g.near(p, 170) * 1.6, p); }

pack({
  id: 'dart', stats: { name: 'Dart', hp: 150, dmg: 95, reward: 120, speed: 40 },
  meta: { make: dartRig, r: 1.7, fly: 1, boom: 4.5, up: 0, drop: 46, begin(e, E) { e.bank = 0; e.pit = 0; e.vel.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)).multiplyScalar(30); e.cd = rand(2, 4); e.lead = null; e.ship = null; e.lost = false; e.gun = 0; e.state = 'form'; },
    end(e) { e.ship = null; e.lead = null; } },
  mind(e, dt, P) {
    const { g } = this, p = P.pos, dist = e.pos.distanceTo(p), out = (hit) => { this.g.fx.impact(e.pos, hit.n ?? { x: 0, y: 1, z: 0 }, 4, TRACER); g.world.blast(e.pos, 7, 8); if (e.state === 'tail' || e.state === 'run') { g.goals.bump('bait'); g.goals.bump('shaken'); g.hud.toast('Dart lost you and hit the wall', true); if (dist < 45) g.slow(0.25); } this.damage(e, e.max * 4, e.pos, 'crash'); };
    if (e.lost) { e.wind = 0; e.lostT = (e.lostT ?? 0) + dt; w.copy(e.vel).normalize(); w.y -= 0.8 * dt * 3; w.x += Math.sin(e.t * 5) * 0.1; const h = steer(e, dt, w.normalize(), 46, 1.4, g); e.bank += dt * 7; if (Math.random() < 0.4) g.fx.fireAt(e.pos, 1); if (h || e.lostT > 3.4) { this.damage(e, e.max * 4, e.pos, 'crash'); } return; }
    if (e.state === 'launch') { if (e.st < 0) { if (e.ship && !e.ship.gone) { e.pos.addScaledVector(w.set(Math.sin(e.ship.yaw), 0, Math.cos(e.ship.yaw)), e.ship.v * dt); } return; } e.vel.setLength(Math.min(58, 24 + e.st * 26)); e.pos.addScaledVector(e.vel, dt); e.spd = 58; if (e.st > 1.3) { e.state = 'form'; e.st = 0; } return; }
    const M = mates(this, e), L = M[0] === e ? null : M[0], n = M.indexOf(e); e.wind = 0; if (e.gun > 0) e.gun -= dt;
    // --- the leader picks what the flight does next; the others hold their places until it breaks
    if (e.state === 'form') {
      if (!L) { const r = 105, t = (e.orbit += (e.dir * dt * 38) / r); w.set(p.x + Math.cos(t) * r, Math.max(p.y + 26, g.physics.height(p.x, p.z) + 34) + Math.sin(e.t * 0.5) * 8, p.z + Math.sin(t) * r).sub(e.pos).normalize(); avoid(e, w, g, 1.3); const h = steer(e, dt, w, clamp(34 + dist * 0.12, 38, 64), 1.5, g); if (h) return out(h);
        if (e.cd <= 0 && dist < 240 && !P.dead) { const run = !(e.turns = (e.turns ?? 0) + 1) || e.turns % 3; M.forEach((o, i) => { o.state = i > 1 && !run ? 'tail' : 'run'; o.st = -i * 0.45; o.phase = 0; o.side = i % 2 ? 1 : -1; }); if (!run) { M.forEach((o, i) => { o.state = i ? 'form' : 'tail'; o.st = 0; }); } this.tell(e); g.sound.play('flyby', g.near(e.pos, 160) * 0.7, e.pos); } }
      else { const s = SLOT[Math.min(n, 3)], y = L.yaw, sx = Math.sin(y), cx = Math.cos(y); a.set(L.pos.x + cx * s[0] + sx * s[2], L.pos.y + s[1], L.pos.z - sx * s[0] + cx * s[2]).addScaledVector(L.vel, 0.55); w.copy(a).sub(e.pos); const l = w.length(); w.multiplyScalar(1 / (l || 1)); if (l < 26) w.lerp(u.copy(L.vel).normalize(), 0.45).normalize(); avoid(e, w, g, 1.1); const h = steer(e, dt, w, clamp(L.spd + (l - 26) * 0.8, 26, 78), 2.3, g); if (h) return out(h); }
      return;
    }
    // --- gun run: line up from afar, fire on the way in, break off past the hero
    if (e.state === 'run') {
      if (e.st < 0) { avoid(e, w.copy(e.vel).normalize(), g, 1.2); steer(e, dt, w, 44, 1.4, g); return; }
      if (!e.phase) { w.copy(p).addScaledVector(P.vel, dist / 170).sub(e.pos).normalize(); const see = g.physics.clear(e.pos, p), on = w.dot(u.copy(e.vel).normalize()) > 0.985; avoid(e, w, g, on && see ? 0.35 : 1.1); const h = steer(e, dt, w, 56, 1.9, g); if (h) return out(h);
        if (on && see && dist < 150) { e.aim = (e.aim ?? 0) + dt; e.wind = clamp(e.aim / 0.6); if (e.aim > 0.6) strafe(g, e, P, dist); } else e.aim = Math.max(0, (e.aim ?? 0) - dt); if (dist < 24 || e.st > 7) { e.phase = 1; e.st = 0; e.aim = 0; a.set(e.vel.z, 0, -e.vel.x).normalize().multiplyScalar(e.side ?? 1); (e.off_ ??= new THREE.Vector3()).copy(a).multiplyScalar(0.7).addScaledVector(u.copy(e.vel).normalize(), 0.8); e.off_.y = 0.55; e.off_.normalize(); g.sound.play('passby', g.near(e.pos, 90), e.pos); } }
      else { w.copy(e.off_); avoid(e, w, g, 1.1); const h = steer(e, dt, w, 62, 2, g); if (h) return out(h); if (e.st > 2.6) { e.state = 'form'; e.cd = rand(2.5, 4.5); } }
      return;
    }
    // --- on the tail: it stays behind you and shoots. It turns wider than you, and between houses it has eyes for you only
    w.copy(p).addScaledVector(P.vel, -0.35).sub(e.pos).normalize(); const speed = clamp(P.vel.length() * 1.05 + (dist - 26) * 0.5, 30, 82), fast = P.vel.length() > 26; if (!fast) avoid(e, w, g, 0.8); const see = g.physics.clear(e.pos, p), h = steer(e, dt, w, speed, fast ? 1.35 : 1.9, g); if (h) return out(h);
    if (see && dist < 90 && w.dot(u.copy(e.vel).normalize()) > 0.97) { e.aim = (e.aim ?? 0) + dt; e.wind = clamp(e.aim / 0.7); if (e.aim > 0.7) strafe(g, e, P, dist); } else { e.aim = 0; e.blind = see ? 0 : (e.blind ?? 0) + dt; }
    if (e.st > 13 || (e.blind ?? 0) > 2.4 || P.dead) { if ((e.blind ?? 0) > 2.4) { g.hud.toast('You lost the dart', true); g.goals.bump('shaken'); } e.state = 'form'; e.cd = rand(3, 5); e.aim = e.blind = 0; }
  },
  squads: { darts: ['Dart flight', 'They come in a line. Break to the side, or lead them between buildings', [['dart', 3]], 55, 9], sortie: ['Dart patrol', 'Two pairs. The leader calls the attack, so take it first', [['dart', 4]], 75, 10] },
  worlds: { prime: { bias: { darts: 4 } }, neon: { bias: { darts: 4, sortie: 2 } }, cinder: { bias: { darts: 3 } }, dune: { bias: { darts: 4, sortie: 2 } } },
});
