import * as THREE from 'three';
import { mood } from './mood.js';
import { far } from './sunshadow.js';
// Soft light that knows where it is. A grid of points hangs over the whole world. Each point stores how much sky it sees and from
// which side, and how much sunlight reaches it from the walls and ground around it. Every lit surface reads the grid around it.
const N = 160, L = 24, COLS = 9, ROWS = 8; // points per side, levels; the picture holds three grids: sky, bounced light, and where that comes from
const rt = (x, y, o = {}) => new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
const maps = [rt(COLS * N, ROWS * N), rt(COLS * N, ROWS * N)]; // shown, and being drawn. Shared by all worlds.
export const sky = { uRoom: { value: maps[0].texture }, uRoomP: { value: new THREE.Vector4(1, 0, 1, 0) }, uRoomK: { value: new THREE.Vector4(1, 1.7, 0.3, 1.1) } }; Object.assign(far, sky); // half span, lowest, highest, on | bounce, spacing, darkest, brightest
// Street lamps and shop windows: a map from above of how much of their light falls where, and from which side. uLamp: colour times strength, and 0 off, 1 on, 2 some are broken. uDarkX, uDarkZ: where those stood.
const LS = 1024, LH = 536, LD = new Float32Array(LS * LS * 4), LT = new THREE.DataTexture(new Uint16Array(LS * LS * 4), LS, LS, THREE.RGBAFormat, THREE.HalfFloatType); LT.minFilter = LT.magFilter = THREE.LinearFilter; LT.needsUpdate = true;
export const lamps = { uLamp: { value: new THREE.Vector4(0, 0, 0, 0) }, uLampT: { value: LT }, uDarkX: { value: new THREE.Vector4() }, uDarkZ: { value: new THREE.Vector4() } }; Object.assign(far, lamps);
/** list: [x, height, z, strength, reach, nx, nz]; a light with a normal shines only to that side. */
export function lampMap(list) {
  LD.fill(0); for (const [x, y, z, k, R, nx = 0, nz = 0] of list) { const c = ((x / LH) * 0.5 + 0.5) * LS - 0.5, d = ((z / LH) * 0.5 + 0.5) * LS - 0.5, r = (R / LH) * 0.5 * LS, h = y - 0.8; for (let j = Math.max(0, Math.ceil(d - r)); j <= Math.min(LS - 1, d + r); j++) for (let i = Math.max(0, Math.ceil(c - r)); i <= Math.min(LS - 1, c + r); i++) { const X = x - (((i + 0.5) / LS) * 2 - 1) * LH, Z = z - (((j + 0.5) / LS) * 2 - 1) * LH, a = X * X + Z * Z, q = 1 - a / (R * R); if (q <= 0) continue; let e = (k * q * q) / (a + h * h + 1); if (nx || nz) { const f = -(X * nx + Z * nz); if (f <= 0) continue; e *= Math.min(1, f / Math.sqrt(a + h * h) + 0.2); } const l = 1 / Math.sqrt(a + h * h), o = (j * LS + i) * 4; LD[o] += e * X * l; LD[o + 1] += e * Z * l; LD[o + 2] += e; } }
  const D = LT.image.data, f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < D.length; i++) D[i] = LD[i] ? f(LD[i]) : 0; LT.needsUpdate = true;
}
const C = THREE.ShaderChunk;
C.lights_pars_begin += `
#ifdef FAR_SHADOW
  uniform sampler2D uLampT; uniform vec4 uLamp, uDarkX, uDarkZ;
  vec3 lampLight( vec3 nv ) { if ( uLamp.w < .5 ) return vec3( 0. ); vec3 w = cameraPosition + vFogDir, n = ( vec4( nv, 0. ) * viewMatrix ).xyz; vec4 t = textureLod( uLampT, clamp( w.xz / ${LH}. * .5 + .5, 0., 1. ), 0. ); vec4 a = uDarkX - w.x, b = uDarkZ - w.z, q = a * a + b * b;
    float dark = uLamp.w > 1.5 ? smoothstep( 40., 300., min( min( q.x, q.y ), min( q.z, q.w ) ) ) : 1., v = sqrt( max( t.z * t.z - dot( t.xy, t.xy ), 0. ) ) * clamp( ( 6.6 - w.y ) / 5.8, 0., 1. ); return uLamp.rgb * ( max( dot( n, vec3( t.x, v, t.y ) ), 0. ) * .92 + t.z * .06 ) * dark * smoothstep( 7.4, 4.5, w.y ) * smoothstep( -4., -1.5, w.y ); }
  uniform sampler2D uRoom; uniform vec4 uRoomP, uRoomK;
  vec4 roomAt( float b, vec2 q, float k ) { float t = b * ${L}. + k; return texture2D( uRoom, ( vec2( mod( t, ${COLS}. ), floor( t / ${COLS}. ) ) * ${N}. + q ) / vec2( ${COLS * N}., ${ROWS * N}. ) ); }
  vec4 roomLight( vec3 nv ) { // rgb: bounced light, a: how open the place is
    if ( uRoomP.w < .5 ) return vec4( 0., 0., 0., 1. );
    vec3 n = ( vec4( nv, 0. ) * viewMatrix ).xyz, w = cameraPosition + vFogDir + n * vec3( 4., 1.6, 4. ); vec2 g = ( w.xz / uRoomP.x * .5 + .5 ) * ${N}.; float edge = min( min( g.x, g.y ), ${N}. - max( g.x, g.y ) ), open = smoothstep( 0., 8., edge );
    if ( open <= 0. ) return vec4( 0., 0., 0., 1. );
    float y = pow( clamp( ( w.y - uRoomP.y ) / ( uRoomP.z - uRoomP.y ), 0., 1. ), 1. / uRoomK.y ) * ${L - 1}., k = min( floor( y ), ${L - 2}. ), f = y - k; vec2 q = clamp( g, vec2( .5 ), vec2( ${N - 0.5} ) );
    vec4 A = mix( roomAt( 0., q, k ), roomAt( 0., q, k + 1. ), f ), B = mix( roomAt( 1., q, k ), roomAt( 1., q, k + 1. ), f ), D = mix( roomAt( 2., q, k ), roomAt( 2., q, k + 1. ), f ); float v = max( B.a, .02 ), known = smoothstep( .02, .2, B.a );
    A /= v; B /= v; D /= v; float s = max( A.w + dot( A.xyz, n ), 0. ), full = .5 + .5 * n.y, o = clamp( ( s + .12 ) / ( full + .12 ), 0., 1.3 ), lum = dot( B.rgb, vec3( .33 ) ) + 1e-4;
    o = mix( .6, o, known ); return vec4( B.rgb * max( 1. + dot( D.xyz, n ) / lum, 0. ) * 3.14159 * uRoomK.x * known * open, mix( 1., mix( uRoomK.z, uRoomK.w, o ), open ) );
  }
#endif`;
C.lights_fragment_maps += `
#if defined( FAR_SHADOW ) && defined( USE_FOG ) && defined( RE_IndirectDiffuse )
  { vec4 rl = roomLight( normal ); irradiance = irradiance * rl.a + rl.rgb + lampLight( normal ); iblIrradiance *= rl.a;
  #if defined( RE_IndirectSpecular )
    radiance *= mix( 1., min( rl.a, 1. ), .6 );
  #endif
  }
#endif`;
const VERT = 'varying vec2 u; uniform vec2 band; void main(){ u=vec2(position.x*.5+.5,mix(band.x,band.y,position.y*.5+.5)); gl_Position=vec4(position.x,u.y*2.-1.,0.,1.); }';
const FRAG = `varying vec2 u; uniform sampler2D tH; uniform sampler2D uFar; uniform vec4 uFarP,P; uniform float bend; uniform vec3 sunD,sunC,skyC,win,base;
  vec4 top(vec2 p){ return textureLod(tH,p/(2.*P.x)+.5,0.); }
  float lit(vec3 p){ vec2 q=(p.xz-uFarP.xy*p.y)/(2.*uFarP.z)+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.; return 1.-smoothstep(0.,2.5,textureLod(uFar,q,0.).r-(p.y+100.+uFarP.w)); }
  void main(){
    vec2 a=vec2(u.x*${COLS * N}.,u.y*${ROWS * N}.), tile=floor(a/${N}.), ij=a-tile*${N}.; float t=tile.x+tile.y*${COLS}., part=floor(t/${L}.), k=t-part*${L}.; vec2 xz=(ij/${N}.*2.-1.)*P.x; float y=mix(P.y,P.z,pow(k/${L - 1}.,bend)), h0=top(xz).a-100.;
    if(h0>y+.5){ gl_FragColor=vec4(0.); return; } // inside a building or under the ground
    vec3 S=vec3(0.), B=vec3(0.), D=vec3(0.); float s0=0.;
    for(int i=0;i<8;i++){ float f=(float(i)+.5)*.785398; vec2 d=vec2(cos(f),sin(f)); float m=0., R=0., H=0.;
      for(int j=0;j<8;j++){ float r=3.+pow(float(j),2.35)*1.65, hh=top(xz+d*r).a-100., s=(hh-y)/r; if(s>m){ m=s; R=r; H=hh; } }
      float si=m/sqrt(1.+m*m), th=asin(clamp(si,0.,1.)), c2=1.-si*si; // the sky above this wall
      s0+=(1.-si)*.5; vec3 v=vec3(0.,c2*.5,0.); float side=(1.5708-th)*.5-sin(2.*th)*.25; v.x=d.x*side; v.z=d.y*side; S+=v;
      if(m>0.){ vec2 hp=xz+d*(R+1.); vec3 al=top(hp).rgb; float ty=tan(th*.5), y1=y+R*ty*.6, y2=mix(y+R*ty,H,.4); // the wall itself: sunlight on it, sky on it, lit windows
        vec2 g=vec2(top(hp+vec2(2.5,0.)).a-top(hp-vec2(2.5,0.)).a,top(hp+vec2(0.,2.5)).a-top(hp-vec2(0.,2.5)).a), nw=length(g)>1.5?-normalize(g):-d; if(dot(nw,d)>-.1) nw=-d; float co=max(dot(vec3(nw.x,0.,nw.y),sunD),0.); vec2 front=xz+d*(R*.9-1.)+nw*1.2;
        float vis=co>0.?(lit(vec3(front.x,y1,front.y))+lit(vec3(front.x,y2,front.y)))*.5:0.; vec3 e=al*.3183*(sunC*co*vis+skyC*.4)+win; float w=si*.0625; B+=e*w; D+=vec3(d.x*cos(th*.5),sin(th*.5),d.y*cos(th*.5))*dot(e,vec3(.33))*w*2.; }
      for(int j=0;j<2;j++){ float hg=max(y-h0,.5), r=j==0?hg*.7+1.5:hg*2.8+6., wt=j==0?.65:.35; vec2 p=xz+d*r; vec4 T=top(p); float gy=T.a-100.; // the ground below
        if(gy>y+1.) { vec3 e=T.rgb*.3183*skyC*.4+win*.5; B+=e*wt*.0625; D+=vec3(d.x,-.3,d.y)*dot(e,vec3(.33))*wt*.125; }
        else { vec3 e=(gy<h0+2.?base:T.rgb)*.3183*(sunC*max(sunD.y,0.)*lit(vec3(p.x,gy+.6,p.y))+skyC*.6); B+=e*wt*.0625; vec3 dn=normalize(vec3(p.x-xz.x,gy-y,p.y-xz.y)); D+=dn*dot(e,vec3(.33))*wt*.125; } } }
    gl_FragColor=part<.5?vec4(S/8.*.6366,s0/8.):part<1.5?vec4(B,1.):vec4(D,0.); }`;
/** The grid of one world. It is worked out whole at the start, then a slice per frame when the sun has moved. */
export class Skylight {
  constructor(w, half) {
    this.w = w; this.sky = sky; const R = w.q.renderer, { scene, group } = w, wild = w.wild; let lo = -2.2, hi = 210; if (wild) { lo = 1e9; hi = -1e9; for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) { const y = w.land.at((x / 9) * half * 0.9, (z / 9) * half * 0.9); lo = Math.min(lo, y); hi = Math.max(hi, y); } lo -= 4; hi = Math.min(hi, 90) + 70; }
    const base = new THREE.Color(w.wild ? w.def.land.a : 0x8a8780);
    // the world from straight above: colour and height of whatever is on top
    this.top = rt(1024, 1024, { depthBuffer: true }); const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { s: { value: new THREE.Vector4(half, 0, 0, 0) }, base: { value: base } },
      vertexShader: 'uniform vec4 s; uniform vec3 base; varying float y; varying vec3 c; void main(){ vec4 w=vec4(position,1.); c=base;\n#ifdef USE_INSTANCING\n w=instanceMatrix*w;\n#endif\n#ifdef USE_INSTANCING_COLOR\n c=min(instanceColor,vec3(.85));\n#endif\n w=modelMatrix*w; y=w.y; gl_Position=vec4(w.xz/s.x,.5-w.y/1200.,1.); }', fragmentShader: 'varying float y; varying vec3 c; void main(){ gl_FragColor=vec4(c,y+100.); }' });
    const hidden = [], cull = [], hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } }, thin = new Set(w.kit?.fine ?? []); for (const o of scene.children) if (o !== group) hide(o);
    group.traverse((o) => { const land = w.land.chunks?.includes(o); if ((o.isMesh || o.isPoints || o.isLight || o.isSprite || o.isLine) && !land && (!o.isMesh || !o.castShadow || o.userData.moves || o.userData.soft || thin.has(o))) hide(o); if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; cull.push(o); } });
    const cc = new THREE.Color(), ca = R.getClearAlpha(), was = R.shadowMap.autoUpdate, old = R.getRenderTarget(); R.getClearColor(cc); R.shadowMap.autoUpdate = false; group.updateMatrixWorld(true); scene.overrideMaterial = m; R.setClearColor(0, 0); R.setRenderTarget(this.top); R.clear(); R.render(scene, new THREE.OrthographicCamera()); R.setRenderTarget(old); scene.overrideMaterial = null; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = was; hidden.forEach((o) => (o.visible = true)); cull.forEach((o) => (o.frustumCulled = true)); m.dispose();
    const u = (value) => ({ value }), P = new THREE.Vector4(half, lo, hi, 1); const bend = wild ? 1.15 : 1.7;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, uniforms: { tH: u(this.top.texture), uFar: u(null), uFarP: u(new THREE.Vector4()), P: u(P), bend: u(bend), band: u(new THREE.Vector2(0, 1)), sunD: u(new THREE.Vector3(0, 1, 0)), sunC: u(new THREE.Color()), skyC: u(new THREE.Color()), win: u(new THREE.Color()), base: u(base) } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.stage = new THREE.Scene(); this.stage.add(this.quad); this.eye = new THREE.OrthographicCamera(); this.row = -1; this.glow = new THREE.Color(0); const C2 = new THREE.Color(); for (const c of w.def.litColors ?? []) this.glow.add(C2.set(c).multiplyScalar(1 / w.def.litColors.length));
    sky.uRoomP.value.copy(P); const pale = base.r * 0.25 + base.g * 0.62 + base.b * 0.13; sky.uRoomK.value.set(2.1 * Math.min(1, (0.3 / pale) ** 1.3), bend, 0.22, 1.2); this.now();
  }
  /** All of it at once: when a world starts or the hour jumps. */
  now() { this.look(); this.draw(0, 1); this.swap(); this.age = 0; this.row = -1; }
  look() { // today's light
    const { w } = this, U = this.mat.uniforms; U.uFar.value = far.uFar.value; U.uFarP.value.copy(far.uFarP.value); U.sunD.value.copy(w.sunDir); U.sunC.value.copy(w.sun.color).multiplyScalar(w.sun.intensity); U.skyC.value.copy(w.hemi.color).multiplyScalar(w.hemi.intensity); U.win.value.copy(this.glow).multiplyScalar(0.10 * mood.lit.value + 0.16 * mood.glow.value);
  }
  draw(a, b) { const R = this.w.q.renderer, old = R.getRenderTarget(), auto = R.autoClear; this.mat.uniforms.band.value.set(a, b); R.autoClear = false; R.setRenderTarget(maps[1]); R.render(this.stage, this.eye); R.setRenderTarget(old); R.autoClear = auto; }
  swap() { maps.reverse(); sky.uRoom.value = maps[0].texture; sky.uRoomP.value.w = 1; }
  /** Call every frame. After the sun has moved, the grid is drawn again over 32 frames, then shown at once. */
  update(dt) {
    this.age += dt; if (this.row < 0) { if (this.age < 2.5) return; this.age = 0; this.look(); const U = this.mat.uniforms, key = [...U.sunD.value.toArray(), ...U.sunC.value.toArray(), ...U.skyC.value.toArray(), ...U.win.value.toArray()], d = this.key ? Math.max(...key.map((x, i) => Math.abs(x - this.key[i]))) : 1; if (d < 0.02) return; this.key = key; this.row = 0; }
    this.draw(this.row / 32, (this.row + 1) / 32); if (++this.row >= 32) { this.row = -1; this.swap(); }
  }
  dispose() { sky.uRoomP.value.w = 0; this.top.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
