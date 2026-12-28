import { lean } from './thin.js';
import * as THREE from 'three';
import { bin, bitmap, group, json } from '../core/depot.js';
import { farPatch } from './sunshadow.js';
import { mood } from './mood.js';
import { rng } from '../core/util.js';
const SECT = 10;
/** Trees and plants made from scans by tools/plants.py: photographed clumps of leaves on crossed cards, and real limbs. */
export const plants = {};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
let list = null;
for (const name of ['park', 'street', 'fir', 'fir2', 'quiver', 'scrub']) group(`plant:${name}`, async (small) => {
    const [J, buf] = await (list ??= Promise.all([json('plants/plants.json'), bin('plants/plants.bin')])), k = J[name], F = ([o, n]) => new Float32Array(buf, o, n);
    const pic = async (f, colour) => { const t = new THREE.Texture(await bitmap(`plants/${f}`, small, { premultiplyAlpha: 'none' })); t.flipY = false; t.anisotropy = small ? 1 : 4; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const maps = await Promise.all([k.cards.hi && pic(name + '_c.webp', true), k.cards.hi && pic(name + '_n.jpg'), pic(name + '_w.jpg', true), pic(name + '_b.jpg')]), old = plants[name]; if (old) { old.maps.forEach((t) => t?.dispose()); old.maps = maps; return; }
    const crown = (a) => { // x, y and z of the middle, half the width, half the height, and the place on the sheet
      const n = a.length / 13, P = new Float32Array(n * 12), N = new Float32Array(n * 12), U = new Float32Array(n * 8), I = new Uint16Array(n * 6); let my = 0; for (let i = 0; i < n; i++) my += a[i * 13 + 1] / n;
      for (let i = 0; i < n; i++) { const o = i * 13; for (let j = 0; j < 4; j++) { const sx = j & 1 ? 1 : -1, sy = j & 2 ? 1 : -1, p = i * 4 + j; for (let q = 0; q < 3; q++) P[p * 3 + q] = a[o + q] + a[o + 3 + q] * sx + a[o + 6 + q] * sy; V.set(P[p * 3], P[p * 3 + 1] - my + k.wide * 0.3, P[p * 3 + 2]).normalize().toArray(N, p * 3); U[p * 2] = a[o + (sx > 0 ? 11 : 9)]; U[p * 2 + 1] = 1 - a[o + (sy > 0 ? 12 : 10)]; } I.set([0, 1, 3, 0, 3, 2].map((q) => q + i * 4), i * 6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
    }, wood = (w) => { const a = F(w.at), n = a.length / 8, g = new THREE.BufferGeometry(), at = (o, s, f = (x) => x) => new THREE.BufferAttribute(Float32Array.from({ length: n * s }, (_, i) => f(a[Math.floor(i / s) * 8 + o + (i % s)], i % s)), s); g.setAttribute('position', at(0, 3)); g.setAttribute('normal', at(3, 3)); g.setAttribute('uv', at(6, 2, (x, j) => (j ? 1 - x : x))); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, w.tri[0], w.tri[1]), 1)); return g; };
    const near = k.cards.hi ? crown(F(k.cards.hi)) : null, far = k.cards.lo ? crown(F(k.cards.lo)) : near; plants[name] = { tall: k.tall, wide: k.wide, maps, geo: { hi: [wood(k.wood.wood), near], lo: [wood(k.wood.wood2), far] } };
});
const TURN = '#ifdef USE_INSTANCING\n vRy=normalize(vec2(instanceMatrix[0].x,instanceMatrix[0].z)); vUp=normalize(mat3(instanceMatrix)*normal).y;\n#else\n vRy=vec2(1.,0.); vUp=normal.y;\n#endif\n vUk=uv;';
/** Leaves: each one faces the way it did in the scan, lets sunlight through from behind and moves in the wind. */
function leaves(K, { tint = 0xffffff, dye = 0, snow = 0, time = mood.time }) {
  const m = new THREE.MeshPhysicalMaterial({ map: K.maps[0], alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.78, specularIntensity: 0.22 }), px = K.maps[0].image.width;
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, { uTime: time, uGust: mood.wind, uSunD: mood.sun, uLn: { value: K.maps[1] }, uDye: { value: C.set(tint).clone() }, uMix: { value: new THREE.Vector3(dye, snow, K.tall) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uTime,uGust; uniform vec3 uMix; varying vec2 vRy,vUk; varying float vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>
      ${TURN} { float ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2, h=position.y/uMix.z; transformed+=vec3(sin(uTime*1.3+ph+h*4.),0.,cos(uTime*1.1+ph+position.x))*.011*uMix.z*uGust*h*h; transformed+=vec3(sin(uTime*5.+position.x*3.+ph),cos(uTime*4.3+position.z*3.),0.)*.0022*uMix.z*uGust; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform sampler2D uLn; uniform vec3 uSunD,uDye,uMix; varying vec2 vRy,vUk; varying float vUp; vec3 gLeaf;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 lf=fwidth(vUk)*${px}.; diffuseColor.a*=1.+clamp(log2(max(lf.x,lf.y)+.001),0.,4.)*.3; vec3 fn=cross(dFdx(vViewPosition),dFdy(vViewPosition)); diffuseColor.a*=smoothstep(.06,.34,abs(dot(normalize(fn+vec3(1e-9)),normalize(vViewPosition)))); // edge-on cards fade out
        vec3 q=texture2D(uLn,vUk).xyz*2.-1., w=normalize(vec3(vRy.x*q.x-vRy.y*q.z,q.y,vRy.y*q.x+vRy.x*q.z)), n=(viewMatrix*vec4(w,0.)).xyz, L=(viewMatrix*vec4(uSunD,0.)).xyz; float nl=dot(n,L), th=max(dot(-normalize(vViewPosition),L),0.), k=max(nl,max(-nl,0.)*.3+th*th*th*.5)-nl; gLeaf=normalize(n+L*k);
        diffuseColor.rgb=pow(diffuseColor.rgb,vec3(.82))*.78; float lum=dot(diffuseColor.rgb,vec3(.25,.62,.13)); diffuseColor.rgb=mix(diffuseColor.rgb,uDye*vColor.rgb*(lum*2.6/max(dot(vColor.rgb,vec3(.25,.62,.13)),.02)),uMix.x); diffuseColor.rgb*=mix(vec3(1.),vec3(1.35,1.25,.6),clamp(k,0.,1.)*.7*(1.-uMix.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.92),smoothstep(.34,.7,w.y*.38+.22+(lum-.075)*5.)*uMix.y); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=gLeaf;');
  };
  m.customProgramCacheKey = () => 'leaves1' + px; return m;
}
function bark(K, { trunk = 0xffffff, snow = 0 }) {
  const m = new THREE.MeshStandardMaterial({ map: K.maps[2], color: trunk, roughness: 0.92 });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, { uBk: { value: K.maps[3] }, uSnow: { value: snow } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vRy,vUk; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + TURN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform sampler2D uBk; uniform float uSnow; varying vec2 vRy,vUk; varying float vUp;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.92),smoothstep(.35,.75,vUp)*uSnow);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 N=normalize(normal), P=-vViewPosition, q0=dFdx(P), q1=dFdy(P); vec2 s0=dFdx(vUk), s1=dFdy(vUk); vec3 a=cross(q1,N), b=cross(N,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float k=sign(dot(cross(q0,q1),N))/sqrt(max(max(dot(T,T),dot(B,B)),1e-24)); vec3 d=texture2D(uBk,vUk).xyz*2.-1.; normal=normalize(T*(d.x*k*1.3)-B*(d.y*k*1.3)+N*max(d.z,.05)); }`);
  };
  m.customProgramCacheKey = () => 'bark1'; return m;
}
/** Low, far away: the trunk as a plain four-sided spike under the crown. */
function spike(K) {
  if (K.geo.spike) return K.geo.spike; const p = K.geo.lo[0].attributes.position, H = K.tall; let r = 0, n = 0, x = 0, z = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < H * 0.14) { x += p.getX(i); z += p.getZ(i); n++; } x /= n || 1; z /= n || 1; for (let i = 0; i < p.count; i++) if (p.getY(i) < H * 0.14) r += Math.hypot(p.getX(i) - x, p.getZ(i) - z); r = n ? r / n : H * 0.02;
  return (K.geo.spike = new THREE.CylinderGeometry(r * 0.45, r * 1.05, H * 0.62, 4, 1, true).translate(x, H * 0.31, z));
}
/** Many plants of one kind. Those near the camera have every branch; the rest a light version of the same scan. at: [x, y, z, size, tint?]. look: tint, dye (0 natural, 1 all tint), snow, trunk. */
export class Grove {
  constructor(w, kind, at, look = {}) {
    const K = this.K = plants[kind], n = this.n = at.length, r = w.r, put = (g, m) => { const x = w.instanced(g, m, n, look.shadow ?? true); x.userData.soft = true; x.count = 0; return x; }; this.near = (look.near ?? 1) * (w.detail ? 78 : 34); this.at = new Float32Array(n * 16); this.tint = new Float32Array(n * 3); this.seen = null;
    const wood = bark(K, look), leaf = K.maps[0] ? leaves(K, look) : null, set = ([a, b]) => [put(a, wood), ...(b && leaf ? [put(b, leaf)] : [])]; this.hi = set(K.geo.hi); this.lo = set(K.geo.lo); this.far = w.detail || !K.geo.lo[1] || w.q.renderer.isWebGPURenderer ? null : set([spike(K), K.geo.lo[1]]);
    at.forEach(([x, y, z, s, c], i) => { const k = s / K.tall, l = look.lean ?? 0.07; M.compose(V.set(x, y, z), Q.setFromEuler(E.set((r() - 0.5) * l, r() * 6.28, (r() - 0.5) * l)), S.set(k, k * (0.92 + r() * 0.2), k)).toArray(this.at, i * 16); C.set(c ?? 0xffffff).multiplyScalar(0.86 + r() * 0.28); C.r *= 0.92 + r() * 0.2; C.toArray(this.tint, i * 3); });
    for (const D of [this.hi, this.lo, this.far ?? []]) D[1]?.setColorAt(0, C); this.show(0, 0); const all = new THREE.InstancedBufferAttribute(this.at, 16); for (const m of [...this.hi, ...(this.far ?? [])]) m.userData.full = { count: 0 }; for (const m of this.lo) m.userData.full = { matrix: all, count: n };
  }
  show(x, z, view = null) {
    if (this.seen && Math.hypot(x - this.seen[0], z - this.seen[1]) < 7 && this.stamp === view?.n) return; this.seen = [x, z]; this.stamp = view?.n; const { at, tint } = this, sets = this.far ? [this.hi, this.lo, this.far] : [this.hi, this.lo], k = [0, 0, 0];
    for (let i = 0; i < this.n; i++) { const o = i * 16; if (view && !view.see(at[o + 12], at[o + 14], at[o + 5] * this.K.tall)) continue; const d = Math.hypot(at[o + 12] - x, at[o + 14] - z), f = d < this.near ? 0 : this.far && d > 95 - 45 * lean.k ? 2 : 1, D = sets[f], n = k[f]++; for (const m of D) for (let j = 0; j < 16; j++) m.instanceMatrix.array[n * 16 + j] = at[o + j]; if (D[1]) for (let j = 0; j < 3; j++) D[1].instanceColor.array[n * 3 + j] = tint[i * 3 + j]; }
    sets.forEach((D, f) => { for (const m of D) { m.count = k[f]; m.visible = k[f] > 0; m.instanceMatrix.needsUpdate = true; } if (D[1]) D[1].instanceColor.needsUpdate = true; });
  }
}
/** Woods on the far slopes, where nobody can walk: crowns only, never moved, drawn in sectors. share(x, z) says how likely a tree is at a place (0..1). kinds: [name, part of the wood, height]. */
export class Woods {
  constructor(w, n, [r0, r1], share, kinds, look = {}) {
    const r = rng(77), at = kinds.map(() => Array.from({ length: SECT }, () => [])); let got = 0;
    for (let t = 0; t < n * 14 && got < n; t++) { const a = r() * 6.2832, d = r0 + (r1 - r0) * r() ** 1.25, x = Math.cos(a) * d, z = Math.sin(a) * d; if (r() > share(x, z)) continue; let k = 0, q = r(); while (k < kinds.length - 1 && (q -= kinds[k][1]) > 0) k++; at[k][Math.floor((a / 6.2832) * SECT) % SECT].push([x, z, a]); got++; }
    this.n = got; this.used = kinds.map(([k]) => plants[k]); this.meshes = []; kinds.forEach(([name, , tall], k) => { const K = plants[name]; if (!K?.maps[0]) return; const m = leaves(K, look), g = K.geo.lo[1]; for (const L of at[k]) if (L.length) {
      const o = new THREE.InstancedMesh(g, m, L.length); L.forEach(([x, z], i) => { const s = (tall * (0.62 + 0.6 * r())) / K.tall; o.setMatrixAt(i, M.compose(V.set(x, w.land.raw(x, z) - 0.05 * tall, z), Q.setFromEuler(E.set(0, r() * 6.28, 0)), S.set(s * 1.25, s, s * 1.25))); C.setScalar(0.7 + r() * 0.45); C.r *= 0.88 + r() * 0.3; o.setColorAt(i, C); }); o.computeBoundingSphere(); o.castShadow = false; o.receiveShadow = true; o.userData.soft = true; w.group.add(o); this.meshes.push(o); } });
  }
}
/** Frees the graphics memory of pictures this world does not use. They come back on their own when needed. */
export function restPlants(used) { for (const K of Object.values(plants)) if (!used.has(K)) K.maps.forEach((t) => t?.dispose()); }
