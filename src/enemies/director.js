import { foe, has, need } from '../core/depot.js';
import * as THREE from 'three';
import { rand } from '../core/util.js';
import { portalMaterial } from '../world/shaders.js';
import { glowOf } from './models.js';
import { store } from '../core/save.js';

import { SQUADS, TRAITS } from '../config.js';
import { META } from './forms.js';
const SURGE = ['Rift surge', 'Three waves, each a different squad', [], 150, 9], squad = (t) => (t === 'surge' ? SURGE : SQUADS[t] ?? [t, '', [[t, 1]], 60, 7]), FLYING = { drake: 30, stinger: 14, wraith: 6, warden: 14, leviathan: 45, vael: 9 }, high = (t) => FLYING[t] ?? META[t]?.drop;
/** Opens rifts at random crossings, tracks the fight and pays out. */
export class Director {
  constructor(game) { this.g = game; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), portalMaterial(0xb45cff)); this.mesh.visible = false; game.scene.add(this.mesh); { const g = new THREE.CylinderGeometry(2.2, 3, 260, 24, 1, true); g.translate(0, 130, 0); this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec3 n,e; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 u; varying vec3 n,e; uniform vec3 c; uniform float k,time; void main(){ float f=pow(abs(dot(normalize(n),normalize(e))),1.6); gl_FragColor=vec4(c*f*pow(1.-u.y,1.5)*k*(.75+.25*sin(u.y*60.-time*5.)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.beam.visible = false; this.beam.frustumCulled = false; game.scene.add(this.beam); } this.reset(); }
  reset(delay = 7) { this.state = 'calm'; this.t = delay; this.foes = []; this.total = 0; this.mesh.visible = false; this.beam.visible = false; this.call = false; }
  get label() { return this.type ? squad(this.type)[0] : 'Monsters'; }
  /** For the music. */
  get mood() { return this.state === 'fight' ? (this.big ? 'boss' : 'fight') : this.state === 'warn' ? 'tense' : this.g.events.active ? this.g.events.mood : 'calm'; }
  get marker() { return this.state === 'warn' || this.state === 'wait' ? this.pos : null; }
  /** Are the models of these monsters here? If not, they are fetched now. */
  ready(k) { const miss = (k === 'surge' ? this.g.foesOf(this.g.world.id) : squad(k)[2].flatMap(([t]) => foe(t))).filter((x) => !has(x)); if (miss.length) need(miss); return !miss.length; }
  /** A rift that has not opened yet. It stands somewhere in the city with a column of light over it and leaves the player in peace until he comes. Now and then it is somebody who needs help instead. */
  wait() {
    const { g } = this, s = g.world.spawnPoint(g.player.pos, 130, 260); this.type_ = this.roll(); this.call = g.save.wins > 0 && Math.random() < 0.34 && !(g.save.wins % 5 === 4); this.size = squad(this.type_)[4]; this.ready(this.type_); this.pos = new THREE.Vector3(s.x, g.physics.height(s.x, s.z) + 4.5, s.z); this.face = undefined; this.state = 'wait'; this.t = 200; const c = this.call ? 0xffb24a : glowOf(g.world.id); this.mesh.material.uniforms.c.value.set(c); this.beam.material.uniforms.c.value.set(c); this.mesh.position.copy(this.pos); this.beam.position.set(s.x, this.pos.y - 4.5, s.z); this.mesh.visible = !this.call; this.beam.visible = true; this.grow = 0; g.sound.play('stage', 0.5, this.pos, 0.4); g.tip('wait', this.call ? 'Somebody needs help' : 'A rift is waiting', 'Go there when you like. It opens when you come close');
  }
  get hp() { const b = this.lead; if (b) return b.bar; let h = 0, m = 0; for (const e of this.foes) { h += e.hp; m += e.max; } return m ? h / m : 0; }
  /** A foe that tells its own story on the boss bar (bar: 0 to 1) instead of plain health. */
  get lead() { return this.foes.find((e) => e.bar !== undefined && !e.dead); }
  /** Every fifth rift is a boss; the bosses take turns. A squad does not come back until four others have been. */
  roll() {
    const { bias, boss } = this.g.world.def, n = this.g.save.wins + 1; if (n % 5 === 0) return boss[(n / 5 - 1) % boss.length]; const old = this.recent ??= [], left = Object.entries(bias).filter(([k]) => !(k === 'surge' && n < 3)), pool = left.filter(([k]) => k !== this.last && !old.slice(-Math.min(4, left.length - 2)).includes(k)); let r = rand(pool.reduce((a, [, x]) => a + x, 0));
    for (const [k, x] of pool) if ((r -= x) <= 0) return k; return pool[0][0];
  }
  open(type = this.roll(), at = null) {
    const { g } = this; this.type = this.last = type; (this.recent ??= []).push(type); if (this.recent.length > 6) this.recent.shift(); const q = squad(type), size = q[4], lead = q[2][0]?.[0], s = at ?? g.world.spawnPoint(g.player.pos, size > 10 ? 90 : 60, 150);
    this.pos = new THREE.Vector3(s.x, g.physics.height(s.x, s.z) + (high(lead) ? high(lead) + 10 : size * 0.85), s.z); this.face = undefined; META[lead]?.open?.(this); this.size = size; this.state = 'warn'; this.t = 3.2; this.mesh.material.uniforms.c.value.set(glowOf(g.world.id)); this.mesh.position.copy(this.pos); this.mesh.visible = true; this.grow = 0;
    g.sound.play('alert', 1, this.pos); const T = TRAITS[g.world.id], big = this.big = g.world.def.boss.includes(type) || type === 'vael'; if (big) g.hud.boss(q[0], q[1].replace(/^Boss\. /, '')); else g.hud.say(q[0], q[1], true); g.voice.say(big ? 'boss' : 'rift', big); if (this.told !== g.world.id && type !== 'surge') { this.told = g.world.id; g.hud.banner(`${T.name} monsters`, T.tip); }
    this.waves = type === 'surge' ? this.surge() : [this.grown(q[2])]; for (const w of this.waves) for (const [t, n] of w) g.enemies.rigs.warm(t, n);
  }
  /** Packs of small monsters grow by one every eight wins, up to four more. */
  grown(units) { const k = Math.min(4, Math.floor(this.g.save.wins / 8)); return units.map(([t, n]) => [t, t === 'skitter' || t === 'stinger' ? n + k : n]); }
  surge() { const b = Object.keys(this.g.world.def.bias).filter((k) => k !== 'surge'), out = []; while (out.length < 3) { const k = b.splice(Math.floor(rand(b.length)), 1)[0]; out.push(SQUADS[k][2]); } return out.sort((x, y) => x.reduce((a, [t]) => a + (t === 'skitter' || t === 'stinger' ? 0 : 1), 0) - y.reduce((a, [t]) => a + (t === 'skitter' || t === 'stinger' ? 0 : 1), 0)); }
  join(e) { this.foes.push(e); this.total += e.reward; }
  step(dt) {
    const { g } = this; this.t -= dt;
    const how = g.save.opt.rifts, busy = g.goals.run || g.goals.lesson || g.events.active || g.story.active || g.modes.active;
    if (this.state === 'wait') {
      if (busy || how !== 'wait') return this.reset(6); const P = g.player.pos, d = Math.hypot(P.x - this.pos.x, P.z - this.pos.z); if (d > 620 || this.t <= 0) return this.reset(0.5); if (d > 52 || g.player.dead > 0) return;
      const at = { x: this.pos.x, z: this.pos.z }, k = this.type_, call = this.call; if (!call && !this.ready(k)) return; this.reset(1.5); if (call && g.events.offer(true)) return; if (this.ready(k)) this.open(k, at); return;
    }
    if (this.state === 'calm' && this.t <= 0 && how !== 'auto' && !busy && !g.player.dead) { if (how === 'wait') this.wait(); else this.t = 2; }
    else if (this.state === 'calm' && this.t <= 0 && !g.player.dead && !g.goals.run && !g.goals.lesson && !g.events.active && !g.story.active && !g.modes.active) { if (!g.events.offer()) { const k = this.roll(), miss = (k === 'surge' ? g.foesOf(g.world.id) : squad(k)[2].flatMap(([t]) => foe(t))).filter((x) => !has(x)); if (miss.length) { this.t = 1.5; need(miss); } else this.open(k); } }
    else if (this.state === 'warn' && this.t <= 0) {
      this.state = 'fight'; this.g.tip('lock', 'Lock on to a monster', `Tap ${this.g.input.label('KeyL')} or the middle mouse button. Flick the mouse for the next one`); this.time = 0; this.wave = 0; this.gap = 0; this.g.abilities.best = 0; const p = this.pos; g.sound.play('roar', 1, p); this.release(p); if (this.big) { const e = this.foes.find((q) => q.boss); if (e) g.lens.boss(e); }
      g.fx.explode(p, this.size * 0.8, glowOf(g.world.id));
    } else if (this.state === 'fight') {
      this.time += dt; if (!this.foes.length || !this.foes.every((e) => e.dead)) return;
      if (!this.waves.length) this.win(); else if ((this.gap += dt) > 1.6) { this.gap = 0; const s = g.world.spawnPoint(g.player.pos, 40, 110); this.pos.set(s.x, g.physics.height(s.x, s.z) + 7, s.z); this.foes = []; this.release(this.pos); g.fx.explode(this.pos, 7, glowOf(g.world.id)); g.sound.play('roar', 1, this.pos); }
    }
  }
  drop(type, n, p, k) { const { g } = this, R = n > 1 ? (type === 'skitter' || type === 'stinger' ? 4.5 : 9) : 0; for (let i = 0; i < n; i++) { const a = i * 2.4 + k * 2, x = p.x + Math.cos(a) * R + (k ? Math.sin(k * 2.1) * 9 : 0), z = p.z + Math.sin(a) * R + (k ? Math.cos(k * 2.1) * 9 : 0); g.enemies.add(type, x, z, high(type) ? g.physics.height(x, z) + high(type) + (i % 3) * 3 : 0); } }
  release(p) { const w = this.waves.shift(); this.wave++; w.forEach(([t, n], k) => this.drop(t, n, p, k)); if (this.type === 'surge') this.g.hud.say(`Wave ${this.wave} of 3`, '', true); }
  onKill() { this.g.abilities.charge = Math.min(1, this.g.abilities.charge + 0.05); }
  win() {
    this.g.world.people?.cheer(this.g.player.pos, 80);
    const { g } = this, fast = this.time < squad(this.type)[3], best = g.abilities.best, style = Math.min(0.5, best / 160), pay = Math.round(this.total * ((this.type === 'surge' ? 1.3 : 1) + (fast ? 0.25 : 0) + style + (g.calls.trust(g.player.pos) ? 0.15 : 0)) * g.sign.pay); if (squad(this.type)[4] > 10 || this.type === 'surge') g.calls.news(`Rift closed in ${g.calls.district() ?? 'the city'}: ${squad(this.type)[0]} beaten`, 'Streets are open again');
    g.save.credits += pay; g.save.wins++; g.goals.bump('closed'); store(g.save); g.sound.play('win'); g.voice.say('win'); g.hud.say(`+${pay.toLocaleString('en-US')} credits`, [`${squad(this.type)[0]} defeated`, g.calls.trust(g.player.pos) && 'they know you 15%', fast && 'speed bonus 25%', style >= 0.05 && `${best} hit combo ${Math.round(style * 100)}%`].filter(Boolean).join(', ')); g.hud.cash(); this.state = 'calm'; this.t = g.save.opt.rifts === 'auto' ? rand(24, 42) : rand(9, 15); this.foes = []; this.total = 0; g.player.hp = Math.min(g.player.st.hp, g.player.hp + g.player.st.hp * 0.35);
  }
  render(dt, cam) {
    if (this.beam.visible) { const U = this.beam.material.uniforms, d = Math.hypot(cam.position.x - this.pos.x, cam.position.z - this.pos.z); U.time.value += dt; U.k.value += ((this.state === 'wait' ? 0.16 + 0.34 * Math.min(1, d / 260) : 0) - U.k.value) * (1 - Math.exp(-2.5 * dt)); if (this.state !== 'wait' && U.k.value < 0.01) this.beam.visible = false; }
    if (!this.mesh.visible) return; this.grow += ((this.state === 'warn' || this.foes.some((e) => e.w?.gate) ? 1 : this.state === 'wait' ? 0.42 : 0) - this.grow) * (1 - Math.exp(-3 * dt)); if (this.state !== 'warn' && this.state !== 'wait' && this.grow < 0.02) this.mesh.visible = false;
    this.mesh.scale.setScalar(this.size * this.grow); this.mesh.material.uniforms.time.value += dt; this.mesh.rotation.y = this.face ?? Math.atan2(cam.position.x - this.mesh.position.x, cam.position.z - this.mesh.position.z);
  }
}
