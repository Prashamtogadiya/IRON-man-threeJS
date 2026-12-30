import { HOT } from '../config.js';
import * as THREE from 'three';
import { rand, ease } from '../core/util.js';

import { NOISE } from '../world/shaders.js';
import { boomMaterial, sheet } from './sheets.js';
import { Trails, Line, laneMaterial, chaseFX } from './chase.js';
import { Debris } from './debris.js';
import { shimmer } from './haze.js';
import { Puffs, Sparks, Plumes, air } from './smoke.js';
import { Decals } from './decals.js';
import { Blazes } from './flames.js';
import { PowerFX, ringMaterial, boltMaterial, boltGeometry, zoneMaterial } from './powers.js';

const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), w = new THREE.Vector3(), C = new THREE.Color();

/** Ring buffer of particles. Motion is solved in the vertex shader; the CPU only writes births. */
class Particles {
  constructor(scene, n, additive) {
    this.floor = () => 0; this.n = n; this.i = 0; this.lo = n; this.hi = -1;
    const g = this.geo = new THREE.BufferGeometry(), at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.p = at('position', 3); this.v = at('vel', 3); this.c = at('col', 4); this.d = at('dat', 4); // birth, life, size, gravity
    this.d.array.fill(-99);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { time: { value: 0 }, px: { value: 900 } },
      vertexShader: `attribute vec3 vel; attribute vec4 col,dat; varying float vr; uniform float time,px; varying vec4 vc; varying float vk;
        void main(){ float t=time-dat.x, k=t/dat.y; vk=k; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
          vec3 p=position+vel*(1.-exp(-2.2*t))/2.2; p.y+=.5*dat.w*t*t; p.y=max(p.y,col.a); vr=fract(dat.x*37.7)*6.283;
          vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m;
          float s=dat.z*${additive ? '(1.-k*.75)' : '(.5+k*1.5)'}; gl_PointSize=clamp(s*px/max(-m.z,.3),1.,220.); vc=vec4(col.rgb,${additive ? '(1.-k)*(1.-k)' : '.6*(1.-k)*(1.-k)*min(1.,k*10.)'}); }`,
      fragmentShader: `varying vec4 vc; varying float vk,vr; ${NOISE} void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; ${additive ? 'float a=pow(max(0.,1.-d),1.6); vec3 lit=vec3(1.);' : 'q=mat2(cos(vr),sin(vr),-sin(vr),cos(vr))*q; float n=vn(q*5.+vr*9.)*.6+vn(q*12.+vr*5.)*.4; float a=smoothstep(1.,.15,d+(n-.4)*.9)*smoothstep(vk*.8,vk*.8+.35,n+.25); vec3 lit=vec3(.6+.75*n-.5*(gl_PointCoord.y-.3));'} if(a<.01) discard;
          gl_FragColor=${additive ? 'vec4(vc.rgb*a*vc.a*2.6,1.)' : 'vec4(vc.rgb*lit,a*vc.a)'};
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Points(g, this.mat); m.frustumCulled = false; m.renderOrder = additive ? 6 : 5; scene.add(m);
  }
  emit(p, vx, vy, vz, r, g, b, life, size, grav) {
    const i = this.i; this.i = (i + 1) % this.n;
    this.p.setXYZ(i, p.x, p.y, p.z); this.v.setXYZ(i, vx, vy, vz); this.c.setXYZW(i, r, g, b, this.floor(p.x, p.z) + 0.05); this.d.setXYZW(i, this.mat.uniforms.time.value, life, size, grav);
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush(dt) {
    if (this.hi >= 0) { for (const a of [this.p, this.v, this.c, this.d]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; } this.lo = this.n; this.hi = -1; }
    this.mat.uniforms.time.value += dt;
  }
}

const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
/** Star-shaped flare that faces the camera. */
const flashMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 }, seed: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 u; uniform vec3 c; uniform float k,seed; void main(){ float r=length(u); if(r>1.) discard; float a=atan(u.y,u.x)+seed; float rays=pow(abs(sin(a*3.)*cos(a*5.+1.)),3.); float g=pow(1.-r,3.)*1.1+rays*pow(1.-r,2.)*.8; gl_FragColor=vec4((c*g*1.4+vec3(1.)*pow(1.-r,8.)*2.)*(1.-k),1.);` + TONE });
/** The pressure wave: a thin shell of squeezed air that is only seen at its edge. */
const shellMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 } }, vertexShader: 'varying vec3 n,e; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n,e; uniform vec3 c; uniform float k; void main(){ float f=1.-abs(dot(normalize(n),normalize(e))); f=pow(smoothstep(.66,.97,f),2.)*(1.-smoothstep(.97,1.,f)); gl_FragColor=vec4(mix(c,vec3(1.),.7)*f*(1.-k)*(1.-k)*.22,1.);' + TONE });
/** Air streaks that rush past at speed. */
function streaks() { const n = 170, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, a: { value: 0 } }, vertexShader: 'attribute float end; uniform vec3 cam,vel; uniform float a; varying float o; const float B=44.; void main(){ vec3 q=mod(position*B-cam+B*.5,B)-B*.5; float d=length(q); o=a*(1.-end)*smoothstep(3.,8.,d)*(1.-smoothstep(B*.3,B*.5,d)); gl_Position=projectionMatrix*viewMatrix*vec4(cam+q+vel*end*.045,1.); }', fragmentShader: 'varying float o; void main(){ gl_FragColor=vec4(vec3(.55,.62,.7)*o*.5,1.);' + TONE })); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; return m; }

export class FX {
  constructor(scene, physics) {
    this.scene = scene; this.scale = 1; this.physics = physics; this.debris = new Debris(scene, physics, this);
    this.hot = new Particles(scene, 5000, true); this.hot.floor = (x, z) => physics.height(x, z); this.puffs = new Puffs(scene); this.streak = new Sparks(scene); this.plumes = new Plumes(scene); this.flying = []; this.vents = []; this.blazes = new Blazes(scene);
    this.smoke = { emit: (p, vx, vy, vz, r, g, b, life, size, grav) => this.puffs.emit(p, vx, vy, vz, { size: size * 0.28, to: size * 1.05, life: life * 1.3, a: 0.62, color: [r, g, b], lift: grav * 0.6, floor: this.ground(p) }) };
    this.jets = []; this.waits = []; this.rings = this.pool(16, () => new THREE.CircleGeometry(1, 56), ringMaterial); this.balls = this.pool(16, () => new THREE.PlaneGeometry(2, 2), boomMaterial); this.balls.forEach((o) => (o.m.frustumCulled = false)); this.bolts = this.pool(30, boltGeometry, boltMaterial); this.bolts.forEach((o) => (o.m.frustumCulled = false)); this.zones = this.pool(8, () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), zoneMaterial); this.lanes = this.pool(5, () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); g.translate(0, 0, 0.5); return g; }, laneMaterial); this.trails = new Trails(scene); this.aimLine = new Line(scene); this.chain = new Line(scene); this.sunC = new THREE.Color(1, 1, 1); this.px = new PowerFX(scene); this.flashes = this.pool(16, () => new THREE.PlaneGeometry(2, 2), flashMaterial);
    this.shells = this.pool(8, () => new THREE.SphereGeometry(1, 40, 26), shellMaterial); this.decals = new Decals(scene); this.streaks = streaks(); scene.add(this.streaks);
    // A fixed number of lights avoids shader recompiles in the middle of a fight.
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 45, 1.8); scene.add(l); return l; }); this.li = 0;
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, time: { value: 0 }, len: { value: 1 } },
      vertexShader: 'varying vec3 n,e; varying float z; uniform float len; void main(){ z=position.z*len; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); vec3 ax=normalize(normalMatrix*vec3(0.,0.,1.)); e=normalize(-p.xyz); e=normalize(e-ax*dot(e,ax)); gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec3 n,e; varying float z; uniform vec3 c; uniform float time; ${NOISE} void main(){ float f=abs(dot(normalize(n),normalize(e))); float pl=pow(.5+.5*sin(z*.33-time*26.),14.); float n1=vn(vec2(z*.9-time*38.,f*2.5)), n2=vn(vec2(z*3.4-time*80.,f*6.+3.)), n3=vn(vec2(z*11.-time*140.,f*11.));
          float core=smoothstep(.9,.99,f+(n1-.5)*.06), inner=smoothstep(.5,.95,f), sheath=pow(f,2.4)*(.3+1.2*n1*n2+.5*n3*n2); float fil=smoothstep(.62,.95,vn(vec2(z*.7-time*20.,f*9.)))*pow(f,1.5); gl_FragColor=vec4(c*(sheath*2.+inner*1.5+fil*.9+pow(f,1.6)*.22)*(1.+pl*.6)+vec3(1.)*core*(2.8+pl*2.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })); this.beam.visible = false; this.beam.frustumCulled = false; scene.add(this.beam);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { k: { value: 0.5 } }, vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){gl_FragColor=vec4(0.,0.,0.,k*smoothstep(1.,.1,length(u)));}' })); scene.add(this.blob);
  }
  pool(n, geo, mat) {
    const g = geo(); return Array.from({ length: n }, () => { const m = new THREE.Mesh(g, mat ? mat() : new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.visible = false; m.renderOrder = 7; this.scene.add(m); return { m, t: 1, d: 1, r: 1, c: new THREE.Color() }; });
  }
  /** The ground under a point, or nothing at all when the point is under a roof or against a wall. */
  ground(p) { const y = this.physics.height(p.x, p.z); return y > p.y + 0.6 ? -1e4 : y; }
  /** Empties the air when the world changes. */
  clear() { this.puffs.clear(); this.streak.clear(); this.decals.clear(); this.blazes.clear(); this.flying.length = this.vents.length = this.jets.length = this.waits.length = 0; shimmer.clear(); for (const o of [...this.balls, ...this.flashes, ...this.shells, ...this.bolts, ...this.rings]) { o.m.visible = false; o.t = o.d = 1; } }
  fire(pool, p, r, color, d) { const o = pool.reduce((a, b) => (b.t / b.d > a.t / a.d ? b : a)); o.t = 0; o.d = d; o.r = r; o.c.set(color); o.m.position.copy(p); o.m.visible = true; o.m.scale.setScalar(0.01); return o; }
  /** Do something a moment later, on the game's own clock. */
  after(t, fn) { this.waits.push({ t, fn }); }
  ring(p, r, color, normal = UP, d = 0.5) { const o = this.fire(this.rings, p, r, color, d); o.m.material.uniforms.seed.value = Math.random(); o.m.quaternion.setFromUnitVectors(Z, v.copy(normal).normalize()); }
  flash(p, r, color, d = 0.12) { const o = this.fire(this.flashes, p, r, color, d); o.c.multiplyScalar(this.flashK ?? 1); o.m.material.uniforms.seed.value = Math.random() * 6.283; }
  /** Burnt mark on whatever surface is nearest below, optionally still glowing. */
  scorch(p, r, color = 0xff6a20) { const h = this.physics.castNormal({ x: p.x, y: p.y + 0.6, z: p.z }, { x: 0, y: -1, z: 0 }, r * 0.7 + 1.6); if (!h) return; w.set(p.x, p.y + 0.6 - h.t, p.z).addScaledVector(h.n, 0.05); this.decals.add(w, h.n.x, h.n.y, h.n.z, r, C.set(color), 26); }
  /** A hit on something alive: chips of hide and glowing droplets fly off the far side of the blow. d: the way the blow went. */
  wound(p, d, color, k) { C.set(color); const f = this.ground(p); for (let i = 0, n = Math.ceil((3 + 9 * k) * this.scale); i < n; i++) { v.randomDirection().multiplyScalar(rand(2, 6)).addScaledVector(d, -rand(1, 6)); v.y += rand(1, 4); const g = i % 3 === 0 ? 0.9 : 0.12; this.streak.emit(p, v.x, v.y, v.z, C.r * g, C.g * g, C.b * g, rand(0.4, 0.9), rand(0.02, 0.05), -17, f); } if (k > 0.4) this.puffs.emit(p, -d.x * 1.5, 0.8, -d.z * 1.5, { size: 0.15, to: 0.6 + k * 0.7, life: rand(0.5, 0.9), a: 0.4, color: [C.r * 0.25 + 0.05, C.g * 0.25 + 0.05, C.b * 0.25 + 0.05], lift: -1, floor: f }); }
  /** Cracks that run outward over the ground. */
  black = new THREE.Color(0);
  crack(p, r) { const h = this.physics.castNormal({ x: p.x, y: p.y + 0.6, z: p.z }, { x: 0, y: -1, z: 0 }, 3); if (!h) return; w.set(p.x, p.y + 0.6 - h.t, p.z).addScaledVector(h.n, 0.04); this.decals.add(w, h.n.x, h.n.y, h.n.z, r, C.set(0x000000), 90, this.world?.id === 'cryon' ? 3 : 2); }
  /** Broken masonry runs down a wall in a curtain of dust. n: which way the wall faces, r: size of the hole. */
  fall(p, n, r) { const c = C.set(0xa39c8f), y0 = this.ground(p), cr = c.r, cg = c.g, cb = c.b; for (let i = 0, k = Math.ceil((5 + r * 2.4) * this.scale); i < k; i++) { const s = (Math.random() - 0.5) * r * 0.9, d = Math.random(); w.set(p.x - n.z * s + n.x * 0.5, p.y - d * Math.min(10, p.y - y0) * 0.35, p.z + n.x * s + n.z * 0.5); const g = rand(0.75, 1.05); this.puffs.emit(w, n.x * rand(0.6, 3.4) + rand(-0.7, 0.7), -rand(0.5, 5), n.z * rand(0.6, 3.4) + rand(-0.7, 0.7), { size: 0.35 + r * 0.06, to: rand(0.35, 0.7) * r + 0.6, life: rand(2.2, 4.8), a: 0.5, color: [cr * g, cg * g, cb * g], lift: -0.7, floor: y0 }); } }
  /** A heavy piece knocks on the ground. */
  knock(p, k) { if (k > 0.35) this.g?.sound.play('stone', this.g.near(p, 60) * k * 0.6, p); }
  /** Where a shot or the beam touched a wall: a small burn, or a molten patch that cools down. dir: the way the shot was going. */
  burn(p, dir, color, size, melt = 0) { w.copy(p).addScaledVector(dir, -0.5); const h = this.physics.castNormal(w, dir, 1.6); if (!h) return; const n = h.n; w.addScaledVector(dir, h.t).addScaledVector(n, 0.03); this.decals.add(w, n.x, n.y, n.z, melt ? size : 0.3 + size * 1.6, C.set(color), melt ? 7 : 5, melt); return n; }
  bolt(a, b, color, d = 0.45) { const o = this.fire(this.bolts, a, 1, color, d), u = o.m.material.uniforms; u.a.value.copy(a); u.b.value.copy(b); u.seed.value = Math.random() * 99; }
  /** Warning circle on the ground, full when the attack lands. */
  zone(p, r, color, d) { const o = this.fire(this.zones, p, r, color, d); o.m.position.y += 0.18; }
  boom(p, r, color, d, i, wait = 0) { const o = this.fire(this.balls, p, r, color, d); o.t = -wait; const u = o.m.material.uniforms; u.m.value = sheet['boom' + i]; u.seed.value = Math.random() * 50; u.sun.value.copy(this.sunC); u.floor_.value = this.ground(p); }
  hidePowers() { this.px.hide(); }
  powers(ab, p) { this.px.update(this.dt ?? 0, ab, p); }
  light(p, color, power) { const l = this.lights[this.li = (this.li + 1) % 2]; l.position.copy(p); l.color.set(color); l.intensity = power; }
  sparks(p, n, color, speed = 11, size = 0.16) {
    C.set(color); n = Math.ceil(n * this.scale); const f = this.ground(p), w = size * 0.2;
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(rand(0.25, 1.25) * speed); this.streak.emit(p, v.x, v.y + speed * 0.25, v.z, C.r, C.g, C.b, rand(0.25, 0.8), w * rand(0.5, 1.4), -16, f); }
  }
  /** One puff of a burning thing: flame, a spark and dark smoke. */
  fireAt(p, k = 1) { this.blazes.at(p, 0.3 + 0.62 * k); if (Math.random() < 0.35) this.hot.emit(p, rand(-0.8, 0.8), rand(2.4, 5), rand(-0.8, 0.8), 1, 0.4, 0.1, rand(0.4, 1), rand(0.05, 0.12), 0.6); if (Math.random() < 0.3) this.puffs.emit(p, rand(-0.6, 0.6), rand(1.5, 2.6), rand(-0.6, 0.6), { size: 0.3 * k, to: rand(1.3, 2.2) * k, life: rand(2.2, 3.8), a: 0.6, color: [0.13, 0.125, 0.12], hot: 0.8, lift: 1.7 }); if (Math.random() < 0.16) this.streak.emit(p, rand(-2, 2), rand(3, 7), rand(-2, 2), 1, 0.5, 0.15, rand(0.6, 1.2), 0.02, -3, -1e4); }
  dust(p, n, color = 0x8d8578) {
    C.set(color); n = Math.ceil(n * this.scale); w.copy(p); w.y = Math.max(this.physics.height(p.x, p.z) + 0.2, p.y - 0.8); if (color === 0x8d8578 && this.dustC) C.set(this.dustC);
    n = Math.ceil(n * 0.7); const fl = this.ground(p); for (let i = 0; i < n; i++) { const a = rand(6.283), s = rand(2, 9), k = rand(0.8, 1.1); this.puffs.emit(w, Math.cos(a) * s, rand(0.3, 1.9), Math.sin(a) * s, { size: rand(0.2, 0.4), to: rand(0.9, 2.1), life: rand(1, 2.4), a: 0.5, color: [C.r * k, C.g * k, C.b * k], lift: 0.25, floor: fl }); }
  }
  /** A blast in the order the eye sees it: white flash, pressure wave, rolling fire, burning pieces on smoke trails, dust off the ground, and dark smoke that stays. n: which way the wall it hit is facing. */
  explode(p, r, color = 0xff9a40, n = null) {
    const S = this.scale, big = r > 8, floor = this.ground(p), low = p.y - floor < r * 0.9, warm = C.set(color).r > C.b, up = n ?? UP;
    this.boom(p, r * 1.5, color, 1.25 + r * 0.05, r > 6 ? 2 : r > 4 ? 0 : 1); if (r > 3) for (let i = 0; i < (big ? 3 : 1); i++) { v.randomDirection().multiplyScalar(r * 0.5).addScaledVector(up, r * 0.18).add(p); this.boom(v, r * rand(0.8, 1.1), color, 1.4 + r * 0.04, i % 2 ? 0 : 1, 0.04 + i * 0.07); }
    this.flash(p, r * 1.7, color, 0.15); if (r > 2.4) { const o = this.fire(this.shells, p, r * (big ? 3.2 : 2.5), color, 0.26 + r * 0.012); o.c.copy(C.set(color)); } this.scorch(p, r * 0.9); this.light(p, color, 300 * r); shimmer.add(p, r * 4.5, 'ring', 0.4 + r * 0.02); if (r > 2.4) shimmer.add(p, r * 1.3, 'heat', 2.6);
    if (this.lastBig === undefined || r * 2 > air.flash.value.w * 0.5) { air.flash.value.set(p.x, p.y, p.z, r * 1.7); air.flashC.value.set(color); }
    C.set(color); const cr = C.r, cg = C.g, cb = C.b; this.sparks(p, 16 + r * 6, color, 9 + r * 2.6, 0.13 + r * 0.02);
    for (let i = 0, k = Math.ceil((4 + r * 1.5) * S); i < k; i++) { v.randomDirection().multiplyScalar(rand(0.5, 1) * r * 1.9).addScaledVector(up, r * 0.7); const g = rand(0.16, 0.34); this.puffs.emit(p, v.x, v.y, v.z, { size: r * 0.16, to: r * rand(0.42, 0.72), life: rand(1.5, 2.3) + r * 0.16, a: 0.72, color: warm ? [g, g * 0.96, g * 0.92] : [g + cr * 0.12, g + cg * 0.12, g + cb * 0.12], hot: warm ? rand(0.6, 1) : 0, lift: 1.1, floor }); }
    if (low && r > 2) { const c = this.dustC ? C.set(this.dustC) : C.set(0x8d8578), k = Math.ceil((5 + r * 1.3) * S); w.set(p.x, floor + 0.4, p.z); for (let i = 0; i < k; i++) { const a = rand(6.283), s = r * rand(1.4, 3); this.puffs.emit(w, Math.cos(a) * s, rand(0.2, 1.4), Math.sin(a) * s, { size: r * 0.1, to: r * rand(0.28, 0.5), life: rand(1.3, 2.6), a: 0.42, color: [c.r, c.g, c.b], lift: 0.25, floor }); } }
    for (let i = 0, k = Math.round((big ? 9 : r > 4 ? 4 : r > 2.4 ? 2 : 0) * S); i < k && this.flying.length < 46; i++) { v.randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.25; v.addScaledVector(up, 0.5).normalize().multiplyScalar(rand(9, 15) + r * 1.2); this.flying.push({ p: p.clone(), l: p.clone(), v: v.clone(), t: 0, d: rand(0.6, 1.3) + r * 0.03, s: rand(0.7, 1.2) * (0.7 + r * 0.05), warm, c: [cr, cg, cb], floor }); }
    if (r > 4) this.vents.push({ p: p.clone(), t: 0, d: big ? 3.4 : 1.3, r, n: 0, floor });
  }
  /** Dust thrown outward along the ground in a ring, as far as R metres. */
  wave(p, R, color) { const c = color ? C.set(color) : this.dustC ? C.set(this.dustC) : C.set(0x8d8578), cr = c.r, cg = c.g, cb = c.b, n = Math.ceil((16 + R * 1.5) * this.scale), floor = this.ground(p); for (let i = 0; i < n; i++) { const a = ((i + Math.random()) / n) * 6.283, s = R * rand(1.1, 1.9); w.set(p.x + Math.cos(a) * 0.8, p.y + 0.25, p.z + Math.sin(a) * 0.8); this.puffs.emit(w, Math.cos(a) * s, rand(0.1, 0.9), Math.sin(a) * s, { size: 0.35, to: R * rand(0.11, 0.2) + 0.5, life: rand(1, 2.1), a: 0.62, color: [cr, cg, cb], lift: 0.3, stretch: 0.8, floor }); } }
  /** Light leaving a hand: a flare, a small wave across the line of fire, and a few sparks forward. big: the loaded shot. */
  muzzle(p, dir, color, big, fp) { this.flash(p, fp ? 0.2 : big ? 0.75 : 0.42, color, big ? 0.13 : 0.08); if (!fp) this.ring(w.copy(p).addScaledVector(dir, 0.3), big ? 1.1 : 0.34, color, dir, big ? 0.24 : 0.13); C.set(color); for (let i = 0, n = Math.ceil((big ? 12 : 3) * this.scale); i < n; i++) { v.randomDirection().multiplyScalar(big ? 6 : 3).addScaledVector(dir, rand(10, 26)); this.streak.emit(p, v.x, v.y, v.z, C.r, C.g, C.b, rand(0.08, 0.2), 0.012, 0, -1e4); } this.light(w.copy(p).addScaledVector(dir, 2), color === HOT ? 0xffe0b8 : color, color === HOT ? (big ? 34 : 8) : big ? 90 : 26); if (big) shimmer.add(p, 2.6, 'ring', 0.22); }
  /** Where the beam meets a wall: droplets of melted metal, smoke, and a glowing patch that follows the beam. */
  melt(p, dir, color, k) { const n = this.burn(p, dir, color, k, 1); if (!n) return; for (let i = 0, m = Math.ceil(5 * this.scale); i < m; i++) { v.randomDirection().multiplyScalar(rand(2, 6)); if (v.dot(n) < 0) v.addScaledVector(n, -2 * v.dot(n)); v.addScaledVector(n, 3); this.streak.emit(p, v.x, v.y, v.z, 1, 0.52, 0.14, rand(0.4, 1), 0.026, -17, this.ground(p)); } if (Math.random() < 0.7) { v.copy(n).multiplyScalar(1.4); this.puffs.emit(p, v.x, v.y + 0.8, v.z, { size: 0.16, to: rand(0.7, 1.3), life: rand(0.9, 1.7), a: 0.45, color: [0.3, 0.29, 0.28], hot: 0.8, lift: 1.3 }); } }
  /** The rack is clear and the motor lights: a stab of flame, a kick of smoke backwards. */
  ignite(p, dir, size, eye) { this.flash(p, 0.5 + size * 0.42, 0xffc088, 0.1); this.light(p, 0xffa050, 60 * size); this.sparks(p, 5 + size * 3, 0xffb060, 7, 0.09); const n = Math.ceil((2 + size * 2.4) * this.scale); for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(1.6).addScaledVector(dir, -rand(3, 8)); this.puffs.emit(p, v.x, v.y, v.z, { size: 0.1 * size ** 0.5, to: rand(0.6, 1.1) * size ** 0.55, life: rand(0.8, 1.5), a: 0.6, color: [0.6, 0.6, 0.59], hot: 0.6, lift: 0.4 }); } }
  /** Burning pieces in flight, and what keeps burning where a big blast was. */
  aftermath(dt) {
    const S = this.scale; this.flying = this.flying.filter((o) => { o.t += dt; o.v.y -= 15 * dt; o.v.multiplyScalar(1 - 0.5 * dt); o.p.addScaledVector(o.v, dt); const k = 1 - o.t / o.d; if (k <= 0 || o.p.y < o.floor + 0.1) return false; const l = v.copy(o.p).sub(o.l).length(), gap = 0.55; if (l > gap) { v.multiplyScalar(1 / l); const g = o.warm ? 0.3 : 0.4; this.puffs.emit(o.p, v.x * 1.5, v.y * 1.5, v.z * 1.5, { size: 0.12 * o.s, to: (0.32 + 0.4 * k) * o.s, life: 0.7 + 0.9 * k, a: 0.62 * (0.4 + 0.6 * k), color: [g, g * 0.97, g * 0.94], hot: o.warm ? k : 0, stretch: l * 0.62, lift: 0.5, floor: o.floor }); o.l.copy(o.p); } if (Math.random() < 0.7 * S) this.streak.emit(o.p, o.v.x * 0.55 + rand(-2, 2), o.v.y * 0.55 + rand(-2, 2), o.v.z * 0.55 + rand(-2, 2), o.c[0], o.c[1], o.c[2], rand(0.15, 0.45), 0.028 * o.s, -9, o.floor); return true; });
    this.vents = this.vents.filter((o) => { o.t += dt; const k = 1 - o.t / o.d; if (k <= 0) return false; if ((o.n -= dt) <= 0) { o.n = 0.11 / S; const a = rand(6.283), s = rand(o.r * 0.35), g = rand(0.1, 0.2); w.set(o.p.x + Math.cos(a) * s, Math.max(o.floor + 0.3, o.p.y - o.r * 0.15), o.p.z + Math.sin(a) * s); this.puffs.emit(w, rand(-0.8, 0.8), rand(1.5, 3.5), rand(-0.8, 0.8), { size: o.r * 0.12, to: o.r * rand(0.34, 0.6), life: rand(2, 3.6), a: 0.62 * Math.min(1, k * 2), color: [g, g * 0.97, g * 0.93], hot: 0.75 * k, lift: 2.1, floor: o.floor }); if (Math.random() < 0.6) this.fireAt(w, o.r * 0.13 * k + 0.2); } return true; });
  }
  setBeam(a, b, color, k = 1) { const m = this.beam; m.visible = true; m.position.copy(a); const l = a.distanceTo(b); m.quaternion.setFromUnitVectors(Z, v.copy(b).sub(a).normalize()); const r = 0.42 * k * rand(0.92, 1.08); m.scale.set(r, r, l); m.material.uniforms.c.value.set(color); m.material.uniforms.len.value = l; }
  /** The boss ray reuses the player's beam shader in the rift colour. */
  foeBeam(r, color) { const m = this.ray2 ??= (() => { const o = new THREE.Mesh(this.beam.geometry, this.beam.material.clone()); o.frustumCulled = false; this.scene.add(o); return o; })(); m.visible = !!r; if (!r) return; m.position.copy(r.a); const l = r.a.distanceTo(r.b); m.quaternion.setFromUnitVectors(Z, v.copy(r.b).sub(r.a).normalize()); const k = r.on < 1 ? 0.1 : 1.15 * rand(0.9, 1.1); m.scale.set(k, k, l); m.material.uniforms.c.value.set(color); m.material.uniforms.len.value = l; m.material.uniforms.time.value = this.beam.material.uniforms.time.value; }
  render(dt, player, physics, camera, height) {
    const px = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.hot.mat.uniforms.px.value = px; this.beam.material.uniforms.time.value += dt;
    // thruster trail
    if (player.thrust > 0.3 && !player.dead) {
      C.set(player.suit.glowHex); const boost = player.mode === 'boost';
      this.acc = (this.acc ?? 0) + dt * (boost ? 480 : 60) * this.scale;
      const N = Math.floor(this.acc); this.acc -= N;
      for (let i = 0; i < N; i++) { const j = player.suit.joints, n = i % 2 ? 'L' : 'R'; j['foot' + n].getWorldPosition(w); const k = ((i + Math.random()) / N) * dt; // spread evenly along the path
        w.addScaledVector(player.vel, -k); if (boost) { this.hot.emit(w, rand(-1, 1), rand(-1, 1), rand(-1, 1), C.r * 0.13, C.g * 0.13, C.b * 0.13, rand(0.25, 0.6), 0.62, 0); if (i % 14 === 0) this.smoke.emit(w, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.8, 0.84, 0.9, rand(0.6, 1.1), 0.5, 0); } else this.hot.emit(w, rand(-1, 1), -9, rand(-1, 1), C.r * 0.5, C.g * 0.5, C.b * 0.5, 0.25, 0.2, 0); }
    }
    if (dt > 0) { for (const o of this.waits) if ((o.t -= dt) <= 0) o.fn(); this.waits = this.waits.filter((o) => o.t > 0); this.aftermath(dt); } air.time.value += dt; air.flash.value.w *= Math.exp(-7 * dt); const W = this.world; if (W) { camera.updateMatrixWorld(); air.sunV.value.copy(W.sunDir).transformDirection(camera.matrixWorldInverse); air.sun.value.copy(this.sunC).multiplyScalar(1.12); air.sky.value.copy(W.hemi.color).multiplyScalar(Math.min(0.62, 0.2 * W.hemi.intensity)); }
    this.blazes.render(dt); this.hot.flush(dt); this.puffs.flush(); this.streak.flush(); this.decals.flush();
    this.debris.step(Math.min(dt, 0.05), player); this.debris.render(dt); this.dt = dt; for (const pool of [this.balls, this.flashes, this.shells, this.bolts, this.zones, this.lanes]) for (const o of pool) {
      if (!o.m.visible) continue; o.t += dt; const k = Math.max(0, o.t / o.d); if (k >= 1) { o.m.visible = false; o.t = o.d = 1; continue; }
      const u = o.m.material.uniforms; u.k.value = k; u.c.value.copy(o.c); o.m.scale.setScalar(o.r * (pool === this.balls ? (o.t < 0 ? 0.001 : 0.9 + 0.2 * k) : pool === this.shells ? 0.12 + 0.88 * (1 - (1 - k) ** 3) : pool === this.flashes ? 0.7 + 0.5 * k : 1)); if (pool === this.flashes) o.m.quaternion.copy(camera.quaternion); if (o.lw) o.m.scale.set(o.lw[0], 1, o.lw[1]);
    }
    this.trails.render(dt, camera);
    { const u = this.streaks.material.uniforms, sp = player.vel.length(); this.streaks.visible = sp > 26; u.cam.value.copy(camera.position); u.vel.value.copy(player.vel); u.a.value = Math.min(1, Math.max(0, (sp - 26) / 40)); }
    for (const o of this.rings) {
      if (!o.m.visible) continue; o.t += dt; const k = o.t / o.d; if (k >= 1) { o.m.visible = false; o.t = o.d = 1; continue; }
      o.m.scale.setScalar(o.r * (1 - (1 - k) ** 3) + 0.01); const u = o.m.material.uniforms; u.k.value = k; u.c.value.copy(o.c);
    }
    for (const l of this.lights) l.intensity *= 1 - ease(9, dt);
    // contact shadow: shows exactly where you will land
    const p = player.rpos, h = physics.cast(p, { x: 0, y: -1, z: 0 }, 120), alt = Math.max(0, h - 0.94); this.blob.visible = h < 120;
    this.blob.position.set(p.x, p.y - h + 0.03, p.z); this.blob.scale.setScalar(0.55 + Math.min(alt, 60) * 0.035); this.blob.material.uniforms.k.value = 0.55 / (1 + alt * 0.05);
  }
}
Object.assign(FX.prototype, chaseFX);
