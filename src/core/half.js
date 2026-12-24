import * as THREE from 'three';
// Helpers for effects drawn at half size, used by both renderers.
export const FULL = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
/** Shared shader parts: metres from the camera, a 4x4 pattern of offsets, and a half-size picture enlarged without bleeding over edges. */
export const DEEP = `uniform sampler2D tD; uniform vec2 nf; varying vec2 u; float lin(float d){ return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); }
  float b4(vec2 p){ ivec2 q=ivec2(p)&3; int x=q.x^q.y; return (float(((x&1)<<3)|((q.y&1)<<2)|((x&2))|((q.y&2)>>1))+.5)/16.; }`;
export const ENLARGE = `vec4 enlarge(sampler2D t,vec2 v,float z){ vec2 s=vec2(textureSize(t,0)), p=v*s-.5, f=fract(p); ivec2 b=ivec2(floor(p)), m=ivec2(s)-1; vec4 a=vec4(0.); float w=0.; for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1), q=clamp(b+o,ivec2(0),m); float zi=lin(texture(tD,(vec2(q)+.5)/s).r), k=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)+.002; k/=.02+abs(zi-z)/z; a+=texelFetch(t,q,0)*k; w+=k; } return a/w; }`;
const BLUR = `${DEEP} uniform sampler2D tC; void main(){ vec2 s=1./vec2(textureSize(tC,0)); float z=lin(texture(tD,u).r), w=0.; vec4 a=vec4(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec2 q=u+(vec2(float(x),float(y))-1.5)*s; q=(floor(q/s)+.5)*s; float k=1./(.03+abs(lin(texture(tD,q).r)-z)/z); a+=texture(tC,q)*k; w+=k; } gl_FragColor=a/w; }`;
export const screenPass = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export const blurMaterial = () => screenPass(BLUR, { tC: { value: null }, tD: { value: null }, nf: { value: new THREE.Vector2(0.1, 1000) } });
export const half = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

/** Eight points spread evenly over one pixel. */
const SPOTS = Array.from({ length: 8 }, (_, i) => [2, 3].map((b) => { let f = 1, r = 0, n = i + 1; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r - 0.5; }));
/** Works out how the camera and the suit moved since the last picture, shared by both renderers: how much to blur, and where every pixel was before. */
export class Shutter {
  /** Look through a slightly different point of each pixel every frame. Undo it with still(). */
  shake(camera, w, h) { const e = camera.projectionMatrix.elements, [x, y] = SPOTS[(this.n = ((this.n ?? 0) + 1) % SPOTS.length)]; this.e8 = e[8]; this.e9 = e[9]; e[8] += (2 * x) / w; e[9] += (2 * y) / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
  still(camera) { const e = camera.projectionMatrix.elements; e[8] = this.e8; e[9] = this.e9; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
  constructor() { this.N = new THREE.Matrix4(); this.shift = new THREE.Matrix4(); this.hero = new THREE.Vector3(); this.fresh = true; this.last = new THREE.Matrix4(); this.now = new THREE.Matrix4(); this.M = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.k = 0; }
  aim(camera, P, amount, dt) { camera.updateMatrixWorld(); const sp = P ? P.vel.length() : 0, jump = this.cut || camera.position.distanceTo(this.at) > 14; this.cut = false; this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.M.copy(this.now).invert(); this.N.copy(this.M); if (P) { this.shift.makeTranslation(this.hero.x - P.rpos.x, this.hero.y - P.rpos.y, this.hero.z - P.rpos.z); this.N.premultiply(this.shift); this.hero.copy(P.rpos); } this.N.premultiply(this.last); this.M.premultiply(this.last); this.last.copy(this.now); this.fresh = jump; this.at.copy(camera.position); const s = Math.min(1, Math.max(0, (sp - 22) / 55)); this.k = jump ? 0 : s * s * (3 - 2 * s) * amount * Math.min(2, (1 / 60) / Math.max(dt, 1 / 240)) * 0.55; this.hold = P?.fp ? 0.2 : P ? camera.position.distanceTo(P.rpos) + 1.4 : 8; return this.k; }
}
