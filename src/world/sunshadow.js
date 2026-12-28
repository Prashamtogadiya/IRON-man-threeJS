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

export function bakeFar(world, half, old = null) {
  const R = world.q.renderer, { scene, group } = world, d = world.sunDir, T = old ?? new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const sx = d.x / d.y, sz = d.z / d.y, sl = Math.max(0.2, Math.hypot(sx, sz));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { s: { value: new THREE.Vector3(sx, sz, half) } },
    vertexShader: 'uniform vec3 s; varying float y; void main(){ vec4 w=vec4(position,1.);\n#ifdef USE_INSTANCING\n w=instanceMatrix*w;\n#endif\n w=modelMatrix*w; y=w.y; gl_Position=vec4((w.xz-s.xy*w.y)/s.z,0.,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(y+100.); }' });
  const hidden = []; const hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } };
  for (const o of scene.children) if (o !== group) hide(o); group.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLight) && (!o.castShadow || !o.isMesh || o.userData.moves)) hide(o); }); const cull = []; group.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; cull.push(o); } });
  const cc = new THREE.Color(), ca = R.getClearAlpha(), was = R.shadowMap.autoUpdate; R.getClearColor(cc); R.shadowMap.autoUpdate = false; group.updateMatrixWorld(true);
  scene.overrideMaterial = m; R.setClearColor(0, 0); R.setRenderTarget(T); R.clear(); R.render(scene, new THREE.OrthographicCamera()); R.setRenderTarget(null); scene.overrideMaterial = null; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = was;
  hidden.forEach((o) => (o.visible = true)); cull.forEach((o) => (o.frustumCulled = true)); m.dispose();
  far.uFar.value = T.texture; far.uFarP.value.set(sx, sz, half, 0.35 + (1.3 * half) / 1024 / sl); return T;
}
