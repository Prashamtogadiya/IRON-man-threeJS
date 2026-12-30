import RAPIER from '@dimforge/rapier3d-compat';
import { STEP } from '../config.js';

export const G = { WORLD: 1, PLAYER: 2, ENEMY: 4, PROP: 8, GROUND: 16, RUBBLE: 32, CRAFT: 64 }; // CRAFT: solid for the hero, but no ray sees it
const SOLID = G.WORLD | G.GROUND; // what rays, shots and the camera hit
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
const DOWN = { x: 0, y: -1, z: 0 };
const Q_ID = { x: 0, y: 0, z: 0, w: 1 };

export class Physics {
  static async init() { await RAPIER.init(); return new Physics(); }
  constructor() { this.R = RAPIER; this.reset(1); }
  reset(gravityScale) {
    this.height = this.land = () => 0; this.posts = new Map(); this.live = new Map(); this.pc = null;
    this.world?.free();
    this.world = new RAPIER.World({ x: 0, y: -14 * gravityScale, z: 0 });
    this.world.mapNewSoftBodies = () => {}; // after every step the library walks through all bodies and colliders to find new pieces of soft bodies. There are none here, and it took longer than the step itself
    this.world.timestep = STEP;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.probe = new RAPIER.Ball(0.28); this.fat = new RAPIER.Ball(1.7); this.walls = groups(0xffff, G.WORLD);
  }
  box(x, y, z, hx, hy, hz, ry = 0) {
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }).setCollisionGroups(groups(G.WORLD, 0xffff)).setFriction(0.8));
  }
  /** Box turned any way. q: quaternion. */
  slab(x, y, z, hx, hy, hz, q) { return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setCollisionGroups(groups(G.WORLD, 0xffff)).setFriction(0.8)); }
  /** Exact surface of a one-off shape: ships, cave roofs. */
  tri(points, index) { return this.world.createCollider(RAPIER.ColliderDesc.trimesh(points, index).setCollisionGroups(groups(G.WORLD, 0xffff)).setFriction(0.8)); }
  /** Solid box that the game moves along by itself: boats, trains. */
  mover(hx, hy, hz, group = G.WORLD) { const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0)); this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups(groups(group, 0xffff)), b); return b; }
  /** Land. Rays, shots and cars use the height field; characters read the exact height in move(). */
  terrain(T) {
    this.height = (x, z) => T.at(x, z); this.land = (x, z) => T.raw(x, z); const k = T.streets ? 0.14 : 0, n = 180, half = 900, H = new Float32Array((n + 1) * (n + 1)); // 10 m cells are enough for rays
    if (T.flatInside) { this.world.createCollider(RAPIER.ColliderDesc.cuboid(half, 2, half).setTranslation(0, -2 - k, 0).setCollisionGroups(groups(G.GROUND, 0xffff)).setFriction(0.8)); }
    const m = T.flatInside ? 180 : 360, F = T.flatInside ? H : new Float32Array((m + 1) * (m + 1));
    for (let c = 0; c <= m; c++) for (let r = 0; r <= m; r++) F[c * (m + 1) + r] = T.raw((c / m) * 2 * half - half, (r / m) * 2 * half - half) - (T.flatInside ? 0.05 + k : Math.max(Math.abs((c / m) * 2 - 1), Math.abs((r / m) * 2 - 1)) * half < 530 ? k : 0);
    this.world.createCollider(RAPIER.ColliderDesc.heightfield(m, m, F, { x: 2 * half, y: 1, z: 2 * half }).setCollisionGroups(groups(G.GROUND, 0xffff)).setFriction(0.8));
  }
  /** Pavement: level ground between streets that lie a little lower. */
  slabTop(x0, z0, x1, z1) { this.world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 0.3, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, -0.3, (z0 + z1) / 2).setCollisionGroups(groups(G.GROUND, 0xffff)).setFriction(0.8)); }
  /** Convex shape from loose points (scanned rocks, floating islands). */
  hull(points) { const d = RAPIER.ColliderDesc.convexHull(points); return d && this.world.createCollider(d.setCollisionGroups(groups(G.WORLD, 0xffff))); }
  cylinder(x, y, z, hh, r) {
    return this.world.createCollider(RAPIER.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z).setCollisionGroups(groups(G.WORLD, 0xffff)));
  }
  /** Small round things (bins, poles, trunks) are only solid near the player: thousands of them would slow every tick. */
  post(x, y, z, hh, r) { const k = `${Math.floor(x / 24)},${Math.floor(z / 24)}`; let l = this.posts.get(k); if (!l) this.posts.set(k, (l = [])); l.push([x, y, z, hh, r]); }
  /** Takes a broken post away for good. */
  unpost(x, z) { const k = `${Math.floor(x / 24)},${Math.floor(z / 24)}`, l = this.posts.get(k), i = l ? l.findIndex((a) => Math.abs(a[0] - x) < 0.01 && Math.abs(a[2] - z) < 0.01) : -1; if (i < 0) return null; const [a] = l.splice(i, 1), L = this.live.get(k); if (L) this.world.removeCollider(L.splice(i, 1)[0], false); return a; }
  /** And puts it back when the street has been repaired. */
  repost(a) { const k = `${Math.floor(a[0] / 24)},${Math.floor(a[2] / 24)}`; let l = this.posts.get(k); if (!l) this.posts.set(k, (l = [])); l.push(a); this.live.get(k)?.push(this.cylinder(...a)); }
  solidNear(x, z) {
    const cx = Math.floor(x / 24), cz = Math.floor(z / 24); if (this.pc === cx * 1000 + cz) return; this.pc = cx * 1000 + cz; const keep = new Set();
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = `${cx + i},${cz + j}`, l = this.posts.get(k); if (!l) continue; keep.add(k); if (!this.live.has(k)) this.live.set(k, l.map((a) => this.cylinder(...a))); } for (const [k, l] of this.live) if (!keep.has(k)) { for (const c of l) this.world.removeCollider(c, false); this.live.delete(k); }
  }
  /** Low round platform with a walkable sloped rim. */
  dais(top, bottom, h) {
    const p = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(c * top, h, s * top, c * bottom, -0.2, s * bottom); }
    return this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(p)).setCollisionGroups(groups(G.WORLD, 0xffff)));
  }
  ball(x, y, z, r) {
    return this.world.createCollider(RAPIER.ColliderDesc.ball(r).setTranslation(x, y, z).setCollisionGroups(groups(G.WORLD, 0xffff)));
  }
  dynamicBox(x, y, z, yaw, hx, hy, hz, mass) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setLinearDamping(0.25).setAngularDamping(0.6).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(mass).setFriction(0.75).setRestitution(0.1)
      .setCollisionGroups(groups(G.PROP, SOLID | G.PLAYER | G.PROP | G.RUBBLE)), b);
    return b;
  }
  /** Kinematic capsule moved by a swept character controller, so it cannot tunnel at any speed. */
  character(x, y, z, radius, halfHeight, group, filter, { pushMass = 0 } = {}) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight, radius).setCollisionGroups(groups(group, 0xffff)), body);
    const kcc = this.world.createCharacterController(0.02);
    kcc.setSlideEnabled(true);
    kcc.setMaxSlopeClimbAngle(0.9); kcc.setMinSlopeSlideAngle(0.75);
    if (pushMass) { kcc.setApplyImpulsesToDynamicBodies(true); kcc.setCharacterMass(pushMass); }
    const g = groups(0xffff, filter);
    const out = { x: 0, y: 0, z: 0 }, want = { x: 0, y: 0, z: 0 }, foot = radius + halfHeight + 0.02, sole = new RAPIER.Ball(radius - 0.01), LIFT = 0.07, SNAP = 0.35;
    return {
      body, collider, kcc, foot,
      move: (pos, d, grounded) => {
        const x0 = pos.x, y0 = pos.y, z0 = pos.z; let onGround = false, hits = 0;
        const sweep = (x, y, z) => { want.x = x; want.y = y; want.z = z; kcc.computeColliderMovement(collider, want, undefined, g); const m = kcc.computedMovement(); pos.x += m.x; pos.y += m.y; pos.z += m.z; hits += kcc.numComputedCollisions(); };
        // Cliffs: keep only the part of the step that runs along the slope.
        const len = Math.hypot(d.x, d.z);
        const ahead = this.land(x0 + d.x, z0 + d.z); if (len > 1e-6 && ahead > y0 - foot + 0.01 && ahead - this.land(x0, z0) > len * 1.35) { // land below the feet (under a bridge) is no obstacle
          let gx = this.land(x0 + 0.6, z0) - this.land(x0 - 0.6, z0), gz = this.land(x0, z0 + 0.6) - this.land(x0, z0 - 0.6); const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl; const k = Math.max(0, d.x * gx + d.z * gz);
          if (grounded || y0 - foot - this.height(x0, z0) < 0.5) d = { x: d.x - gx * k, y: d.y, z: d.z - gz * k };
        }
        if (grounded) {
          // Walk = lift, sweep sideways, set the feet on the exact surface. Dragging a capsule
          // along a floor it touches loses precision: it sinks and snags.
          pos.y += LIFT; body.setTranslation(pos, true); this.world.propagateModifiedBodyPositionsToColliders();
          sweep(d.x, 0, d.z); pos.y = y0 + LIFT;
          const reach = halfHeight + LIFT + SNAP, h = this.world.castShape(pos, Q_ID, DOWN, sole, 0, reach, true, undefined, groups(0xffff, G.WORLD));
          const top = Math.max(h ? pos.y - (h.time_of_impact ?? h.timeOfImpact) - radius + 0.01 : -Infinity, this.height(pos.x, pos.z)); // the land itself is exact
          if (y0 - foot - top < SNAP) { pos.y = top + foot; onGround = true; } else pos.y = y0;
        } else {
          sweep(d.x, Math.max(d.y, -Math.max(0, y0 - foot - this.height(x0, z0)) - len * 1.4), d.z); onGround = kcc.computedGrounded();
          const land = this.height(pos.x, pos.z) + foot; if (pos.y < land + 0.004) { pos.y = land; if (d.y <= 0) onGround = true; hits++; }
        }
        out.x = pos.x - x0; out.y = pos.y - y0; out.z = pos.z - z0;
        body.setNextKinematicTranslation(pos);
        return { m: out, grounded: onGround, hits };
      },
      teleport: (pos) => {
        body.setTranslation(pos, true); body.setNextKinematicTranslation(pos);
        this.world.propagateModifiedBodyPositionsToColliders();
      },
      remove: () => { this.world.removeCharacterController(kcc); this.world.removeRigidBody(body); },
    };
  }
  /** Distance to the first solid world hit along dir (unit), or max. */
  cast(o, d, max, filter = SOLID) {
    this.ray.origin = o; this.ray.dir = d;
    const h = this.world.castRay(this.ray, max, true, undefined, groups(0xffff, filter));
    return h ? h.timeOfImpact ?? h.toi : max;
  }
  castNormal(o, d, max) {
    this.ray.origin = o; this.ray.dir = d;
    const h = this.world.castRayAndGetNormal(this.ray, max, true, undefined, groups(0xffff, SOLID));
    return h && { t: h.timeOfImpact ?? h.toi, n: h.normal };
  }
  castBall(o, d, max, ball = this.probe) {
    const h = this.world.castShape(o, Q_ID, d, ball, 0, max, true, undefined, groups(0xffff, SOLID));
    return h ? h.time_of_impact ?? h.timeOfImpact ?? h.toi : max;
  }
  clear(a, b) { // line of sight between two points
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1;
    return this.cast(a, { x: dx / l, y: dy / l, z: dz / l }, l) >= l - 0.01;
  }
  step() { this.world.step(); }
}
