import * as THREE from 'three';
import { DEEP, ENLARGE, screenPass, half } from '../core/half.js';
import { EXTRAS } from '../core/extras.js';
import { far, COVER } from './sunshadow.js';
// Real clouds: a layer of shaped air that is walked through step by step, lit by the sun, and can be flown through. High and Ultra.
// They are drawn small (a third of the picture, half on Ultra) with other sample points every frame, and the frames before are added, moved to where the clouds are now.
const N = 64, noise = { value: null };
EXTRAS.push(async (base, small) => { if (small || noise.value) return; const t = new THREE.Data3DTexture(new Uint8Array(await (await fetch(`${base}sky/clouds.bin`)).arrayBuffer()), N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; noise.value = t; }); // made by tools/cloudnoise.py
/** Per world: height of the layer, thickness, how much of the sky it covers, density, colour, drift, how dark the ground gets under them. */
export const LAYER = { prime: [330, 250, 0.4, 1, 0xffffff, 6, 0.62], neon: [320, 160, 0.42, 0.8, 0xb59ae8, 3, 0], cinder: [330, 170, 0.45, 1.1, 0x6f564a, 7, 0.4], cryon: [300, 190, 0.42, 0.9, 0xf6faff, 8, 0.5], dune: [380, 130, 0.3, 0.75, 0xffe9cf, 4, 0.45], xanthe: [240, 130, 0.36, 0.75, 0xc49bff, 3, 0] };
const C = new THREE.Color(), D = new THREE.Color(), V4 = new THREE.Vector4();

/** The walk through the clouds. Gives light already multiplied by how much it covers, and the cover itself. */
export const MARCH = `precision highp sampler3D;
${DEEP}
uniform sampler3D tN; uniform sampler2D uNz; uniform mat4 iPV; uniform vec3 cam,sunD,sunC,ambT,ambB,fogC,tint,wind; uniform vec4 slab; uniform vec3 fogD; uniform vec2 jit; uniform float tick;
${COVER}
float shape(vec3 p,float fine){ float h=(p.y-slab.x)/slab.y; if(h<=0.||h>=1.) return 0.; vec3 q=p+wind; float c=cover(q.xz,slab.z); if(c<=0.) return 0.; h-=cn(q.xz/95.+3.7)*.13+cn(q.xz/37.)*.05; if(h<=0.) return 0.; // the underside hangs down in places
  float top=.28+.72*c, pr=c*smoothstep(0.,.16,h)*(1.-smoothstep(top*.4,top,h)), b=textureLod(tN,q/vec3(430.,330.,430.),0.).r, d=b-1.+pr*1.25; if(d<=0.) return 0.;
  if(fine>0.){ float e=textureLod(tN,q/vec3(150.,130.,150.)+vec3(0.,-wind.x*.0016,0.),0.).g, f=textureLod(tN,q/vec3(52.,46.,52.),0.).g; e=mix(1.-e,e,clamp(h*7.,0.,1.)); d-=((1.-e)*.36+(1.-f)*.2*fine)*(1.-smoothstep(.1,.75,d)); }
  return clamp(d*5.5,0.,1.); }
float hg(float c,float g){ float q=1.+g*g-2.*g*c; return (1.-g*g)/(q*sqrt(q)); }
void main(){ float d=texture(tD,u).r; vec4 e=iPV*vec4(vec3(u+jit,min(d,.99999))*2.-1.,1.); vec3 r=e.xyz/e.w-cam; float end=d>=.99999?1e6:length(r); r=normalize(r); float ry=abs(r.y)<1e-4?1e-4:r.y, A=(slab.x-cam.y)/ry, B=(slab.x+slab.y-cam.y)/ry, t0=max(min(A,B),0.), t1=min(max(A,B),end);
  if(t1<=t0||t0>3900.){ gl_FragColor=vec4(0.); return; } t1=min(t1,min(t0+1900.,4300.));
  float big=clamp((t1-t0)/22.,16.,90.), T=1., seen=0., ct=dot(r,sunD), j=fract(52.9829189*fract(dot(gl_FragCoord.xy+tick*vec2(5.588,3.117),vec2(.06711056,.00583715)))), t=t0+big*j*.33, last=0., near=0.; vec3 s=vec3(0.);
  vec3 ph=vec3(mix(hg(ct,.78),hg(ct,-.2),.38),mix(hg(ct,.45),hg(ct,-.12),.4),hg(ct,.15)); // straight through, and light that has bounced around inside
  for(int i=0;i<76;i++){ if(t>t1||T<.02) break; vec3 p=cam+r*t; float fine=1.-smoothstep(900.,2200.,t);
    if(near<=0.){ if(shape(p,0.)<=0.){ t+=big; continue; } t=max(t-big+big*.33*(.5+j*.5),t0); near=4.; continue; }
    float q=shape(p,max(fine,.01)), ds=big*.33; if(q<=.003){ near-=1.; t+=ds; continue; } near=4.;
    float tau=shape(p+sunD*9.,1.)*14.+shape(p+sunD*28.,.01)*26.+shape(p+sunD*64.,0.)*48.+shape(p+sunD*130.,0.)*80.; tau*=.05*slab.w; float hh=clamp((p.y-slab.x)/slab.y,0.,1.);
    vec3 L=sunC*(ph.x*exp(-tau)+ph.y*.55*exp(-tau*.42)+ph.z*.4*exp(-tau*.16))*(1.-.45*exp(-q*3.5))+mix(ambB,ambT,smoothstep(0.,.75,hh))*(1.-.4*q);
    float a=1.-exp(-q*ds*slab.w*.045); s+=T*a*L*tint; seen+=T*a*t; T*=1.-a; t+=ds; }
  float o=1.-T; if(o<.004){ gl_FragColor=vec4(0.); return; } if(T<.02) o=1.; seen/=1.-T; float f=1.-exp(-seen/fogD.x), k=1.-smoothstep(2300.,4000.,seen); gl_FragColor=vec4(mix(s,fogC*o,f*fogD.y),o)*k; }`;
/** Adds the frames before. A layer of cloud is taken to move like a flat ceiling at the height where the ray enters it. */
const SETTLE = `varying vec2 u; uniform sampler2D tC,tH; uniform mat4 iPV,was; uniform vec3 cam,move; uniform vec2 slab; uniform float keep;
void main(){ vec2 px=1./vec2(textureSize(tC,0)); vec4 c=texture(tC,u), lo=c, hi=c, m=c; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ if(x==0&&y==0) continue; vec4 q=texture(tC,u+vec2(float(x),float(y))*px); lo=min(lo,q); hi=max(hi,q); m+=q; } m/=9.;
  vec4 e=iPV*vec4(u*2.-1.,1.,1.); vec3 r=normalize(e.xyz/e.w-cam); float ry=abs(r.y)<1e-4?1e-4:r.y, A=(slab.x-cam.y)/ry, B=(slab.x+slab.y-cam.y)/ry, t=clamp(max(min(A,B),0.)+70.,30.,4000.); vec4 h=was*vec4(cam+r*t-move,1.); vec2 v=h.xy/h.w*.5+.5;
  float k=keep; if(h.w<=0.||v.x<0.||v.y<0.||v.x>1.||v.y>1.) k=0.; vec4 o=texture(tH,v); vec4 g=(hi-lo)*.35+.01; o=clamp(o,lo-g,hi+g); gl_FragColor=mix(k>0.?c:mix(c,m,.6),o,k); }`;

export class Clouds {
  constructor(world) {
    const [y, h, cover, thick, tint, drift, shade] = LAYER[world.id]; this.w = world; this.cover = cover; this.top = y + h; this.y = y; this.drift = drift; this.shade = shade; this.tint = new THREE.Color(tint); const u = (value) => ({ value }), nf = u(new THREE.Vector2()), tD = u(null), iPV = u(new THREE.Matrix4()), cam = u(new THREE.Vector3()); this.a = half(); this.h = [half(), half()]; this.copy = null; this.n = 0; this.last = new THREE.Matrix4(); this.gone = 1; this.now = new THREE.Matrix4();
    this.march = screenPass(MARCH, { tN: noise, uNz: far.uNz, tD, nf, iPV, cam, sunD: u(new THREE.Vector3(0, 1, 0)), sunC: u(new THREE.Color()), ambT: u(new THREE.Color()), ambB: u(new THREE.Color()), fogC: u(new THREE.Color()), tint: u(new THREE.Color(tint)), wind: u(new THREE.Vector3()), slab: u(new THREE.Vector4(y, h, cover, thick)), fogD: u(new THREE.Vector3(2600, 0.8, 0)), jit: u(new THREE.Vector2()), tick: u(0) });
    this.settle = screenPass(SETTLE, { tC: u(this.a.texture), tH: u(null), iPV, was: u(new THREE.Matrix4()), cam, move: u(new THREE.Vector3()), slab: u(new THREE.Vector2(y, h)), keep: u(0) });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const m = screenPass(`${DEEP} ${ENLARGE} uniform sampler2D tC; uniform float on; void main(){ if(on<.5) discard; vec4 c=enlarge(tC,u,lin(texture(tD,u).r)); if(c.a<.002) discard; gl_FragColor=c; }`, { tC: u(null), tD, nf, on: u(0) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const o = (this.mesh = new THREE.Mesh(this.quad.geometry, m)); o.frustumCulled = false; o.renderOrder = 50.5; o.onBeforeRender = (r, s, c) => { m.uniforms.on.value = 0; const to = r.getRenderTarget(); if (!to?.depthTexture || !c.isPerspectiveCamera || r.xr?.isPresenting) return; this.draw(r, to, c); o.renderOrder = c.matrixWorld.elements[13] > y - 4 ? 50.5 : -1; m.uniforms.on.value = 1; m.uniformsNeedUpdate = true; }; world.group.add(o);
  }
  // Seen from below, the clouds are behind every see-through thing (beams, flames, rings), so they are drawn first; from within they are in front.
  /** Today's light and weather, for the clouds and for their shadows on the ground. */
  look() {
    const U = this.march.uniforms, w = this.w, H = w.hours, s = H.storm ?? 0, k = H.cycle ? H.k : { day: 1, dusk: 0, night: 0 }, f = w.scene.fog; U.sunD.value.copy(w.sun.position).sub(w.sun.target.position).normalize(); U.sunC.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * 0.18);
    U.ambT.value.copy(w.hemi.color).multiplyScalar(w.hemi.intensity * 0.25); U.ambB.value.copy(w.hemi.groundColor).lerp(C.copy(w.hemi.color), 0.55).multiplyScalar(w.hemi.intensity * 0.17); if (f) U.fogC.value.copy(f.color); if (H.flash > 0) U.ambT.value.add(D.setScalar(H.flash * 1.4)); U.fogD.value.set(2600 * (1 - 0.6 * s), 0.8, 0);
    U.wind.value.set(w.time * this.drift, 0, w.time * this.drift * 0.3); U.slab.value.z = this.cover + s * 0.4; U.tint.value.copy(this.tint).multiplyScalar(1 - 0.4 * s); far.uCloud.value.set(U.wind.value.x, U.wind.value.z, U.slab.value.z, this.shade * (1 - k.night * 0.7) * (1 - s * 0.6)); far.uCloudY.value = this.y + 40;
  }
  draw(r, to, cam) {
    const M = this.march.uniforms, S = this.settle.uniforms; if (!this.copy || this.copy.width !== to.width || this.copy.height !== to.height) { this.copy?.dispose(); const d = new THREE.DepthTexture(to.width, to.height, to.depthTexture.type); d.format = to.depthTexture.format; this.copy = new THREE.WebGLRenderTarget(to.width, to.height, { depthTexture: d, stencilBuffer: to.stencilBuffer }); r.initRenderTarget(this.copy); const q = this.w.q.name === 'ultra' ? 2 : 3, a = Math.max(2, Math.ceil(to.width / q)), b = Math.max(2, Math.ceil(to.height / q)); for (const x of [this.a, ...this.h]) x.setSize(a, b); M.tD.value = d; this.gone = 1; }
    r.copyTextureToTexture(to.depthTexture, this.copy.depthTexture); M.nf.value.set(cam.near, cam.far); this.now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const at = this.at ??= new THREE.Vector3(); at.copy(M.cam.value); M.cam.value.setFromMatrixPosition(cam.matrixWorld); M.iPV.value.copy(this.now).invert(); if (at.distanceTo(M.cam.value) > 40) this.gone = 1;
    const wx = M.wind.value.x, wz = M.wind.value.z; this.look(); S.move.value.set(wx - M.wind.value.x, 0, wz - M.wind.value.z); S.was.value.copy(this.last); this.last.copy(this.now); S.keep.value = this.gone ? 0 : 0.9; this.gone = 0; this.n = (this.n + 1) % 64; M.tick.value = this.n; M.jit.value.set((((this.n * 0.7549) % 1) - 0.5) / this.a.width, (((this.n * 0.5698) % 1) - 0.5) / this.a.height); const [now, old] = this.h; S.tH.value = old.texture; this.h = [old, now]; this.mesh.material.uniforms.tC.value = now.texture;
    const auto = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; this.quad.material = this.march; r.setRenderTarget(this.a); r.render(this.scene, this.eye); this.quad.material = this.settle; r.setRenderTarget(now); r.render(this.scene, this.eye); r.setRenderTarget(to); r.shadowMap.needsUpdate = auto;
  }
  dispose() { far.uCloud.value.w = 0; for (const x of [this.a, ...this.h, this.copy, this.march, this.settle, this.mesh.material, this.quad.geometry]) x?.dispose(); this.mesh.removeFromParent(); }
}
