import * as THREE from 'three';
import { HULL, TRAITS, SKINS, PLAYER as T, CITY, STEP } from '../config.js';
import { G } from '../core/physics.js';
import { Suit } from './suit.js';
import { Racks } from './racks.js';
import { Spring } from './motion.js';
import { Pilot } from './pilot.js';
import { mood } from '../world/mood.js';
import { clamp, ease, lerp, smooth, angDiff } from '../core/util.js';

/** Stands in for the keyboard while the suit is being worked on. */
const STILL = { axis: () => 0, down: () => false, hit: () => false };
const UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 }, FWD = new THREE.Vector3(0, 0, 1);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q3 = new THREE.Vector3(), q4 = new THREE.Vector3(), mat = new THREE.Matrix4(), qt = new THREE.Quaternion(), qr = new THREE.Quaternion(), q0 = new THREE.Quaternion(), eu = new THREE.Euler();

/** Movement runs only inside the fixed 60 Hz step; render() interpolates between the last two states. */
export class Player {
  constructor(game) {
    this.g = game; this.pilot = new Pilot(this); this.pos = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.rpos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.suit = new Suit(game.save.skin); game.scene.add(this.suit.root); this.racks = new Racks(this.suit);
    this.suit.onStep = (r) => { game.sound.play('step', 0.85 + r * 0.65); if (r > 0.3) this.dip.kick(-0.16 * r); if (r > 0.35 && (game.world.def.land || game.world.def.snow)) game.fx.dust(this.pos, 3); };
    this.yaw = 0; this.pitch = 0; this.facing = Math.PI; this.aim = new THREE.Vector3(); this.aimDir = new THREE.Vector3(0, 0, -1);
    this.camDist = 5; this.camPos = new THREE.Vector3(); this.shake = 0; this.fov = 62; this.lag = new THREE.Vector3(); this.roll = 0; this.side = 0.6;
    this.aimHold = [0, 0]; this.orient = new THREE.Quaternion(); this.dip = new Spring(2.4, 0.5); this.punch = new Spring(1.6, 0.7); this.size = this.might = 1; this.hold = false; this.rig = null; this.rigK = 0; this.sk = 1; this.twirl = 0; this.skid = this.reel = 0; this.reelP = new Spring(1.15, 0.36); this.reelR = new Spring(1.05, 0.36); this.launchT = 0; this.spin = 0; this.fp = false; this.suit.onServo = null;
    this.suit.motion.onServo = (k) => game.sound.play('servo', k); this.under = (x, z, y) => { const P = game.physics, h = P.height(x, z), d = P.cast({ x, y: y + 0.6, z }, DOWN, 1.3, G.WORLD); return d < 1.3 ? Math.max(h, y + 0.6 - d) : h > y - 0.7 ? h : y; };
  }
  stats() {
    const u = this.g.save.up, k = this.perk = SKINS[this.g.save.skin]?.perk ?? {};
    return { hp: Math.round((HULL.base + u.armor * HULL.perLevel) * (k.hull ?? 1)), energy: Math.round((100 + u.reactor * 15) * (k.energy ?? 1)), regen: (17 + u.reactor * 3.2) * (k.energy ?? 1), fly: (1 + u.thrusters * 0.07) * (k.fly ?? 1) * (this.g.skills?.on('vector') ? 1.1 : 1) };
  }
  /** Called whenever a world is (re)built. */
  spawn(x = 0, z = 24) {
    this.st = this.stats(); this.hp = this.st.hp; this.energy = this.st.energy;
    this.pos.set(x, this.g.physics.height(x, z) + T.radius + T.halfHeight + 0.05, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = 0; this.pitch = -0.05; this.facing = Math.PI;
    this.char = this.g.physics.character(this.pos.x, this.pos.y, this.pos.z, T.radius, T.halfHeight, G.PLAYER, G.WORLD | G.PROP | G.CRAFT, { pushMass: 90 });
    this.mode = 'ground'; this.grounded = true; this.coyote = 0; this.buffer = 0; this.landT = 0; this.landHard = 0; this.dead = 0; this.hurtT = 9; this.slam = false; this.dash = null; this.evade = null; this.evadeT = 0; this.tapT = {}; this.strikeT = 0; this.bank = 0; this.thrust = 0; this.invuln = 1; this.vis = 0; this.chill = 0; this.dragged = false; this.back = false; this.launchT = 0; this.spin = this.twirl = this.skid = this.reel = 0; this.biting = false; this.reelP.reset(); this.reelR.reset(); this.suit.motion.reset(); this.suit.land = 0; this.throttle = 0; this.braking = 0; this.tumble = null; this.catchT = 0; this.pilot.reset(); this.g.lock?.reset();
  }
  forward(out) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }
  /** Where the camera looks. Holding Z looks behind while the suit keeps flying forward. */
  view(out) { this.forward(out); return this.back ? out.negate() : out; }
  look(dx, dy) {
    this.pilot.touched();    const s = 0.0021 * this.g.save.opt.sens; this.yaw -= dx * s; this.pitch = clamp(this.pitch - dy * s * (this.g.save.opt.invert ? -1 : 1), -1.45, 1.45);
  }
  get feet() { return this.pos.y - (T.radius + T.halfHeight + 0.02); }
  get altitude() { return this.feet - this.g.physics.height(this.pos.x, this.pos.z); }

  step(dt) {
    const v = this.vel; this.prev.copy(this.pos);
    const grav = T.gravity * this.g.world.def.gravity;
    this.hurtT += dt; this.invuln = Math.max(0, this.invuln - dt); this.landT = Math.max(0, this.landT - dt); this.launchT = Math.max(0, this.launchT - dt); this.strikeT = Math.max(0, this.strikeT - dt * 3.2);
    if (this.dead > 0) { this.tumble = null; v.x *= 0.94; v.z *= 0.94; v.y -= grav * dt; this.thrust = 0; this.mode = 'air'; this.travel(dt); this.dead -= dt; if (this.dead <= 0) this.g.respawn(); return; }
    this.energy = Math.min(this.st.energy, this.energy + this.st.regen * (this.g.modes.rule('storm') ? 1.8 : 1) * dt);
    if (this.hurtT > HULL.healDelay) this.hp = Math.min(this.st.hp, this.hp + this.st.hp * HULL.healRate * (this.g.calls?.trust() > 1 ? 2 : 1) * dt);

    // --- intent -------------------------------------------------------
    const i = this.hold || this.tumble ? STILL : this.g.input, big = this.size > 1, ix = i.axis('KeyA', 'KeyD'), fwd = i.axis('KeyS', 'KeyW'), iz = (this.stood &&= fwd < 0 || i.down('KeyS')) ? Math.max(0, fwd) : fwd /* the brake stops him; he only flies backwards when S is pressed again */, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wish = a.set(ix * cy - iz * sy, 0, -ix * sy - iz * cy); if (wish.lengthSq() > 1) wish.normalize();
    this.back = i.down('KeyZ'); this.chill = Math.max(0, this.chill - dt); const cold = (this.chill > 0 ? 0.58 : 1) * (big ? 0.78 : 1);
    const shift = i.down('ShiftLeft') || i.down('ShiftRight'), up = i.down('Space'), down = i.down('KeyC');
    this.coyote = this.grounded ? T.coyote : this.coyote - dt;
    this.buffer = i.hit('Space') ? T.buffer : this.buffer - dt;
    if (i.hit('KeyF')) this.toggleFlight(); if (i.hit('KeyH')) this.inside(!this.fp); if (i.hit('KeyJ')) this.visor();
    this.tryDodge(dt, wish, ix, iz, sy, cy);
    if (this.buffer > 0) {
      if (this.coyote > 0 && (this.mode === 'ground' || this.mode === 'air')) { v.y = T.jump; this.mode = 'air'; this.grounded = false; this.coyote = this.buffer = 0; this.cut = true; }
      else if (this.mode === 'air' && !this.slam) { this.buffer = 0; this.ignite(); }
    }
    if (shift && this.mode === 'hover' && (iz > 0 || up)) this.burst(v);
    if (this.mode !== 'boost') this.drift = 0; this.fly(dt, shift, i.down('KeyS') && !(this.drift > 0), v); // S brakes even with W still held

    // --- velocity -----------------------------------------------------
    let thrust = 0;
    if (this.ram) { this.g.sign.runs(this, dt); thrust = 1; } // Bastion goes straight through
    else if (this.dash) { // strike lunge: exact velocity toward the target
      this.dash.t -= dt; const to = b.copy(this.dash.e.center).sub(this.pos), d = to.length();
      if (d < this.dash.e.radius + 1.7 || this.dash.t <= 0) { this.g.abilities.land(this.dash.e, d); v.multiplyScalar(0.12); this.dash = null; }
      else v.copy(to.multiplyScalar(55 / d));
      thrust = 1;
    } else if (this.g.abilities.arsenal.cut || this.hold) { const k = Math.exp(-7 * dt); v.x *= k; v.z *= k; if (this.mode === 'ground') v.y = -2; else if (this.mode === 'air') v.y = Math.max(v.y - grav * dt, -T.maxFall); else v.y *= k; thrust = this.mode === 'hover' ? 0.5 : 0;
    } else if (this.g.abilities.melee.active) { this.g.abilities.melee.drive(this, dt); thrust = this.mode === 'ground' ? 0 : 0.5;
    } else if (this.evade) {
      this.evade.t -= dt; v.copy(this.evade.d).multiplyScalar(this.evade.sp); if (this.mode === 'ground') v.y = -2; thrust = this.mode === 'ground' ? 0 : 1;
      if (this.evade.t <= 0) { v.multiplyScalar(this.mode === 'boost' ? 0.9 : 0.34); this.evade = null; }
    } else if (this.slam) { v.set(v.x * 0.9, -T.maxFall, v.z * 0.9); thrust = 0.2; }
    else if (this.mode === 'ground') {
      const moving = wish.lengthSq() > 0, busy = this.aimHold[0] > 0 || this.aimHold[1] > 0 || this.g.enemies.list.length > 0; this.pace = moving ? Math.min(2, (this.pace ?? 0) + dt) : 0; // sets off at a walk, then breaks into a jog
      const sp = (shift ? T.sprint : busy ? T.run : lerp(T.walk, T.run, smooth((this.pace - 1.1) / 0.8))) * cold, k = ease((moving ? T.groundAccel : T.groundFriction) * (big ? 0.5 : 1), dt);
      // Fast feet have weight: they must bite and slide before the body can stop, turn round, or run off a landing.
      const hs = Math.hypot(v.x, v.z), along = moving && hs > 0.1 ? (wish.x * v.x + wish.z * v.z) / (hs * wish.length()) : 1, over = !moving || along < -0.35 || hs > sp + 3; if (!this.biting && over && hs > 7.5) { this.biting = true; this.pivot = moving && along < -0.35 ? Math.sign(angDiff(Math.atan2(v.x, v.z), Math.atan2(wish.x, wish.z))) || 1 : 0; this.g.sound.play('skid', clamp(hs / 26, 0.3, 1)); } else if (!over || hs < (moving ? 2 : 1)) this.biting = false;
      if (this.biting) { let n = Math.max(0, hs - Math.max(30, hs * 2.2) * (big ? 0.7 : 1) * dt); if (moving && along >= -0.35) n = Math.max(n, sp); const q = n / hs; v.x *= q; v.z *= q; if (moving && along > -0.35) { v.x += (wish.x * n - v.x) * ease(2.2, dt); v.z += (wish.z * n - v.z) * ease(2.2, dt); } this.scrape(hs, dt); }
      else { let ax = (wish.x * sp - v.x) * k, az = (wish.z * sp - v.z) * k; const m = Math.hypot(ax, az), cap = (moving ? 52 : 60) * (big ? 0.6 : 1) * dt; if (m > cap) { ax *= cap / m; az *= cap / m; } v.x += ax; v.z += az; }
      v.y = -2;
    } else if (this.mode === 'air') {
      if (this.cut && !up && v.y > 0) { v.y *= T.jumpCut; this.cut = false; }
      { const h = Math.hypot(v.x, v.z), free = this.unlit ? 0 : T.sprint, e = h - free; if (e > 0.01) { const q = (free + Math.max(0, e - (T.drag * e + T.dragSq * e * e) * dt)) / h; v.x *= q; v.z *= q; } if (this.unlit && v.y > 0) v.y -= (T.drag * v.y + T.dragSq * v.y * v.y) * dt; } // the air slows him: with the jets switched off all of his speed, after a jump only what is faster than a run
      const k = ease(T.airAccel, dt), sp = Math.max(shift ? T.sprint : T.run, Math.hypot(v.x, v.z) * 0.98);
      if (wish.lengthSq() > 0) { v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; }
      v.y = Math.max(v.y - grav * (v.y < 0 ? 1.15 : 1) * dt, -T.maxFall);
    } else if (this.mode === 'hover') {
      const sp = T.hover * this.st.fly * cold, k = ease(T.hoverAccel * (this.reel > 0.5 ? 0.3 : 1), dt), // a big blow: for a moment the jets cannot hold you
        vy = ((up ? 1 : 0) - (down ? 1 : 0)) * T.climb;
      v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; v.y += (vy - v.y) * k;
      thrust = 0.42 + (up ? 0.35 : 0) - (down ? 0.2 : 0) + wish.length() * 0.15;
    } else if (this.drift > 0) { // turned round: he goes on the way he was going, slower and slower, then hovers or boosts the way he looks
      this.drift -= dt; v.multiplyScalar(Math.exp(-0.75 * dt)); thrust = 0.35; if (this.drift <= 0) { const s = v.length(); this.throttle = 0; v.multiplyScalar(0.55); if (shift && iz > 0) { v.copy(this.forward(b)).multiplyScalar(Math.max(T.cruise, s * 0.55)); this.throttle = 0.25; } else this.mode = 'hover'; }
    } else { // fast flight: steer the velocity toward the view, and bring the speed to where the throttle stands
      const dir = this.forward(b), k = this.throttle; if (iz <= 0 && up && shift) dir.set(0, 1, 0);
      if (!this.g.lock?.orbit(dir, this, ix)) dir.addScaledVector(c.set(cy, 0, -sy), ix * 0.45); if (up && dir.y < 0.99) dir.y += 0.4; if (down) dir.y -= 0.4; dir.normalize();
      const s0 = v.length(), near = this.g.save.opt.clear && !this.rig && this.size === 1 ? this.pilot.clear(dir, s0, dt, down) : (this.pilot.flare = 0), sp = lerp(s0, lerp(T.cruise, this.top, k) * (cold < 1 ? 0.72 : 1) * (1 - 0.32 * near) * (1 - 0.7 * this.pilot.flare), ease(T.boostAccel * (1 + 2 * near + 2.5 * this.pilot.flare), dt)), now = this.stopping ? Math.min(sp, Math.max(0, s0 - T.brake * this.braking * (big ? 0.6 : 1) * dt)) : sp; if (this.stopping) this.throttle = Math.min(k, clamp((now - T.cruise) / (this.top - T.cruise)));
      if (s0 > 1) { c.copy(v).multiplyScalar(1 / s0).lerp(dir, ease(T.boostTurn * lerp(1.4, 1, k) * (this.g.skills.on('vector') ? 1.25 : 1) * (1 + 2.6 * near), dt)); if (c.lengthSq() < 0.01) c.copy(dir); c.normalize(); const was = q3.copy(v).multiplyScalar(1 / s0), bend = was.angleTo(c), most = dt * lerp(4.4, 7.6, near); if (bend > most) { q4.crossVectors(was, c).normalize(); c.copy(was).applyAxisAngle(q4, most); } } else c.copy(dir); // even a swerve is a curve
      v.copy(c.multiplyScalar(now)); thrust = lerp(0.62, 1, k) * (1 - 0.7 * this.braking);
    }
    this.thrust = thrust; if (this.mode !== 'air') this.unlit = false; if (this.mode !== 'ground') this.biting = false; this.skid += ((this.biting ? 1 : 0) - this.skid) * ease(this.biting ? 20 : 9, dt); this.reel = Math.max(0, this.reel - dt);
    // soft world edge and ceiling
    const r = Math.hypot(this.pos.x, this.pos.z), over = r - CITY.LIMIT;
    if (over > 0) { const k = over * 0.6; v.x -= (this.pos.x / r) * k; v.z -= (this.pos.z / r) * k; this.g.hud.edge(); }
    if (this.pos.y > CITY.CEILING && v.y > 0) v.y *= 0.8;
    if (!this.ram) { this.travel(dt); this.shave(dt); }
    if (this.tumble) { const U = this.tumble; U.t += dt; if (this.grounded) { this.tumble = null; this.suit.act = null; this.suit.play('roll', { speed: 1.3, from: 0.12, full: true }); this.landT = 0; } else if (U.t >= U.d) { this.tumble = null; if (this.altitude > 1.5) this.ignite(); } }
    if (this.hp < this.st.hp * 0.35 && (this.sparkT = (this.sparkT ?? 0) - dt) <= 0) { this.sparkT = 0.25 + Math.random() * 1.1; const n = ['armL', 'chest', 'shinR', 'torso', 'foreR', 'thighL'][Math.floor(Math.random() * 6)]; this.suit.joints[n].getWorldPosition(b); this.g.fx.sparks(b, 9, 0xffc070, 5, 0.08); this.g.sound.play('spark', 0.45); }

    // --- facing -------------------------------------------------------
    const aiming = this.aimHold[0] > 0 || this.aimHold[1] > 0 || this.beam, hs = Math.hypot(v.x, v.z);
    const M = this.g.abilities.melee, foe = M.active && M.e && !M.e.dead ? M.e : null; const turn = this.g.abilities.arsenal.turn, want = turn || this.g.abilities.arsenal.cut ? this.facing : this.catchT > 0 ? this.catchYaw : this.rollT > 0 && this.mode === 'ground' ? this.facing : foe ? Math.atan2(foe.center.x - this.pos.x, foe.center.z - this.pos.z) : M.active ? this.facing : aiming || this.mode === 'hover' || this.mode === 'boost' ? this.yaw + Math.PI : hs > 0.6 ? Math.atan2(v.x, v.z) + (this.biting ? this.pivot * 1.35 * clamp(1.25 - hs / 11) : 0) : this.facing;
    const dy = angDiff(this.facing, want); this.facing += dy * ease((foe ? 30 : aiming ? 24 : 13) * (big ? 0.6 : 1), dt) + turn * dt;
    this.aimHold[0] = Math.max(0, this.aimHold[0] - dt); this.aimHold[1] = Math.max(0, this.aimHold[1] - dt);
  }

  /** The fastest he can fly: the thrusters bought so far, the suit and its skills. */
  get top() { return T.boost * this.st.fly * (this.sonic > 0 ? 2 : 1); }
  /** From hovering into fast flight. It starts gently; holding the key builds the speed. */
  burst(v) {
    this.mode = 'boost'; this.throttle = clamp((v.length() - T.cruise) / (this.top - T.cruise), 0.04, 1); this.stage = Math.floor(this.throttle * 3); this.punch.kick(16); this.g.sound.play('boost'); this.g.fx.ring(this.pos, 3.2, this.suit.glowHex, this.forward(b));
    if (this.g.skills.on('sonic') && this.g.world.time - (this.sonicT ?? -9) > 2.5) { this.sonicT = this.g.world.time; this.g.fx.ring(this.pos, 11, 0xffffff, this.forward(b), 0.45); this.g.sound.play('slam', 0.5); for (const e of this.g.enemies.within(this.pos, 10)) { this.g.abilities.hit(e, 80, e.center, 'strike'); this.g.enemies.shove(e, c.copy(e.center).sub(this.pos).normalize(), 22); if (!e.boss) this.g.enemies.stun(e, 0.7); } }
  }
  /** The throttle: Shift builds speed, and without a key it stays. S is the air brake: it works on the speed itself, at once, and the throttle follows. Below the slowest cruise he hovers again. */
  fly(dt, shift, back, v) {
    this.catchT = Math.max(0, this.catchT - dt); this.rollT = Math.max(0, (this.rollT ?? 0) - dt); const on = this.mode === 'boost', slow = on && back; if (on && !this.flying) this.throttle = Math.max(this.throttle, clamp((v.length() - T.cruise) / (this.top - T.cruise))); this.flying = on; /* thrown into fast flight by something else: go on at that speed */ this.braking += ((slow ? 1 : 0) - this.braking) * ease(slow ? 16 : 6, dt); this.stopping = slow; if (!on) return;
    if (slow) { if (this.braking > 0.5 && !this.hissed) { this.hissed = true; this.g.sound.play('brake', 0.35 + 0.5 * this.throttle); this.punch.kick(-14 * this.throttle); } if (v.length() <= T.cruise) { this.throttle = 0; this.stopping = false; this.mode = 'hover'; this.stood = true; } } else { this.hissed = false; if (shift) this.throttle = Math.min(1, this.throttle + dt * T.spool * (1.3 - 0.55 * this.throttle)); }
    if (shift && this.throttle > 0.4) this.g.tip('gas', 'You keep this speed', `Let go of ${this.g.input.label('ShiftLeft')} whenever you like. ${this.g.input.label('KeyS')} slows you down`);
    const n = Math.floor(this.throttle * 3 + 1e-6); if (n > this.stage && shift) { this.punch.kick(n === 3 ? 34 : 12); this.g.sound.play('stage', 1, null, 0.5 + n * 0.16); this.g.fx.ring(this.pos, n === 3 ? 7 : 3, n === 3 ? 0xffffff : this.suit.glowHex, this.forward(b), n === 3 ? 0.45 : 0.3); this.g.input.rumble(0.2 * n, 120); if (n === 3) this.shake = Math.max(this.shake, 0.25); } this.stage = n;
  }
  /** Straight into something solid. Slowly: hands and a foot go to the wall, and nothing is lost. Fast: it cracks, he bounces off and tumbles until the jets catch him. It never kills by itself. */
  impact(dx, dy, dz, bx, by, bz) {
    const { g } = this, l = Math.hypot(dx, dy, dz) || 1, h = g.physics.castNormal(this.pos, { x: dx / l, y: dy / l, z: dz / l }, 2.6), n = h ? h.n : { x: -dx / l, y: -dy / l, z: -dz / l }, floor = n.y > 0.6, v = this.vel, k = -(bx * n.x + by * n.y + bz * n.z), hover = this.mode === 'hover' ? 3 : 0;
    if (g.save.opt.clear && this.mode === 'boost' && floor && this.pilot.down > 0) { this.mode = 'ground'; this.grounded = true; this.throttle = 0; v.set(bx * 0.3, 0, bz * 0.3); this.onLand(Math.min(24, k * 0.8)); return; } // he meant to land here
    if (g.save.opt.clear && this.mode === 'boost') { // the pilot could not get him clear in time: he runs along the wall instead of into it
      const into = v.x * n.x + v.y * n.y + v.z * n.z, s = Math.hypot(bx, by, bz) * 0.82; v.set(bx + n.x * k, by + n.y * k + (floor ? 0 : 4), bz + n.z * k); if (v.lengthSq() < 9) v.set(n.x * 4, 14, n.z * 4); v.normalize().multiplyScalar(Math.max(14, Math.min(s, 40))).addScaledVector(n, 5 + Math.max(0, -into)); if ((this.brushT ?? -9) < g.world.time - 0.35) { this.brushT = g.world.time; g.sound.play('thud', 0.6, b); g.fx.sparks(b, 14, 0xffc070, 9); g.fx.dust(b, 7); this.shake = Math.max(this.shake, 0.16); g.input.rumble(0.3, 90); } return;
    }
    if (k < T.bump + hover) return; const q = clamp((k - T.crash) / (T.boost * 0.92 - T.crash)); b.set(this.pos.x + (dx / l) * (h?.t ?? 0.5), this.pos.y + (dy / l) * (h?.t ?? 0.5), this.pos.z + (dz / l) * (h?.t ?? 0.5));
    if (k < T.crash + hover) {
      if (floor) { if (this.mode === 'boost') { this.mode = 'ground'; this.grounded = true; this.onLand(k * 0.7); } return; }
      if (this.catchT > 0) return; this.catchT = 0.5; if (n.y < -0.6) return; this.catchYaw = Math.atan2(-n.x, -n.z); if (this.mode === 'boost') { this.mode = 'hover'; this.throttle = 0; } v.set(v.x * 0.3 + n.x * 2.4, v.y * 0.3, v.z * 0.3 + n.z * 2.4); if (!this.suit.clip && !this.g.abilities.melee.active) this.suit.act = { name: 'catch', t: 0, d: 0.62 }; g.sound.play('thud', 0.35 + k * 0.03, b); g.fx.dust(b, 6 + k * 0.5); this.shake = Math.max(this.shake, 0.12); g.input.rumble(0.35, 90); return;
    }
    this.crash(k, dx, dy, dz); const safe = g.abilities.shield > 0, C = b.clone(); if (safe) { g.fx.px.hitT = 1; g.sound.play('block'); }
    else { const cost = Math.min(this.st.hp * T.crashMax * Math.max(0.12, q), Math.max(0, this.hp - this.st.hp * 0.02)); this.hp -= cost; this.hurtT = -1.5; /* the suit needs a moment longer than after a shot */ g.abilities.breakCombo(); g.sound.play('hurt'); g.hud.hurt(C, cost); this.suit.scar(c.set(-n.x, -n.y, -n.z), 0.3 + 0.5 * q); if (this.hp < this.st.hp * 0.3) g.voice.say('low', true); }
    const out = 5 + k * 0.17; v.set((bx + n.x * k) * 0.4 + n.x * out, (by + n.y * k) * 0.4 + n.y * out + (floor ? 3 : 1.5), (bz + n.z * k) * 0.4 + n.z * out);
    this.mode = 'air'; this.grounded = false; this.cut = false; this.throttle = 0; this.evade = null; this.beam = false; this.reel = 0; const d = lerp(0.6, 1.15, q); this.tumble = { t: 0, d, turns: q > 0.55 ? 2 : 1, side: Math.sign(Math.random() - 0.5) * 0.5 }; if (this.size === 1) this.suit.act = { name: 'limp', t: 0, d: d * 1.15 };
  }
  /** S twice in fast flight: he turns round in the air and drifts on backwards, face to face with whoever was behind him. */
  flip() { this.tapT.KeyS = 0; this.drift = 1.1; this.yaw += Math.PI; this.pitch *= -1; this.stopping = false; this.braking = 0; this.twirl = 0; this.pilot.reset(); this.g.lock?.drop(true); this.g.blendFrom(0.28); this.g.sound.play('whoosh', 1); this.g.sound.play('brake', 0.6); this.g.fx.ring(this.pos, 4, this.suit.glowHex, this.vel, 0.3); this.g.goals.bump('flips'); if (this.g.shots.breakLock(20)) this.saved(); }
  /** Short burst sideways. Attacks that land during it miss, and a close call slows time. */
  tryDodge(dt, wish, ix, iz, sy, cy) {
    const i = this.g.input; this.evadeT = Math.max(0, this.evadeT - dt); let go = i.hit('KeyX');
    for (const k of ['KeyA', 'KeyD', 'KeyS']) { this.tapT[k] = Math.max(0, (this.tapT[k] ?? 0) - dt); if (i.hit(k)) { if (this.tapT[k] > 0) { if (k === 'KeyS' && this.mode === 'boost' && this.size === 1 && !this.rig) return this.flip(); go = true; } this.tapT[k] = 0.24; } }
    if (!go || this.hold || this.g.abilities.arsenal.cut || this.evadeT > 0 || this.dash || this.slam || !this.g.abilities.spend(10 * (this.perk.dodge ?? 1) * (this.g.skills.on('slip') ? 0.5 : 1))) return;
    const d = new THREE.Vector3(); if (wish.lengthSq() > 0.01) d.copy(wish).normalize(); else d.set(sy, 0, cy); if (this.mode === 'boost') { this.forward(c); d.set(cy * ix, 0, -sy * ix).multiplyScalar(0.8).add(c).normalize(); }
    this.evade = { t: 0.2, d, sp: this.mode === 'boost' ? Math.max(this.vel.length() + 8, 42) : this.mode === 'ground' ? 34 : 44, saved: false }; this.evadeT = this.g.skills.on('slip') ? 0.36 : 0.55; if (this.mode !== 'ground') this.spin = (ix < 0 ? -1 : 1) * Math.PI * 2; else if (this.size === 1 && !this.beam) { this.suit.play('roll', { speed: 2.1, from: 0.14, to: 0.86, full: true, fade: 0.05 }); this.facing = Math.atan2(d.x, d.z); this.rollT = 0.5; } this.g.goals.bump('dodge'); this.g.sound.play('dodge'); if (this.g.shots.hunters.length) this.g.abilities.arsenal.flare(true); if (this.g.shots.breakLock(15)) this.saved();
    this.g.fx.ring(this.pos, 2.4, this.suit.glowHex, d, 0.3); this.g.fx.sparks(this.pos, 16, this.suit.glowHex, 6); if (this.altitude < 2) this.g.fx.dust(this.pos, 10);
  }
  /** Boots dragging over the ground: sparks on stone, dirt in the wild. */
  scrape(hs, dt) {
    if ((this.scrapeT = (this.scrapeT ?? 0) - dt) > 0 || hs < 3) return; this.scrapeT = 0.045; const { g } = this, n = (this.scrapeN = !this.scrapeN) ? 'footL' : 'footR'; this.suit.joints[n].getWorldPosition(b); b.y = this.feet + 0.06; const wild = !!(g.world.def.land || g.world.def.snow), k = clamp(hs / 24, 0.25, 1); if (wild) g.fx.dust(b, 4 + 8 * k); else if (Math.random() < 0.55) g.fx.puffs.emit(b, this.vel.x * 0.15, 0.4, this.vel.z * 0.15, { size: 0.12, to: 0.5 + 0.5 * k, life: 0.7 + 0.5 * k, a: 0.2, color: [0.6, 0.59, 0.57], hot: 0, lift: 0.3 }); if (!wild) for (let j = 0; j < 7 * k * g.fx.scale; j++) g.fx.streak.emit(b, this.vel.x * lerp(0.2, 0.75, Math.random()) + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 2.6, this.vel.z * lerp(0.2, 0.75, Math.random()) + (Math.random() - 0.5) * 3, 1, 0.62, 0.25, 0.16 + Math.random() * 0.25, 0.016, 12); this.shake = Math.max(this.shake, 0.1 * k);
  }
  /** Thrown into something solid: the wall shows it, and so does the pilot. */
  crash(lost, dx, dy, dz) {
    const { g } = this, l = Math.hypot(dx, dy, dz) || 1, h = g.physics.castNormal(this.pos, { x: dx / l, y: dy / l, z: dz / l }, 2.4); this.reel = 0; if (!h) return; b.set(this.pos.x + (dx / l) * h.t, this.pos.y + (dy / l) * h.t, this.pos.z + (dz / l) * h.t).addScaledVector(h.n, 0.03);
    const k = clamp(lost / 26, 0.35, 1); g.fx.decals.add(b, h.n.x, h.n.y, h.n.z, 1.1 + 1.6 * k, g.fx.black, 90, 2); g.fx.debris.burst(b, c.copy(h.n), Math.ceil(9 * k * g.fx.scale), 5 + 4 * k, 0.13, 'stone', 0x9a9186, 1); g.fx.dust(b, 10 + 16 * k); g.sound.play('smash', 0.55 * k + 0.2, b); g.sound.play('punch', 0.7); this.shake = Math.max(this.shake, 0.3 + 0.45 * k); this.dip.kick(-2 * k); g.input.rumble(0.5 + 0.5 * k, 200); const s = Math.sin(this.facing), q = Math.cos(this.facing); this.suit.motion.hit(-(h.n.x * s + h.n.z * q) * 0.9 * k, -(h.n.x * q - h.n.z * s) * 0.9 * k, 1.1); this.vel.addScaledVector(h.n, 3 + 3 * k);
  }
  /** Skimming a wall at speed: louder air, a little Overdrive, and a count of how many in a row. */
  shave(dt) {
    { const h = this.mode === 'boost' && this.vel.length() > 34 ? this.g.world.skim?.(this.pos) : null, on = h !== null && h !== undefined && h < 3; this.skimT = on ? (this.skimT ?? 0) + dt : 0; if (on) { this.g.abilities.charge = Math.min(1, this.g.abilities.charge + 0.035 * dt); this.energy = Math.min(this.st.energy, this.energy + 12 * dt); if (this.skimT > 1.2 && this.skimT - dt <= 1.2) { this.g.goals.bump('skims'); this.g.hud.toast('Over the water', true); this.g.sound.play('near'); } } }
    this.shaveT = Math.max(0, (this.shaveT ?? 0) - dt); if (this.mode !== 'boost' || this.vel.length() < 42) { this.nearK = 0; return; }
    if ((this.shaveN = ((this.shaveN ?? 0) + 1) % 4)) return; const P = this.g.physics, r = { x: Math.cos(this.yaw), y: 0, z: -Math.sin(this.yaw) }, l = P.cast(this.pos, r, 9), m = P.cast(this.pos, { x: -r.x, y: 0, z: -r.z }, 9), d = Math.min(l, m, P.cast(this.pos, DOWN, 9)); this.nearK = lerp(this.nearK ?? 0, clamp((9 - d) / 7), 0.4);
    if (d < 3.4 && this.shaveT <= 0) { this.shaves = this.g.world.time - (this.shaveAt ?? -9) < 6 ? this.shaves + 1 : 1; this.shaveAt = this.g.world.time; this.shaveT = 1.5; this.g.goals.bump('shave'); this.g.abilities.charge = Math.min(1, this.g.abilities.charge + (this.g.skills.on('skim') ? 0.06 : 0.02)); this.g.sound.play('near'); this.punch.kick(14); this.g.input.rumble(0.35, 90); if (this.shaves > 1) this.g.hud.toast(`Close shave x${this.shaves}`, true); }
  }
  toggleFlight() {
    if (this.mode === 'hover' || this.mode === 'boost') { this.mode = 'air'; this.cut = false; this.unlit = true; }
    else { if (this.grounded) this.vel.y = 13; this.ignite(); }
  }
  ignite() { if (this.altitude < 4) { this.launchT = 0.6; this.dip.kick(-1.6); this.punch.kick(18); this.shake = Math.max(this.shake, 0.22); this.g.fx.ring(this.pos, 3.4, this.suit.glowHex, UP, 0.4); this.g.world.blast(this.pos, 5, 3); } this.mode = 'hover'; this.grounded = false; this.slam = false; this.vel.y = Math.max(this.vel.y, 5); this.g.sound.play(this.launchT > 0 ? 'liftoff' : 'ignite'); if (this.altitude < 4) this.g.fx.dust(this.pos, 22); }

  /** Swept move plus collision response. */
  travel(dt) {
    const v = this.vel, d = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    // large monsters are solid: slide around them rather than through
    for (const e of this.g.enemies.list) if (e.solid && !e.dead) {
      const dx = this.pos.x + d.x - e.pos.x, dz = this.pos.z + d.z - e.pos.z, l = Math.hypot(dx, dz), min = e.solid + T.radius;
      if (l < min && this.pos.y < e.pos.y + e.height && this.pos.y > e.pos.y - 1) { const k = Math.min(min - l, 0.4) / (l || 1); d.x += dx * k; d.z += dz * k; }
    }
    const before = v.length(), bx = v.x, bz = v.z, wasAir = !this.grounded, vy = v.y;
    const y0 = this.pos.y, res = this.char.move(this.pos, d, this.mode === 'ground'), up = this.pos.y - y0; if (this.mode === 'ground' && res.grounded && Math.abs(up) > 0.055 + Math.hypot(v.x, v.z) * dt * 0.35) this.rise = clamp((this.rise ?? 0) - up, -0.4, 0.4); // a kerb or a step: the body follows smoothly
    if (res.hits > 0) {
      const nx = res.m.x / dt, ny = res.m.y / dt, nz = res.m.z / dt;
      // Keep only the part of the velocity the world allowed; never gain speed from a contact.
      if (Math.abs(nx) < Math.abs(v.x)) v.x = nx; if (Math.abs(nz) < Math.abs(v.z)) v.z = nz; if (Math.abs(ny) < Math.abs(v.y)) v.y = ny;
      const lost = before - v.length(), thrown = this.reel > 0; if (thrown) { const h = Math.hypot(bx - v.x, bz - v.z); if (h > 7) this.crash(h * 1.4, bx - v.x, 0, bz - v.z); }
      const into = Math.hypot(bx - v.x, vy - v.y, bz - v.z); if (into > 1.2 && before > T.bump && (this.mode === 'boost' || this.mode === 'hover') && !thrown && !this.evade && !this.dash && !this.hold && !this.rig && this.size === 1 && !(this.dead > 0)) this.impact(bx - v.x, vy - v.y, bz - v.z, bx, vy, bz);
    }
    const canLand = this.mode === 'air' || this.slam || this.mode === 'ground' || (this.mode === 'hover' && vy < -1);
    if (res.grounded && canLand && vy <= 0.01) {
      if (wasAir) this.onLand(-vy); this.grounded = true; if (!this.dead) this.mode = 'ground';
    } else if (this.mode === 'ground' && !res.grounded) { this.mode = 'air'; this.grounded = false; this.cut = false; v.y = 0; }
    else if (!res.grounded || this.mode !== 'ground') this.grounded = false;
  }
  onLand(speed) {
    this.dip.kick(-clamp(speed * 0.09, 0, 4.2)); if (this.size > 1 && speed > 7 && !this.slam) { b.copy(this.pos).setY(this.feet + 0.3); this.g.fx.crack(b, 3 + speed * 0.06); this.g.fx.wave(b, 5); this.g.world.blast(b, 6, 6); this.g.sound.play('slam', 0.7, b); this.shake = Math.max(this.shake, 0.5); this.landT = 0.45; this.landHard = clamp(speed / 30, 0.3, 1); }
    this.visit = (this.visit ?? 0) + 1; if (this.slam) { this.slam = false; this.g.abilities.slamHit(); this.landT = 0.45; this.landHard = 1; return; }
    if (speed > 4 && speed <= 12) this.g.sound.play('land', clamp(speed / 12, 0.4, 1)); if (speed > 12 || Math.hypot(this.vel.x, this.vel.z) > 15) { this.landT = 0.45; this.landHard = clamp((speed - 8) / 28, Math.hypot(this.vel.x, this.vel.z) > 15 ? 0.7 : 0.25, 1); this.g.fx.dust(this.pos, 8 + speed * 0.5); this.g.sound.play(speed > 30 ? 'slam' : 'punch', clamp(speed / 60, 0.2, 0.7)); if (speed > 30) { this.shake = Math.max(this.shake, 0.35); this.g.world.blast(this.pos, 7, 4); } }
  }
  /** A dodge at the last moment: time slows, energy and Overdrive come back. */
  saved() { if (!this.evade || this.evade.saved) return; this.evade.saved = true; this.g.goals.bump('perfect'); this.g.abilities.charge = Math.min(1, this.g.abilities.charge + 0.12); this.energy = Math.min(this.st.energy, this.energy + 25); this.g.slow(0.35); this.g.sound.play('perfect'); this.g.hud.toast('Perfect dodge', true); }
  /** The side effect of a blast in this world. */
  afflict() { const id = TRAITS[this.g.world.id].id; if (id === 'volt') { this.energy = Math.max(0, this.energy - 22); this.g.hud.toast('Energy drained'); this.g.fx.sparks(this.pos, 24, 0x39f0d8, 10); } else if (id === 'frost') { this.chill = 1.7; this.g.hud.toast('Suit frozen'); this.g.fx.sparks(this.pos, 24, 0xbfe8ff, 7); } }
  damage(n, from, knock = 0) {
    if (this.dead > 0) return false;
    if (this.evade || this.evadeT > (this.g.skills.on('slip') ? 0.12 : 0.27)) { this.saved(); return false; }
    if (this.invuln > 0 || this.dash) return false;
    if (this.g.abilities.shield > 0) { this.g.fx.px.hitT = 1; this.g.sound.play('block'); return false; }
    this.g.abilities.breakCombo();
    if (this.g.modes.rule('glass')) n *= 2; if (this.g.modes.rule('quick')) n *= 1.5; if (this.g.abilities.overdrive > 0) n *= 0.5; if (this.g.abilities.melee.active) { n *= this.g.abilities.melee.b.fin ? 0 : this.g.skills.on('bulwark') ? 0.25 : 0.6; knock = 0; }
    const C = this.g.abilities.arsenal.colossus; if (C.full) { C.soak(n); knock *= 0.15; } else this.hp -= n; this.hurtT = 0; this.shake = Math.max(this.shake, clamp(n / 700, 0.12, 0.8)); this.g.sound.play('hurt'); this.g.hud.hurt(from, n); { const dx = from.x - this.pos.x, dz = from.z - this.pos.z, l = Math.hypot(dx, dz) || 1, s = Math.sin(this.facing), c = Math.cos(this.facing); this.suit.scar(b.set(dx, clamp(from.y - this.pos.y, -l, l) * 0.6, dz), clamp(n / 900, 0.25, 0.8)); this.suit.motion.hit((dx * s + dz * c) / l, (dx * c - dz * s) / l, clamp(n / 420, 0.25, 1.3)); }
    this.g.input.rumble(clamp(n / 500, 0.2, 1), 160); if (C.full) return true; if (this.hp > 0 && this.hp < this.st.hp * 0.3) this.g.voice.say(this.hp < this.st.hp * 0.12 ? 'crit' : 'low', true);
    { // the whole body goes with the blow
      b.copy(this.pos).sub(from).setY(0); if (b.lengthSq() < 1e-4) this.forward(b).setY(0).negate(); b.normalize(); const k = clamp(n / 900 + knock / 26, 0, 1.25), s = Math.sin(this.facing), q = Math.cos(this.facing), f = b.x * s + b.z * q, l = b.x * q - b.z * s; if (this.mode !== 'ground' || knock > 6) { this.reelP.kick(f * 9 * k); this.reelR.kick(-l * 9 * k); if (!knock) this.vel.addScaledVector(b, 6 * k); } if (knock > 10) this.reel = 0.9; if (k > 0.4 && !this.g.abilities.melee.active && !this.suit.act && this.size === 1) this.suit.play(Math.random() < 0.5 ? 'hitc' : 'hith', { upper: true, speed: 0.9 }); }
    if (knock) { b.copy(this.pos).sub(from).setY(0).normalize(); this.vel.addScaledVector(b, knock); this.vel.y += knock * 0.45; if (this.mode === 'ground') { this.mode = 'air'; this.grounded = false; this.cut = false; } }
    if (this.hp <= 0) { this.hp = 0; this.dead = 2.6; this.beam = false; this.slam = false; this.evade = null; this.g.onDeath(); }
    return true;
  }

  // ---------------------------------------------------------------- render
  render(dt, alpha, cam) {
    this.assemble(dt);
    const p = this.rpos.lerpVectors(this.prev, this.pos, alpha), v = this.vel, root = this.suit.root; if (this.rise) { this.rise *= 1 - ease(this.mode === 'ground' ? 13 : 30, dt); if (Math.abs(this.rise) < 0.002) this.rise = 0; p.y += this.rise; }
    const yaw = this.facing, spd = v.length(), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    // Bank from sideways acceleration demand (view direction vs velocity).
    const fwd = this.forward(a), lat = spd > 5 ? clamp((fwd.x * rx + fwd.z * rz) - (v.x * rx + v.z * rz) / spd, -1, 1) : 0;
    this.flat = (this.flat ?? 0) + ((this.mode === 'boost' ? smooth((spd - 15) / 24) * (1 - 0.8 * this.braking) : 0) - (this.flat ?? 0)) * ease(5, dt);
    const side = v.x * rx + v.z * rz; this.bank += (clamp(this.mode === 'boost' ? lat * 2.4 + side / T.boost : 0, -1.1, 1.1) - this.bank) * ease(6, dt);
    if (this.mode === 'boost' && spd > 4) {
      const y = b.copy(v).multiplyScalar(1 / spd), x = c.set(-rx, 0, -rz); x.addScaledVector(y, -x.dot(y)).normalize();
      qt.setFromRotationMatrix(mat.makeBasis(x, y, a.crossVectors(x, y))).multiply(qr.setFromAxisAngle(UP, this.bank * this.flat));
      if (this.flat < 0.995) { q0.setFromEuler(eu.set(0.32, yaw, -this.bank * 0.5, 'YXZ')); qt.slerp(q0, 1 - this.flat); } // slow: still half upright
    } else {
      // a hovering body tilts where it is pushed: with the speed it holds, and harder with the push itself
      const f = (v.x * Math.sin(yaw) + v.z * Math.cos(yaw)) / T.hover, l = (v.x * Math.cos(yaw) - v.z * Math.sin(yaw)) / T.hover, h = this.mode === 'hover' ? 1 : 0, A = this.suit.motion.a;
      qt.setFromEuler(eu.set(clamp(clamp(f, -1, 1) * 0.27 + A.f * 0.009, -0.75, 0.6) * h, yaw, -clamp(clamp(l, -1, 1) * 0.24 + A.l * 0.008, -0.6, 0.6) * h, 'YXZ'));
    }
    if (this.rig?.q) qt.copy(this.rig.q); if (this.dead > 0) qt.multiply(qr.setFromAxisAngle(a.set(1, 0, 0), 1.3));
    this.orient.slerp(qt, this.g.abilities?.arsenal.turn ? 1 : ease(this.mode === 'boost' ? 9 : 16, dt)); root.quaternion.copy(this.orient); if (this.twirl) { root.quaternion.multiply(qr.setFromAxisAngle(UP, this.twirl)); this.twirl *= 1 - ease(8, dt); if (Math.abs(this.twirl) < 0.03) this.twirl = 0; }
    if (this.mode === 'ground' && !this.biting) { this.reelP.v *= 1 - ease(9, dt); this.reelP.x *= 1 - ease(9, dt); this.reelR.v *= 1 - ease(9, dt); this.reelR.x *= 1 - ease(9, dt); } this.reelP.step(0, dt); this.reelR.step(0, dt); if (Math.abs(this.reelP.x) + Math.abs(this.reelR.x) > 0.004) root.quaternion.multiply(qr.setFromEuler(eu.set(this.reelP.x, 0, this.reelR.x, 'XYZ')));
    if (this.tumble) { const U = this.tumble, k = smooth(Math.min(1, (U.t + (alpha - 1) / 60) / U.d)); this.over = [angDiff(0, -Math.PI * 2 * U.turns * k), U.side * Math.sin(k * Math.PI)]; } else if (this.over) { const e = 1 - ease(9, dt); this.over[0] *= e; this.over[1] *= e; if (Math.abs(this.over[0]) + Math.abs(this.over[1]) < 0.01) this.over = null; } // cut short by the ground: the rest is unwound
    if (this.over) root.quaternion.multiply(qr.setFromEuler(eu.set(this.over[0], 0, this.over[1], 'XYZ')));
    if (this.spin) { root.quaternion.multiply(qr.setFromAxisAngle(this.mode === 'boost' ? UP : FWD, this.mode === 'boost' ? -this.spin : this.spin)); this.spin *= 1 - ease(8.5, dt); if (Math.abs(this.spin) < 0.02) this.spin = 0; }
    this.sk += (this.size - this.sk) * ease(4, dt); root.position.copy(p); root.position.y += 0.95 * (this.size - 1); // hips are 0.95 m above the sole, the same as the capsule centre
    this.vis += ((this.aimHold[1] > 0 ? 1 : 0) - this.vis) * ease(this.aimHold[1] > 0 ? 24 : 9, dt); this.visL = (this.visL ?? 0) + ((this.aimHold[0] > 0 ? 1 : 0) - (this.visL ?? 0)) * ease(this.aimHold[0] > 0 ? 24 : 9, dt);
    const hs = Math.hypot(v.x, v.z);
    this.suit.update(dt, { mode: this.mode, speed: this.g.abilities?.melee.active ? 0 : hs / this.size, brawl: !!this.g.abilities?.melee.active, moveAngle: angDiff(yaw, Math.atan2(v.x, v.z)), v, yaw, ...this.gaze(yaw), launchT: this.launchT, evade: !!this.evade, alt: this.mode === 'air' ? this.altitude : 9, hurt: 1 - this.hp / this.st.hp, power: this.g.abilities?.overdrive > 0 ? 1 : 0, sole: p.y - 0.95, ground: this.under, thrust: this.thrust, aim: this.aimDir, aimYaw: angDiff(yaw, Math.atan2(this.aimDir.x, this.aimDir.z)), aimL: this.visL, aimR: this.vis, landT: this.landT, landHard: this.landHard, skid: this.skid, pivot: this.pivot ?? 0, strikeT: this.strikeT, vy: v.y, beam: this.beam, bank: this.bank, throttle: this.throttle, brake: this.braking, flat: this.flat, tumble: !!this.tumble });
    this.racks.step(dt); root.updateMatrixWorld(true); { const fly = this.mode === 'hover' || this.mode === 'boost', al = this.altitude; mood.hero.value.set(p.x, p.y - 0.96, p.z, fly && al < 11 ? clamp(1 - al / 11) * (0.35 + 0.65 * this.thrust) * 1.5 : 0); }
    this.camera(dt, cam, p, spd);
  }
  /** Where the head turns: the crosshair, a monster close by, or the person at the keyboard on the title screen. */
  gaze(yaw) {
    let d = this.aimDir; const g = this.g;
    if (g.showcase) { const m = g.input.ptr ?? [0, 0], c = Math.sin(performance.now() * 0.00042) > -0.55 ? 1 : 0; return { lookYaw: c * clamp(angDiff(yaw, this.yaw + Math.PI + Math.PI) * 0.9 - m[0] * 0.35, -1.1, 1.1), lookPitch: c * -m[1] * 0.25 }; }
    if (!this.target && this.mode === 'ground' && g.enemies.list.length) { let best = 45; for (const e of g.enemies.list) { const l = e.dead ? 99 : e.center.distanceTo(this.pos); if (l < best) { best = l; d = a.copy(e.center).sub(this.pos).normalize(); } } }
    return { lookYaw: angDiff(yaw, Math.atan2(d.x, d.z)), lookPitch: Math.asin(clamp(d.y, -1, 1)) };
  }
  /** The armour flows out of the reactor over the whole body and hardens; the face closes last. d: seconds. */
  suitUp(d = 2.6) { const S = this.suit; this.up = { t: 0, d, n: 0 }; S.build.value = 0; S.visorTo = S.visor = 0; S.act = { name: 'dress', t: 0, d: d * 1.02 }; this.g.sound.play('awake'); }
  assemble(dt) {
    const U = this.up; if (!U) return; const S = this.suit, was = U.t, C = S.core.getWorldPosition(c); U.t += dt; const k = U.t / U.d, e = clamp((k - 0.1) / 0.84), grow = e * (0.62 + 0.38 * e); S.build.value = grow; // first the reactor wakes, then it goes faster and faster
    if (was === 0) this.g.fx.ring(C, 0.7, S.glowHex, this.forward(b).negate(), 0.35);
    if (k > 0.08 && k < 0.95 && Math.floor(U.t / 0.055) !== Math.floor(was / 0.055)) { this.g.sound.play('nano', 0.75, null, grow); const l = grow < 0.3 ? ['chest', 'armL', 'armR'] : grow < 0.6 ? ['foreL', 'foreR', 'torso', 'thighL', 'thighR'] : grow < 0.85 ? ['handL', 'handR', 'shinL', 'shinR'] : ['head']; S.joints[l[U.n++ % l.length]].getWorldPosition(b); b.x += (Math.random() - 0.5) * 0.16; b.y += (Math.random() - 0.3) * 0.25; b.z += (Math.random() - 0.5) * 0.16; if (grow < 0.45) this.g.fx.streak.emit(C, (b.x - C.x) * 3, (b.y - C.y) * 3, (b.z - C.z) * 3, 0.3, 0.42, 0.5, 0.16, 0.003, 0, -1e4); if (U.n % 3 === 0) this.g.fx.sparks(b, 1, 0xffc890, 0.9, 0.02); }
    if (!U.shut && k > 0.95) { U.shut = true; this.g.sound.play('visor'); } if (k >= 1) { S.build.value = 1; this.up = null; this.g.sound.play('power', 0.5); this.g.fx.ring(this.pos, 3, S.glowHex, UP, 0.4); }
  }
  /** Faceplate up or down, by hand. */
  visor(on = !this.suit.visorTo) { this.suit.visorTo = on ? 1 : 0; this.g.sound.play('visor'); }
  /** Helmet view on or off. */
  inside(on) { this.fp = on; this.g.save.opt.helmet = on; this.g.sound.play(on ? 'open' : 'close'); this.g.blendFrom(0.35); }
  eyes(dt, cam, p, spd) {
    const h = this.suit.joints.head.getWorldPosition(b).sub(p), o = this.fpo ??= h.clone(), f = this.forward(a), turn = this.back ? -1 : 1; o.lerp(h, ease(this.mode === 'boost' ? 7 : 13, dt || 1)); c.copy(o).addScaledVector(f, 0.2); c.y += 0.12; const l = c.length(); c.multiplyScalar(1 / l); cam.position.copy(p).addScaledVector(c, this.g.physics.castBall(p, c, l)); cam.position.y = Math.max(cam.position.y, this.g.physics.height(cam.position.x, cam.position.z) + 0.3);
    this.camDist = 0; this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.shake * this.shake * this.g.save.opt.shake, t = performance.now() * 0.001, fly = this.mode === 'boost' || this.mode === 'hover', side = (this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw)) / T.boost;
    this.roll += ((this.mode === 'boost' ? -this.bank * 0.42 : fly ? -side * 0.5 : 0) - this.roll) * ease(5, dt); cam.rotation.set(this.pitch * turn + Math.sin(t * 61) * s * 0.035, this.yaw + (turn < 0 ? Math.PI : 0) + Math.sin(t * 53 + 1) * s * 0.035, this.roll * turn, 'YXZ'); cam.position.y += clamp(this.dip.step(0, dt), -0.3, 0.2) * 0.6;
    this.fov += (this.g.save.opt.fov + 10 + clamp((spd - 14) / 55) * 16 - this.fov) * ease(5, dt); cam.fov = this.fov + clamp(this.punch.step(0, dt), -5, 9); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.suit.root.visible = true;
  }
  camera(dt, cam, p, spd) {
    const inside = this.fp && !this.g.showcase && !(this.dead > 0) && this.g.state !== 'photo'; this.suit.setInside(inside); if (inside) return this.eyes(dt, cam, p, spd); if (this.g.state === 'photo') return this.g.photo_.camera(cam);
    const boost = this.mode === 'boost', fly = boost || this.mode === 'hover', turn = this.back && !this.g.showcase ? -1 : 1, f = this.forward(a).multiplyScalar(turn), right = b.set(Math.cos(this.yaw) * turn, 0, -Math.sin(this.yaw) * turn);
    if (this.rig) this.rig0 = this.rig; this.rigK += ((this.rig ? 1 : 0) - this.rigK) * ease(2.6, dt); // a mission holds something big: further back
    const show = this.g.showcase, zoom = this.zk = (this.zk ?? 0) + ((this.zoom ?? 0) - (this.zk ?? 0)) * ease(this.zoom ? 7 : 3.5, dt), load = this.g.abilities?.melee.load ? 1.5 : 0, dist = (show ? 3.5 : boost ? 6 : fly ? 6.4 : 5) * (1 - 0.42 * zoom) * (1 + (this.sk - 1) * 0.8) + load + this.rigK * (this.rig0?.dist ?? 0);
    this.lag.lerp(c.copy(this.vel).multiplyScalar(-0.014), ease(6, dt)); this.side += ((show ? -1.45 : this.rig?.side ?? (boost ? 0.95 : fly ? 1.7 : 1.05)) - this.side) * ease(4, dt);
    const piv = this.piv ??= new THREE.Vector3(); piv.copy(p); piv.y += show ? 0.35 : this.rigK * (this.rig0?.up ?? 0) + 0.78 + (boost ? 0.5 : fly ? 0.28 : 0) + (this.sk - 1) * 1.7;
    // sweep a small ball to the shoulder, then back, so the camera never enters a wall
    if (this.side < 0) right.negate(); piv.addScaledVector(right, Math.max(0, this.g.physics.castBall(piv, right, Math.abs(this.side) * (1 + (this.sk - 1) * 0.7)) - 0.04));
    const back = c.copy(f).multiplyScalar(-1), hit = this.g.physics.castBall(piv, back, dist);
    this.camDist = hit < this.camDist && !(zoom > 0.02 && hit >= dist - 0.01) ? hit : this.camDist + (hit - this.camDist) * ease(5, dt);
    cam.position.copy(piv).addScaledVector(back, this.camDist);
    const lag = b.copy(this.lag).multiplyScalar(clamp(this.camDist / dist) * 0.8), ll = lag.length(); // sweep the lag offset as well
    if (ll > 1e-3) { lag.multiplyScalar(1 / ll); cam.position.addScaledVector(lag, this.g.physics.castBall(cam.position, lag, ll)); }
    cam.position.y = Math.max(cam.position.y, this.g.physics.height(cam.position.x, cam.position.z) + 0.35);
    // last guard: nothing solid may stand between the head and the camera
    const head = a.copy(p); head.y += 0.6; const see = c.copy(cam.position).sub(head), sl = see.length() || 1; see.multiplyScalar(1 / sl); const open = this.g.physics.cast(head, see, sl);
    if (open < sl) { cam.position.copy(head).addScaledVector(see, Math.max(0, open - 0.15)); this.camDist = Math.min(this.camDist, open); }
    this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.shake * this.shake * this.g.save.opt.shake, t = performance.now() * 0.001;
    cam.rotation.set(this.pitch * turn + Math.sin(t * 61) * s * 0.05, this.yaw + (turn < 0 ? Math.PI : 0) + Math.sin(t * 53 + 1) * s * 0.05, 0, 'YXZ');
    { const y = this.dip.step(0, dt); cam.position.y += clamp(y, -0.4, 0.3) * (show ? 0 : 1); cam.rotation.x += clamp(y, -0.4, 0.4) * 0.05 * this.g.save.opt.shake; const q = fly && !show ? 0.035 * this.g.save.opt.shake : 0; cam.position.y += Math.sin(t * 1.3) * q; cam.position.addScaledVector(right, Math.sin(t * 0.9 + 2) * q); }
    this.roll += ((boost ? -this.bank * 0.16 : 0) - this.roll) * ease(5, dt); cam.rotation.z = this.roll + Math.sin(t * 47) * s * 0.04 - zoom * 0.07;
    const fov = show ? 46 : this.g.save.opt.fov + clamp((spd - 14) / 55) * 20; this.fov += (fov - this.fov) * ease(5, dt); const F = this.fov + clamp(this.punch.step(0, dt), -5, 9) - zoom * 10;
    if (Math.abs(cam.fov - F) > 0.02) { cam.fov = F; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); this.suit.root.visible = this.camDist > 1.05; // squeezed against a wall: first person
  }
  /** Where the crosshair points: nearest enemy or wall along the camera ray. */
  updateAim(cam) {
    const d = this.view(a), o = b.copy(cam.position).addScaledVector(d, this.camDist * Math.cos(0.1));
    let max = this.g.physics.cast(o, d, 420); const e = this.g.enemies.ray(o, d, max, 0.55); this.target = null;
    if (e) { max = e.t; this.target = e.enemy; } const held = this.g.lock?.e; if (held && !this.back && this.g.lock.blind === 0 && d.dot(c.copy(held.center).sub(o).normalize()) > 0.93) { this.target = held; max = Math.max(1, held.center.distanceTo(o)); d.copy(held.center).sub(o).normalize(); } // a held target gets every shot, also when another one crosses the line
    this.aim.copy(o).addScaledVector(d, max); this.aimDir.copy(this.aim).sub(this.pos); this.aimDir.y -= 0.4; this.aimDir.normalize();
  }
}
