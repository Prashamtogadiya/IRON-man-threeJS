import * as THREE from 'three';
import { clamp, rand, rng, smooth } from '../../core/util.js';
import { farPatch, far } from '../../world/sunshadow.js';
import { NZ, TONE } from '../../fx/smoke.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QB = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const HOLES = 9, RIM = 24, IN = 14, PER = (HOLES * RIM) / 3;

/** A broken piece of thick ice: snow on top, clear blue at the break. */
function slab(seed) {
  const r = rng(seed), n = 7, top = [], P_ = [], N = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + (r() - 0.5) * 0.5, k = 0.72 + r() * 0.5; top.push([Math.cos(a) * k, Math.sin(a) * k * 0.72]); }
  const tri = (a, b, c) => { A.fromArray(a); B.fromArray(b).sub(A); C.fromArray(c).sub(A); B.cross(C).normalize(); for (const q of [a, b, c]) { P_.push(...q); N.push(B.x, B.y, B.z); } }; const low = top.map(([x, z]) => [x * (0.72 + r() * 0.3), z * (0.72 + r() * 0.3)]), t = (i, y = 0.16) => [top[i % n][0], y, top[i % n][1]], b = (i) => [low[i % n][0], -0.24 - 0.1 * ((i * 7) % 3), low[i % n][1]], m = (i) => [(top[i % n][0] + low[i % n][0]) * 0.53, -0.04, (top[i % n][1] + low[i % n][1]) * 0.53];
  for (let i = 0; i < n; i++) { tri([0, 0.2, 0], t(i + 1), t(i)); tri(t(i), t(i + 1), m(i)); tri(t(i + 1), m(i + 1), m(i)); tri(m(i), m(i + 1), b(i)); tri(m(i + 1), b(i + 1), b(i)); tri([0, -0.34, 0], b(i), b(i + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
export function iceMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0 }); m.onBeforeCompile = (s) => {
    farPatch(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vI=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vI; float gSn; vec3 gBl; float ih(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float in3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(ih(i),ih(i+vec3(1,0,0)),f.x),mix(ih(i+vec3(0,1,0)),ih(i+vec3(1,1,0)),f.x),f.y),mix(mix(ih(i+vec3(0,0,1)),ih(i+vec3(1,0,1)),f.x),mix(ih(i+vec3(0,1,1)),ih(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a=in3(vI*5.), b=in3(vI*vec3(9.,30.,9.)), cr=(1.-smoothstep(0.,.035,abs(in3(vI*4.5+a)-.5)))*.6+(1.-smoothstep(0.,.03,abs(in3(vI*9.)-.5)))*.25; gSn=smoothstep(.05,.14,vI.y+(a-.5)*.1); vec3 deep=mix(vec3(.03,.19,.3),vec3(.3,.62,.76),smoothstep(-.3,.15,vI.y)+(b-.5)*.35); deep=mix(deep,vec3(.75,.9,.97),cr*.6); gBl=deep*(1.-gSn); diffuseColor.rgb=mix(deep,vec3(.86,.91,.95),gSn); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.16,.9,gSn);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gBl*vec3(.12,.2,.24);');
  }; m.customProgramCacheKey = () => 'iceslab'; return m;
}

/** What the giant does to the frozen lake: holes with black water and a rim of upended slabs, chips that fly, and its own shadow gliding below. */
export class Ice {
  constructor(low) {
    this.low = low; this.root = new THREE.Group(); const m = iceMaterial(); this.sets = [1, 2, 3].map((k) => { const o = new THREE.InstancedMesh(slab(k * 17), m, PER + 8); o.castShadow = !low; o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; for (let i = 0; i < o.count; i++) o.setMatrixAt(i, ZERO); this.root.add(o); return o; }); this.ice = m;
    const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2); this.holes = Array.from({ length: HOLES }, () => { const w = new THREE.Mesh(disc, water()); w.renderOrder = 4.5; w.visible = false; w.frustumCulled = false; this.root.add(w); const r = rand; return { w, on: false, x: 0, y: 0, z: 0, R: 3, k: 0, t: 0, keep: 1, hold: false, swirl: 0, rim: Array.from({ length: RIM }, (_, i) => (i < IN ? { a: (i / IN) * 6.2832 + r(-0.12, 0.12), d: r(0.97, 1.1), s: r(0.7, 1.25), tilt: r(0.5, 1.3), yaw: r(-0.6, 0.6), y: r(-0.2, 0.25), q: r(0.7, 1.3) } : { a: r(0, 6.2832), d: r(1.12, 1.6), s: r(0.25, 0.6), tilt: r(-0.2, 0.5), yaw: r(-0.5, 0.5), y: r(-0.2, 0.25), q: r(0.7, 1.3) })) }; });
    this.throwing = []; const n = 30, g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2); this.sh = new THREE.Mesh(g, shade()); this.sh.renderOrder = 2; this.sh.frustumCulled = false; this.sh.visible = false; this.root.add(this.sh); this.k = 0;
  }
  enter(world, scene) { this.world = world; this.land = world.land; scene.add(this.root); for (const h of this.holes) { h.on = h.w.visible = false; h.k = 0; } this.k = 0; this.sweep(); }
  leave() { this.root.removeFromParent(); }
  y(x, z) { return this.land.raw(x, z); }
  open(x, z, R) { const h = this.holes.find((q) => !q.on) ?? this.holes.filter((q) => !q.hold).sort((a, b) => a.keep - b.keep)[0] ?? this.holes[0]; Object.assign(h, { on: true, hold: true, x, z, y: this.y(x, z), R, k: 0, t: 0, keep: 1, swirl: 0, dirty: true }); return h; }
  step(dt) { for (const h of this.holes) if (h.on) { h.t += dt; h.k = Math.min(1, h.k + dt * 4.5); if (!h.hold) { h.keep -= dt / 9; if (h.keep <= 0) h.on = false; } } }
  /** The dark shape below. at: the middle of the body; k: how clearly it shows. */
  shadow(at, yaw, size, k) { this.k = k; if (k < 0.02) return; this.sx = at.x; this.sz = at.z; this.yaw = yaw; this.size = size; }
  render(t) {
    let moved = false; for (let i = 0; i < HOLES; i++) { const h = this.holes[i], w = h.w; if (!h.on) { if (w.visible) { w.visible = false; moved = true; for (let j = 0; j < RIM; j++) this.sets[j % 3].setMatrixAt((i * RIM + j) / 3 | 0, ZERO); } continue; } const u = w.material.uniforms; w.visible = true; w.position.set(h.x, h.y + 0.07, h.z); const s = h.R * 1.12; w.scale.set(s, 1, s); u.k.value = smooth(h.k) * smooth(h.keep * 2.2); u.t.value = t; u.sw.value = h.swirl; u.seed.value = i * 3.7;
      if (h.k < 1 || h.keep < 1 || h.dirty) { h.dirty = h.k < 1; moved = true; h.rim.forEach((r, j) => { const e = clamp(h.k * r.q), up = Math.sin(e * 2.6) * 0.6 + e * 0.5, sink = smooth(1 - h.keep) * 1.4, a = r.a, d = h.R * (r.d + (h.R > 6 ? 0.02 : 0.05)), sz = (0.62 * h.R ** 0.45 + 0.05) * r.s; AX.set(-Math.sin(a), 0, Math.cos(a)); Q.setFromAxisAngle(AX, r.tilt * up * (1 - 0.6 * (1 - h.keep))); QB.setFromAxisAngle(UP, -a + 1.5708 + r.yaw); Q.multiply(QB); P.set(h.x + Math.cos(a) * d, h.y + (r.y + Math.sin(e * 3.1416) * 0.9) * sz - sink * sz + 0.12 * sz * up, h.z + Math.sin(a) * d); this.sets[j % 3].setMatrixAt((i * RIM + j) / 3 | 0, M.compose(P, Q, S.set(sz, sz * 0.9, sz))); }); } }
    if (moved) for (const o of this.sets) o.instanceMatrix.needsUpdate = true;
    const sh = this.sh; sh.visible = this.k > 0.02; if (sh.visible) { const p = sh.geometry.attributes.position, uv = sh.geometry.attributes.uv, s = Math.sin(this.yaw), c = Math.cos(this.yaw), z = this.size; for (let i = 0; i < p.count; i++) { const a = (uv.getX(i) * 2 - 1) * z, b = (uv.getY(i) * 2 - 1) * z, x = this.sx + a * c + b * s, q = this.sz - a * s + b * c; p.setXYZ(i, x, this.y(x, q) + 0.09, q); } p.needsUpdate = true; const u = sh.material.uniforms; u.k.value = this.k; u.t.value = t; }
  }
  /** A slab held by an arm, or none. */
  held(i, at, q, s) { const o = this.sets[i % 3]; o.setMatrixAt(PER + i, s ? M.compose(at, q, S.set(s, s, s)) : ZERO); o.instanceMatrix.needsUpdate = true; }
  sweep() { for (const o of this.sets) { for (let i = 0; i < o.count; i++) o.setMatrixAt(i, ZERO); o.instanceMatrix.needsUpdate = true; } }
  dispose() { this.root.removeFromParent(); this.ice.dispose(); for (const o of this.sets) { o.geometry.dispose(); o.dispose(); } for (const h of this.holes) h.w.material.dispose(); this.sh.geometry.dispose(); this.sh.material.dispose(); }
}
const VERT = 'varying vec2 u; varying vec3 v,p; void main(){ u=uv*2.-1.; vec4 q=modelViewMatrix*vec4(position,1.); v=q.xyz; p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*q; }';
/** Black water in a hole; sw: how fast it turns, for the whirlpool. */
const water = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uNz: far.uNz, k: { value: 0 }, t: { value: 0 }, sw: { value: 0 }, seed: { value: 0 } }, vertexShader: VERT,
  fragmentShader: `varying vec2 u; varying vec3 v,p; uniform float k,t,sw,seed; ${NZ} void main(){ float r=length(u), a=atan(u.y,u.x); float e=vn(vec2(cos(a),sin(a))*2.4+seed)*.22+vn(vec2(cos(a),sin(a))*7.+seed)*.08; float in_=smoothstep(0.,.05,(.93-e)*k-r); if(in_<.01) discard; float tw=sw*(t*2.6+3.2/(r+.18)); float c=cos(tw), s=sin(tw); vec2 q=mat2(c,-s,s,c)*u; float n=vn(q*5.+t*.35)*.6+vn(q*13.-t*.5)*.4, n2=vn(q*5.+t*.35+vec2(.4,0.))*.6+vn(q*13.-t*.5+vec2(.4,0.))*.4, n3=vn(q*5.+t*.35+vec2(0.,.4))*.6+vn(q*13.-t*.5+vec2(0.,.4))*.4; vec3 N=normalize(vec3((n-n2)*1.3,1.,(n-n3)*1.3)), V=normalize(cameraPosition-p); float f=pow(1.-max(0.,dot(N,V)),4.); vec3 col=mix(vec3(.004,.02,.035),vec3(.5,.66,.78),clamp(f*1.1,0.,1.)); float web=1.-abs(vn(q*9.+t*.2)*2.-1.), web2=1.-abs(vn(q*21.-t*.3+4.)*2.-1.); float foam=smoothstep(.8,1.,web*.62+web2*.38+.2*sw+.16*smoothstep(.45,.9,r))*(.5+.5*vn(q*46.)); float slush=smoothstep(.62,.86,r+e*.6+(vn(q*17.)-.5)*.3); col=mix(col,vec3(.66,.8,.88),clamp(foam*(.3+.6*sw)+slush*.6*(.6+.4*vn(q*38.)),0.,1.)); col*=1.-sw*.75*smoothstep(.45,0.,r); gl_FragColor=vec4(col,in_*.97);` + TONE });
/** Its body seen from above through the ice: a long mantle, two dim eyes, arms that trail. */
const shade = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { uNz: far.uNz, k: { value: 0 }, t: { value: 0 } }, vertexShader: VERT,
  fragmentShader: `varying vec2 u; varying vec3 v,p; uniform float k,t; ${NZ} void main(){ vec2 q=u+(vec2(vn(p.xz*.35),vn(p.xz*.35+9.))-.5)*.09; float hd=1.-smoothstep(.55,1.,length((q-vec2(0.,.28))/vec2(.2,.3))); float ar=0.; for(int i=0;i<6;i++){ float f=float(i)-2.5, y=clamp(.12-q.y,0.,1.1), x=q.x-f*.05-f*y*.13-sin(y*7.-t*2.6+f*1.7)*.07*y; ar=max(ar,(1.-smoothstep(.03*(1.1-y),.075*(1.15-y),abs(x)))*step(q.y,.14)*smoothstep(1.02,.75,y)); } float b=max(hd,ar*.85); vec2 e=vec2(abs(q.x)-.1,q.y-.4); float ey=exp(-dot(e,e)*700.); float a=b*.72*k; vec3 c=mix(vec3(.006,.03,.055),vec3(.15,.95,1.),clamp(ey,0.,1.)); gl_FragColor=vec4(c,max(a,ey*.8*k));` + TONE });
