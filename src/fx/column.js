import * as THREE from 'three';
import { NZ, TONE } from './smoke.js';
import { far } from '../world/sunshadow.js';
// A smoke column of a large fire, one card each: it climbs in billows that grow with height, widens, and bends with the wind.
/** list: [x, y, z, size]. Uniforms time and fogC are set from outside. */
export function smokeColumns(list, { color = 0x2a1c18, glow = 0xff6a20, height = 95, wind = 0.55, near = 200, reach = 1500, sun = [0, 1, 0], light = 0xffa060 } = {}) {
  if (!list.length) return null; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, fogC: { value: new THREE.Color() }, c: { value: new THREE.Color(color) }, hot: { value: new THREE.Color(glow) }, lc: { value: new THREE.Color(light) }, sd: { value: new THREE.Vector3(...sun).normalize() }, uNz: far.uNz },
    vertexShader: `attribute vec4 iB; uniform vec3 sd; varying vec2 q; varying float s_,f_,r_,w_; void main(){ s_=fract(iB.x*.137+iB.z*.071)*50.; q=position.xy; float H=${height.toFixed(1)}*iB.w; vec3 to=cameraPosition-iB.xyz; vec2 d=normalize(to.xz+1e-4); vec3 R=vec3(d.y,0.,-d.x); r_=dot(R,sd); w_=dot(R,vec3(.8,0.,.6))*${wind.toFixed(2)}; float W=H*.62; vec3 p=iB.xyz+R*q.x*W+vec3(0.,q.y*H,0.); vec4 v=viewMatrix*vec4(p,1.); f_=smoothstep(${near.toFixed(1)},${reach.toFixed(1)},-v.z); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 q; varying float s_,f_,r_,w_; uniform float time; uniform vec3 fogC,c,hot,lc; ${NZ}
      float bil(vec2 p){ vec2 w=vec2(vn(p*.7+3.),vn(p*.7+11.))-.5; p+=w*1.1; float a=1.-abs(vn(p)*2.-1.), b=1.-abs(vn(p*2.1+5.)*2.-1.), d=vn(p*4.7+9.), e=vn(p*10.3+2.); return a*.42+b*.28+d*.2+e*.1; }
      void main(){ float h=q.y, l=log(h*9.+.55), t=time*.42; float mid=w_*pow(h,1.45)+(vn(vec2(l*1.7-t*.8,s_))-.5)*.3*h, wd=mix(.035,.42,pow(h,.72)); float x=(q.x-mid)/wd; if(abs(x)>1.9) discard;
        vec2 p=vec2(x*1.15+s_,l*2.7-t*1.9); float n=bil(p), n2=bil(p+vec2(r_>0.?.16:-.16,.13)); float d=smoothstep(.02,.42,1.08-abs(x)+(n-.62)*1.5); d*=smoothstep(1.,.55,h+(n-.5)*.35)*smoothstep(0.,.012,h); if(d<.01) discard;
        float li=clamp(.42+(n-n2)*2.6+x*r_*.3,0.,1.); vec3 k=c*(.35+1.5*li*n)+lc*c*li*li*1.6; float fire=exp(-h*15.)*smoothstep(.35,.8,n); k+=hot*fire*1.5; k=mix(k,fogC,f_*.85+.12*h); gl_FragColor=vec4(k,d*mix(.95,.55,h)*(1.-f_*.35)); ` + TONE });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 51.5; return o;
}
