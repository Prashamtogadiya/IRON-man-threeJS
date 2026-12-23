import './style.css';
import * as THREE from 'three';
import { STEP } from './config.js';
import { Physics } from './core/physics.js';
import { Input } from './core/input.js';
import { Quality } from './core/quality.js';
import { Sound } from './core/audio.js';
import { load, store } from './core/save.js';
import { loadAssets, loadSky } from './core/assets.js';
import { WORLDS, SQUADS } from './config.js';
import { World } from './world/world.js';
import { Player } from './player/player.js';
import { Abilities } from './player/abilities.js';
import { Enemies } from './enemies/enemies.js';
import { Director } from './enemies/director.js';
import { Shots } from './fx/shots.js';
import { FX } from './fx/fx.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Goals } from './game/goals.js';
import { Events } from './game/events.js';
import { Voice } from './core/voice.js';
import { Photo } from './ui/photo.js';
import { smooth } from './core/util.js';
import { loadSheets } from './fx/sheets.js';

class Game {
  data = { SQUADS };
  async init() {
    this.physics = await Physics.init(); this.save = load(); this.state = 'title';
    const canvas = document.getElementById('view'); this.input = new Input(canvas); this.sound = new Sound(); this.sound.volume = this.save.opt.volume; this.sound.music = this.save.opt.music; this.sound.effects = this.save.opt.effects; this.input.opt = this.save.opt; this.input.setKeys(this.save.opt.keys); this.voice = new Voice(this);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 2600); this.scene.add(this.camera);
    this.quality = new Quality(canvas); await this.quality.ready; this.quality.apply(this.save.opt.quality, this.scene, this.camera);
    const m = document.getElementById('menu'); m.className = 'on'; m.innerHTML = '<div class="page"><h1>Riftward</h1><p id="ld">Loading worlds</p><div class="bar load"><i id="lb"></i></div></div>'; const say = (t) => { const e = document.getElementById('ld'); if (e) e.textContent = t; };
    await loadAssets(!this.quality.tier.detail, (k) => { say(`Loading worlds, ${Math.round(k * 100)}%`); const b = document.getElementById('lb'); if (b) b.style.transform = `scaleX(${k})`; }); await loadSheets(); this.sizeUi(); this.photo = Object.fromEntries(await Promise.all(Object.entries(WORLDS).map(async ([k, w]) => [k, await loadSky(w.sky.tex)])));
    this.goals = new Goals(this); this.fx = new FX(this.scene, this.physics); this.fx.scale = this.quality.tier.particles; this.shots = new Shots(this); this.enemies = new Enemies(this); this.director = new Director(this); this.player = new Player(this); this.player.suit.setDetail(this.quality.tier.detail); this.abilities = new Abilities(this); this.hud = new Hud(this); this.menu = new Menu(this); this.events = new Events(this); this.photo_ = new Photo(this); this.player.fp = !!this.save.opt.helmet; this.fx.flashK = this.save.opt.flash;
    this.acc = 0; this.slowT = 0; this.last = performance.now(); this.load(this.save.world); await this.quality.warm?.(); this.menu.show('title');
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
  load(id) {
    if (!WORLDS[id]) id = 'prime';
    this.enemies.clear(true); this.shots.clear(); this.events.clear(); this.world?.dispose(); this.fx.beam.visible = false;
    this.physics.reset(WORLDS[id].gravity); this.world = new World(id, this.scene, this.physics, this.quality, this.photo[id]); this.sound.setWorld(id); this.fx.dustC = this.world.def.land?.type === 'sand' ? 0xd2a06c : this.world.def.land ? 0x6f66a0 : this.world.def.snow ? 0xe6eef4 : 0;
    this.fx.sunC.set(this.world.def.sky.sun).multiplyScalar(this.world.def.sun > 1.5 ? 1 : 0.32); this.player.spawn(); this.abilities.reset(); this.director.reset(); this.goals.setWorld(this.world); this.hud.setWorld(this.world); this.save.world = id; store(this.save);
    this.player.render(0, 1, this.camera); this.quality.renderer.compile(this.scene, this.camera);
  }
  async setQuality() { this.quality.apply(this.save.opt.quality, this.scene, this.camera); await loadAssets(!this.quality.tier.detail); this.fx.scale = this.quality.tier.particles; this.player.suit.setDetail(this.quality.tier.detail); const p = this.player.pos.clone(); this.load(this.world.id); this.player.pos.set(p.x, Math.max(p.y, this.physics.height(p.x, p.z) + 1), p.z); this.player.prev.copy(this.player.pos); this.player.char.teleport(this.player.pos); }
  play() { if (this.view) { this.player.yaw = this.view[0]; this.player.pitch = this.view[1]; this.view = null; } else if (this.state === 'title') { this.player.yaw = 0; this.player.pitch = -0.05; this.player.facing = Math.PI; }
    if (this.state === 'title' || this.showcase) this.blendFrom(1.1); this.sound.start(); if (!this.greeted) { this.greeted = true; setTimeout(() => this.voice.say('boot'), 900); } this.state = 'play'; this.menu.hide(); this.hud.root.hidden = false; this.input.clear(); this.input.active = true; this.last = performance.now(); this.acc = 0; this.input.lock(); }
  /** Text and panels keep the same share of the screen on any monitor. */
  sizeUi() { const k = Math.min(1.9, Math.max(0.72, Math.min(innerHeight / 740, innerWidth / 1240))), s = document.documentElement.style; s.setProperty('--ui', k.toFixed(3)); s.setProperty('--hud', (k * this.save.opt.hud).toFixed(3)); }
  /** Glide the camera from where it is now to where it should be, over t seconds. */
  blendFrom(t) { const B = this.blend ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 0 }; B.p.copy(this.camera.position); B.q.copy(this.camera.quaternion); B.t = B.d = t; }
  /** The suit stands in view behind the title and the workshop. */
  get showcase() { return this.state === 'title' || (this.state === 'menu' && this.menu?.page === 'shop'); }
  menuPage(p) { if (this.state === 'play') this.view = [this.player.yaw, this.player.pitch]; const fromTitle = this.state === 'title'; this.state = fromTitle ? 'title' : 'menu'; this.input.active = false; this.input.clear(); this.hud.root.hidden = true; this.menu.show(p); this.input.unlock(); this.sound.loops(0, 0, false); if (this.sound.ctx) this.sound.setMood('calm'); }
  travel(id) {
    const f = document.getElementById('flash'); this.menu.hide(); f.textContent = `Crossing to ${WORLDS[id].name}`; f.style.opacity = 1; this.sound.play('warp'); this.state = 'warp'; this.input.lock();
    setTimeout(async () => { this.load(id); await this.quality.warm?.(); this.play(); this.hud.say(this.world.def.name, this.world.def.tag); f.style.opacity = 0; }, 420);
  }
  onDeath() { const fee = Math.min(this.save.credits, Math.round(this.save.credits * 0.1)); this.save.credits -= fee; store(this.save); this.hud.say('Suit offline', fee ? `Repairs cost ${fee.toLocaleString('en-US')} credits` : 'Rebooting', true); this.sound.play('boom'); this.voice.say('down', true); this.input.rumble(1, 500); this.fx.explode(this.player.pos, 4, 0xffa050); }
  respawn() { this.enemies.clear(); this.shots.clear(); this.events.clear(); this.player.char.remove(); this.player.spawn(); this.abilities.reset(); this.director.reset(9); }
  near(p, range) { return Math.max(0, 1 - p.distanceTo(this.player.pos) / range); }
  slow(t) { this.slowT = Math.max(this.slowT, t); }

  /** One deterministic 60 Hz tick. */
  step() {
    this.player.updateAim(this.camera); this.player.step(STEP); this.goals.step(STEP); this.abilities.step(STEP); this.enemies.step(this.abilities.timeT > 0 ? STEP * 0.22 : STEP); this.shots.step(STEP); this.events.step(this.abilities.timeT > 0 ? STEP * 0.5 : STEP); this.director.step(STEP); this.physics.step(); this.input.pressed.clear();
  }
  frame(now) {
    const ms = now - this.last; this.last = now; this.input.poll(Math.min(ms / 1000, 0.1), this); if (ms <= 0) return; const real = Math.min(ms / 1000, 0.1), playing = this.state === 'play'; let dt = 0;
    if (playing) {
      const i = this.input; if (i.dx || i.dy) { this.player.look(i.dx, i.dy); i.dx = i.dy = 0; }
      this.slowT = Math.max(0, this.slowT - real); dt = real * (this.slowT > 0 ? 0.3 : 1); this.acc += dt; let n = 0;
      while (this.acc >= STEP && n++ < 6) { this.step(); this.acc -= STEP; } if (this.acc > STEP) this.acc = 0;
    } else if (this.state === 'photo') this.photo_.frame(real); else if (this.showcase) { const S = this.world.def.sunDir; if (this.state === 'title') this.player.facing = Math.atan2(S[0], S[2]) - 0.35; this.player.yaw = this.player.facing + (this.state === 'title' ? 0 : 0.2) - 0.42 + Math.sin(now * 0.00021) * (this.state === 'title' ? 0.3 : 1.2); this.player.pitch = -0.03; } else if (this.view) { this.player.yaw = this.view[0]; this.player.pitch = this.view[1]; }
    this.draw(dt, playing ? this.acc / STEP : 1, playing ? dt : this.showcase ? real : 0); if (playing) this.quality.tick(ms);
  }
  draw(dt, alpha, animDt = dt) {
    this.player.render(animDt, alpha, this.camera); if (this.blend?.t > 0) { const B = this.blend, C = this.camera, k = smooth(1 - B.t / B.d); B.t -= Math.max(dt, 1 / 120); C.position.lerpVectors(B.p, C.position, k); C.quaternion.slerpQuaternions(B.q, C.quaternion, k); C.updateMatrixWorld(); }
    this.events.render(dt, this.world.time); this.enemies.render(dt, alpha); this.shots.render(alpha); this.abilities.render(); this.director.render(dt, this.camera); this.goals.render(this.world.time);
    this.fx.render(dt, this.player, this.physics, this.camera, this.quality.renderer.domElement.height); this.world.render(animDt, this.camera, this.player.rpos, this.state === 'play' ? this.player : null);
    if (this.state === 'play') {
      this.hud.render(dt, this.camera); const P = this.player, hk = P.hp / P.st.hp, m = this.director.mood; this.sound.loops(P.thrust, P.vel.length(), P.beam, m === 'calm' ? 0 : m === 'tense' ? 0.5 : 1, { turn: Math.min(1, Math.abs(P.bank)), near: P.nearK ?? 0, low: !P.dead && hk < 0.3 ? 1 - hk / 0.3 : 0 }); this.sound.setMood(m); this.sound.listen(this.camera);
      const g = Math.hypot(this.player.pos.x, this.player.pos.z) < 9 && this.player.altitude < 6; if (g !== this.atGate) { this.atGate = g; this.hud.hint(g ? 'Enter  Open the multiverse gate' : ''); }
    }
    this.quality.aimRays(this.world); this.world.reflect(this.camera); this.quality.render(Math.max(dt, 1e-4)); this.photo_.after();
  }
}
const game = new Game(); window.__game = game;
game.init().then(() => { game.ready = true; }).catch((e) => { console.error(e); const m = document.getElementById('menu'); m.className = 'on'; m.innerHTML = '<div class="page"><h2>Riftward could not start</h2><p>Turn on hardware acceleration in your browser settings, then reload the page.</p></div>'; });
