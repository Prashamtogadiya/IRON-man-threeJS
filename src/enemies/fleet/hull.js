import * as THREE from 'three';
import plan from './plan.json';
import { G, groups } from '../../core/physics.js';
import { clamp, lerp } from '../../core/util.js';
export { plan };
// The solid ship: the plan cut into convex blocks around the rooms inside, all on one body that the ship carries along.
export const SPLIT = -14; // where its back breaks
const S = plan.stations, side = (n) => (z) => { let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++; const a = S[i], b = S[i + 1]; return lerp(a[n], b[n], clamp((z - a[0]) / (b[0] - a[0]))); };
const at = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(side), slot = (z) => { const L = plan.slot; if (z <= L[0][0]) return 0; for (let i = 1; i < L.length; i++) if (z <= L[i][0]) return lerp(L[i - 1][1], L[i][1], (z - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); return L.at(-1)[1]; };
/** Outline of the hull at z, seen from the bow. */
export const section = (z) => { const [a, yt, b, yc, c, ym, d, yl, e, yb] = at.map((f) => f(z)); return [[a, yt], [b, yc], [c, ym], [d, yl], [e, yb], [-e, yb], [-d, yl], [-c, ym], [-b, yc], [-a, yt]]; };
/** Half width of the hull at a height, and the height of deck and keel. */
export function skin(z, y) { const p = section(z); for (let i = 0; i < 4; i++) if (y <= p[i][1] && y >= p[i + 1][1]) return lerp(p[i + 1][0], p[i][0], (y - p[i + 1][1]) / (p[i][1] - p[i + 1][1])); return 0; }
export const deck = (z) => at[1](z), keel = (z) => at[9](z);
/** Keeps the part of a convex outline where axis k (0 = x, 1 = y) is on one side of c. */
function cut(p, k, c, s) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = (a[k] - c) * s, db = (b[k] - c) * s; if (da >= 0) o.push(a); if (da * db < -1e-9) { const t = da / (da - db); o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } } return o; }
const both = (P, k, c, s) => P.map((p) => cut(p, k, c, s)), solid = (P) => P.some((p) => p.length > 2);
/** Every convex block of the ship as a list of corner points. */
export function blocks() {
  const out = [], T = plan.trench, holes = [[-T.x, T.x, T.y, 40, ...T.z], ...Object.values(plan.rooms)], cuts = [...new Set([...S.map((s) => s[0]), ...holes.flatMap((h) => [h[4], h[5]]), 80, 94, SPLIT].filter((z) => z >= S[0][0] && z <= S.at(-1)[0]))].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const z0 = cuts[i], z1 = cuts[i + 1], m = (z0 + z1) / 2; let L = [[section(z0), section(z1)]];
    if (m > 80) { const a = slot(z0), b = slot(z1); L = [1, -1].map((s) => [cut(section(z0), 0, s * a, s), cut(section(z1), 0, s * b, s)]); }
    for (const [x0, x1, y0, y1, h0, h1] of holes) if (h0 < m && h1 > m) L = L.flatMap((P) => { const r = [both(P, 1, y0, -1), both(P, 1, y1, 1)], mid = both(both(P, 1, y0, 1), 1, y1, -1); r.push(both(mid, 0, x0, -1), both(mid, 0, x1, 1)); return r.filter(solid); });
    for (const [p, q] of L) out.push([...p.map(([x, y]) => [x, y, z0]), ...q.map(([x, y]) => [x, y, z1])]);
  }
  const box = ([x0, x1, y0, y1, a, b]) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [a, b].map((z) => [x, y, z]))); for (const b of plan.blocks) out.push(box(b));
  const N = plan.nacelles; for (const s of [-1, 1]) { const p = []; for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * 6.2832, x = Math.cos(a) * N.r, y = Math.sin(a) * N.r; p.push([s * N.x + x, N.y + y, N.z[0]], [s * N.x + x, N.y + y, N.z[1] - 9], [s * N.x + x * 0.72, N.y + y * 0.72, N.z[1]]); } out.push(p); }
  return out;
}
let shapes = null;
/** Puts the solid ship into the physics world: one body for the bow half, one for the stern half. */
export class Hull {
  constructor(physics) {
    this.F = physics; this.W = physics.world; const { R, world } = physics; shapes ??= blocks().map((l) => ({ p: new Float32Array(l.flat()), aft: l.reduce((n, c) => n + c[2], 0) / l.length < SPLIT })); this.bodies = [0, 1].map(() => world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -900, 0)));
    for (const { p, aft } of shapes) { const d = R.ColliderDesc.convexHull(p); if (d) world.createCollider(d.setCollisionGroups(groups(G.WORLD, 0xffff)).setFriction(0.8), this.bodies[aft ? 1 : 0]); } this.on = true;
  }
  /** Extra solid box in ship space: doors, force fields. */
  box(x, y, z, hx, hy, hz) { const { R } = this.F; return this.W.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(groups(G.WORLD, 0xffff)).setFriction(0.8), this.bodies[z < SPLIT ? 1 : 0]); }
  slide(c, x, y, z) { c.setTranslationWrtParent({ x, y, z }); }
  solid(on) { if (on === this.on || !this.bodies) return; this.on = on; for (const b of this.bodies) b.setEnabled(on); }
  move(p, q, jump) { this.pose(0, p, q, jump); this.pose(1, p, q, jump); }
  pose(i, p, q, jump) { const b = this.bodies?.[i]; if (!b) return; if (jump) { b.setTranslation(p, true); b.setRotation(q, true); } b.setNextKinematicTranslation(p); b.setNextKinematicRotation(q); }
  drop() { if (this.bodies && this.F.world === this.W) for (const b of this.bodies) this.W.removeRigidBody(b); this.bodies = null; this.on = false; }
}
export const ROOMS = Object.entries(plan.rooms).map(([name, b]) => ({ name, b }));
/** Which room of the ship a point (in ship space) lies in. */
export function room(p, m = 0) { for (const { name, b } of ROOMS) if (p.x > b[0] - m && p.x < b[1] + m && p.y > b[2] - m && p.y < b[3] + m && p.z > b[4] - m && p.z < b[5] + m) return name; return null; }
/** Nearest distance to the outside of the hull box, for effects only. */
export const near = (p) => Math.hypot(Math.max(0, Math.abs(p.x) - 25), Math.max(0, Math.abs(p.y) - 18), Math.max(0, Math.abs(p.z) - 140));
export const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
