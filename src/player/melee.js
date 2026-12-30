import * as THREE from 'three';
import { clamp, rand, smooth } from '../core/util.js';
import { FINISH, pick } from './finish.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
/** One entry per blow. clip or act: how the body moves. hit and end: seconds. push: knock back. part: what lands the blow. */
const COMBO = [
  { clip: 'jab', speed: 1.35, hit: 0.15, end: 0.34, dmg: 46, push: 3, part: 'palmL' },
  { clip: 'cross', speed: 1.4, hit: 0.18, end: 0.4, dmg: 58, push: 4, part: 'palmR' },
  { clip: 'swing', speed: 1.55, from: 0.12, to: 0.62, hit: 0.17, end: 0.46, dmg: 74, push: 7, part: 'palmR' },
  { act: 'kick', hit: 0.23, end: 0.56, dmg: 96, push: 17, part: 'footR', heavy: true },
  { act: 'palms', hit: 0.26, end: 0.72, dmg: 165, push: 26, part: 'palmR', heavy: true, blast: 5.5 },
];
/** The same with the blade out: longer reach, everything in front is cut. */
const SLASH = [
  { act: 'slash1', hit: 0.13, end: 0.36, dmg: 92, push: 4, part: 'palmR', cut: true },
  { act: 'slash2', hit: 0.13, end: 0.38, dmg: 100, push: 5, part: 'palmR', cut: true },
  { act: 'slash3', hit: 0.2, end: 0.48, dmg: 140, push: 8, part: 'palmR', cut: true, heavy: true },
  { act: 'whirl', hit: 0.2, end: 0.62, dmg: 175, push: 18, part: 'palmR', cut: true, heavy: true, round: true },
];
const REACH = 4.3, SMALL = /^(skitter|stinger|dart)$/;

/** Fists, feet, finishing moves, and picking things up to throw them. */
export class Melee {
  constructor(game) { this.g = game; this.reset(); }
  reset() { if (this.load) this.drop(); this.free(); this.b = null; this.e = null; this.t = 0; this.n = 0; this.open = 0; this.queued = false; this.load = null; this.done = this.first = false; }
  get active() { return !!this.b; }
  /** A finishing move has it in its hands: it goes where the hero says until it is let go. */
  hold_(e) { this.held = e; e.held = true; this.g.enemies.stun(e, 3); }
  carry(e, at) { e.pos.copy(at); e.vel.set(0, 0, 0); e.yaw = this.g.player.facing + Math.PI; e.wind = 0; e.line = 0; if (e.char) { e.cp.copy(at); e.cp.y += e.off; e.char.teleport(e.cp); } }
  free() { const e = this.held; this.held = null; if (e) e.held = false; }
  /** Fists, or the blade when it is out. */
  get moves() { return this.g.abilities.arsenal.bladeT > 0 ? SLASH : COMBO; }
  get size() { return this.g.player.size ?? 1; }
  get power() { const p = this.g.player; return this.g.abilities.mult('pulse') * (p.size > 1 ? 2.3 : 1) * (p.perk?.melee ?? 1) * (this.g.skills?.on('fists') ? 1.25 : 1); }
  /** Free space between the pilot and a monster's body. */
  gap(e) { const P = this.g.player.pos; if (e.ws) return Math.min(...e.ws.map((q) => q.p.distanceTo(P) - q.r)) - (this.size - 1); const dy = clamp(P.y, e.pos.y - (e.fly ? 1.2 : 0), e.pos.y + e.height) - P.y; return Math.hypot(e.pos.x - P.x, dy, e.pos.z - P.z) - e.radius - (this.size - 1); }
  /** The monster a blow would go to: the one under the crosshair, or the closest one roughly ahead. */
  target(reach = REACH) {
    const p = this.g.player, f = p.view(v); let best = null, k = 1e9; for (const e of this.g.enemies.list) { if (e.dead || e.hide || e.grow < 1 || e.held || e.flung) continue; const d = this.gap(e); if (d > reach) continue; w.copy(e.center).sub(p.pos).normalize(); const s = d - w.dot(f) * 1.6 - (e === this.e ? 1.2 : 0) - (e === p.target ? 1.5 : 0); if (s < k) { k = s; best = e; } } return best;
  }
  weak(e) { return e && !e.boss && e.hp < e.max * 0.25 && !SMALL.test(e.type); }
  /** The strike key close to something, or in the empty air. Returns false when there is nothing here to hit, so the long lunge can take over. */
  tap(far) {
    if (this.load) { this.throw_(); return true; } if (this.b) { this.queued = true; return true; }
    const e = this.target(); if (!e && far) return false; this.e = e; if (this.weak(e) || (e?.boss && e.broken > 0)) return this.start(pick(this, e), e); this.start(this.moves[this.open > 0 ? this.n % this.moves.length : 0], e); return true;
  }
  start(b, e) {
    const p = this.g.player, S = p.suit; this.b = b; this.t = 0; this.done = this.first = this.queued = false; this.e = e; this.fx = 0; p.aimHold[0] = p.aimHold[1] = 0; p.evade = null; if (!b.fin) this.n = this.moves.indexOf(b); if (b.round) p.twirl = -Math.PI * 2;
    if (b.clip) { S.act = null; S.play(b.clip, { speed: b.speed, from: b.from ?? 0, to: b.to ?? 0.86, fade: 0.05 }); } else { S.clip = null; S.act = { name: b.act, t: 0, d: b.end }; }
    if (e && p.mode !== 'ground' && p.mode !== 'hover') { p.mode = 'hover'; p.slam = false; } if (b.fin) { p.zoom = 1; this.g.enemies.stun(e, 3); e.stun = Math.max(e.stun, 1.8); this.g.goals.bump('finish'); this.g.hud.toast('Finishing move', true); this.g.lens.finish(e, this); } this.g.sound.play(b.cut ? 'slash' : 'swing', b.heavy ? 1 : 0.7); p.evadeT = Math.max(p.evadeT ?? 0, b.fin ? 0.3 : 0); return true;
  }
  /** Moves the body to where the blow will land. Called by the player instead of normal steering. */
  drive(p, dt) {
    const e = this.e, b = this.b, V = p.vel, ground = p.mode === 'ground'; if (b.drive && e && b.drive(this, p, e, dt)) return; if (!e || (e.dead && !this.done)) { const s = Math.sin(p.facing), c = Math.cos(p.facing), k = this.t < (b.hit ?? 0.3) ? 4 : 0; V.x += (s * k - V.x) * Math.min(1, dt * 14); V.z += (c * k - V.z) * Math.min(1, dt * 14); if (ground) V.y = -2; else V.y *= 1 - Math.min(1, dt * 8); return; }
    const at = e.ws ? e.ws.reduce((a, q) => (q.p.distanceTo(p.pos) - q.r < a.p.distanceTo(p.pos) - a.r ? q : a)) : null, c = at ? at.p : e.center, r = at ? at.r : e.radius; w.set(c.x - p.pos.x, 0, c.z - p.pos.z); const l = w.length() || 1, want = r + (b.act === 'kick' ? 1.05 : b.cut ? 1.35 : 0.8) * this.size, go = this.done ? 0 : clamp((l - want) / 0.07, -7, 27); w.multiplyScalar(go / l);
    V.x += (w.x - V.x) * Math.min(1, dt * 26); V.z += (w.z - V.z) * Math.min(1, dt * 26); if (ground) { V.y = -2; if (!e.fly || c.y - p.pos.y < 1.4) return; p.mode = 'hover'; p.grounded = false; }
    const ty = e.fly ? c.y : clamp(p.pos.y, e.pos.y + 0.95, e.pos.y + Math.max(1, e.height * 0.8)); V.y += (clamp((ty - p.pos.y) / 0.09, -18, 18) - V.y) * Math.min(1, dt * 22);
  }
  land(b, e) {
    const { g } = this, p = g.player, ab = g.abilities, c = p.suit.glowHex, part = b.part ?? 'palmR'; (p.suit[part] ?? p.suit.joints[part]).getWorldPosition(u); if (!e && g.story.strike(u, 1.6, b.dmg * this.power * 1.5)) { g.sound.play('smash', 1, u); g.fx.sparks(u, 24, 0xffd9a0, 13, 0.13); p.shake = Math.max(p.shake, 0.3); return; } if (b.cut && !b.fin && this.sweep(b, e)) return; if (!e || e.dead || (!b.land && this.gap(e) > 2.3)) { g.sound.play('whoosh', 0.7); return; }
    u.lerp(e.center, 0.25); v.copy(e.center).sub(p.pos).setY(0).normalize(); const k = this.power, soft = !e.solid && !e.boss, big = b.heavy || b.fin; let dmg = b.dmg * k; if (b.fin) dmg = e.boss ? 620 * k : e.hp + 999;
    p.energy = Math.min(p.st.energy, p.energy + (g.skills?.on('fists') ? 7 : 4)); ab.charge = ab.overdrive > 0 ? ab.charge : Math.min(1, ab.charge + 0.02); g.goals.bump('melee'); ab.hit(e, dmg, u, 'strike');
    if (soft && !e.dead) g.enemies.stun(e, big ? 0.9 : 0.45); else if (big && !e.boss && !e.dead) g.enemies.stun(e, 0.5); g.enemies.shove(e, v, b.push ?? 10);
    if (b.blast) { const R = b.blast * (p.bulk ?? 1); for (const o of g.enemies.within(u, R)) if (o !== e) { ab.hit(o, dmg * 0.6, o.center, 'strike'); g.enemies.shove(o, w.copy(o.center).sub(p.pos).setY(0).normalize(), 18); } g.fx.ring(u, R, c, v, 0.45); g.fx.flash(u, 1.7, c, 0.16); g.fx.light(u, c, 70); g.world.blast(u, R, 9); g.sound.play('slam', 0.55, u); }
    else for (const o of g.enemies.within(u, 1.5)) if (o !== e) ab.hit(o, dmg * 0.5, o.center, 'strike');
    g.fx.sparks(u, big ? 38 : 20, 0xffd9a0, big ? 17 : 12, 0.13); g.fx.flash(u, big ? 1.3 : 0.75, 0xfff2dc, 0.09); if (big) g.fx.ring(u, 2.8, c, v, 0.3); g.sound.play(big ? 'smash' : 'smack', 1, u); g.input.rumble(big ? 1 : 0.55, big ? 200 : 90); p.shake = Math.max(p.shake, big ? 0.5 : 0.26); p.punch.kick(big ? 12 : 5); g.slow(big ? 0.075 : 0.04);
  }
  /** The blade goes through everything within its arc. */
  sweep(b, main) {
    const { g } = this, p = g.player, c = p.suit.glowHex, s = Math.sin(p.facing), k = Math.cos(p.facing), L = [...g.enemies.alive.filter((e) => e.grow >= 1 && !e.held && this.gap(e) < 3.1)].filter((e) => { const l = Math.hypot(e.center.x - p.pos.x, e.center.z - p.pos.z) || 1; return e === main || b.round || ((e.center.x - p.pos.x) * s + (e.center.z - p.pos.z) * k) / l > 0.1; });
    w.copy(p.pos); w.x += s * 2; w.z += k * 2; g.world.blast(w, b.round ? 3.6 : 2.2, 5); if (!L.length) return false;
    for (const e of L) { v.copy(e.center).sub(p.pos).setY(0).normalize(); u.copy(e.center).addScaledVector(v, -e.radius * 0.7); u.y = clamp(p.pos.y + 0.2 * this.size, e.pos.y, e.pos.y + e.height); g.abilities.hit(e, b.dmg * this.power * (e === main ? 1 : 0.7), u, 'strike'); if (!e.dead) { if (!e.solid && !e.boss) g.enemies.stun(e, b.heavy ? 0.8 : 0.4); g.enemies.shove(e, v, b.push); } const t = V.set(-v.z, 0.35, v.x).multiplyScalar(0.9 + e.radius * 0.5); g.fx.bolt(u.clone().add(t), u.clone().sub(t), 0xffffff, 0.16); g.fx.sparks(u, b.heavy ? 34 : 20, c, 14, 0.13); g.fx.flash(u, 0.8, c, 0.1); }
    p.energy = Math.min(p.st.energy, p.energy + 4); g.goals.bump('cuts', L.length); g.sound.play('cutin', 1, u); g.input.rumble(b.heavy ? 0.9 : 0.5, 110); p.shake = Math.max(p.shake, b.heavy ? 0.4 : 0.22); p.punch.kick(b.heavy ? 9 : 4); g.slow(b.heavy ? 0.075 : 0.045); return true;
  }
  step(dt) {
    const { g } = this, p = g.player; this.open = Math.max(0, this.open - dt); this.stepLoad(dt); const b = this.b; if (!b) { p.zoom = 0; return; } if (p.dead > 0) { this.free(); this.b = null; p.suit.act = null; return; }
    this.t += dt; if (b.fin) {
      if (this.e && !this.e.dead) b.tick?.(this, this.e, dt);
      if (!this.first && this.t >= b.first) { this.first = true; const e = this.e; if (e && !e.dead && b.begin) { b.begin(this, e); g.slow(0.12); } else if (e && !e.dead) { (p.suit.palmR).getWorldPosition(u); g.fx.sparks(u, 40, 0xffd9a0, 15, 0.14); g.fx.flash(u, 1.2, 0xfff2dc, 0.1); g.sound.play('smash', 1, u); p.shake = Math.max(p.shake, 0.4); g.enemies.shove(e, UP, e.solid ? 0 : 5); g.slow(0.55); } }
      if (!this.done && this.t >= b.hit) { this.done = true; const e = this.e; p.suit.palmR.getWorldPosition(u); if (e && !e.dead && b.land) b.land(this, b, e); else { this.free(); g.fx.ring(u, 6, p.suit.glowHex, v.set(Math.sin(p.facing), 0, Math.cos(p.facing)), 0.5); g.fx.light(u, p.suit.glowHex, 120); this.land(b, e); } if (e && !e.boss) { p.hp = Math.min(p.st.hp, p.hp + p.st.hp * (g.skills?.on('execute') ? 0.18 : 0.06)); g.abilities.charge = Math.min(1, g.abilities.charge + 0.12); } if (e) { e.broken = 0; if (e.boss) e.stun = Math.min(e.stun, 0.6); } p.zoom = 0; }
    } else if (!this.done && this.t >= b.hit) { this.done = true; this.land(b, this.e); }
    if (this.queued && this.done && this.t > (b.hit ?? 0) + (b.heavy ? 0.2 : 0.1) && !b.fin) return this.next();
    if (this.t >= b.end) { if (this.queued && !b.fin) return this.next(); this.free(); this.b = null; p.suit.act = null; p.zoom = 0; this.n = b.fin ? 0 : (this.moves.indexOf(b) + 1) % this.moves.length; this.open = 0.6; }
  }
  next() { const e = this.target() ?? (this.e && !this.e.dead && this.gap(this.e) < 9 ? this.e : null), n = (this.n + 1) % this.moves.length; if (this.weak(e)) return this.start(pick(this, e), e); this.start(this.moves[n], e); }

  // ---------------------------------------------------------------- grab and throw
  /** What the grab key would pick up now: a small monster or a car. */
  reachable() {
    const { g } = this, p = g.player, R = 3.4 + Math.min(4, p.vel.length() * 0.08); let best = null, k = 1e9; const f = p.view(u); const see = (x, y, z, r, it) => { const dx = x - p.pos.x, dy = y - p.pos.y, dz = z - p.pos.z, d = Math.hypot(dx, dy, dz), s = d - r - ((dx * f.x + dz * f.z) / (d || 1)) * 1.2; if (d - r < R && s < k) { k = s; best = it; } };
    for (const e of g.enemies.list) if (!e.dead && e.grow >= 1 && !e.held && !e.flung && SMALL.test(e.type)) see(e.center.x, e.center.y, e.center.z, e.radius + 1, { e }); for (const c of g.world.cars) if (c.kind !== 'bus' && !c.held && !c.boomed) { if (Math.abs(c.x - p.pos.x) > 8 || Math.abs(c.z - p.pos.z) > 8) continue; const t = c.body.translation(); see(t.x, t.y, t.z, 1.7, { c }); } return best;
  }
  grab() { if (!this.load && (this.g.world.spots.some((s) => s.hint && s.use()) || this.g.events.own?.use?.() || this.g.calls.use())) return;
    const { g } = this, p = g.player; if (this.load) return this.throw_(); if (this.b || p.dash) return; const it = this.reachable(); if (!it) return g.abilities.deny('Nothing here to pick up'); this.load = it; it.k = 0; p.suit.act = { name: 'lift', t: 0, d: 1e9 }; p.suit.clip = null; g.sound.play('servo', 1); g.sound.play('grab', 1); g.goals.bump('grabs');
    if (it.c) { g.world.traffic.loose(it.c); const t = it.c.body.translation(), q = it.c.body.rotation(); it.p = new THREE.Vector3(t.x, t.y, t.z); it.q = new THREE.Quaternion(q.x, q.y, q.z, q.w); it.c.held = it; it.c.body.setEnabled(false); g.fx.dust(p.pos, 14); p.shake = Math.max(p.shake, 0.2); g.world.people?.alarm(p.pos, 26); }
    else { it.e.held = true; it.p = it.e.pos.clone(); g.enemies.stun(it.e, 9); g.sound.play('screech', 0.8, it.e.center); }
  }
  /** Where the load belongs: over the head, tipped a little. */
  hold(it, base, yaw) { const h = it.c ? it.c.hh + 0.86 : it.e.fly ? 1.5 : 1.02, k = smooth(it.k); v.set(base.x - Math.sin(yaw) * 0.05, base.y + h, base.z - Math.cos(yaw) * 0.05); const at = this.at ??= new THREE.Vector3(); at.copy(it.p).lerp(v, k); at.y += Math.sin(k * Math.PI) * 0.35; if (it.c) { Q.setFromAxisAngle(UP, yaw + Math.PI / 2).multiply(Q2.setFromAxisAngle(X, Math.sin(this.g.world.time * 2.1) * 0.03 - 0.05)); (this.rot ??= new THREE.Quaternion()).copy(it.q).slerp(Q, k); } return at; }
  stepLoad(dt) {
    const it = this.load; if (!it) return; const { g } = this, p = g.player; it.k = Math.min(1, it.k + dt / 0.36); if (p.dead > 0) return this.drop(); const at = this.hold(it, p.pos, p.facing);
    if (it.c) { it.c.x = at.x; it.c.z = at.z; it.c.body.setTranslation(at, false); it.c.body.setRotation(this.rot, false); } else { const e = it.e; if (e.dead) { this.load = null; p.suit.act = null; return; } e.pos.copy(at); e.yaw = p.facing + Math.PI / 2; e.vel.set(0, 0, 0); }
  }
  /** Let go without throwing. */
  drop() { const it = this.load, { g } = this; this.load = null; if (!it) return; g.player.suit.act = null; if (it.c) { it.c.held = null; if (g.world.cars.includes(it.c)) { it.c.body.setEnabled(true); it.c.body.setBodyType(0, true); } } else { it.e.held = false; it.e.flung = { v: new THREE.Vector3(0, -2, 0), t: 0 }; } }
  throw_() {
    const it = this.load, { g } = this, p = g.player; if (!it || it.k < 0.75) return; const at = this.hold(it, p.pos, p.facing).clone(), t = p.target, sp = 50; this.load = null; w.copy(t ? t.center : p.aim); const T = clamp(w.distanceTo(at) / sp, 0.05, 2); if (t) w.addScaledVector(t.vel, T); w.sub(at).multiplyScalar(1 / T).clampLength(0, sp * 1.15); w.y += (it.c ? 7 : 8) * g.world.def.gravity * T;
    if (it.c) { const c = it.c, B = c.body; c.held = null; at.addScaledVector(p.aimDir, 1.2); at.y += 0.45; B.setEnabled(true); B.setBodyType(0, true); B.setTranslation(at, true); B.setRotation(this.rot, true); B.setLinvel(w, true); B.setAngvel({ x: Math.cos(p.facing) * 5, y: rand(-2, 2), z: -Math.sin(p.facing) * 5 }, true); c.thrown = { t: 0, s: w.length(), dmg: 330 * this.power }; }
    else { const e = it.e; e.held = false; e.flung = { v: w.clone(), t: 0, dmg: 210 * this.power }; }
    p.suit.act = { name: 'throw', t: 0, d: 0.55 }; p.shake = Math.max(p.shake, 0.3); p.punch.kick(10); g.sound.play('throw', 1); g.input.rumble(0.8, 160); g.goals.bump('throws');
  }
  /** Drawn from the smoothed body position, so the load never trembles over the head. */
  render() { const it = this.load, p = this.g.player; if (!it) return; const at = this.hold(it, p.rpos, p.facing); if (it.c) { it.c.m.setMatrixAt(it.c.i, M.compose(at, this.rot, ONE)); it.c.m.instanceMatrix.needsUpdate = true; } else { it.e.prev.copy(at); it.e.pos.copy(at); } }
  /** The key prompt under the crosshair. */
  hint() { for (const s of this.g.world.spots) { const h = s.hint; if (h) return h; } const own = this.g.events.own?.hint || this.g.calls.hint; if (own) return own; const { g } = this, I = g.input, H = g.shots.hunters[0]; if (H && g.abilities.cd.flares <= 0 && H.p.distanceTo(g.player.pos) < 75 && (g.save.stats.lured ?? 0) < 8) return `${I.pad ? 'Dodge' : I.label('Backquote')}  Drop flares`; if (this.load) return `${I.label('KeyG')}  Throw`; if (this.b || g.player.dead > 0) return ''; const e = this.target(5.5); if (this.weak(e) || (e?.boss && e.broken > 0)) return `${I.label('KeyV')}  Finish it`; if ((g.save.stats.grabs ?? 0) < 6 || g.enemies.list.length) { const it = g.player.vel.length() < 25 && this.reachable(); if (it) return `${I.label('KeyG')}  ${it.c ? 'Lift the car' : 'Grab it'}`; } return ''; }
}
