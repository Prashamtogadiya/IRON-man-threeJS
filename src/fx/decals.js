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
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { time: air.time, uNz: far.uNz, uSky3: far.uAmb },
      // iP: place, size. iN: which way the surface faces, seed. iC: colour of the glow, how molten. iL: birth, life
      vertexShader: 'attribute vec4 iP,iN,iC; attribute vec2 iL; uniform float time; varying vec2 u; varying vec4 vC; varying float k_,sd,age; void main(){ float t=time-iL.x,k=t/iL.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } u=position.xy; k_=k; age=t; sd=iN.w; vC=iC; vec3 n=iN.xyz, x=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)), y=cross(n,x); float c=cos(sd),s=sin(sd); vec2 p=mat2(c,s,-s,c)*position.xy*iP.w; gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+x*p.x+y*p.y,1.); }',
      fragmentShader: `uniform vec3 uSky3; varying vec2 u; varying vec4 vC; varying float k_,sd,age; ${NZ}
        vec2 hs(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
        vec2 split(vec2 p, float r, float seed, float N){ vec2 g=vec2((atan(p.y,p.x)/6.28319+.5)*N, log(max(r,.02))*N*.159155+seed*3.)+(vec2(vn(p*17.+seed),vn(p*17.+seed+7.))-.5)*.2, i=floor(g), f=g-i, va=vec2(9.), vb=vec2(9.), ia=vec2(0.), ib=vec2(0.); float d1=99., d2=99.;
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)), c=i+o; c.x=mod(c.x+N,N); vec2 v=o+.12+.76*hs(c+floor(seed*40.))-f; float d=dot(v,v); if(d<d1){ d2=d1; vb=va; ib=ia; d1=d; va=v; ia=c; } else if(d<d2){ d2=d; vb=v; ib=c; } }
          return vec2(dot(.5*(va+vb),normalize(vb-va))*r*6.28319/N, hs(ia+ib+3.).x); }
        void main(){ float r=length(u), a=atan(u.y,u.x); float n=vn(u*4.+sd)*.6+vn(u*11.+sd)*.4, ray=vn(vec2(a*5.+sd,r*1.2)); float m=1.-smoothstep(.25,1.,r+(n-.5)*.5+(ray-.5)*.55*(1.-vC.a)); if(m<.01) discard; float out_=1.-smoothstep(.6,1.,k_);
        float cr=1.-smoothstep(0.,.09,abs(vn(u*3.4+sd*2.)-.5)); vec3 hot=vC.rgb*cr*m*exp(-age*1.15)*4.; float q=(1.-smoothstep(.1,.86,r+(n-.5)*.3))*exp(-age*.62); if(vC.a>1.5){ float ice=step(2.5,vC.a); vec2 e=split(u,r,sd,11.), h=split(u,r,sd*1.7+2.,27.); float keep=smoothstep(0.,.14,e.y-smoothstep(.14,1.,r)*1.02), w=(.0115*(1.-r)+.0022)*(.35+1.2*n)*keep, k3=smoothstep(0.,.2,h.y-smoothstep(.05,.8,r)); float ln=max((1.-smoothstep(w*.4,w,e.x))*keep,(1.-smoothstep(.0012,.0032,h.x))*k3*.75), rim=(1.-smoothstep(w,w*3.,e.x))*keep*.26; float grit=vn(u*34.+sd), pit=(1.-smoothstep(.2,.46,r+(n-.5)*.5))*.8; vec3 dirt=mix(mix(vec3(.05,.044,.038),vec3(.17,.15,.125),grit*.6+n*.4),mix(vec3(.3,.52,.64),vec3(.8,.9,.96),grit),ice); pit*=1.-.55*ice; float lum=clamp(dot(uSky3,vec3(.95)),.16,1.); gl_FragColor=vec4(lum*mix(mix(mix(vec3(.3,.27,.23),vec3(.6,.8,.9),ice),dirt,step(rim,pit)),mix(vec3(.012,.011,.01),vec3(.9,.97,1.),ice),ln),max(ln*.95,max(rim,pit))*out_*(1.-smoothstep(.9,1.,r))); } else { vec3 melt=vec3(1.,.2,.03)*smoothstep(.04,.45,q)*1.5+vec3(1.,.55,.12)*smoothstep(.3,.75,q)*2.4+vec3(1.,.9,.7)*smoothstep(.62,1.,q)*4.; gl_FragColor=vec4(mix(hot,melt*(.6+.8*n),vC.a),m*mix(.74,.82,vC.a)*out_); } }`.replace(/}$/, TONE) }));
    this.m.frustumCulled = false; this.m.renderOrder = 4; this.m.onAfterRender = () => (this.drawn = true); scene.add(this.m);
  }
  add(p, nx, ny, nz, r, c, life, melt = 0) { const i = this.i, A = this.a; this.i = (i + 1) % this.n; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.top = Math.max(this.top, i + 1); A.iP.setXYZW(i, p.x, p.y, p.z, r); A.iN.setXYZW(i, nx, ny, nz, Math.random() * 6.283); A.iC.setXYZW(i, c.r, c.g, c.b, melt); A.iL.setXY(i, air.time.value, life); }
  flush() { this.geo.instanceCount = this.top; this.m.visible = this.top > 0; send(this); }
  clear() { this.a.iL.array.fill(-999); this.lo = 0; this.hi = this.n - 1; this.i = 0; }
}
