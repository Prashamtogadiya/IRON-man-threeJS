import * as THREE from 'three';
import { far } from '../../world/sunshadow.js';
import { NZ, TONE } from '../../fx/smoke.js';
import { ease, rand, smooth } from '../../core/util.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), Z1 = new THREE.Vector3(0, 0, 1);
/** What is behind it: open space, seen through a hole whose edge burns. */
const space = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNz: far.uNz, time: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv*2.-1.; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: `varying vec2 u; varying vec3 w; uniform float time,k; ${NZ} float star(vec2 p,float s){ vec2 i=floor(p*s), f=fract(p*s)-.5; float h=fract(sin(dot(i,vec2(12.98,78.23)))*43758.5); vec2 o=vec2(fract(h*37.1),fract(h*91.7))-.5; float d=length(f-o*.7); return step(.72,h)*smoothstep(.16,.0,d)*(h-.6)*4.; }
  void main(){ float r=length(u), a=atan(u.y,u.x); vec2 rn=vec2(cos(a),sin(a)); float n=vn(rn*3.1+vec2(time*.7,-time*.5))*.6+vn(rn*9.+vec2(-time*1.3,time))*.4, e=.84+(n-.5)*.22; if(r>1.) discard;
  vec3 d=normalize(w); vec2 q=d.xz/(1.25+abs(d.y))+vec2(time*.004,0.); float neb=vn(q*3.+1.7)*.6+vn(q*7.+vec2(4.,time*.02))*.4, n2=vn(q*5.+9.); vec3 c=mix(vec3(.004,.006,.018),vec3(.16,.05,.3),smoothstep(.45,.85,neb))+vec3(.02,.16,.24)*smoothstep(.55,.9,n2)+vec3(.5,.17,.05)*pow(smoothstep(.5,1.,neb*n2*1.9),2.); c+=vec3(1.4,1.5,1.8)*(star(q,38.)+star(q+3.1,83.)*.6);
  float in_=smoothstep(e,e-.03,r), rim=exp(-abs(r-e)*26.)+.13*exp(-abs(r-e)*10.); c=c*in_*(.6+.4*k)+(vec3(3.2,1.15,.28)*rim+vec3(1.2,.28,.05)*in_*pow(r,12.)*n*n*2.)*k+vec3(3.,2.,1.2)*max(0.,k-1.6)*in_*.35; gl_FragColor=vec4(c,max(in_,clamp(rim*1.6,0.,1.)*smoothstep(1.,.93,r)));` + TONE });
/** A round hole in the sky. at: middle, n: the way it faces, r: radius of the opening. */
export class Rift {
  constructor(parent) { this.pm = space(); this.m = new THREE.Mesh(new THREE.CircleGeometry(1.2, 72), this.pm); this.m.renderOrder = 5; this.m.visible = false; parent.add(this.m); this.p = new THREE.Vector3(); this.n = new THREE.Vector3(0, 1, 0); this.open = 0; this.to = 0; this.r = 1; }
  start(p, n, r) { this.p.copy(p); this.n.copy(n).normalize(); this.r = r; this.m.position.copy(p); this.m.quaternion.setFromUnitVectors(Z1, this.n); this.open = 0.01; this.to = 1; }
  close() { this.to = 0; }
  hide() { this.open = this.to = 0; this.m.visible = false; }
  flare(k = 7) { this.pm.uniforms.k.value = k; }
  tick(dt) { if (this.open <= 0) return; this.open = Math.max(0, Math.min(1, this.open + dt * (this.to ? 0.7 : -1.1))); }
  draw(g, dt, t) {
    const on = (this.m.visible = this.open > 0); if (!on) return; const { pm } = this, s = Math.max(0.01, smooth(this.open) * (1 + 0.02 * Math.sin(t * 5))) * this.r; this.m.renderOrder = (g.world.clouds?.mesh.renderOrder ?? -1) + 0.3; pm.uniforms.time.value = t; pm.uniforms.k.value += (1.1 + 0.3 * Math.sin(t * 7) - pm.uniforms.k.value) * ease(2, dt); this.m.scale.setScalar(s);
    if (dt > 0 && this.to && Math.random() < (this.wild ?? 0.35)) { a.randomDirection().cross(this.n).normalize().multiplyScalar(s * 1.14).add(this.p); b.randomDirection().multiplyScalar(rand(5, 15)).add(a); g.fx.bolt(a.clone(), b, 0xffa060, 0.18); }
  }
}
