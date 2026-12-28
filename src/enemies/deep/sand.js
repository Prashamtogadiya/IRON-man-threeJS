import * as THREE from 'three';
import { clamp, rand, smooth } from '../../core/util.js';
import { noise } from '../../world/terrain.js';
import { air, NZ, TONE } from '../../fx/smoke.js';
import { far, matte } from '../../world/sunshadow.js';
const a = new THREE.Vector3(), n0 = new THREE.Vector3(), C = new THREE.Color();
const ROWS = 48, COLS = 15, STEP = 1.8, RADII = [0, 0.16, 0.3, 0.44, 0.56, 0.68, 0.8, 0.92, 1.06, 1.24, 1.48, 1.8], ARC = 44;
const surface = (n) => { const g = new THREE.BufferGeometry(), at = (s) => new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('aL', at(2)); g.setAttribute('uv', at(2)); return g; };

/** Sand that something huge moves from below: a travelling ridge, swelling mounds, the craters they leave, and a standing wall of it. Drawn with the material of the land itself, so there is no seam. */
export class Sand {
  constructor(low) {
    this.low = low; this.root = new THREE.Group(); const ix = []; for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < COLS - 1; j++) { const q = i * COLS + j; ix.push(q, q + 1, q + COLS, q + 1, q + COLS + 1, q + COLS); }
    this.rg = surface(ROWS * COLS); this.rg.setIndex(ix); this.rows = Array.from({ length: ROWS }, () => ({ x: 0, z: 0, sx: 1, sz: 0, h: 0, s: 0, t: 0 })); this.s = 0; this.plain = matte(!low, { color: 0xc89a68, roughness: 1 });
    this.ridge = new THREE.Mesh(this.rg, this.plain); this.mounds = Array.from({ length: 5 }, () => this.heap()); this.hot = false;
    const W = (r, k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 1, 84, 6, true).translate(0, 0.5, 0), wallMaterial(k)); m.renderOrder = 5; return m; }; this.walls = low ? [W(1, 0)] : [W(1.05, 0), W(0.96, 7)]; this.wall = 0;
    for (const m of [this.ridge, ...this.mounds.map((o) => o.m)]) { m.receiveShadow = true; m.castShadow = !low; m.renderOrder = 2; } for (const m of [this.ridge, ...this.walls, ...this.mounds.flatMap((o) => [o.m, o.g])]) { m.frustumCulled = false; m.visible = false; m.userData.moves = true; this.root.add(m); }
  }
  heap() {
    const nr = RADII.length, ix = []; for (let i = 0; i < nr - 1; i++) for (let j = 0; j < ARC; j++) { const q = i * ARC + j, k = i * ARC + ((j + 1) % ARC); ix.push(q, k, q + ARC, k, k + ARC, q + ARC); }
    const geo = surface(nr * ARC); geo.setIndex(ix); const m = new THREE.Mesh(geo, this.plain), g = new THREE.Mesh(geo, crackMaterial()); g.renderOrder = 4; return { m, g, geo, on: false, x: 0, z: 0, R: 8, swell: 0, open: 0, keep: 1, glow: 0, seed: 0, dirty: true };
  }
  enter(world, scene) { this.w = world; this.land = world.land; const mt = world.landMat ?? this.plain; this.ridge.material = mt; for (const o of this.mounds) o.m.material = mt; this.root.visible = true; scene.add(this.root); C.set(world.def.dustC ?? 0xd2a06c); C.lerp(new THREE.Color(1, 0.86, 0.68), 0.3); this.c = [C.r * 1.2, C.g * 1.2, C.b * 1.2]; /* sand in the air lets the light through */ for (const w of this.walls) w.material.uniforms.c.value.copy(C).multiplyScalar(1.2); }
  leave() { this.root.removeFromParent(); this.wall = 0; for (const o of this.mounds) { o.on = o.m.visible = o.g.visible = false; } for (const r of this.rows) r.h = 0; this.ridge.visible = false; }
  y(x, z) { return this.land ? this.land.raw(x, z) : 0; }
  /** The ridge over a body that swims below. h: how high the sand is pushed up here. */
  plough(x, z, dx, dz, h) {
    const r = this.rows, f = r[0], d = Math.hypot(x - f.x, z - f.z); if (d > 30) { for (const [px, pz] of [[f.x, f.z], [x, z]]) { const q = r.pop(); this.s += 6; Object.assign(q, { x: px, z: pz, sx: f.sx, sz: f.sz, h: 0, s: this.s, t: 0, cut: true }); r.unshift(q); } } if (d < STEP) { f.h = Math.max(f.h * 0.98, h); this.tip = [x, z, dx, dz]; return; }
    const q = r.pop(); this.s += Math.min(d, 4); q.x = x; q.z = z; const l = Math.hypot(dx, dz) || 1; q.sx = dz / l; q.sz = -dx / l; q.h = h; q.s = this.s; q.t = 0; q.cut = false; r.unshift(q); this.tip = [x, z, dx, dz];
  }
  mound(x, z, R) { const o = this.mounds.find((q) => !q.on) ?? this.mounds.reduce((p, q) => (q.keep < p.keep ? q : p)); Object.assign(o, { on: true, x, z, R, swell: 0, open: 0, keep: 1, glow: 0, seed: rand(50), dirty: true, hold: true }); return o; }
  step(dt) { for (const o of this.mounds) if (o.on && !o.hold) { o.keep -= dt / 16; o.glow = Math.max(0, o.glow - dt * 0.7); if (o.keep <= 0) o.on = false; } for (const r of this.rows) { r.t += dt; if (r.t > 1) r.h *= Math.exp(-0.5 * dt); } }
  render(t) {
    this.ribbon(); for (const o of this.mounds) { o.m.visible = o.on; o.g.visible = o.on && o.glow > 0.01; if (o.on) this.pile(o); if (o.g.visible) { o.g.material.uniforms.k.value = o.glow; o.g.material.uniforms.t.value = t; } }
    for (const w of this.walls) { w.visible = this.wall > 0.01; if (w.visible) { const u = w.material.uniforms; w.position.set(this.wx, this.wy - 2, this.wz); w.scale.set(this.wr, this.wh * (0.25 + 0.75 * smooth(this.wall)) + 2, this.wr); u.k.value = this.wall; u.t.value = t; } }
  }
  ribbon() {
    const { rows, rg } = this, P = rg.attributes.position, N = rg.attributes.normal, H = (this.H ??= new Float32Array(ROWS * COLS)); let top = 0; const s0 = rows[0].s + (this.tip ? Math.hypot(this.tip[0] - rows[0].x, this.tip[1] - rows[0].z) : 0);
    for (let i = 0; i < ROWS; i++) { const r = rows[i], d = s0 - r.s, k = r.h * smooth((d + 1.5) / 9) * (i > ROWS - 6 ? (ROWS - 1 - i) / 5 : 1) * (d > 16 ? Math.exp(-(d - 16) / 34) : 1); top = Math.max(top, k); r.k = k; }
    this.ridge.visible = top > 0.12; if (!this.ridge.visible) return;
    for (let i = 0; i < ROWS; i++) { const r = rows[i], W = 5.2 + r.k * 1.75; for (let j = 0; j < COLS; j++) { const u = (j / (COLS - 1)) * 2 - 1, x = r.x + r.sx * u * W, z = r.z + r.sz * u * W, e = 1 - u * u, l = noise(x * 0.42, z * 0.42, 5) * 0.55 + noise(x * 1.1, z * 1.1, 9) * 0.3, h = r.k * e * e * (0.72 + l * 0.75), q = i * COLS + j; H[q] = h; P.setXYZ(q, x, r.cut ? -600 : this.y(x, z) + h - (Math.abs(u) > 0.93 ? 0.3 : 0.06), z); } }
    for (let i = 0; i < ROWS; i++) { const r = rows[i], W = (5.2 + r.k * 1.75) * 2 / (COLS - 1), i0 = Math.max(0, i - 1), i1 = Math.min(ROWS - 1, i + 1), L = Math.max(0.5, Math.hypot(rows[i0].x - rows[i1].x, rows[i0].z - rows[i1].z)); for (let j = 0; j < COLS; j++) { const q = i * COLS + j, gs = (H[i * COLS + Math.min(COLS - 1, j + 1)] - H[i * COLS + Math.max(0, j - 1)]) / (W * 2), gd = (H[i0 * COLS + j] - H[i1 * COLS + j]) / L; this.slope(P.getX(q), P.getZ(q)); n0.x -= r.sx * gs - r.sz * gd; n0.z -= r.sz * gs + r.sx * gd; n0.normalize(); N.setXYZ(q, n0.x, n0.y, n0.z); } }
    P.needsUpdate = N.needsUpdate = true;
  }
  slope(x, z) { return this.land ? this.land.normal(x, z, n0) : n0.set(0, 1, 0); }
  pile(o) {
    const { geo, x, z, R, seed } = o, sw = o.swell * smooth(o.keep * 1.6), op = o.open * smooth(o.keep * 1.4), key = sw * 37.7 + op * 91.3; if (o.key === key && !o.dirty) return; o.key = key; const first = o.dirty; o.dirty = false;
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, f = (px, pz) => { const q = Math.hypot(px - x, pz - z) / R, l = noise(px * 0.33 + seed, pz * 0.33, 3) * 0.6 + noise(px * 0.9, pz * 0.9 + seed, 6) * 0.4; const rim = (q - 0.98) / (q < 0.98 ? 0.26 : 0.42), d = Math.exp(-(q * q) * 2.1) * 0.36 * R * sw * (1 - op), h = Math.exp(-rim * rim) * R * 0.27 * op; return (d + h) * (0.6 + l * 0.8); };
    for (let i = 0; i < RADII.length; i++) for (let j = 0; j < ARC; j++) {
      const an = (j / ARC) * 6.2832 + (i % 2) * 0.07, r = RADII[i] * R, px = x + Math.cos(an) * r, pz = z + Math.sin(an) * r, q = i * ARC + j, h = f(px, pz), e = 0.5; this.slope(px, pz); n0.x -= (f(px + e, pz) - f(px - e, pz)) / (2 * e); n0.z -= (f(px, pz + e) - f(px, pz - e)) / (2 * e); n0.normalize(); P.setXYZ(q, px, this.y(px, pz) + h - (i > RADII.length - 2 ? 0.35 : 0.05), pz); N.setXYZ(q, n0.x, n0.y, n0.z); if (first) U.setXY(q, Math.cos(an) * RADII[i], Math.sin(an) * RADII[i]);
    }
    P.needsUpdate = N.needsUpdate = true; if (first) U.needsUpdate = true;
  }
  raise(x, z, r, h) { this.wx = x; this.wz = z; this.wy = this.y(x, z); this.wr = r; this.wh = h; }
  dispose() { this.root.removeFromParent(); this.rg.dispose(); this.plain.dispose(); for (const o of this.mounds) { o.geo.dispose(); o.g.material.dispose(); } for (const w of this.walls) { w.geometry.dispose(); w.material.dispose(); } }
}
/** Light that finds its way up through sand which is about to burst. */
const crackMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.AdditiveBlending, uniforms: { uNz: far.uNz, k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(0xff8a2a) } }, vertexShader: 'varying vec2 u; varying vec3 p; void main(){ u=uv; p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 u; varying vec3 p; uniform float k,t; uniform vec3 c; ${NZ} void main(){ float r=length(u); vec2 q=p.xz*.42+vec2(vn(p.xz*.8),vn(p.xz*.8+7.))*.9; float a=abs(vn(q)-.5), b=abs(vn(q*2.3+4.)-.5); float w=.012+.05*k*(1.-r); float l=(1.-smoothstep(0.,w,a))+(1.-smoothstep(0.,w*.8,b))*.5; float body=pow(max(0.,1.-r*.95),2.); float f=(l*1.9+.22)*body*k*(.8+.2*sin(t*23.+r*9.)); gl_FragColor=vec4(mix(c,vec3(1.,.82,.5),clamp(l*body,0.,1.)*.5)*f*2.1,1.);` + TONE });
/** Sand held up by the wind of a circling body. */
const wallMaterial = (seed) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, uNz: far.uNz, k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(0xd2a06c) } }, vertexShader: 'varying vec2 u; varying vec3 n,p; void main(){ u=uv; vec4 v=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*vec3(normal.x,0.,normal.z)); p=v.xyz; gl_Position=projectionMatrix*v; }',
  fragmentShader: `varying vec2 u; varying vec3 n,p; uniform vec3 sunV,sun,sky,c; uniform float k,t; ${NZ} void main(){ float s=${seed.toFixed(1)}; vec2 q=vec2(u.x*64.-t*(3.4+s*.1),u.y*3.); float a=vn(q+s)*.5+vn(q*vec2(2.1,2.6)+vec2(-t*1.9,-t*.6)+s)*.3+vn(q*vec2(5.3,7.)+vec2(-t*3.1,-t*1.2))*.2; float strk=vn(vec2(u.x*150.-t*9.,u.y*26.+u.x*40.)); float top=1.-smoothstep(.35,1.,u.y+(a-.5)*1.1); float d=smoothstep(.2,.75,a+.42*(1.-u.y))*top; d=clamp(d*(.72+.5*strk),0.,1.);
      float b=vn(q+s+vec2(.5,.35))*.5+vn((q+vec2(.5,.35))*vec2(2.1,2.6)+vec2(-t*1.9,-t*.6)+s)*.3; vec3 N=normalize(n+vec3((a-b)*2.2,(a-b)*1.4+.2,0.)); float li=clamp(dot(N,sunV)*.5+.5,0.,1.), back=pow(max(0.,dot(normalize(p),sunV)),4.); vec3 o=c*(sky*(.5+.4*u.y)+sun*(.36+.62*li+back*.8*(1.-d))*(.55+.5*a)); float near=smoothstep(1.,7.,length(p)); gl_FragColor=vec4(o,d*.93*smoothstep(0.,.16,u.y+(a-.5)*.12)*smoothstep(0.,.35,k)*(.35+.65*near));` + TONE });
