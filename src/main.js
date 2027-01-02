import { shimmer } from './fx/haze.js';
import './style.css';
import * as THREE from 'three';
import { inject } from '@vercel/analytics';
import { STEP } from './config.js';
import { Physics } from './core/physics.js';
import { Input } from './core/input.js';
import { Quality } from './core/quality.js';
import { Sound } from './core/audio.js';
import { load, store } from './core/save.js';
import { photos, provide } from './core/assets.js';
import { again, foe, has, need, rest, setLow } from './core/depot.js';
import { foes } from './enemies/flesh.js';
import { WORLDS, SQUADS, SKINS } from './config.js';
import { World } from './world/world.js';
import { Suit } from './player/suit.js';
import { Wheel, SuitWheel } from './ui/wheel.js';
import { Signature } from './player/signature.js';
import { Signals } from './ui/signals.js';
import { Lock } from './player/lock.js';
import { Player } from './player/player.js';
import { Abilities } from './player/abilities.js';
import { Enemies } from './enemies/enemies.js';
import { Director } from './enemies/director.js';
import { Shots } from './fx/shots.js';
import { Missiles } from './fx/missiles.js';
import { FX } from './fx/fx.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Goals } from './game/goals.js';
import { Events } from './game/events.js';
import { Story } from './game/story.js';
import { Modes } from './game/modes.js';
import { Calls } from './game/calls.js';
import { Scenes } from './game/scenes.js';
import { Skills } from './game/skills.js';
import { Ally } from './player/ally.js';
import { Voice } from './core/voice.js';
import { Photo } from './ui/photo.js';
import { smooth } from './core/util.js';
import { Lens } from './core/lens.js';

const P0 = new THREE.Vector3();
class Game {
  data = { SQUADS };
  async init() {
    this.physics = await Physics.init(); this.save = load(); this.state = 'title';
    const canvas = document.getElementById('view'); this.input = new Input(canvas); this.sound = new Sound(); this.sound.volume = this.save.opt.volume; this.sound.music = this.save.opt.music; this.sound.effects = this.save.opt.effects; this.input.opt = this.save.opt; this.input.setKeys(this.save.opt.keys); this.voice = new Voice(this);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 7600); this.scene.add(this.camera);
    this.quality = new Quality(canvas); this.quality.opt = this.save.opt; this.quality.tooMuch = (n) => this.tooMuch(n); await this.quality.ready; this.quality.apply(this.save.opt.quality, this.scene, this.camera);
    const m = document.getElementById('menu'); m.className = 'on'; m.innerHTML = '<div class="page"><h1>Riftward</h1><p id="ld">Loading worlds</p><div class="bar load"><i id="lb"></i></div></div>'; const say = (t) => { const e = document.getElementById('ld'); if (e) e.textContent = t; };
    Suit.light = !this.quality.tier.detail && !this.quality.renderer.isWebGPURenderer; this.sizeUi(); if (!WORLDS[this.save.world]) this.save.world = 'prime'; setLow(!this.quality.tier.detail); await provide(this.save.world, !this.quality.tier.detail, (k) => { say(`Loading ${WORLDS[this.save.world].name}, ${Math.round(k * 100)}%`); const b = document.getElementById('lb'); if (b) b.style.transform = `scaleX(${k})`; });
    this.skills = new Skills(this); this.goals = new Goals(this); this.fx = new FX(this.scene, this.physics); this.fx.g = this; this.fx.scale = this.quality.tier.particles; this.fx.debris.build(this.quality.tier.detail); this.shots = new Shots(this); this.missiles = new Missiles(this); this.enemies = new Enemies(this); this.director = new Director(this); this.lens = new Lens(this); this.player = new Player(this); this.player.suit.setDetail(this.quality.tier.detail); this.abilities = new Abilities(this); this.hud = new Hud(this); this.sign = new Signature(this); this.wheel = new Wheel(this).build(); this.suits = new SuitWheel(this).build(); this.lock = new Lock(this); this.signals = new Signals(this); this.menu = new Menu(this); this.events = new Events(this); this.calls = new Calls(this); this.story = new Story(this); this.scenes = new Scenes(this); this.modes = new Modes(this); this.ally = new Ally(this); this.photo_ = new Photo(this); this.player.fp = !!this.save.opt.helmet; this.fx.flashK = this.save.opt.flash;
    this.acc = 0; this.slowT = 0; this.last = performance.now(); this.load(this.save.world); await this.quality.warm?.(); this.menu.show('title'); this.sound.fetch(); this.stock = rest(this.foesOf(this.save.world)); this.stock?.then(() => this.breed()); // everything else comes while the title is on the screen and the first minutes are played
    this.input.onLockLost = () => { if (this.state === 'play') this.menuPage('pause'); else if (this.state === 'photo') this.photo_.close(); };
    this.input.onKey = (c) => {
      if (this.state === 'photo') { if (c === 'Escape') { this.photo_.close(); return true; } return false; }
      if (this.state === 'play') { if (c === 'KeyO') { this.photo_.open(); return true; } if (c === 'KeyB') { this.menuPage('shop'); return true; } if (c === 'KeyM' || (c === 'Enter' && this.atGate)) { this.menuPage('verse'); return true; } if (c === 'Escape' || c === 'KeyP') { this.menuPage('pause'); return true; } }
      const arrow = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[c]; if (arrow && this.state !== 'play' && this.menu.page && document.activeElement?.tagName !== 'SELECT') { this.menu.pad(arrow); return true; }
      if (c === 'Escape' && this.state !== 'play' && this.menu.page && this.state !== 'warp') { if (this.state !== 'title') this.play(); else if (this.menu.page !== 'title') this.menuPage('title'); return true; } else if (this.state !== 'title' && ((c === 'KeyB' && this.menu.page === 'shop') || (c === 'KeyM' && this.menu.page === 'verse'))) { this.play(); return true; }
      return false;
    };
    addEventListener('resize', () => { this.quality.resize(); this.sizeUi(); });
    this.quality.renderer.domElement.addEventListener('click', () => { if ((this.state === 'play' || this.state === 'photo') && !this.input.locked) this.input.lock(); });
    this.quality.renderer.setAnimationLoop((t) => this.frame(t));
  }
  /** Groups of files that the monsters of a world are made from. */
  foesOf(id) { const d = WORLDS[id], l = new Set(); for (const k of [...Object.keys(d.bias), ...d.boss]) for (const [t] of SQUADS[k]?.[2] ?? []) for (const x of foe(t)) l.add(x); return [...l]; }
  /** Does something as soon as these files are here. Mostly that is at once. */
  when(ids, fn) { const l = ids.filter((x) => !has(x)); if (!l.length) return fn(); const f = document.getElementById('flash'), was = this.state; this.state = 'warp'; this.menu.hide(); f.style.opacity = 1; const say = (k) => (f.textContent = `Getting ready, ${Math.round(k * 100)}%`); say(0); need(l, say).then(() => { f.style.opacity = 0; this.state = was; fn(); }, () => { f.style.opacity = 0; this.state = was; this.menuPage(was === 'title' ? 'title' : 'pause'); this.hud.toast('No connection. Try again'); }); }
  /** All files are there. While a title or menu is on the screen, one of each monster of this world is built and shown to the graphics driver, so that the first rift does not stop the game. */
  breed() {
    if (!this.quality.warmer) return; let r = null, age = 0, home = '';
    setInterval(() => {
      const { rigs } = this.enemies, Q = this.quality, W = Q.warmer, d = WORLDS[this.world.id]; if (r) { if (r.root.parent !== this.scene) r = null; else if (home !== this.world.id) { r.root.removeFromParent(); r.dispose(); r = null; } else if (++age < 2) return; else if (age === 2) return W.find(this.scene); else if (W.list.length && this.state !== 'play') return; else { rigs.give(r); r.root.visible = true; r = null; } }
      if (this.state !== 'title' && this.state !== 'menu') return; const all = Object.keys(d.bias).flatMap((k) => (SQUADS[k]?.[2] ?? []).map(([x]) => x)), t = [...new Set([...['skitter', 'trooper', 'tick', 'vulture', 'dart'].filter((x) => all.includes(x)), ...all])].find((x) => !rigs.known.has(x) && foe(x).every((f) => has(f))); if (!t) return;
      rigs.known.add(t); r = rigs.make(t, home = this.world.id); r.root.visible = false; this.scene.add(r.root); age = 0; Q.prepare(r.root);
    }, 200);
  }
  /** All monsters: chapters and challenges use any of them. */
  get cast() { return [...new Set(Object.values(SQUADS).flatMap((q) => q[2].flatMap(([t]) => foe(t))))]; }
  load(id) {
    if (!WORLDS[id]) id = 'prime';
    this.lens?.end(true); this.enemies.clear(true); this.shots.clear(); this.events.clear(); this.calls.clear(); this.ally?.reset(); if (this.story && this.story.ch) this.story.stop(true); if (this.modes?.kind) { this.modes.kind = null; } this.world?.dispose(); this.fx.beam.visible = false;
    this.physics.reset(WORLDS[id].gravity); this.world = new World(id, this.scene, this.physics, this.quality, photos[id]); this.world.game = this; this.fx.clear(); this.fx.world = this.world; this.sound.setWorld(id); this.fx.dustC = { sand: 0xd2a06c, ash: 0x7a6053, ice: 0xe6eef4 }[this.world.def.land?.type] ?? (this.world.def.land ? 0x6f66a0 : 0);
    this.fx.sunC.set(this.world.def.sky.sun).multiplyScalar(this.world.def.sun > 1.5 ? 1 : 0.32); this.player.spawn(); this.abilities.reset(); this.sign.reset(); this.director.reset(); this.goals.setWorld(this.world); this.hud.setWorld(this.world); this.save.world = id; store(this.save);
    this.player.suit.setSky(this.scene.environment, 0.7 + this.world.def.env * 0.95); this.player.render(0, 1, this.camera);
    foes.upload = (t) => this.quality.renderer.initTexture(t); const { rigs } = this.enemies, r = has('foe:skitter') ? rigs.make('skitter', id) : null; rigs.ready = (o) => this.quality.prepare?.(o); if (r) { r.anim(0, { spd: 0 }, 0.016); this.scene.add(r.root); } if (this.quality.begin) this.quality.begin(); else this.quality.renderer.compile(this.scene, this.camera); if (r) rigs.give(r); this.quality.warmer?.find(this.scene); // the first monster to appear must not stop the game
  }
  /** Everything that depends on the chosen quality, except the world itself. id: the world whose files are needed. */
  async suitQuality(id) { this.lower = false; this.quality.apply(this.save.opt.quality, this.scene, this.camera); const small = !this.quality.tier.detail; setLow(small); await provide(id, small); if (!small) await again(); this.fx.scale = this.quality.tier.particles; this.fx.debris.build(this.quality.tier.detail); this.fx.debris.bodies = this.quality.tier.detail ? 46 : 16; Suit.light = small && !this.quality.renderer.isWebGPURenderer; Suit.all = Suit.all.filter((s) => s.deref()); for (const s of Suit.all) s.deref()?.setDetail(!small); }
  /** Auto was too much for this card. Rebuilding the world takes a moment, so it happens on the way to the next one, or at the next start. */
  tooMuch(name) { this.save.opt.auto = name; store(this.save); this.lower = true; this.hud.toast(`This is a lot for your graphics card. From the next world on, graphics are set to ${name}`); }
  async setQuality() { await this.suitQuality(this.world.id); const p = this.player.pos.clone(); this.load(this.world.id); this.player.pos.set(p.x, Math.max(p.y, this.physics.height(p.x, p.z) + 1), p.z); this.player.prev.copy(this.player.pos); this.player.char.teleport(this.player.pos); }
  /** The first start of a session shows the suit closing round its pilot. Any key or click skips it. */
  begin() { if (this.state !== 'title' || this.dressed) return this.play(); this.dressed = true; this.sound.start(); this.input.lock(); this.menu.hide(); this.hud.root.hidden = true; const P = this.player; P.suitUp(4.2); this.cine = { t: 0, d: 4.5, yaw: P.facing, skip: false }; this.state = 'cine'; this.input.clear(); this.input.active = true; }
  /** Camera of the suit-up scene: close to the reactor, back to see the armour run over arms and legs, then up to the face as it closes. */
  scene_(dt) {
    const C = this.cine, P = this.player, c = this.camera; C.t += dt; const k = Math.min(1, C.t / C.d), p = P.rpos, K = [[0, 0.5, 0.95, 0.58, 0.52, 34], [0.17, 0.42, 1.2, 0.56, 0.5, 34], [0.5, -0.5, 3.4, 0.2, -0.04, 38], [0.72, -0.6, 2.5, 0.55, 0.36, 36], [0.92, -0.32, 1.3, 0.88, 0.8, 28], [1, -0.26, 1.24, 0.89, 0.81, 28]]; // time, angle, distance, height, height looked at, lens
    let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++; const q = smooth((k - K[i][0]) / (K[i + 1][0] - K[i][0])), [, turn, d, h, look, fov] = K[i].map((x, n) => x + (K[i + 1][n] - x) * q), a = C.yaw + turn, at = { x: Math.sin(a), y: 0, z: Math.cos(a) }, r = this.physics.castBall({ x: p.x, y: p.y + h, z: p.z }, at, d);
    c.position.set(p.x + at.x * r, Math.max(p.y + h + 0.04, this.physics.height(p.x + at.x * r, p.z + at.z * r) + 0.15), p.z + at.z * r); c.lookAt(p.x, p.y + look, p.z); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); P.suit.root.visible = true;
    if (C.t > C.d + 0.25 || (C.t > 0.35 && this.input.pressed.size)) { if (P.up) { P.up = null; P.suit.build.value = 1; P.suit.visorTo = 0; P.suit.act = null; } this.cine = null; const held = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'].filter((k) => this.input.keys.has(k)); this.play(); for (const k of held) this.input.keys.add(k); }
  }
  play() { if (this.view) { this.player.yaw = this.view[0]; this.player.pitch = this.view[1]; this.view = null; } else if (this.state === 'title' || this.state === 'cine') { this.player.yaw = 0; this.player.pitch = -0.05; this.player.facing = Math.PI; }
    if (this.state === 'title' || this.state === 'cine' || this.showcase) this.blendFrom(1.1); this.sound.start(); if (!this.greeted) { this.greeted = true; setTimeout(() => this.voice.say('boot'), 900); } this.state = 'play'; this.menu.hide(); this.hud.root.hidden = false; this.input.clear(); this.input.active = true; this.last = performance.now(); this.acc = 0; this.input.lock(); }
  /** Text and panels keep the same share of the screen on any monitor. */
  sizeUi() { const k = Math.min(1.9, Math.max(0.72, Math.min(innerHeight / 740, innerWidth / 1240))), s = document.documentElement.style; s.setProperty('--ui', k.toFixed(3)); s.setProperty('--hud', (k * this.save.opt.hud).toFixed(3)); }
  /** Glide the camera from where it is now to where it should be, over t seconds. */
  blendFrom(t) { const B = this.blend ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0 }; B.p.copy(this.camera.position); B.q.copy(this.camera.quaternion); B.t = B.d = t; }
  /** The suit stands in view behind the title and the workshop. */
  get showcase() { return this.state === 'title' || (this.state === 'menu' && this.menu?.page === 'shop'); }
  menuPage(p) { if (this.state === 'play') this.view = [this.player.yaw, this.player.pitch]; const fromTitle = this.state === 'title'; this.state = fromTitle ? 'title' : 'menu'; this.input.active = false; this.input.clear(); this.hud.root.hidden = true; this.menu.show(p); this.input.unlock(); this.sound.loops(0, 0, false); this.sound.flights([], P0); if (this.sound.ctx) this.sound.setMood('calm'); }
  /** Change suit, paying for it first if it is new. */
  wear(id, fast) { const s = this.save, X = SKINS[id], P = this.player; this.abilities.arsenal.colossus.off(true); if (!s.skins.includes(id)) { if (X.earn || s.credits < X.cost) { this.sound.play('deny'); return false; } s.credits -= X.cost; s.skins.push(id); this.sound.play('buy'); this.hud.cash(); } s.skin = id; const was = P.st.hp; P.suit.setSkin(id); P.st = P.stats(); P.hp = Math.min(P.st.hp, P.hp * (P.st.hp / was)); if (!fast) P.suitUp(2.2); this.abilities.cd.sign = Math.min(this.abilities.cd.sign ?? 0, 3); store(s); return true; }
  /** The base stands in Meridian; from anywhere else it takes a trip through the gate. */
  home() { if (this.world.id !== 'prime') { this.wantHome = true; this.travel('prime'); return; } this.wantHome = false; const b = this.world.base, P = this.player; this.play(); if (!b) return; this.enemies.clear(); this.shots.clear(); this.director.reset(12); P.pos.copy(b.door); P.prev.copy(P.pos); P.vel.set(0, 0, 0); P.mode = 'ground'; P.grounded = true; P.char.teleport(P.pos); P.yaw = b.yaw; P.pitch = 0; P.facing = b.yaw + Math.PI; }
  travel(id) {
    const f = document.getElementById('flash'); this.menu.hide(); f.textContent = `Crossing to ${WORLDS[id].name}`; f.style.opacity = 1; this.sound.play('warp'); this.state = 'warp'; this.input.lock();
    const here = this.lower ? null : provide(id, !this.quality.tier.detail); need(this.foesOf(id)); setTimeout(async () => { await (here ?? this.suitQuality(id)); this.load(id); await this.quality.first?.(1200); await this.quality.warm?.(); this.play(); this.hud.say(this.world.def.name, this.world.def.tag); this.story.begin(); this.modes.begin(); if (this.wantHome) this.home(); f.style.opacity = 0; }, 420);
  }
  onDeath() { const fee = Math.min(this.save.credits, Math.round(this.save.credits * 0.1)); this.save.credits -= fee; store(this.save); this.hud.say('Suit offline', fee ? `Repairs cost ${fee.toLocaleString('en-US')} credits` : 'Rebooting', true); this.sound.play('boom'); this.voice.say('down', true); this.input.rumble(1, 500); this.fx.explode(this.player.pos, 4, 0xffa050); }
  /** A mission from the menu. */
  mission(id) { const want = id === 'jet' ? ['craft'] : id === 'ace' ? foe('dart') : []; if (!want.every(has)) return this.when(want, () => this.mission(id)); this.enemies.clear(); this.shots.clear(); this.director.reset(9); this.play(); if (this.player.dead > 0) this.respawn(); if (!this.events.start(id)) this.hud.toast('No good place for it here. Fly on and try again'); }
  respawn() { this.enemies.clear(); this.shots.clear(); this.events.clear(); this.calls.clear(); this.sign.reset(); this.player.hold = false; this.player.char.remove(); this.player.spawn(); this.abilities.reset(); this.director.reset(9); this.story.retry(); this.modes.fell(); }
  /** Something worth knowing, said once ever. */
  tip(id, a, b) { const l = (this.save.seen ??= []); if (l.includes(id) || this.save.tut < 90) return; l.push(id); store(this.save); this.hud.say(a, b); }
  near(p, range) { return Math.max(0, 1 - p.distanceTo(this.player.pos) / range); }
  slow(t) { this.slowT = Math.max(this.slowT, t); }

  /** One deterministic 60 Hz tick. */
  step() {
    this.player.updateAim(this.lens.live ? this.lens.eye : this.camera); this.player.step(STEP); this.goals.step(STEP); this.abilities.step(STEP); this.sign.step(STEP); this.enemies.step(this.abilities.timeT > 0 ? STEP * 0.22 : STEP); this.shots.step(STEP); this.events.step(this.abilities.timeT > 0 ? STEP * 0.5 : STEP); this.calls.step(STEP); this.director.step(STEP); this.story.step(STEP); this.scenes.step(STEP); this.modes.step(STEP); if (this.input.hit('KeyN')) this.ally.call(); this.ally.step(STEP); this.world.step(STEP, this); this.physics.step(); this.input.pressed.clear();
  }
  frame(now) {
    const ms = now - this.last; this.last = now; this.input.poll(Math.min(ms / 1000, 0.1), this); if (ms <= 0) return; const real = Math.min(ms / 1000, 0.1), playing = this.state === 'play'; let dt = 0;
    if (playing) {
      const i = this.input; if (this.suits.t < 0) this.wheel.frame(real); if (this.wheel.t < 0) this.suits.frame(real); this.lock.frame(real); this.player.pilot.view(real); if (i.dx || i.dy) { this.player.look(i.dx, i.dy); i.dx = i.dy = 0; }
      this.slowT = Math.max(0, this.slowT - real); this.lens.tick(real); dt = real * Math.min(this.slowT > 0 ? 0.3 : 1, this.lens.rate); this.acc += dt; let n = 0;
      while (this.acc >= STEP && n++ < 6) { this.step(); this.acc -= STEP; } if (this.acc > STEP) this.acc = 0;
    } else if (this.state === 'photo') this.photo_.frame(real); else if (this.state === 'cine') dt = 0; else if (this.showcase) { const S = this.world.def.sunDir; if (this.state === 'title') this.player.facing = Math.atan2(S[0], S[2]) - 0.35; this.player.yaw = this.player.facing + (this.state === 'title' ? 0 : 0.2) - 0.42 + Math.sin(now * 0.00021) * (this.state === 'title' ? 0.3 : 1.2); this.player.pitch = -0.03; } else if (this.view) { this.player.yaw = this.view[0]; this.player.pitch = this.view[1]; }
    this.draw(dt, playing ? this.acc / STEP : 1, playing ? dt : this.showcase || this.state === 'cine' ? real : 0); if (playing) this.quality.tick(ms);
  }
  draw(dt, alpha, animDt = dt) {
    this.player.render(animDt, alpha, this.camera); if (this.state === 'cine') this.scene_(animDt); if (this.state === 'play') this.lens.apply(); if (this.blend?.t > 0) { const B = this.blend, C = this.camera, k = smooth(1 - B.t / B.d); B.t -= Math.max(dt, 1 / 120); C.position.lerpVectors(B.p, C.position, k); C.quaternion.slerpQuaternions(B.q, C.quaternion, k); C.updateMatrixWorld(); }
    this.events.render(dt, this.world.time, alpha); this.calls.render(dt, this.world.time); this.enemies.render(dt, alpha); this.shots.render(alpha); this.abilities.render(dt, alpha); this.sign.render(dt); this.director.render(dt, this.camera); this.goals.render(this.world.time); this.story.render(dt, this.world.time); this.scenes.render(dt, this.world.time); this.ally.render(dt, alpha); this.voice.step();
    this.fx.render(dt, this.player, this.physics, this.camera, this.quality.high ?? this.quality.renderer.domElement.height); this.world.render(animDt, this.camera, this.player.rpos, this.state === 'play' ? this.player : null);
    if (this.state === 'play') {
      this.hud.render(dt, this.camera); this.signals.frame(dt, this.camera); const P = this.player, hk = P.hp / P.st.hp, m = this.director.mood; this.sound.loops(P.thrust, P.vel.length(), P.beam, m === 'calm' ? 0 : m === 'tense' ? 0.5 : 1, { turn: Math.min(1, Math.abs(P.bank)), near: P.nearK ?? 0, low: !P.dead && hk < 0.3 ? 1 - hk / 0.3 : 0 }); this.sound.setMood(m); this.sound.listen(this.camera); this.sound.flights(this.shots.list.filter((o) => o.lit || (o.seek && !o.gone)), P.vel); if ((this.ambN = (this.ambN ?? 0) + 1) % 5 === 0) { const H = this.world.hours, w = this.world, rainy = H.rain?.visible ? H.rain.material.uniforms.k.value * 1.3 - 0.5 : 0; this.sound.ambience(dt * 5, { rain: Math.max(0, Math.min(1, rainy)), storm: H.storm, high: P.altitude, city: w.wild || w.id === 'cinder' ? 0 : 1, night: w.id === 'neon' ? 1 : H.k.night * (w.id === 'prime'), near: P.nearK ?? 0, speed: P.vel.length(), water: w.wet?.(P.pos) ?? 0 }); }
      const g = Math.hypot(this.player.pos.x, this.player.pos.z) < 9 && this.player.altitude < 6; if (g !== this.atGate) { this.atGate = g; this.hud.hint(g ? 'Enter  Open the multiverse gate' : ''); }
    }
    shimmer.update(dt, this.camera, this.state === 'title' ? null : this.player, true); this.quality.aimRays(this.world); this.quality.motion?.(this.state === 'play' ? this.player : null, dt); this.world.reflect(this.camera); this.quality.idle = this.state === 'title' || this.state === 'menu'; this.quality.render(Math.max(dt, 1e-4)); this.photo_.after();
  }
}
const game = new Game(); window.__game = game;
game.init().then(() => { game.ready = true; }).catch((e) => { console.error(e); const m = document.getElementById('menu'); m.className = 'on'; m.innerHTML = '<div class="page"><h2>Riftward could not start</h2><p>Turn on hardware acceleration in your browser settings, then reload the page.</p></div>'; });

// Initialize Vercel Analytics
inject();
