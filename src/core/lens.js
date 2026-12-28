import * as THREE from 'three';
import { clamp, smooth, lerp } from './util.js';
const T = new THREE.Vector3(), D = new THREE.Vector3(), A = new THREE.Vector3();
/** Film shots inside the fight: a boss steps out of its rift, a finishing move lands, a boss falls. The game runs on slowly, nobody can hurt you meanwhile, and any new key gives the view back. */
export class Lens {
  constructor(game) { this.g = game; this.eye = game.camera.clone(false); this.s = null; this.live = false; this.last = -99; this.t = 0; }
  get allowed() { const { g } = this; return g.save.opt.film !== false && g.state === 'play' && !g.player.dead; }
  /** How fast the world runs right now. */
  get rate() { const s = this.s; return s ? s.rate(s.t) : 1; }
  boss(e) { if (e.meta.film) return e.meta.film(e, this); const H = this.tall(e); this.start({ e, d: 3, H, R: clamp(H * 1.15 + 5, 8, 38), turn: 0.55, sweep: -0.42, push: 0.76, low: e.fly ? -0.3 : -0.5, look: 0.06, fov: 50, rate: (t) => (t < 1.3 ? 0.9 : 0.4) }); }
  kill(e) { if (this.g.hud.bossT > 0) this.g.hud.bossT = 1e-3; const H = this.tall(e); this.start({ e, at: e.center.clone(), d: 2.2, H, R: clamp(H * 1.5 + 5.5, 9, 40), turn: 1.15, sweep: -0.5, push: 0.9, low: 0.3, look: -0.12, mix: 0.18, fov: 42, rate: (t) => (t < 1.5 ? 0.24 : 0.5) }); }
  finish(e, M) { if (!e || (!e.boss && this.t - this.last < 11)) return; const tall = Math.min(this.tall(e), 14); this.start({ e, d: 2.6, H: tall, R: 3.4 + e.radius * 0.9 + tall * 0.36, turn: 1.45, sweep: -0.5, push: 0.84, low: -0.04, look: 0.02, mix: 0.72, fov: 48, duo: true, over: () => !M.b && this.s.t > 0.4, rate: () => { const d = M.b ? M.t - M.b.hit : 1; return d > -0.09 && d < 0.07 ? 0.13 : d >= 0.07 && d < 0.3 ? 0.4 : 0.95; } }); }
  tall(e) { return e.type === 'leviathan' ? 15 : e.height ?? e.radius * 2.2; }
  start(s) {
    if (!this.allowed) return; const { g } = this, P = g.player; if (this.s && !s.e?.boss) return; s.t = 0; this.last = this.t; if (s.cam) return this.roll(s); this.aim(s, T); D.copy(s.at ?? s.e.center).sub(P.pos).setY(0); if (D.lengthSq() < 0.01) D.set(Math.sin(P.facing), 0, Math.cos(P.facing)); D.normalize(); const back = Math.atan2(-D.x, -D.z); let best = -1; // the line from the foe to the hero, then the side with the most room
    for (const side of [1, -1]) for (const o of [0, 0.35, -0.4, 0.8]) { const a = back + side * (s.turn + o), end = a + side * s.sweep, room = Math.min(this.room(s, a), this.room(s, end)) - Math.abs(o) * 0.05; if (room > best + 0.02) { best = room; s.a = a; s.side = side; } }
    if (best >= 0.45) this.roll(s);
  }
  roll(s) { const { g } = this; this.s = s; s.keys = new Set(g.input.keys); g.quality.shutter && (g.quality.shutter.cut = true); g.hud.root.classList.add('cine', 'film');
  }
  aim(s, out) { const P = this.g.player; out.copy(s.at ?? s.e.center); if (s.mix) { A.copy(P.rpos); A.y += 0.35; out.lerp(A, s.mix); } return out; }
  way(s, a) { return D.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(s.R).setY(s.H * s.low); }
  room(s, a) { const l = this.way(s, a).length(); return this.g.physics.castBall(T, D.multiplyScalar(1 / l), l) / l; }
  /** Once per picture, before the game steps. */
  tick(real) {
    this.t += real; const s = this.s; if (!s) return; s.t += real; const { g } = this, P = g.player; P.invuln = Math.max(P.invuln, 0.35); const I = g.input; for (const k of s.keys) if (!I.keys.has(k)) s.keys.delete(k);
    if (P.dead || s.t >= s.d || s.over?.() || (s.t > 0.35 && !s.duo && [...I.keys, ...I.pressed].some((k) => !s.keys.has(k)))) this.end();
  }
  end(cut) { if (!this.s) return; const { g } = this; this.s = null; if (!g.hud.bossT || g.hud.bossT <= 0) g.hud.root.classList.remove('cine'); g.hud.root.classList.remove('film'); if (this.live && !cut) g.blendFrom(0.5); this.live = false; }
  /** Puts the camera in its place for this picture. The view of the game itself is kept in eye, for aiming. */
  apply() {
    const s = this.s, c = this.g.camera, { g } = this; if (!s) return; this.eye.position.copy(c.position); this.eye.quaternion.copy(c.quaternion); this.eye.updateMatrixWorld(); this.live = true; if (s.cam) { s.cam(c, s.t, s); c.updateProjectionMatrix(); c.updateMatrixWorld(); g.player.suit.setInside(false); g.player.suit.root.visible = true; return; } // cam: a shot that moves the camera itself
    const k = clamp(s.t / s.d), e = smooth(k), at = this.aim(s, T); this.way(s, s.a + s.side * s.sweep * e).multiplyScalar(lerp(1, s.push, e)); const l = D.length(), free = g.physics.castBall(at, D.multiplyScalar(1 / l), l); c.position.copy(at).addScaledVector(D, Math.max(1.2, free - 0.1)); c.position.y = Math.max(c.position.y, g.physics.height(c.position.x, c.position.z) + 0.55);
    const q = g.player.shake ** 2 * g.save.opt.shake, t = performance.now() * 0.001; at.y += s.H * s.look; c.lookAt(at); c.rotateX(Math.sin(t * 61) * q * 0.03); c.rotateY(Math.sin(t * 53) * q * 0.03); if (Math.abs(c.fov - s.fov) > 0.01) { c.fov = s.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); g.player.suit.setInside(false); g.player.suit.root.visible = true;
  }
}
