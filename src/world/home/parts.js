import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex } from '../../core/assets.js';
import { farPatch } from '../sunshadow.js';
import { NOISE } from '../shaders.js';
import { mood } from '../mood.js';
import { blendMaterial } from '../hours.js';
// Models made by tools/home (tower, hall, carrier) and the two materials they are drawn with.
const LAYERS = 10, FIRST = 20;
/** { tower, hall, carrier }: each { J: numbers from the maker, geo(name) }. */
export const kits = {};
export const own = { light: null, uOwnC: { value: null }, uOwnN: { value: null }, uOwnM: { value: Array.from({ length: LAYERS }, () => new THREE.Vector4(0.2, 0.2, 0.2, 0.5)) } };
const lin = (x) => (x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255));
async function pack(dir, suffix, size, srgb) {
  const out = new Uint8Array(size * size * 4 * LAYERS), c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  const imgs = await Promise.all(Array.from({ length: LAYERS }, async (_, i) => createImageBitmap(await (await fetch(`${dir}t${i}_${suffix}.jpg`)).blob(), { colorSpaceConversion: 'none' })));
  imgs.forEach((im, i) => {
    g.drawImage(im, 0, 0, size, size); const d = g.getImageData(0, 0, size, size).data, m = own.uOwnM.value[i]; out.set(d, i * size * size * 4); im.close(); const a = [0, 0, 0]; let n = 0; for (let k = 0; k < size * size; k += 7, n++) for (let j = 0; j < 3; j++) a[j] += srgb ? LIN[d[k * 4 + j]] : d[k * 4 + j] / 255;
    if (srgb) { m.x = a[0] / n; m.y = a[1] / n; m.z = a[2] / n; } else m.w = a[2] / n;
  });
  const t = new THREE.DataArrayTexture(out, size, size, LAYERS); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = size > 512 ? 8 : 2; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
let got = 0;
export async function loadHome(base, small) {
  const size = small ? 512 : 1024; if (got >= size) return; got = size; const dir = base + 'home/', kit = async (n) => {
    if (kits[n]) return; const [J, b] = await Promise.all([fetch(`${dir}${n}.json`).then((r) => r.json()), fetch(`${dir}${n}.bin`).then((r) => r.arrayBuffer())]), made = new Map();
    kits[n] = { J, geo(k) {
      let g = made.get(k); if (g) return g; const m = J.meshes[k], N = m.n, q = new Uint16Array(b, m.p, N * 4), s = new Int8Array(b, m.nr, N * 4), P = new Float32Array(N * 3), Nn = new Float32Array(N * 3); if (!N) return null;
      for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) { P[i * 3 + e] = m.lo[e] + (q[i * 4 + e] / 65535) * m.sz[e]; Nn[i * 3 + e] = s[i * 4 + e] / 127; }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, m.uv, N * 2), 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(b, m.c, N * 4), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(b, m.m, N * 4), 4, true));
      if (m.u2 !== undefined) { const u = new THREE.BufferAttribute(Float32Array.from(new Uint16Array(b, m.u2, N * 2), (x) => x / 65535), 2); g.setAttribute('uv1', u); g.setAttribute('aU2', u); } g.setIndex(new THREE.BufferAttribute(new (m.wide ? Uint32Array : Uint16Array)(b, m.id, m.i), 1)); g.computeBoundingSphere(); made.set(k, g); return g;
    } };
  };
  const [c, n] = await Promise.all([pack(dir, 'c', size, true), pack(dir, 'n', size, false), kit('tower'), kit('hall')]); if (!own.light) { const t = (own.light = await new THREE.TextureLoader().loadAsync(dir + 'hall_light.jpg')); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.channel = 1; } own.uOwnC.value?.dispose(); own.uOwnN.value?.dispose(); own.uOwnC.value = c; own.uOwnN.value = n;
}
/** Surface direction from a picture, for any uv: no tangents needed. gTn: slope in the picture. */
const BUMP = `#include <normal_fragment_maps>
 { vec3 N=normalize(normal), P=-vViewPosition, q0=dFdx(P), q1=dFdy(P); vec2 s0=dFdx(vTu), s1=dFdy(vTu); vec3 a=cross(q1,N), b=cross(N,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float k=sign(dot(cross(q0,q1),N))/sqrt(max(max(dot(T,T),dot(B,B)),1e-24)); normal=normalize(N+T*(gTn.x*k)+B*(gTn.y*k)); }`;
/** One material for everything that is not glass. Colour, contact shade, picture, roughness, metal and glow come from the corners of the mesh.
 *  lamps: baked lamp light on the second uv. wet: rain darkens and polishes it. */
export function solidMaterial(detail, { lamps = null, wet = true, gain = 5, side = THREE.FrontSide, amb = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ side }); m.userData.u = { uGain: { value: gain }, uLampK: { value: 1 }, uLamps: { value: lamps } };
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, { uOwnC: own.uOwnC, uOwnN: own.uOwnN, uOwnM: own.uOwnM }, { uNight: mood.night, uWet: mood.wet }, { uGain: m.userData.u.uGain }, lamps ? { uLamps: m.userData.u.uLamps, uLampK: m.userData.u.uLampK } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute vec4 aC; attribute vec4 aM; varying vec4 vC4; varying vec4 vM4; varying vec2 vTu; varying float vUpw; ${lamps ? 'attribute vec2 aU2; varying vec2 vLu;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vC4=aC; vM4=aM; vTu=uv; ${lamps ? 'vLu=aU2;' : ''}\n#ifdef USE_INSTANCING\n vUpw=(mat3(modelMatrix)*(mat3(instanceMatrix)*normal)).y;\n#else\n vUpw=(mat3(modelMatrix)*normal).y;\n#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec4 vC4; varying vec4 vM4; varying vec2 vTu; varying float vUpw; uniform float uNight,uWet,uGain; ${lamps ? 'varying vec2 vLu; uniform sampler2D uLamps; uniform float uLampK;' : ''} ${MATLIB} uniform mediump sampler2DArray uOwnC; uniform mediump sampler2DArray uOwnN; uniform vec4 uOwnM[${LAYERS}]; vec2 gTn; float gRg,gMt; vec3 gGl;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float L=floor(vM4.x*255.+.5); vec2 dx=dFdx(vTu), dy=dFdy(vTu); vec3 tc=vec3(1.); gTn=vec2(0.); gRg=vM4.y; gMt=vM4.z;
        if(L<${FIRST - 0.5}){ tc=matC(vTu,dx,dy,L); ${detail ? 'vec3 t=matN(vTu,dx,dy,L); gTn=t.xy; gRg*=.45+.75*t.z;' : ''} }
        else if(L<${FIRST + LAYERS - 0.5}){ float O=L-${FIRST}.; vec4 mm=uOwnM[int(O+.5)]; tc=clamp(textureGrad(uOwnC,vec3(vTu,O),dx,dy).rgb/mm.rgb,0.,3.); ${detail ? 'vec3 t=textureGrad(uOwnN,vec3(vTu,O),dx,dy).xyz; gTn=vec2(t.x*2.-1.,1.-t.y*2.); gRg*=t.z/mm.w;' : ''} }
        vec3 b=pow(vC4.rgb,vec3(2.2)); diffuseColor.rgb*=b*tc*vC4.a; ${wet ? 'float wt=uWet*smoothstep(.6,.95,vUpw)*(1.-gMt); diffuseColor.rgb*=1.-.42*wt; gRg*=1.-.7*wt;' : ''} gRg=clamp(gRg,.05,1.);
        float g=vM4.w*2.; gGl=b*uGain*(g<=1.004?g:(g-1.)*uNight); if(g>.02) diffuseColor.rgb*=.4; ${lamps ? 'vec3 lm=texture2D(uLamps,vLu).rgb; gGl+=diffuseColor.rgb*(1.-gMt*.65)*lm*lm*uLampK;' : ''} ${amb ? `gGl+=diffuseColor.rgb*vec3(1.,.9,.78)*${amb.toFixed(2)};` : ''} }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRg;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMt;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gGl;');
    if (detail) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', BUMP);
  };
  const k = `homeS${detail}|${!!lamps}|${wet}|${side}|${amb}`; m.customProgramCacheKey = () => k; return m;
}
/** Coated tower glass. uv: metres round the building and up it. aM.x: 0 offices, 1 louvres, 2 garden floors, 3 and 5 crown, 4 closed.
 *  Coated glass shows two things at once: a tinted mirror of the sky, stronger at flat angles, and the rooms behind it. */
export function towerGlass(detail) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1 }); const day = (m.userData.day = { value: 1 });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, { uNight: mood.night, uDay: day });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aM; varying vec2 vPu; varying vec3 vWp,vNb; varying float vSt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPu=uv; vSt=aM.x*255.; vWp=(modelMatrix*vec4(position,1.)).xyz; vNb=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vPu; varying vec3 vWp,vNb; varying float vSt; uniform float uNight,uDay; ${NOISE} ${MATLIB} float gFr,gLv; vec3 gGlow;
      vec3 officeAt(vec2 f,vec2 size,vec3 dir,vec2 id,float on,float dl){ // f: place on the glass, 0 to 1. dir: into the room
        const float D=8.; vec3 p=vec3(f*size,0.); vec3 t3=(mix(vec3(0.),vec3(size,D),step(0.,dir))-p)/(dir+vec3(1e-5)*(step(0.,dir)*2.-1.)); float t=min(min(t3.x,t3.y),t3.z), r=h21(id*1.7+3.1), r2=h21(id*3.3+9.7); vec3 h=p+dir*t; vec3 wall=mix(vec3(.55,.5,.44),vec3(.6,.62,.63),r), c=wall; vec3 lamp=mix(vec3(1.,.78,.5),vec3(1.,.93,.82),step(.45,r2)); float gl=0.;
        if(t==t3.y){ if(dir.y>0.){ c=vec3(.62); vec2 q=abs(fract(vec2(h.x/size.x*2.,h.z/2.4))-.5); gl=(1.-smoothstep(.16,.2,q.x))*(1.-smoothstep(.09,.13,q.y)); } else c=mix(vec3(.2,.18,.17),vec3(.34,.24,.16),step(.6,r2)); }
        else if(t==t3.z){ vec2 q=h.xy/size; c=wall*.8; float art=step(.3,q.x)*step(q.x,.62)*step(.4,q.y)*step(q.y,.75)*step(.5,r); c=mix(c,vec3(.12,.2,.28)+.3*h21(id+floor(q*vec2(9.,7.))),art); if(r<.32) c=mix(c,vec3(.32,.2,.12),step(q.y,.62)*step(.12,abs(fract(q.x*5.)-.5))); } else c*=.86;
        for(int k=0;k<2;k++){ float z=k==0?1.5:4.2, tm=(z-p.z)/max(dir.z,1e-3); if(tm<t){ vec3 q=p+dir*tm; float cl=floor(q.x/1.5), hh=h21(vec2(cl+float(k)*7.,id.x*3.+id.y)); if(hh>.42&&q.y<.75+.55*step(.72,hh)&&abs(fract(q.x/1.5)-.5)<.42){ float sc=step(.72,hh)*step(.85,q.y); c=mix(vec3(.16,.15,.15),vec3(.38,.36,.34),fract(hh*9.)); if(sc>.5){ c=vec3(.03); gl=max(gl,.25*step(.86,hh)); } h=q; t=tm; } } }
        float dp=exp(-h.z*.32); vec3 L=h-vec3(size.x*.5,size.y*.95,3.); float la=.55+1.1/(1.+dot(L,L)*.12); return c*(vec3(.62,.72,.86)*dl*dp+lamp*on*la*.62)+lamp*gl*on*2.4; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float st=floor(vSt+.5), tall=st>1.5&&st<2.5?1.:0.; vec2 pz=vec2(1.5,mix(4.2,12.,tall)); vec2 pu=vPu; pu.y-=tall*2.; vec2 g=pu/pz, id=floor(g), f=fract(g), w=max(fwidth(vPu/pz),vec2(1e-4)); vec3 N=normalize(vNb), T=normalize(vec3(N.z,1e-4,-N.x)), V=normalize(cameraPosition-vWp); float far_=clamp(max(w.x,w.y)*1.5-.3,0.,1.); gLv=0.;
        float mu=1.-smoothstep(.028,.028+w.x,min(f.x,1.-f.x)), tr=1.-smoothstep(.011,.011+w.y,min(f.y,1.-f.y)), sp=tall>.5?0.:1.-smoothstep(.2,.2+w.y,f.y), tr2=tall>.5?0.:1.-smoothstep(.008,.008+w.y,abs(f.y-.2)); gFr=mix(max(mu,max(tr,tr2)),.12,far_);
        float r=h21(id*1.31+1.7), r2=h21(id*2.17+4.1); vec2 rid=vec2(floor(id.x/4.),id.y); float r3=h21(rid+5.7), r4=h21(rid*1.9+2.3);
        vec2 wv=vec2(vn(vPu*vec2(.7,.5)+id*5.)-.5,vn(vPu*vec2(.5,.7)+id*3.)-.5); gNw=normalize(N+T*((r-.5)*.02+wv.x*.013)+vec3(0.,1.,0.)*((r2-.5)*.017+wv.y*.014)); gNk=(1.-far_*.7)*(1.-gFr); float nv=clamp(dot(V,N),0.,1.), fr=pow(1.-nv,5.);
        vec3 coat=mix(vec3(.27,.335,.375),vec3(.3,.35,.36),r2)*mix(1.,.72,sp*(1.-far_*.5)); vec3 dir=vec3(-dot(V,T),-V.y,max(nv,.04)); dir.z=sqrt(max(1.-(dir.x*dir.x+dir.y*dir.y)*.43,.02)); dir.xy*=.66; // bent by the glass
        float lt=step(1.-mix(.1,.52,uNight),r3*.6+r4*.4)*step(.05,r3); vec3 rm=vec3(0.);
        if(st<.5||tall>.5){ vec2 size=vec2(6.,pz.y); vec2 q=vec2((mod(id.x,4.)+f.x)/4.,f.y); float on=tall>.5?mix(.35,1.,uNight):lt; ${detail ? 'vec3 a=far_<.98?officeAt(q,size,dir,rid,on,uDay):vec3(0.);' : 'vec3 a=vec3(.1,.11,.12)*uDay+vec3(1.,.8,.55)*on*.3;'} vec3 fa=vec3(.085,.095,.11)*uDay+mix(vec3(1.,.8,.55),vec3(1.,.92,.8),r4)*on*.42; rm=mix(a,fa,far_);
          float bl=step(.7,h21(id*4.3+.7))*step(mix(.95,.35,h21(id*7.1)),f.y)*(1.-tall); rm=mix(rm,vec3(.42,.41,.39)*(uDay*.5+on*.35),bl*.85*(1.-far_)); if(tall>.5){ float lf=vn(vec2(vPu.x*1.1,vPu.y*.8)); rm=mix(rm,vec3(.05,.13,.04)*(uDay+on*1.6),smoothstep(.46,.56,lf-f.y*.42+.12)*(1.-far_*.5)); rm+=vec3(1.,.72,.4)*on*.12*uNight; } rm*=1.-sp; }
        else if(st>2.5&&st<3.5){ float hgt=clamp((vPu.y-259.)/70.,0.,1.); rm=vec3(1.,.74,.44)*uNight*(.55*exp(-hgt*4.2)+.05+.5*(1.-smoothstep(.012,.012+w.y,abs(f.y-.5)))*exp(-hgt*2.)); }
        else if(st>4.5){ float hgt=clamp((vPu.y-248.)/75.,0.,1.); rm=vec3(1.,.74,.44)*uNight*(.2*exp(-hgt*3.)+.03); }
        gGlow=rm*(1.-fr)*.62*(1.-gFr); diffuseColor.rgb=mix(coat,vec3(.2,.17,.13),gFr);
        if(st>.5&&st<1.5){ float s2=fract(vPu.y/.55), ww=min(fwidth(vPu.y/.55)*2.,1.); gLv=1.; gFr=1.; gNk=0.; diffuseColor.rgb=mix(vec3(.16,.145,.12)*(.25+.9*s2),vec3(.09),ww); gGlow=vec3(0.); } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.045,.09,far01(vPu)),.42,gFr);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(1.,.8,gFr);')
      .replace('float gFr,gLv; vec3 gGlow;', 'float gFr,gLv; vec3 gGlow; float far01(vec2 p){ vec2 w=fwidth(p/vec2(1.5,4.2)); return clamp(max(w.x,w.y)*1.5-.3,0.,1.); }')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gGlow;');
  };
  m.customProgramCacheKey = () => 'homeG' + detail; return m;
}
/** Clear glass you can look and walk through: only its reflections are drawn, over a hint of green. */
export const clearGlass = () => new THREE.MeshPhysicalMaterial({ color: 0xbfd6d2, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3 });
/** Still water in a black basin. */
export function poolMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x0b1113, roughness: 0.03, metalness: 0.35 });
  m.onBeforeCompile = (s) => { farPatch(s); s.uniforms.uTime = mood.time; Object.assign(s.uniforms, tex); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vWp; uniform float uTime; ${NOISE} ${MATLIB}`).replace('#include <color_fragment>', '#include <color_fragment>\n { vec2 p=vWp.xz; float t=uTime*.35, k=1./(1.+length(cameraPosition-vWp)*.05); vec2 s=vec2(vn(p*1.7+t)-vn(p*1.7+vec2(.7,0.)+t),vn(p*1.7+t)-vn(p*1.7+vec2(0.,.7)+t))*.02+vec2(vn(p*5.-t*1.6)-.5,vn(p*5.+vec2(9.,3.)-t*1.4)-.5)*.012; gNw=normalize(vec3(s.x*k,1.,s.y*k)); gNk=1.; }').replace('#include <normal_fragment_maps>', NORMAL_OUT); };
  m.customProgramCacheKey = () => 'homeP'; return m;
}
/** Its own set of reflections, photographed at noon, dusk and night from one place, mixed as the day goes by. */
export class Mirror {
  constructor(world, at) { this.w = world; this.at = at; this.envs = []; this.lod = 0; this.t = 0; }
  /** One photograph. Called once an hour is set up; the parts that would block the view are hidden by the owner. */
  snap() { if (!this.w.detail) return; this.envs.push(this.w.capture(this.at)); if (this.envs.length === 3) this.join(); }
  join() {
    if (this.w.q.renderer.isWebGPURenderer) { this.texture = this.envs[0].texture; return; } const e = this.envs[0], T = this.mix = new THREE.WebGLCubeRenderTarget(e.width, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false }); for (const m of e.texture.mipmaps) T.texture.mipmaps.push({ width: m.width, height: m.height }); T.texture.name = 'PMREM'; T.texture.isPMREMTexture = true;
    this.box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), blendMaterial()); this.box.frustumCulled = false; this.eye = new THREE.CubeCamera(0.1, 10, T); this.texture = T.texture; this.blend(true);
  }
  blend(all) {
    const R = this.w.q.renderer, H = this.w.hours, k = H.k; if (!this.mix) { const i = k.night > 0.5 ? 2 : k.dusk > 0.5 ? 1 : 0; this.texture = this.envs[i].texture; return; } const d = 1 - H.storm * 0.5, u = this.box.material.uniforms, T = this.mix, n = T.texture.mipmaps.length, tm = R.toneMapping, au = R.shadowMap.autoUpdate; this.envs.forEach((e, i) => (u['abn'[i]].value = e.texture)); u.w.value.set(k.day * d, k.dusk * d, k.night, H.storm * 0.75); R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false;
    for (let i = 0; i < (all ? n : 1); i++) { const l = this.lod++ % n, s = T.width >> l; u.lod.value = l; this.eye.activeMipmapLevel = l; T.viewport.set(0, 0, s, s); this.eye.update(R, this.box); } T.viewport.set(0, 0, T.width, T.height); R.toneMapping = tm; R.shadowMap.autoUpdate = au;
  }
  /** Follows the hour. A jump of the clock is caught up at once. */
  render(dt) { if (this.envs.length < 3) return; const h = this.w.hours.hour, jump = Math.abs(h - (this.h ?? h)) > 0.2; if (jump || (this.t += dt) > 0.3) { this.t = 0; this.h = h; this.blend(jump); } this.h ??= h; }
  dispose() { this.envs.forEach((e) => e.dispose()); this.mix?.dispose(); this.box?.geometry.dispose(); this.box?.material.dispose(); }
}
