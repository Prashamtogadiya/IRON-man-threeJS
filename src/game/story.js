import { has } from '../core/depot.js';
import * as THREE from 'three';
import { SQUADS } from '../config.js';
import { CHAPTERS } from '../core/lines.js';
import { clamp, rand } from '../core/util.js';
import { store } from '../core/save.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), DOWN = { x: 0, y: -1, z: 0 };

/** Six chapters, one per world. A chapter is a list of steps; falling in battle starts the current step again. */
export class Story {
  constructor(game) { this.g = game; this.ch = null; this.group = new THREE.Group(); game.scene.add(this.group); this.build(); }
  get active() { return !!this.ch; }
  done(id) { return this.g.save.story.includes(id); }
  get next() { return CHAPTERS.find((c) => !this.done(c.id)) ?? null; }
  open(id) { const i = CHAPTERS.findIndex((c) => c.id === id); return i === 0 || this.done(CHAPTERS[i - 1].id) || this.done(id); }
  build() {
    const col = (c, h) => { const g = new THREE.CylinderGeometry(1, 1, h, 20, 1, true); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c) }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float t; void main(){ float a=pow(1.-u.y,2.2)*.5+smoothstep(.02,.0,abs(fract(u.y*6.-t*.4)-.5)-.47)*.25*(1.-u.y); gl_FragColor=vec4(c*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; this.group.add(m); return m; };
    this.goal = col(0x5aff9a, 26); this.goal.scale.set(4, 1, 4); const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.42, metalness: 0.85 }), glow = this.hot = new THREE.MeshBasicMaterial({ color: 0xff8a40 }), add = (o, geo, m, y, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(0, y, z); q.castShadow = q.receiveShadow = m === steel; o.add(q); return q; };
    // the rift anchor: a ring of fins round a spinning core
    const A = this.anchor = new THREE.Group(); add(A, new THREE.CylinderGeometry(2.1, 2.7, 0.7, 24), steel, 0.35); add(A, new THREE.CylinderGeometry(1.1, 1.6, 1.4, 16), steel, 1.3); for (let i = 0; i < 6; i++) { const f = add(A, new THREE.BoxGeometry(0.24, 3.4, 0.9), steel, 2.1); const a = (i / 6) * 6.283; f.position.x = Math.cos(a) * 1.9; f.position.z = Math.sin(a) * 1.9; f.rotation.y = -a; f.rotation.z = Math.cos(a) * 0.12; } this.ring = add(A, new THREE.TorusGeometry(1.15, 0.12, 12, 40), glow, 3.3); this.core = add(A, new THREE.IcosahedronGeometry(0.5, 2), glow, 3.3); A.visible = false; this.group.add(A);
    // a pylon: a leaning spike with a hot seam
    this.pylons = Array.from({ length: 4 }, () => { const o = new THREE.Group(); add(o, new THREE.CylinderGeometry(0.25, 1.5, 11, 6), steel, 5.5); add(o, new THREE.CylinderGeometry(1.9, 2.6, 0.9, 8), steel, 0.4); add(o, new THREE.OctahedronGeometry(1.1, 0).scale(1, 1.9, 1), glow, 12.4); for (let i = 0; i < 4; i++) add(o, new THREE.TorusGeometry(1.32 - i * 0.24, 0.09, 8, 24).rotateX(Math.PI / 2), glow, 2.2 + i * 2.2); o.visible = false; this.group.add(o); return { o, p: new THREE.Vector3(), hp: 0 }; });
  }
  // ---------------------------------------------------------------- running a chapter
  start(id) { const { g } = this, c = CHAPTERS.find((x) => x.id === id); if (!c) return; if (!g.cast.every(has)) return g.when(g.cast, () => this.start(id)); g.modes?.stop(); this.want = c; if (g.world.id !== c.world) g.travel(c.world); else { g.respawn(); g.play(); this.begin(); } }
  /** Called when a world has been entered. */
  begin() { const c = this.want; if (!c || this.g.world.id !== c.world) return; this.want = null; this.g.save.tut = 99; this.ch = c; this.i = -1; this.g.hud.boss(c.name, `Chapter ${CHAPTERS.indexOf(c) + 1}`); this.pause = 3.2; this.g.director.reset(1e9); }
  /** The step being played. None in the short pause before a chapter begins or a step starts again. */
  get step_() { return this.pause > 0 ? null : this.ch?.steps[this.i] ?? null; }
  advance() { this.tidy(); this.i++; const s = this.step_; if (!s) return this.finish(); if (s.say) this.g.voice.talk(s.say); this.enter(s); this.g.goals.dirty = true; }
  tidy() { const P = this.g.world.people; this.goal.visible = this.anchor.visible = false; for (const p of this.folk ?? []) P?.remove(p.who); this.folk = []; this.carry = null; for (const p of this.pylons) { p.o.visible = false; p.hp = 0; this.solid(p, false); } if (this.g.player?.suit.act?.name === 'cradle') this.g.player.suit.act = null; this.at = null; this.fire = null; this.wait = 0; this.waves = null; }
  stop(quiet) { if (!this.ch && !this.want) return; this.g.scenes?.stop(); this.g.lens?.end(true); this.tidy(); this.ch = null; this.want = null; this.pause = 0; this.g.voice.skip(); this.g.director.reset(8); if (!quiet) this.g.hud.say('Chapter left', 'Start it again from the Story page'); }
  finish() {
    const { g } = this, c = this.ch, first = !this.done(c.id), pay = first ? c.pay : Math.round(c.pay * 0.35); this.ch = null; if (first) g.save.story.push(c.id); g.save.credits += pay; g.goals.bump('chapters'); store(g.save); g.sound.play('win'); g.hud.cash(); g.hud.banner(`${c.name} complete`, first ? 'Two skill points' : 'Played again', pay); if (first && c.id === 'c2') g.hud.banner('Vesper joins you', `Call her with ${g.input.label('KeyN')}`); if (first && c.id === 'c6') { g.save.skins.includes('regent') || g.save.skins.push('regent'); store(g.save); g.hud.banner('New suit', 'Vael\'s own armor, repaired'); } g.world.people?.cheer(g.player.pos, 90); g.director.reset(14);
  }
  /** After a fall: the same step from its beginning. */
  retry() { if (!this.ch) return; if (this.ch.steps[this.i]?.do === 'lose') { this.g.director.reset(1e9); this.pause = 1.2; this.tidy(); return; } /* he was going to lose anyway */ this.g.director.reset(1e9); this.i--; this.pause = 1.5; this.tidy(); }
  spot(kind) {
    const { g } = this, W = g.world, P = g.player.pos; if (kind === 'roof') { const l = W.buildings.filter((b) => !b.ghost && !b.round && b.y + b.sy > 28 && b.y + b.sy < 75 && b.sx > 15 && b.sz > 15 && Math.hypot(b.x - P.x, b.z - P.z) > 90 && Math.hypot(b.x - P.x, b.z - P.z) < 330 && !W.buildings.some((o) => o !== b && o.y >= b.y + b.sy - 1 && Math.abs(o.x - b.x) < (o.sx + b.sx) / 2 - 1 && Math.abs(o.z - b.z) < (o.sz + b.sz) / 2 - 1)); const b = l[Math.floor(rand(l.length))]; if (b) return new THREE.Vector3(b.x, 300 - g.physics.cast({ x: b.x, y: 300, z: b.z }, DOWN, 299), b.z); }
    const s = W.spawnPoint(P, kind === 'far' ? 160 : 70, kind === 'far' ? 300 : 150); return new THREE.Vector3(s.x, this.ground(s.x, s.z, 260), s.z);
  }
  ground(x, z, from = 60) { const h = this.g.physics.height(x, z); return h + from - Math.min(from, this.g.physics.cast({ x, y: h + from, z }, DOWN, from)); }
  solid(p, on) { const F = this.g.physics; if (on) { p.w = F.world; p.c = F.cylinder(p.p.x, p.p.y + 6, p.p.z, 6, 1.2); } else if (p.c) { if (p.w === F.world) F.world.removeCollider(p.c, false); p.c = null; } }
  enter(s) {
    const { g } = this, W = g.world; if (s.do === 'go') { this.at = this.spot(s.at); this.place = this.at.clone(); this.goal.visible = true; this.goal.position.copy(this.at); this.fire = s.at === 'roof' ? this.at.clone() : null; if (s.at === 'street') { this.anchor.visible = true; this.anchor.position.copy(this.at); this.goal.visible = false; } }
    else if (s.do === 'rescue') {
      const c = this.place ?? this.spot('far'); this.folk = []; W.crew?.(); for (let i = 0; i < s.n; i++) { let x, z, y, k = 0; do { const a = (i / s.n) * 6.283 + rand(0.8) + k, d = W.wild || c.y < 12 ? 5 + rand(6) : 3.5 + rand(2.5); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; y = c.y + 3 - Math.min(9, g.physics.cast({ x, y: c.y + 3, z }, DOWN, 9)); } while (Math.abs(y - c.y) > 2 && k++ < 9); const who = W.people?.add(x, y, z, i % 2 ? 'cower' : 'cheer'); if (who) this.folk.push({ who, p: new THREE.Vector3(x, y, z), safe: false }); }
      const q = W.wild ? null : W.crossing(c.x + 20, c.z + 20), e = q ? { x: q.x + 13.5, z: q.z + 13.5 } : { x: c.x + 60, z: c.z + 30 }; this.at = new THREE.Vector3(e.x, this.ground(e.x, e.z, 3), e.z); this.goal.visible = true; this.goal.position.copy(this.at); this.need = this.folk.length; this.home = 0; if (c.y > 12) this.fire = c.clone(); if (!this.need) this.wait = 0.1;
    } else if (s.do === 'fight') { this.pend = s.type; this.pendT = s.say ? 2.2 : 0.8; }
    else if (s.do === 'runner') { this.wait = 0; this.pendT = 3; }
    else if (s.do === 'defend') { const c = this.place ?? this.spot('street'); this.place = c; this.anchor.visible = true; this.anchor.position.copy(c); this.at = c.clone(); this.hp = 1; this.heat = 0; this.waves = s.waves.slice(); this.pendT = 3; this.total = s.waves.length; }
    else if (s.do === 'pylons') { let n = 0; for (const p of this.pylons) { const q = g.world.spawnPoint(g.player.pos, 90 + n * 30, 190 + n * 40); p.p.set(q.x, this.ground(q.x, q.z), q.z); p.o.position.copy(p.p); p.o.rotation.set(rand(-0.12, 0.12), rand(6), rand(-0.12, 0.12)); p.o.visible = true; p.hp = p.max = 420; this.solid(p, true); n++; } this.pendT = 5; this.ran = false; }
    else if (s.do === 'talk') this.wait = 0.5;
    else if (s.do === 'film') { g.enemies.clear(); g.scenes.play(s.scene); this.wait = 0.4; }
    else if (s.do === 'lose') { this.pend = s.type; this.pendT = 0.6; this.t = 0; this.ran = false; }
  }
  /** What the marker on the screen points at. */
  get marker() {
    const s = this.step_; if (!s) return null; if (s.do === 'go') return { p: v.copy(this.at).setY(this.at.y + 2).clone(), name: s.name }; if (s.do === 'rescue') { if (this.carry) return { p: this.at.clone().setY(this.at.y + 2), name: 'Medics' }; const f = this.near(); return f && { p: f.p.clone().setY(f.p.y + 2.2), name: 'Pick up' }; }
    if (s.do === 'defend' && this.waves?.length + this.g.director.foes.length > 0 && !this.g.director.foes.some((e) => !e.dead)) return { p: this.at.clone().setY(this.at.y + 5), name: 'Anchor' }; if (s.do === 'pylons') { const p = this.pylons.filter((q) => q.hp > 0).sort((a, b) => a.p.distanceToSquared(this.g.player.pos) - b.p.distanceToSquared(this.g.player.pos))[0]; return p && { p: p.p.clone().setY(p.p.y + 8), name: 'Pylon' }; } return null;
  }
  near() { const P = this.g.player.pos; return this.folk.filter((f) => !f.safe).sort((a, b) => a.p.distanceToSquared(P) - b.p.distanceToSquared(P))[0]; }
  /** Short text for the goals panel: [title, line, progress]. */
  get panel() {
    const s = this.step_, D = this.g.director; if (!this.ch) return null; if (!s) return [this.ch.name, 'Getting ready', 0]; const T = { go: [s.name, 'Fly to the marker'], rescue: [s.name, this.carry ? 'Take them to the green light and slow down' : `${this.home} of ${this.need} safe. Touch someone to pick them up`], fight: [SQUADS[s.type]?.[0], D.state === 'fight' || D.state === 'warn' ? SQUADS[s.type]?.[1] : 'They are coming'], runner: [s.name, 'Boost and touch it'], film: [this.ch.name, 'Any key skips the scene'], lose: ['Vael', 'Hold out against him'], defend: [s.name, `Wave ${this.total - (this.waves?.length ?? 0)} of ${this.total}. Anchor at ${Math.round(this.hp * 100)}%`], pylons: [s.name, `${this.pylons.filter((p) => p.hp > 0).length} left. Shoot them, punch them or throw something`], talk: ['Listen', ''] }[s.do]; return [...T, this.i / this.ch.steps.length];
  }
  step(dt) {
    if (!this.ch) return; const { g } = this, s = this.step_, P = g.player, D = g.director; if (this.pause > 0) { if ((this.pause -= dt) <= 0) this.advance(); return; } if (!s || P.dead > 0) return;
    if (this.wait > 0 && s.do !== 'talk' && s.do !== 'film') { if ((this.wait -= dt) <= 0) this.advance(); return; }
    if (s.do === 'go') { if (Math.hypot(P.pos.x - this.at.x, P.pos.z - this.at.z) < 11 && Math.abs(P.pos.y - this.at.y) < 14) { g.sound.play('ring'); this.advance(); } }
    else if (s.do === 'talk') { if (!g.voice.busy && (this.wait -= dt) <= 0) this.advance(); }
    else if (s.do === 'film') { if (!g.scenes.on && !g.lens.live && (g.save.opt.film !== false || !g.voice.busy) && (this.wait -= dt) <= 0) this.advance(); }
    else if (s.do === 'lose') { // nobody wins this one: he only shows what he can do
      if (this.pend) { if ((this.pendT -= dt) <= 0) { D.open(this.pend, { x: P.pos.x - Math.sin(P.yaw) * 26, z: P.pos.z - Math.cos(P.yaw) * 26 }); D.t = Math.min(D.t, 0.6); this.pend = null; } return; } const e = D.foes.find((x) => x.boss && !x.dead); if (!e && (D.state === 'calm' || this.ran) && (this.gone = (this.gone ?? 0) + dt) > 2.5) { this.gone = 0; D.reset(1e9); this.wait = 0.5; } /* he is gone, whatever happened: go on */ if (e) { this.gone = 0; this.ran = true; this.t += dt; e.floor = 0.7; if (this.t > s.secs || P.hp < P.st.hp * 0.32) { g.fx.explode(P.pos, 4, 0xff5a40); g.sound.play('smash', 1); g.sound.play('blink', 1, e.center); P.hp = Math.max(1, P.st.hp * 0.12); P.hurtT = 0; g.enemies.clear(); g.shots.clear(); D.reset(1e9); if (P.mode !== 'ground') { P.mode = 'air'; P.vel.set(0, -14, 0); } this.wait = 0.9; } }
    }
    else if (s.do === 'fight') {
      if (this.pend) { if ((this.pendT -= dt) <= 0) { D.open(this.pend); this.pend = null; this.ran = true; } } else if (s.until && D.state === 'fight') { const e = D.foes.find((x) => x.boss); if (e && e.hp < e.max * s.until) { g.fx.explode(e.center, 5, 0xff5a40); g.sound.play('blink', 1, e.center); e.dead = 1; e.hp = 0; g.enemies.clear(); D.reset(1e9); this.ran = false; this.wait = 1.6; } }
      else if (this.ran && D.state === 'calm') { this.ran = false; D.t = 1e9; this.wait = 1.4; }
    } else if (s.do === 'rescue') {
      if (this.carry) { const c = this.carry, S = P.suit; S.core.getWorldPosition(v); const f = P.facing; c.who.x = P.rpos.x + Math.sin(f) * 0.42; c.who.z = P.rpos.z + Math.cos(f) * 0.42; c.who.y = P.rpos.y - 0.72; c.who.yaw = f + Math.PI; c.p.set(c.who.x, c.who.y, c.who.z); if (Math.hypot(P.pos.x - this.at.x, P.pos.z - this.at.z) < 5.5 && Math.abs(P.pos.y - this.at.y) < 5 && P.vel.length() < 14) { this.carry = null; P.suit.act = null; c.safe = true; this.home++; const a = this.home * 1.7; c.who.x = this.at.x + Math.cos(a) * 2.2; c.who.z = this.at.z + Math.sin(a) * 2.2; c.who.y = this.at.y; c.who.want = 'cheer'; c.who.yaw = P.facing + Math.PI; c.p.set(c.who.x, c.who.y, c.who.z); g.sound.play('catch'); g.goals.bump('rescued'); g.hud.toast(`${this.home} of ${this.need} safe`, true); if (this.home >= this.need) this.wait = 1.6; } }
      else { const f = this.near(); if (f && f.p.distanceTo(P.pos) < 2.6) { this.carry = f; f.who.want = 'idle'; P.suit.act = { name: 'cradle', t: 0, d: 1e9 }; g.sound.play('servo'); g.hud.toast('Hold on tight', true); P.energy = P.st.energy; } }
    } else if (s.do === 'runner') { if (this.pendT > 0) { if ((this.pendT -= dt) <= 0) { g.events.start('runner'); this.ran = true; this.c0 = g.goals.s.couriers ?? 0; } } else if (!g.events.active) { if ((g.goals.s.couriers ?? 0) > this.c0) this.wait = 1.5; else { g.hud.toast('It got away. Another one is leaving'); this.pendT = 4; } } }
    else if (s.do === 'defend') {
      const foes = g.enemies.alive; let near = 0; for (const e of foes) if (Math.hypot(e.pos.x - this.at.x, e.pos.z - this.at.z) < 11 + e.radius) near++; this.hp = clamp(this.hp - near * dt * 0.011 + (near ? 0 : dt * 0.008)); this.heat = near; if (this.hp <= 0) { g.fx.explode(this.at, 9, 0xff8a40); g.sound.play('boom', 1, this.at); g.enemies.clear(); D.reset(1e9); g.hud.say('The anchor was lost', 'Try again', true); return this.retry(); }
      if (D.state === 'calm') { if ((this.pendT -= dt) <= 0) { if (this.waves.length) { D.open(this.waves.shift()); this.pendT = 2.5; } else { g.fx.ring(this.at, 60, 0xffc080, undefined, 1.4); g.sound.play('power'); D.t = 1e9; this.wait = 1.5; } } }
    } else if (s.do === 'pylons') { if (!this.ran && (this.pendT -= dt) <= 0) { this.ran = true; D.open('swarm'); } if (!this.pylons.some((p) => p.hp > 0) && (!this.ran || D.state === 'calm')) { D.t = 1e9; this.wait = 1.4; } }
  }
  /** Shots, blasts and fists reach the pylons through here. */
  strike(at, r, dmg) { if (this.step_?.do !== 'pylons') return false; let hit = false; for (const p of this.pylons) { if (p.hp <= 0) continue; const y = clamp(at.y, p.p.y, p.p.y + 14); if (Math.hypot(at.x - p.p.x, at.y - y, at.z - p.p.z) > r + 1.7) continue; hit = true; p.hp -= dmg; const { g } = this; g.hud.mark(p.hp <= 0); g.hud.number(at, dmg); if (p.hp <= 0) { p.o.visible = false; g.fx.explode(v.copy(p.p).setY(p.p.y + 5), 9, 0xff9a50); g.fx.explode(w.copy(p.p).setY(p.p.y + 12), 6, 0xffc070); g.sound.play('boom', g.near(p.p, 240), p.p); g.world.blast(p.p, 14, 11); g.slow(0.35); this.solid(p, false); } } return hit; }
  render(dt, t) {
    if (!this.ch) return; this.goal.material.uniforms.t.value = t; const { g } = this, n = 1.4 + Math.sin(t * 3) * 0.5; this.hot.color.setRGB(3 * n, 1.25 * n, 0.4 * n); if (this.anchor.visible) { this.ring.rotation.set(t * 1.3, t * 0.9, 0); this.core.rotation.y = t * 2; this.core.scale.setScalar(1 + Math.sin(t * 5) * 0.12); }
    if (this.fire && dt > 0) for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.6; v.set(this.fire.x + Math.cos(a) * 7.5 + rand(-1.4, 1.4), this.fire.y + 0.2, this.fire.z + Math.sin(a) * 7.5 + rand(-1.4, 1.4)); if (Math.random() < 0.7 * g.fx.scale) g.fx.fireAt(v, 1.7); }
    if (this.carry) { const f = g.player.facing, p = g.player.rpos, c = this.carry.who; c.x = p.x + Math.sin(f) * 0.42; c.z = p.z + Math.cos(f) * 0.42; c.y = p.y - 0.72; }
  }
}
