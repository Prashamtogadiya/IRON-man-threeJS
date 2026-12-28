import * as THREE from 'three';
import './kit.css';
import { clamp, ease, lerp, rand } from '../../core/util.js';
import { far } from '../../world/sunshadow.js';
import { air, NZ, TONE } from '../../fx/smoke.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), DOWN = { x: 0, y: -1, z: 0 }, quad = new THREE.PlaneGeometry(2, 2);
export const GRADES = ['', 'Bronze', 'Silver', 'Gold'], PAY = [0, 1, 1.35, 1.8];
/** Best medal of a mission: 0 none, 1 bronze, 2 silver, 3 gold. */
export const best = (save, id) => save.missions?.[id]?.best ?? 0;

/**
 * What every mission shares. A mission fills in setup() -> bool, tick(dt), draw(dt, t), tidy(), and finishes with done(won, score, text, facts).
 * It never blocks the player: it ends kindly when the hero falls, flies off, or time runs out.
 */
export class Mission {
  weight = 1; mood = 'tense'; worlds = null; pay = 420; range = 260; limit = 260; linger = 12;
  constructor(events) { this.ev = events; this.g = events.g; this.root = new THREE.Group(); this.root.visible = false; events.group.add(this.root); this.on = false; }
  /** Grows by one with every win of this mission, up to 5. */
  get level() { return Math.min(5, this.g.save.missions?.[this.id]?.wins ?? 0); }
  start() {
    this.on = true; this.time = 0; this.away = 0; this.score = 1; this.line = ''; this.note = ''; this.bars = []; this.key = ''; this.at = null; this.parts = []; this.said = 0;
    if (!this.setup()) return false; this.root.visible = true; const { g } = this, s = (g.save.missions ??= {})[this.id] ??= { best: 0, wins: 0, tries: 0 }; s.tries++; g.hud.say(this.title, this.intro ?? this.about); return true;
  }
  step(dt) {
    const { g } = this, P = g.player; this.time += dt; this.fall(dt); if (P.dead > 0) return this.done(false, 0, 'You were knocked out'); if (this.time > this.limit) return this.late ? this.late() : this.done(false, 0, 'Too late');
    if (this.at) { const d = Math.hypot(P.pos.x - this.at.x, P.pos.z - this.at.z); if (d > this.range) { if (this.away === 0) g.hud.say('Come back', `${this.title} is ${Math.round(d)} m behind you`, true); this.away += dt; if (this.away > 12) return this.done(false, 0, 'You flew away'); } else this.away = 0; }
    this.tick(dt);
  }
  /** The mission is over, but what is left of it stays until nobody looks. Returns false when it may go. */
  after(dt) { this.time += dt; this.fall(dt); this.rest?.(dt); this.linger -= dt; const p = this.at ?? this.g.player.pos, d = p.distanceTo(this.g.player.pos); return this.linger > 0 || (d < 200 && this.linger > -14 && this.seen(p)); }
  seen(p) { v.copy(p).project(this.g.camera); return v.z < 1 && Math.abs(v.x) < 1.25 && Math.abs(v.y) < 1.25; }
  /** score 0..1 gives the medal. facts: short lines for the card. */
  done(won, score = 0, text = '', facts = []) {
    if (this.over) return; const { g } = this, s = (g.save.missions ??= {})[this.id] ??= { best: 0, wins: 0, tries: 1 }, m = won ? (score >= 0.85 ? 3 : score >= 0.55 ? 2 : 1) : 0; this.over = true; this.release(); let pay = 0;
    if (won) { s.wins++; pay = Math.round((this.pay * g.world.def.threat * PAY[m] * (1 + 0.08 * this.level)) / 10) * 10; if (m > s.best) { if (m === 3) pay += 250; this.record = true; s.best = m; } g.goals.bump?.('missions'); } this.medal = m; this.facts = facts; this.linger = this.keep ?? 12; this.gauge(null); this.ev.end(won, pay, text); if (won && this.at) g.world.people?.cheer(this.at, 90);
  }
  /** Card at the end; called by Events.end. */
  card(ok, pay, text) {
    const { g } = this, el = this.dom('mcard', '<i class="medal"></i><div><h3></h3><p></p><strong></strong></div>'), [c, b] = el.children, bestOf = best(g.save, this.id); c.className = `medal m${this.medal}`; c.textContent = ok ? GRADES[this.medal] : 'Lost'; b.children[0].textContent = text || this.title; b.children[1].textContent = this.facts.length ? this.facts.join('. ') : ok ? this.title : 'There will be another'; b.children[2].innerHTML = ok ? `+${pay}<small>${this.record ? (this.medal === 3 ? 'First gold here' : 'Your best so far') : `Best: ${GRADES[bestOf]}`}</small>` : '';
    this.record = false; el.classList.add('on'); clearTimeout(Mission.cardT); Mission.cardT = setTimeout(() => el.classList.remove('on'), 6500); if (ok) { g.sound.play('win'); g.voice.say('done'); } else { g.sound.play('deny'); g.voice.say('fail'); }
  }
  dom(id, html) { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; el.innerHTML = html; this.g.hud.root.append(el); } return el; }
  /** Give the hero back: movement, pose and camera. */
  release() { const P = this.g.player; if (this.held) { P.hold = false; P.rig = null; if (P.suit.act?.mission) P.suit.act = null; this.held = false; } }
  /** Take the hero into a pose of work. rig: { dist, side, up, q } */
  take(pose, rig) { const P = this.g.player; P.hold = true; P.rig = rig; P.suit.clip = null; P.suit.act = { name: pose, t: 0, d: 1e9, k: 0.5, lr: 0, mission: true }; P.dash = P.evade = null; P.slam = false; this.held = true; return P.suit.act; }
  /** Put the hero somewhere; the picture between two steps stays smooth. */
  pin(p, vel) { const P = this.g.player; P.pos.copy(p); P.char.teleport(P.pos); P.vel.copy(vel ?? v.set(0, 0, 0)); if (P.mode !== 'hover') { P.mode = 'hover'; P.grounded = false; } }
  clear() { this.release(); this.gauge(null); this.on = this.over = false; this.root.visible = false; for (const p of this.parts ?? []) p.o.removeFromParent(); this.parts = []; this.tidy?.(); }
  render(dt, t, alpha) { this.draw?.(dt, t, alpha); }
  get marker() { return this.over ? null : this.point ?? null; }
  get all() { return []; }

  // ---------------------------------------------------------------- HUD
  /** bars: [label, value 0..1, tone, right hand text] with tone '', 'hot' or 'cool'. */
  panel(el, hud) {
    const key = `m${this.id}|${this.line}|${this.note}|${this.bars.map((b) => b[0]).join()}`; if (hud.contractKey !== key) { hud.contractKey = key; el.innerHTML = `<h4>${this.title}</h4><div class="goal now"><b>${this.line}</b><span>${this.note}</span>${this.bars.map((b) => `<label><span>${b[0]}</span><em></em></label><div class="bar ${b[2] ?? ''}"><i></i></div>`).join('')}</div>`; this.els = [...el.querySelectorAll('.bar')]; this.txt = [...el.querySelectorAll('label em')]; }
    this.bars.forEach((b, i) => { const k = clamp(b[1]), e = this.els[i]; if (Math.abs((e._k ?? -1) - k) > 0.004) { e._k = k; e.firstChild.style.transform = `scaleX(${k})`; e.classList.toggle('low', b[4] === true); } const t = b[3] ?? ''; if (this.txt[i].textContent !== t) this.txt[i].textContent = t; });
  }
  /** A scale under the crosshair. at: 0..1, lo..hi: where it should stay. null hides it. */
  gauge(name, at = 0, lo = 0, hi = 1, text = '') {
    if (name === null) { document.getElementById('mg')?.classList.remove('on'); return; } const el = this.dom('mg', '<b></b><em></em><div><i class="ok"></i><i class="at"></i></div>'), [b, m, tr] = el.children; if (b.textContent !== name) b.textContent = name; if (m.textContent !== text) m.textContent = text; tr.children[0].style.left = `${lo * 100}%`; tr.children[0].style.right = `${(1 - hi) * 100}%`; tr.children[1].style.left = `${clamp(at) * 100}%`; el.classList.toggle('bad', at < lo || at > hi); el.classList.add('on');
  }
  key_(k) { return this.g.input.label(k); }
  /** Someone on the radio. gap: seconds before the next line may come. */
  radio(text, who = 'Control', gap = 3) { if (this.time < this.said) return false; this.said = this.time + gap; this.g.hud.subtitle(text, who); return true; }
  shot(o) { this.g.lens.start({ d: 2.6, H: 8, R: 24, turn: 0.7, sweep: -0.4, push: 0.85, low: 0.25, look: 0, fov: 48, rate: () => 1, ...o }); }

  // ---------------------------------------------------------------- loose parts
  /** A piece that comes off and falls. Hits the ground with noise, then is gone or stays lying. */
  loose(o, vel, spin = 4, size = 1.2, stay = false) { this.root.attach(o); this.parts.push({ o, v: vel.clone(), s: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spin), size, stay, t: 0 }); return o; }
  fall(dt) {
    const { g } = this, W = g.world; for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; if (p.still) continue; p.t += dt; p.v.y -= 11 * dt; p.v.multiplyScalar(1 - 0.16 * dt); p.o.position.addScaledVector(p.v, dt); const l = p.s.length(); if (l > 0) p.o.quaternion.premultiply(q.setFromAxisAngle(w.copy(p.s).multiplyScalar(1 / l), l * dt));
      const h = g.physics.height(p.o.position.x, p.o.position.z), wet = W.water !== undefined && h < W.water, y = wet ? W.water : h; if (p.o.position.y < y + p.size * 0.3 || p.t > 14) { g.sound.play(wet ? 'splash' : 'scrap', g.near(p.o.position, 160), p.o.position); v.copy(p.o.position).setY(y + 0.2); if (wet) this.spray(v, p.size * 1.6); else { g.fx.dust(v, 12); g.fx.sparks(v, 22, 0xffc070, 9, 0.06); g.fx.debris.burst(v, w.set(0, 1, 0), 7, 5, 0.16, 'metal', 0x8a9096, 0.5); } if (p.stay && !wet) { p.still = true; p.o.position.y = y + p.size * 0.22; } else { p.o.removeFromParent(); this.parts.splice(i, 1); } } }
  }
  /** Water thrown up. */
  spray(p, k = 1, vx = 0, vz = 0) { const { fx } = this.g; for (let i = 0; i < 5; i++) fx.puffs.emit(w.copy(p).add(v.set(rand(-k, k), 0.1, rand(-k, k))), vx + rand(-2, 2) * k, rand(4, 9) * Math.sqrt(k), vz + rand(-2, 2) * k, { size: 0.5 * k, to: rand(1.6, 2.6) * k, life: rand(1, 1.9), a: 0.62, color: [0.86, 0.91, 0.94], lift: -4.5, floor: p.y - 0.4 }); }
}

/** Flames that stay in one place: one card per tongue, standing up and leaning with the wind. begin(), add(...) for each, end(). */
export class Flames {
  constructor(parent, n = 64) {
    this.n = n; this.k = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = 0; const at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at('iP'); this.L = at('iL');
    // iP: foot of the flame, width. iL: which way it reaches, how strong
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: air.time, uNz: far.uNz },
      vertexShader: `attribute vec4 iP,iL; varying vec2 q; varying float sd,k_,en; void main(){ q=position.xy; k_=iL.w; sd=fract(iP.x*.731+iP.z*.377+iP.y*.13)*37.; float len=length(iL.xyz); vec3 d=iL.xyz/max(len,.001); vec4 f=viewMatrix*vec4(iP.xyz,1.); vec3 dv=(viewMatrix*vec4(d,0.)).xyz; float l=length(dv.xy); en=1.-smoothstep(.0,.6,l); vec2 u=l>.02?dv.xy/l:vec2(0.,1.); float z=q.y*.5+.5; vec4 p=f; p.xyz+=dv*len*z*(1.-en*.5); p.xy+=u*(z-.45)*iP.w*(.3+en*1.4)+vec2(u.y,-u.x)*q.x*iP.w; p.xyz-=normalize(f.xyz)*iP.w*.35; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 q; varying float sd,k_,en; uniform float time; ${NZ} void main(){ float z=q.y*.5+.5, t=time+sd*3.; float n=vn(vec2(q.x*1.5+sd,z*1.7-t*1.7))*.6+vn(vec2(q.x*3.4-sd,z*3.9-t*3.3))*.28+vn(vec2(q.x*8.+sd,z*8.5-t*5.6))*.12; float side=(vn(vec2(sd,z*1.3-t*1.25))-.5)*1.15*z; float wd=mix(.78,.1,pow(z,.85))*smoothstep(-.02,.16,z); float f=(wd-abs(q.x+side))/.5+(n-.52)*2.1*(.35+z); f*=smoothstep(1.,.72,z+ (1.-n)*.35); f=mix(f,1.1-length(q)*1.5+(n-.5)*1.6,en); f=clamp(f*k_*1.25,0.,1.); if(f<.02) discard; float h=clamp(f*1.25-z*.42+(n-.5)*.5,0.,1.); vec3 c=mix(vec3(.75,.055,.008),vec3(2.7,.62,.07),smoothstep(.05,.5,h)); c=mix(c,vec3(4.4,2.35,.75),smoothstep(.5,1.,h)); gl_FragColor=vec4(c*(.75+.35*k_),smoothstep(0.,.34,f)*.94);` + TONE })); this.m.frustumCulled = false; this.m.renderOrder = 4; this.m.visible = false; parent.add(this.m);
  }
  begin() { this.k = 0; }
  add(p, size, x, y, z, k = 1) { const i = this.k; if (i >= this.n || k < 0.03) return; this.k++; this.P.setXYZW(i, p.x, p.y, p.z, size); this.L.setXYZW(i, x, y, z, k); }
  end() { this.geo.instanceCount = this.k; this.m.visible = this.k > 0; if (this.k) for (const a of [this.P, this.L]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.k * 4); a.needsUpdate = true; } }
}
/** A light column over a place that matters. */
export class Beacon {
  constructor(parent, color = 0x7dffb0, r = 3, h = 60) {
    this.u = { c: { value: new THREE.Color(color) }, time: air.time, k: { value: 1 } }; this.m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: 'varying vec2 u_; void main(){ u_=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u_; uniform vec3 c; uniform float time,k; void main(){ float a=pow(1.-u_.y,2.6)*.34+smoothstep(.035,0.,u_.y)*1.1; a*=.82+.18*sin(u_.y*46.-time*5.); gl_FragColor=vec4(c*a*k,1.);' + TONE })); this.m.renderOrder = 3; this.m.visible = false; parent.add(this.m);
  }
  set(p, k = 1) { this.m.visible = !!p; if (p) this.m.position.copy(p); this.u.k.value = k; }
}
/** First solid thing below a point: { y, wet }. */
export function floor(g, x, z, from) { const h = g.physics.height(x, z), wet = g.world.water !== undefined && h < g.world.water - 0.5, top = from === undefined ? h : Math.max(h, from - g.physics.cast({ x, y: from, z }, DOWN, from - h + 1)); return wet && top < g.world.water ? { y: g.world.water, wet: true } : { y: top, wet: false }; }
export { clamp, ease, lerp, rand };
