import * as THREE from 'three';
import { far } from '../world/sunshadow.js';
export const NZ = 'uniform sampler2D uNz; float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNz,(i+f+.5)/256.,0.).r; }';
export const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const quad = new THREE.PlaneGeometry(2, 2);
/** Light every puff shares: where the sun stands (seen by the camera), its colour, the shade, and the last big flash nearby. */
export const air = { sunV: { value: new THREE.Vector3(0, 1, 0) }, sun: { value: new THREE.Color(1, 1, 1) }, sky: { value: new THREE.Color(0.3, 0.34, 0.4) }, flash: { value: new THREE.Vector4(0, 0, 0, 0) }, flashC: { value: new THREE.Color(1, 0.5, 0.2) }, time: { value: 0 } };

/** Sends only the changed part of each buffer. Ranges wait until a frame was really drawn, so nothing is lost when several steps run before one picture. */
export function send(o) { if (o.hi < 0) return; for (const a of Object.values(o.a)) { if (o.drawn) a.clearUpdateRanges(); a.addUpdateRange(o.lo * a.itemSize, (o.hi - o.lo + 1) * a.itemSize); a.needsUpdate = true; } o.drawn = false; o.lo = o.n; o.hi = -1; }

/** Cards that live on the graphics card: the program only writes how each one starts. */
class Cards {
  constructor(scene, n, layout, mat, order) {
    this.n = n; this.i = 0; this.lo = n; this.hi = -1; const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = 0; this.top = 0; this.a = {};
    for (const [k, s] of Object.entries(layout)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.a[k] = a; } this.a.iL.array.fill(-999);
    this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.m.renderOrder = order; this.m.onAfterRender = () => (this.drawn = true); scene.add(this.m);
  }
  next() { const i = this.i; this.i = (i + 1) % this.n; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.top = Math.max(this.top, i + 1); return i; }
  flush() { this.geo.instanceCount = this.top; this.m.visible = this.top > 0; send(this); }
  clear() { this.a.iL.array.fill(-999); this.lo = 0; this.hi = this.n - 1; this.i = 0; }
}

/** Billowing smoke. Puffs stretch along the path that made them, so a row of them reads as one thick trail from the side and as a round cloud from behind. */
export class Puffs extends Cards {
  constructor(scene, n = 2600) {
    super(scene, n, { iP: 4, iV: 4, iS: 4, iC: 4, iL: 2 }, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...air, uNz: far.uNz },
      // iP: place, floor height. iV: speed, stretch (half a gap between puffs). iS: size at birth, size at the end, lift, how thick. iC: colour, fire inside. iL: birth, life
      vertexShader: `attribute vec4 iP,iV,iS,iC; attribute vec2 iL; uniform float time; uniform vec3 sunV; uniform vec4 flash; varying vec2 q; varying vec4 vC; varying float k_,sd,wy,vA,fl,hot_; varying vec3 ax; ${NZ}
        float vC_h(float h,float t){ return h*exp(-6.*t); }
        void main(){ float t=time-iL.x,k=t/iL.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } k_=k; sd=fract(iL.x*7.31+iP.x*.37+iP.z*.73)*40.;
          float go=(1.-exp(-1.9*t))/1.9; vec3 p=iP.xyz+iV.xyz*go+vec3(0.,iS.z*(t-go*.6),0.); vec3 cu=vec3(vn(p.zy*.21+sd*.01+time*.05),vn(p.xz*.21+7.),vn(p.xy*.21+13.))-.5; p+=cu*min(t,3.)*.9*smoothstep(0.,1.,iS.y); p.y=max(p.y,iP.w+iS.x*.35);
          float grow=1.-exp(-5.*k), s=mix(iS.x,iS.y,grow); vec4 v=viewMatrix*vec4(p,1.); vec2 u=vec2(1.,0.); float st=0.;
          if(iV.w>0.){ vec3 dv=(viewMatrix*vec4(normalize(iV.xyz+1e-5),0.)).xyz; float l=length(dv.xy); if(l>.02) u=dv.xy/l; st=l*iV.w*(1.+.3*sin(sd)); }
          vec2 o=position.xy; q=o; vec2 off=u*o.x*(s+st)+vec2(-u.y,u.x)*o.y*s; ax=vec3(u,(s+st)/s); v.xy+=off; v.xyz-=normalize(v.xyz)*min(s*.4,length(v.xyz)*.4);
          wy=(cameraPosition.y+dot((viewMatrix*vec4(0.,1.,0.,0.)).xyz,v.xyz)-iP.w)/max(s*.8,.2); hot_=vC_h(iC.a,t); vA=smoothstep(.35,2.4,-v.z)*iS.w; vC=iC; vec3 fd=flash.xyz-p; fl=flash.w/(1.+dot(fd,fd)*.035); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 q; varying vec4 vC; varying float k_,sd,wy,vA,fl,hot_; varying vec3 ax; uniform vec3 sunV,sun,sky,flashC; uniform float time; ${NZ}
        void main(){ vec2 e=vec2(q.x*ax.z,q.y), w=e*1.25+sd; float n=vn(w+vec2(0.,k_*1.3))*.55+vn(w*2.3+3.+k_*2.)*.3+vn(w*5.1+9.)*.15; float r=length(q); float d=(1.-smoothstep(.34,1.,r+(n-.45)*.95))*(1.-smoothstep(.7,.98,max(abs(q.x),abs(q.y)))); /* never up to the straight edge of its card */ d*=smoothstep(k_*.9-.3,k_*.9+.18,n+.1); if(d<.006) discard;
          float n2=vn(w+vec2(.32,.24)+vec2(0.,k_*1.3))*.55+vn((w+vec2(.32,.24))*2.3+3.+k_*2.)*.3; vec2 g=vec2(q.x,q.y)+vec2(n-n2-.07)*1.7; vec3 N=normalize(vec3(ax.x*g.x-ax.y*g.y,ax.y*g.x+ax.x*g.y,.75)); float li=clamp(dot(N,sunV)*.62+.42,0.,1.), rim=pow(1.-min(1.,d),2.)*max(0.,-sunV.z)*1.3;
          float al=smoothstep(.35,.85,max(vC.r,max(vC.g,vC.b))); vec3 c=vC.rgb*(sky*(.55+.45*N.y)+sun*(mix(li*li*1.15,.38+.7*li,al)+rim)*(.55+.45*n)); /* light spreads inside pale dust and steam, not in soot */ float hot=hot_*smoothstep(.25,.75,n+.25); c+=vec3(1.,.36,.07)*hot*3.6+vec3(1.,.75,.4)*hot*hot*2.2; c+=flashC*fl*vC.rgb*(.4+.6*n);
          float a=d*vA*(1.-k_*k_)*(1.-.45*k_)*min(1.,k_*30.+.4)*smoothstep(0.,1.,wy); gl_FragColor=vec4(c,min(1.,a));` + TONE }), 5);
  }
  /** o: size, to, life, lift, a (thickness), hot, stretch, color [r,g,b], floor */
  emit(p, vx, vy, vz, o) {
    const i = this.next(), A = this.a, c = o.color; A.iP.setXYZW(i, p.x, p.y, p.z, o.floor ?? -1e4); A.iV.setXYZW(i, vx, vy, vz, o.stretch ?? 0); A.iS.setXYZW(i, o.size, o.to, o.lift ?? 0.5, o.a ?? 0.8); A.iC.setXYZW(i, c[0], c[1], c[2], o.hot ?? 0); A.iL.setXY(i, air.time.value - (o.old ?? 0), o.life);
  }
}

/** Sparks and embers drawn as streaks: as long as the distance they travel in one blink of the eye. */
export class Sparks extends Cards {
  constructor(scene, n = 3000) {
    super(scene, n, { iP: 4, iV: 4, iC: 4, iL: 2 }, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: air.time },
      vertexShader: `attribute vec4 iP,iV,iC; attribute vec2 iL; uniform float time; varying vec2 q; varying vec3 c; varying float k_;
        void main(){ float t=time-iL.x,k=t/iL.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } k_=k; q=position.xy; float D=1.6,e=exp(-D*t); vec3 p=iP.xyz+iV.xyz*(1.-e)/D+vec3(0.,.5*iC.a*t*t,0.), sp=iV.xyz*e+vec3(0.,iC.a*t,0.); if(p.y<iP.w){ p.y=iP.w+.02; sp*=vec3(.2,0.,.2); }
          vec4 v=viewMatrix*vec4(p,1.); vec3 dv=(viewMatrix*vec4(sp,0.)).xyz*.028; float l=length(dv.xy), w=iV.w*(1.-.6*k); w=max(w,-v.z*.0011); vec2 u=l>1e-4?dv.xy/l:vec2(1.,0.); v.xy+=u*q.x*(l+w)+vec2(-u.y,u.x)*q.y*w; c=iC.rgb; gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'varying vec2 q; varying vec3 c; varying float k_; void main(){ float r=max(0.,1.-length(q)); gl_FragColor=vec4((c*r*2.8+vec3(1.)*pow(r,5.)*3.)*(1.-k_)*(1.-.5*k_),1.);' + TONE }), 6);
  }
  emit(p, vx, vy, vz, r, g, b, life, size, grav, floor) { const i = this.next(), A = this.a; A.iP.setXYZW(i, p.x, p.y, p.z, floor); A.iV.setXYZW(i, vx, vy, vz, size); A.iC.setXYZW(i, r, g, b, grav); A.iL.setXY(i, air.time.value, life); }
}

/** Motor flames and energy bolts: one card per flame, laid along its direction, so it is a long jet from the side and a bright disc from behind. */
export class Plumes {
  constructor(scene, n = 200) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = 0; this.k = 0; this.g = g;
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at('iP', 4); this.D = at('iD', 4); this.C = at('iC', 4);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: air.time, uNz: far.uNz },
      // iP: nozzle, width. iD: which way it burns, length. iC: colour, kind (0 a flame, 1 a bolt)
      vertexShader: `attribute vec4 iP,iD,iC; varying vec2 q; varying vec4 c; varying float L,sd,en; void main(){ q=position.xy; c=iC; sd=fract(iP.w*91.7+iD.w*13.1); vec3 mid=iP.xyz+iD.xyz*iD.w*.5; vec4 v=viewMatrix*vec4(mid,1.); vec3 dv=(viewMatrix*vec4(iD.xyz,0.)).xyz; float l=length(dv.xy); en=1.-l; vec2 u=l>.01?dv.xy/l:vec2(1.,0.); float h=l*iD.w*.5+iP.w; L=h/iP.w; v.xy+=u*q.x*h+vec2(-u.y,u.x)*q.y*iP.w; v.z+=dv.z*q.x*iD.w*.5; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying float L,sd,en; uniform float time; ${NZ} void main(){ vec3 o;
          if(c.a<.5){ float z=(q.x+1.)*.5; float n=vn(vec2(q.x*L*1.4-time*34.+sd*50.,q.y*3.+sd*9.))*.6+vn(vec2(q.x*L*3.6-time*61.,q.y*7.))*.4; float w=mix(.62,.16,pow(z,.7))*(.78+.5*n)+en*.3; float f=smoothstep(w,0.,abs(q.y)), root=smoothstep(0.,.06,z); float tail=mix(pow(1.-z,1.5),1.,en*.6); float dia=pow(abs(sin(z*L*2.7)),8.)*(1.-z)*(1.-z)*(1.-en); float r=length(q); o=(mix(c.rgb,vec3(1.,.32,.06),smoothstep(.12,.8,z))*f*(1.1+n)+vec3(1.,.9,.72)*pow(f,3.)*(1.-z)*2.6+vec3(.6,.8,1.)*dia*f*1.6)*tail*root*1.9; o+=c.rgb*pow(max(0.,1.-r),3.)*en*2.; }
          else { float cap=clamp((abs(q.x)-(1.-1./L))*L,0.,1.); float r=length(vec2(cap,q.y)); float z=(q.x+1.)*.5; float n=vn(vec2(q.x*L*1.6+time*40.,q.y*4.+sd*30.)); float g=max(0.,1.-r); float t=mix(.2+.8*pow(z,1.4),1.,en); o=(c.rgb*(pow(g,2.2)*1.5*(.75+.5*n))+mix(c.rgb,vec3(1.),.75)*pow(g,7.)*7.)*t; }
          gl_FragColor=vec4(o,1.);` + TONE })); this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m);
  }
  begin() { this.k = 0; }
  /** p: nozzle. d: unit vector pointing away from the nozzle. */
  add(p, d, width, len, r, g, b, kind = 0) { const i = this.k; if (i >= this.n) return; this.k++; this.P.setXYZW(i, p.x, p.y, p.z, width); this.D.setXYZW(i, d.x, d.y, d.z, len); this.C.setXYZW(i, r, g, b, kind); }
  end() { this.g.instanceCount = this.k; this.m.visible = this.k > 0; if (!this.k) return; for (const a of [this.P, this.D, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.k * a.itemSize); a.needsUpdate = true; } }
}
