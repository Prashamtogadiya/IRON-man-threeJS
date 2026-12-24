import * as THREE from 'three';
import { NZ, TONE, send } from './smoke.js';
import { far } from '../world/sunshadow.js';
import { air } from './smoke.js';
const quad = new THREE.PlaneGeometry(2, 2);
/** Marks left on walls and ground: soot from blasts, and metal or stone melted by the beam that glows white, then orange, then red as it cools. All in one draw call. */
export class Decals {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.top = 0; this.lo = n; this.hi = -1; const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = 0; this.a = {};
    for (const [k, s] of [['iP', 4], ['iN', 4], ['iC', 4], ['iL', 2]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.a[k] = a; }
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { time: air.time, uNz: far.uNz },
      // iP: place, size. iN: which way the surface faces, seed. iC: colour of the glow, how molten. iL: birth, life
      vertexShader: 'attribute vec4 iP,iN,iC; attribute vec2 iL; uniform float time; varying vec2 u; varying vec4 vC; varying float k_,sd,age; void main(){ float t=time-iL.x,k=t/iL.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } u=position.xy; k_=k; age=t; sd=iN.w; vC=iC; vec3 n=iN.xyz, x=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)), y=cross(n,x); float c=cos(sd),s=sin(sd); vec2 p=mat2(c,s,-s,c)*position.xy*iP.w; gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+x*p.x+y*p.y,1.); }',
      fragmentShader: `varying vec2 u; varying vec4 vC; varying float k_,sd,age; ${NZ} void main(){ float r=length(u), a=atan(u.y,u.x); float n=vn(u*4.+sd)*.6+vn(u*11.+sd)*.4, ray=vn(vec2(a*5.+sd,r*1.2)); float m=1.-smoothstep(.25,1.,r+(n-.5)*.5+(ray-.5)*.55*(1.-vC.a)); if(m<.01) discard; float out_=1.-smoothstep(.6,1.,k_);
        float cr=1.-smoothstep(0.,.09,abs(vn(u*3.4+sd*2.)-.5)); vec3 hot=vC.rgb*cr*m*exp(-age*1.15)*4.; float q=(1.-smoothstep(.1,.86,r+(n-.5)*.3))*exp(-age*.62); if(vC.a>1.5){ float w1=(vn(vec2(r*3.+sd,a*1.2))-.5)*.85+(vn(u*9.+sd)-.5)*.16, s1=abs(fract((a+w1)*1.7507+sd)-.5), s2=abs(fract(r*2.6+vn(vec2(a*1.9+sd,3.))*1.3)-.5); float ln=(1.-smoothstep(0.,.05*(1.1-r)+.012,s1*r))*step(.12,r), rg=(1.-smoothstep(.01,.045,s2))*step(.45,vn(vec2(a*2.6,sd+floor(r*2.6))))*.8; float k2=max(ln,rg)*(1.-smoothstep(.55,1.,r+(n-.5)*.4)); float pit=1.-smoothstep(.3,.5,r+(n-.5)*.4); gl_FragColor=vec4(mix(vec3(.018,.017,.016),vec3(.075,.068,.06),pit*smoothstep(.3,.7,n)),max(k2*.92,pit*.93)*out_); } else { vec3 melt=vec3(1.,.2,.03)*smoothstep(.04,.45,q)*1.5+vec3(1.,.55,.12)*smoothstep(.3,.75,q)*2.4+vec3(1.,.9,.7)*smoothstep(.62,1.,q)*4.; gl_FragColor=vec4(mix(hot,melt*(.6+.8*n),vC.a),m*mix(.74,.82,vC.a)*out_); } }`.replace(/}$/, TONE) }));
    this.m.frustumCulled = false; this.m.renderOrder = 4; this.m.onAfterRender = () => (this.drawn = true); scene.add(this.m);
  }
  add(p, nx, ny, nz, r, c, life, melt = 0) { const i = this.i, A = this.a; this.i = (i + 1) % this.n; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.top = Math.max(this.top, i + 1); A.iP.setXYZW(i, p.x, p.y, p.z, r); A.iN.setXYZW(i, nx, ny, nz, Math.random() * 6.283); A.iC.setXYZW(i, c.r, c.g, c.b, melt); A.iL.setXY(i, air.time.value, life); }
  flush() { this.geo.instanceCount = this.top; this.m.visible = this.top > 0; send(this); }
  clear() { this.a.iL.array.fill(-999); this.lo = 0; this.hi = this.n - 1; this.i = 0; }
}
