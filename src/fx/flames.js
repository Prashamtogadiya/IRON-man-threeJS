import * as THREE from 'three';
import { air, TONE } from './smoke.js';
import { sheet } from './sheets.js';
const quad = new THREE.PlaneGeometry(2, 2), M = { value: null };

/** Flames that stay in one place, from a real fire simulation (tools/fire.py): 64 pictures in a loop, seen from two sides. begin(), add(...) for each, end(). */
export class Flames {
  constructor(parent, n = 64) {
    this.n = n; this.k = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = 0; const at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at('iP'); this.L = at('iL');
    // iP: foot of the flame, half its width. iL: which way it reaches, how strong. Small flames flicker fast, tall ones roll slowly.
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: air.time, m: M, sky: air.sky },
      vertexShader: `attribute vec4 iP,iL; varying vec2 q; varying vec3 f_; varying float k_; uniform float time; void main(){ float sd=fract(iP.x*.731+iP.z*.377+iP.y*.13+iP.w*.917); q=position.xy*.5+.5; if(fract(sd*7.3)>.5) q.x=1.-q.x; k_=iL.w; float len=length(iL.xyz), tall=len+iP.w*.9; vec3 d=iL.xyz/max(len,.001); float n=mod(time*clamp(34./sqrt(tall),9.,40.)+sd*640.,64.); f_=vec3(floor(n),mod(floor(n)+1.,64.),fract(n)+step(.5,fract(sd*3.1))*10.);
        vec4 f=viewMatrix*vec4(iP.xyz,1.); vec3 dv=(viewMatrix*vec4(d,0.)).xyz; float l=length(dv.xy); vec2 u=l>.03?dv.xy/l:vec2(0.,1.); float z=position.y*.5+.5; vec4 p=f; p.xyz+=dv*tall*z*step(.4,l); p.xy+=u*(z*tall*max(0.,.62-l)-iP.w*(.12+.7*max(0.,.62-l)))+vec2(u.y,-u.x)*position.x*iP.w*1.45; p.xyz-=normalize(f.xyz)*iP.w*.4; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 q; varying vec3 f_; varying float k_; uniform sampler2D m; uniform vec3 sky; vec3 at_(float i,float s){ vec2 c=vec2(mod(i,8.)+s*8.,floor(i/8.)); vec2 u=vec2(clamp(q.x,.012,.988),clamp(.13+q.y*.87,.012,.988)); return texture2D(m,vec2((c.x+u.x)/16.,1.-(c.y+1.-u.y)/8.)).rgb; }
        void main(){ float s=step(5.,f_.z), k=f_.z-s*10.; vec3 t=mix(at_(f_.x,s),at_(f_.y,s),k); float x=q.x*2.-1., foot=smoothstep(0.,.2,q.y-x*x*.34+.02), cut=(1.-clamp(k_,0.,1.))*.75, f=smoothstep(cut+.02,cut+.5,t.r)*foot, so=t.b*(1.-f)*.55*clamp(k_*1.4,0.,1.)*smoothstep(1.,.7,q.y); float a=f*.96+so; if(a<.012) discard;
        float h=clamp(t.r*foot*.72+t.g*.34-.12,0.,1.); vec3 c=mix(vec3(.3,.018,.002),vec3(1.35,.24,.018),smoothstep(.04,.38,h)); c=mix(c,vec3(2.3,.72,.075),smoothstep(.36,.7,h)); c=mix(c,vec3(3.1,1.45,.3),smoothstep(.7,1.,h)); gl_FragColor=vec4((c*f+(sky*.12+vec3(.07,.022,.006))*so)/a,a);` + TONE })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.visible = false; parent.add(this.m);
  }
  begin() { this.k = 0; M.value = sheet.fire ?? null; }
  add(p, size, x, y, z, k = 1) { const i = this.k; if (i >= this.n || k < 0.03) return; this.k++; this.P.setXYZW(i, p.x, p.y, p.z, size); this.L.setXYZW(i, x, y, z, k); }
  end() { this.geo.instanceCount = this.k; this.m.visible = this.k > 0 && !!M.value; if (this.k) for (const a of [this.P, this.L]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.k * 4); a.needsUpdate = true; } }
}
/** Fires that burn for a moment wherever something is alight. The same place asked for again keeps burning; otherwise it dies down. */
export class Blazes {
  constructor(scene, n = 56) { this.f = new Flames(scene, n); this.list = []; this.n = n; }
  at(p, s, d = 0.7) { let o = null, l = (0.7 * s) ** 2; for (const b of this.list) { const q = b.p.distanceToSquared(p); if (q < l) { l = q; o = b; } } if (o) { o.left = Math.max(o.left, d); o.to = Math.max(o.to * 0.98, s); return; } if (this.list.length >= this.n) return; this.list.push({ p: p.clone(), s: s * 0.4, to: s, left: d, k: 0, w: 0.8 + Math.random() * 0.4 }); }
  render(dt) { this.f.begin(); let j = 0; for (const b of this.list) { b.left -= dt; b.k += ((b.left > 0 ? 1 : 0) - b.k) * Math.min(1, dt * (b.left > 0 ? 7 : 3.4)); b.s += (b.to - b.s) * Math.min(1, dt * 5); if (b.left < 0 && b.k < 0.06) continue; this.list[j++] = b; this.f.add(b.p, b.s, 0, b.s * 2.3 * b.w, 0, b.k); } this.list.length = j; this.f.end(); }
  clear() { this.list.length = 0; this.f.begin(); this.f.end(); }
}
