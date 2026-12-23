import * as THREE from 'three';
import { NOISE } from '../world/shaders.js';
import { blade } from '../player/plates.js';
import { buildParts } from '../core/util.js';
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', v = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const add = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });

/** Lightning: a ribbon that faces the camera and re-forks many times a second. */
export const boltMaterial = () => add({ uniforms: { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Color() }, k: { value: 0 }, seed: { value: 0 } },
  vertexShader: `uniform vec3 a,b; uniform float k,seed; varying float s; ${NOISE} float j(float t,float o){ float f=floor(k*14.)*7.3+seed+o; return (vn(vec2(t*7.,f))-.5)*1.5+(vn(vec2(t*23.,f+3.))-.5)*.7+(vn(vec2(t*61.,f+9.))-.5)*.28; }
    void main(){ float t=position.x; vec3 d=b-a; float l=length(d); vec3 n=normalize(d), x=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))), y=cross(n,x); float e=sin(t*3.14159)*min(l*.16,l>150.?15.:3.2); vec3 p=a+d*t+(x*j(t,0.)+y*j(t,40.))*e; vec4 m=viewMatrix*vec4(p,1.); vec3 vn_=normalize((viewMatrix*vec4(n,0.)).xyz); vec2 o=normalize(vec2(-vn_.y,vn_.x)+1e-4); m.xy+=o*position.y*(.17+l*.0035); s=position.y; gl_Position=projectionMatrix*m; }`,
  fragmentShader: 'uniform vec3 c; uniform float k; varying float s; void main(){ float f=max(0.,1.-abs(s)); gl_FragColor=vec4((c*pow(f,2.)*1.6+vec3(1.)*pow(f,9.)*4.)*(1.-k)*(1.-k),1.);' + TONE });
export function boltGeometry() { const n = 48, p = [], ix = []; for (let i = 0; i <= n; i++) p.push(i / n, -1, 0, i / n, 1, 0); for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
/** Ground warning that fills up; the hit lands when it is full. */
export const zoneMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ float r=length(u); if(r>1.) discard; float e=smoothstep(.93,.96,r), f=step(r,k)*.24+smoothstep(.05,0.,abs(r-k))*.5; float t=.5+.5*sin(atan(u.y,u.x)*24.); gl_FragColor=vec4(c*1.5,max(e*(.55+.45*t),f)*.8);' + TONE });

/** Shield bubble, black hole, orbital column and wing drones. One of each is enough. */
export class PowerFX {
  constructor(scene) {
    this.scene = scene; const vs = 'varying vec3 n,e,q; void main(){ q=position; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }';
    const mk = (g, m) => { const o = new THREE.Mesh(g, m); o.visible = false; o.frustumCulled = false; o.renderOrder = 8; scene.add(o); return o; };
    this.shield = mk(new THREE.IcosahedronGeometry(1.5, 4), add({ side: THREE.FrontSide, uniforms: { c: { value: new THREE.Color() }, time: { value: 0 }, k: { value: 1 }, hot: { value: 0 } }, vertexShader: vs, fragmentShader: `varying vec3 n,e,q; uniform vec3 c; uniform float time,k,hot; ${NOISE}
      float hx(vec2 p){ p*=vec2(1.,1.1547); vec2 a=mod(p,1.)-.5,b=mod(p+vec2(.5),1.)-.5; vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); return max(g.x*.5+g.y*.866,g.x); }
      void main(){ float f=max(0.,1.-abs(dot(normalize(n),normalize(e)))); vec3 d=normalize(q); vec2 s=vec2(atan(d.z,d.x)*3.2,d.y*5.); float h=smoothstep(.42,.49,hx(s)); float w=pow(.5+.5*sin(d.y*7.-time*6.),8.); gl_FragColor=vec4((c*(pow(f,2.6)*1.5+h*(.1+.45*w)+w*.05)+vec3(1.)*hot*(.25+h*.6+pow(f,2.)))*k,1.);` + TONE }));
    this.hole = mk(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec3 n,e,q; void main(){ float f=max(0.,1.-abs(dot(normalize(n),normalize(e)))); gl_FragColor=vec4(vec3(.62,.38,1.)*pow(f,5.)*3.,1.);' + TONE }));
    this.disc = mk(new THREE.RingGeometry(1.15, 4.6, 72, 6), add({ uniforms: { time: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 q; uniform float time,k; ${NOISE} void main(){ float r=length(q),a=atan(q.y,q.x); float sw=a+time*7./(r*.5+.4)+r*1.4; float n=vn(vec2(cos(sw),sin(sw))*3.+r*1.3)*.6+vn(vec2(cos(sw*2.),sin(sw*2.))*4.+r*4.)*.4; float t=smoothstep(4.6,1.15,r); gl_FragColor=vec4(mix(vec3(.3,.12,1.),vec3(1.,.78,.6),t*t)*pow(n,1.7)*t*k*4.2,1.);` + TONE }));
    const cy = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); cy.translate(0, 0.5, 0);
    this.column = mk(cy, add({ uniforms: { time: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec3 n,e; varying vec2 u; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', fragmentShader: `varying vec3 n,e; varying vec2 u; uniform float time,k; ${NOISE} void main(){ vec3 N=normalize(n),E=normalize(e); float f=abs(dot(normalize(N.xz+1e-4),normalize(E.xz+1e-4))); float a=vn(vec2(u.x*22.,u.y*60.+time*32.))*.6+vn(vec2(u.x*50.,u.y*160.+time*70.))*.4; gl_FragColor=vec4((vec3(.32,.78,1.)*pow(f,1.6)*(.25+.9*a)+vec3(1.)*smoothstep(.8,.97,f)*1.5)*k*smoothstep(1.,.7,u.y),1.);` + TONE }));
    const body = buildParts([blade([[0.3, 0], [0.05, 0.07], [-0.2, 0.05], [-0.24, 0], [-0.2, -0.05], [0.05, -0.05]], 0.12, 0, [0, 0, 0], [0, 0, 0], 0.012), blade([[0.12, 0.012], [-0.16, 0.012], [-0.22, -0.012], [0.02, -0.012]], 0.52, 1, [0, 0.0, 0], [0, 0, 0], 0.004), blade([[-0.08, 0.05], [-0.18, 0.17], [-0.25, 0.17], [-0.2, 0.05]], 0.02, 1, [0, 0, 0])], [0x8a1318, 0xd9a13a]);
    this.dmat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.35, envMapIntensity: 1.4 }); this.dg = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(3) });
    this.drones = [0, 1].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(body, this.dmat)); const l = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.dg); l.position.set(0, 0, 0.27); g.add(l); const e = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.02), this.dg); e.position.set(0, 0, -0.24); g.add(e); g.visible = false; scene.add(g); return g; });
  }
  hide() { for (const o of [this.shield, this.hole, this.disc, this.column, ...this.drones]) o.visible = false; }
  update(dt, ab, p, cam) {
    const S = this.shield, U = S.material.uniforms; S.visible = ab.shield > 0; if (S.visible) { S.position.copy(p.rpos); S.position.y += 0.05; U.c.value.set(p.suit.glowHex); U.time.value += dt; U.k.value = Math.min(1, ab.shield * 3); U.hot.value = Math.max(ab.parry * 1.6, (this.hitT = Math.max(0, (this.hitT ?? 0) - dt * 4))); S.scale.setScalar(1 + 0.12 * Math.max(0, ab.parry)); }
    const W = ab.well; this.hole.visible = this.disc.visible = !!W; if (W) { const k = Math.min(1, (3.4 - W.t) * 4) * Math.min(1, W.t * 5 + 0.1) * (1 + Math.sin(W.t * 30) * 0.03); this.hole.position.copy(W.p); this.disc.position.copy(W.p); this.hole.scale.setScalar(1.6 * k); this.disc.scale.setScalar(1.75 * k); this.disc.rotation.set(-1.15, 0.25, 0); this.disc.material.uniforms.time.value += dt; }
    const L = ab.lance; this.column.visible = !!L; if (L) { const k = L.t < 0 ? 0.12 : Math.min(1, L.t * 12) * Math.min(1, (1.35 - L.t) * 5); this.column.position.copy(L.p); this.column.scale.set(L.t < 0 ? 0.35 : 3.6 * (0.6 + 0.4 * k), 420, L.t < 0 ? 0.35 : 3.6 * (0.6 + 0.4 * k)); this.column.material.uniforms.k.value = k; this.column.material.uniforms.time.value += dt; }
    this.drones.forEach((d, i) => { d.visible = ab.droneT > 0 && !!ab.dpos; if (!d.visible) return; d.position.copy(ab.dpos[i]); d.quaternion.setFromUnitVectors(Z, v.copy(p.aimDir)); const k = Math.min(1, ab.droneT * 3); d.scale.setScalar(1.15 * k); });
  }
}
