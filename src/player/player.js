import * as THREE from 'three';
import { HULL, TRAITS, PLAYER as T, CITY, STEP } from '../config.js';
import { G } from '../core/physics.js';
import { Suit } from './suit.js';
import { clamp, ease, lerp, angDiff } from '../core/util.js';

const UP = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mat = new THREE.Matrix4(), qt = new THREE.Quaternion(), qr = new THREE.Quaternion(), eu = new THREE.Euler();

/** Movement runs only inside the fixed 60 Hz step; render() interpolates between the last two states. */
export class Player {
  constructor(game) {
    this.g = game; this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.rpos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.suit = new Suit(game.save.skin); game.scene.add(this.suit.root);
    this.suit.onStep = (r) => game.sound.play('step', 0.5 + r * 0.5);
    this.yaw = 0; this.pitch = 0; this.facing = Math.PI; this.aim = new THREE.Vector3(); this.aimDir = new THREE.Vector3(0, 0, -1);
    this.camDist = 5; this.camPos = new THREE.Vector3(); this.shake = 0; this.fov = 62; this.lag = new THREE.Vector3(); this.roll = 0; this.side = 0.6;
    this.aimHold = [0, 0]; this.orient = new THREE.Quaternion();
  }
  stats() {
    const u = this.g.save.up;
    return { hp: HULL.base + u.armor * HULL.perLevel, energy: 100 + u.reactor * 15, regen: 17 + u.reactor * 3.2, fly: 1 + u.thrusters * 0.07 };
  }
  /** Called whenever a world is (re)built. */
  spawn(x = 0, z = 24) {
    this.st = this.stats(); this.hp = this.st.hp; this.energy = this.st.energy;
    this.pos.set(x, this.g.physics.height(x, z) + T.radius + T.halfHeight + 0.05, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = 0; this.pitch = -0.05; this.facing = Math.PI;
    this.char = this.g.physics.character(this.pos.x, this.pos.y, this.pos.z, T.radius, T.halfHeight, G.PLAYER, G.WORLD | G.PROP, { pushMass: 90 });
    this.mode = 'ground'; this.grounded = true; this.coyote = 0; this.buffer = 0; this.landT = 0; this.landHard = 0; this.dead = 0; this.hurtT = 9; this.slam = false; this.dash = null; this.evade = null; this.evadeT = 0; this.tapT = {}; this.strikeT = 0; this.bank = 0; this.thrust = 0; this.invuln = 1; this.vis = 0; this.chill = 0; this.dragged = false; this.back = false;
  }
  forward(out) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }
  /** Where the camera looks. Holding Z looks behind while the suit keeps flying forward. */
  view(out) { this.forward(out); return this.back ? out.negate() : out; }
  look(dx, dy) {
    const s = 0.0021 * this.g.save.opt.sens; this.yaw -= dx * s; this.pitch = clamp(this.pitch - dy * s * (this.g.save.opt.invert ? -1 : 1), -1.45, 1.45);
  }
  get feet() { return this.pos.y - (T.radius + T.halfHeight + 0.02); }
  get altitude() { return this.feet - this.g.physics.height(this.pos.x, this.pos.z); }

  step(dt) {
    const i = this.g.input, v = this.vel; this.prev.copy(this.pos);
    const grav = T.gravity * this.g.world.def.gravity;
    this.hurtT += dt; this.invuln = Math.max(0, this.invuln - dt); this.landT = Math.max(0, this.landT - dt); this.strikeT = Math.max(0, this.strikeT - dt * 3.2);
    if (this.dead > 0) { v.x *= 0.94; v.z *= 0.94; v.y -= grav * dt; this.thrust = 0; this.mode = 'air'; this.travel(dt); this.dead -= dt; if (this.dead <= 0) this.g.respawn(); return; }
    this.energy = Math.min(this.st.energy, this.energy + this.st.regen * dt);
    if (this.hurtT > HULL.healDelay) this.hp = Math.min(this.st.hp, this.hp + this.st.hp * HULL.healRate * dt);

    // --- intent -------------------------------------------------------
    const ix = i.axis('KeyA', 'KeyD'), iz = i.axis('KeyS', 'KeyW'), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wish = a.set(ix * cy - iz * sy, 0, -ix * sy - iz * cy); if (wish.lengthSq() > 1) wish.normalize();
    this.back = i.down('KeyZ'); this.chill = Math.max(0, this.chill - dt); const cold = this.chill > 0 ? 0.58 : 1;
    const shift = i.down('ShiftLeft') || i.down('ShiftRight'), up = i.down('Space'), down = i.down('KeyC');
    this.coyote = this.grounded ? T.coyote : this.coyote - dt;
    this.buffer = i.hit('Space') ? T.buffer : this.buffer - dt;
    if (i.hit('KeyF')) this.toggleFlight();
    this.tryDodge(dt, wish, ix, iz, sy, cy);
    if (this.buffer > 0) {
      if (this.coyote > 0 && (this.mode === 'ground' || this.mode === 'air')) { v.y = T.jump; this.mode = 'air'; this.grounded = false; this.coyote = this.buffer = 0; this.cut = true; }
      else if (this.mode === 'air' && !this.slam) { this.buffer = 0; this.ignite(); }
    }
    if (shift && this.mode === 'hover' && (iz > 0 || up) ) { this.mode = 'boost'; this.g.sound.play('ignite'); this.g.fx.ring(this.pos, 3.2, this.suit.glowHex, this.forward(b)); }
    if (this.mode === 'boost' && !(shift && (iz > 0 || up))) this.mode = 'hover';

    // --- velocity -----------------------------------------------------
    let thrust = 0;
    if (this.dash) { // strike lunge: exact velocity toward the target
      this.dash.t -= dt; const to = b.copy(this.dash.e.center).sub(this.pos), d = to.length();
      if (d < this.dash.e.radius + 1.7 || this.dash.t <= 0) { this.g.abilities.land(this.dash.e, d); v.multiplyScalar(0.12); this.dash = null; }
      else v.copy(to.multiplyScalar(55 / d));
      thrust = 1;
    } else if (this.evade) {
      this.evade.t -= dt; v.copy(this.evade.d).multiplyScalar(this.evade.sp); if (this.mode === 'ground') v.y = -2; thrust = 1;
      if (this.evade.t <= 0) { v.multiplyScalar(this.mode === 'boost' ? 0.9 : 0.34); this.evade = null; }
    } else if (this.slam) { v.set(v.x * 0.9, -T.maxFall, v.z * 0.9); thrust = 0.2; }
    else if (this.mode === 'ground') {
      const sp = (shift ? T.sprint : T.run) * cold, moving = wish.lengthSq() > 0, k = ease(moving ? T.groundAccel : T.groundFriction, dt);
      v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; v.y = -2;
    } else if (this.mode === 'air') {
      if (this.cut && !up && v.y > 0) { v.y *= T.jumpCut; this.cut = false; }
      const k = ease(T.airAccel, dt), sp = Math.max(shift ? T.sprint : T.run, Math.hypot(v.x, v.z) * 0.98);
      if (wish.lengthSq() > 0) { v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; }
      v.y = Math.max(v.y - grav * (v.y < 0 ? 1.15 : 1) * dt, -T.maxFall);
    } else if (this.mode === 'hover') {
      const sp = T.hover * this.st.fly * cold, k = ease(T.hoverAccel, dt), vy = ((up ? 1 : 0) - (down ? 1 : 0)) * T.climb;
      v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; v.y += (vy - v.y) * k;
      thrust = 0.42 + (up ? 0.35 : 0) - (down ? 0.2 : 0) + wish.length() * 0.15;
    } else { // boost: steer the velocity vector toward the view, then adjust speed along it
      const dir = this.forward(b); if (iz <= 0) dir.set(0, 1, 0);
      dir.addScaledVector(c.set(cy, 0, -sy), ix * 0.45); if (up && iz > 0) dir.y += 0.4; if (down) dir.y -= 0.4; dir.normalize();
      const s0 = v.length(), sp = lerp(s0, T.boost * this.st.fly * (cold < 1 ? 0.72 : 1), ease(T.boostAccel, dt));
      if (s0 > 1) { c.copy(v).multiplyScalar(1 / s0).lerp(dir, ease(T.boostTurn, dt)); if (c.lengthSq() < 0.01) c.copy(dir); c.normalize(); } else c.copy(dir);
      v.copy(c.multiplyScalar(sp)); thrust = 1;
    }
    this.thrust = thrust;
    // soft world edge and ceiling
    const r = Math.hypot(this.pos.x, this.pos.z), over = r - CITY.LIMIT;
    if (over > 0) { const k = over * 0.6; v.x -= (this.pos.x / r) * k; v.z -= (this.pos.z / r) * k; this.g.hud.edge(); }
    if (this.pos.y > CITY.CEILING && v.y > 0) v.y *= 0.8;
    this.travel(dt);

    // --- facing -------------------------------------------------------
    const aiming = this.aimHold[0] > 0 || this.aimHold[1] > 0 || this.beam, hs = Math.hypot(v.x, v.z);
    const want = aiming || this.mode === 'hover' || this.mode === 'boost' ? this.yaw + Math.PI : hs > 0.6 ? Math.atan2(v.x, v.z) : this.facing;
    const dy = angDiff(this.facing, want); this.facing += dy * ease(aiming ? 24 : 13, dt);
    this.aimHold[0] = Math.max(0, this.aimHold[0] - dt); this.aimHold[1] = Math.max(0, this.aimHold[1] - dt);
  }

  /** Short burst sideways. Attacks that land during it miss, and a close call slows time. */
  tryDodge(dt, wish, ix, iz, sy, cy) {
    const i = this.g.input; this.evadeT = Math.max(0, this.evadeT - dt); let go = i.hit('KeyX');
    for (const k of ['KeyA', 'KeyD', 'KeyS']) { this.tapT[k] = Math.max(0, (this.tapT[k] ?? 0) - dt); if (i.hit(k)) { if (this.tapT[k] > 0) go = true; this.tapT[k] = 0.24; } }
    if (!go || this.evadeT > 0 || this.dash || this.slam || !this.g.abilities.spend(10)) return;
    const d = new THREE.Vector3(); if (wish.lengthSq() > 0.01) d.copy(wish).normalize(); else d.set(sy, 0, cy); if (this.mode === 'boost') { this.forward(c); d.set(cy * ix, 0, -sy * ix).multiplyScalar(0.8).add(c).normalize(); }
    this.evade = { t: 0.2, d, sp: this.mode === 'boost' ? Math.max(this.vel.length(), 70) : this.mode === 'ground' ? 34 : 44, saved: false }; this.evadeT = 0.55; this.g.goals.bump('dodge'); this.g.sound.play('dodge'); if (this.g.shots.breakLock(15)) this.saved();
    this.g.fx.ring(this.pos, 2.4, this.suit.glowHex, d, 0.3); this.g.fx.sparks(this.pos, 16, this.suit.glowHex, 6); if (this.altitude < 2) this.g.fx.dust(this.pos, 10);
  }
  toggleFlight() {
    if (this.mode === 'hover' || this.mode === 'boost') { this.mode = 'air'; this.cut = false; }
    else { if (this.grounded) this.vel.y = 13; this.ignite(); }
  }
  ignite() { this.mode = 'hover'; this.grounded = false; this.slam = false; this.vel.y = Math.max(this.vel.y, 5); this.g.sound.play('ignite'); if (this.altitude < 4) this.g.fx.dust(this.pos, 14); }

  /** Swept move plus collision response. */
  travel(dt) {
    const v = this.vel, d = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    // large monsters are solid: slide around them rather than through
    for (const e of this.g.enemies.list) if (e.solid && !e.dead) {
      const dx = this.pos.x + d.x - e.pos.x, dz = this.pos.z + d.z - e.pos.z, l = Math.hypot(dx, dz), min = e.solid + T.radius;
      if (l < min && this.pos.y < e.pos.y + e.height && this.pos.y > e.pos.y - 1) { const k = Math.min(min - l, 0.4) / (l || 1); d.x += dx * k; d.z += dz * k; }
    }
    const before = v.length(), wasAir = !this.grounded, vy = v.y;
    const res = this.char.move(this.pos, d, this.mode === 'ground');
    if (res.hits > 0) {
      const nx = res.m.x / dt, ny = res.m.y / dt, nz = res.m.z / dt;
      // Keep only the part of the velocity the world allowed; never gain speed from a contact.
      if (Math.abs(nx) < Math.abs(v.x)) v.x = nx; if (Math.abs(nz) < Math.abs(v.z)) v.z = nz; if (Math.abs(ny) < Math.abs(v.y)) v.y = ny;
      const lost = before - v.length();
      if (lost > 28 && this.mode === 'boost') { this.shake = Math.max(this.shake, 0.5); this.g.sound.play('punch', 0.7); this.g.fx.sparks(this.pos, 14, 0xffc070); }
    }
    const canLand = this.mode === 'air' || this.slam || this.mode === 'ground' || (this.mode === 'hover' && vy < -1);
    if (res.grounded && canLand && vy <= 0.01) {
      if (wasAir) this.onLand(-vy); this.grounded = true; if (!this.dead) this.mode = 'ground';
    } else if (this.mode === 'ground' && !res.grounded) { this.mode = 'air'; this.grounded = false; this.cut = false; v.y = 0; }
    else if (!res.grounded || this.mode !== 'ground') this.grounded = false;
  }
  onLand(speed) {
    if (this.slam) { this.slam = false; this.g.abilities.slamHit(); this.landT = 0.45; this.landHard = 1; return; }
    if (speed > 12) { this.landT = 0.45; this.landHard = clamp((speed - 8) / 28, 0.25, 1); this.g.fx.dust(this.pos, 8 + speed * 0.5); this.g.sound.play(speed > 30 ? 'slam' : 'punch', clamp(speed / 60, 0.2, 0.7)); if (speed > 30) { this.shake = Math.max(this.shake, 0.35); this.g.world.blast(this.pos, 7, 4); } }
  }
  /** A dodge at the last moment: time slows, energy and Overdrive come back. */
  saved() { if (!this.evade || this.evade.saved) return; this.evade.saved = true; this.g.goals.bump('perfect'); this.g.abilities.charge = Math.min(1, this.g.abilities.charge + 0.12); this.energy = Math.min(this.st.energy, this.energy + 25); this.g.slow(0.35); this.g.sound.play('perfect'); this.g.hud.toast('Perfect dodge', true); }
  /** The side effect of a blast in this world. */
  afflict() { const id = TRAITS[this.g.world.id].id; if (id === 'volt') { this.energy = Math.max(0, this.energy - 22); this.g.hud.toast('Energy drained'); this.g.fx.sparks(this.pos, 24, 0x39f0d8, 10); } else if (id === 'frost') { this.chill = 1.7; this.g.hud.toast('Suit frozen'); this.g.fx.sparks(this.pos, 24, 0xbfe8ff, 7); } }
  damage(n, from, knock = 0) {
    if (this.dead > 0) return false;
    if (this.evade || this.evadeT > 0.27) { this.saved(); return false; }
    if (this.invuln > 0 || this.dash) return false;
    if (this.g.abilities.shield > 0) { this.g.fx.px.hitT = 1; this.g.sound.play('block'); return false; }
    this.g.abilities.breakCombo();
    if (this.g.abilities.overdrive > 0) n *= 0.5;
    this.hp -= n; this.hurtT = 0; this.shake = Math.max(this.shake, clamp(n / 700, 0.12, 0.8)); this.g.sound.play('hurt'); this.g.hud.hurt(from, n);
    if (knock) { b.copy(this.pos).sub(from).setY(0).normalize(); this.vel.addScaledVector(b, knock); this.vel.y += knock * 0.45; if (this.mode === 'ground') { this.mode = 'air'; this.grounded = false; this.cut = false; } }
    if (this.hp <= 0) { this.hp = 0; this.dead = 2.6; this.beam = false; this.slam = false; this.evade = null; this.g.onDeath(); }
    return true;
  }

  // ---------------------------------------------------------------- render
  render(dt, alpha, cam) {
    const p = this.rpos.lerpVectors(this.prev, this.pos, alpha), v = this.vel, root = this.suit.root;
    const yaw = this.facing, spd = v.length(), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    // Bank from sideways acceleration demand (view direction vs velocity).
    const fwd = this.forward(a), lat = spd > 5 ? clamp((fwd.x * rx + fwd.z * rz) - (v.x * rx + v.z * rz) / spd, -1, 1) : 0;
    const side = v.x * rx + v.z * rz; this.bank += (clamp(this.mode === 'boost' ? lat * 2.4 + side / T.boost : 0, -1.1, 1.1) - this.bank) * ease(6, dt);
    if (this.mode === 'boost' && spd > 4) {
      const y = b.copy(v).multiplyScalar(1 / spd), x = c.set(-rx, 0, -rz); x.addScaledVector(y, -x.dot(y)).normalize();
      qt.setFromRotationMatrix(mat.makeBasis(x, y, a.crossVectors(x, y))).multiply(qr.setFromAxisAngle(UP, this.bank));
    } else {
      const f = (v.x * Math.sin(yaw) + v.z * Math.cos(yaw)) / T.hover, l = (v.x * Math.cos(yaw) - v.z * Math.sin(yaw)) / T.hover, h = this.mode === 'hover' ? 1 : 0;
      qt.setFromEuler(eu.set(clamp(f, -1, 1) * 0.42 * h, yaw, -clamp(l, -1, 1) * 0.36 * h, 'YXZ'));
    }
    if (this.dead > 0) qt.multiply(qr.setFromAxisAngle(a.set(1, 0, 0), 1.3));
    this.orient.slerp(qt, ease(this.mode === 'boost' ? 9 : 16, dt)); root.quaternion.copy(this.orient);
    root.position.copy(p); // hips are 0.95 m above the sole, the same as the capsule centre
    this.vis += ((this.aimHold[1] > 0 ? 1 : 0) - this.vis) * ease(20, dt); this.visL = (this.visL ?? 0) + ((this.aimHold[0] > 0 ? 1 : 0) - (this.visL ?? 0)) * ease(20, dt);
    const hs = Math.hypot(v.x, v.z);
    this.suit.update(dt, { mode: this.mode, speed: hs, moveAngle: angDiff(yaw, Math.atan2(v.x, v.z)), thrust: this.thrust, aim: this.aimDir, aimL: this.visL, aimR: this.vis, landT: this.landT, landHard: this.landHard, strikeT: this.strikeT, vy: v.y, beam: this.beam, bank: this.bank });
    root.updateMatrixWorld(true);
    this.camera(dt, cam, p, spd);
  }
  camera(dt, cam, p, spd) {
    const boost = this.mode === 'boost', fly = boost || this.mode === 'hover', turn = this.back && !this.g.showcase ? -1 : 1, f = this.forward(a).multiplyScalar(turn), right = b.set(Math.cos(this.yaw) * turn, 0, -Math.sin(this.yaw) * turn);
    const show = this.g.showcase, dist = show ? 3.5 : boost ? 6 : fly ? 6.4 : 5;
    this.lag.lerp(c.copy(this.vel).multiplyScalar(-0.014), ease(6, dt)); this.side += ((show ? -1.45 : boost ? 0.95 : fly ? 1.7 : 1.05) - this.side) * ease(4, dt);
    const piv = this.piv ??= new THREE.Vector3(); piv.copy(p); piv.y += show ? 0.35 : 0.78 + (boost ? 0.5 : fly ? 0.28 : 0);
    // sweep a small ball to the shoulder, then back, so the camera never enters a wall
    if (this.side < 0) right.negate(); piv.addScaledVector(right, Math.max(0, this.g.physics.castBall(piv, right, Math.abs(this.side)) - 0.04));
    const back = c.copy(f).multiplyScalar(-1), hit = this.g.physics.castBall(piv, back, dist);
    this.camDist = hit < this.camDist ? hit : this.camDist + (hit - this.camDist) * ease(5, dt);
    cam.position.copy(piv).addScaledVector(back, this.camDist);
    const lag = b.copy(this.lag).multiplyScalar(clamp(this.camDist / dist) * 0.8), ll = lag.length(); // sweep the lag offset as well
    if (ll > 1e-3) { lag.multiplyScalar(1 / ll); cam.position.addScaledVector(lag, this.g.physics.castBall(cam.position, lag, ll)); }
    cam.position.y = Math.max(cam.position.y, this.g.physics.height(cam.position.x, cam.position.z) + 0.35);
    // last guard: nothing solid may stand between the head and the camera
    const head = a.copy(p); head.y += 0.6; const see = c.copy(cam.position).sub(head), sl = see.length() || 1; see.multiplyScalar(1 / sl); const open = this.g.physics.cast(head, see, sl);
    if (open < sl) { cam.position.copy(head).addScaledVector(see, Math.max(0, open - 0.15)); this.camDist = Math.min(this.camDist, open); }
    this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.shake * this.shake * this.g.save.opt.shake, t = performance.now() * 0.001;
    cam.rotation.set(this.pitch * turn + Math.sin(t * 61) * s * 0.05, this.yaw + (turn < 0 ? Math.PI : 0) + Math.sin(t * 53 + 1) * s * 0.05, 0, 'YXZ');
    this.roll += ((boost ? -this.bank * 0.16 : 0) - this.roll) * ease(5, dt); cam.rotation.z = this.roll + Math.sin(t * 47) * s * 0.04;
    const fov = show ? 46 : this.g.save.opt.fov + clamp((spd - 14) / 55) * 20; this.fov += (fov - this.fov) * ease(5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); this.suit.root.visible = this.camDist > 1.05; // squeezed against a wall: first person
  }
  /** Where the crosshair points: nearest enemy or wall along the camera ray. */
  updateAim(cam) {
    const d = this.view(a), o = b.copy(cam.position).addScaledVector(d, this.camDist * Math.cos(0.1));
    let max = this.g.physics.cast(o, d, 420); const e = this.g.enemies.ray(o, d, max, 0.55); this.target = null;
    if (e) { max = e.t; this.target = e.enemy; }
    this.aim.copy(o).addScaledVector(d, max); this.aimDir.copy(this.aim).sub(this.pos); this.aimDir.y -= 0.4; this.aimDir.normalize();
  }
}
