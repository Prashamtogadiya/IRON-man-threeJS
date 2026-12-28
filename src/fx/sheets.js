import * as THREE from 'three';
import { at } from '../core/depot.js';
// Simulated explosions, smoke and clouds (Unity Labs, CC0), played back frame by frame on cards that face the camera.
export const SHEETS = { boom0: 5, boom1: 5, boom2: 5, wisp: 8, cloud: 8, fire: 8 }, sheet = {};
export async function loadSheets() { const L = new THREE.TextureLoader(); await Promise.all(Object.keys(SHEETS).map(async (k) => { if (sheet[k]) return; const t = await L.loadAsync(at(`fx/${k}.webp`)); t.colorSpace = k === 'fire' ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; sheet[k] = t; })); }
const FRAME = 'vec4 fr(sampler2D m,vec2 u,float f,float n){ f=clamp(f,0.,n*n-1.001); float a=floor(f); vec2 p=vec2(mod(a,n),floor(a/n)), q=vec2(mod(a+1.,n),floor((a+1.)/n)); u=clamp(u,.01,.99); vec4 A=texture2D(m,vec2((p.x+u.x)/n,1.-(p.y+1.-u.y)/n)), B=texture2D(m,vec2((q.x+u.x)/n,1.-(q.y+1.-u.y)/n)); return mix(A,B,f-a); }';
/** One explosion. The fire can be recoloured, so rift blasts burn violet and missiles burn orange. */
export const boomMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: null }, c: { value: new THREE.Color() }, k: { value: 0 }, seed: { value: 0 }, floor_: { value: -1e4 }, sun: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 u; varying float wy; uniform float seed,floor_; void main(){ u=uv; if(fract(seed*3.7)>.5) u.x=1.-u.x; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[0].xyz), a=(fract(seed)-.5)*.9; p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*s; p.xyz-=normalize(p.xyz)*min(s*.55,length(p.xyz)*.5); wy=(cameraPosition.y+dot((viewMatrix*vec4(0.,1.,0.,0.)).xyz,p.xyz)-floor_)/(s*.22); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying vec2 u; varying float wy; uniform sampler2D m; uniform vec3 c,sun; uniform float k; ${FRAME} void main(){ vec4 t=fr(m,u,pow(k,.8)*24.,5.); if(t.a<.01) discard; float edge=smoothstep(.03,.4,t.a); vec3 s=mix(min(t.rgb,vec3(.4)),t.rgb,edge); // the pictures hold plain colours, so the thin rim needs no help
    float fire=clamp((s.r-s.b)*1.5,0.,1.), heat=dot(s,vec3(.4,.4,.2)); float cw=clamp((c.r-c.b)*2.,0.,1.); vec3 own=pow(s,vec3(1.25))*2.3, alt=mix(c*c*.5,mix(c,vec3(1.),.55)*2.2,smoothstep(.12,.75,heat))*(.35+heat*1.3); vec3 f=mix(alt,own,cw)+vec3(1.)*smoothstep(.9,1.,s.b)*1.2*(1.-k); vec3 smoke=(s*.9+.02)*sun; gl_FragColor=vec4(mix(smoke,f,max(fire,smoothstep(.88,1.,s.b))),t.a*edge*(1.-smoothstep(.36,.8,k))*smoothstep(0.,1.6,wy));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
/** Many soft cards in one draw call: clouds to fly through, street mist, steam. at: [x,y,z,size]. */
export function cards(list, { map, color, dark = 0.5, rise = 0, fade = 60, far = 1400, opacity = 1, drift = 0, speed = 4 }) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.instanceCount = list.length;
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(0, 4))), 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: sheet[map] }, c: { value: new THREE.Color(color) }, time: { value: 0 }, vis: { value: 1 }, fogC: { value: new THREE.Color() } },
    vertexShader: `attribute vec4 iP; varying vec2 u; varying float o,fr_,hz; uniform float time; float h(float x){ return fract(sin(x*91.7)*4375.5); } void main(){ u=uv; float s=h(iP.x+iP.z), l=fract(time*${(rise / 10).toFixed(3)}+s); vec3 w=iP.xyz+vec3(time*${drift.toFixed(2)},${rise ? 'l*iP.w*3.2' : '0.'},0.); ${drift ? 'w.x=mod(w.x+1500.,3000.)-1500.;' : ''} vec4 p=viewMatrix*vec4(w,1.); float d=length(p.xyz), z=iP.w${rise ? '*(.4+l*1.1)' : ''}, a=s*6.283; p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*z*vec2(1.${drift ? '35' : ''},1.${drift ? '*.8' : ''}); o=smoothstep(${(fade * 0.12).toFixed(1)},${fade.toFixed(1)},d)*(1.-smoothstep(${(far * 0.6).toFixed(1)},${far.toFixed(1)},d))${rise ? '*sin(l*3.1416)' : ''}*${opacity.toFixed(2)}; hz=smoothstep(${(far * 0.25).toFixed(1)},${far.toFixed(1)},d); fr_=mod(time*${speed.toFixed(1)}+s*63.,63.); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec2 u; varying float o,fr_,hz; uniform sampler2D m; uniform vec3 c,fogC; uniform float vis; ${FRAME} void main(){ if(o*vis<.004) discard; vec4 t=fr(m,u,fr_,8.); float l=clamp(t.r/max(t.a,.05)*1.7,0.,1.); gl_FragColor=vec4(mix(c*mix(${dark.toFixed(2)},1.,l),fogC,hz*.8),t.a*o*vis);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 51; return mesh;
}
