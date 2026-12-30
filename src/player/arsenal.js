import { HOT } from '../config.js';
import * as THREE from 'three';
import { buildParts, clamp, ease, rand, smooth, angDiff } from '../core/util.js';
import { NOISE } from '../world/shaders.js';
import { blade as cutout } from './plates.js';
import { shimmer } from '../fx/haze.js';
import { Colossus } from './colossus.js';
import { Legion } from './legion.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', add = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });
const FULL = 1.15, SCAN = 11, BLADE = 20, SPIN = 1.75, LONG = 52, RED = 0xff3a22, WHITE = 0xfff0d8;

/** The newer tools of the suit: the held blast, flares, the scan, the blade, the wrist lasers, and the two big calls. */
export class Arsenal {
  constructor(game, ab) {
    this.g = game; this.ab = ab; this.wind = 0; this.flares = []; this.scanT = 0; this.bladeT = 0; this.cut = null; this.turn = 0; this.marks = []; this.colossus = new Colossus(game); this.legion = new Legion(game);
    const S = game.scene, put = (o, order = 8) => { o.visible = false; o.frustumCulled = false; o.renderOrder = order; S.add(o); return o; };
    // the ball of light between the hands
    this.orb = put(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), add({ side: THREE.FrontSide, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec3 n,e,q; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec3 n,e,q; uniform vec3 c; uniform float k,time; ${NOISE} void main(){ float f=max(0.,dot(normalize(n),normalize(e))); vec2 s=vec2(atan(q.z,q.x)*2.,q.y*3.); float a=vn(s*2.+vec2(time*3.,-time*5.)), b=vn(s*5.-vec2(time*7.,time*4.)); float veins=smoothstep(.12,0.,abs(a-.5)*(.6+b)); gl_FragColor=vec4((c*(pow(f,2.)*1.1+veins*f*1.6)+vec3(1.)*pow(f,9.-5.*k)*(1.+2.*k))*(.4+.6*k),1.);` + TONE })));
    // two cutting beams
    this.rays = [1, -1].map(() => { const o = put(new THREE.Mesh(game.fx.beam.geometry, game.fx.beam.material.clone())); o.material.uniforms.c.value.set(RED); return o; }); this.el = [0, 0];
    this.sword(); this.trail = new Ribbon(S); this.sonar = put(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), add({ side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec3 q; varying vec3 n,e; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 q,n,e; uniform float k; void main(){ float f=pow(1.-abs(dot(normalize(n),normalize(e))),3.); float g=smoothstep(.93,1.,abs(sin(q.y*70.)))*.35; gl_FragColor=vec4(vec3(.25,.85,1.)*(f*.5+g*.22)*(1.-k)*(1.-k),1.);' + TONE })));
  }
  /** The blade that slides out over the right hand, and the housing it comes from. */
  sword() {
    const s = new THREE.Shape(); [[-0.018, 0], [0.03, 0], [0.036, 0.5], [0.03, 0.74], [0, 0.98], [-0.012, 0.8], [-0.02, 0.4]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 }); g.translate(0, 0, -0.003); g.rotateY(Math.PI / 2); g.rotateX(Math.PI); // along the arm, edge forward
    this.swordU = { c: { value: new THREE.Color() }, k: { value: 0 }, time: { value: 0 } }; const m = add({ uniforms: this.swordU, vertexShader: 'varying vec3 q,n,e; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: `varying vec3 q,n,e; uniform vec3 c; uniform float k,time; ${NOISE} void main(){ float l=-q.y; if(l>k) discard; float t=vn(vec2(l*9.-time*9.,q.z*30.)), f=1.-abs(dot(normalize(n),normalize(e))), tip=smoothstep(k-.06,k,l)*(1.-step(.97,k)); float edge=smoothstep(-.005,.03,abs(q.z-.008)); gl_FragColor=vec4(c*(.85+.5*t+edge*1.3+f*.6)+vec3(1.)*(.4+edge*.8+tip*2.),1.);` + TONE });
    this.blade = new THREE.Group(); const b = new THREE.Mesh(g, m); b.renderOrder = 8; b.frustumCulled = false; b.position.set(0, -0.2, 0); const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.012, 0.95, 10, 1, true).translate(0, -0.68, 0), add({ uniforms: this.swordU, vertexShader: 'varying vec3 q,n,e; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 q,n,e; uniform vec3 c; uniform float k; void main(){ float l=-q.y-.2; if(l>k) discard; float f=abs(dot(normalize(n),normalize(e))); gl_FragColor=vec4(c*pow(f,3.)*.34,1.);' + TONE })); glow.frustumCulled = false; glow.renderOrder = 8;
    this.hilt = new THREE.Mesh(buildParts([cutout([[0.02, 0.1], [0.035, 0.07], [0.035, -0.09], [0.01, -0.13], [-0.012, -0.13], [-0.012, 0.1]], 0.03, 0, [0, -0.09, 0], [0, 0, 0], 0.005), cutout([[0.036, 0.06], [0.044, 0.04], [0.044, -0.06], [0.036, -0.08]], 0.012, 1, [0, -0.09, 0], [0, 0, 0], 0.002)], [0x3c4046, 0xc9a04a]), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.4 }));
    this.blade.add(b, glow, this.hilt); this.blade.visible = false; this.blade.position.set(0, 0, 0.052); this.tip = new THREE.Object3D(); this.tip.position.set(0, -1.18, 0); this.root = new THREE.Object3D(); this.root.position.set(0, -0.34, 0); this.blade.add(this.tip, this.root);
  }
  reset() {
    this.wind = 0; this.flares.length = 0; this.scanT = this.bladeT = this.turn = 0; this.cut = null; this.orb.visible = this.sonar.visible = false; for (const r of this.rays) r.visible = false; this.trail.clear(); this.xray(false); this.colossus.off(true); this.legion.reset();
  }
  /** Both hands are taken. */
  get busy() { return !!this.cut; }
  act(id) { return id === 'blast' ? this.wind > 0 : id === 'flares' ? this.flares.length > 0 : id === 'scan' ? this.scanT > 0 : id === 'blade' ? this.bladeT > 0 : id === 'lasers' ? !!this.cut : id === 'colossus' ? this.colossus.on : id === 'legion' ? this.legion.on : false; }
  /** Seconds left, for the slot on the screen. */
  left(id) { return id === 'scan' ? this.scanT : id === 'blade' ? this.bladeT : id === 'colossus' ? this.colossus.t : id === 'legion' ? this.legion.t : 0; }

  step(dt, busy) {
    const { g, ab } = this, p = g.player, i = g.input; this.stepFlares(dt); this.stepCut(dt); this.colossus.step(dt); this.legion.step(dt);
    if (p.dead > 0) { this.wind = 0; this.bladeT = 0; this.cut = null; this.turn = 0; return; }
    if (this.scanT > 0 && (this.scanT -= dt) <= 0) this.xray(false); else if (this.scanT > 0) this.xray(true);
    if (this.bladeT > 0) { this.bladeT -= dt; if (this.bladeT <= 0) this.sheath(); else this.parryCut(); }
    if (i.hit('Backquote')) this.flare(); if (i.hit('Tab')) this.scan(); this.charge(dt, busy);
  }

  // ---------------------------------------------------------------- the held blast
  charge(dt, busy) {
    const { g, ab } = this, p = g.player, down = g.input.down('M1'), hold = (this.press = down ? (this.press ?? 0) + dt : 0) > 0.15 && !busy && !p.beam && !this.cut, free = ab.overdrive > 0;
    if (hold && ab.cd.blast <= 0 && (this.wind > 0 || free || p.energy >= 14)) {
      const was = this.wind; if (!was) g.sound.play('windup'); if (free || p.energy > 1) { this.wind = Math.min(1, was + dt / (free ? FULL * 0.6 : FULL)); if (!free) p.energy = Math.max(0, p.energy - (this.wind < 1 ? 24 : 0) * dt - p.st.regen * dt); }
      p.aimHold[0] = p.aimHold[1] = 0.3; this.hands(v); const c = HOT, k = this.wind; if (Math.random() < (0.4 + k) * g.fx.scale) { d.randomDirection().multiplyScalar(rand(0.7, 1.7) * (p.size ?? 1)); g.fx.streak.emit(w.copy(v).add(d), p.vel.x - d.x * 5, p.vel.y - d.y * 5, p.vel.z - d.z * 5, 1, 0.72, 0.34, 0.19, 0.012, 0, -1e4); }
      if (k > 0.5 && Math.random() < 0.18) g.fx.bolt(p.suit[Math.random() < 0.5 ? 'palmL' : 'palmR'].getWorldPosition(new THREE.Vector3()), v.clone(), c, 0.12); g.fx.light(v, 0xffe0b8, 1.5 + 4 * k); p.shake = Math.max(p.shake, 0.16 * k * k);
      if (was < 1 && k >= 1) { g.sound.play('full'); g.fx.ring(v, 0.9, c, p.aimDir, 0.2); g.input.rumble(0.5, 120); }
    } else if (this.wind > 0) { if (this.wind > 0.2 && !busy) this.loose(); this.wind = 0; }
  }
  /** Just in front of both palms. */
  hands(out) { const p = this.g.player, s = p.suit; s.palmL.getWorldPosition(out); s.palmR.getWorldPosition(u); return out.lerp(u, 0.5).addScaledVector(p.aimDir, 0.3 + 0.2 * (p.size ?? 1)); }
  loose() {
    const { g, ab } = this, p = g.player, k = this.wind, c = HOT; this.hands(v); if (p.target) ab.lead(p.target, v, 150, w); else w.copy(p.aim); w.sub(v).normalize(); ab.cd.blast = 0.7;
    g.shots.add({ own: true, p: v, v: w.multiplyScalar(150), dmg: (60 + 340 * k * k) * ab.mult('pulse') * (p.might ?? 1), life: 2.4, color: c, size: 0.2 + 0.42 * k, len: 1.6 + k * 2, blast: 2.4 + 5 * k, kind: 'strike', push: 10 + 26 * k, big: true, tr: g.fx.trails.get(c, 0.25 + 0.5 * k) });
    d.copy(w).normalize(); g.fx.muzzle(v, d, c, true, p.fp); g.fx.ring(v, 1.4 + 2.6 * k, c, d, 0.32); if (k > 0.9) { g.fx.ring(w.copy(v).addScaledVector(d, 1.5), 2.2, 0xffffff, d, 0.24); shimmer.add(v, 4, 'ring', 0.35); } g.fx.light(v, c, 90 + 200 * k);
    p.vel.addScaledVector(d, -(p.mode === 'ground' ? 3 : 9) * k); p.punch.kick(6 + 14 * k); p.dip.kick(0.5 + 0.5 * k); p.suit.motion.hit?.(0.5 * k, 0, 0.5 * k); p.shake = Math.max(p.shake, 0.2 + 0.35 * k); g.input.rumble(0.4 + 0.6 * k, 220); g.sound.play('cannon', 0.5 + 0.5 * k); g.goals.bump('blasts'); if (k >= 1) g.slow(0.05);
  }

  // ---------------------------------------------------------------- flares
  flare(auto = false) {
    const { g, ab } = this, p = g.player; if (ab.cd.flares > 0) return auto ? false : ab.deny(); if (!ab.spend(8)) return auto ? false : ab.deny('Not enough energy'); ab.cd.flares = 7; const f = p.vel.lengthSq() > 16 ? d.copy(p.vel).normalize() : p.forward(d), r = w.set(-f.z, 0, f.x).normalize(), n = 10;
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, j = Math.floor(i / 2); g.fx.after(j * 0.07, () => { if (g.state !== 'play') return; u.copy(p.pos).addScaledVector(r, s * 0.3); u.y += 0.2; const o = { p: u.clone(), v: r.clone().multiplyScalar(s * (13 + j * 4)).addScaledVector(p.vel, 0.55).addScaledVector(f, -6 - j * 2), t: 0, life: rand(2.6, 3.4), k: rand(6.28) }; o.v.y += 7 - j * 1.6; this.flares.push(o); g.fx.sparks(u, 5, 0xffd9a0, 9, 0.1); if (j === 0) this.lure(); }); }
    g.sound.play('flares'); g.fx.ring(p.pos, 2.4, 0xffc890, f, 0.25); if (g.shots.hunters.length) g.voice.say('flares'); g.goals.bump('flares'); return true;
  }
  /** Every hunter close enough goes for a flare instead. */
  lure() { const { g } = this, P = g.player; let n = 0; for (const o of g.shots.list) if (!o.own && o.seek && !o.bait && !o.gone && o.p.distanceTo(P.pos) < 130) { o.bait = this.flares[n++ % this.flares.length]; o.lock = false; o.life = Math.max(o.life, o.t + 4); } if (n) { g.goals.bump('lured', n); g.hud.toast(n > 1 ? `${n} hunters lured away` : 'Hunter lured away', true); } }
  stepFlares(dt) {
    const { g } = this; if (!this.flares.length) return; this.flares = this.flares.filter((o) => {
      o.t += dt; o.v.multiplyScalar(Math.exp(-1.1 * dt)); o.v.y -= 5.5 * g.world.def.gravity * dt; const l = o.v.length() * dt; if (l > 1e-4 && g.physics.cast(o.p, w.copy(o.v).normalize(), l + 0.2) < l + 0.2) o.v.multiplyScalar(-0.3); o.p.addScaledVector(o.v, dt); const k = Math.min(1, (o.life - o.t) * 2) * (0.8 + 0.2 * Math.sin(o.t * 41 + o.k));
      if (k > 0) { g.fx.hot.emit(o.p, 0, 0, 0, 3, 2.3, 1.4, 0.05, 1.05 * k, 0); g.fx.hot.emit(o.p, rand(-2, 2), rand(-2, 1), rand(-2, 2), 1, 0.55, 0.2, rand(0.2, 0.5), 0.2, 3); if (Math.random() < 0.5 * g.fx.scale) g.fx.puffs.emit(o.p, rand(-0.4, 0.4), rand(0, 0.6), rand(-0.4, 0.4), { size: 0.16, to: rand(0.7, 1.15), life: rand(1.3, 2.4), a: 0.26, color: [0.86, 0.85, 0.84], hot: 0.1, lift: 0.5 }); } o.dead = o.t >= o.life; return !o.dead;
    });
  }

  // ---------------------------------------------------------------- scan
  scan() {
    const { g, ab } = this, p = g.player; if (ab.cd.scan > 0) return ab.deny(); if (!ab.spend(8)) return ab.deny('Not enough energy'); ab.cd.scan = 17; this.scanT = SCAN; this.ping = 0; g.sound.play('scan'); g.input.rumble(0.25, 90); g.goals.bump('scans'); const n = g.enemies.alive.length; if (n) g.voice.say('scan'); if (!n) g.hud.toast('No monsters near');
  }
  /** A see-through copy of every monster, drawn over whatever stands in front of it. */
  xray(on) {
    for (const e of this.g.enemies.list) { const R = e.rig, m = R.B?.mesh; if (!m) continue; if (on && !e.dead && !R.x) { const x = new THREE.SkinnedMesh(m.geometry, this.ghost()); x.bind(m.skeleton, m.bindMatrix); x.frustumCulled = false; x.renderOrder = 9; x.castShadow = x.receiveShadow = false; m.parent.add(x); x.position.copy(m.position); x.quaternion.copy(m.quaternion); x.scale.copy(m.scale); R.x = x; } if (R.x) R.x.visible = on && !e.dead; }
    if (!on) for (const o of this.g.enemies.bodies) if (o.R.x) o.R.x.visible = false;
  }
  ghost() {
    if (this.gm) return this.gm; const U = (this.gU = { uXk: { value: 1 }, uXt: { value: 0 } }), m = (this.gm = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, metalness: 1, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, envMapIntensity: 0 }));
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uXk,uXt;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float f=1.-abs(dot(normalize(vViewPosition),normalize(normal))); float l=.75+.25*sin(gl_FragCoord.y*1.4-uXt*9.); totalEmissiveRadiance+=vec3(1.,.36,.1)*(pow(f,2.2)*1.5+.06)*l*uXk; }'); }; m.customProgramCacheKey = () => 'xray1'; return m;
  }

  // ---------------------------------------------------------------- blade
  drawBlade() { const { g } = this, p = g.player; this.bladeT = BLADE; this.edge = 0; p.suit.joints.foreR.add(this.blade); this.blade.visible = true; g.sound.play('blade'); p.suit.joints.foreR.getWorldPosition(v); g.fx.sparks(v, 22, p.suit.glowHex, 8, 0.1); g.fx.flash(v, 0.9, p.suit.glowHex, 0.14); this.ab.melee.n = 0; this.ab.melee.open = 0; }
  sheath() { this.bladeT = 0; this.g.sound.play('bladeoff'); }
  /** Shots that come near a swinging blade are cut out of the air. */
  parryCut() { const M = this.ab.melee; if (!M.active) return; const p = this.g.player; v.set(Math.sin(p.facing), 0, Math.cos(p.facing)); w.copy(p.pos).addScaledVector(v, 3.2); this.g.shots.cut(p.pos, w, 1.7); }

  // ---------------------------------------------------------------- wrist lasers
  lasers(p) { const { g, ab } = this; this.cut = { t: 0, hit: new Map(), n: 0, was: p.facing }; p.suit.clip = null; p.suit.act = { name: 'lasers', t: 0, d: SPIN }; ab.melee.b = null; p.slam = false; p.dash = null; p.evade = null; if (p.mode === 'boost') p.mode = 'hover'; this.el[0] = this.el[1] = p.mode === 'ground' ? 0.01 : -0.08; g.sound.play('lasers'); g.goals.bump('lasers'); }
  stepCut(dt) {
    const C = this.cut; this.turn = 0; if (!C) return; const { g, ab } = this, p = g.player; C.t += dt; if (C.t >= SPIN || p.dead > 0) { this.cut = null; for (const r of this.rays) r.visible = false; g.sound.play('rackoff', 0.8); return; }
    const on = smooth((C.t - 0.3) / 0.14) * (1 - smooth((C.t - SPIN + 0.16) / 0.12)); this.turn = 9.2 * smooth((C.t - 0.26) / 0.3) * (1 - smooth((C.t - SPIN + 0.35) / 0.35)); C.on = on; if (on < 0.4) return; p.invuln = Math.max(p.invuln, 0.05); C.n++;
    [1, -1].forEach((s, k) => {
      const az = p.facing + (s * Math.PI) / 2; this.wrist(k, v); let best = null, near = 0.75; const foes = g.enemies.alive.filter((e) => e.grow >= 1);
      for (const e of foes) { const dx = e.center.x - v.x, dz = e.center.z - v.z, l = Math.hypot(dx, dz); if (l > LONG) continue; const a = Math.abs(angDiff(az, Math.atan2(dx, dz))); if (a < near) { near = a; best = Math.atan2(e.center.y - v.y, l); } }
      const rest = p.altitude > 3 ? -0.1 : 0.012; this.el[k] += (clamp(best ?? rest, -1.15, 1.15) - this.el[k]) * ease(20, dt); const ce = Math.cos(this.el[k]); d.set(Math.sin(az) * ce, Math.sin(this.el[k]), Math.cos(az) * ce); const len = g.physics.cast(v, d, LONG); (C.ends ??= [new THREE.Vector3(), new THREE.Vector3()])[k].copy(v).addScaledVector(d, len); const end = C.ends[k];
      for (const e of foes) { const dx = e.center.x - v.x, dz = e.center.z - v.z, l = Math.hypot(dx, dz); if (l > LONG + e.radius || (C.hit.get(e) ?? -1) > C.t - 0.19) continue; if (Math.abs(angDiff(az, Math.atan2(dx, dz))) > Math.atan2(e.radius + 0.5, Math.max(l, 0.5)) + this.turn * dt) continue; const y = v.y + Math.tan(this.el[k]) * l; if (y < e.pos.y - 2 || y > e.pos.y + e.height + 2 || !(len > l - e.radius - 1 || g.physics.clear(v, e.center))) continue; C.hit.set(e, C.t); w.set(e.center.x - (dx / (l || 1)) * e.radius * 0.7, clamp(y, e.pos.y, e.pos.y + e.height), e.center.z - (dz / (l || 1)) * e.radius * 0.7); ab.hit(e, 175 * ab.mult('lab') * (p.might ?? 1), w, 'lance'); g.fx.sparks(w, 26, 0xff8a50, 16, 0.18); g.fx.flash(w, 1.4, RED, 0.12); shimmer.add(w, 2, 'heat', 0.3); }
      g.shots.cut(v, end, 1); if (len < LONG - 1) { if (C.n % 2 === k) g.fx.melt(end, d, RED, 0.34); if (C.n % 4 === k * 2) { g.world.blast(end, 2, 4.5); g.fx.sparks(end, 9, 0xffb070, 14, 0.14); } }
    });
    if (C.n % 3 === 0) { p.shake = Math.max(p.shake, 0.24); g.fx.light(v, RED, 42); }
  }
  wrist(k, out) { return this.g.player.suit.joints[k ? 'handR' : 'handL'].getWorldPosition(out); }

  render(dt, alpha) {
    const { g } = this, p = g.player, S = p.suit, c = S.glowHex; this.colossus.render(); this.legion.render(dt, alpha); const U = this.orb.material.uniforms, k = this.wind; this.orb.visible = k > 0.02 && !(p.dead > 0); if (this.orb.visible) { this.hands(this.orb.position); this.orb.scale.setScalar((0.07 + 0.2 * k) * (1 + 0.07 * Math.sin(g.world.time * 47)) * Math.sqrt(p.size ?? 1)); U.c.value.set(c); U.k.value = k; U.time.value += dt; }
    const C = this.cut; this.rays.forEach((r, i) => { r.visible = !!C?.ends && C.on > 0.05; if (!r.visible) return; this.wrist(i, v); const s = i ? -1 : 1, az = p.facing + (s * Math.PI) / 2, ce = Math.cos(this.el[i]); d.set(Math.sin(az) * ce, Math.sin(this.el[i]), Math.cos(az) * ce); const l = v.distanceTo(C.ends[i]); r.position.copy(v); r.quaternion.setFromUnitVectors(Z, d); const f = 0.13 * C.on * rand(0.85, 1.15) * (p.size ?? 1); r.scale.set(f, f, l); r.material.uniforms.len.value = l; r.material.uniforms.time.value += dt; });
    // blade: grows out of the wrist, shrinks back into it
    if (this.blade.visible) { if (this.blade.parent !== S.joints.foreR) S.joints.foreR.add(this.blade); const to = this.bladeT > 0 ? 1 : 0; this.edge = clamp((this.edge ?? 0) + Math.sign(to - this.edge) * dt * 4.5); this.swordU.k.value = this.edge; this.swordU.c.value.set(c); this.swordU.time.value += dt; if (!to && this.edge <= 0) { this.blade.visible = false; this.trail.clear(); } else { this.root.getWorldPosition(v); this.tip.getWorldPosition(w); this.trail.add(dt, v, w, c, this.ab.melee.active || p.dash ? 1 : 0); } } this.trail.render(dt);
    const s = this.sonar; if (this.scanT > 0) { this.ping = (this.ping ?? 0) + dt; const a = this.ping / 1.1; s.visible = a < 1; if (s.visible) { s.position.copy(p.rpos); s.scale.setScalar(4 + 150 * a); s.material.uniforms.k.value = a; } this.gU && ((this.gU.uXt.value += dt), (this.gU.uXk.value = Math.min(1, this.scanT) * smooth(this.ping / 0.5))); } else s.visible = false;
  }
}

/** The bright sheet that follows a cutting edge. */
class Ribbon {
  constructor(scene, n = 22) {
    this.n = n; this.list = []; const g = (this.geo = new THREE.BufferGeometry()), ix = []; this.P = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); this.K = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('k', this.K); for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.m = new THREE.Mesh(g, add({ uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'attribute vec2 k; varying vec2 u; void main(){ u=k; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; void main(){ float a=u.x*u.x, t=u.y; float e=smoothstep(.55,1.,t); gl_FragColor=vec4((c*(.25*t+e*1.1)+vec3(1.)*e*e*u.x*1.2)*a,1.);' + TONE })); this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; scene.add(this.m);
  }
  clear() { this.list.length = 0; this.m.visible = false; }
  add(dt, a, b, color, live) { this.m.material.uniforms.c.value.set(color); if (dt > 0 && live) { this.list.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.list.length > this.n) this.list.pop(); } }
  render(dt) { for (const o of this.list) o.t += dt; while (this.list.length && this.list.at(-1).t > 0.17) this.list.pop(); const L = this.list; this.m.visible = L.length > 1; if (!this.m.visible) return; for (let i = 0; i < this.n; i++) { const o = L[Math.min(i, L.length - 1)], k = Math.max(0, 1 - o.t / 0.17); this.P.setXYZ(i * 2, o.a.x, o.a.y, o.a.z); this.P.setXYZ(i * 2 + 1, o.b.x, o.b.y, o.b.z); this.K.setXY(i * 2, k, 0); this.K.setXY(i * 2 + 1, k, 1); } this.P.needsUpdate = this.K.needsUpdate = true; }
}
