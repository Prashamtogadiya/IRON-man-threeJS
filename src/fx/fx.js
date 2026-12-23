import * as THREE from 'three';
import { rand, ease } from '../core/util.js';

import { NOISE } from '../world/shaders.js';
import { boomMaterial, sheet } from './sheets.js';
import { Trails, Line, laneMaterial, chaseFX } from './chase.js';
import { Debris } from './debris.js';
import { shimmer } from './haze.js';
import { PowerFX, boltMaterial, boltGeometry, zoneMaterial } from './powers.js';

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
const markMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 }, seed: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 u; uniform vec3 c; uniform float k,seed; ${NOISE} void main(){ float r=length(u), a=atan(u.y,u.x); float n=vn(u*4.+seed)*.6+vn(u*11.+seed)*.4, ray=vn(vec2(a*5.+seed,r*1.2)); float m=smoothstep(1.,.25,r+(n-.5)*.5+(ray-.5)*.55); if(m<.01) discard; float cr=1.-smoothstep(0.,.09,abs(vn(u*3.4+seed*2.)-.5)); float hot=cr*m*exp(-k*9.); gl_FragColor=vec4(c*hot*4.,m*.72*(1.-smoothstep(.65,1.,k)));` + TONE });
/** Air streaks that rush past at speed. */
function streaks() { const n = 170, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, a: { value: 0 } }, vertexShader: 'attribute float end; uniform vec3 cam,vel; uniform float a; varying float o; const float B=44.; void main(){ vec3 q=mod(position*B-cam+B*.5,B)-B*.5; float d=length(q); o=a*(1.-end)*smoothstep(3.,8.,d)*(1.-smoothstep(B*.3,B*.5,d)); gl_Position=projectionMatrix*viewMatrix*vec4(cam+q+vel*end*.045,1.); }', fragmentShader: 'varying float o; void main(){ gl_FragColor=vec4(vec3(.55,.62,.7)*o*.5,1.);' + TONE })); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; return m; }

export class FX {
  constructor(scene, physics) {
    this.scene = scene; this.scale = 1; this.physics = physics; this.debris = new Debris(scene, physics);
    this.hot = new Particles(scene, 5000, true); this.smoke = new Particles(scene, 1200, false); this.hot.floor = this.smoke.floor = (x, z) => physics.height(x, z);
    this.rings = this.pool(12, () => new THREE.RingGeometry(0.82, 1, 56)); this.balls = this.pool(16, () => new THREE.PlaneGeometry(2, 2), boomMaterial); this.balls.forEach((o) => (o.m.frustumCulled = false)); this.bolts = this.pool(16, boltGeometry, boltMaterial); this.bolts.forEach((o) => (o.m.frustumCulled = false)); this.zones = this.pool(8, () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), zoneMaterial); this.lanes = this.pool(5, () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); g.translate(0, 0, 0.5); return g; }, laneMaterial); this.trails = new Trails(scene); this.aimLine = new Line(scene); this.chain = new Line(scene); this.sunC = new THREE.Color(1, 1, 1); this.px = new PowerFX(scene); this.flashes = this.pool(16, () => new THREE.PlaneGeometry(2, 2), flashMaterial);
    this.marks = this.pool(20, () => new THREE.PlaneGeometry(2, 2), markMaterial); this.marks.forEach((o) => (o.m.renderOrder = 4)); this.streaks = streaks(); scene.add(this.streaks);
    // A fixed number of lights avoids shader recompiles in the middle of a fight.
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 45, 1.8); scene.add(l); return l; }); this.li = 0;
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, time: { value: 0 }, len: { value: 1 } },
      vertexShader: 'varying vec3 n,e; varying float z; uniform float len; void main(){ z=position.z*len; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `varying vec3 n,e; varying float z; uniform vec3 c; uniform float time; ${NOISE} void main(){ float f=abs(dot(normalize(n),normalize(e))); float n1=vn(vec2(z*1.6-time*46.,f*3.)), n2=vn(vec2(z*5.-time*85.,f*7.+3.)); float core=smoothstep(.86,.97,f+n1*.06), sheath=pow(f,3.)*(.35+1.1*n1*n2+.35*n2); float arc=smoothstep(.93,1.,1.-abs(f-.62-.3*sin(z*1.7-time*31.))); gl_FragColor=vec4(c*(sheath*1.9+arc*.8+pow(f,1.5)*.16)+vec3(1.)*core*4.,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })); this.beam.visible = false; this.beam.frustumCulled = false; scene.add(this.beam);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { k: { value: 0.5 } }, vertexShader: 'varying vec2 u; void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){gl_FragColor=vec4(0.,0.,0.,k*smoothstep(1.,.1,length(u)));}' })); scene.add(this.blob);
  }
  pool(n, geo, mat) {
    const g = geo(); return Array.from({ length: n }, () => { const m = new THREE.Mesh(g, mat ? mat() : new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.visible = false; m.renderOrder = 7; this.scene.add(m); return { m, t: 1, d: 1, r: 1, c: new THREE.Color() }; });
  }
  fire(pool, p, r, color, d) { const o = pool.reduce((a, b) => (b.t / b.d > a.t / a.d ? b : a)); o.t = 0; o.d = d; o.r = r; o.c.set(color); o.m.position.copy(p); o.m.visible = true; o.m.scale.setScalar(0.01); return o; }
  ring(p, r, color, normal = UP, d = 0.5) { const o = this.fire(this.rings, p, r, color, d); o.m.quaternion.setFromUnitVectors(Z, v.copy(normal).normalize()); }
  flash(p, r, color, d = 0.12) { const o = this.fire(this.flashes, p, r, color, d); o.c.multiplyScalar(this.flashK ?? 1); o.m.material.uniforms.seed.value = Math.random() * 6.283; }
  /** Burnt mark on whatever surface is nearest below, optionally still glowing. */
  scorch(p, r, color = 0xff6a20) { const h = this.physics.castNormal({ x: p.x, y: p.y + 0.6, z: p.z }, { x: 0, y: -1, z: 0 }, r * 0.7 + 1.6); if (!h) return; w.set(p.x, p.y + 0.6 - h.t, p.z).addScaledVector(h.n, 0.05); const o = this.fire(this.marks, w, r, color, 9); o.m.material.uniforms.seed.value = Math.random() * 9; o.m.quaternion.setFromUnitVectors(Z, v.copy(h.n)); }
  bolt(a, b, color, d = 0.45) { const o = this.fire(this.bolts, a, 1, color, d), u = o.m.material.uniforms; u.a.value.copy(a); u.b.value.copy(b); u.seed.value = Math.random() * 99; }
  /** Warning circle on the ground, full when the attack lands. */
  zone(p, r, color, d) { const o = this.fire(this.zones, p, r, color, d); o.m.position.y += 0.18; }
  boom(p, r, color, d, i) { const o = this.fire(this.balls, p, r, color, d), u = o.m.material.uniforms; u.m.value = sheet['boom' + i]; u.seed.value = Math.random() * 50; u.sun.value.copy(this.sunC); }
  hidePowers() { this.px.hide(); }
  powers(ab, p) { this.px.update(this.dt ?? 0, ab, p); }
  light(p, color, power) { const l = this.lights[this.li = (this.li + 1) % 2]; l.position.copy(p); l.color.set(color); l.intensity = power; }
  sparks(p, n, color, speed = 11, size = 0.16) {
    C.set(color); n = Math.ceil(n * this.scale);
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(rand(0.2, 1) * speed); this.hot.emit(p, v.x, v.y + speed * 0.25, v.z, C.r, C.g, C.b, rand(0.25, 0.7), size * rand(0.6, 1.5), -14); }
  }
  /** One puff of a burning thing: flame, a spark and dark smoke. */
  fireAt(p, k = 1) { this.hot.emit(p, rand(-0.5, 0.5), rand(1.4, 3.4), rand(-0.5, 0.5), 1, 0.36, 0.08, rand(0.35, 0.7), rand(0.5, 1.1) * k, 1.5); if (Math.random() < 0.5) this.smoke.emit(p, rand(-0.6, 0.6), rand(2.5, 4.5), rand(-0.6, 0.6), 0.05, 0.048, 0.045, rand(1.6, 3), rand(1, 2) * k, 1.4); if (Math.random() < 0.12) this.hot.emit(p, rand(-2, 2), rand(3, 7), rand(-2, 2), 1, 0.5, 0.15, rand(0.6, 1.2), 0.09, -3); }
  dust(p, n, color = 0x8d8578) {
    C.set(color); n = Math.ceil(n * this.scale); w.copy(p); w.y = Math.max(this.physics.height(p.x, p.z) + 0.2, p.y - 0.8); if (color === 0x8d8578 && this.dustC) C.set(this.dustC);
    for (let i = 0; i < n; i++) { const a = rand(6.283), s = rand(2, 9); this.smoke.emit(w, Math.cos(a) * s, rand(0.5, 2.5), Math.sin(a) * s, C.r, C.g, C.b, rand(0.6, 1.5), rand(0.8, 2.2), 0.5); }
  }
  explode(p, r, color = 0xff9a40) {
    this.boom(p, r * 1.5, color, 1.25 + r * 0.05, r > 6 ? 2 : r > 4 ? 0 : 1); if (r > 3) { v.randomDirection().multiplyScalar(r * 0.45).add(p); v.y += r * 0.2; this.boom(v, r * 1.05, color, 1.5, 1); } this.flash(p, r * 1.5, color, 0.16); this.scorch(p, r * 0.85); this.ring(p, r * 1.25, color, UP, 0.42); this.light(p, color, 260 * r); shimmer.add(p, r * 4.5, 'ring', 0.4 + r * 0.02); if (r > 2.4) shimmer.add(p, r * 1.3, 'heat', 2.6);
    this.sparks(p, 16 + r * 5, color, 6 + r * 2.4, 0.2 + r * 0.05); C.set(0x3b3734); const n = Math.ceil((1 + r * 0.4) * this.scale);
    if (r > 3.5) { const e = Math.ceil(r * 1.5 * this.scale); for (let i = 0; i < e; i++) { v.randomDirection().multiplyScalar(r * 0.4); w.copy(p).add(v); this.fireAt(w, r * 0.22); } } // a slower, dirtier fire is left behind when the flash is gone
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(rand(1, r * 1.3)); this.smoke.emit(p, v.x, v.y + 2, v.z, C.r, C.g, C.b, rand(0.8, 1.8), rand(0.5, 1) * r * 0.7, 1.2); }
  }
  setBeam(a, b, color, k = 1) { const m = this.beam; m.visible = true; m.position.copy(a); const l = a.distanceTo(b); m.quaternion.setFromUnitVectors(Z, v.copy(b).sub(a).normalize()); const r = 0.42 * k * rand(0.92, 1.08); m.scale.set(r, r, l); m.material.uniforms.c.value.set(color); m.material.uniforms.len.value = l; }
  /** The boss ray reuses the player's beam shader in the rift colour. */
  foeBeam(r, color) { const m = this.ray2 ??= (() => { const o = new THREE.Mesh(this.beam.geometry, this.beam.material.clone()); o.frustumCulled = false; this.scene.add(o); return o; })(); m.visible = !!r; if (!r) return; m.position.copy(r.a); const l = r.a.distanceTo(r.b); m.quaternion.setFromUnitVectors(Z, v.copy(r.b).sub(r.a).normalize()); const k = r.on < 1 ? 0.1 : 1.15 * rand(0.9, 1.1); m.scale.set(k, k, l); m.material.uniforms.c.value.set(color); m.material.uniforms.len.value = l; m.material.uniforms.time.value = this.beam.material.uniforms.time.value; }
  render(dt, player, physics, camera, height) {
    const px = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.hot.mat.uniforms.px.value = this.smoke.mat.uniforms.px.value = px; this.beam.material.uniforms.time.value += dt;
    // thruster trail
    if (player.thrust > 0.3 && !player.dead) {
      C.set(player.suit.glowHex); const boost = player.mode === 'boost';
      this.acc = (this.acc ?? 0) + dt * (boost ? 480 : 60) * this.scale;
      const N = Math.floor(this.acc); this.acc -= N;
      for (let i = 0; i < N; i++) { const j = player.suit.joints, n = i % 2 ? 'L' : 'R'; j['foot' + n].getWorldPosition(w); const k = ((i + Math.random()) / N) * dt; // spread evenly along the path
        w.addScaledVector(player.vel, -k); if (boost) { this.hot.emit(w, rand(-1, 1), rand(-1, 1), rand(-1, 1), C.r * 0.13, C.g * 0.13, C.b * 0.13, rand(0.25, 0.6), 0.62, 0); if (i % 14 === 0) this.smoke.emit(w, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.8, 0.84, 0.9, rand(0.6, 1.1), 0.5, 0); } else this.hot.emit(w, rand(-1, 1), -9, rand(-1, 1), C.r * 0.5, C.g * 0.5, C.b * 0.5, 0.25, 0.2, 0); }
    }
    this.hot.flush(dt); this.smoke.flush(dt);
    this.debris.step(Math.min(dt, 0.05)); this.debris.render(dt); this.dt = dt; for (const pool of [this.balls, this.flashes, this.marks, this.bolts, this.zones, this.lanes]) for (const o of pool) {
      if (!o.m.visible) continue; o.t += dt; const k = o.t / o.d; if (k >= 1) { o.m.visible = false; o.t = o.d = 1; continue; }
      const u = o.m.material.uniforms; u.k.value = k; u.c.value.copy(o.c); o.m.scale.setScalar(o.r * (pool === this.balls ? 0.9 + 0.2 * k : pool === this.flashes ? 0.7 + 0.5 * k : 1)); if (pool === this.flashes) o.m.quaternion.copy(camera.quaternion); if (o.lw) o.m.scale.set(o.lw[0], 1, o.lw[1]);
    }
    this.trails.render(dt, camera);
    { const u = this.streaks.material.uniforms, sp = player.vel.length(); this.streaks.visible = sp > 26; u.cam.value.copy(camera.position); u.vel.value.copy(player.vel); u.a.value = Math.min(1, Math.max(0, (sp - 26) / 40)); }
    for (const [pool, ball] of [[this.rings, 0]]) for (const o of pool) {
      if (!o.m.visible) continue; o.t += dt; const k = o.t / o.d; if (k >= 1) { o.m.visible = false; o.t = o.d = 1; continue; }
      o.m.scale.setScalar(o.r * (1 - (1 - k) ** 3) + 0.01); o.m.material.color.copy(o.c).multiplyScalar((1 - k) ** (ball ? 2 : 1.3) * (ball ? 2.2 : 2.4));
    }
    for (const l of this.lights) l.intensity *= 1 - ease(9, dt);
    // contact shadow: shows exactly where you will land
    const p = player.rpos, h = physics.cast(p, { x: 0, y: -1, z: 0 }, 120), alt = Math.max(0, h - 0.94); this.blob.visible = h < 120;
    this.blob.position.set(p.x, p.y - h + 0.03, p.z); this.blob.scale.setScalar(0.55 + Math.min(alt, 60) * 0.035); this.blob.material.uniforms.k.value = 0.55 / (1 + alt * 0.05);
  }
}
Object.assign(FX.prototype, chaseFX);
