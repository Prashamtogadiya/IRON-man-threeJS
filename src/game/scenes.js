import * as THREE from 'three';
import { clamp, ease, lerp, rand, smooth } from '../core/util.js';
import { Suit } from '../player/suit.js';
import { vael } from '../enemies/vael.js';
import { Rift } from './missions/rift.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = { x: 0, y: -1, z: 0 };
/** Somebody who stands or floats in a scene and does as he is told. */
class Actor {
  constructor(g, who) {
    this.g = g; this.who = who; this.p = new THREE.Vector3(); this.to = new THREE.Vector3(); this.v = new THREE.Vector3(); this.yaw = 0; this.on = false; this.t = 0; if (who === 'vael') { this.R = vael(); this.root = this.R.root; this.S = this.R.suit; this.e = { vel: this.v, state: 'idle', stun: 0, hp: 1, max: 1, stage: 1, guard: 0, aimL: 0, aimR: 0, yaw: 0, pos: this.p, t: 0 }; } else { this.S = new Suit(who); this.root = this.S.root; } this.S.mat.envMap = g.player.suit.mat.envMap; this.S.mat.envMapIntensity = g.player.suit.mat.envMapIntensity; if (this.S.one) { this.S.one.material.envMap = this.S.mat.envMap; this.S.one.material.envMapIntensity = this.S.mat.envMapIntensity; } this.root.visible = false; g.scene.add(this.root);
  }
  /** Put him somewhere, looking at a point. */
  at(p, look) { this.p.copy(p); this.to.copy(p); this.v.set(0, 0, 0); if (look) this.face(look); this.on = this.root.visible = true; return this; }
  face(l) { this.yaw = Math.atan2(l.x - this.p.x, l.z - this.p.z); }
  off() { this.on = this.root.visible = false; }
  draw(dt) {
    if (!this.on) return; this.t += dt; if (this.who === 'vael') { const l = this.g.player.rpos, w = Math.atan2(l.x - this.p.x, l.z - this.p.z); this.yaw += Math.atan2(Math.sin(w - this.yaw), Math.cos(w - this.yaw)) * ease(6, dt); } a.copy(this.p); this.p.lerp(this.to, ease(this.speed ?? 3, dt)); if (dt > 0) this.v.copy(this.p).sub(a).multiplyScalar(1 / dt); const y = this.p.y + Math.sin(this.t * 1.4) * 0.07; this.root.position.set(this.p.x, y, this.p.z); this.root.rotation.set(0, this.yaw, 0);
    if (this.e) { this.e.yaw = this.yaw; this.e.t = this.t; (this.e.aimDir ??= new THREE.Vector3()).copy(this.g.player.pos).sub(this.p).normalize(); this.R.anim(this.t, this.e, dt); } else this.S.update(dt, { mode: 'hover', speed: 0, moveAngle: 0, v: this.v, yaw: this.yaw, lookYaw: 0, lookPitch: 0, launchT: 0, evade: false, alt: 9, hurt: 0, power: 0, sole: y - 1, ground: null, thrust: 0.5, aim: this.v, aimL: 0, aimR: 0, landT: 0, landHard: 0 });
  }
  free() { this.root.removeFromParent(); this.S.unfuse(); this.S.mat.dispose(); }
}

/** The hero's side: where he is, a free place near him, and the way he looks. */
const lookAt = (g, yaw) => c.set(-Math.sin(yaw), 0, -Math.cos(yaw)).clone();
/** Each scene: shots after one another. d: seconds; cam(k, t, X) sets X.eye, X.look, X.fov; go(X) when it starts; tick(X, k, dt). Any key skips the whole scene. */
const orbit = (X, at, yaw, r, h, look = 0, fov = 46) => { X.look.copy(at).setY(at.y + look); X.eye.set(at.x + Math.sin(yaw) * r, at.y + h, at.z + Math.cos(yaw) * r); X.fov = fov; };
/** High over the world, gliding. */
const wide = (d, say, high = 120, turn = 0.4) => ({ d, say, go(X) { const { g } = X, P = g.player.pos; X.y0 = Math.max(P.y, g.physics.height(P.x, P.z)) + high; X.a0 = X.yaw + 2.6; }, cam(k, t, X) { const P = X.g.player.pos, y = X.a0 + turn * k; X.look.set(P.x, lerp(P.y + 14, P.y + 6, k), P.z); X.eye.set(P.x + Math.sin(y) * lerp(high * 1.7, high * 1.25, k), lerp(X.y0, X.y0 - high * 0.28, k), P.z + Math.cos(y) * lerp(high * 1.7, high * 1.25, k)); X.fov = lerp(52, 44, k); } });
/** From the hero's shoulder round to his face. */
const hero = (d, say, from = 2.5, to = 0.5) => ({ d, say, cam(k, t, X) { const e = smooth(k); orbit(X, X.g.player.rpos, X.face + lerp(from, to, e), lerp(5.2, 2.3, e), lerp(1.1, 0.72, e), lerp(0.35, 0.62, e), lerp(50, 34, e)); } });
/** Vael comes out of a rift in front of the hero. */
const arrive = (d, say, far = 13) => ({ d, say, go(X) { const { g } = X, P = g.player.pos, f = X.fwd; X.spot = b.copy(P).addScaledVector(f, far).clone(); X.spot.y = Math.max(P.y + 2.2, g.physics.height(X.spot.x, X.spot.z) + 3); const l = g.physics.castBall(P, a.copy(f), far + 3); if (l < far + 2) X.spot.copy(P).addScaledVector(f, Math.max(4.5, l - 2.5)).setY(P.y + 2.4); X.rift.start(b.copy(X.spot).addScaledVector(f, 1.6), a.copy(f).negate(), 3.4); g.sound.play('rift', 1, X.spot); g.sound.play('warp', 0.7, X.spot); X.v.at(b.copy(X.spot).addScaledVector(f, 2.4), P); X.v.to.copy(X.spot); X.v.speed = 1.4; }, cam(k, t, X) { const e = smooth(k), P = X.g.player.rpos; X.look.lerpVectors(X.spot, P, 0.12).setY(X.spot.y + 0.35); a.copy(X.fwd).applyAxisAngle(UP, lerp(0.55, 0.28, e)); X.eye.copy(P).addScaledVector(a, -3.6).setY(P.y + lerp(1.7, 1.15, e)); X.fov = lerp(50, 38, e); } });
/** His mask, very near. */
const mask = (d, say) => ({ d, say, cam(k, t, X) { const V = X.v; orbit(X, V.root.position, V.yaw + lerp(-0.42, -0.24, smooth(k)), lerp(3.1, 2.25, k), 0.75, 0.86, lerp(36, 30, k)); } });
/** He goes back into the rift, and it shuts. */
const leave = (d, say) => ({ d, say, go(X) { X.v.to.copy(X.rift.p).addScaledVector(X.fwd, 1.5); X.v.speed = 1.1; X.g.sound.play('whoosh', 0.8, X.v.p); }, tick(X, k) { if (k > 0.55 && X.rift.to) { X.rift.close(); X.g.sound.play('warp', 0.6, X.rift.p); } if (k > 0.72 && X.v.on) { X.v.off(); X.g.fx.flash(X.rift.p, 6, 0xff7a40, 0.25); } }, cam(k, t, X) { const P = X.g.player.rpos, e = smooth(k); X.look.copy(X.rift.p); a.copy(X.fwd).applyAxisAngle(UP, -0.5); X.eye.copy(P).addScaledVector(a, -lerp(4, 6.5, e)).setY(P.y + lerp(1.4, 2.4, e)); X.fov = lerp(42, 50, e); } });

export const SCENES = {
  c1_open: [wide(5.2, ['juno', 'Six in the morning in Meridian. Nothing ever happens at six in the morning.']), hero(4.2, ['suit', 'I am reading something above the city. It was not there a second ago.'])],
  c1_end: [arrive(4.6, ['vael', 'So the old armor still flies. How interesting.']), mask(3.2, ['suit', 'Unknown signal. It came from inside the rift.']), leave(3.4, ['juno', 'Whoever that was, you just saved three lives. Thank you.'])],
  c2_open: [wide(5.4, ['vesper', 'Neon Umbra. Here you can buy anything after midnight, even the end of the world.'], 90, -0.4), hero(3, null, -2.4, -0.4)],
  c2_meet: [arrive(5, ['vael', 'There you are. I wanted to see the armor with my own eyes.'], 11), mask(3.4, ['vael', 'Go on. Show me.'])],
  c2_lost: [
    { d: 3.4, say: ['vael', 'You fight like someone who borrowed it.'], go(X) { const { g } = X, P = g.player; X.fall(); X.v.at(b.copy(P.pos).addScaledVector(X.fwd, 5).setY(P.pos.y + 4.5), P.pos); X.v.to.copy(P.pos).addScaledVector(X.fwd, 2.6).setY(P.pos.y + 0.9); X.v.speed = 2.2; g.sound.play('slam', 1); P.shake = 0.8; }, cam(k, t, X) { const P = X.g.player.rpos, e = smooth(k); X.look.copy(P).addScaledVector(X.fwd, lerp(0.6, 1.5, e)).setY(P.y + lerp(-0.2, 0.9, e)); a.copy(X.fwd).applyAxisAngle(UP, 1.75); X.eye.copy(P).addScaledVector(a, lerp(4.6, 5.4, e)).setY(P.y + lerp(-0.45, -0.1, e)); X.fov = 44; } },
    mask(4, ['vael', 'Stay down. I have no quarrel with you. Yet.']),
    { d: 3.6, say: ['vesper', 'Can you hear me? Get up. He is gone.'], go(X) { X.rift.start(b.copy(X.v.p).addScaledVector(X.fwd, 4).setY(X.v.p.y + 1), a.copy(X.fwd).negate(), 3); X.v.to.copy(b).addScaledVector(X.fwd, 1.4); X.v.speed = 1.2; }, tick(X, k) { if (k > 0.45) X.rift.close(); if (k > 0.6) X.v.off(); }, cam(k, t, X) { const P = X.g.player.rpos; orbit(X, P, X.face + lerp(2.7, 1.9, smooth(k)), lerp(4.2, 5, k), lerp(0.5, 1.6, k), 0.1, 46); } },
  ],
  c3_open: [wide(6, ['vesper', 'This was a city once. Eleven million people. It has been burning for nine years.'], 130), hero(3, null)],
  c4_open: [wide(5.6, ['suit', 'Minus sixty two outside. The suit will hold. The survey team will not.'], 100, -0.5), hero(3, null, -2.6, -0.5)],
  c4_meet: [arrive(4.8, ['vael', 'You carry people. I used to do that.'], 12), mask(3.4, ['vael', 'Show me what the armor remembers.'])],
  c4_end: [arrive(4.4, ['vael', 'Better than I expected. Come to Sahrakan, and I will show you why I need the rifts.'], 11), leave(3.6, ['vesper', 'He let you win. Did you see that? He let you win.'])],
  c5_open: [wide(6, ['vesper', 'The throne is under the sand. Whoever built it did not want it found.'], 150, 0.5), hero(3, null)],
  c6_open: [wide(5.4, ['suit', 'This is the last one. Every rift in six worlds hangs on it.'], 120, -0.5), arrive(4.8, ['vael', 'One last door. When it closes, it closes for good.'], 15), leave(3, null)],
  c6_end: [
    { d: 5.4, say: ['vael', 'The armor chose well. Close it. Close all of them.'], go(X) { const { g } = X, P = g.player.pos; X.v.at(b.copy(P).addScaledVector(X.fwd, 6).setY(Math.max(P.y - 0.6, g.physics.height(P.x + X.fwd.x * 6, P.z + X.fwd.z * 6) + 1)), P); X.rift.start(b.copy(P).addScaledVector(X.fwd, 16).setY(X.v.p.y + 6), a.copy(X.fwd).negate(), 7); }, cam(k, t, X) { const P = X.g.player.rpos, e = smooth(k); X.look.lerpVectors(P, X.v.p, 0.62).setY(X.v.p.y + 0.9); a.copy(X.fwd).applyAxisAngle(UP, lerp(0.9, 0.5, e)); X.eye.copy(P).addScaledVector(a, -4).setY(P.y + 1.5); X.fov = lerp(50, 42, e); } },
    leave(4, ['juno', 'The rifts are shrinking. On every world. You did it!']), wide(6, ['suit', 'Six worlds, and all of them quiet. Where to?'], 140, 0.6),
  ],
};
/** Every spoken line of the scenes, for tools/voices.mjs. */
export const sceneLines = () => Object.values(SCENES).flatMap((s) => s.map((q) => q.say).filter(Boolean));

export class Scenes {
  constructor(game) { this.g = game; this.on = false; this.root = new THREE.Group(); game.scene.add(this.root); this.rift = new Rift(this.root); this.rift.wild = 0.07; this.look = new THREE.Vector3(); this.eye = new THREE.Vector3(); this.fov = 46; }
  /** Plays a scene. With film shots switched off only its lines are spoken. Returns how long it takes. */
  play(id) {
    const L = SCENES[id], { g } = this, P = g.player; if (!L) return 0; this.stop(); if (!g.lens.allowed) { g.voice.talk(L.map((s) => s.say).filter(Boolean)); return 0; } if (P.mode === 'boost') P.mode = 'hover'; P.vel.set(0, 0, 0); P.beam = false; P.slam = false; g.shots.clear();
    this.list = L; this.i = -1; this.t = 0; this.yaw = P.yaw; this.face = P.yaw + Math.PI; P.facing = this.face; this.fwd = lookAt(g, P.yaw); this.v ??= new Actor(g, 'vael'); this.v.S.setSky(P.suit.mat.envMap, P.suit.mat.envMapIntensity); this.v.off(); this.on = true; const d = L.reduce((n, s) => n + s.d, 0); g.lens.end(true); g.lens.start({ d: d + 0.2, cam: (cam) => this.film(cam), rate: () => 1, over: () => !this.on, skips: true }); if (!g.lens.s) { this.on = false; g.voice.talk(L.map((s) => s.say).filter(Boolean)); return 0; } this.step(0); return d;
  }
  /** The hero lies on his back for a moment. */
  fall() { const P = this.g.player; P.suit.act = { name: 'limp', t: 0, d: 3.2 }; }
  step(dt) {
    if (!this.on) return; const { g } = this, P = g.player; if (!g.lens.s) return this.stop(); P.vel.multiplyScalar(P.mode === 'air' ? 1 : 0.9); this.t += dt; let s = this.list[this.i]; if (!s || this.t >= s.d) { this.i++; this.t = 0; s = this.list[this.i]; if (!s) return this.stop(); s.go?.(this); if (s.say) g.voice.speak(s.say[0], s.say[1], true); if (g.quality.shutter) g.quality.shutter.cut = true; } s.tick?.(this, clamp(this.t / s.d), dt); this.rift.tick(dt);
  }
  film(cam) {
    const s = this.list?.[this.i], { g } = this; if (!s) return; s.cam(clamp(this.t / s.d), this.t, this); c.copy(this.eye).sub(this.look); const l = c.length() || 1, f = g.physics.castBall(this.look, c.multiplyScalar(1 / l), l); if (f < l && l < 40) this.eye.copy(this.look).addScaledVector(c, Math.max(0.9, f - 0.1)); this.eye.y = Math.max(this.eye.y, g.physics.height(this.eye.x, this.eye.z) + 0.4); cam.position.copy(this.eye); cam.lookAt(this.look); cam.fov = this.fov;
  }
  render(dt, t) { if (this.v) this.v.draw(dt); this.rift.draw(this.g, dt, t); }
  stop() { if (!this.on && !this.v?.on) return; this.on = false; this.v?.off(); this.rift.hide(); if (this.g.player.suit.act?.name === 'limp') this.g.player.suit.act = null; }
}
