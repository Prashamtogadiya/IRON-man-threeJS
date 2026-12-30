import * as THREE from 'three';
import { Suit } from '../player/suit.js';
import { clamp, ease, rand, angDiff, smooth } from '../core/util.js';
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), UP = { x: 0, y: 1, z: 0 };

/** The rival suit: the same armour as the player's, larger, darker, and worn by somebody else. */
export function vael() {
  const S = new Suit('vael'), root = new THREE.Group(), K = 1.22; S.root.scale.setScalar(K); root.add(S.root); S.mat.envMap = null; const hue = S.glowC.clone();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.75, 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, t: { value: 0 }, c: { value: hue } }, vertexShader: 'varying vec3 n,e,p; void main(){ p=position; vec4 q=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 n,e,p; uniform float k,t; uniform vec3 c; void main(){ float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.); float g=smoothstep(.9,1.,abs(sin(p.y*9.+t*3.)))*.35; vec2 hx=vec2(atan(p.x,p.z)*5.,p.y*4.); hx.x+=.5*mod(floor(hx.y),2.); vec2 hc=abs(fract(hx)-.5); float cell_=smoothstep(.44,.5,max(hc.x,hc.y)); gl_FragColor=vec4(c*(f*f*.75+g*.12+cell_*(.05+f*.5))*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); shell.visible = false; root.add(shell);
  const R = { root, mat: S.one?.material ?? S.mat, suit: S, spheres: [[0, 0.1, 0, 1.05], [0, 0.85, 0, 0.34]], weak: 1, height: 1.6, hand: [-0.4, 0.4, 0.4], dispose() { root.removeFromParent(); S.unfuse(); S.mat.dispose(); shell.material.dispose(); } };
  R.anim = (t, e, dt) => {
    const V = e.vel, sp = V.length(), fast = e.state === 'lunge' || e.state === 'drop', mode = e.stun > 0 ? 'air' : fast ? 'boost' : 'hover', a = e.pose ??= { L: 0, R: 0, s: 0 }; a.L += ((e.aimL ?? 0) - a.L) * ease(16, dt); a.R += ((e.aimR ?? 0) - a.R) * ease(16, dt); a.s = Math.max(0, a.s - dt * 3); if (e.punch) { a.s = 1; e.punch = false; }
    const want = fast ? clamp(Math.atan2(Math.hypot(V.x, V.z), V.y), 0, 2.6) : clamp((V.x * Math.sin(e.yaw) + V.z * Math.cos(e.yaw)) * 0.02, -0.5, 0.5); S.root.rotation.x += (want - S.root.rotation.x) * ease(9, dt); S.root.rotation.z += ((fast ? 0 : -clamp((V.x * Math.cos(e.yaw) - V.z * Math.sin(e.yaw)) * 0.025, -0.5, 0.5)) - S.root.rotation.z) * ease(8, dt); if (e.stun > 0) S.root.rotation.x = Math.sin(t * 9) * 0.06 + 0.35;
    S.update(dt, { mode, speed: 0, moveAngle: 0, v: V, yaw: e.yaw, lookYaw: 0, lookPitch: 0, launchT: 0, evade: false, alt: 9, hurt: 1 - e.hp / e.max, power: e.stage > 2 ? 1 : 0, sole: e.pos.y - 1, ground: null, thrust: e.stun > 0 ? 0 : fast ? 1 : 0.5, aim: e.aimDir ?? V, aimL: a.L, aimR: a.R, landT: 0, landHard: 0, strikeT: a.s, vy: V.y, beam: e.state === 'ray', bank: 0 });
    const g = e.guard > 0 && e.stun <= 0 ? 1 : 0, s = shell.material.uniforms; s.k.value += (g - s.k.value) * ease(8, dt); s.t.value = t; shell.visible = s.k.value > 0.02;
  };
  return R;
}

/** How he fights. Every attack has a tell and an answer, like the others; from the second stage his shield has to be punched open. */
export const duel = {
  vael(e, dt, P) {
    const { g } = this, S = e.stage ?? 1, F = g.physics; e.toYaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z); (e.aimDir ??= new THREE.Vector3()).copy(P.pos).sub(e.pos).normalize(); e.aimL = e.aimR = 0; const c = 0xff3a22;
    if (e.state === 'lunge') {
      if (e.st < 0.55) { e.wind = e.st / 0.55; e.vel.multiplyScalar(Math.exp(-5 * dt)); e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 12, dt); return; }
      e.wind = 0; e.tr ??= g.fx.trails.get(c, 0.3); const d = e.pos.distanceTo(P.pos), hit = this.chase(e, dt, P.pos, clamp(P.vel.length() * 1.1 + 10, 40, 80), 1.7, 0.7); if (hit) { g.voice.line('vael', 'crash'); return this.crash(e, hit, 2.4); }
      if (d < 2.6) { e.punch = true; g.sound.play('smash', 1, e.pos); P.damage(e.dmg * 1.5, e.pos, 24); g.fx.sparks(P.pos, 30, 0xffd0a0, 14, 0.14); this.endDive(e, rand(1.4, 2.4)); e.vel.multiplyScalar(-0.35); e.vel.y = 9; } else if (e.st > 3.4) this.endDive(e, 1.2); return;
    }
    if (e.state === 'rise') { e.wind = Math.min(1, e.st / 1.1); u.set(P.pos.x, Math.max(P.pos.y, F.height(P.pos.x, P.pos.z)) + 27, P.pos.z); this.cruise(e, dt, u, 46, 4); this.turn(e, e.toYaw, 8, dt); if (e.st > 1.1) { e.state = 'drop'; e.st = 0; e.wind = 0; e.at = P.pos.clone(); e.at.y = F.height(P.pos.x, P.pos.z); const h = F.cast({ x: e.at.x, y: P.pos.y + 1, z: e.at.z }, { x: 0, y: -1, z: 0 }, 200); e.at.y = P.pos.y + 1 - Math.min(h, 199); g.fx.zone(e.at, 12, c, 0.85); g.sound.play('charge', 1, e.pos); } return; }
    if (e.state === 'drop') { w.copy(e.at).sub(e.pos); const l = w.length(); if (e.st < 0.5) { e.vel.multiplyScalar(Math.exp(-6 * dt)); return; } e.vel.copy(w).multiplyScalar(85 / (l || 1)); e.pos.addScaledVector(e.vel, Math.min(dt, l / 85)); if (l < 2.5 || e.st > 1.5) { e.pos.copy(e.at); e.pos.y += 1.3; e.vel.set(0, 0, 0); g.fx.impact(e.at, UP, 9, c); this.shock({ ...e, pos: e.at, height: 4 }, 12, e.dmg * 1.6); e.state = 'move'; e.cd3 = rand(9, 13); e.cd = 1.6; e.open = 1.4; } return; }
    if (e.state === 'ray') { e.vel.multiplyScalar(Math.exp(-2 * dt)); e.pos.addScaledVector(e.vel, dt); this.turn(e, e.toYaw, 2, dt); e.rig.suit.core.getWorldPosition(v); this.sweepRay(e, dt, P, v); if (e.state !== 'ray') e.cd3 = rand(8, 12); return; }
    // circling, firing and choosing
    e.orbit += e.dir * dt * (0.5 + S * 0.14); if (e.flip === undefined || (e.flip -= dt) <= 0) { e.flip = rand(2, 4.5); e.dir *= -1; } const R = 17 + Math.sin(e.t * 0.7) * 6, lo = F.height(e.pos.x, e.pos.z) + 2.2; u.set(P.pos.x + Math.cos(e.orbit) * R, Math.max(lo, P.pos.y + 2 + Math.sin(e.t * 1.1) * 4), P.pos.z + Math.sin(e.orbit) * R); this.cruise(e, dt, u, e.dist > 60 ? 62 : e.speed, 3); this.turn(e, e.toYaw, 9, dt);
    if (e.dodge > 0) e.dodge -= dt; else if (S > 1 && g.shots.list.some((o) => o.own && o.p.distanceToSquared(e.pos) < 110) && Math.random() < 0.05 * S) { e.dodge = 2.4; e.vel.addScaledVector(w.set(Math.cos(e.yaw) * e.dir, 0.2, -Math.sin(e.yaw) * e.dir), 26); g.fx.ring(e.pos, 2.4, c, w, 0.3); g.sound.play('dodge', g.near(e.pos, 90), e.pos); }
    if (S > 1 && e.guard <= 0 && (e.gcd = (e.gcd ?? 3) - dt) <= 0) { e.gcd = 16; e.guard = 9; g.hud.say('His shield is up', 'Shots cannot break it. Your fists can', true); g.sound.play('shield', 1, e.pos); }
    const see = e.dist < 95 && F.clear(e.pos, P.pos); if (e.vol > 0) { e['aim' + (e.vol % 2 ? 'L' : 'R')] = 1; if ((e.vt -= dt) <= 0) { e.vt = S > 2 ? 0.13 : 0.19; e.vol--; e.rig.suit[e.vol % 2 ? 'palmR' : 'palmL'].getWorldPosition(v); this.predict(v, 82, u, 0.75).sub(v).normalize().multiplyScalar(82); g.shots.add({ own: false, p: v.clone(), v: u.clone(), dmg: e.dmg * 0.42, life: 2.4, color: c, size: 0.2, len: 1.9 }); g.fx.flash(v, 0.4, c, 0.08); g.sound.play('pulse', g.near(v, 110), v); } return; }
    if (!see) return; if (e.cd3 <= 0 && S > 1) { if (S > 2 && Math.random() < 0.55) { e.state = 'rise'; e.st = 0; this.tell(e, 'Dive'); } else { e.state = 'ray'; e.st = 0; e.rayAt = P.pos.clone(); g.sound.play('charge', 1, e.pos); this.tell(e, 'Ray'); } return; }
    if (e.cd2 <= 0) { e.cd2 = rand(6, 9) / (0.8 + S * 0.2); if (S > 1 && Math.random() < 0.45) { this.tell(e, 'Hunters'); for (let i = 0; i < 2 + S; i++) { const a = (i - (1 + S) / 2) * 0.7; g.shots.hunter(v.copy(e.pos).setY(e.pos.y + 1), w.set(Math.sin(e.yaw + a) * 14, 20, Math.cos(e.yaw + a) * 14), e.dmg * 0.6, { from: e, rise: 0.5 }); } } else { e.state = 'lunge'; e.st = 0; this.tell(e, 'Lunge'); g.sound.play('ignite', 1, e.pos); } return; }
    if (e.cd <= 0) { e.vol = 3 + S * 2; e.vt = 0.25; e.cd = rand(1.7, 2.6) / (0.8 + S * 0.15); }
  },

  // ---------------------------------------------------------------- boss stages
  /** Every boss has three stages. At the end of each it is thrown off balance: the moment to go in with the fists. */
  stageUp(e) {
    if (e.meta.stage) return e.meta.stage(e, this); const { g } = this; e.stage = (e.stage ?? 1) + 1; e.wind = 0; e.ray = null; e.vol = 0; e.throwing = false; e.guard = 0; g.fx.trails.drop(e.tr); e.tr = null; if (e.state !== 'leap') e.state = 'move'; e.stun = 4.4; e.open = 4.4; e.broken = 4.4; e.rage = true; e.vel.multiplyScalar(0.2);
    g.slow(0.7); g.fx.explode(e.center, e.radius * 1.6 + 1.5, 0xffb070); g.sound.play(e.type === 'vael' ? 'smash' : 'boom', 1, e.center); this.call(e, 'rage'); g.voice.say('stagger'); g.player.shake = Math.max(g.player.shake, 0.6); g.hud.say('Off balance', `Get close and press ${g.input.label('KeyV')}`); g.goals.bump('stages');
  },
  /** It recovers angrier: a wave of force, then what the new stage brings. */
  enrage(e) {
    const { g } = this, S = e.stage, base = { ...e, pos: e.pos.clone() }; e.rage = false; e.broken = 0; if (!e.fly) this.shock(base, e.radius * 4, e.dmg * 0.4); g.fx.ring(e.center, e.radius * 9, 0xff5030, undefined, 0.7); g.world.blast(e.pos, 16, 9); e.speed *= 1.14; e.cd = 1; e.cd2 = 2.5; e.cd3 = 5;
    const T = { titan: ['It is calling a swarm', 'The sky is falling. Watch the circles'], leviathan: ['Stingers are leaving its back', 'Lightning. Watch the circles'], vael: ['He has stopped playing', 'He is giving it everything'] }[e.type] ?? ['', '']; g.hud.say(`${e.name}, stage ${S} of 3`, T[S - 2], true);
    if (e.type === 'titan') { g.sound.play('roar', 1, e.pos); if (S === 2) for (let i = 0; i < 4; i++) this.add('skitter', e.pos.x + rand(-9, 9), e.pos.z + rand(-9, 9)); } else if (e.type === 'leviathan') { g.sound.play('leviathan', 1, e.pos); if (S === 2) for (let i = 0; i < 4; i++) this.add('stinger', e.pos.x + rand(-9, 9), e.pos.z + rand(-9, 9), e.pos.y + rand(2, 6)); } else g.voice.line('vael', S === 2 ? 'two' : 'three', true); e.falls = S > 2 ? 3 : 0;
  },
  /** Third stage: marked circles, then a rock or a bolt from above. */
  skyfall(e, dt) {
    if (e.stage > 2 && !e.stun && e.type !== 'vael' && (e.falls -= dt) <= 0) { e.falls = rand(5.5, 7.5); const { g } = this, P = g.player; for (let i = 0; i < 6; i++) { const a = rand(6.28), d = i ? rand(5, 26) : 0, x = P.pos.x + P.vel.x * 0.7 + Math.cos(a) * d, z = P.pos.z + P.vel.z * 0.7 + Math.sin(a) * d, y0 = P.pos.y + 45, h = g.physics.cast({ x, y: y0, z }, { x: 0, y: -1, z: 0 }, 300); this.sky.push({ p: new THREE.Vector3(x, y0 - Math.min(h, 299), z), t: 1.15 + i * 0.16, r: 5.5, dmg: e.dmg * 0.8, kind: e.type === 'titan' ? 'rock' : 'bolt' }); g.fx.zone(this.sky.at(-1).p, 5.5, 0xff4a30, 1.15 + i * 0.16); } g.sound.play('charge', 0.8); }
  },
  stepSky(dt) {
    const { g } = this, P = g.player; for (const f of this.sky) { const was = f.t; f.t -= dt; if (f.kind === 'rock' && was > 0.45 && f.t <= 0.45) g.shots.add({ own: false, p: u.copy(f.p).setY(f.p.y + 45), v: w.set(0, -100, 0), dmg: 0, life: 0.45, color: 0x6a5a50, size: 1.1, rock: true }); if (f.t > 0 || f.done) continue; f.done = true; if (f.kind === 'bolt') { u.copy(f.p).setY(f.p.y + 60); for (let i = 0; i < 3; i++) g.fx.bolt(u, f.p, 0xbfe0ff, 0.35); g.sound.play('arc', g.near(f.p, 160), f.p); } g.fx.explode(f.p, 4.6, f.kind === 'bolt' ? 0x9fd0ff : 0xff9a50); g.sound.play('boom', g.near(f.p, 180), f.p); g.world.blast(f.p, 7, 8); if (Math.hypot(P.pos.x - f.p.x, P.pos.z - f.p.z) < f.r && P.feet - f.p.y < 7 && P.feet - f.p.y > -2) P.damage(f.dmg, f.p, 12); } if (this.sky.some((f) => f.done)) this.sky = this.sky.filter((f) => !f.done);
  },
};
const WAYS = { pulse: 'hand shots', blast: 'hand shots', beam: 'beam', missile: 'missiles', strike: 'fists', blade: 'blade', arc: 'powers', lance: 'powers', well: 'powers' };
/** He watches how he is being hurt. Whatever hurts him most he learns, and from then on it does half as much; a new stage of the fight, a new lesson. */
export function studies(g, e, n) {
  const k = WAYS[g.abilities.last] ?? 'powers', S = (e.seen ??= {}); S[k] = (S[k] ?? 0) + n; const all = Object.values(S).reduce((a, b) => a + b, 0);
  if (e.studied !== e.stage && all > e.max * 0.1) { const [way, d] = Object.entries(S).sort((a, b) => b[1] - a[1])[0]; if (d > all * 0.42 && way !== e.knows) { e.knows = way; g.hud.say(`He has learned your ${way}`, 'They do half as much now. Try something else', true); g.voice.line('vael', 'learn', true); g.sound.play('shield', 0.7, e.pos); } e.studied = e.stage; e.seen = {}; }
  return k === e.knows ? n * 0.5 : n;
}
