import * as THREE from 'three';
import { CITY } from '../config.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pebbles } from '../core/assets.js';
import { kerb } from './pavement.js';
import { farPatch } from './sunshadow.js';
import { noise } from './terrain.js';
import { mood } from './mood.js';
// Small things lying on the ground round the camera: leaves, stones, twigs, weeds, flowers and litter. Every square of ground always holds the same ones.
const CELL = 4, { N, PITCH } = CITY, HALF = CITY.HALF, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
const geo = (P, I, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (I) g.setIndex(I); const f = I ? g.toNonIndexed() : g; f.computeVertexNormals(); return dye(f, col); };
const dye = (g, col) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); C.set(col); for (let i = 0; i < n; i++) C.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
const join = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));
/** Leaf blade along +x with a fold in the middle. */
const leaf = (l, w, up, col, a = 0, y = 0, tip = 0) => { const c = Math.cos(a), s = Math.sin(a), P = [[0, 0, 0], [0.35, 0.09 * up, 1], [0.35, 0, 0], [0.35, 0.09 * up, -1], [0.72, 0.16 * up, 0.72], [0.72, 0.07 * up, 0], [0.72, 0.16 * up, -0.72], [1, tip, 0]].flatMap(([x, h, z]) => { const X = x * l, Z = z * w; return [X * c - Z * s, y + h * l, X * s + Z * c]; }); return geo(P, [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 3, 3, 5, 6, 4, 7, 5, 5, 7, 6], col); };
const stalk = (h, r, col, lean = 0) => dye(new THREE.CylinderGeometry(r * 0.7, r, h, 4, 1).translate(0, h / 2, 0).rotateZ(lean), col);
const twig = () => { const a = dye(new THREE.CylinderGeometry(0.006, 0.011, 0.34, 5).rotateZ(1.5).translate(0, 0.012, 0), 0x6a5744), b = dye(new THREE.CylinderGeometry(0.004, 0.007, 0.17, 4).rotateZ(1.2).rotateY(0.8).translate(0.06, 0.016, -0.05), 0x5d4c3c), c = dye(new THREE.CylinderGeometry(0.003, 0.006, 0.12, 4).rotateZ(1.3).rotateY(-0.7).translate(-0.08, 0.015, 0.04), 0x6a5744); return join([a, b, c]); };
const rosette = (n, l, w, col, up) => Array.from({ length: n }, (_, i) => leaf(l * (0.7 + ((i * 7) % 5) * 0.1), w, up, C.set(col).multiplyScalar(0.8 + ((i * 3) % 4) * 0.13).getHex(), i * 2.4, 0.004 + i * 0.001, up * 0.12));
const tuft = (n, h, col) => join(Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = 0.009 * Math.sqrt(i), k = 0.35 + 0.5 * ((i * 5) % 7) / 7, x = Math.cos(a), z = Math.sin(a), H = h * (0.65 + ((i * 3) % 5) * 0.09), w = 0.0021; return geo([x * r - z * w, 0, z * r + x * w, x * r + z * w, 0, z * r - x * w, x * (r + k * H * 0.3), H * 0.62, z * (r + k * H * 0.3), x * (r + k * H * 0.75), H, z * (r + k * H * 0.75)], [0, 1, 2, 0, 2, 3, 1, 3, 2], C.set(col).multiplyScalar(0.75 + ((i * 7) % 6) * 0.09).getHex()); }));
const can = (c) => { const r = 0.033, h = 0.115; return join([dye(new THREE.CylinderGeometry(r, r, h * 0.86, 10, 1, true), c), dye(new THREE.CylinderGeometry(r * 0.82, r, h * 0.07, 10).translate(0, h * 0.465, 0), 0xb9bdc0), dye(new THREE.CylinderGeometry(r, r * 0.82, h * 0.07, 10).translate(0, -h * 0.465, 0), 0x9a9ea2)]).rotateZ(Math.PI / 2).translate(0, r, 0); };
const cup = () => join([dye(new THREE.CylinderGeometry(0.044, 0.03, 0.13, 10, 1, true), 0xe9e4d8), dye(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 10).translate(0, 0.068, 0), 0x3a2f28), dye(new THREE.CylinderGeometry(0.0412, 0.0365, 0.05, 10, 1, true).scale(1.03, 1, 1.03), 0x8a5a3a)]).rotateZ(1.42).translate(0, 0.04, 0);
const paper = () => { const n = 5, P = [], I = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n - 0.5, z = j / n - 0.5; P.push(x * 0.3, 0.012 + 0.05 * Math.max(0, Math.sin(x * 5 + z * 3) * 0.5 + x * z * 2.4 + 0.12), z * 0.4); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } return geo(P, I, 0xd4cfc2); };
const shroom = (glow) => join([stalk(0.13, 0.011, 0xb9a6c8, 0.12), dye(new THREE.SphereGeometry(0.05, 9, 5, 0, 6.283, 0, 1.7).scale(1, 0.62, 1).translate(-0.015, 0.125, 0), glow), stalk(0.07, 0.007, 0xa694b8, -0.3).translate(0.03, 0, 0.02), dye(new THREE.SphereGeometry(0.028, 8, 4, 0, 6.283, 0, 1.7).scale(1, 0.62, 1).translate(0.05, 0.068, 0.02), glow)]);
const stone = (i, col) => dye(pebbles[i].clone(), col);

/** A stone for the distance: a lump of thirty-six triangles that fills the same box and has the same colour. */
const lump = (g) => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), h = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.53), p = new THREE.DodecahedronGeometry(1, 0).attributes.position, a = [], n = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.9 + 0.17 * Math.sin(x * 5.1 + y * 3.3 + z * 7.7); a.push(c.x + x * k * h.x, c.y + y * k * h.y, c.z + z * k * h.z); V.set(x / h.x, y / h.y, z / h.z).normalize(); n.push(V.x, V.y, V.z); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return dye(o, C.fromBufferAttribute(g.attributes.color, 0).getHex()); };

/** What lies where. n: per square of 16 m2. at: how likely on each kind of ground (road edge, pavement, grass, wild). */
const SETS = {
  prime: { leaf: { g: () => leaf(0.11, 0.032, 1, 0xffffff), n: 26, at: [0.75, 0.3, 0.75, 0.2], tint: [0x9a6a2c, 0x7d4f24, 0xb08a3a, 0x6d5a2c, 0x8a3f1f, 0x5f6a2e], size: [0.6, 1.25], light: 1 }, pebble: { g: () => stone(0, 0x8b877e), n: 7, at: [0.8, 0.12, 0.05, 0.5], size: [0.012, 0.035], tint: [0xffffff, 0xcfc8bc, 0xa9a49a] }, twig: { g: twig, n: 3, at: [0.1, 0.03, 0.3, 0.5], size: [0.6, 1.3] }, weed: { g: () => join(rosette(11, 0.1, 0.02, 0x465c2a, 0.8)), n: 3, at: [0.35, 0.05, 0.5, 0.5], size: [0.55, 1.35], tint: [0xffffff, 0xd8e0b0] }, dandelion: { g: () => join([...rosette(7, 0.1, 0.017, 0x4a6a2a, 0.7), stalk(0.13, 0.0035, 0x7f9a50, 0.12), dye(new THREE.SphereGeometry(0.021, 8, 4, 0, 6.283, 0, 1.75).scale(1, 0.55, 1).translate(-0.016, 0.128, 0), 0xf0b41c)]), n: 4, at: [0, 0.01, 0.5, 0.4], size: [0.8, 1.3] }, daisy: { g: () => join([stalk(0.1, 0.003, 0x6f8a48, 0.1), dye(new THREE.CylinderGeometry(0.02, 0.008, 0.006, 9).translate(-0.01, 0.1, 0), 0xf2f1ea), dye(new THREE.SphereGeometry(0.0075, 6, 3).translate(-0.01, 0.104, 0), 0xe0a81c)]), n: 14, at: [0, 0, 0.6, 0.35], size: [0.8, 1.2], patch: 0.6 }, tuft: { g: () => tuft(38, 0.3, 0x5f7434), n: 5, at: [0.3, 0.02, 0.5, 0.7], size: [0.5, 1.3], tint: [0xffffff, 0xe6d9a0] }, can: { g: () => can(0xb8322a), n: 1, at: [0.09, 0.05, 0.02, 0], tint: [0xffffff, 0x4a7ab0, 0x5a9a5a] }, cup: { g: cup, n: 1, at: [0.08, 0.06, 0.02, 0] }, paper: { g: paper, n: 1, at: [0.07, 0.07, 0.03, 0], light: 1 } },
  neon: { pebble: { g: () => stone(0, 0x5a5c68), n: 8, at: [0.8, 0.2, 0.2, 0.5], size: [0.012, 0.04] }, can: { g: () => can(0xc23a7a), n: 2, at: [0.25, 0.15, 0.06, 0], tint: [0xffffff, 0x4ad0ff, 0xd8ff60] }, cup: { g: cup, n: 2, at: [0.25, 0.2, 0.05, 0] }, paper: { g: paper, n: 3, at: [0.3, 0.25, 0.08, 0], light: 1, tint: [0xffffff, 0x9fd8ff, 0xffb0d8] }, tuft: { g: () => tuft(30, 0.26, 0x2f6a68), n: 4, at: [0.15, 0.02, 0.5, 0.6], size: [0.5, 1.2] } },
  cinder: { stone: { g: () => stone(1, 0x4a413c), n: 16, size: [0.03, 0.2], tint: [0xffffff, 0xb8a89c, 0x8a7f78], patch: 0.45 }, chip: { g: () => stone(0, 0x37302c), n: 20, size: [0.012, 0.05], patch: 0.35 }, twig: { g: twig, n: 3, size: [0.8, 3.2], tint: [0x5a504a, 0x3a3430], patch: 0.6 }, tuft: { g: () => tuft(34, 0.3, 0x6a5a44), n: 3, size: [0.5, 1.4], patch: 0.62 } },
  cryon: { chunk: { g: () => stone(2, 0xcfe4ee), n: 12, size: [0.03, 0.17], tint: [0xffffff, 0xc8e2f0], patch: 0.5 }, stone: { g: () => stone(0, 0x5f686e), n: 4, size: [0.02, 0.1], patch: 0.6 } },
  dune: { stone: { g: () => stone(1, 0x9a7250), n: 12, size: [0.015, 0.1], tint: [0xffffff, 0xc89a74, 0x8a6a54], patch: 0.55 }, twig: { g: twig, n: 2, size: [0.8, 2.4], tint: [0xcdb9a0, 0x9a8670], patch: 0.66 }, tuft: { g: () => tuft(44, 0.4, 0xa88f56), n: 3, size: [0.6, 1.7], patch: 0.62 } },
  xanthe: { stone: { g: () => stone(2, 0x6a5a86), n: 7, size: [0.02, 0.12], tint: [0xffffff, 0x8fa8c0], patch: 0.45 }, shroom: { g: () => shroom(0x35f0d0), n: 6, size: [0.7, 2.3], tint: [0xffffff, 0xff8ad8], glow: 1.6, patch: 0.56 }, fern: { g: () => join(rosette(11, 0.3, 0.035, 0x2f8f86, 2.4)), n: 4, size: [0.5, 1.5], tint: [0xffffff, 0xb58cff], patch: 0.5 } },
};
export class Scatter {
  constructor(world) {
    this.w = world; const set = SETS[world.id] ?? {}, full = world.detail; this.range = full ? 34 : 18; this.cells = new Map(); this.at = null; const U = this.u = { uCam: { value: new THREE.Vector3() }, uHero: mood.hero, uTime: mood.time };
    this.kinds = Object.entries(set).map(([k, d]) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), R = this.range; m.onBeforeCompile = (s) => {
        farPatch(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform vec3 uCam; uniform vec4 uHero; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 o=vec3(instanceMatrix[3].x,instanceMatrix[3].y,instanceMatrix[3].z); transformed*=1.-smoothstep(${(R * 0.72).toFixed(1)},${(R * 0.97).toFixed(1)},length(o.xz-uCam.xz)); }`)
          .replace('#include <project_vertex>', d.light ? `vec4 mvPosition=instanceMatrix*vec4(transformed,1.); { vec3 o=vec3(instanceMatrix[3].x,instanceMatrix[3].y,instanceMatrix[3].z); vec2 h=o.xz-uHero.xz; float l=max(length(h),.05), k=uHero.w*exp(-l*.3)*step(abs(o.y-uHero.y),12.), p=o.x*7.1+o.z*3.7; mvPosition.xz+=h/l*k*(1.+.5*sin(uTime*9.+p)); mvPosition.y+=k*(.35+.35*sin(uTime*13.+p*1.7)); mvPosition.y+=max(0.,sin(uTime*1.1+p))*.006; } mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;` : '#include <project_vertex>');
        if (d.glow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance+=vColor.rgb*step(vColor.r+.25,max(vColor.g,vColor.b)+.0)*${d.glow.toFixed(1)};`);
      }; m.customProgramCacheKey = () => `scatter${R}${d.light ?? 0}${d.glow ?? 0}`;
      const cap = Math.min(5200, Math.ceil(d.n * (full ? 230 : 70))), make = (g) => { const o = new THREE.InstancedMesh(g, m, cap); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; o.renderOrder = 1; o.userData.moves = true; o.setColorAt(0, C.set(0xffffff)); world.group.add(o); return o; }, g = d.g(), rock = (g.index?.count ?? g.attributes.position.count) > 360 && /stone|chip|chunk|pebble/.test(k); return { k, d, o: make(g), lo: rock ? make(lump(g)) : null, cap };
    });
  }
  /** Kind of ground: 0 road edge, 1 pavement, 2 grass, 3 open country. -1: keep clear. */
  ground(x, z) {
    const W = this.w; if (W.wild) { if (Math.hypot(x, z) < 12.5) return -1; W.land.normal(x, z, V); return V.y > 0.8 && W.land.at(x, z) > (W.def.land.sea ?? -3.4) + 0.15 ? 3 : -1; }
    const m = Math.max(Math.abs(x), Math.abs(z)); if (m > HALF + 11) return W.land.at(x, z) > -0.5 ? 3 : -1; if (W.land.raw(x, z) !== 0) return -1; const k = kerb(x, z); if (k > 0) return k < 1.1 ? 0 : -1; if (k > -4) return 1;
    if (m < PITCH - 11) { const p = Math.min(Math.abs(Math.hypot(x, z) - 52), Math.abs(x), Math.abs(z), Math.abs(Math.hypot(x, z) - 14) - 8); return p > 2.6 ? 2 : Math.hypot(x, z) < 13 ? -1 : 1; }
    const i = Math.floor((x + HALF) / PITCH), j = Math.floor((z + HALF) / PITCH); if (W.blocks[j * N + i] !== 2) return -1; return Math.abs(Math.hypot(x + HALF - (i + 0.5) * PITCH, z + HALF - (j + 0.5) * PITCH) - 15) > 2.6 ? 2 : 1;
  }
  fill(ci, cj) {
    let s = (Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663)) >>> 0 || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }, out = [];
    this.kinds.forEach(({ d }) => {
      const l = []; for (let i = 0; i < d.n; i++) {
        const x = (ci + r()) * CELL, z = (cj + r()) * CELL, a = r(), yaw = r() * 6.283, sz = r(), c = r(), tilt = r(); if (d.patch && noise(x * 0.13, z * 0.13, 5) + (r() - 0.5) * 0.16 < d.patch) continue; const g = this.ground(x, z); if (g < 0 || a > (d.at?.[g] ?? 1)) continue; if (d.light && g === 2 && noise(x * 0.09, z * 0.09, 9) < 0.45) continue;
        const y = this.w.land.at(x, z), [s0, s1] = d.size ?? [1, 1], k = s0 + (s1 - s0) * sz * sz; Q.setFromAxisAngle(UP, yaw); if (g === 3) { this.w.land.normal(x, z, V); Q.premultiply(Q2.setFromUnitVectors(UP, V)); } if (d.light) Q.multiply(Q2.setFromEuler(E.set((tilt - 0.5) * 0.7, 0, (c - 0.5) * 0.4)));
        M.compose(V.set(x, y + (d.light ? 0.012 : 0), z), Q, S.set(k, k, k)); C.set(d.tint ? d.tint[Math.floor(c * d.tint.length)] : 0xffffff).multiplyScalar(0.8 + tilt * 0.35); l.push(...M.elements, C.r, C.g, C.b);
      } out.push(new Float32Array(l));
    }); return out;
  }
  render(cam) {
    const { x, y, z } = cam.position, R = this.range; this.u.uCam.value.set(x, y, z); const low = y - this.w.land.at(x, z) < 26; for (const k of this.kinds) for (const o of [k.o, k.lo]) if (o) o.visible = low && o.count > 0; if (!low) { this.at = null; return; }
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), key = ci * 100003 + cj; if (this.at === key) return; this.at = key; const n = Math.ceil(R / CELL), cnt = this.kinds.map(() => 0), far = this.kinds.map(() => 0); if (this.cells.size > 2600) this.cells.clear();
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      if ((i * i + j * j) * CELL * CELL > (R + CELL) ** 2) continue; const id = (ci + i) * 100003 + cj + j; let c = this.cells.get(id); if (!c) this.cells.set(id, (c = this.fill(ci + i, cj + j)));
      c.forEach((a, q) => { const { o: near, lo, cap } = this.kinds[q]; for (let p = 0; p < a.length && cnt[q] + far[q] < cap; p += 19) { const away = lo && Math.hypot(a[p + 12] - x, a[p + 14] - z) > 5 + 55 * Math.hypot(a[p], a[p + 1], a[p + 2]), o = away ? lo : near, T = o.instanceMatrix.array, K = o.instanceColor.array, t = away ? far[q]++ : cnt[q]++; for (let e = 0; e < 16; e++) T[t * 16 + e] = a[p + e]; K[t * 3] = a[p + 16]; K[t * 3 + 1] = a[p + 17]; K[t * 3 + 2] = a[p + 18]; } });
    }
    this.kinds.forEach((k, q) => { for (const [o, n] of [[k.o, cnt[q]], [k.lo, far[q]]]) if (o) { o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } });
  }
}
