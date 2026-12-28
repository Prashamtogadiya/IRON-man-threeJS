import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex } from '../core/assets.js';
import { farPatch } from './sunshadow.js';
import { NOISE } from './shaders.js';
import { mood } from './mood.js';
import { crease } from './kit.js';

/** Glass skin for shaped towers. The uv is in metres: u around the tower, v up it. Every pane sits at its own tiny angle, so reflections break up the way they do on real towers. */
export function curtainMaterial(def, detail, { tint = 0x7f9aa8, metal = 0x2a3036, pane = [1.6, 3.8], band = 0.17, lit = def.day ? 0.72 : 1, key = 0, shine = def.day ? 1.75 : 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.08, metalness: 0.9, userData: { metal } }), L = [...def.litColors]; while (L.length < 4) L.push(L[L.length % def.litColors.length]);
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, { uLit: mood.lit, uNight: mood.night, uLitC: { value: L.map((c) => new THREE.Color(c)) }, uMetal: { value: new THREE.Color(metal) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vPu; varying vec3 vWp,vNb;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPu=uv; vWp=(modelMatrix*vec4(position,1.)).xyz; vNb=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vPu; varying vec3 vWp,vNb; uniform float uLit,uNight; uniform vec3 uLitC[4]; uniform vec3 uMetal; ${NOISE} ${MATLIB} float gFr; vec3 gGlow;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 pz=vec2(${pane.map((v) => v.toFixed(2)).join(',')}), g=vPu/pz, id=floor(g), f=fract(g), w=max(fwidth(g),vec2(1e-4)); vec3 N=normalize(vNb); float far_=clamp(max(w.x,w.y)*1.6-.3,0.,1.);
        float mu=1.-smoothstep(.035,.035+w.x,min(f.x,1.-f.x)), tr=1.-smoothstep(.016,.016+w.y,min(f.y,1.-f.y)), sp=1.-smoothstep(${band.toFixed(2)},${band.toFixed(2)}+w.y,f.y); gFr=mix(max(mu,tr),.1,far_);
        float r=h21(id*1.31+${(key * 7.3 + 1.7).toFixed(1)}), r2=h21(id*2.17+${(key * 3.1 + 4.1).toFixed(1)}), r3=h21(vec2(floor(id.x/6.),id.y)+${(key * 5.7).toFixed(1)}); vec3 T=normalize(vec3(N.z,1e-4,-N.x));
        vec2 wv=vec2(vn(vPu*vec2(.8,.6)+id*5.)-.5,vn(vPu*vec2(.6,.8)+id*3.)-.5); gNw=normalize(N+T*((r-.5)*.034+wv.x*.022)+vec3(0.,1.,0.)*((r2-.5)*.03+wv.y*.022)); gNk=(1.-far_*.8)*(1.-gFr);
        vec3 V=normalize(cameraPosition-vWp); float fr=pow(1.-clamp(dot(V,N),0.,1.),3.); vec3 gl=diffuseColor.rgb*(1.12+.4*r2)*mix(1.,.62,sp*(1.-far_*.5)); gl=mix(gl,vec3(.86,.91,.95),.2+.55*fr)*${shine.toFixed(2)};
        float on=mix(step(1.-uLit*${(1.15 * lit).toFixed(2)},r3*.55+r*.45),uLit*.7,far_)*(1.-sp); vec3 lc=uLitC[int(mod(floor(r3*91.),4.))]; gGlow=lc*on*(.35+.8*f.y)*(1.-gFr)*(1.-fr*.7)*(.5+.9*uNight);
        diffuseColor.rgb=mix(gl,uMetal*(.8+.3*r2)*mix(1.,.6,far_),gFr); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.07,.42,gFr);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(.82,.7,gFr);')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gGlow;');
  };
  const k = `glass${pane}|${band}|${lit}|${key}|${shine}|${detail}`; m.customProgramCacheKey = () => k; return m;
}

/** Closed outlines, one metre across, that a tower can be drawn from. */
export const PLAN = {
  round: (n = 56) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.2832) / 2, Math.sin((i / n) * 6.2832) / 2]),
  poly: (k, soft = 0.2, n = 60) => { const P = [], c = Array.from({ length: k }, (_, i) => [Math.cos((i / k) * 6.2832 + Math.PI / k) / 2, Math.sin((i / k) * 6.2832 + Math.PI / k) / 2]); const per = Math.round(n / k); for (let i = 0; i < k; i++) { const a = c[(i + k - 1) % k], b = c[i], d = c[(i + 1) % k], q = 7; for (let j = 0; j < q; j++) { const t = j / (q - 1), A = [b[0] + (a[0] - b[0]) * soft, b[1] + (a[1] - b[1]) * soft], D = [b[0] + (d[0] - b[0]) * soft, b[1] + (d[1] - b[1]) * soft], u = 1 - t; P.push([A[0] * u * u + 2 * b[0] * u * t + D[0] * t * t, A[1] * u * u + 2 * b[1] * u * t + D[1] * t * t]); } for (let j = 1; j < per - q; j++) { const t = soft + (1 - 2 * soft) * (j / (per - q)); P.push([b[0] + (d[0] - b[0]) * t, b[1] + (d[1] - b[1]) * t]); } } return P; },
  lens: (n = 56) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832; return [Math.cos(a) / 2, (Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 1.35 * 0.46) / 2]; }),
};
/** Pulls an outline up into a tower. at(t) gives { w, d, r, x, z } at height t (0 to 1); roof(x, z) can lower or raise the top edge. Returns the skin and its roof. */
export function loft(plan, h, at, { rings = 44, roof = null, y0 = 0 } = {}) {
  const n = plan.length, pos = [], uv = [], idx = [], m = at(0.25), P = plan.map(([x, z]) => [x * m.w, z * m.d]); const U = [0]; for (let j = 0; j < n; j++) { const a = P[j], b = P[(j + 1) % n]; U.push(U[j] + Math.hypot(a[0] - b[0], a[1] - b[1])); } const k = (Math.round(U[n] / 1.6) * 1.6) / U[n];
  for (let i = 0; i <= rings; i++) { const t = i / rings, q = at(t), c = Math.cos(q.r ?? 0), s = Math.sin(q.r ?? 0); for (let j = 0; j <= n; j++) { const [a, b] = plan[j % n], x = a * q.w, z = b * q.d, X = x * c - z * s + (q.x ?? 0), Z = x * s + z * c + (q.z ?? 0), y = t * (roof ? roof(X, Z) : h); pos.push(X, y + y0, Z); uv.push(U[j] * k, y); } }
  const R = n + 1; for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) { const a = i * R + j; idx.push(a, a + R, a + 1, a + 1, a + R, a + R + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const T = rings * R, top = [], q = at(1), cx = q.x ?? 0, cz = q.z ?? 0, cy = (roof ? roof(cx, cz) : h) + y0; for (let j = 0; j < n; j++) top.push(cx, cy, cz, ...pos.slice((T + j + 1) * 3, (T + j + 1) * 3 + 3), ...pos.slice((T + j) * 3, (T + j) * 3 + 3)); const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); { const f = []; for (let i = 0; i < top.length; i += 3) f.push(top[i], Math.hypot(top[i + 2], roof ? (top[i + 1] - cy) * 0.7 : 0) * Math.sign(top[i + 2] || 1)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(f, 2)); } cap.computeVertexNormals();
  return { skin: crease(g, 0.5), cap };
}
