import * as THREE from 'three';
import { angDiff, clamp, ease } from '../core/util.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), TAP = 0.2, FAR = 230;
/** Holds one monster in view: the camera follows it, the hand shots and powers go there, and fast flight circles round it. A tap of the middle mouse button takes or drops it; a flick of the mouse or the wheel goes to the next one. */
export class Lock {
  constructor(game) { this.g = game; this.reset(); }
  reset() { this.e = null; this.t = 0; this.press = -1; this.off = [0, 0]; this.flick = 0; this.blind = 0; this.side = 1; }
  /** Everything that could be held now, best first: near the middle of the view, close, and not behind a wall. */
  list(wide = 0.2) {
    const { g } = this, P = g.player, f = P.view(w); return g.enemies.alive.filter((e) => !e.hide && !e.held && e.state !== 'rise').map((e) => { v.copy(e.center).sub(P.pos); const d = v.length() || 1, a = v.dot(f) / d; return { e, d, a, s: a * 1.6 - d / 170 + (g.physics.clear(P.pos, e.center) ? 0.5 : 0) + (e.boss ? 0.15 : 0) }; }).filter((x) => x.d < FAR && x.a > wide).sort((x, y) => y.s - x.s);
  }
  take(e) { if (!e) return false; const was = this.e; this.e = e; this.blind = 0; this.t = 0; this.off[0] = this.off[1] = 0; this.g.sound.play('lockon', 1, null, was ? 1.25 : 1); this.g.goals.bump('locks'); return true; }
  drop(quiet) { if (this.e && !quiet) this.g.sound.play('lockoff'); this.e = null; }
  toggle() { if (this.e) this.drop(); else if (!this.take(this.list()[0]?.e ?? this.list(-1)[0]?.e)) this.g.abilities.deny('No monster to lock on to'); }
  /** The next one to the right (1) or left (-1) in the picture. */
  next(d) {
    const { g } = this, P = g.player, now = P.yaw, l = this.list(-0.3).filter((x) => x.e !== this.e).map((x) => ({ e: x.e, a: -angDiff(now, Math.atan2(-(x.e.center.x - P.pos.x), -(x.e.center.z - P.pos.z))) * d })); const n = l.filter((x) => x.a > 0.01).sort((x, y) => x.a - y.a)[0] ?? l.sort((x, y) => x.a - y.a)[0]; if (n) this.take(n.e);
  }
  /** Before each step: keys, mouse and the view. Takes the mouse movement for itself while something is held. */
  frame(real) {
    const { g } = this, i = g.input, P = g.player; if (i.pressed.has('M4')) { i.pressed.delete('M4'); this.toggle(); }
    if (i.pressed.has('M1')) this.press = 0; if (this.press >= 0) { if (i.keys.has('M1')) this.press += real; else { if (this.press < TAP && i.latched.size >= 0) this.toggle(); this.press = -1; } }
    const e = this.e; if (!e) return; this.t += real; if (e.dead || !g.enemies.list.includes(e)) { this.e = null; const n = this.list(-0.2).find((x) => x.d < 110); if (n) this.take(n.e); else g.sound.play('lockoff'); return; }
    v.copy(e.center).sub(P.pos); const d = v.length(); this.blind = g.physics.clear(P.pos, e.center) ? 0 : this.blind + real; if (d > FAR * 1.25 || this.blind > 4 || P.dead > 0) return this.drop();
    if (i.wheel) { this.next(Math.sign(i.wheel)); i.wheel = 0; } this.flick = this.flick * Math.exp(-7 * real) + i.dx; if (Math.abs(this.flick) > 420) { this.next(Math.sign(this.flick)); this.flick = 0; }
    const s = 0.0011 * g.save.opt.sens; this.off[0] = clamp(this.off[0] - i.dx * s, -0.42, 0.42) * Math.exp(-2.2 * real); this.off[1] = clamp(this.off[1] - i.dy * s * (g.save.opt.invert ? -1 : 1), -0.3, 0.3) * Math.exp(-2.2 * real); i.dx = i.dy = 0;
    if (P.back) return; // seen from the camera, so that the crosshair lies on it even close by
    const c = g.camera.position, k = clamp((d - 3) / 9), x = e.center.x - P.pos.x - (c.x - P.pos.x) * k, y = e.center.y - P.pos.y - (c.y - P.pos.y) * k, z = e.center.z - P.pos.z - (c.z - P.pos.z) * k, q = ease(Math.min(11, 4 + this.t * 16), real); P.yaw += angDiff(P.yaw, Math.atan2(-x, -z) + this.off[0]) * q; P.pitch += (clamp(Math.atan2(y, Math.hypot(x, z)) + this.off[1], -1.3, 1.3) - P.pitch) * q;
  }
  /** Fast flight with a target held: come closer, then circle it at a fighting distance. side: which way the player leans. */
  orbit(dir, P, side) {
    const e = this.e; if (!e) return false; v.copy(e.center).sub(P.pos); const d = v.length() || 1; v.multiplyScalar(1 / d); if (side) this.side = side; const R = 20 + (e.radius ?? 2) * 2.2, near = clamp((d - R) / 26, -0.8, 1), round = 1 - Math.max(0, near) * (side ? 0.5 : 0.96); w.set(-v.z, 0, v.x).multiplyScalar(this.side); dir.copy(v).multiplyScalar(near).addScaledVector(w, round); if (e.center.y < P.pos.y + 4) dir.y += 0.1 * round; dir.normalize(); return true;
  }
}
