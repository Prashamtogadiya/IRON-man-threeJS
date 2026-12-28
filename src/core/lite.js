import * as THREE from 'three';
import { mood } from '../world/mood.js';
import { clock } from '../fx/haze.js';
// The picture on Low. The world is drawn once into a small buffer that keeps bright light bright, then one pass makes the finished picture of it:
// glow, film colours, sharpening and enlarging. So the shaders of the world are needed in one version only, and the size of the drawing can change without the canvas changing.
const FULL = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
const val = (value) => ({ value });
const DOWN = (first) => `varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,u+px*vec2(-1.,-1.)).rgb+texture2D(t,u+px*vec2(1.,-1.)).rgb+texture2D(t,u+px*vec2(-1.,1.)).rgb+texture2D(t,u+px).rgb; c*=.25; ${first ? 'c=min(max(c,vec3(0.)),vec3(60.)); float l=dot(c,vec3(.2126,.7152,.0722)); c*=smoothstep(1.,1.25,l);' : ''} gl_FragColor=vec4(c,1.); }`;
const UP = 'varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=(texture2D(t,u+px*vec2(-1.,0.)).rgb+texture2D(t,u+px*vec2(1.,0.)).rgb+texture2D(t,u+px*vec2(0.,1.)).rgb+texture2D(t,u+px*vec2(0.,-1.)).rgb)*.18+(texture2D(t,u+px*.7).rgb+texture2D(t,u-px*.7).rgb)*.14; gl_FragColor=vec4(c*.9,1.); }';
const LOOK = `varying vec2 u; uniform sampler2D t,b; uniform vec2 px; uniform float ex,sharp,clock; uniform vec3 uLo,uHi;
  float lum(vec3 c){ float l=dot(max(c,vec3(0.)),vec3(.25,.6,.15))*ex; return l/(l+.6); }
  vec3 aces(vec3 c){ c*=ex/.6; c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,d=c*(.983729*c+.432951)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/d),0.,1.); }
  void main(){ vec3 c=texture2D(t,u).rgb; float e=lum(c),n=lum(texture2D(t,u+vec2(0.,px.y)).rgb),s=lum(texture2D(t,u-vec2(0.,px.y)).rgb),r=lum(texture2D(t,u+vec2(px.x,0.)).rgb),l=lum(texture2D(t,u-vec2(px.x,0.)).rgb);
    float lo=min(e,min(min(n,s),min(r,l))),hi=max(e,max(max(n,s),max(r,l))),w=-sharp*sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.)),f=clamp((e+(n+s+r+l)*w)/(1.+4.*w),0.,1.); c=max(c,vec3(0.))*clamp(f/max(e,.002),.4,2.2);
    c+=texture2D(b,u).rgb*.7; c*=smoothstep(.8,.2237,distance(u,vec2(.5))*.7); c=aces(c); c+=(dot(c,vec3(1./3.))-c)*.06; vec3 g=pow(c,vec3(1./2.2)); g=clamp((g-.5)*1.06+.5,0.,1.);
    float k=dot(g,vec3(.3,.59,.11)); g+=uLo*(1.-smoothstep(.05,.55,k))*smoothstep(0.,.1,k)+uHi*smoothstep(.35,.95,k); vec2 q=gl_FragCoord.xy+floor(clock*24.)*vec2(7.13,3.71); g+=(fract(sin(dot(mod(q,vec2(613.,547.)),vec2(12.9898,78.233)))*43758.5453)-.5)*.016; gl_FragColor=vec4(g,1.); }`;

export class Lite {
  constructor(renderer, samples = 0) {
    this.r = renderer; const packed = renderer.extensions.has('EXT_color_buffer_float'), kind = packed ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }, make = (o) => new THREE.WebGLRenderTarget(4, 4, { ...kind, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, ...o });
    this.target = make({ depthBuffer: true, samples }); this.small = [0, 1, 2, 3].map(() => make()); this.first = pass(DOWN(true), { t: val(null), px: val(new THREE.Vector2()) }); this.down = pass(DOWN(false), { t: val(null), px: val(new THREE.Vector2()) }); this.up = pass(UP, { t: val(null), px: val(new THREE.Vector2()) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.look = pass(LOOK, { t: val(this.target.texture), b: val(this.small[0].texture), px: val(new THREE.Vector2()), ex: val(1), sharp: val(0.14), clock, uLo: mood.lo, uHi: mood.hi }); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.look); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(this.quad); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  /** Size of the drawing, in pixels. The canvas keeps its own. */
  size(w, h) { w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.target.setSize(w, h); this.small.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))); }
  draw(m, from, to, k) { const T = m.uniforms; if (T.t) T.t.value = from.texture; T.px.value.set(k / from.width, k / from.height); this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.eye); }
  render(scene, camera) {
    const { r, target, small } = this, auto = r.autoClear; r.setRenderTarget(target); r.render(scene, camera); r.autoClear = false;
    this.draw(this.first, target, small[0], 1); for (let i = 1; i < small.length; i++) this.draw(this.down, small[i - 1], small[i], 1); for (let i = small.length - 1; i > 0; i--) this.draw(this.up, small[i], small[i - 1], 1.4);
    this.look.uniforms.ex.value = r.toneMappingExposure; this.draw(this.look, target, null, 1); r.autoClear = auto;
  }
  dispose() { for (const x of [this.target, ...this.small, this.first, this.down, this.up, this.look, this.quad.geometry]) x.dispose(); }
}
