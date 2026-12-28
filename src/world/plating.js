import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex, MAT } from '../core/assets.js';
import { farPatch } from './sunshadow.js';
import { NOISE } from './shaders.js';
// Big machines made of plates: a small kit that builds them piece by piece, and the one material they all share.
// Used for the dreadnought, its guns and fighters, and the carrier Halcyon.
/** What a face is made of. Kept per corner, together with a number that varies the shade. */
export const K = { hull: 0, dark: 1, window: 2, glow: 3, trim: 4, inside: 5, lamp: 6, jet: 7, bare: 8, glass: 9 };
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
const mix3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], add = (p, q, k = 1) => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];

export class Plates {
  constructor(seed = 1) { this.P = []; this.N = []; this.K = []; this.s = seed; }
  r(a = 1, b) { this.s = (this.s * 16807) % 2147483647; const t = this.s / 2147483647; return b === undefined ? t * a : a + t * (b - a); }
  /** Flat outline with three or more corners, seen anticlockwise. */
  poly(p, k = 0, s = this.r()) { a.fromArray(p[0]); b.fromArray(p[1]).sub(a); c.fromArray(p[2]).sub(a); n.crossVectors(b, c); if (n.lengthSq() < 1e-9 && p[3]) { b.copy(c); c.fromArray(p[3]).sub(a); n.crossVectors(b, c); } n.normalize(); for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) { this.P.push(q[0], q[1], q[2]); this.N.push(n.x, n.y, n.z); this.K.push(k, s); } }
  normal(p) { a.fromArray(p[0]); b.fromArray(p[1]).sub(a); c.fromArray(p[2]).sub(a); n.crossVectors(b, c).normalize(); return [n.x, n.y, n.z]; }
  /** A plate that lies on four corners and stands out by h, with sloped edges. gap: distance kept from the edge of the four corners. */
  slab(q, h = 0.3, { gap = 0.08, bevel = 0.14, k = 0, s = this.r() } = {}) {
    const m = mix3(mix3(q[0], q[2], 0.5), mix3(q[1], q[3], 0.5), 0.5), N = this.normal(q), inset = (d) => q.map((p, i) => { const e = q[(i + 1) % 4], f = q[(i + 3) % 4], l1 = Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) || 1, l2 = Math.hypot(f[0] - p[0], f[1] - p[1], f[2] - p[2]) || 1; return add(add(p, [(e[0] - p[0]) / l1, (e[1] - p[1]) / l1, (e[2] - p[2]) / l1], Math.min(d, l1 * 0.45)), [(f[0] - p[0]) / l2, (f[1] - p[1]) / l2, (f[2] - p[2]) / l2], Math.min(d, l2 * 0.45)); });
    const lo = inset(gap), mid = lo.map((p) => add(p, N, Math.max(0.02, h - bevel))), hi = inset(gap + bevel).map((p) => add(p, N, h)); this.poly(hi, k, s); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.poly([mid[i], mid[j], hi[j], hi[i]], k, s); this.poly([lo[i], lo[j], mid[j], mid[i]], k, s); } return m;
  }
  /** Box with its upper edges cut. */
  box(x0, x1, y0, y1, z0, z1, k = 0, bevel = 0.12, s = this.r()) { const F = (l, h) => this.slab(l, h, { gap: 0, bevel, k, s }); const e = Math.min(bevel, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3); x0 += e; x1 -= e; y0 += e; y1 -= e; z0 += e; z1 -= e; const Q = [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]]];
    for (const [p, q, r, t, N] of Q) this.poly([p, q, r, t].map((v) => add(v, N, e)), k, s); const X = [x0, x1], Y = [y0, y1], Z = [z0, z1], S = [-1, 1]; // edges and corners
    for (const i of [0, 1]) for (const j of [0, 1]) { const f = (i + j) % 2; const E = (l) => this.poly(f ? l : l.reverse(), k, s); E([[X[i] + S[i] * e, Y[j], z0], [X[i] + S[i] * e, Y[j], z1], [X[i], Y[j] + S[j] * e, z1], [X[i], Y[j] + S[j] * e, z0]].reverse()); E([[x0, Y[i] + S[i] * e, Z[j]], [x1, Y[i] + S[i] * e, Z[j]], [x1, Y[i], Z[j] + S[j] * e], [x0, Y[i], Z[j] + S[j] * e]].reverse()); E([[X[j], y0, Z[i] + S[i] * e], [X[j], y1, Z[i] + S[i] * e], [X[j] + S[j] * e, y1, Z[i]], [X[j] + S[j] * e, y0, Z[i]]].reverse()); } }
  /** Turned part along an axis. prof: [distance along, radius] pairs. */
  turn(o, d, prof, seg = 16, k = 0, s = this.r()) { const D = new THREE.Vector3(...d).normalize(), U = new THREE.Vector3(Math.abs(D.y) > 0.9 ? 1 : 0, Math.abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize(), V = new THREE.Vector3().crossVectors(D, U), at = (i, l, r) => { const t = (i / seg) * 6.28319, x = Math.cos(t) * r, y = Math.sin(t) * r; return [o[0] + D.x * l + U.x * x + V.x * y, o[1] + D.y * l + U.y * x + V.y * y, o[2] + D.z * l + U.z * x + V.z * y]; }; const nk = Array.isArray(k) ? k : null;
    for (let j = 0; j < prof.length - 1; j++) { const [l0, r0] = prof[j], [l1, r1] = prof[j + 1], kk = nk ? nk[j] : k; for (let i = 0; i < seg; i++) { const p = [at(i, l0, r0), at(i + 1, l0, r0), at(i + 1, l1, r1), at(i, l1, r1)]; if (r0 < 1e-4) this.poly([p[0], p[2], p[3]], kk, s); else if (r1 < 1e-4) this.poly([p[0], p[1], p[2]], kk, s); else { const from = this.N.length; this.poly(p, kk, s); if (seg > 7) for (let m = 0; m < 6; m++) { const q = (from / 3 + m) * 3, x = this.P[q] - o[0], y = this.P[q + 1] - o[1], z = this.P[q + 2] - o[2], l = x * D.x + y * D.y + z * D.z; a.set(x - D.x * l, y - D.y * l, z - D.z * l).normalize(); const sl = (r0 - r1) / (Math.hypot(l1 - l0, r1 - r0) || 1), si = (l1 - l0) / (Math.hypot(l1 - l0, r1 - r0) || 1); a.multiplyScalar(si).addScaledVector(D, sl).normalize(); this.N[q] = a.x; this.N[q + 1] = a.y; this.N[q + 2] = a.z; } } } } }
  tube(p, q, r, seg = 7, k = 1) { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d); this.turn(p, d, [[0, r], [l, r]], seg, k); }
  /** Outline in y and z pulled across x. Corners listed so that the +x side is seen anticlockwise. */
  prism(pts, x0, x1, k = 0, bevel = 0.15, s = this.r()) { const cz = pts.reduce((t, p) => t + p[0], 0) / pts.length, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length, inn = pts.map(([z, y]) => { const l = Math.hypot(z - cz, y - cy); return [z - ((z - cz) / l) * bevel, y - ((y - cy) / l) * bevel]; }), V = (l, x) => l.map(([z, y]) => [x, y, z]); this.poly(V(inn, x1), k, s); this.poly(V(inn, x0).reverse(), k, s); const m = pts.length; for (let i = 0; i < m; i++) { const j = (i + 1) % m, q = (l, i, x) => [x, l[i][1], l[i][0]]; this.poly([q(pts, i, x0 + bevel), q(pts, j, x0 + bevel), q(pts, j, x1 - bevel), q(pts, i, x1 - bevel)].reverse(), k, s); this.poly([q(pts, i, x1 - bevel), q(pts, j, x1 - bevel), q(inn, j, x1), q(inn, i, x1)].reverse(), k, s); this.poly([q(inn, i, x0), q(inn, j, x0), q(pts, j, x0 + bevel), q(pts, i, x0 + bevel)].reverse(), k, s); } }
  /** Covers a flat face with plates of many sizes. o: corner, u and w: unit directions along it (u x w points out), a and b: size. skip(point) leaves holes; strips: rows of lit windows. */
  clad(o, u, w, la, lb, { size = 5, h = [0.12, 0.45], k = 0, skip = null, strips = 0, miss = 0.1, extra = 0.5 } = {}) {
    const at = (x, y) => [o[0] + u[0] * x + w[0] * y, o[1] + u[1] * x + w[1] * y, o[2] + u[2] * x + w[2] * y], rows = Math.max(1, Math.round(lb / size / 0.62)), rh = lb / rows, N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], hole = (x0, x1, y0, y1) => skip && [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]].some(([x, y]) => skip(add(at(x, y), N, -0.4)));
    for (let j = 0; j < rows; j++) for (let x = 0; x < la - 0.3; ) { let l = Math.min(this.r(size * 0.6, size * 1.8), la - x); if (la - x - l < size * 0.4) l = la - x; const x0 = x, x1 = x + l, y0 = j * rh, y1 = y0 + rh; x = x1; if (hole(x0 + 0.05, x1 - 0.05, y0 + 0.05, y1 - 0.05)) { const m = 4; for (let i = 0; i < m; i++) for (let g = 0; g < 2; g++) { const a0 = x0 + (l * i) / m, a1 = a0 + l / m, b0 = y0 + (rh * g) / 2, b1 = b0 + rh / 2; if (!hole(a0 + 0.05, a1 - 0.05, b0 + 0.05, b1 - 0.05)) this.slab([at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], h[0], { k, bevel: 0.06 }); } continue; }
      if (strips && this.r() < strips && l > 2.4) { const c = (y0 + y1) / 2, t = Math.min(0.55, rh * 0.22); this.poly([at(x0 + 0.5, c - t), at(x1 - 0.5, c - t), at(x1 - 0.5, c + t), at(x0 + 0.5, c + t)].map((p) => add(p, N, 0.05)), 2); this.slab([at(x0, y0), at(x1, y0), at(x1, c - t - 0.1), at(x0, c - t - 0.1)], h[1], { k }); this.slab([at(x0, c + t + 0.1), at(x1, c + t + 0.1), at(x1, y1), at(x0, y1)], h[1], { k }); continue; }
      if (this.r() < miss) { this.clutter(at, N, x0 + 0.2, x1 - 0.2, y0 + 0.2, y1 - 0.2, h[1] + 0.25); continue; } const t = this.r(h[0], h[1]); this.slab([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], t, { k }); if (this.r() < extra) { const sx = this.r(0.2, 0.5) * l, sy = this.r(0.25, 0.6) * rh, ox = x0 + this.r(0.3, Math.max(0.31, l - sx - 0.3)), oy = y0 + this.r(0.25, Math.max(0.26, rh - sy - 0.25)); this.slab([at(ox, oy), at(ox + sx, oy), at(ox + sx, oy + sy), at(ox, oy + sy)].map((p) => add(p, N, t)), this.r(0.06, 0.22), { gap: 0, bevel: 0.05, k: this.r() < 0.25 ? 1 : k }); } }
  }
  /** Open machinery in a gap between plates: pipes and housings. */
  clutter(at, N, x0, x1, y0, y1, h) { const m = Math.max(1, Math.round((y1 - y0) / 0.7)); for (let i = 0; i < m; i++) { const y = y0 + ((i + 0.5) / m) * (y1 - y0); if (this.r() < 0.55) { const r = this.r(0.08, 0.2); this.tube(add(at(x0, y), N, r + 0.05), add(at(x1, y), N, r + 0.05), r, 6, this.r() < 0.3 ? 8 : 1); } else for (let x = x0; x < x1 - 0.4; ) { const l = Math.min(this.r(0.5, 2.2), x1 - x), g = 0.3 * ((y1 - y0) / m); this.slab([at(x, y - g), at(x + l - 0.12, y - g), at(x + l - 0.12, y + g), at(x, y + g)], this.r(0.15, h), { gap: 0, bevel: 0.05, k: this.r() < 0.6 ? 1 : 8 }); x += l; } } }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.K, 2)); g.computeBoundingSphere(); return g; }
  get tris() { return this.P.length / 9; }
}

/** Painted and bare metal with seams, bolts, dirt running down, lit windows and glowing parts. Pieces drawn many times carry `aH`: how hot each one is. */
export function platingMaterial(detail, { hull = 0x4b525b, trim = 0x7a1610, glow = 0xff4a22, lamp = 0xbfd8ff, win = 0xffc890, rust = 0.5, dirt = 1, key = '' } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.6 }), U = (m.userData.u = { uPow: { value: 1 }, uGo: { value: 1 }, uT: { value: 0 }, cH: { value: new THREE.Color(hull) }, cR: { value: new THREE.Color(trim) }, cG: { value: new THREE.Color(glow) }, cL: { value: new THREE.Color(lamp) }, cW: { value: new THREE.Color(win) }, uRu: { value: rust }, uDi: { value: dirt } }); m.userData.t = U.uT;
  m.onBeforeCompile = (s) => { farPatch(s); Object.assign(s.uniforms, tex, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aK; varying vec3 vPl,vNl,vNo,vR0,vR1,vR2; varying vec3 vK;
      #ifdef USE_INSTANCING
      attribute float aH;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vPl=position; vNl=normal; vK=vec3(aK,1.); mat3 Mr=mat3(modelMatrix);
      #ifdef USE_INSTANCING
      Mr=Mr*mat3(instanceMatrix); vK.z=aH; vPl+=vec3(aK.y*0.,0.,0.);
      #endif
      vR0=Mr[0]; vR1=Mr[1]; vR2=Mr[2]; vNo=Mr*normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPl,vNl,vNo,vR0,vR1,vR2; varying vec3 vK; uniform float uPow,uGo,uT,uRu,uDi; uniform vec3 cH,cR,cG,cL,cW; ${NOISE} ${MATLIB} float gRg,gMe; vec3 gE;
      vec2 seam(vec2 q,vec2 s){ float row=floor(q.y/s.y); q.x+=h21(vec2(row,s.x+7.))*s.x; vec2 c=floor(q/s), f=q-c*s; float half_=step(.55,h21(c+3.1)); f.x=mix(f.x,mod(f.x,s.x*.5),half_); float w=mix(s.x,s.x*.5,half_); return vec2(min(min(f.x,w-f.x),min(f.y,s.y-f.y)),h21(c+vec2(half_*step(s.x*.5,q.x-c.x*s.x)*.37,1.7))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 A=abs(vNl), p=vPl; vec2 q=A.x>A.y&&A.x>A.z?p.zy:(A.y>A.z?p.zx:p.xy); float kd=floor(vK.x+.5), sd=vK.y, px=max(length(dFdx(q)),length(dFdy(q))); gE=vec3(0.); gNw=normalize(vNo); gNk=0.; gRg=.5; gMe=.6; vec3 c;
        if(kd==0.||kd==4.||kd==5.||kd==1.||kd==8.){
          vec3 base=kd==4.?cR:(kd==5.?vec3(.17,.175,.18):(kd==1.?vec3(.045,.047,.05):(kd==8.?vec3(.33,.31,.28):cH))); vec2 s1=seam(q,kd==5.?vec2(2.6,1.7):vec2(4.6,2.3)), s2=seam(q+17.3,vec2(1.25,.72)); float some=step(.62,s1.y);
          float d=s1.x, near_=clamp(.055/max(px,1e-4),0.,1.), ln=max((1.-smoothstep(.014,.03+px,d)),(1.-smoothstep(.006,.016+px,s2.x))*some*.4)*near_, tone=.82+.3*sd+.22*(s1.y-.5)*near_+.12*(s2.y-.5)*some*near_;
          ${detail ? `vec2 mq=q*.23, dx=dFdx(mq), dy=dFdy(mq); vec3 mt=matC(mq,dx,dy,${MAT.metal}.), mn=matN(mq,dx,dy,${MAT.metal}.), ru=matC(q*.31+3.,dx*1.35,dy*1.35,${MAT.rust}.); float run=vn(vec2(q.x*2.1,q.y*.16)+sd*31.)*.6+vn(vec2(q.x*7.,q.y*.5))*.4, blot=vn(q*.35+sd*9.)*.6+vn(q*1.7)*.4;` : 'vec3 mt=vec3(1.), mn=vec3(0.,0.,.6), ru=vec3(.35,.16,.07); float run=vn(vec2(q.x*2.1,q.y*.16)), blot=vn(q*.35);'}
          float wear=smoothstep(.72,.86,blot*.55+run*.25+.3*(1.-smoothstep(0.,.22,d))*near_)*uRu, dirt=smoothstep(.45,.85,run)*step(A.y,.7)*uDi;
          c=base*tone*mix(vec3(1.),mix(vec3(dot(mt,vec3(.33))),mt,uDi),.55); c=mix(c,c*vec3(.5,.45,.4),dirt*.55); c=mix(c,ru*vec3(.2,.12,.08),wear*(kd==4.?.7:.6)); c*=1.-.72*ln; float rv=length(fract(q/.42)-.5)*.42; float edge=1.-smoothstep(.1,.16,d); c*=1.+.5*edge*(1.-smoothstep(.02,.035+px,rv))*near_*near_;
          gRg=clamp(mix(.34,.62,sd*.5+blot*.5)+mn.z*.12+dirt*.2+wear*.2,.2,.95); gMe=mix(kd==5.?.35:.72,.15,wear*.8+dirt*.3); if(kd==8.) gMe=.95;
          vec3 T=A.x>A.y&&A.x>A.z?vR2:(A.y>A.z?vR2:vR0), B=A.x>A.y&&A.x>A.z?vR1:(A.y>A.z?vR0:vR1); gNw=normalize(normalize(vNo)+normalize(T)*mn.x*.7-normalize(B)*mn.y*.7); gNk=near_; }
        else if(kd==2.){ vec2 g=vec2((q.x+q.y*.0)/1.35,0.), f=vec2(fract(g.x),0.); float on=step(.38,h21(vec2(floor(g.x),sd*91.))), bar=smoothstep(.06,.1,f.x)*smoothstep(.94,.9,f.x); c=vec3(.012); float fl=.65+.7*h21(vec2(floor(g.x)+5.,sd*37.)); gE=cW*mix(on*bar*fl,.5,clamp(px*1.2-.2,0.,1.))*2.6*uPow; gRg=.15; gMe=.2; }
        else if(kd==9.){ c=vec3(.09,.1,.11)*(.8+.4*sd); gRg=.06; gMe=.8; }
        else if(kd==3.){ c=vec3(.02); gE=cG*(.1+2.3*vK.z)*uPow; }
        else if(kd==6.){ c=vec3(.2); gE=cL*3.4*uPow; }
        else { c=vec3(.01); float fl=.85+.15*sin(uT*31.+q.x*2.)+.12*vn(q*1.3+uT*9.); gE=mix(cG,vec3(1.,.82,.62),.45)*(1.+6.*uGo)*fl*uPow; }
        diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=gRg;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=gMe;')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;');
  }; const id = 'plating' + detail + key; m.customProgramCacheKey = () => id; return m;
}
