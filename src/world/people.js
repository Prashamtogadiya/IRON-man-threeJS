import { lean } from './thin.js';
import * as THREE from 'three';
import { CITY } from '../config.js';
import { at, bin as load, group, json } from '../core/depot.js';
import { farPatch } from './sunshadow.js';
import { clamp, rng, angDiff } from '../core/util.js';
// The people of the city: ten scanned adults (Microsoft Rocketbox, MIT) with captured movement.
// Each person is posed on the CPU into one row of a small texture; the graphics chip bends the mesh from it.
const { N, PITCH } = CITY, HALF = CITY.HALF, LANE = 33.3, V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
export const crowd = { ready: false, people: [], bones: 24, pilot: null };
const arr = (bin, at, T, n) => new T(bin, at, n);
export function mesh(bin, h, limbs = true) {
  const g = new THREE.BufferGeometry(), f = (T, at, n, k) => Float32Array.from(arr(bin, at, T, h.v * n), (x) => x / k); g.setAttribute('position', new THREE.BufferAttribute(f(Int16Array, h.at[0], 3, 12000), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f(Int16Array, h.at[1], 3, 32767), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f(Uint16Array, h.at[2], 2, 65535), 2));
  if (limbs) { g.setAttribute('aSi', new THREE.BufferAttribute(Float32Array.from(arr(bin, h.at[3], Uint8Array, h.v * 4)), 4)); g.setAttribute('aSw', new THREE.BufferAttribute(f(Uint8Array, h.at[4], 4, 255), 4)); } g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(h.at[5], h.at[5] + h.t * 6)), 1)); return g;
}
group('crowd', async (small) => {
  if (crowd.ready) { if (!small) await Promise.all(crowd.people.map(async (p) => { const t = await new THREE.TextureLoader().loadAsync(at(`crowd/${p.name}.webp`)); p.map.image = t.image; p.map.dispose(); p.map.needsUpdate = true; })); return; } const [meta, bin] = await Promise.all([json('crowd/people.json'), load('crowd/people.bin')]);
  const L = new THREE.TextureLoader(), maps = await Promise.all(meta.people.map((p) => L.loadAsync(at(`crowd/${p.name}.webp`, small)))); maps.forEach((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; });
  crowd.bones = meta.bones; crowd.people = meta.people.map((p, i) => ({ ...p, map: maps[i], hi: mesh(bin, p.hi), lo: mesh(bin, p.lo), clips: Object.fromEntries(Object.entries(p.clips).map(([k, c]) => [k, { ...c, d: arr(bin, c.at, Int16Array, c.n * meta.bones * 7) }])) })); crowd.pilot = { geo: mesh(bin, meta.pilot, false), map: maps[meta.people.findIndex((p) => p.name === meta.pilot.who)] }; crowd.ready = true;
});
const BEND = `attribute vec4 aSi,aSw; attribute float iR; uniform sampler2D uB;
  vec4 row_(float b,int r){ return texelFetch(uB,ivec2(int(b+.5)*3+r,int(iR+.5)),0); }
  vec4 bend_(int r){ return row_(aSi.x,r)*aSw.x+row_(aSi.y,r)*aSw.y+row_(aSi.z,r)*aSw.z; }`;
function bend(s, tex) { s.uniforms.uB = tex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <beginnormal_vertex>', 'vec4 b0=bend_(0),b1=bend_(1),b2=bend_(2); vec3 objectNormal=vec3(dot(b0.xyz,normal),dot(b1.xyz,normal),dot(b2.xyz,normal));'); }
const POS = 'vec4 p4=vec4(position,1.); vec3 transformed=vec3(dot(bend_(0),p4),dot(bend_(1),p4),dot(bend_(2),p4));';

export class People {
  /** n: how many are in the streets at once. extra: rows kept free for missions. */
  constructor(world, n, extra = 8) {
    this.w = world; this.n = n; const kinds = crowd.people.length, rows = n + extra, W = crowd.bones * 3; this.data = new Float32Array(W * rows * 4); this.tex = new THREE.DataTexture(this.data, W, rows, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; const U = { value: this.tex };
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.depth.onBeforeCompile = (s) => { bend(s, U); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', POS); }; this.depth.customProgramCacheKey = () => 'crowdD';
    this.sets = crowd.people.map((p) => { const mat = new THREE.MeshStandardMaterial({ map: p.map, alphaTest: 0.35, roughness: 0.82, side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { farPatch(s); bend(s, U); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', POS); }; mat.customProgramCacheKey = () => 'crowd';
      return [p.hi, p.lo].map((g0, lod) => { const g = g0.clone(), cap = rows, m = new THREE.InstancedMesh(g, mat, cap); g.setAttribute('iR', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = lod === 0; m.receiveShadow = true; m.customDepthMaterial = this.depth; m.userData.moves = true; world.group.add(m); return m; }); });
    const r = this.r = rng(world.def.seed + 501); this.list = []; for (let i = 0; i < n; i++) { const p = this.make(i, i % kinds); this.place(p, 0, 40, 0, 130); this.list.push(p); } this.extras = []; this.free = Array.from({ length: extra }, (_, i) => n + i); this.scare = null;
  }
  make(row, who) { const r = this.r; return { row, who, x: 0, z: 0, y: 0, yaw: 0, sp: 0, want: 'walk', clip: 'walk', was: null, k: 1, t: r() * 9, pace: 0.92 + r() * 0.2, size: 0.96 + r() * 0.08, slow: r() < 0.3, fear: 0, wait: 0, lane: LANE - 0.5 + r() * 1.1, to: null, c: [0, 0], q: [1, 1] }; }
  corner(p, c = p.c, q = p.q) { return [-HALF + (c[0] + 0.5) * PITCH + q[0] * p.lane, -HALF + (c[1] + 0.5) * PITCH + q[1] * p.lane]; }
  /** Put someone on a pavement between rmin and rmax metres from a point. */
  place(p, px, pz, rmin, rmax) {
    const r = this.r; p.park = this.w.id !== 'cryon' && Math.hypot(px, pz) < 150 && r() < 0.3; if (p.park) { this.stroll(p); p.x = p.to[0]; p.z = p.to[1]; if (Math.hypot(p.x - px, p.z - pz) < rmin) p.park = false; else { this.stroll(p); p.fear = 0; p.want = p.clip = r() < 0.4 ? (r() < 0.6 ? 'talk' : 'idle') : 'stroll'; p.wait = p.want === 'stroll' ? 0 : 15 + r() * 40; p.yaw = Math.atan2(p.to[0] - p.x, p.to[1] - p.z); p.was = null; p.k = 1; p.sp = 0; return; } } for (let i = 0; i < 30; i++) { p.c = [Math.floor(r() * N), Math.floor(r() * N)]; p.q = [r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1]; const a = this.corner(p), m = p.c.some((c) => c === N / 2 || c === N / 2 - 1) && Math.hypot(a[0], a[1]) < 90; if (m) continue; const ax = r() < 0.5 ? 0 : 1, k = r(); p.x = a[0]; p.z = a[1]; const b = [a[0], a[1]]; b[ax] -= p.q[ax] * p.lane * 2 * k; p.x = b[0]; p.z = b[1]; const d = Math.hypot(p.x - px, p.z - pz); if (d >= rmin && d <= rmax) break; }
    p.to = this.corner(p); p.fear = 0; p.want = p.clip = r() < 0.22 ? (r() < 0.6 ? 'talk' : 'idle') : p.slow ? 'stroll' : 'walk'; p.wait = p.want === 'talk' || p.want === 'idle' ? 15 + r() * 40 : 0; p.yaw = p.wait ? r() * 6.283 : Math.atan2(p.to[0] - p.x, p.to[1] - p.z); p.was = null; p.k = 1; p.sp = 0;
  }
  /** Next corner: along this block, or over the crossing to the next one. away: a point to run from. */
  next(p, away) {
    if (p.park) { if (away) { const a = Math.atan2(p.x - away.x, p.z - away.z) + (this.r() - 0.5); p.to = [clamp(p.x + Math.sin(a) * 40, -72, 72), clamp(p.z + Math.cos(a) * 40, -72, 72)]; } else this.stroll(p); return; }
    const o = []; for (const ax of [0, 1]) { const q = [...p.q]; q[ax] *= -1; o.push([p.c, q]); const c = [...p.c]; c[ax] += p.q[ax]; if (c[ax] >= 0 && c[ax] < N) o.push([c, q]); }
    const at = this.corner(p), pick = away ? o.sort((a, b) => { const A = this.corner(p, ...a), B = this.corner(p, ...b); return Math.hypot(B[0] - away.x, B[1] - away.z) - Math.hypot(A[0] - away.x, A[1] - away.z); })[0] : o[Math.floor(this.r() * o.length)]; if (!pick) return; p.c = pick[0]; p.q = pick[1]; p.to = this.corner(p); if (Math.hypot(...p.to) < 60) { p.c = [p.c[0], p.c[1]]; p.q = p.q.map((x) => -x); p.to = at; }
  }
  /** Somewhere else in the park: along the round path or out to one of the corners. */
  stroll(p) { const r = this.r, a = r() * 6.283, d = 24 + r() * 44; p.to = [Math.sin(a) * d, Math.cos(a) * d]; }
  /** Something frightening happened here. */
  alarm(at, range) { for (const p of this.list) { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < range) { if (p.fear <= 0) this.next(p, at); p.fear = Math.max(p.fear, 5 + this.r() * 5); p.from = { x: at.x, z: at.z }; p.wait = 0; if (d < range * 0.25 && this.r() < 0.35) p.want = 'cower'; } } }
  cheer(at, range) { for (const p of this.list) if (Math.hypot(p.x - at.x, p.z - at.z) < range) { p.fear = 0; p.want = 'cheer'; p.wait = 4 + this.r() * 4; p.face = at; } }
  /** A person placed by a mission. Returns null when none are left. */
  add(x, y, z, clip = 'cower') { const row = this.free.pop(); if (row === undefined) return null; const p = this.make(row, Math.floor(this.r() * crowd.people.length)); Object.assign(p, { x, y, z, want: clip, clip, yaw: this.r() * 6.283, held: true }); this.extras.push(p); return p; }
  remove(p) { const i = this.extras.indexOf(p); if (i >= 0) { this.extras.splice(i, 1); this.free.push(p.row); } }
  step(dt, player, foes) {
    const P = player.pos; if (dt <= 0) return; this.trust = this.w.game?.calls?.trust(P) ?? 0; if ((this.look = (this.look ?? 0) - dt) <= 0) { this.look = 0.4; for (const e of foes) if (!e.dead && e.grow >= 1 && e.pos.y - 0 < 40) this.alarm(e.pos, 34 + e.radius * 4); }
    for (const p of this.list) {
      const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz); if (d > 135) { this.place(p, P.x, P.z, 70, 125); continue; }
      p.fear = Math.max(0, p.fear - dt); let sp = 0; p.gaze = (p.gaze ?? this.r() * 6) - dt;
      if (p.gaze <= 0 && !p.held && p.fear <= 0 && d < 38 && player.mode !== 'ground' && P.y - (p.gy ?? 0) < 30) { // he flies past: some duck, some wave, more of them where he has helped
        p.gaze = 12 + this.r() * 16; const v = player.vel.length(); if (v > 40 && d < 11 && P.y - (p.gy ?? 0) < 7) { p.fear = 1.5; p.want = 'cower'; } else if (this.r() < 0.34 + 0.2 * this.trust) { p.want = 'cheer'; p.wait = 2.4 + this.r() * 2.6; p.face = P; } }
      if (p.want === 'cower') { if (p.fear <= 0) p.want = 'walk'; }
      else if (p.fear > 0) { p.want = 'run'; }
      else if (p.wait > 0) { p.wait -= dt; if (p.want === 'cheer') p.yaw += angDiff(p.yaw, Math.atan2(p.face.x - p.x, p.face.z - p.z)) * Math.min(1, dt * 6); if (p.wait <= 0) p.want = p.slow ? 'stroll' : 'walk'; }
      else { p.want = p.slow ? 'stroll' : 'walk'; if (d < 9 && player.mode === 'ground' && p.seen !== (player.visit ?? 0)) { p.seen = player.visit ?? 0; if (this.r() < 0.5) { p.want = this.r() < 0.6 ? 'cheer' : 'talk'; p.wait = 3 + this.r() * 3; p.face = P; } } }
      if (p.want === 'walk' || p.want === 'stroll' || p.want === 'run') {
        const tx = p.to[0] - p.x, tz = p.to[1] - p.z, l = Math.hypot(tx, tz); if (l < 0.8) this.next(p, p.fear > 0 ? p.from : null); p.yaw += angDiff(p.yaw, Math.atan2(tx, tz)) * Math.min(1, dt * 7); sp = crowd.people[p.who].clips[p.want].v * p.size * p.pace;
        if (d < 1.1 && d > 0.01) { p.x -= (dx / d) * (1.1 - d); p.z -= (dz / d) * (1.1 - d); } // they make room for the suit
      }
      p.sp += (sp - p.sp) * Math.min(1, dt * 8); p.x += Math.sin(p.yaw) * p.sp * dt; p.z += Math.cos(p.yaw) * p.sp * dt;
    }
  }
  pose(p, dt) {
    if (p.want !== p.clip) { p.was = p.clip; p.wt = p.t; p.clip = p.want; p.k = 0; if (!/walk|stroll|run/.test(p.clip)) p.t = this.r() * 2; } p.k = Math.min(1, p.k + dt * 4); p.t += dt * p.pace; if (p.was) p.wt += dt * p.pace;
    const C = crowd.people[p.who].clips, B = crowd.bones, D = this.data, o0 = p.row * B * 12, put = (c, t, w) => {
      const f = ((t / c.t) % 1) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), k = f - i, d = c.d; for (let b = 0; b < B; b++) {
        const a = (i * B + b) * 7, e = a + B * 7; let x = d[a], y = d[a + 1], z = d[a + 2], q = d[a + 3]; const s = x * d[e] + y * d[e + 1] + z * d[e + 2] + q * d[e + 3] < 0 ? -k : k, u = 1 - k; x = x * u + d[e] * s; y = y * u + d[e + 1] * s; z = z * u + d[e + 2] * s; q = q * u + d[e + 3] * s; const l = 1 / Math.sqrt(x * x + y * y + z * z + q * q); x *= l; y *= l; z *= l; q *= l;
        const o = o0 + b * 12, g = w / 8000; D[o] += (1 - 2 * (y * y + z * z)) * w; D[o + 1] += 2 * (x * y - z * q) * w; D[o + 2] += 2 * (x * z + y * q) * w; D[o + 3] += (d[a + 4] * u + d[e + 4] * k) * g; D[o + 4] += 2 * (x * y + z * q) * w; D[o + 5] += (1 - 2 * (x * x + z * z)) * w; D[o + 6] += 2 * (y * z - x * q) * w; D[o + 7] += (d[a + 5] * u + d[e + 5] * k) * g; D[o + 8] += 2 * (x * z - y * q) * w; D[o + 9] += 2 * (y * z + x * q) * w; D[o + 10] += (1 - 2 * (x * x + y * y)) * w; D[o + 11] += (d[a + 6] * u + d[e + 6] * k) * g; } };
    D.fill(0, o0, o0 + B * 12); if (p.k < 1 && p.was) { put(C[p.was], p.wt, 1 - p.k); put(C[p.clip], p.t, p.k); } else put(C[p.clip], p.t, 1);
  }
  render(dt, cam) {
    const cnt = this.sets.map(() => [0, 0]), e = cam.matrixWorld.elements; for (const p of [...this.list, ...this.extras]) {
      const to = p.held ? p.y : this.w.span?.(p.x, p.z) ?? this.w.land.at(p.x, p.z), y = (p.gy = p.gy === undefined || Math.abs(to - p.gy) > 0.5 ? to : p.gy + (to - p.gy) * Math.min(1, dt * 9)), dx = p.x - e[12], dy = y + 1 - e[13], dz = p.z - e[14], d = Math.hypot(dx, dy, dz), front = -(dx * e[8] + dy * e[9] + dz * e[10]); if (d > (this.w.detail ? 150 : 95) - 75 * lean.k || (front < -3 && d > 22)) { p.t += dt; continue; }
      const far_ = d > 55; if (!far_ || ((this.tick = (this.tick ?? 0) + 1) + p.row) % 2 === 0 || p.fresh === undefined) { this.pose(p, far_ ? dt * 2 : dt); p.fresh = 1; } const lod = this.w.detail && d < 26 ? 0 : 1, m = this.sets[p.who][lod], i = cnt[p.who][lod]++;
      m.setMatrixAt(i, M.compose(V.set(p.x, y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.setScalar(p.size))); m.geometry.attributes.iR.array[i] = p.row;
    }
    this.sets.forEach((s, w) => s.forEach((m, l) => { m.count = cnt[w][l]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iR.needsUpdate = true; } })); this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.depth.dispose(); for (const s of this.sets) s[0].material.map = null; }
}
