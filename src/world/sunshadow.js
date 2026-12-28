import * as THREE from 'three';
// Whole-world sun shadows for the price of one texture lookup. Each ground texel stores the highest
// point where the ray from it toward the sun is still blocked; anything lower on that ray is in shade.
export const far = { uFar: { value: null }, uFarP: { value: new THREE.Vector4(0, 0, 1, 1) }, uFarF: { value: new THREE.Vector4(0, 0, 0, -1) }, uAmb: { value: new THREE.Color(0) }, uNz: { value: null }, uCloud: { value: new THREE.Vector4(0, 0, 0, 0) }, uCloudY: { value: 330 } }; // uCloud: drift of the clouds, how much sky they cover, how dark they make the ground
far.fast = false; Object.defineProperty(far, 'fast', { enumerable: false });
{ const n = 256, d = new Uint8Array(n * n); let a = 9301; for (let i = 0; i < d.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; d[i] = a >>> 24; } const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; far.uNz.value = t; far.noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = (p, q) => d[((q & 255) << 8) | (p & 255)] / 255; return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - g) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * g; }; Object.defineProperty(far, 'noise', { enumerable: false }); } // noise(): the same numbers the shaders see
/** Where the clouds stand, seen from above: 0 is clear, 1 the middle of a cloud. Used by the clouds and by their shadows. */
export const COVER = `float cn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNz,(i+f+.5)/256.,0.).r; }
  float cover(vec2 p,float k){ float c=cn(p/390.)*.6+cn(p/165.+17.3)*.27+cn(p/70.+5.1)*.13; return smoothstep(.92-k,1.12-k,c); }`;
const C = THREE.ShaderChunk;
C.lights_pars_begin += `
#ifdef FAR_SHADOW
  #ifndef HAS_NZ
  uniform sampler2D uNz;
  #endif
  uniform vec4 uCloud; uniform float uCloudY;
  ${COVER}
  uniform sampler2D uFar; uniform vec3 uAmb; uniform vec4 uFarP, uFarF; // slope xz, half span, bias | focus, radius of the sharp near shadow
  float farSun() {
    vec3 w = cameraPosition + vFogDir; float f = uFarF.w <= 0. ? 1. : smoothstep( uFarF.w * .72, uFarF.w * .9, distance( w.xz, uFarF.xz ) );
    if ( f <= 0. ) return 1.; vec2 q = ( w.xz - uFarP.xy * w.y ) / ( 2. * uFarP.z ) + .5; if ( q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. ) return 1.;
    float e = .8 / 2048., y = w.y + 100. + uFarP.w; 
    if ( uFarF.w <= 0. ) return 1. - smoothstep( 0., 1.6, texture2D( uFar, q ).r - y );
    vec4 h = vec4( texture2D( uFar, q + vec2( e, e * .4 ) ).r, texture2D( uFar, q + vec2( -e * .4, e ) ).r, texture2D( uFar, q - vec2( e, e * .4 ) ).r, texture2D( uFar, q + vec2( e * .4, -e ) ).r );
    return 1. - f * dot( smoothstep( vec4( 0. ), vec4( 1.6 ), h - y ), vec4( .25 ) );
  }
  float cloudSun() { // the shadow of the clouds drifting over the land
    if ( uCloud.w <= 0. ) return 1.; vec3 w = cameraPosition + vFogDir; if ( w.y > uCloudY ) return 1.; return 1. - uCloud.w * cover( w.xz + uFarP.xy * ( uCloudY - w.y ) + uCloud.xy, uCloud.z );
  }
#endif`;
C.lights_fragment_begin = C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\t#if defined( FAR_SHADOW ) && defined( USE_FOG )\n\t\tdirectLight.color *= farSun() * cloudSun();\n\t\t#endif');
C.lights_fragment_begin = C.lights_fragment_begin.replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\t#if defined( LAMBERT ) && defined( FAR_SHADOW )\n\tirradiance += uAmb;\n\t#endif');
export const farPatch = (s) => { Object.assign(s.uniforms, far); const d = '#define FAR_SHADOW_LIB\n' + (far.fast ? '#define FAST_NOISE\n' : ''); s.vertexShader = d + s.vertexShader; s.fragmentShader = '#define FAR_SHADOW\n' + d + s.fragmentShader; };
/** Matte surface: full PBR normally, plain diffuse on the low setting. */
export const matte = (detail, o = {}) => { if (detail) return new THREE.MeshStandardMaterial({ roughness: 0.95, ...o }); const { roughness, metalness, ...p } = o; return new THREE.MeshLambertMaterial(p); };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = farPatch; // every plain lit material gets it

const HIGHEST = { m: null, eye: null, scene: null };
const NONE = [];
/** Draws that texture: all at once, or a few objects per picture into a second one that is swapped in when it is complete, so that no single picture has to wait for it. */
export class FarBake {
  constructor(world, half) { this.w = world; this.half = half; this.list = null; this.i = 0; this.dir = new THREE.Vector3(); this.pair = []; this.on = 0; }
  target() { return (this.pair[1 - this.on] ??= new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); }
  get busy() { return !!this.list; }
  begin(dir) {
    this.dir.copy(dir); this.list = []; this.i = 0; const thin = !this.w.q.renderer.isWebGPURenderer, walk = (o) => { const full = thin && o.userData.full; if (full ? !full.count : !o.visible) return; if ((o.isMesh || o.isPoints || o.isLight) && (!o.castShadow || !o.isMesh || o.userData.moves)) return; if (o.isMesh) this.list.push(o); for (const c of o.children) walk(c); }; walk(this.w.group);
    HIGHEST.m ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { s: { value: new THREE.Vector3() } },
      vertexShader: 'uniform vec3 s; varying float y; void main(){ vec4 w=vec4(position,1.);\n#ifdef USE_INSTANCING\n w=instanceMatrix*w;\n#endif\n w=modelMatrix*w; y=w.y; gl_Position=vec4((w.xz-s.xy*w.y)/s.z,0.,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(y+100.); }' });
    if (!HIGHEST.scene) { HIGHEST.scene = new THREE.Scene(); HIGHEST.scene.matrixWorldAutoUpdate = false; HIGHEST.scene.overrideMaterial = HIGHEST.m; HIGHEST.eye = new THREE.OrthographicCamera(); }
    this.draw(NONE, true);
  }
  /** The objects are only borrowed: they stay where they are in the world. */
  draw(L, clear = false) {
    const R = this.w.q.renderer, thin = !R.isWebGPURenderer, { scene, eye, m } = HIGHEST, d = this.dir, was = R.getRenderTarget(), auto = R.autoClear, su = R.shadowMap.autoUpdate, kids = L.map((o) => o.children), cull = L.map((o) => o.frustumCulled); m.uniforms.s.value.set(d.x / d.y, d.z / d.y, this.half);
    R.shadowMap.autoUpdate = false; R.setRenderTarget(this.target()); if (clear) { const cc = new THREE.Color(), ca = R.getClearAlpha(); R.getClearColor(cc); R.setClearColor(0, 0); R.clear(); R.setClearColor(cc, ca); }
    if (L.length) { const part = L.map((o) => { o.children = NONE; o.frustumCulled = false; const f = o.userData.full, was = f && thin ? [o, o.instanceMatrix, o.count, o.visible, o.layers.mask] : null; if (was) { o.instanceMatrix = f.matrix; o.count = f.count; o.visible = true; o.layers.mask = 1; } return was; }); R.autoClear = false; scene.children = L; R.render(scene, eye); scene.children = NONE; L.forEach((o, i) => { o.children = kids[i]; o.frustumCulled = cull[i]; const p = part[i]; if (p) [, o.instanceMatrix, o.count, o.visible, o.layers.mask] = p; }); } R.autoClear = auto; R.setRenderTarget(was); R.shadowMap.autoUpdate = su;
  }
  /** The next n objects. True when the new shadows are in place. */
  step(n) {
    if (!this.list) return false; const L = this.list.slice(this.i, this.i + n).filter((o) => (o.visible || o.userData.full) && o.parent); this.i += n; if (L.length) this.draw(L); if (this.i < this.list.length) return false; this.list = null; this.on = 1 - this.on; const d = this.dir, sx = d.x / d.y, sz = d.z / d.y, sl = Math.max(0.2, Math.hypot(sx, sz));
    far.uFar.value = this.pair[this.on].texture; far.uFarP.value.set(sx, sz, this.half, 0.35 + (1.3 * this.half) / 1024 / sl); return true;
  }
  now(dir) { this.w.group.updateMatrixWorld(true); this.begin(dir); this.step(1e9); return this; }
  dispose() { for (const t of this.pair) t?.dispose(); this.list = null; }
}
