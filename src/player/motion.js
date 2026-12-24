import { clamp, ease, lerp, smooth, angDiff, rand } from '../core/util.js';

/** Damped spring. hz: how quickly it answers. z: 1 settles without overshoot, lower swings on. */
export class Spring {
  constructor(hz, z) { this.w = hz * 6.2832; this.z = z; this.x = 0; this.v = 0; }
  step(to, dt) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; }
  kick(v) { this.v += v; }
  reset() { this.x = this.v = 0; }
}
const IDLES = { look: 3.6, palm: 4.2, neck: 2.8, shoulders: 2.2, sky: 3.4, fists: 2.4 };

/**
 * The layer that makes the suit feel worn by somebody. It never picks the pose; it reads how the body is
 * really moving and adds weight: leaning into acceleration, limbs that trail and swing on, a head that
 * leads every turn, feet that find the ground, small things to do while standing still, and flinching.
 */
export class Motion {
  constructor() {
    this.a = { f: 0, l: 0, u: 0 }; this.last = null; this.lean = new Spring(2.6, 0.55); this.tilt = new Spring(2.4, 0.5); this.sink = new Spring(3.2, 0.45); this.twist = new Spring(2.8, 0.6); this.lead = new Spring(3.4, 0.8);
    this.armL = new Spring(1.9, 0.32); this.armR = new Spring(2.15, 0.34); this.outL = new Spring(2.2, 0.36); this.outR = new Spring(2, 0.34); this.finA = new Spring(5.5, 0.2); this.finB = new Spring(5, 0.22);
    this.jerkP = new Spring(3.6, 0.38); this.jerkR = new Spring(3.3, 0.38); this.jerkY = new Spring(3, 0.4); this.lookY = new Spring(2.2, 0.95); this.lookP = new Spring(2.2, 0.95); this.sway = new Spring(0.55, 0.9);
    this.springs = Object.values(this).filter((s) => s instanceof Spring); this.reset();
  }
  reset() { this.springs.forEach((s) => s.reset()); this.last = null; this.idle = 0; this.act = null; this.next = 2.5; this.side = 1; this.sideT = 4; this.stand = null; this.turn = 0; this.offL = this.offR = this.pitL = this.pitR = this.drop = 0; this.was = ''; }

  /** Read the body: velocity v (world), facing yaw. Call once per frame, before the pose. */
  sense(dt, v, yaw) {
    if (!this.last) { this.last = { x: v.x, y: v.y, z: v.z, yaw }; return; }
    if (dt <= 0) return;
    const L = this.last, k = ease(16, dt), ax = (v.x - L.x) / dt, ay = (v.y - L.y) / dt, az = (v.z - L.z) / dt, s = Math.sin(yaw), c = Math.cos(yaw), lim = (x) => clamp(x, -90, 90), A = this.a;
    A.f += (lim(ax * s + az * c) - A.f) * k; A.l += (lim(ax * c - az * s) - A.l) * k; A.u += (lim(ay) - A.u) * k; const rate = clamp(angDiff(L.yaw, yaw) / dt, -14, 14); this.rate = lerp(this.rate ?? 0, rate, k);
    L.x = v.x; L.y = v.y; L.z = v.z; L.yaw = yaw;
    this.lean.step(clamp(A.f * 0.011, -0.42, 0.42), dt); this.tilt.step(clamp(A.l * 0.01, -0.34, 0.34), dt); this.sink.step(clamp(A.u * 0.006, -0.3, 0.3), dt); this.twist.step(clamp(this.rate * 0.06, -0.5, 0.5), dt); this.lead.step(clamp(this.rate * 0.075, -0.6, 0.6), dt);
    this.armL.step(clamp(A.f * 0.008 - this.rate * 0.03, -0.42, 0.42), dt); this.armR.step(clamp(A.f * 0.008 + this.rate * 0.03, -0.42, 0.42), dt); this.outL.step(clamp(-A.u * 0.008 - A.l * 0.01, -0.35, 0.6), dt); this.outR.step(clamp(-A.u * 0.008 + A.l * 0.01, -0.35, 0.6), dt);
    this.finA.step(clamp(A.f * 0.012 + A.l * 0.008, -0.5, 0.5), dt); this.finB.step(clamp(A.f * 0.012 - A.l * 0.008, -0.5, 0.5), dt); for (const j of [this.jerkP, this.jerkR, this.jerkY]) j.step(0, dt);
  }
  /** A hit from direction (f, l) in body space: positive f means it came from the front. */
  hit(f, l, k) { this.jerkP.kick(-f * 9 * k); this.jerkR.kick(l * 8 * k); this.jerkY.kick((l || (Math.random() - 0.5)) * -10 * k); this.act = null; this.idle = 0; }

  /** Small things a person does while waiting. Returns the action name, its strength 0..1 and its progress. */
  resting(dt, still) {
    if (!still) { this.idle = 0; this.act = null; this.next = rand(2.2, 4); return null; }
    this.idle += dt; if ((this.sideT -= dt) <= 0) { this.sideT = rand(4, 8); this.side = -this.side * rand(0.7, 1); } this.sway.step(this.side, dt);
    if (this.act) { const a = this.act; a.t += dt; a.p = a.t / a.d; a.k = smooth(Math.min(1, a.t / 0.55, (a.d - a.t) / 0.6)); if (a.p >= 1) { this.act = null; this.next = rand(2.5, 6); } return this.act; }
    if ((this.next -= dt) <= 0) { const pool = Object.keys(IDLES).filter((k) => k !== this.was), name = pool[Math.floor(Math.random() * pool.length)]; this.was = name; this.act = { name, t: 0, d: IDLES[name] * rand(0.9, 1.15), p: 0, k: 0, s: Math.random() < 0.5 ? 1 : -1 }; this.onServo?.(0.35); }
    return null;
  }
  /** Feet stay planted while the body turns above them, then step round. Returns the leg yaw and a lift for each foot. */
  planted(dt, yaw, still) {
    if (!still || this.stand === null) { this.stand = yaw; this.turn = 0; return { yaw: 0, L: 0, R: 0 }; }
    const d = angDiff(this.stand, yaw); if (this.turn <= 0 && Math.abs(d) > 0.6) { this.turn = 0.42; this.onServo?.(0.5); }
    if (Math.abs(d) > 1.25) this.stand = yaw - Math.sign(d) * 1.25;
    let L = 0, R = 0; if (this.turn > 0) { this.turn -= dt; const p = 1 - Math.max(0, this.turn) / 0.42; this.stand += angDiff(this.stand, yaw) * ease(11, dt); L = Math.max(0, Math.sin(p * 6.283)) * 0.09; R = Math.max(0, -Math.sin(p * 6.283)) * 0.09; }
    return { yaw: angDiff(yaw, this.stand), L, R };
  }
  /** Look toward a direction given in body space; anything too far behind is let go. */
  look(dt, yaw, pitch, k) { const far = Math.abs(yaw) > 2.05 ? 0 : k; this.lookY.step(clamp(yaw, -1.15, 1.15) * far, dt); this.lookP.step(clamp(pitch, -0.7, 0.75) * far, dt); }
  /** Heights of the ground under each foot, relative to the soles. */
  ground(dt, L, R) {
    const k = ease(20, dt), lim = (x) => clamp(x, -0.42, 0.42), p = (h) => clamp(Math.atan2(h.toe - h.heel, 0.22), -0.55, 0.55), l = L ? lim((L.toe + L.heel) / 2) : 0, r = R ? lim((R.toe + R.heel) / 2) : 0;
    const fast = ease(48, dt); this.offL += (l - this.offL) * (l > this.offL ? fast : k); this.offR += (r - this.offR) * (r > this.offR ? fast : k); // up at once, down gently
    this.pitL += ((L ? p(L) : 0) - this.pitL) * k; this.pitR += ((R ? p(R) : 0) - this.pitR) * k; this.drop += (Math.min(l, r, 0) - this.drop) * ease(14, dt);
  }
}
