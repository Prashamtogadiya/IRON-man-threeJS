import * as THREE from 'three';
import { SKINS } from '../config.js';
import { clamp, ease, rand, smooth } from '../core/util.js';
import { loadFar } from './moves.js';
import { Suit } from './suit.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p0 = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
/** What every suit can do that no other can: name, what it does, seconds until it is ready again. */
export const SIGN = {
  crimson: ['Second wind', 'Hull and energy come back at once', 50], arctic: ['Cold snap', 'Freezes everything within 24 m', 30], nightjar: ['Blink', 'Jumps 32 m ahead, through walls', 5], cobalt: ['Mirror', 'Sends every shot back for 5 s', 24],
  onyx: ['Golden hour', 'Everything pays double for 30 s', 75], verdigris: ['Mending', 'Heals 70% of the hull over 5 s', 32], ghost: ['Vanish', 'Nobody sees you for 8 s, and your first blow hits four times as hard', 28],
  bastion: ['Wrecking run', 'Runs straight through monsters and buildings', 16], apogee: ['Sonic dash', 'Twice as fast for 4 s, behind a shock wave', 22], regent: ['Rift step', 'Steps behind the target and strikes', 9],
};
/** The power of the suit he wears (K), and calling another suit in mid air (hold K): its plates come flying and close round him. */
export class Signature {
  constructor(game) { this.g = game; this.root = new THREE.Group(); game.scene.add(this.root); this.call_ = null; this.reset(); loadFar().catch(() => {}); }
  reset() { this.show(true); this.t = 0; this.id = ''; this.gold = this.mend = this.hidden = 0; this.drop(); const P = this.g.player; if (P) { P.sonic = 0; P.ram = null; } }
  get info() { return SIGN[this.g.save.skin] ?? SIGN.crimson; }
  /** Pay counts double while the golden hour lasts. */
  get pay() { return this.gold > 0 ? 2 : 1; }
  /** The first blow out of hiding. */
  blow() { if (this.hidden <= 0) return 1; this.reveal(); return 4; }
  show(on) { const S = this.g.player?.suit; if (!S) return; for (const m of [S.mat, S.one?.material]) if (m) m.visible = on; }
  reveal() { if (this.hidden <= 0) return; this.hidden = 0; this.show(true); this.g.fx.ring(this.g.player.pos, 3, 0xff5a3c, UP, 0.3); this.g.sound.play('blink', 0.6); }
  use() {
    const { g } = this, P = g.player, ab = g.abilities, id = SIGN[g.save.skin] ? g.save.skin : 'crimson'; if (P.dead > 0 || P.hold || P.tumble || this.call_ || P.size > 1) return ab.deny(); if (ab.cd.sign > 0) return ab.deny(); if (this[id]() === false) return; ab.cd.sign = SIGN[id][2]; g.goals.bump('signs'); g.tip(`sign-${id}`, SIGN[id][0], SIGN[id][1]);
  }
  crimson() { const { g } = this, P = g.player; P.hp = Math.max(P.hp, Math.min(P.st.hp, P.hp + P.st.hp * 0.7)); P.energy = P.st.energy; P.hurtT = 9; g.fx.wave(P.pos, 9); g.fx.ring(P.pos, 8, P.suit.glowHex, UP, 0.5); g.fx.flash(P.pos, 4, 0xffd9a0, 0.25); g.sound.play('power'); for (const e of g.enemies.within(P.pos, 9)) g.enemies.shove(e, a.copy(e.center).sub(P.pos).normalize(), 24); }
  arctic() { const { g } = this, P = g.player; g.sound.play('ice', 1); g.sound.play('slam', 0.7); for (const [r, k] of [[24, 0.7], [14, 0.5]]) g.fx.ring(P.pos, r, 0xbfeaff, UP, k); g.fx.flash(P.pos, 7, 0xcfefff, 0.3); for (let i = 0; i < 40 * g.fx.scale + 10; i++) { const t = rand(6.28), v = rand(8, 24); g.fx.puffs.emit(P.pos, Math.cos(t) * v, rand(-2, 5), Math.sin(t) * v, { size: 0.6, to: rand(2, 4), life: rand(0.8, 1.6), a: 0.4, color: [0.8, 0.92, 1], lift: -0.6, floor: -1e4 }); } for (const e of g.enemies.within(P.pos, 24)) { g.enemies.stun(e, 3.4); g.abilities.hit(e, 60 * g.abilities.mult('lab'), e.center, 'strike'); g.fx.sparks(e.center, 24, 0xbfeaff, 6, 0.1); } }
  nightjar() {
    const { g } = this, P = g.player, F = g.physics, d = P.view(a).clone(); if (P.mode === 'ground') { d.y = Math.max(0, d.y); d.normalize(); } let to = null; for (let l = 32; l >= 6 && !to; l -= 1.5) { b.copy(P.pos).addScaledVector(d, l); const h = F.height(b.x, b.z); if (b.y < h + 1.1) b.y = h + 1.1; if (!this.inside(b) && F.castBall(b, UP, 0.6) >= 0.6 && F.castBall(b, { x: 0, y: -1, z: 0 }, 0.4) >= 0.3) to = b.clone(); } if (!to) { g.abilities.deny('No room to blink'); return false; }
    this.tear(P.pos, 0xd08bff); P.pos.copy(to); P.prev.copy(to); P.char.teleport(to); P.invuln = Math.max(P.invuln, 0.25); g.shots.breakLock(60); this.tear(to, 0xd08bff); g.sound.play('blink'); g.blendFrom(0.18); P.punch.kick(18);
  }
  cobalt() { const { g } = this, A = g.abilities; A.shield = Math.max(A.shield, 5); A.parry = Math.max(A.parry, 5); g.sound.play('shield'); g.fx.ring(g.player.pos, 5, 0x9fe0ff, UP, 0.5); }
  onyx() { const { g } = this; this.gold = 30; g.sound.play('buy'); g.fx.ring(g.player.pos, 7, 0xffd98a, UP, 0.6); g.fx.sparks(g.player.pos, 60, 0xffd98a, 9, 0.1); }
  verdigris() { this.mend = 5; this.g.sound.play('nano', 1); }
  ghost() { const { g } = this; this.hidden = 8; this.show(false); g.shots.breakLock(999); g.sound.play('blink', 0.7, null, 0.7); g.fx.ring(g.player.pos, 3, 0xff5a3c, UP, 0.35); for (const e of g.enemies.alive) { if (/dive|ram|charge|lunge/.test(e.state)) g.enemies.stun(e, 0.4); } }
  bastion() { const { g } = this, P = g.player; if (g.world.base?.onDeck(P.pos)) { g.abilities.deny('Not in here'); return false; } const d = P.view(a).clone(); if (P.mode === 'ground' || P.altitude < 3) d.y = Math.max(0, d.y); d.normalize(); P.ram = { t: 1.15, d, in: this.inside(P.pos), hit: new Set() }; P.evade = P.dash = null; P.slam = false; P.beam = false; g.sound.play('boost'); g.sound.play('roar', 0.35); P.shake = Math.max(P.shake, 0.4); g.fx.ring(P.pos, 5, 0xffd08a, d, 0.35); }
  apogee() { const { g } = this, P = g.player; P.sonic = 4; if (P.mode !== 'boost') { if (P.grounded) P.vel.y = 6; P.mode = 'boost'; P.grounded = false; } P.throttle = 1; P.vel.copy(P.view(a)).multiplyScalar(P.top * 0.9); g.sound.play('slam'); g.sound.play('stage', 1, null, 1.3); for (const r of [14, 9]) g.fx.ring(P.pos, r, 0xffffff, a, 0.6); P.punch.kick(46); P.shake = Math.max(P.shake, 0.5); g.input.rumble(0.9, 260); }
  regent() {
    const { g } = this, P = g.player, near = () => g.enemies.alive.filter((e) => e.center.distanceTo(P.pos) < 75 && g.physics.clear(P.pos, e.center)).sort((x, y) => x.center.distanceToSquared(P.pos) - y.center.distanceToSquared(P.pos))[0], e = [g.lock.e, P.target].find((x) => x && g.enemies.alive.includes(x)) ?? near(); if (!e || e.dead || e.center.distanceTo(P.pos) > 110) { g.abilities.deny('Nobody to strike'); return false; }
    b.copy(e.center).sub(P.pos).setY(0).normalize(); let to = null; for (const [t, r] of [[0, 2.6], [0.8, 2.6], [-0.8, 2.6], [3.14, 2.6], [0, 5]]) { c.copy(b).applyAxisAngle(UP, t).multiplyScalar(e.radius + r).add(e.center); c.y = Math.max(c.y, g.physics.height(c.x, c.z) + 1); if (!this.inside(c) && g.physics.castBall(c, UP, 0.5) >= 0.5) { to = c.clone(); break; } } if (!to) { g.abilities.deny('No room behind it'); return false; }
    this.tear(P.pos, 0xff3a22); P.pos.copy(to); P.prev.copy(to); P.char.teleport(to); if (P.mode === 'ground') P.mode = 'hover'; P.grounded = false; P.vel.set(0, 0, 0); a.copy(e.center).sub(to); P.yaw = Math.atan2(-a.x, -a.z); P.pitch = clamp(Math.atan2(a.y, Math.hypot(a.x, a.z)), -1, 1); P.facing = P.yaw + Math.PI; P.invuln = Math.max(P.invuln, 0.6); this.tear(to, 0xff3a22); g.sound.play('blink'); g.sound.play('smash'); P.suit.act = { name: 'palms', t: 0, d: 0.55 }; g.slow(0.28); g.blendFrom(0.2); g.abilities.hit(e, 420 * g.abilities.mult('lab'), e.center, 'strike'); if (!e.dead) g.enemies.stun(e, 1.1); g.fx.sparks(e.center, 50, 0xff6a40, 14, 0.14); g.fx.flash(e.center, 4, 0xff5a30, 0.2);
  }
  /** A slit in the air that opens and shuts. */
  tear(p, col) { const { fx } = this.g; fx.ring(p, 3.2, col, UP, 0.35); fx.ring(p, 2.2, 0xffffff, this.g.player.forward(s), 0.25); fx.sparks(p, 26, col, 7, 0.1); fx.flash(p, 2.6, col, 0.2); }
  inside(p) { return this.g.world.buildings.some((o) => p.y > o.y - 0.5 && p.y < o.y + o.sy + 0.9 && Math.abs(p.x - o.x) < o.sx / 2 + 0.8 && Math.abs(p.z - o.z) < o.sz / 2 + 0.8); }
  /** The wrecking run ignores walls. It never ends inside one. */
  runs(P, dt) {
    const { g } = this, R = P.ram; R.t -= dt; P.vel.copy(R.d).multiplyScalar(54); P.pos.addScaledVector(P.vel, dt); const h = g.physics.height(P.pos.x, P.pos.z) + 0.97; if (P.pos.y < h) P.pos.y = h; P.char.teleport(P.pos); P.invuln = Math.max(P.invuln, 0.2); const now = this.inside(P.pos);
    if (now !== R.in) { R.in = now; b.copy(P.pos); g.world.blast(b, 9, 13); g.fx.explode(b, 5, 0xffb070, R.d); g.fx.debris.burst(b, now ? c.copy(R.d).negate() : R.d, 20, 12, 0.4, 'stone', 0x9a948a); g.sound.play('stone', 1); g.sound.play('smash', 1); P.shake = Math.max(P.shake, 0.7); g.input.rumble(1, 160); g.goals.bump('walls'); } if (now && Math.random() < 0.5) g.fx.dust(P.pos, 4);
    for (const e of g.enemies.within(P.pos, 3.4)) if (!R.hit.has(e)) { R.hit.add(e); g.abilities.hit(e, 260 * g.abilities.mult('lab'), e.center, 'strike'); g.enemies.shove(e, R.d, 34); if (!e.dead) g.enemies.stun(e, 1.3); g.sound.play('smash', 1, e.center); }
    if ((R.t <= 0 && !now) || R.t < -3) { P.ram = null; P.mode = P.altitude > 1.6 ? 'boost' : 'ground'; P.grounded = P.mode === 'ground'; P.throttle = 0.5; if (P.mode === 'ground') P.vel.set(R.d.x * 14, 0, R.d.z * 14); }
  }
  // ---------------------------------------------------------------- another suit, in mid air
  can(id) { return this.g.save.skins.includes(id) && id !== this.g.save.skin; }
  call(id) {
    const { g } = this, P = g.player; if (!this.can(id) || P.dead > 0 || P.size > 1 || this.call_ || P.up) return g.abilities.deny(); if (this.wait > 0) return g.abilities.deny('The next suit is still on its way'); this.reveal(); const S = (this.S ??= new Suit(id, 'far')); S.unfuse(); S.setSkin(id); S.mat.envMap = P.suit.mat.envMap; S.mat.envMapIntensity = P.suit.mat.envMapIntensity; S.mat.needsUpdate = true;
    const base = g.world.base, from = base && base.at.distanceTo(P.pos) > 40 ? a.copy(base.at).sub(P.pos).normalize().multiplyScalar(95) : a.set(rand(-30, 30), 80, rand(-30, 30)); if (from.y < 12) from.y = 12; const order = ['chest', 'torso', 'legs', 'armL', 'armR', 'thighL', 'thighR', 'foreL', 'foreR', 'shinL', 'shinR', 'handL', 'handR', 'footL', 'footR', 'fin', 'head', 'face'], names = Object.keys(S.joints).filter((n) => S.joints[n].children.some((m) => m.isMesh && (m.material === S.mat || m.material === S.glow)) && P.suit.joints[n]).sort((x, y) => (order.indexOf(x) + 99) % 99 - (order.indexOf(y) + 99) % 99);
    this.call_ = { id, t: 0, bits: names.map((n, i) => { const o = new THREE.Group(); o.matrixAutoUpdate = false; for (const m of S.joints[n].children) if (m.isMesh && (m.material === S.mat || m.material === S.glow)) { const k = m.clone(); k.castShadow = false; k.frustumCulled = false; o.add(k); } this.root.add(o); return { o, n, at: 0.62 + i * 0.055, p: P.pos.clone().add(from).add(b.set(rand(-9, 9), rand(-7, 7), rand(-9, 9))), side: new THREE.Vector3(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).multiplyScalar(9), spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), on: false }; }) }; g.sound.play('legion', 0.8); g.sound.play('flyby', 0.8); g.hud.toast(`${SKINS[id].name} is on its way`, true);
  }
  drop() { for (const o of [...this.root.children]) o.removeFromParent(); this.call_ = null; }
  fly(dt) {
    const C = this.call_; if (!C) return; const { g } = this, P = g.player; C.t += dt; let left = 0; P.suit.root.updateMatrixWorld(true);
    for (const o of C.bits) { const J = P.suit.joints[o.n].matrixWorld, k = clamp(C.t / o.at), e = k * k * (2.2 - 1.2 * k); J.decompose(p0, q, s); if (k < 1) { left++; b.copy(o.p).lerp(p0, e).addScaledVector(o.side, Math.sin(e * Math.PI) * (1 - e)); q.slerp(c4.setFromAxisAngle(o.spin, C.t * 9), 1 - smooth(clamp((k - 0.55) / 0.45))); s.multiplyScalar(1.04); o.o.matrix.compose(b, q, s); if (dt > 0 && Math.random() < 0.6) g.fx.hot.emit(b, 0, 0, 0, 1, 0.75, 0.4, 0.09, 0.28, 0); } else { if (!o.on) { o.on = true; g.sound.play(o.n === 'head' || o.n === 'face' ? 'visor' : 'rack', 0.55, null, rand(0.9, 1.3)); g.fx.sparks(p0, 7, 0xffd9a0, 4, 0.06); P.shake = Math.max(P.shake, 0.09); g.input.rumble(0.25, 50); } o.o.matrix.copy(J).multiply(M.makeScale(1.03, 1.03, 1.03)); } o.o.matrixWorldNeedsUpdate = true; }
    if (left || C.t < C.bits.at(-1).at + 0.12) return; const id = C.id; this.drop(); this.wait = 6; g.wear(id, true); g.sound.play('power', 0.7); g.fx.ring(P.pos, 4, P.suit.glowHex, UP, 0.4); g.fx.flash(P.pos, 2.4, P.suit.glowHex, 0.18); g.hud.say(SKINS[id].name, `${g.input.label('KeyK')}  ${SIGN[id]?.[0] ?? ''}: ${(SIGN[id]?.[1] ?? '').toLowerCase()}`);
  }
  step(dt) {
    const { g } = this, P = g.player; this.wait = Math.max(0, (this.wait ?? 0) - dt); this.gold = Math.max(0, this.gold - dt); if (P.dead > 0) { this.reveal(); this.mend = 0; P.ram = null; return; } if (g.input.hit('KeyK')) this.use();
    if (this.mend > 0) { this.mend -= dt; P.hp = Math.min(P.st.hp, P.hp + P.st.hp * 0.14 * dt); if (Math.random() < 0.5) g.fx.hot.emit(a.copy(P.pos).add(b.set(rand(-0.5, 0.5), rand(-0.9, 0.8), rand(-0.5, 0.5))), 0, 1.2, 0, 0.4, 1, 0.6, 0.05, 0.6, 0); }
    if (this.hidden > 0) { this.hidden -= dt; if (this.hidden <= 0) { this.hidden = 0.001; this.reveal(); } for (const e of g.enemies.alive) { e.cd = Math.max(e.cd ?? 0, 0.6); if (e.cd2 !== undefined) e.cd2 = Math.max(e.cd2, 0.6); } if (Math.random() < 0.2) g.shots.breakLock(999); }
    if (P.sonic > 0) { P.sonic = Math.max(0, P.sonic - dt); if (P.mode !== 'boost') P.sonic = 0; P.throttle = 1; if ((this.boom = (this.boom ?? 0) - dt) <= 0) { this.boom = 0.28; const d = a.copy(P.vel).normalize(); g.fx.ring(P.pos, 8, 0xdfeaff, d, 0.4); for (const e of g.enemies.within(P.pos, 13)) { g.abilities.hit(e, 90, e.center, 'strike'); g.enemies.shove(e, b.copy(e.center).sub(P.pos).normalize(), 26); if (!e.boss) g.enemies.stun(e, 0.9); } } }
  }
  render(dt) { this.fly(dt); }
}
const c4 = new THREE.Quaternion();
