import * as THREE from 'three';
import { clamp } from '../../core/util.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/** Turns unit vector d towards unit vector to by at most r radians. */
export function veer(d, to, r) {
  const k = clamp(d.dot(to), -1, 1), A = Math.acos(k); if (A < 1e-4) return d.copy(to); if (A <= r) return d.copy(to);
  c.copy(to).addScaledVector(d, -k); if (c.lengthSq() < 1e-8) c.set(d.z, 0.3, -d.x); c.normalize(); return d.multiplyScalar(Math.cos(r)).addScaledVector(c, Math.sin(r)).normalize();
}

/**
 * A very long body that goes where its head went: points one step apart along the way the head has travelled, each with its own "up".
 * Three ways to move it: drive the head (move), pose the part above ground as one curve (stand), or let go of it (limp).
 */
export class Spine {
  constructor(n, ds = 1) {
    this.n = n; this.ds = ds; const V = () => Array.from({ length: n }, () => new THREE.Vector3()); this.p = V(); this.u = V(); this.o = V(); this.free = new Uint8Array(n);
    this.head = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, 1); this.up = new THREE.Vector3(0, 1, 0);
  }
  /** A straight body behind the head. */
  lay(head, dir) { this.head.copy(head); this.dir.copy(dir).normalize(); this.up.copy(Math.abs(this.dir.y) > 0.9 ? a.set(1, 0, 0) : Y); this.square(); for (let i = 0; i < this.n; i++) { this.p[i].copy(head).addScaledVector(this.dir, -i * this.ds); this.u[i].copy(this.up); } }
  /** Keeps "up" at right angles to the way it is going, and lets the back roll to the top when it lies level. */
  square(level = 0) { const { up, dir } = this; if (level && Math.abs(dir.y) < 0.8) up.lerp(Y, level); up.addScaledVector(dir, -up.dot(dir)); if (up.lengthSq() < 1e-6) up.set(dir.y, 0, 0.01); up.normalize(); }
  turn(to, r, level = 0.03) { veer(this.dir, to, r); this.square(level); }
  /** The head goes on by l metres; the body follows in its track. */
  go(l) { this.head.addScaledVector(this.dir, l); this.trail(); }
  trail() {
    const { p, u, ds, head } = this; let d = p[0].distanceTo(head), n = 0;
    while (d > ds && n++ < 12) { const q = p.pop(), w = u.pop(); q.copy(p[0]).lerp(head, ds / d); w.copy(this.up); p.unshift(q); u.unshift(w); d = q.distanceTo(head); }
  }
  /** Place d metres behind the tip of the head. */
  at(d, out, up) {
    const { p, u, ds, head } = this, h = p[0].distanceTo(head); if (d <= h) { out.copy(head).lerp(p[0], d / (h || 1)); up?.copy(this.up).lerp(u[0], d / (h || 1)); return out; }
    const x = Math.min((d - h) / ds, this.n - 1.001), i = x | 0; out.copy(p[i]).lerp(p[i + 1], x - i); up?.copy(u[i]).lerp(u[i + 1], x - i); return out;
  }
  /** One bow from a hole in the ground up to the tip of the head. look: where the head points. back: which side of the ring is on top, at the hole. */
  stand(base, tip, look, back, bend, rise = 1.25) {
    const { p, u, n, ds } = this, L = base.distanceTo(tip), m0 = L * bend, m1 = L * rise; let i = 0, left = 0; a.copy(tip); this.head.copy(tip); this.dir.copy(look);
    for (let k = 1; k <= 60 && i < n; k++) { // the bow is walked in small steps and a point is set every ds metres
      const t = k / 60, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
      b.set(tip.x * h0 - look.x * m0 * h1 + base.x * h2, tip.y * h0 - look.y * m0 * h1 + base.y * h2 - m1 * h3, tip.z * h0 - look.z * m0 * h1 + base.z * h2); const l = a.distanceTo(b); let s = ds - left; while (s <= l && i < n) { p[i++].copy(a).lerp(b, s / (l || 1)); s += ds; } left = l - (s - ds); a.copy(b);
    }
    const y = i ? p[i - 1].y : base.y; for (let k = 1; i < n; i++, k++) p[i].set(base.x, y - k * ds, base.z);
    c.copy(back); for (let k = n - 1; k >= 0; k--) { b.copy(k ? p[k - 1] : tip).sub(p[k]); if (b.lengthSq() > 1e-6) { b.normalize(); c.addScaledVector(b, -c.dot(b)).normalize(); } u[k].copy(c); } this.up.copy(c);
  }
  /** Lets go: everything above ground becomes a heavy rope. */
  drop(ground, deep = 1.5) { const { p, o, free, n } = this; p[0].copy(this.head); for (let i = 0; i < n; i++) { o[i].copy(p[i]); free[i] = p[i].y > ground(p[i].x, p[i].z) - deep ? 1 : 0; } }
  kick(from, to, v, dt) { for (let i = from; i < to; i++) if (this.free[i]) this.o[i].addScaledVector(v, -dt); }
  limp(dt, ground, grav, rad) {
    const { p, o, free, n, ds } = this, k = Math.exp(-0.55 * dt); let last = 0; for (let i = 0; i < n; i++) if (free[i]) last = i;
    const N = Math.min(n - 1, last + 6); for (let i = 0; i <= N; i++) if (free[i]) { const q = p[i], w = o[i]; a.copy(q).sub(w).multiplyScalar(k); w.copy(q); q.add(a); q.y -= grav * dt * dt; }
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < N; i++) this.link(i, i + 1, ds, 1, false); for (let i = 0; i + 5 <= N; i++) this.link(i, i + 5, ds * 4.72, 0.5, true); // muscles keep it from folding
      for (let i = 0; i <= N; i++) if (free[i]) { const q = p[i], y = ground(q.x, q.z) + rad(i * ds) * 0.8; if (q.y < y) { q.y = y; const w = o[i]; w.x += (q.x - w.x) * 0.22; w.z += (q.z - w.z) * 0.22; w.y += (q.y - w.y) * 0.75; } }
    }
    for (let i = 0; i <= N; i++) { b.copy(p[Math.max(0, i - 1)]).sub(p[Math.min(n - 1, i + 1)]).normalize(); const w = this.u[i]; if (Math.abs(b.y) < 0.8) w.lerp(Y, 0.012); w.addScaledVector(b, -w.dot(b)).normalize(); }
    this.head.copy(p[0]); this.dir.copy(p[0]).sub(p[4]).normalize(); this.up.copy(this.u[1]); this.square();
  }
  link(i, j, L, k, far) { const P = this.p[i], Q = this.p[j], fi = this.free[i], fj = this.free[j]; if (!fi && !fj) return; a.copy(Q).sub(P); const d = a.length() || 1e-3; if (far && d > L) return; a.multiplyScalar(((d - L) / d) * k * (fi && fj ? 0.5 : 1)); if (fi) P.add(a); if (fj) Q.sub(a); }
}
