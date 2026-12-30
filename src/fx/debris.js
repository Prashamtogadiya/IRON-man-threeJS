import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { textured, MAT } from '../core/assets.js';
import { G, groups } from '../core/physics.js';
import { rand, rng } from '../core/util.js';
const M = new THREE.Matrix4(), S = new THREE.Vector3(), C = new THREE.Color(), D = { x: 0, y: -1, z: 0 }, v = new THREE.Vector3(), q = new THREE.Quaternion(), P0 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** A piece broken out of something solid: flat faces, sharp edges, no two sides alike. flat: how thin. */
export function chunk(seed, n = 14, flat = 1, jag = 0.35) {
  const r = rng(seed), p = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, y = flat < 0.5 ? (i % 2 ? 1 : -1) * (0.85 + 0.15 * r()) : r() * 2 - 1, k = flat < 0.5 ? 1 - jag * r() : Math.sqrt(Math.max(0.15, 1 - y * y * 0.7)) * (1 - jag * r()); p.push(new THREE.Vector3(Math.cos(a) * k, y * flat, Math.sin(a) * k)); }
  const g = new ConvexGeometry(p); g.deleteAttribute('uv'); return g;
}
/** Bent reinforcing bar, about one metre long. */
export function rebar(seed) { const r = rng(seed), pts = [new THREE.Vector3(0, 0, 0)]; let a = 0; for (let i = 1; i < 6; i++) { a += (r() - 0.35) * 0.5; const l = pts.at(-1); pts.push(new THREE.Vector3(l.x + Math.sin(a) * 0.2, l.y + Math.cos(a) * 0.2, l.z + (r() - 0.5) * 0.08)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 9, 0.012, 5); g.deleteAttribute('uv'); return g; }
/** The scanned concrete, rust and ice that broken things are made of. */
export const stoneMat = (detail, layer = MAT.concrete, scale = 0.5, tint = 0.85) => textured(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { layer, scale, tint, detail, local: true, normal: 1 });
const KIND = { stone: [0, 1, 2], glass: [3], metal: [4, 5] };

/** Everything that comes off when something breaks. Large pieces are real bodies: they fall, hit walls and cars, pile up, and stay lying there. Small ones only fly and bounce. */
export class Debris {
  constructor(scene, physics, fx) {
    this.F = physics; this.fx = fx; this.scene = scene; this.l = []; this.live = 0; this.cap = 260; this.bodies = 46; this.build(true);
  }
  build(detail) {
    if (this.detail === detail) return; this.detail = detail; for (const m of this.sets ?? []) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); }
    const stone = stoneMat(detail), glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.55, envMapIntensity: 1.6 }), metal = stoneMat(detail, MAT.metal, 0.8, 0.6); metal.metalness = 0.7; metal.roughness = 0.6;
    const bar = new THREE.BoxGeometry(2, 0.1, 0.5, 6, 1, 1), p = bar.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.sin(x * 1.7) * 0.22 + (p.getZ(i) > 0 ? 0.08 * x : 0)); p.setZ(i, p.getZ(i) * (1 + 0.3 * Math.sin(x * 3.1))); } bar.computeVertexNormals(); bar.deleteAttribute('uv');
    this.sets = [[chunk(3, 13), stone], [chunk(11, 17, 0.8, 0.5), stone], [chunk(29, 18, 0.24, 0.45), stone], [chunk(41, 9, 0.05, 0.6), glass], [bar, metal], [rebar(5), metal]].map(([g, m]) => { const o = new THREE.InstancedMesh(g, m, this.cap); o.setColorAt(0, C.set(0xffffff)); o.count = 0; o.frustumCulled = false; o.castShadow = m !== glass; o.receiveShadow = true; o.userData.moves = true; this.scene.add(o); return o; });
  }
  /** n: which way it is thrown. kind: stone, metal or glass. color: what the thing was painted with. */
  burst(p, n, count, speed, size, kind = 'stone', color = null, mix = 0.4) {
    for (let i = 0; i < count; i++) {
      const g = kind === 'glass', m = kind === 'metal', s = size * (0.22 + 0.95 * Math.random() ** 2.2) + 0.03, set = KIND[kind][Math.floor(rand(KIND[kind].length))]; v.randomDirection().multiplyScalar(speed * rand(0.2, 0.7)).addScaledVector(n, speed * rand(0.25, 1)); v.y += speed * rand(0, 0.4);
      const own = color !== null && Math.random() < mix, c = g ? 0xbfd8dc : m ? [0x6a6d70, 0x8a5a3c, 0x55585c][Math.floor(rand(3))] : own ? color : [0xcfc9bd, 0xdad4c8, 0xb0aaa0, 0xc2bcb0][Math.floor(rand(4))];
      this.put({ p: new THREE.Vector3(p.x + rand(-1, 1) * size * 2.4 + n.x * (0.35 + s), p.y + rand(-1, 1) * size * 2.6, p.z + rand(-1, 1) * size * 2.4 + n.z * (0.35 + s)), v: v.clone(), set, c, s: g ? [s * 0.8, s * 0.8, s * 0.65] : set === 5 ? [1, rand(0.7, 1.5), 1] : m ? [s * 0.9, s * 0.9, s * 0.8] : [s, s * rand(0.75, 1), s * rand(0.7, 1.2)], d: g ? rand(8, 14) : rand(38, 60), w: rand(3, 13), big: !g && s > 0.2 });
    }
  }
  put(o) {
    if (this.l.length >= this.cap) { const i = this.l.findIndex((x) => !x.b); this.drop(this.l.splice(Math.max(0, i), 1)[0]); }
    o.q = new THREE.Quaternion().random(); o.a = new THREE.Vector3().randomDirection(); o.t = 0; o.n = 0; o.y = null; o.hx = o.set === 2 ? o.s[1] * 0.24 : o.set === 5 ? 0.03 : o.set > 2 ? 0.05 : o.s[1] * 0.62; this.l.push(o); if (o.big) this.solid(o); return o;
  }
  /** Give a piece a body. */
  solid(o) {
    if (o.b || this.live >= this.bodies || o.set > 4) return; const R = this.F.R, W = this.F.world, s = o.s, h = o.set === 2 ? [s[0] * 0.62, s[1] * 0.22, s[2] * 0.62] : o.set === 4 ? [s[0] * 0.9, s[1] * 0.12, s[2] * 0.25] : [s[0] * 0.58, s[1] * 0.58, s[2] * 0.58], b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.p.x, o.p.y, o.p.z).setRotation(o.q).setLinvel(o.v.x, o.v.y, o.v.z).setAngvel({ x: o.a.x * o.w * 0.6, y: o.a.y * o.w * 0.6, z: o.a.z * o.w * 0.6 }).setLinearDamping(0.15).setAngularDamping(0.7).setCcdEnabled(s[0] < 0.6));
    W.createCollider(R.ColliderDesc.cuboid(h[0], h[1], h[2]).setDensity(o.set === 4 ? 2600 : 1500).setFriction(0.9).setRestitution(0.12).setCollisionGroups(groups(G.RUBBLE, G.WORLD | G.GROUND | G.PROP | G.RUBBLE)), b); o.b = b; o.W = W; o.rest = false; o.still = 0; o.vy = 0; this.live++;
  }
  drop(o) { if (!o?.b) return; if (o.W === this.F.world) this.F.world.removeRigidBody(o.b); o.b = null; this.live--; }
  clear() { for (const o of this.l) this.drop(o); this.live = 0; this.l.length = 0; for (const m of this.sets) m.count = 0; }
  /** A shock wave reaches the pieces that already lie there. */
  push(p, r, f) {
    for (const o of this.l) { if (o.t < 0.1 || Math.abs(o.p.x - p.x) > r || Math.abs(o.p.z - p.z) > r) continue; v.copy(o.p).sub(p); const d = v.length(); if (d > r) continue; const k = (1 - d / (r + 0.5)) * f * rand(0.6, 1.1) * (o.big ? 1 : 1.3); v.multiplyScalar(k / Math.max(d, 0.4)); v.y += Math.abs(k) * 0.55; if (o.b) { const L = o.b.linvel(); v.x += L.x; v.y += L.y; v.z += L.z; o.b.setLinvel(v, true); o.still = 0; } else { o.v.copy(v); o.w = rand(2, 9); o.n = 0; o.y = null; o.rest = false; if (o.big) this.solid(o); } }
  }
  step(dt, player) {
    if (!this.l.length) return; const old = this.F.world; let gone = false;
    if (player && player.mode === 'ground') { const s = Math.hypot(player.vel.x, player.vel.z); if (s > 3) this.push(P0.copy(player.pos).setY(player.feet + 0.1), 0.75, Math.min(6, s * 0.45)); } // rubble gets kicked aside
    for (const o of this.l) {
      o.t += dt; if (o.t > o.d) { gone = true; continue; }
      if (o.b) {
        if (o.W !== old) { o.b = null; this.live--; continue; } const t = o.b.translation(), r = o.b.rotation(), L = o.b.linvel(), was = o.vy; o.p.set(t.x, t.y, t.z); o.q.set(r.x, r.y, r.z, r.w); o.v.set(L.x, L.y, L.z); o.vy = L.y;
        if (was < -5 && L.y > was * 0.4 && o.n++ < 2) this.thud(o, -was); const s = Math.abs(L.x) + Math.abs(L.y) + Math.abs(L.z); o.still = s < 0.25 ? o.still + dt : 0; const lost = L.y < -9 && o.p.y < this.F.height(o.p.x, o.p.z) - 3; if (lost) o.p.y = this.F.height(o.p.x, o.p.z) + o.hx; /* slipped through the ground: back on top */ if (o.still > 0.8 || lost || o.p.y < -60) { this.drop(o); o.rest = true; o.w = 0; } continue;
      }
      if (o.rest) continue; o.v.y -= 19 * dt; if (o.y === null || (o.v.y < 0 && (o.k = (o.k ?? 0) - dt) <= 0)) { o.k = 0.5; const h = this.F.cast({ x: o.p.x, y: o.p.y + 0.3, z: o.p.z }, D, 160); o.y = h > 159 ? this.F.height(o.p.x, o.p.z) : o.p.y + 0.3 - h; } /* nothing below: it started inside the ground, so put it on top instead of letting it fall for ever */
      o.p.addScaledVector(o.v, dt); if (o.w) o.q.premultiply(q.setFromAxisAngle(o.a, o.w * dt)); if (o.p.y < o.y + o.hx && o.v.y < 0) { o.p.y = o.y + o.hx; if (o.n === 0 && o.s[0] > 0.25) this.thud(o, -o.v.y); if (o.n++ > 2 || o.v.y > -2) { o.rest = true; o.w = 0; if (o.set === 5) { v.set(0, 1, 0).applyQuaternion(o.q); o.q.premultiply(q.setFromUnitVectors(v, S.set(v.x, 0, v.z + 0.001).normalize())); } else if (o.set > 1) { v.set(0, 1, 0).applyQuaternion(o.q); o.q.premultiply(q.setFromUnitVectors(v, UP).normalize()); } } else { o.v.y *= -0.3; o.v.x *= 0.5; o.v.z *= 0.5; o.w *= 0.55; o.y = null; } }
    }
    if (gone) this.l = this.l.filter((o) => { if (o.t <= o.d) return true; this.drop(o); return false; });
  }
  /** A heavy piece meets the ground: a puff of dust and a knock. */
  thud(o, s) { const fx = this.fx; if (!fx || Math.random() > 0.55 * fx.scale) return; const k = Math.min(1, s / 16) * Math.min(1, o.s[0] * 2); C.set(fx.dustC ?? 0x8d8578); fx.puffs.emit(o.p, rand(-1, 1), rand(0.3, 1), rand(-1, 1), { size: 0.2, to: 0.7 + 1.4 * k, life: rand(0.8, 1.7), a: 0.4 * k + 0.12, color: [C.r, C.g, C.b], lift: 0.3, floor: o.p.y - 0.3 }); fx.knock?.(o.p, k); }
  render() {
    const n = this.sets.map(() => 0); for (const o of this.l) { const m = this.sets[o.set], i = n[o.set]++, k = o.d - o.t, low = k < 2 ? (2 - k) * 0.5 : 0; P0.copy(o.p); P0.y -= low * (o.hx + o.s[1] * 0.6) * 1.2; m.setMatrixAt(i, M.compose(P0, o.q, S.set(o.s[0], o.s[1], o.s[2]))); m.setColorAt(i, C.set(o.c)); } // at the end a piece sinks away instead of vanishing
    this.sets.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; if (n[i]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
  }
}
