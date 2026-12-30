import * as THREE from 'three';
import { ENEMY, CITY, HURT } from '../config.js';
import { G } from '../core/physics.js';
import { glowOf } from './models.js';
import { META, Rigs } from './forms.js';
import { mood } from '../world/mood.js';
import { beasts } from './beasts.js';
import { duel, studies } from './vael.js';
import { react } from './react.js';
import { join } from './packs.js';
import './roster.js';
import { clamp, ease, rand, angDiff, segSphere } from '../core/util.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), c = new THREE.Vector3(), end = new THREE.Vector3();

export class Enemies {
  constructor(game) { this.g = game; this.list = []; this.t = 0; this.rigs = new Rigs(); this.tether = null; this.sky = []; this.bodies = []; }
  /** physicsGone: the whole world is being replaced, so the models go too. */
  clear(physicsGone) { this.sky = []; this.cutTether(); this.g.fx.aimLine.hide(); for (const e of this.list) { if (!e.ended) { e.ended = true; e.meta.end?.(e, this); } if (e.char && !physicsGone) e.char.remove(); this.g.fx.trails.drop(e.tr); this.rigs.give(e.rig); } for (const o of this.bodies) this.rigs.give(o.R); this.bodies.length = 0; this.list.length = 0; if (physicsGone) this.rigs.clear(); }
  spawn(type, x, z, y = 0) {
    const { g } = this, B = META[type]; if (!B.fly) y = this.floor(x, z); else if (B.up) y = Math.max(y, g.physics.height(x, z) + B.up); const base = ENEMY[type], th = g.world.def.threat, lvl = 1 + Math.min(g.save.wins, 40) * 0.025;
    const rig = this.rigs.take(type, g.world.id);
    const hp = Math.round(base.hp * th * lvl), e = {
      type, name: base.name, hp, max: hp, dmg: base.dmg * HURT * (0.75 + th * 0.25) * lvl, speed: base.speed, reward: Math.round(base.reward * th), rig,
      pos: new THREE.Vector3(x, y, z), prev: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), center: new THREE.Vector3(), yaw: rand(6.28), ryaw: 0, radius: B.r, height: rig.height, solid: B.solid ? B.r : 0, fly: !!B.fly, boss: !!B.boss, meta: B, stun: 0, guard: 0, open: 0, stage: 1, broken: 0, tellT: 0, cd3: rand(7, 11),
      cd: rand(1, 2.5), cd2: rand(4, 7), state: 'move', st: 0, spd: 0, grow: 0, vy: 0, hitT: 0, stuck: 0, far: 0, t: rand(9), dead: 0, orbit: rand(6.28), dir: Math.random() < 0.5 ? 1 : -1,
    };
    if (!e.fly) { e.off = B.r + B.hh + 0.02; e.char = g.physics.character(x, y + e.off, z, B.r, B.hh, G.ENEMY, G.WORLD); e.cp = new THREE.Vector3(x, y + e.off, z); }
    if (type === 'leviathan') this.trailBody(e); if (e.solid) e.onStep = () => { const n = g.near(e.pos, type === 'titan' ? 150 : 70); g.sound.play('slam', n * (type === 'titan' ? 0.35 : 0.2), e.pos); g.player.shake = Math.max(g.player.shake, n * (type === 'titan' ? 0.42 : 0.12)); if (type === 'titan' || type === 'brute') g.world.blast(e.pos, e.radius + 2.5, 4); };
    B.begin?.(e, this); this.center(e); g.scene.add(rig.root); rig.root.scale.setScalar(0.01); this.list.push(e); return e;
  }
  /** Height of whatever low surface is underfoot (street or gate platform). */
  floor(x, z) { const over = this.g.world.span?.(x, z); if (over !== undefined) return over; const h = this.g.physics.height(x, z); return h + Math.max(0, 3 - this.g.physics.cast({ x, y: h + 3, z }, { x: 0, y: -1, z: 0 }, 3)); }
  center(e) { e.center.copy(e.pos); e.center.y += e.fly ? 0 : e.meta.mid ?? e.height * 0.62; if (e.type === 'leviathan') this.trailBody(e); }
  get alive() { return this.list.filter((e) => !e.dead && !e.hide); } // hide: there, but no target right now

  // ---- queries used by weapons and the crosshair
  ray(o, d, max, pad = 0) {
    let best = null, near = 1e9; end.copy(o).addScaledVector(d, max); // a weak point wins over the body it is set into
    for (const e of this.list) {
      if (e.dead || e.hide || e.state === 'rise') continue; const s = Math.sin(e.yaw), k = Math.cos(e.yaw);
      if (e.ws) { for (const q of e.ws) { const t = segSphere(o, end, q.p, q.r + pad); if (t < 0) continue; const k2 = t * max - (q.weak ? q.r : 0); if (k2 < near) { near = k2; best = { t: t * max, enemy: e, weak: q.weak }; } } continue; }
      for (const [si, [x, y, z, r]] of e.rig.spheres.entries()) { c.set(e.pos.x + x * k + z * s, e.pos.y + y, e.pos.z - x * s + z * k); const t = segSphere(o, end, c, r + pad); if (t < 0) continue; const weak = e.rig.weak === si, k2 = t * max - (weak ? r : 0); if (k2 < near) { near = k2; best = { t: t * max, enemy: e, weak }; } }
    }
    return best;
  }
  within(p, r) { return this.alive.filter((e) => { if (e.ws) return e.ws.some((q) => q.p.distanceTo(p) < r + q.r); const dy = clamp(p.y, e.pos.y - (e.fly ? 1.5 : 0), e.pos.y + e.height) - p.y; return Math.hypot(e.pos.x - p.x, dy, e.pos.z - p.z) < r + e.radius; }); }
  ranked(p, max) { const f = p.view(new THREE.Vector3()); return this.alive.map((e) => { v.copy(e.center).sub(p.pos); const d = v.length(); return { e, d, a: v.dot(f) / d }; }).filter((x) => x.d < max && x.a > 0.35).sort((a, b) => b.a - b.d * 0.002 - (a.a - a.d * 0.002)).map((x) => x.e); }
  pickTarget(p, i) { const l = this.ranked(p, 260); return l.length ? l[i % Math.min(l.length, 5)] : null; }
  strikeTarget(p, max) { const e = p.target; if (e && !e.dead && e.center.distanceTo(p.pos) < max + e.radius) return e; return this.ranked(p, max + 3)[0]; }

  damage(e, n, at, kind) {
    if (e.dead) return 0; if (e.type === 'vael') n = studies(this.g, e, n); if (e.meta.hurt && !((n = e.meta.hurt(e, n, at, kind, this)) > 0)) return 0; n *= rand(0.92, 1.08); if (e.open > 0) n *= 1.6; if (kind === 'crash') kind = 'crit'; else if (e.guard > 0 && kind !== 'strike') { n *= 0.2; kind = 'guard'; if (this.t - (this.gt ?? -9) > 2.5) { this.gt = this.t; this.g.hud.toast('Shielded. Break the Warden first'); } } if (e.type === 'vael' && e.guard > 0 && kind === 'strike') { e.guard = 0; e.stun = 1.6; e.open = 1.6; this.g.fx.ring(e.center, 5, 0xff5a40); this.g.sound.play('snap', 1, e.center); this.g.hud.toast('Shield broken', true); }
    const step = e.boss && e.stage < 3 && n < e.max ? e.max * (1 - e.stage / 3) : 0; let turnOver = false; if (step && e.hp - n <= step) { n = Math.max(1, e.hp - step); turnOver = true; } if (e.floor && e.hp - n < e.max * e.floor) { n = Math.max(0, e.hp - e.max * e.floor); turnOver = false; } /* the story needs him alive */ const real = Math.min(n, e.hp); e.hp -= n; e.hitT = 1; this.flinch(e, n, at); this.g.hud.number(at, n, kind); this.g.hud.mark(e.hp <= 0, kind === 'crit'); this.g.sound.play('hit', 0.8, at); if (n > 40 && e.hp > 0) this.call(e, 'hurt');
    if (turnOver && e.hp > 0) { this.stageUp(e); this.onStage?.(e); }
    if (e.hp <= 0) this.kill(e); return real;
  }
  add(...a) { const e = this.spawn(...a); this.g.director.join(e); this.g.fx.flash(e.center, e.radius * 2.5, glowOf(this.g.world.id), 0.35); return e; }
  /** Every species has its own voice; big ones carry further. */
  call(e, kind) { this.g.sound.creature(e.type, kind, this.g.near(e.center, e.boss ? 320 : e.solid || e.radius > 1.4 ? 130 : 75), e.center); }
  kill(e) {
    const { g } = this, glow = glowOf(g.world.id); e.hp = 0; e.dead = 1e-4; e.char?.remove(); e.char = null;
    const own = e.meta.die?.(e, this), body = own ? null : this.fall(e); e.body = body; if (!own) g.fx.explode(e.center, e.meta.boom * (body && !e.fly ? 0.55 : 0.8), glow); g.fx.trails.drop(e.tr); e.tr = null; if (e.ws) e.ws.forEach((q, i) => { if (i % 3 === 1) g.fx.explode(q.p, 5, glow); }); g.sound.play('boom', g.near(e.center, 200), e.center); g.world.blast(e.pos, e.radius * 4, body ? 6 : 8); if (e.type !== 'skitter' && e.type !== 'stinger' && !e.meta.small) { g.slow(e.boss ? 0.9 : 0.3); if (e.boss) g.lens.kill(e); } this.call(e, 'die');
    g.director.onKill(e); g.goals.bump('kills'); g.goals.bump(e.type); g.fx.flash(e.center, e.radius * 4, 0xffffff, 0.14); g.fx.ring(e.center, e.radius * 5, glow, undefined, 0.7);
  }
  stun(e, t) { if (e.broken > 0 || e.meta.fixed) return; if (e.meta.stun) return e.meta.stun(e, t, this); e.stun = Math.max(e.stun, t * (e.boss ? 0.35 : 1)); this.g.fx.trails.drop(e.tr); e.tr = null; e.line = 0; if (e.state !== 'leap') { e.state = 'move'; e.wind = 0; e.throwing = false; } }
  shove(e, dir, f) { if (e.meta.fixed) return; if (e.solid) f *= e.boss ? 0.04 : 0.2; if (e.type === 'leviathan') return; e.vel.addScaledVector(dir, f); if (e.type === 'skitter' && Math.abs(f) > 6) { e.vy = 7; e.air = true; } }

  step(dt) {
    this.t += dt; const P = this.g.player; this.rigs.tick(this.g.world.id); this.stepTether(dt); this.stepSky(dt); this.stepBodies(dt);
    for (const e of this.list) {
      e.prev.copy(e.pos); e.pyaw = e.yaw; e.t += dt; e.hitT = Math.max(0, e.hitT - dt * 7); e.guard = Math.max(0, e.guard - dt); e.open = Math.max(0, e.open - dt); e.broken = Math.max(0, e.broken - dt); if (e.rage && e.stun <= 0 && !e.dead) this.enrage(e); if (e.boss && !e.dead && !e.meta.calm) this.skyfall(e, dt); e.tellT = Math.max(0, e.tellT - dt * 1.4);
      if (e.dead) { e.dead += dt; e.meta.dying?.(e, dt, this); continue; } if ((e.say ??= rand(1, 5)) > 0 ? (e.say -= dt) <= 0 : true) { e.say = rand(4, 10); if (!e.held) this.call(e, 'idle'); }
      if (e.held) { this.center(e); continue; } if (e.flung) { this.flying(e, dt); continue; }
      e.grow = Math.min(1, e.grow + dt * 1.1); e.st += dt; e.cd -= dt; e.cd2 -= dt;
      if (e.grow < 1) { e.spd = 0; if (!e.fly) this.ground(e, 0, 0, dt); this.center(e); continue; }
      const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z; e.dist = Math.hypot(dx, dz); e.toYaw = Math.atan2(dx, dz);
      if (e.stun > 0 && e.state !== 'leap') { e.stun -= dt; e.cd = Math.max(e.cd, 0.4); if (Math.random() < 0.13 * this.g.fx.scale) { const r = e.radius * 1.1, a = v.randomDirection().multiplyScalar(r).add(e.center).clone(); this.g.fx.bolt(a, v.randomDirection().multiplyScalar(r).add(e.center), 0x9fd4ff, 0.2); this.g.fx.sparks(a, 3, 0x9fd4ff, 6 + e.radius); } if (e.fly) { e.vel.multiplyScalar(Math.exp(-3 * dt)); e.vel.y -= 9 * dt; const drop = this.g.physics.cast(e.pos, { x: 0, y: -1, z: 0 }, 40) - e.radius; e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt; e.pos.y += Math.max(e.vel.y * dt, -Math.max(0, drop)); } else this.ground(e, 0, 0, dt); this.center(e); continue; }
      e.cd3 -= dt; if (e.state === 'leap') this.leaping(e, dt); else this[e.type === 'titan' ? 'brute' : e.type](e, dt, P);
      this.center(e);
    }
    const gone = this.list.filter((e) => e.dead > (e.meta.wake ?? 0.7)); for (const e of gone) if (!e.ended) { e.ended = true; e.meta.end?.(e, this); } for (const e of gone) if (!e.body) this.rigs.give(e.rig); if (gone.length) this.list = this.list.filter((e) => e.dead <= (e.meta.wake ?? 0.7));
  }
  /** Thrown by the player: it flies until it meets a wall or one of its own. */
  flying(e, dt) {
    const F = e.flung, { g } = this, V = F.v; F.t += dt; V.y -= 16 * g.world.def.gravity * dt; const s = V.length() || 1; w.copy(V).multiplyScalar(1 / s); const wall = g.physics.castNormal(e.center, w, s * dt + e.radius), other = this.list.filter((o) => o !== e && !o.dead && o.grow >= 1 && (o.ws ? o.ws.some((q) => q.p.distanceTo(e.center) < q.r + e.radius + 0.5) : o.center.distanceTo(e.center) < o.radius + e.radius + 0.9)), low = e.center.y < g.physics.height(e.center.x, e.center.z) + e.radius * 0.6;
    e.pos.addScaledVector(V, wall ? Math.max(0, wall.t - e.radius) / s : dt); e.yaw += dt * 9; if (e.cp) { e.cp.copy(e.pos); e.cp.y += e.off; e.char.teleport(e.cp); } this.center(e); if (!wall && !other.length && !low && F.t < 4) return;
    e.flung = null; e.state = 'move'; e.vel.set(0, 0, 0); e.vy = 0; e.air = true; e.stun = 0.8; if (!F.dmg) return; const at = e.center.clone(), n = wall?.n ?? { x: 0, y: 1, z: 0 }; g.fx.impact(at, n, 3.6, glowOf(g.world.id)); g.world.blast(at, 7, 6); g.sound.play('crash', g.near(at, 200), at); g.player.shake = Math.max(g.player.shake, g.near(at, 60) * 0.5);
    for (const o of other) { g.abilities.hit(o, F.dmg, o.center, 'strike'); this.shove(o, w, 14); if (!o.dead && !o.boss) this.stun(o, 1); } if (other.length) g.goals.bump('bowl'); g.abilities.hit(e, F.dmg * 1.2, at, 'strike');
  }
  turn(e, want, rate, dt) { e.yaw += clamp(angDiff(e.yaw, want), -rate * dt, rate * dt); }
  /** Swept capsule walk with gravity, so monsters respect walls and rooftops too. */
  ground(e, vx, vz, dt) {
    const k = ease(6, dt); e.vel.x += (vx - e.vel.x) * k; e.vel.z += (vz - e.vel.z) * k; e.vy = Math.max(e.vy - 30 * this.g.world.def.gravity * dt, -60);
    const r = e.char.move(e.cp, { x: e.vel.x * dt, y: e.vy * dt, z: e.vel.z * dt }, !e.air);
    if (r.grounded && e.vy <= 0) { e.vy = -1; e.air = false; } else if (e.vy < -4) e.air = true;
    e.pos.set(e.cp.x, e.cp.y - e.off, e.cp.z); e.spd = Math.hypot(r.m.x, r.m.z) / dt; return r;
  }
  /** Is there a river or a drop between the two? Then the way round is over a bridge. */
  gap(e, P, d, L) { const f = this.g.world.span; if (!f || e.pos.y < -3 || P.pos.y < -3) return false; for (let t = 5; t < L; t += 5) if (f(e.pos.x + d.x * t, e.pos.z + d.z * t) < e.pos.y - 3) return true; return false; }
  /** Head straight for the player when the way is open; otherwise follow the street grid. */
  steer(e, P, dt) {
    if ((e.navT = (e.navT ?? 0) - dt) <= 0) {
      e.navT = 0.35; v.set(e.pos.x, e.pos.y + Math.min(2.5, e.height * 0.4), e.pos.z); w.set(P.pos.x, v.y, P.pos.z); const L = Math.hypot(w.x - v.x, w.z - v.z), d = u.copy(w).sub(v).normalize();
      const side = e.radius * 0.95, open = [-side, side].every((s) => this.g.physics.cast({ x: v.x + d.z * s, y: v.y, z: v.z - d.x * s }, d, L) >= L - e.radius) && !this.gap(e, P, d, L);
      if (open || this.g.world.wild) e.goal = null;
      else {
        const at = this.g.world.crossing(e.pos.x, e.pos.z), near = Math.hypot(at.x - e.pos.x, at.z - e.pos.z) < 5; let best = at, bd = Infinity;
        if (near) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = this.g.world.crossing(at.x + i * CITY.PITCH, at.z + j * CITY.PITCH); if (n.x === at.x && n.z === at.z) continue; const s = Math.hypot(n.x - P.pos.x, n.z - P.pos.z); if (s < bd) { bd = s; best = n; } }
        const keep = e.goal && Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) > 4; if (!keep) e.goal = best;
      }
    }
    const t = e.goal ?? P.pos; return Math.atan2(t.x - e.pos.x, t.z - e.pos.z);
  }
  /** Jump clear of obstacles when boxed in or left far behind. */
  hunt(e, P, moving, dt) {
    e.stuck = moving && e.spd < e.speed * 0.2 ? e.stuck + dt : Math.max(0, e.stuck - dt * 2); e.far = e.dist > 190 ? e.far + dt : 0;
    if (!moving || !e.spot) { e.spot = e.pos.clone(); e.spotT = 0; } else if ((e.spotT += dt) > 5) { if (e.spot.distanceTo(e.pos) < e.speed * 1.1) e.stuck = 9; e.spot.copy(e.pos); e.spotT = 0; } // walking for five seconds and still in the same place
    if (e.stuck < 1.6 && e.far < 3) return false; e.stuck = e.far = 0;
    const s = e.dist > 120 ? this.g.world.spawnPoint(P.pos, 45, 110) : this.g.world.crossing(P.pos.x, P.pos.z); this.leap(e, s.x + rand(-3, 3), 0, s.z + rand(-3, 3)); return true;
  }
  leap(e, x, y, z) { const d = Math.hypot(x - e.pos.x, z - e.pos.z); e.state = 'leap'; e.st = 0; e.from = e.pos.clone(); e.to = new THREE.Vector3(x, this.floor(x, z), z); e.T = clamp(d / 55, 0.8, 2.4); e.arc = 12 + d * 0.35; e.air = true; e.goal = null; if (e.solid) this.g.sound.play('roar', this.g.near(e.pos, 200) * 0.6, e.pos); }
  leaping(e, dt) {
    const k = Math.min(1, e.st / e.T); e.pos.lerpVectors(e.from, e.to, k); e.pos.y += e.arc * 4 * k * (1 - k); this.turn(e, Math.atan2(e.to.x - e.from.x, e.to.z - e.from.z), 6, dt); e.spd = 0;
    e.cp.copy(e.pos); e.cp.y += e.off; e.char.teleport(e.cp);
    if (k >= 1) { e.state = 'move'; e.air = false; e.vy = 0; e.vel.set(0, 0, 0); if (e.solid) this.shock(e, e.radius * 3.2, e.dmg * 0.6); }
  }
  shock(e, R, dmg) {
    const { g } = this, P = g.player; v.copy(e.pos); v.y += 0.4; g.fx.ring(v, R, glowOf(g.world.id), undefined, 0.6); g.fx.scorch(v, R * 0.8); u.copy(v); u.y += 0.8; g.fx.dust(u, 40); g.fx.sparks(v, 30, glowOf(g.world.id), 14); g.sound.play('slam', g.near(e.pos, 140), e.pos); g.world.blast(e.pos, R, 9); P.shake = Math.max(P.shake, g.near(e.pos, 90) * 0.8);
    if (Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < R && Math.abs(P.feet - e.pos.y) < e.height * 0.45 + 2) P.damage(dmg, e.pos, 15);
  }
  shoot(e, from, o) { this.g.shots.add({ own: false, p: from, dmg: e.dmg, life: 5, color: glowOf(this.g.world.id), size: 0.4, ...o }); this.g.sound.play('spit', this.g.near(from, 110), from); }
  /** Where to aim so a shot at this speed meets the player. */
  predict(from, speed, out, skill = 0.75) { const P = this.g.player, t = Math.min(1.6, from.distanceTo(P.pos) / speed); return out.copy(P.pos).addScaledVector(P.vel, t * skill); }

  skitter(e, dt, P) {
    const dy = P.pos.y - e.pos.y, close = e.dist < 2.2 && Math.abs(dy) < 2.4;
    if (e.air) { this.ground(e, e.vel.x, e.vel.z, dt); if (close && e.cd < 0.8) { if (P.damage(e.dmg, e.pos, 5)) e.cd = 1.6; } return; }
    const dir = this.steer(e, P, dt), hold = close || e.state === 'crouch' ? 0 : 1; this.turn(e, e.goal ? dir : e.toYaw, 7, dt);
    // keep the pack spread out
    let sx = 0, sz = 0; for (const o of this.list) if (o !== e && !o.dead) { const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = e.radius + o.radius + 1; if (d < m && d > 0.01) { sx += (dx / d) * (m - d) * 5; sz += (dz / d) * (m - d) * 5; } }
    this.ground(e, Math.sin(dir) * e.speed * hold + sx, Math.cos(dir) * e.speed * hold + sz, dt); if (this.hunt(e, P, hold, dt)) return;
    if (e.state === 'crouch') { e.wind = 1; if (e.st > 0.38) { e.state = 'move'; e.wind = 0; const T = clamp(e.dist / 20, 0.4, 0.75), g = 30 * this.g.world.def.gravity; this.predict(e.pos, 25, v, 0.45); e.vel.x = (v.x - e.pos.x) / T; e.vel.z = (v.z - e.pos.z) / T; e.vy = dy / T + 0.5 * g * T; e.air = true; e.cd = rand(1.8, 3); } return; }
    if (e.cd > 0 || e.goal) return;
    if (close) { P.damage(e.dmg, e.pos, 4); e.cd = 1.1; }
    else if (e.dist < 17 && dy < 9) { // crouch first, then solve the arc that lands on the player
      e.state = 'crouch'; e.st = 0; this.tell(e, 'Pounce');
    } else if (e.dist < 90 && dy >= 6) { v.copy(e.center); w.copy(this.predict(v, 48, u)).sub(v).normalize().multiplyScalar(48); if (this.g.physics.clear(v, P.pos)) this.shoot(e, v, { v: w, size: 0.26, len: 0.9 }); e.cd = rand(1.7, 3); }
  }
  brute(e, dt, P) {
    const titan = e.type === 'titan', reach = titan ? 17 : 8.5, high = P.feet - e.pos.y > e.height * 0.7;
    if (e.state === 'slam') { e.wind = e.st < 0.75 ? e.st / 0.75 : -1; this.ground(e, 0, 0, dt); if (e.st >= 0.75 && !e.done) { e.done = true; this.shock(e, reach * 1.35, e.dmg); } if (e.st > 1.25) { e.state = 'move'; e.wind = 0; e.cd = titan ? 1.6 : 1.3; } return; }
    if (e.state === 'ray') { // a sweeping ray that chases the player slower than they can fly
      e.wind = Math.min(1, e.st / 1.2); this.turn(e, e.toYaw, 1.4, dt); this.ground(e, 0, 0, dt); const g = this.g, s = Math.sin(e.yaw), k = Math.cos(e.yaw), [, hy, hz, hr] = e.rig.spheres[2]; v.set(e.pos.x + (hz + hr) * s, e.pos.y + hy, e.pos.z + (hz + hr) * k);
      this.sweepRay(e, dt, P, v); return;
    }
    if (e.state === 'throw') {
      this.turn(e, e.toYaw, 2.5, dt); e.wind = e.st < 0.7 ? e.st / 0.7 : -0.6; e.throwing = !titan; this.ground(e, 0, 0, dt);
      if (e.st >= 0.7 && !e.done) {
        e.done = true; const [hx, hy, hz] = e.rig.hand, s = Math.sin(e.yaw), k = Math.cos(e.yaw); v.set(e.pos.x + hx * k + hz * s, e.pos.y + hy, e.pos.z - hx * s + hz * k);
        if (titan) for (let i = 0; i < 6; i++) { w.set(rand(-1, 1), rand(1.2, 2.2), rand(-1, 1)).normalize().multiplyScalar(30); this.g.shots.hunter(v.clone(), w, e.dmg * 0.55, { from: e }); }
        else { const g = 14, T = clamp(v.distanceTo(P.pos) / 46, 0.6, 2.4); w.copy(P.pos).addScaledVector(P.vel, T * 0.65).sub(v).multiplyScalar(1 / T); w.y += 0.5 * g * T; this.shoot(e, v, { v: w, size: 0.95, rock: true, color: 0x6a5a50, gravity: g, blast: 5, life: 6, hp: 1, from: e }); }
      }
      if (e.st > 1.2) { e.state = 'move'; e.wind = 0; e.throwing = false; e.cd = titan ? 2.6 : 2.4; } return;
    }
    const dir = this.steer(e, P, dt), hold = e.dist < reach * 0.7 ? 0 : 1; this.turn(e, e.goal ? dir : e.toYaw, 2.2, dt);
    const face = clamp(Math.cos(angDiff(e.yaw, dir)), 0.1, 1); this.ground(e, Math.sin(dir) * e.speed * hold * face, Math.cos(dir) * e.speed * hold * face, dt); if (this.hunt(e, P, hold, dt)) return;
    if (e.cd > 0) return;
    if (titan && e.cd3 <= 0 && (e.dist > 18 || high) && e.dist < 150) { e.state = 'ray'; e.st = 0; e.rayAt = P.pos.clone(); this.g.sound.play('charge', this.g.near(e.pos, 220), e.pos); this.g.hud.say('Rift ray', 'Break line of sight or raise your shield', true); return; }
    if (e.dist < reach && !high) { e.state = 'slam'; e.st = 0; e.done = false; this.tell(e, 'Slam'); v.copy(e.pos); this.g.fx.zone(v, reach * 1.35, 0xff4a30, 0.75); }
    else if (e.dist < 170 && this.g.physics.clear(v.copy(e.center).setY(e.pos.y + e.height), P.pos)) { e.state = 'throw'; e.st = 0; e.done = false; this.tell(e, titan ? 'Hunters' : 'Boulder'); }
  }
  /** Keeps its distance, blinks away when hurt, and fires fans of shots after a visible charge. */
  wraith(e, dt, P) {
    const g = this.g; if (e.mark === undefined) e.mark = e.hp; e.toYaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z); this.turn(e, e.toYaw, 6, dt);
    if (e.state === 'cast') {
      e.wind = Math.min(1, e.st / 0.85); e.vel.multiplyScalar(Math.exp(-4 * dt));
      if (e.st >= 0.85) { v.copy(e.pos).addScaledVector(w.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 1.6); this.predict(v, 44, u, 0.6).sub(v).normalize(); const sx = u.z, sz = -u.x; for (let i = -2; i <= 2; i++) { w.copy(u); w.x += sx * i * 0.13; w.z += sz * i * 0.13; this.shoot(e, v.clone(), { v: w.normalize().multiplyScalar(44), size: 0.36, len: 1.5 }); } e.state = 'move'; e.wind = 0; e.cd = rand(1.6, 2.6); }
    } else {
      e.orbit += e.dir * dt * 0.45; const y = Math.max(P.pos.y + 1.5 + Math.sin(e.t * 1.3) * 1.5, g.physics.height(e.pos.x, e.pos.z) + 3.5); w.set(P.pos.x + Math.cos(e.orbit) * 24, y, P.pos.z + Math.sin(e.orbit) * 24).sub(e.pos); const l = w.length(); e.vel.lerp(w.multiplyScalar((Math.min(l * 0.8, e.speed) + (l > 60 ? 25 : 0)) / (l || 1)), ease(2.5, dt));
      if (e.cd <= 0 && e.dist < 75 && g.physics.clear(e.pos, P.pos)) { e.state = 'cast'; e.st = 0; this.tell(e, 'Fan of shots'); g.sound.play('charge', g.near(e.pos, 90) * 0.5, e.pos); }
    }
    if (e.mark - e.hp > e.max * 0.2 || (e.cd2 <= 0 && e.state !== 'cast')) { // blink to a clear spot around the player
      for (let i = 0; i < 24; i++) { const a = rand(6.283), d = rand(15, 27); v.set(P.pos.x + Math.cos(a) * d, 0, P.pos.z + Math.sin(a) * d); v.y = Math.max(P.pos.y + rand(0, 6), g.physics.height(v.x, v.z) + 4); if (v.distanceTo(e.pos) < 9 || !g.physics.clear(P.pos, v) || g.physics.castBall(v, u.set(0, 1, 0), 3) < 3) continue; const c = glowOf(g.world.id); g.fx.bolt(e.pos, v, c, 0.35); g.fx.sparks(e.pos, 24, c, 9); g.fx.flash(v, 3, c, 0.2); e.pos.copy(v); e.prev.copy(v); e.orbit = a; e.vel.set(0, 0, 0); g.sound.play('blink', g.near(v, 120), v); break; }
      e.mark = e.hp; e.cd2 = rand(4, 7);
    }
    const s = e.vel.length() || 1; v.copy(e.vel).multiplyScalar(1 / s); if (g.physics.castBall(e.pos, v, s * dt + 1.8) < s * dt + 1.8) { e.vel.multiplyScalar(-0.3); e.vel.y += 6; } e.pos.addScaledVector(e.vel, dt); e.pos.y = Math.max(e.pos.y, g.physics.height(e.pos.x, e.pos.z) + 2.6); e.spd = s;
  }
  drake(e, dt, P) {
    const g = this.g; let sp = e.speed; if (this.drakeAttack(e, dt, P)) return; e.diving = false;
    {
      e.orbit += (e.dir * dt * e.speed) / 38; w.set(P.pos.x + Math.cos(e.orbit) * 36, Math.max(P.pos.y + 9 + Math.sin(e.t * 0.7) * 6, g.physics.height(e.pos.x, e.pos.z) + 12), P.pos.z + Math.sin(e.orbit) * 36).sub(e.pos); const l = w.length(); if (l > 70) sp = 48; else if (l < 6) sp *= l / 6 + 0.3;
      if (e.cd <= 0 && e.dist < 110) { // three-shot volley
        e.wind = 1; if ((e.vt = (e.vt ?? 0) - dt) <= 0) { e.vt = 0.22; e.shots = (e.shots ?? 0) + 1; v.set(e.pos.x + Math.sin(e.yaw) * 3.4, e.pos.y + 0.5, e.pos.z + Math.cos(e.yaw) * 3.4); if (g.physics.clear(v, P.pos)) { this.predict(v, 58, u, 0.7).sub(v).normalize().multiplyScalar(58); this.shoot(e, v, { v: u.clone(), size: 0.42, len: 1.8 }); } if (e.shots >= 3) { e.shots = 0; e.cd = rand(2.6, 3.8); e.wind = 0; if ((e.vn = (e.vn ?? 0) + 1) % 2) { this.tell(e, 'Hunters'); for (const s of [1, -1]) { v.set(e.pos.x + Math.cos(e.yaw) * s * 2.6, e.pos.y, e.pos.z - Math.sin(e.yaw) * s * 2.6); u.set(Math.cos(e.yaw) * s * 16, 16, -Math.sin(e.yaw) * s * 16); g.shots.hunter(v, u, e.dmg * 0.8, { from: e, rise: 0.5 }); } } } }
      }
      if (e.cd2 <= 0 && e.dist < 80 && g.physics.clear(e.pos, P.pos)) { e.state = 'dive'; e.st = 0; this.tell(e, 'Dive'); this.call(e, 'rage'); g.sound.play('roar', g.near(e.pos, 120) * 0.25, e.pos); }
    }
    w.normalize().multiplyScalar(sp); e.vel.lerp(w, ease(2, dt));
    // look ahead and climb over buildings
    const s = e.vel.length() || 1; v.copy(e.vel).multiplyScalar(1 / s); if (g.physics.castBall(e.pos, v, 24) < 24) e.vel.y += 95 * dt;
    const h = g.physics.castBall(e.pos, v, s * dt + 1.6); if (h < s * dt + 1.6) { const n = g.physics.castNormal(e.pos, v, s * dt + 3)?.n; if (n) { const k = e.vel.x * n.x + e.vel.y * n.y + e.vel.z * n.z; if (k < 0) { e.vel.x -= n.x * k * 1.3; e.vel.y -= n.y * k * 1.3; e.vel.z -= n.z * k * 1.3; } } else e.vel.set(0, 20, 0); }
    e.pos.addScaledVector(e.vel, dt); const lo = g.physics.height(e.pos.x, e.pos.z) + 3; if (e.pos.y < lo) { e.pos.y = lo; e.vel.y = Math.max(0, e.vel.y); } e.spd = s;
    this.turn(e, e.wind > 0 ? e.toYaw : Math.atan2(e.vel.x, e.vel.z), 4.5, dt);
  }
  /** White when hit, red while winding up, blue while stunned. */
  glow(e, base) { const m = e.rig.mat, w = e.wind > 0 ? e.wind * 0.16 * (1 - 0.7 * mood.night.value) : 0, h = Math.max(e.hitT * 0.1, base), st = e.stun > 0 ? 0.018 + 0.03 * Math.max(0, Math.sin(e.t * 31)) : 0, k = Math.max(w, h, st); m.emissive.set(k === h ? 0xffffff : k === w ? 0xff2412 : 0x4a86ff); m.emissiveIntensity = k; }
  render(dt, alpha) {
    let ray = null; for (const e of this.list) if (e.ray && !e.dead && e.state === 'ray') ray = e.ray; this.g.fx.foeBeam(ray, glowOf(this.g.world.id));
    const fx = this.g.fx, P = this.g.player, T = this.tether; if (T) { const [hx, hy, hz] = T.e.rig.hand, s = Math.sin(T.e.yaw), k = Math.cos(T.e.yaw); v.set(T.e.pos.x + hx * k + hz * s, T.e.pos.y + hy, T.e.pos.z - hx * s + hz * k); fx.chain.set(v, P.rpos, glowOf(this.g.world.id), 0.06, 1, dt); } else fx.chain.hide();
    const A = this.list.find((e) => e.line && !e.dead && e.state === 'aim'); if (A) { const [hx, hy, hz] = A.rig.hand, s = Math.sin(A.yaw), k = Math.cos(A.yaw); v.set(A.pos.x + hx * k + hz * s, A.pos.y + hy, A.pos.z - hx * s + hz * k); u.copy(A.at).sub(v).normalize(); w.copy(v).addScaledVector(u, this.g.physics.cast(v, u, 120)); fx.aimLine.set(v, w, 0xff4030, 0.025 + 0.03 * A.wind, 0, dt); } else fx.aimLine.hide();
    this.renderBodies(); for (const e of this.list) {
      if (e.body) continue; if (dt > 0) this.unflinch(e); if (e.tr) e.tr.head.lerpVectors(e.prev, e.pos, alpha);
      if (e.rig.free) { c.lerpVectors(e.prev, e.pos, alpha); e.rig.root.scale.setScalar(1); e.rig.place(e, c, 0, e.t, alpha, dt); this.glow(e, e.dead && !e.meta.wake ? 1.2 : 0); if (e.rig.mat.userData.t) e.rig.mat.userData.t.value = e.t; if (dt > 0) this.reel(e, dt); continue; }
      const r = e.rig.root; r.position.lerpVectors(e.prev, e.pos, alpha); r.rotation.set(0, (e.pyaw ?? e.yaw) + angDiff(e.pyaw ?? e.yaw, e.yaw) * alpha, 0, 'YXZ');
      if (e.type === 'drake' || e.type === 'stinger') { r.rotation.x = -Math.atan2(e.vel.y, Math.hypot(e.vel.x, e.vel.z) + 6) * 0.7; const lat = (e.vel.x * Math.cos(e.yaw) - e.vel.z * Math.sin(e.yaw)) / 30; r.rotation.z = -clamp(lat, -1, 1) * 0.6; }
      const g = e.grow, over = 1 + 0.12 * Math.sin(g * Math.PI); r.scale.setScalar(Math.max(0.01, e.dead ? Math.max(0.01, 1 - e.dead * 1.6) : g * over));
      this.glow(e, e.dead ? 1.2 : (1 - g) * 0.4); if (e.rig.mat.userData.t) e.rig.mat.userData.t.value = e.t; if (dt > 0) { e.rig.anim(e.t, e, dt); this.reel(e, dt); }
    }
  }
}
Object.assign(Enemies.prototype, beasts, duel, react); join(Enemies);
