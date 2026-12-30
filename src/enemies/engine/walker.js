import * as THREE from 'three';
import { clamp, ease, lerp, smooth } from '../../core/util.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
const S2 = Math.SQRT1_2;
/** Feelers around the body, in its own frame (x left, y up, z forward): direction, length in ride heights, and for the last four a start beside the body, to feel round an edge. */
const FEEL = [[0, -1, 0, 2.7], [0, -0.77, 0.64, 2.9], [0, -0.77, -0.64, 2.9], [0.64, -0.77, 0, 2.9], [-0.64, -0.77, 0, 2.9], [0, -0.1, 1, 1.9], [0, -0.1, -1, 1.7], [1, -0.1, 0, 1.6], [-1, -0.1, 0, 1.6],
  [0, -S2, -S2, 3, 0, 1.9], [0, -S2, S2, 3, 0, -1.9], [-S2, -S2, 0, 3, 1.7, 0], [S2, -S2, 0, 3, -1.7, 0]].map(([x, y, z, len, ox, oz]) => ({ d: new THREE.Vector3(x, y, z).normalize(), len, at: ox === undefined ? null : new THREE.Vector3(ox, 0, oz), t: 0 }));

/**
 * A machine on many legs that walks on anything solid: streets, walls, roofs, the underside of a road.
 * The body feels for surfaces around it and turns its belly towards them. Every foot looks for its own hold with rays, and steps when the body has moved on.
 * spec: { ride, coxa, femur, tibia, ankle, trig, turn, legs: [{ hip: [x, y, z], rest: [x, z] }] }, all in metres.
 */
export class Walker {
  constructor(spec, phys, pos) {
    this.spec = spec; this.F = phys; this.pos = pos; this.q = new THREE.Quaternion(); this.q0 = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.fwd = new THREE.Vector3(0, 0, 1); this.left = new THREE.Vector3(1, 0, 0); this.vel = new THREE.Vector3(); this.near = new THREE.Vector3(); this.want = new THREE.Vector3();
    this.gripped = false; this.sink = 0; this.t = 0; this.dip = 0; this.dipV = 0; this.lean = new THREE.Vector3(); this.leanV = new THREE.Vector3();
    this.legs = spec.legs.map((L, i) => ({ i, hip: new THREE.Vector3(...L.hip), rest: new THREE.Vector3(L.rest[0], -spec.ride, L.rest[1]), side: Math.sign(L.hip[0]) || 1, foot: new THREE.Vector3(), foot0: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0), n1: new THREE.Vector3(0, 1, 0), from: new THREE.Vector3(), to: new THREE.Vector3(), k: 1, T: 0.4, lift: 1, held: false, off: false, wag: i * 1.7, J: new THREE.Vector3(), K: new THREE.Vector3(), A: new THREE.Vector3() }));
  }
  /** Set the body frame from up and forward. */
  frame(up, fwd) { Y.copy(up).normalize(); Z.copy(fwd).addScaledVector(Y, -fwd.dot(Y)); if (Z.lengthSq() < 1e-4) Z.copy(this.left).cross(Y); Z.normalize(); X.crossVectors(Y, Z); this.up.copy(Y); this.fwd.copy(Z); this.left.copy(X); this.q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); }
  /** Turn the body to a given rotation. */
  pose(quat) { this.q.copy(quat); this.left.set(1, 0, 0).applyQuaternion(quat); this.up.set(0, 1, 0).applyQuaternion(quat); this.fwd.set(0, 0, 1).applyQuaternion(quat); }
  local(p, out) { return out.copy(p).applyQuaternion(this.q).add(this.pos); }
  before() { this.q0.copy(this.q); for (const L of this.legs) L.foot0.copy(L.foot); }
  /** Stand here at once, feet and all. */
  plant() { for (const L of this.legs) { if (L.off) continue; this.hold(L, 0, L.foot, L.n); L.foot0.copy(L.foot); L.k = 1; } this.q0.copy(this.q); }

  /** Feel for surfaces. Returns how far the nearest one is; N holds the way they face on average. */
  sense() {
    const { F, spec, pos } = this, R = spec.ride; let near = 1e9, sum = 0; N.set(0, 0, 0);
    for (let i = 0; i < FEEL.length; i++) {
      const f = FEEL[i]; d.copy(f.d).applyQuaternion(this.q); o.copy(pos); if (f.at) { const open = FEEL[i - 4].t; v.copy(f.at).applyQuaternion(this.q); const l = v.length(); if (open < l * R + 0.4) continue; o.addScaledVector(v, R); }
      const h = F.castNormal(o, d, f.len * R); f.t = h ? h.t : f.len * R; if (!h || h.t < 0.01) continue;
      v.copy(o).addScaledVector(d, h.t); const l = v.distanceTo(pos), k = (R / Math.max(l, R * 0.35)) ** 3 * (f.at ? 0.8 : 1); N.x += h.n.x * k; N.y += h.n.y * k; N.z += h.n.z * k; sum += k; if (l < near) { near = l; this.near.copy(v); }
    }
    this.hits = sum; return near;
  }
  /** One tick of walking. dir: where to go (any vector, only the part along the surface counts), speed, look: where the head should point. Returns false when there is nothing left to stand on. */
  walk(dt, dir, speed, look) {
    const { spec, pos } = this, R = spec.ride - this.sink, near = this.sense(); this.gripped = near < 1e8; if (!this.gripped) return false;
    if (N.lengthSq() > 1e-4) { N.normalize(); if (N.dot(this.up) < -0.9) N.add(this.fwd); this.up.lerp(N, ease(spec.tilt ?? 2.4, dt)).normalize(); }
    // along the surface
    v.copy(dir).addScaledVector(this.up, -dir.dot(this.up)); const l = v.length(); this.along = l; if (l > 1e-3) v.multiplyScalar(speed / l); else v.set(0, 0, 0); this.vel.addScaledVector(this.up, -this.vel.dot(this.up)).lerp(v, ease(spec.push ?? 2.2, dt));
    { const sp = this.vel.length(), H = sp > 0.1 ? this.F.castNormal(pos, d.copy(this.vel).multiplyScalar(1 / sp), R * 0.7 + sp * dt) : null; if (H && H.t < R * 0.6) { o.set(H.n.x, H.n.y, H.n.z); const into = this.vel.dot(o); if (into < 0) this.vel.addScaledVector(o, -into); pos.addScaledVector(o, Math.min(R * 0.6 - H.t, 9 * dt)); } } // a wall straight ahead can lie between two feelers: the body never goes into it
    pos.addScaledVector(this.vel, dt);
    // keep the ride height above the nearest surface
    v.copy(pos).sub(this.near); const h = v.length() || 1; pos.addScaledVector(v, (clamp((R - h) * 4.5, -14, 14) * dt) / h);
    const lo = this.F.land(pos.x, pos.z) + R * 0.45; if (pos.y < lo) pos.y = lo;
    // heading
    if (look) { v.copy(look).addScaledVector(this.up, -look.dot(this.up)); if (v.lengthSq() > 1e-4) { v.normalize(); const a = Math.atan2(u.crossVectors(this.fwd, v).dot(this.up), clamp(this.fwd.dot(v), -1, 1)), s = clamp(a, -spec.turn * dt, spec.turn * dt); this.fwd.applyQuaternion(q.setFromAxisAngle(this.up, s)); this.spin = s / dt; } }
    this.frame(this.up, this.fwd); this.steps(dt, speed); return true;
  }
  /** Look for a hold for one foot. lead: how far ahead of the body's movement. */
  hold(L, lead, out, n) {
    const { F, spec } = this, R = spec.ride; this.local(L.rest, w).addScaledVector(this.vel, lead); u.copy(L.rest).setY(0).normalize().applyQuaternion(this.q); this.local(L.hip, o); let best = 1e9;
    const test = (px, dir, max) => { const h = F.castNormal(px, dir, max); if (!h || h.t < 0.02) return false; v.copy(px).addScaledVector(dir, h.t); if (v.distanceTo(o) > spec.span) return false; const e = v.distanceTo(w) - (h.n.x * this.up.x + h.n.y * this.up.y + h.n.z * this.up.z) * R * 0.25; if (e < best) { best = e; out.copy(v); n.set(h.n.x, h.n.y, h.n.z); } return true; };
    d.copy(w).addScaledVector(this.up, R * 1.5).sub(o); const reach = d.length(); d.multiplyScalar(1 / reach); const wall = F.cast(o, d, reach + 0.5); // is the way to the spot above the hold free?
    if (wall < reach) test(o.clone(), d.clone(), reach + 1); else { d.copy(this.up).negate(); X.copy(w).addScaledVector(this.up, R * 1.5); test(X, d, R * 3); }
    d.copy(w).sub(o).normalize(); test(o, d, spec.span); // straight from the hip
    if (best > R * 0.9) { d.copy(u).negate().addScaledVector(this.up, -0.25).normalize(); X.copy(w).addScaledVector(this.up, -R * 0.75); test(X, d, Math.hypot(L.rest.x, L.rest.z)); } // over an edge: feel back towards the wall below
    return best < 1e8;
  }
  steps(dt, speed) {
    const { spec, legs } = this; let up = 0, live = 0; for (const L of legs) { if (L.off) continue; live++; if (L.k < 1) up++; }
    const fast = this.vel.length() + Math.abs(this.spin ?? 0) * 9, most = live > 5 ? live / 2 : live > 3 ? 2 : 1; this.t += dt; let pick = null, need = 1;
    for (const L of legs) {
      if (L.off) continue;
      if (L.k < 1) {
        L.k = Math.min(1, L.k + dt / L.T); const k = smooth(L.k); L.foot.lerpVectors(L.from, L.to, k).addScaledVector(this.up, L.lift * Math.sin(Math.PI * Math.min(1, k * 1.02)) * (L.k < 1 ? 1 : 0)); L.n.lerp(L.n1, k).normalize();
        if (L.k >= 1) { L.foot.copy(L.to); this.dipV -= L.held ? 0.16 : 0; if (L.held) this.onFoot?.(L, L.lift); } continue;
      }
      this.local(L.rest, v); const far = L.foot.distanceTo(v), hip = this.local(L.hip, w).distanceTo(L.foot); let e = far / spec.trig; if (!L.held) e = Math.max(e, 0.6) + ((this.t * 0.7 + L.wag) % 1 > 0.97 ? 1 : 0); if (hip > spec.span * 0.99) e += 2;
      const a = legs[L.i ^ 1], b = legs[L.i - 2], c = legs[L.i + 2]; if (e < 2.4 && ((a && !a.off && a.k < 1) || (b && !b.off && b.k < 0.8) || (c && !c.off && c.k < 0.8))) continue; // its neighbours have to stand
      if (e > need) { need = e; pick = L; }
    }
    if (pick && (up < most || need > 3)) this.stride(pick, clamp(0.46 - fast * 0.012, 0.24, 0.46));
  }
  /** Start a step. */
  stride(L, T, lead = 0.62) { L.from.copy(L.foot); L.held = this.hold(L, T * lead + 0.16, L.to, L.n1); if (!L.held) { this.local(L.rest, L.to).addScaledVector(this.up, this.spec.ride * (0.55 + 0.3 * Math.sin(this.t * 3 + L.wag))); L.n1.copy(this.up); } const far = L.from.distanceTo(L.to); L.T = Math.max(T, far / 46); L.lift = clamp(0.7 + far * 0.24, 0.8, 4); L.k = 0; }
  /** No ground under it: the feet go to places in the body's own frame. pose(L, out): local position. */
  dangle(dt, pose, rate = 7) { for (const L of this.legs) { if (L.off) continue; pose(L, v); this.local(v, w); L.k = 1; L.held = false; L.foot.lerp(w, ease(rate, dt)); L.n.lerp(this.up, ease(rate, dt)).normalize(); this.local(L.hip, u); v.copy(L.foot).sub(u); const l = v.length(), m = this.spec.span * 0.97; if (l > m) L.foot.copy(u).addScaledVector(v, m / l); } }

  /** Body springs: it dips when feet land, leans into turns, rocks when it is hit. push: world direction times strength. */
  springs(dt, push) { const h = Math.min(dt, 1 / 30); if (push) this.leanV.add(push); this.dipV += (-70 * this.dip - 8 * this.dipV) * h; this.dip = clamp(this.dip + this.dipV * h, -1.6, 1); this.leanV.x += (-46 * this.lean.x - 6.5 * this.leanV.x) * h; this.leanV.y += (-46 * this.lean.y - 6.5 * this.leanV.y) * h; this.leanV.z += (-46 * this.lean.z - 6.5 * this.leanV.z) * h; this.lean.addScaledVector(this.leanV, h).clampLength(0, 1.4); }

  /** Where hip end, knee and ankle are for a foot at a given place. pos, quat: the body as it is drawn. */
  solve(L, pos, quat, foot, J = L.J, K = L.K, A = L.A) {
    const { coxa, femur: a, tibia: b, ankle } = this.spec; o.copy(L.hip).applyQuaternion(quat).add(pos); Y.set(0, 1, 0).applyQuaternion(quat); A.copy(foot).addScaledVector(L.n, ankle); d.copy(A).sub(o); d.addScaledVector(Y, -d.dot(Y)); u.set(L.rest.x - L.hip.x, 0, L.rest.z - L.hip.z).normalize().applyQuaternion(quat); const l0 = d.length(); if (l0 > 0.3) { d.multiplyScalar(1 / l0); const c = d.dot(u); if (c < 0.45) d.addScaledVector(u, 0.45 - c + 0.3).normalize(); } else d.copy(u);
    J.copy(o).addScaledVector(d, coxa * 0.96).addScaledVector(Y, coxa * 0.28); v.copy(A).sub(J); let l = v.length() || 1e-3; v.multiplyScalar(1 / l); if (l > a + b - 0.05) { l = a + b - 0.05; A.copy(J).addScaledVector(v, l); } else if (l < Math.abs(a - b) + 0.6) l = Math.abs(a - b) + 0.6;
    const ca = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), sa = Math.sqrt(1 - ca * ca); w.copy(Y).multiplyScalar(1).addScaledVector(d, 0.35); w.addScaledVector(v, -w.dot(v)); if (w.lengthSq() < 1e-4) w.copy(d); w.normalize(); K.copy(J).addScaledVector(v, a * ca).addScaledVector(w, a * sa); (L.P ??= new THREE.Vector3()).copy(w); return K;
  }
}
/** Lay out a jump: out from the surface it stands on, over, and down onto the next. */
export function arc(p0, up0, p1, up1, h) { const a = p0.clone(), c = p1.clone(), L = a.distanceTo(c), m = a.clone().lerp(c, 0.5).addScaledVector(v.copy(up0).add(up1).normalize(), h * 0.8); m.y += h * 0.9; const b = a.clone().addScaledVector(up0, L * 0.22).lerp(m, 0.6), e = c.clone().addScaledVector(up1, L * 0.24).lerp(m, 0.6); return (k, out) => { const i = 1 - k; return out.copy(a).multiplyScalar(i * i * i).addScaledVector(b, 3 * i * i * k).addScaledVector(e, 3 * i * k * k).addScaledVector(c, k * k * k); }; }
export { lerp };
