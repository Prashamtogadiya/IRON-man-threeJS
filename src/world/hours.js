import * as THREE from 'three';
import { clamp, lerp, rand } from '../core/util.js';
import { CITY } from '../config.js';
import { FarBake, far } from './sunshadow.js';
import { mood } from './mood.js';
// Time of day and weather. The home city runs through a whole day; every world has its own kind of storm.
const C = new THREE.Color(), D = new THREE.Color(), V = new THREE.Vector3(), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, RAD = Math.PI / 180;
const col = (h) => new THREE.Color(h), NIGHT = { sky: col(0x5a6fa8), ground: col(0x2c2f3a), hemi: 1.7, fog: col(0x0d1422), moon: col(0xa9c2ff), glow: col(0xffd0a0) }, DUSK = { sky: col(0x98a0cc), ground: col(0x7a6860), hemi: 1.35, fog: col(0xc79a86), sun: col(0xff8240) };
export const HOURS = { day: 13.2, late: 15.6, sunset: 18.35, night: 23, dawn: 6.9 };
/** What a storm looks like in each world: fog colour, how much light it takes, rain, lightning colour. */
const STORM = { prime: { fog: 0x7d8890, dim: 0.86, rain: 0xc6d2dc, bolt: 0xcfe0ff, name: 'Thunderstorm' }, neon: { fog: 0x241a3c, dim: 0.4, rain: 0xa9b8ff, bolt: 0xc79bff, name: 'Thunderstorm' }, cinder: { fog: 0x5a2415, dim: 0.65, bolt: 0xffa060, name: 'Ash storm' }, cryon: { fog: 0xd5e0e8, dim: 0.6, name: 'Blizzard' }, dune: { fog: 0xc08a58, dim: 0.72, name: 'Sandstorm' }, xanthe: { fog: 0x3a2468, dim: 0.35, bolt: 0x7fffe6, name: 'Veil storm' } };

/** Sky of the home city: three photographed skies, bent so their sun sits where ours does, over a night full of stars. */
export function hourSky(photo, low) {
  const u = (t) => ({ value: t });
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { mA: u(photo.day), mB: u(photo.dusk), mO: u(photo.storm), sunD: u(new THREE.Vector3(0, 1, 0)), moonD: u(new THREE.Vector3(0, 1, 0)), sunC: u(new THREE.Color()), fogC: u(new THREE.Color()), kDay: u(1), kDusk: u(0), kNight: u(0), kStorm: u(0), pA: u(1), pB: u(1), uoA: u(0), uoB: u(0), flash: u(0), time: u(0) },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D mA,mB,mO; uniform vec3 sunD,moonD,sunC,fogC; uniform float kDay,kDusk,kNight,kStorm,pA,pB,uoA,uoB,flash,time;
      float h31(vec3 p){ p=fract(p*vec3(.1031,.11369,.13787)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
      float v3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      vec3 stars(vec3 v,float n,float cut){ vec3 g=v*n, i=floor(g), f=fract(g)-.5; float r=h31(i); if(r<cut) return vec3(0.); vec3 o=(vec3(h31(i+7.),h31(i+13.),h31(i+29.))-.5)*.6; float s=smoothstep(.13,.0,length(f-o)), m=(r-cut)/(1.-cut); return mix(vec3(.65,.78,1.),vec3(1.,.82,.62),h31(i+3.))*s*(.3+2.4*m*m*m)*(.7+.3*sin(time*2.+r*900.)); }
      vec3 pan(sampler2D m,float a,float e,float uo,float p){ return texture2D(m,vec2(a+uo,1.-(1.-pow(e,p))*.5)).rgb; }
      void main(){ vec3 v=normalize(d); float y=v.y, e=asin(clamp(max(y,.004),0.,1.))/1.5707963, a=atan(v.z,v.x)/6.2831853, s=max(dot(v,sunD),0.); vec3 c=vec3(0.);
        if(kDay>.003){ vec3 t=pan(mA,a,e,uoA,pA); float m=max(t.r,max(t.g,t.b)); t=mix(vec3(dot(t,vec3(.25,.6,.15))),t,.86)*1.06; float bl=clamp((t.b-t.r)/(t.b+.04)*1.25-.2,0.,1.); t=mix(t,vec3(.36,.66,1.12)*(.06+dot(t,vec3(.3,.5,.2))*1.25),bl*.75); c+=t*.95/(1.07-.86*m*m)*kDay; }
        if(kDusk>.003){ vec3 t=pan(mB,a,e,uoB,pB); float m=max(t.r,max(t.g,t.b)); c+=t*vec3(1.,.86,.76)*.9/(1.07-.8*m*m)*kDusk; }
        c+=sunC*pow(s,1400.)*5.*(kDay+kDusk)*step(0.,y);
        if(kNight>.003){ vec3 n=mix(vec3(.018,.026,.055),vec3(.004,.007,.02),smoothstep(0.,.6,y)); n+=vec3(.05,.032,.02)*exp(-max(y,0.)*9.);
          float clo=0.; if(y>.01){ vec2 q=v.xz/(y+.14)*1.1+time*.004; clo=v3(vec3(q,3.))*.55+v3(vec3(q*2.3,8.))*.28${low ? '+.08' : '+v3(vec3(q*4.9,2.))*.13+v3(vec3(q*10.,5.))*.07'}; clo=smoothstep(.5,.82,clo)*smoothstep(.01,.2,y); }
          n+=(stars(v,115.,.984)+stars(v,210.,.988)*.55)*smoothstep(.0,.25,y)*(1.-clo);
          float md=dot(v,moonD), R=.03, q2=R*R-(1.-md*md); float halo=pow(max(md,0.),900.)*.35+pow(max(md,0.),40.)*.05; n+=vec3(.6,.72,1.)*halo*(1.+clo*2.);
          if(md>0.&&q2>0.){ vec3 nr=(v*(md-sqrt(q2))-moonD)/R; float cr=v3(nr*2.6+4.)*.6+v3(nr*6.5)*.4; float lit=smoothstep(-.1,.5,dot(nr,normalize(vec3(moonD.z,.35,-moonD.x)-moonD*.7))); n=mix(n,vec3(1.05,1.05,1.)*(.35+.9*smoothstep(.3,.65,cr))*lit*1.5+.01,(1.-clo*.8)); }
          n=mix(n,vec3(.035,.045,.075)*(1.+pow(max(md,0.),6.)*2.5),clo*.7); c+=n*kNight; }
        if(kStorm>.003){ vec3 t=pan(mO,a+time*.0004,e,.1,.8); float g=dot(t,vec3(.33)); vec3 o=mix(vec3(g),t,.35)*vec3(.6,.66,.74)*mix(.62,.045,kNight); float fl=v3(vec3(v.xz/(max(y,0.)+.3)*2.,floor(time*3.)))*flash; o+=vec3(.7,.8,1.)*fl*fl*g*2.6; c=mix(c,o,kStorm); }
        c=mix(fogC,c,smoothstep(-.005,.075+kStorm*.27,y)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
/** Rain: thin streaks that wrap around the camera and lean with the wind. */
function rainMesh(n, color) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => Math.random()), 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3(1, -19, 0.6) }, off: { value: new THREE.Vector3() }, c: { value: col(color) }, k: { value: 0 }, lit: { value: 1 } },
    vertexShader: `attribute vec4 iP; uniform vec3 cam,vel,off; varying float a; varying float e; const float B=36.;
      void main(){ vec3 q=mod(iP.xyz*B+off*(.85+.3*iP.w)-cam+B*.5,B)-B*.5; vec3 w=cam+q, dv=normalize(vel), s=normalize(cross(dv,normalize(q+vec3(.001)))); float l=length(q); w+=dv*position.y*(.5+.5*iP.w)+s*position.x*max(.0035,l*.00055); a=smoothstep(.6,2.5,l)*(1.-smoothstep(B*.3,B*.5,l)); e=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform vec3 c; uniform float k,lit; varying float a; varying float e; void main(){ gl_FragColor=vec4(c*lit,a*k*.42*sin(e*3.1416));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = 60; m.visible = false; return m;
}
/** Blends the noon, dusk and night reflections into one cube, a blur level at a time. */
export const blendMaterial = () => new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, n: { value: null }, w: { value: new THREE.Vector4(1, 0, 0, 0) }, lod: { value: 0 } }, vertexShader: THREE.ShaderChunk.cube_vert,
  fragmentShader: 'varying vec3 vWorldDirection; uniform samplerCube a,b,n; uniform vec4 w; uniform float lod; void main(){ vec3 v=normalize(vWorldDirection), c=textureLod(a,v,lod).rgb*w.x+textureLod(b,v,lod).rgb*w.y+textureLod(n,v,lod).rgb*w.z; c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*vec3(.92,.98,1.06),w.w); gl_FragColor=vec4(c,1.); }' });

export class Hours {
  constructor(world) {
    const { def, id, detail } = world; this.w = world; this.cycle = id === 'prime'; this.S = STORM[id]; this.storm = 0; this.to = 0; this.next = 150 + rand(120); this.left = 0; this.flash = 0; this.boltT = 6; this.wet = def.wet ?? 0; this.sunT = 9; this.envT = 0; this.flare = new THREE.Color(def.sky.sun); this.rays = def.rays ?? 0; this.k = { e: 45, day: 1, dusk: 0, night: 0 };
    this.fog = col(def.fog[0]); this.sfog = col(this.S.fog); if (this.S.rain) { this.rain = rainMesh(detail ? 7000 : 2200, this.S.rain); world.group.add(this.rain); } this.base = world.weather?.geometry.attributes.position.count ?? 0;
  }
  get opt() { return this.w.q.opt ?? {}; }
  /** Called once the city stands: photographs it at noon, dusk and night, so reflections can follow the light. */
  start(hour) {
    this.hour = hour ?? HOURS.late; if (!this.cycle) { this.apply(0, true); return; }
    this.envs = [['day', 13], ['sunset', 18.35], ['night', 23]].map(([, h]) => { this.hour = h; this.apply(0, true); const e = this.w.capture(); for (const p of this.w.places) p.snap?.(); return e; });
    this.hour = hour ?? HOURS.late; this.lod = 0; if (!this.w.q.renderer.isWebGPURenderer) {
      const e = this.envs[0], T = this.mix = new THREE.WebGLCubeRenderTarget(e.width, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false }); for (const m of e.texture.mipmaps) T.texture.mipmaps.push({ width: m.width, height: m.height }); T.texture.name = 'PMREM'; T.texture.isPMREMTexture = true;
      this.box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), blendMaterial()); this.box.frustumCulled = false; this.eye = new THREE.CubeCamera(0.1, 10, T); this.apply(0, true); this.blend(true); this.w.scene.environment = T.texture;
    } else { this.apply(0, true); this.blend(true); }
  }
  blend(all = false) {
    const R = this.w.q.renderer, k = this.k, d = 1 - this.storm * 0.5; if (!this.mix) { const i = k.night > 0.5 ? 2 : k.dusk > 0.5 ? 1 : 0; this.w.scene.environment = this.envs[i].texture; this.w.scene.environmentIntensity = this.w.def.env * d; return; }
    const u = this.box.material.uniforms, T = this.mix, n = T.texture.mipmaps.length, tm = R.toneMapping, au = R.shadowMap.autoUpdate; this.envs.forEach((e, i) => (u['abn'[i]].value = e.texture)); u.w.value.set(k.day * d, k.dusk * d, k.night, this.storm * 0.75); R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false;
    for (let i = 0; i < (all ? n : 1); i++) { const l = this.lod++ % n, s = T.width >> l; u.lod.value = l; this.eye.activeMipmapLevel = l; T.viewport.set(0, 0, s, s); this.eye.update(R, this.box); } T.viewport.set(0, 0, T.width, T.height); R.toneMapping = tm; R.shadowMap.autoUpdate = au;
  }
  /** Start or stop bad weather by hand. */
  set(k, secs = 120) { this.to = k; this.left = secs; }
  step(dt) {
    const o = this.opt; if (this.cycle && dt) { const h = HOURS[o.hour]; if (h) this.hour = h; else this.hour = (this.hour + dt * (this.hour > 19.5 || this.hour < 5.5 ? 1 / 32 : 1 / 60)) % 24; }
    if (o.sky === 'clear') this.to = 0; else if (o.sky === 'storm') this.to = 1; else if (o.sky === 'rain') this.to = 0.45; else if (dt) { if (this.left > 0) { if ((this.left -= dt) <= 0) { this.to = 0; this.next = 200 + rand(200); } } else if ((this.next -= dt) <= 0) { this.set(Math.random() < 0.55 ? 1 : 0.45, 90 + rand(70)); if (this.to === 1) this.w.game?.hud.toast(`${this.S.name} moving in`); } }
    this.storm += clamp(this.to - this.storm, -dt / 16, dt / 14); const bw = this.w.def.wet ?? 0; if (this.S.rain) this.wet += clamp(Math.max(bw, Math.min(1, this.storm * 1.9)) - this.wet, -dt / 70, dt / 22);
  }
  apply(dt, now = false) {
    const { w } = this, { def, sun, hemi, scene } = w, s = this.storm, X = this.S, U = w.sky.material.uniforms, k = this.k; let light, lum = 1; this.flash = Math.max(0, this.flash - dt * 3.2) * (Math.random() < 0.12 ? 0.35 : 1);
    if (this.cycle) {
      const h = this.hour, t = (h - 6) / 13, e = t > 0 && t < 1 ? Math.sin(Math.PI * t) * 58 : -14 * Math.min(1, Math.min(Math.abs(h - 6), Math.abs(h - 19), Math.abs(h - 30)) / 1.4), az = (42 + (h - 14.5) * 9) * RAD, day = sm(9, 27, e), night = 1 - sm(-9, 3, e), dusk = Math.max(0, 1 - day - night), el = Math.max(e, 2) * RAD; Object.assign(k, { e, day, dusk, night }); const moon = e < -3;
      const sd = V.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); U.sunD.value.copy(sd); const fs = clamp(el / RAD / 90, 0.04, 0.7), L = Math.log(fs); U.pA.value = Math.log(0.543) / L; U.pB.value = Math.log(0.078) / L; U.uoA.value = 0.599 - az / 6.283185; U.uoB.value = 0.638 - az / 6.283185; const mz = az + 2.3; U.moonD.value.set(Math.cos(mz) * 0.78, 0.62, Math.sin(mz) * 0.78).normalize();
      light = moon ? U.moonD.value : sd; if (light.y < 0.17) { light = V.copy(light); light.y = 0.17; light.normalize(); } const want = this.dir ??= new THREE.Vector3(); const B = w.farMap ??= new FarBake(w, 720), all = now || want.angleTo(light) > 0.4; this.sunT += dt; if (!all && !B.busy && this.sunT > 1.4 && want.angleTo(light) > 0.006) { this.sunT = 0; B.begin(light); }
      if (all ? B.now(light) : B.step(Math.ceil(B.list?.length / 18) || 1)) { this.sunT = 0; light = B.dir; want.copy(light); w.sunDir.copy(light); this.shadeNew = true; const a = (Math.atan2(light.z, light.x) / (2 * Math.PI) + 1) % 1; this.fa = Math.min(0.99, Math.max(0.01, a)); }
      const up = sm(-1.5, 15, e); sun.color.copy(DUSK.sun).lerp(C.set(def.sky.sun), sm(3, 26, e)); sun.intensity = def.sun * up; if (moon) { sun.color.copy(NIGHT.moon); sun.intensity = 0.62 * sm(3, 8, -e); } this.flare.copy(sun.color); this.rays = moon ? 0 : lerp(0.75, def.rays, sm(6, 30, e)) * up;
      hemi.color.set(def.hemi[0]).multiplyScalar(day).add(C.copy(DUSK.sky).multiplyScalar(dusk)).add(C.copy(NIGHT.sky).multiplyScalar(night)); hemi.groundColor.set(def.hemi[1]).multiplyScalar(day).add(C.copy(DUSK.ground).multiplyScalar(dusk)).add(C.copy(NIGHT.ground).multiplyScalar(night)); hemi.intensity = def.hemi[2] * day + DUSK.hemi * dusk + NIGHT.hemi * night;
      this.fog.set(def.fog[0]).multiplyScalar(day).add(C.copy(DUSK.fog).multiplyScalar(dusk)).add(C.copy(NIGHT.fog).multiplyScalar(night)); lum = day + dusk * 0.62 + night * 0.07; U.sunC.value.copy(sun.color).multiplyScalar(moon ? 0 : up * (1 - s)); U.kDay.value = day; U.kDusk.value = dusk; U.kNight.value = night; U.kStorm.value = sm(0.05, 0.75, s); U.flash.value = this.flash; U.time.value = w.time;
      const dark = clamp(night + s * 0.45); mood.night.value = Math.max(sm(0.35, 0.95, dusk * 0.72 + night), s * 0.55); mood.lit.value = lerp(def.lit, 0.44, Math.max(mood.night.value, s * 0.5)); mood.day.value = lerp(def.day, 0.015, dark); mood.glow.value = 0.42 * mood.night.value; w.q.renderer.toneMappingExposure = lerp(def.exposure, 1.62, night);
      if (now || (this.envT += dt) > 0.25) { this.envT = 0; if (this.lod !== undefined) this.blend(now); }
    } else { sun.intensity = def.sun; hemi.intensity = def.hemi[2]; this.fog.set(def.fog[0]); }
    // storm on top of whatever the hour gives
    const dim = 1 - X.dim * sm(0, 0.8, s), f = this.flash * (this.opt.flash ?? 1); sun.intensity *= dim; this.rays *= this.cycle ? dim : 1; if (!this.cycle) this.rays = (def.rays ?? 0) * dim; hemi.intensity = hemi.intensity * (1 - 0.28 * s) + f * (this.cycle ? 5 : 3); if (s > 0) this.fog.lerp(C.copy(this.sfog).multiplyScalar(this.cycle ? Math.max(0.05, lum * 0.62) : 1), sm(0, 0.7, s) * 0.85);
    const F = scene.fog, q = w.q.tier.far, nk = this.cycle ? k.night : 0; F.color.copy(this.fog).addScalar(f * 0.05); F.near = Math.floor(def.fog[1] * q * (1 - 0.72 * s) * (1 - nk * 0.4)) + (this.fa ?? F.near % 1); F.far = def.fog[2] * q * (1 - 0.6 * s) * (1 - nk * 0.35);
    if (U.fogC) U.fogC.value.copy(F.color); if (this.cycle) far.uAmb.value.copy(this.fog).multiplyScalar(def.env * 1.5 * (0.4 + 0.6 * lum)); mood.wet.value = this.wet; mood.storm = s; mood.wind.value = 1 + s * 2.2; mood.time.value = w.time;
    if (this.cycle && w.life) for (const m of w.life.cards) { const u = m.material.uniforms; if (!u.c) continue; const b = (m.userData.c0 ??= u.c.value.clone()); u.c.value.copy(b).multiplyScalar(lum).multiply(D.setRGB(1, 1, 1).lerp(DUSK.fog, k.dusk * 0.7)).lerp(this.fog, s * 0.6); u.fogC?.value.copy(F.color); if (m === w.life.sky) { u.vis.value = (1 - sm(0.1, 0.6, s)) * (1 - k.night); m.visible = u.vis.value > 0.01 && !w.clouds; } } // the night and storm skies bring their own clouds
    if (this.w.game) this.w.game.fx.sunC.copy(sun.color).multiplyScalar(clamp(sun.intensity / 2.4, 0.1, 1.05));
    { const on = this.w.lampHeads ? mood.night.value : 0, L = far.uLamp.value; C.set(def.litColors[0]).multiplyScalar(64 * on); L.set(C.r, C.g, C.b, on < 0.02 ? 0 : this.w.out ? 2 : 1); }
    if (this.w.lampHeads) this.w.lampHeads.material.color.set(def.litColors[0]).multiplyScalar(this.cycle ? 0.5 + mood.night.value * 4 : def.lit > 0.08 ? 3 : 0.75);
    if (now) w.skylight?.now();
  }
  render(dt, cam) {
    const { w } = this, s = this.storm; this.apply(dt); const W = w.weather; if (W) { const u = W.material.uniforms, d = w.def.particles; u.fall.value = 0; u.drift.value = d.drift * (1 + s * 0.6); this.fall = (this.fall ?? 0) + dt * d.fall * (1 + s * 1.2); u.lift.value = this.fall; this.blow = (this.blow ?? 0) + dt * s * 17; u.blow.value = this.blow; W.geometry.setDrawRange(0, Math.floor(this.base * (0.34 + 0.66 * s))); }
    if (this.rain) { const u = this.rain.material.uniforms, bw = w.def.wet ? 0.35 : 0, k = Math.max(bw, sm(0.12, 0.7, s)); this.rain.visible = k > 0.01; if (this.rain.visible) { u.k.value = 0.5 + k * 0.5; this.rain.geometry.instanceCount = Math.floor(this.rain.geometry.attributes.iP.count * k); u.vel.value.set(1.2 + s * 5, -20, 0.7 + s * 2.6); u.off.value.addScaledVector(u.vel.value, dt); for (const c of ['x', 'y', 'z']) u.off.value[c] %= 36 * 400; u.cam.value.copy(cam.position); u.lit.value = (this.cycle ? 0.2 + 0.75 * (this.k.day + this.k.dusk * 0.7) : 0.55) + this.flash * 2; } }
    const g = w.game; if (g && dt && this.S.bolt && s > 0.6 && (this.boltT -= dt) <= 0) { this.boltT = rand(4, 13); this.strike(g); }
  }
  /** Lightning finds something tall. The thunder follows at the speed of sound. */
  strike(g) {
    const P = g.player.pos, L = this.w.buildings.filter((b) => b.sy > 25 && Math.hypot(b.x - P.x, b.z - P.z) > 60 && Math.hypot(b.x - P.x, b.z - P.z) < 420), b = L.length ? L[Math.floor(Math.random() * L.length)] : { x: P.x + rand(-300, 300), z: P.z + rand(-300, 300), y: 0, sy: 0 }, end = new THREE.Vector3(b.x, b.y + b.sy, b.z), top = end.clone().add(V.set(rand(-60, 60), 210, rand(-60, 60))); for (let i = 0; i < 2; i++) g.fx.bolt(top, end, this.S.bolt, 0.5 + i * 0.15, 5); this.flash = 1; const d = end.distanceTo(P); g.fx.sparks(end, 16, this.S.bolt, 14); setTimeout(() => g.state === 'play' && g.sound.play('thunder', clamp(1.15 - d / 600, 0.35, 1), end), (d / 343) * 1000);
  }
  dispose() { this.envs?.forEach((e) => e.dispose()); this.mix?.dispose(); this.box?.geometry.dispose(); this.box?.material.dispose(); }
}
