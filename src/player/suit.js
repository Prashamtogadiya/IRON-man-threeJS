import * as THREE from 'three';
import { SKINS, OTHERS } from '../config.js';
import { Motion, Spring } from './motion.js';
import { hero, limb, halves } from './moves.js';
import { pose } from './poses.js';
import { crowd } from '../world/people.js';
import { far } from '../world/sunshadow.js';
import { ease, lerp, clamp, smooth } from '../core/util.js';

const PILOT = { h: 0.256, y: -0.04, z: 0.084 };
const BONES = { suit: [0.475, 0.47, 1.005], colossus: [0.45, 0.44, 0.95] }; // thigh, shin, hip height above the sole
const LEGS = ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'], ARMS = ['armL', 'foreL', 'handL', 'fingL', 'tipL', 'armR', 'foreR', 'handR', 'fingR', 'tipR'];
const DOWN = new THREE.Vector3(0, -1, 0), ID = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();

/** Painted metal. Panel lines, bolts, contact shadow and worn edges come from the baked sheets; dust, scratches and battle damage are added live. */
function armour(U, joints = null, grows = false) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.9, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uAmb: far.uAmb }); if (joints) s.uniforms.uJ = joints;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aT; attribute vec4 aC; varying vec3 vL,vLn; varying vec4 vS; varying float vG; uniform float uBuild;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vL=position; vLn=normal; vS=vec4(uv,aT); vG=aC.w;
      ${grows ? 'if(aC.w>=0.&&uBuild<1.) transformed-=normal*.0125*(1.-smoothstep(.0,.13,uBuild*1.2-aC.w));' : ''} // grown armour rises out of the undersuit
      if(${grows ? 'false' : 'aC.w>=0.&&uBuild<1.'}){ float k=1.-smoothstep(0.,1.,clamp((uBuild*1.35-aC.w*.85)/.42,0.,1.)); vec3 o=normalize(vec3(aC.x,.15*aC.y,aC.z)+vec3(.001)); float a=k*(2.+aC.w*3.), c=cos(a), n=sin(a); vec3 q=(transformed-aC.xyz)*(k>.995?0.:1.); q.xz=mat2(c,n,-n,c)*q.xz; transformed=aC.xyz+q+o*k*(.35+aC.w*.6)+vec3(0.,k*(1.-k)*.5,0.); }`);
    if (joints) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute float aJ; varying float vJ; uniform mat4 uJ[${MOST}];`).replace('#include <project_vertex>', 'vJ=aJ; transformed=(uJ[int(aJ+.5)]*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vLn; varying vec4 vS; varying float vG; uniform float uBuild; uniform sampler2D uSN; uniform sampler2D uSM; uniform vec3 uPal[4]; uniform vec4 uCoat; uniform vec3 uAmb; uniform float uDmg; uniform vec4 uScar[4]; uniform mat3 normalMatrix; float gR,gM,gSoot,gEmber,gAo,gCut,gWet,gEdge; vec3 gC;
      float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      gWet=0.; gEdge=0.;
      ${grows ? `if(vG>=0.&&uBuild<1.){ // the front of the flowing metal: small cells that reach ahead, close up, and harden into plates behind it
        vec3 c=vL*150., ci=floor(c), cf=fract(c); float near=9., id=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 o=vec3(float(x),float(y),float(z)); float h=hh(ci+o); vec3 q=o+vec3(h,fract(h*7.3),fract(h*13.7))-cf; float l=dot(q,q); if(l<near){ near=l; id=h; } }
        float f0=uBuild*1.2-vG+(ns(vL*16.)-.5)*.045, f=f0-id*.038; if(f<near*.01) discard; gWet=1.-smoothstep(.02,.14,f0); gEdge=(1.-smoothstep(.0,.02,f-near*.01)); }` : ''}
      { vec3 K=texture2D(uSM,vS.xy).rgb; float T=vS.z; gAo=K.r; float under=step(1.5,T)*step(T,2.5), steel=step(2.5,T), gold=step(.5,T)*step(T,1.5), dust=ns(vL*7.), fine=ns(vL*vec3(60.,210.,60.));
        vec3 base=T<.5?uPal[0]:T<1.5?uPal[1]:T<2.5?uPal[2]:uPal[3]; gM=under>.5?.05:steel>.5?1.:gold>.5?mix(1.,.94,uCoat.y):uCoat.x; gR=under>.5?.74:steel>.5?.36:gold>.5?uCoat.z*.86:uCoat.z; gR+=(fine-.5)*.07+(dust-.45)*.12;
        float wear=smoothstep(.34,.75,K.g*(.55+.9*ns(vL*38.)))*(1.-under); base=mix(base,vec3(.5,.49,.47),wear*.7); gR=mix(gR,.32,wear); gM=mix(gM,1.,wear);
        float grime=smoothstep(.06,.5,K.b); base*=1.-.78*grime; gR+=grime*.35;
        if(under>.5){ vec2 w=vec2(vL.y*240.,atan(vL.x,vL.z)*30.); base*=.62+.5*smoothstep(.15,.6,abs(fract(w.x)-.5)*2.)*smoothstep(.05,.4,abs(fract(w.y+floor(w.x)*.5)-.5)*2.); }
        base*=.3+.7*K.r;
        float dn=ns(vL*9.+5.)*.62+ns(vL*34.)*.38, lim=1.02-uDmg*.42; gSoot=smoothstep(lim,lim+.16,dn); gEmber=smoothstep(lim-.01,lim+.015,dn)*(1.-smoothstep(lim+.015,lim+.035,dn))*smoothstep(.6,1.,uDmg)*smoothstep(.55,.7,ns(vL*21.+3.));
        // burns on the side that was hit, and scratches down to bare metal
        vec3 wn=normalize((vec4(normalMatrix*vLn,0.)*viewMatrix).xyz); float burn=0.; for(int i=0;i<4;i++){ vec4 h=uScar[i]; burn=max(burn,smoothstep(.62,1.05,dot(wn,h.xyz)+(dn-.5)*1.1)*h.w); }
        float cut=0.; for(int i=0;i<2;i++){ float a=i==0?.62:2.3; vec2 q=vec2(vL.x*.8+vL.z*.6,vL.y); q=vec2(q.x*cos(a)+q.y*sin(a),q.y*cos(a)-q.x*sin(a))*(i==0?31.:23.); float id=floor(q.y), y=abs(q.y-id-.5), w=fwidth(q.y), n=hh(vec3(id*.37+float(i)*5.1,2.7,1.3)); cut=max(cut,step(1.-uDmg*.34-burn*.3,n)*smoothstep(.62,.7,ns(vec3(q.x*.24+id*3.7,id*1.3,float(i)*7.)))*(1.-smoothstep(.05,.05+max(w,.05),y))*clamp(.35/max(w,.01),0.,1.)); }
        gCut=cut*(1.-under); base=mix(base,vec3(.62,.6,.57),gCut*.85); gR=mix(gR,.3,gCut); gM=mix(gM,1.,gCut); gSoot=max(gSoot,burn*.9*(1.-gCut*.7)); gEmber+=smoothstep(.55,.8,burn)*smoothstep(.7,.8,ns(vL*46.))*.3;
        base=mix(base,vec3(.2,.2,.215),gWet*.8); gR=mix(gR,.2,gWet); gM=mix(gM,1.,gWet); diffuseColor.rgb=gC=mix(base,vec3(.035,.032,.03),gSoot*.86); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(gR+gSoot*.45,.06,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=gM*(1.-gSoot*.6);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 d=texture2D(uSN,vS.xy).xyz*2.00787-1.00787; d*=abs(d)*(1.-gWet); d.x*=vS.w; normal=normalize(normalMatrix*(normalize(vLn)+d)); }')
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal=normal;\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { // soft light strips that turn with the camera, like the lamps around a car in a photo studio: they draw every edge and curve
        vec3 r=reflect(-normalize(vViewPosition),normalize(normal)); float up=smoothstep(-.35,.35,r.y), k=smoothstep(.34,.46,-r.x)*smoothstep(.8,.68,-r.x)*up+.8*smoothstep(.7,.78,r.x)*smoothstep(.97,.9,r.x)*up+.55*smoothstep(.6,.72,r.y)*smoothstep(.95,.84,r.y);
        totalEmissiveRadiance+=(gC*gM*1.5+vec3(.05))*dot(uAmb,vec3(.34))*k*(1.-smoothstep(.45,.75,gR))*(.25+.75*gAo)*(1.-gSoot*.8); }
      totalEmissiveRadiance+=vec3(1.5,.34,.05)*gEmber*uDmg*uDmg*.6*ns(vL*17.+9.)+(vec3(.5,.82,1.)*1.5*gEdge+vec3(1.,.42,.12)*.07*gWet*gWet);`);
    if (joints) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vJ; uniform mat4 uJ[${MOST}];`).replace('normalMatrix*vLn', 'normalMatrix*(mat3(uJ[int(vJ+.5)])*vLn)').replace('normalMatrix*(normalize(vLn)+d)', 'normalMatrix*(mat3(uJ[int(vJ+.5)])*(normalize(vLn)+d))');
  };
  m.customProgramCacheKey = () => `armour7${joints ? 'f' : ''}${grows ? 'g' : ''}`; return m;
}
const MOST = 30, GONE = new THREE.Matrix4().makeScale(0, 0, 0), WHOLE = new Map();
/** Low: all parts of a suit as one mesh. They still hang on their joints and are moved there, but only one thing is drawn; each corner knows its part, and the places of the parts go along as a list. */
function fuse(parts, make, key) {
  let g = WHOLE.get(key); if (!g) { let nv = 0, ni = 0; for (const { geometry: q } of parts) { nv += q.attributes.position.count; ni += q.index.count; } g = new THREE.BufferGeometry(); const I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), J = new Float32Array(nv), names = Object.keys(parts[0].geometry.attributes), A = Object.fromEntries(names.map((n) => [n, new Float32Array(nv * parts[0].geometry.attributes[n].itemSize)])); let v = 0, i = 0;
    parts.forEach(({ geometry: q }, k) => { const n = q.attributes.position.count; for (const a of names) A[a].set(q.attributes[a].array, v * q.attributes[a].itemSize); J.fill(k, v, v + n); for (let e = 0; e < q.index.count; e++) I[i++] = q.index.getX(e) + v; v += n; }); for (const a of names) g.setAttribute(a, new THREE.BufferAttribute(A[a], parts[0].geometry.attributes[a].itemSize)); g.setAttribute('aJ', new THREE.BufferAttribute(J, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); WHOLE.set(key, g); }
  const list = { value: Array.from({ length: MOST }, () => new THREE.Matrix4()) }, o = new THREE.Mesh(g, make(list)); o.frustumCulled = false; o.receiveShadow = true; o.updateMatrixWorld = function () { this.matrixWorld.identity(); }; const seen = (m) => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; };
  o.onBeforeRender = () => parts.forEach((m, k) => list.value[k].copy(seen(m) ? m.matrixWorld : GONE)); for (const m of parts) m.layers.mask = 0; return o;
}
/** A lamp comes on when the armour round it is there. */
const lit = (s, build) => { s.uniforms.uBuild = build; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aC; uniform float uBuild;').replace('#include <begin_vertex>', '#include <begin_vertex>\n if(aC.w>=0.&&uBuild<1.) transformed*=step(aC.w,uBuild*1.2-.09);'); };
/** The lamps of a fused suit. */
const lampMat = (joints, color, build) => { const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.color = color; m.onBeforeCompile = (s) => { s.uniforms.uJ = joints; lit(s, build); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute float aJ; uniform mat4 uJ[${MOST}];`).replace('#include <project_vertex>', 'transformed=(uJ[int(aJ+.5)]*vec4(transformed,1.)).xyz;\n#include <project_vertex>'); }; m.customProgramCacheKey = () => 'lampsf'; return m; };
const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { c: { value: new THREE.Color(0x8fe9ff) }, k: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying float y; varying vec3 n; varying vec3 e; void main(){ y=-position.y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying float y; varying vec3 n; varying vec3 e; uniform vec3 c; uniform float k,time;
    void main(){ float f=pow(abs(dot(normalize(n),normalize(e))),2.2); float fl=.8+.2*sin(time*73.+y*21.)*sin(time*51.-y*13.); float a=pow(1.-clamp(y,0.,1.),2.4)*f*k*fl; float dm=pow(abs(sin(y*15.-time*3.)),6.)*(1.-y)*.9;
      gl_FragColor=vec4((c*(1.1+dm)+vec3(1.)*pow(max(1.-y*2.4,0.),2.)*1.2)*a*2.6,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Original powered armour, built in Blender by tools/hero.py. Faces +Z; root origin sits at the hips. */
export class Suit {
  static light = false; static all = [];
  constructor(skin, kind = 'suit') {
    const big = (this.big = kind === 'colossus'), src = big ? hero.big : hero; this.size = 1; [this.L1, this.L2, this.hip] = BONES[big ? kind : 'suit']; this.leg = this.L1 + this.L2; this.root = new THREE.Group(); this.body = new THREE.Group(); const base = new THREE.Group(); base.position.y = this.hip - 0.95; this.root.add(base); base.add(this.body); /* the root is 0.95 m above the soles, whatever the length of the legs */ this.joints = {}; this.flames = []; this.phase = 0; this.t = 0; this.dmg = { value: 0 }; this.scars = Array.from({ length: 4 }, () => ({ d: new THREE.Vector3(0, 0, 1), w: 0 })); this.scarU = { value: this.scars.map(() => new THREE.Vector4()) }; this.scarN = 0; this.build = { value: 1 }; this.motion = new Motion(); this.land = 0; this.landK = 0;
    this.pal = Array.from({ length: 4 }, () => new THREE.Color()); this.coat = new THREE.Vector4(0.8, 1, 0.3, 0); const U = { uDmg: this.dmg, uScar: this.scarU, uBuild: this.build, uSN: { value: src.normal }, uSM: { value: src.mask }, uPal: { value: this.pal }, uCoat: { value: this.coat } }; this.mat = armour(U, null, !big);
    this.glow = new THREE.MeshBasicMaterial({ color: 0xffffff }); if (!big) { this.glow.onBeforeCompile = (s) => lit(s, this.build); this.glow.customProgramCacheKey = () => 'lampsg'; } this.lamps = [];
    const J = (name, parent, x, y, z, part = name, side = 1, dy = 0, dz = 0) => {
      const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); this.joints[name] = g;
      for (const mat of [this.mat, this.glow]) { const geo = limb(part, side, mat === this.glow, kind === 'far' ? 'far' : big); if (!geo) continue; const m = new THREE.Mesh(geo, mat); m.position.set(0, dy, dz); m.frustumCulled = false; m.castShadow = mat === this.mat; m.receiveShadow = m.castShadow; if (mat === this.glow) this.lamps.push(m); g.add(m); }
      return g;
    };
    const PI = Math.PI, mark = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    const legs = J('legs', this.body, 0, 0, 0), torso = J('torso', this.body, 0, 0.12, 0), chest = J('chest', torso, 0, 0.2, 0), head = J('head', chest, 0, big ? 0.312 : 0.335, big ? 0.08 : 0.012); J('face', head, 0, 0.16, -0.012, 'face', 1, -0.16, 0.012); if (big) { this.man = new THREE.Group(); this.inner = new THREE.Group(); } else this.pilot(head); this.core = mark(chest, 0, 0.158, big ? 0.27 : 0.174);
    for (const [n, s] of [['L', 1], ['R', -1]]) {
      J('fin' + n, chest, s * 0.108, 0.248, -0.136, 'fin', s);
      const up = J('arm' + n, chest, s * (big ? 0.345 : 0.214), big ? 0.24 : 0.215, -0.012, 'arm', s), fore = J('fore' + n, up, 0, big ? -0.32 : -0.3, 0, 'fore', s), hand = J('hand' + n, fore, 0, big ? -0.34 : -0.275, 0, 'hand', s), fing = J('fing' + n, hand, 0, big ? -0.135 : -0.082, 0, 'fing', s); J('tip' + n, fing, 0, big ? -0.07 : -0.043, 0, 'tip', s); this['palm' + n] = mark(hand, 0, -0.04, big ? 0.06 : 0.02);
      const th = J('thigh' + n, legs, s * (big ? 0.15 : 0.098), -0.01, 0, 'thigh', s), sh = J('shin' + n, th, 0, -this.L1, 0, 'shin', s); J('foot' + n, sh, 0, -this.L2, 0, 'foot', s);
      const flame = (p, y, w, len, kind, x = 0, z = 0, rx = 0) => { const g = new THREE.ConeGeometry(0.05, 1, 14, 6, true); g.rotateX(PI); g.translate(0, -0.5, 0); const m = new THREE.Mesh(g, flameMat()); m.position.set(x, y, z); m.rotation.x = rx; m.userData = { w, len, kind }; m.visible = false; m.frustumCulled = false; p.add(m); this.flames.push(m); };
      flame(sh, -this.L2 - 0.05, 1.5, 1.5, 'foot'); flame(hand, -0.04, 1, 0.8, n, 0, 0.02, -PI / 2); flame(chest, 0.014, 0.95, 0.9, 'back', s * 0.108, -0.127, 0.35);
    }
    this.q = {}; this.b = {}; // pose targets, and the smoothed pose before motion is layered on top
    for (const k of Object.keys(this.joints)) { this.q[k] = new THREE.Quaternion(); this.b[k] = new THREE.Quaternion(); }
    this.rec = [0, 0]; this.aq = [new THREE.Quaternion(), new THREE.Quaternion()]; this.tw = new Spring(3.4, 0.72); this.keep = Object.fromEntries([...LEGS, ...ARMS].map((n) => [n, new THREE.Quaternion()])); this.moves = hero.moves; this.B = this.moves.blank(); this.B2 = this.moves.blank(); this.clip = null; this.visor = 0; this.visorTo = 0; this.setSkin(skin); this.U = U; if (Suit.light) this.fuse(U); Suit.all.push(new WeakRef(this));
  }
  fuse(U) { const parts = [[], []]; for (const g of Object.values(this.joints)) for (const m of g.children) if (m.isMesh && m.material === this.mat) parts[0].push(m); else if (m.isMesh && m.material === this.glow) parts[1].push(m); if (parts[0].length > MOST || parts[1].length > MOST) return; const kind = `${this.big}${hero.light}`; this.one = fuse(parts[0], (l) => armour(U, l, !this.big), kind + 0); this.two = fuse(parts[1], (l) => lampMat(l, this.glow.color, this.build), kind + 1); this.root.add(this.one, this.two); this.parts = parts.flat(); }
  unfuse() { if (!this.one) return; for (const o of [this.one, this.two]) { o.removeFromParent(); o.material.dispose(); } for (const m of this.parts) m.layers.mask = 1; this.one = this.two = null; }
  /** Whoever is inside: a flight hood, goggles and a mask, seen only while the faceplate is up. */
  pilot(head) {
    const g = this.man = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.92 }), lens = new THREE.MeshPhysicalMaterial({ color: 0x140a04, roughness: 0.06, metalness: 0.2, clearcoat: 1, emissive: 0x2a5a66, emissiveIntensity: 0.55 }), rub = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.6 }), put = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.x = rx; g.add(m); return m; }, ball = new THREE.SphereGeometry(1, 28, 20);
    if (crowd.pilot) { // the face of a scanned person, in a tight hood
      const G = crowd.pilot.geo; G.computeBoundingBox(); const b = G.boundingBox, H = b.max.y - b.min.y, k = PILOT.h / H, m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: crowd.pilot.map, roughness: 0.55, alphaTest: 0.3, side: THREE.DoubleSide, envMapIntensity: 1 })); m.scale.setScalar(k); m.position.set(-(b.min.x + b.max.x) / 2 * k, PILOT.y - b.min.y * k, PILOT.z - (b.max.z) * k); g.add(m); const lining = cloth.clone(); lining.side = THREE.BackSide; lining.color.set(0x131417); put(ball, lining, 0, 0.1, 0.004, 0.097, 0.13, 0.1);
    } else {
    put(ball, cloth, 0, 0.085, 0.012, 0.07, 0.1, 0.078); put(ball, cloth, 0, 0.045, 0.034, 0.047, 0.05, 0.05); put(ball, lens, 0, 0.1, 0.041, 0.061, 0.026, 0.053); put(new THREE.TorusGeometry(1, 0.09, 8, 36), rub, 0, 0.1, 0.055, 0.058, 0.028, 0.05); put(ball, rub, 0, 0.058, 0.071, 0.028, 0.026, 0.024); for (const s of [1, -1]) put(new THREE.CylinderGeometry(0.0105, 0.0105, 0.016, 14), rub, s * 0.024, 0.05, 0.082, 1, 1, 1, 1.2);
    }
    g.visible = false; head.add(g);
    // the front of the inner helmet is a separate piece, so it can leave with the faceplate
    const m = head.children.find((c) => c.isMesh && c.material === this.mat), two = m.geometry.userData.two ?? halves(m.geometry); m.geometry = two[0]; this.inner = new THREE.Mesh(two[1], this.mat); this.inner.frustumCulled = false; head.add(this.inner);
  }
  /** Inside the helmet only the arms stay in view. */
  setInside(on) { if (this.inside === on) return; this.inside = on; for (const [n, g] of Object.entries(this.joints)) if (!/^(arm|fore|hand|fing|tip)/.test(n)) for (const c of g.children) if (c.isMesh && !this.flames.includes(c)) c.visible = !on; }
  /** The hand kicks back and the shoulder takes it. n: 0 left, 1 right. */
  recoil(n, k = 1) { this.rec[n] = Math.min(1.8, this.rec[n] * 0.4 + k); this.motion.jerkY.kick((n ? 1 : -1) * 1.5 * k); this.motion.jerkP.kick(-0.7 * k); }
  /** Remember where a hit came from (a world direction), so the burn stays on that side of the suit. */
  scar(d, power) { this.root.getWorldQuaternion(q1).invert(); v1.copy(d).normalize().applyQuaternion(q1); let s = this.scars.find((o) => o.w > 0.05 && o.d.dot(v1) > 0.86); if (!s) { s = this.scars[this.scarN]; this.scarN = (this.scarN + 1) % 4; s.w = 0; s.d.copy(v1); } s.w = Math.min(1, s.w + power); }
  /** The suit mirrors the sky of the world it stands in. */
  setSky(tex, k) { for (const m of [this.mat, this.one?.material]) if (m) { m.envMap = tex; m.envMapIntensity = k; m.needsUpdate = true; } }
  setDetail(on) { if (!Suit.light) this.unfuse(); else if (!this.one) this.fuse(this.U); for (const m of [this.mat, this.one?.material]) if (m) { m.clearcoat = on ? 1 : 0; m.needsUpdate = true; } }
  /** Skins: three paints, a light, and how the paint behaves (metal, polish, roughness). */
  setSkin(id) {
    const S = SKINS[id] ?? OTHERS[id], p = S.c, f = S.coat ?? [0.6, 0, 0.3]; [p[0], p[1], p[2], S.steel ?? 0x8b8f94].forEach((c, i) => this.pal[i].set(c)); this.coat.set(f[0], f[1], f[2], 0); this.glowC = new THREE.Color(p[3]); this.glow.color.copy(this.glowC).multiplyScalar(3); this.flames.forEach((m) => m.material.uniforms.c.value.set(p[3])); this.glowHex = p[3];
    const b = S.bulk ?? 1; for (const [n, g] of Object.entries(this.joints)) if (/^(chest|arm|fore|thigh|shin|foot|fin)/.test(n)) for (const m of g.children) if (m.isMesh && !this.flames.includes(m)) m.scale.set(b, 1 + (b - 1) * 0.25, b); // heavy plate is wider, the joints stay where they are
  }
  /** Play a captured move over the body. upper: leave the legs alone. */
  play(name, { speed = 1, upper = false, full = false, from = 0, to = 1, fade = 0.09 } = {}) { const c = this.moves.clips[name]; this.clip = { name, t: from * c.t, end: to * c.t, speed, upper, full, fade, w: 0, len: c.t }; }
  pose(name, x = 0, y = 0, z = 0) { this.q[name].setFromEuler(e1.set(x, y, z, 'XYZ')); }
  /** One arm. x: swing (minus is forward), out: away from the body, bend: elbow, tw: palm in (0.5) to palm back (1), ext: wrist bent back, grip: 0 open, 1 fist. */
  arm(n, { x = 0, out = 0.15, y = 0, bend = 0.2, tw = 0.45, ext = 0, grip = 0.35 }) {
    const k = n === 'L' ? 1 : -1; this.pose('arm' + n, x, -k * y, k * out); this.pose('fore' + n, -bend, -k * tw * 0.95); this.q['hand' + n].setFromEuler(e1.set(ext, -k * tw * 2.19, 0, 'YXZ')); this.pose('fing' + n, -grip * 1.45, 0, 0); this.pose('tip' + n, -0.12 - grip * 1.6);
  }
  /** Turn a joint about the upright axis of its parent. */
  turnY(name, y) { this.joints[name].quaternion.premultiply(q1.setFromAxisAngle(YUP, y)); }
  /** Extra rotation on top of the current pose. */
  add(name, x, y = 0, z = 0) { this.joints[name].quaternion.multiply(q1.setFromEuler(e1.set(x, y, z, 'XYZ'))); }
  legIK(n, f, h, toe = 0, side = 0, turn = 0) { // place the ankle at (f forward, h below the hip); side: leg angle outward
    const d = clamp(Math.hypot(f, h), 0.2, this.L1 + this.L2 - 0.002), a = Math.atan2(f, h);
    const bend = Math.acos(clamp((d * d - this.L1 * this.L1 - this.L2 * this.L2) / (2 * this.L1 * this.L2), -1, 1));
    const c = Math.acos(clamp((this.L1 * this.L1 + d * d - this.L2 * this.L2) / (2 * this.L1 * d), -1, 1));
    this.pose('thigh' + n, -(a + c), turn, side); this.pose('shin' + n, bend); this.pose('foot' + n, a + c - bend + toe, 0, -side);
  }
  /** Copy a blend of clips into the pose targets. */
  fromClip(B, w = 1, upper = false) { this.moves.order.forEach((n, i) => { if (upper && /^(legs|thigh|shin|foot)/.test(n)) return; this.moves.read(B, i, q1); if (w >= 1) this.q[n].copy(q1); else this.q[n].slerp(q1, w); }); }
  /** Armour is wider than a person: hold the arms a little away from the hips, and close the hands. */
  tuck(out, grip) { for (const [n, k] of [['L', 1], ['R', -1]]) { this.q['arm' + n].premultiply(q1.setFromEuler(e1.set(0, 0, k * out))); q2.setFromEuler(e1.set(-grip * 1.45, 0, 0)); this.q['fing' + n].slerp(q2, 0.7); q2.setFromEuler(e1.set(-0.12 - grip * 1.6, 0, 0)); this.q['tip' + n].slerp(q2, 0.7); } }
  /** A one-off move (punch, throw, stagger) over whatever the body is doing. */
  overlay(dt, moving) { const c = this.clip; if (!c) return; c.t += dt * c.speed; const left = (c.end - c.t) / c.speed; c.w = clamp(Math.min(c.w + dt / c.fade, Math.max(0, left) / 0.16)); if (left <= 0) { this.clip = null; return; } const B = this.moves.clear(this.B2); this.moves.mix(B, c.name, c.t, 1); this.fromClip(B, smooth(c.w), c.upper || (moving && !c.full)); this.clipH = c.full ? B.h[1] * this.leg : 0; }
  /** Moves that no recording covers: the kick, the double palm, lifting, throwing and the finishing blow. */
  acts(dt) {
    const a = this.act; if (!a) return; a.t += dt; const k = a.t / a.d, s = (x, y) => smooth((k - x) / (y - x)), A = this.arm.bind(this), P = this.pose.bind(this); if (k >= 1) { this.act = null; return; }
    const palms = (d, u) => { for (const n of ['L', 'R']) A(n, { x: lerp(0.75 * d, -1.5, u), out: lerp(0.42, 0.1, u), bend: lerp(2.1 * d, 0.06, u), tw: 0.95, ext: 1.25 * u, grip: lerp(0.5, 0.04, u) }); P('torso', 0.42 * u - 0.16 * d); P('chest', 0.12 * u - 0.14 * d); P('head', -0.42 * u + 0.1 * d); P('thighL', -0.75 * u - 0.2 * d, 0, 0.1); P('shinL', 0.62 * u + 0.3 * d); P('footL', 0.1 * u - 0.1 * d); P('thighR', 0.5 * u - 0.1 * d, 0, -0.1); P('shinR', 0.3 * u + 0.3 * d); P('footR', 0.2 * u - 0.2 * d); };
    if (a.name === 'kick') { const c = s(0, 0.24) * (1 - s(0.66, 1)), e = s(0.24, 0.4) * (1 - s(0.56, 0.74)); P('thighR', -1.15 * c - 0.5 * e, -0.2 * e, -0.12 * c); P('shinR', 1.9 * c * (1 - e) + 0.04); P('footR', -0.35 * e + 0.3 * c * (1 - e)); P('thighL', 0.14 * e, 0, 0.1); P('shinL', 0.22 * c); P('footL', -0.3 * c); P('torso', -0.5 * e + 0.1 * c * (1 - e), 0.4 * e); P('chest', -0.1 * e, 0.3 * e); P('head', 0.42 * e, -0.5 * e); A('L', { x: -0.95, out: 0.3, bend: 1.95, tw: 0.5, grip: 1 }); A('R', { x: 0.25 + 0.5 * e, out: 0.55, bend: 1.3, tw: 0.5, grip: 1 }); }
    else if (a.name === 'palms') palms(s(0, 0.24) * (1 - s(0.26, 0.36)), s(0.26, 0.36) * (1 - s(0.72, 1)));
    else if (a.name === 'finish') {
      if (k < 0.5) { const d = s(0, 0.12) * (1 - s(0.13, 0.2)), u = s(0.13, 0.2) * (1 - s(0.38, 0.5)); A('R', { x: lerp(0.7 * d, -2.5, u), out: 0.2, bend: lerp(1.5 * d + 0.4, 0.75, u), tw: 0.5, grip: 1 }); A('L', { x: 0.3, out: 0.45, bend: 1.7, tw: 0.5, grip: 1 }); P('torso', 0.4 * d - 0.28 * u, -0.6 * d + 0.7 * u); P('chest', 0.1 * d - 0.15 * u, -0.3 * d + 0.35 * u); P('head', -0.3 * d - 0.1 * u, 0.6 * d - 0.7 * u); P('thighL', -0.55 * d - 0.15 * u, 0, 0.12); P('shinL', 0.95 * d + 0.15 * u); P('footL', -0.35 * d); P('thighR', -0.2 * d + 0.4 * u, 0, -0.12); P('shinR', 0.9 * d + 0.2 * u); P('footR', -0.4 * d + 0.4 * u); }
      else palms(s(0.5, 0.58) * (1 - s(0.6, 0.65)), s(0.6, 0.65) * (1 - s(0.86, 1)));
    }
    else if (/^slash|whirl/.test(a.name)) { // the right arm cuts, hips and shoulders lead it, the left arm balances
      const w = s(0, 0.2) * (1 - s(0.24, 0.3)), c = s(0.24, 0.52), o = 1 - s(0.72, 1), up = a.name === 'slash3', back = a.name === 'slash2', sg = back ? -1 : 1, tw = (lerp(-0.7, 0.75, c) * sg) * o * (up ? 0.35 : 1) * Math.min(1, k * 7);
      if (up) A('R', { x: lerp(-3.0, -0.75, c) * o, out: lerp(0.28, 0.02, c), bend: lerp(1.15, 0.1, c), tw: 0.45, grip: 1 }); else if (a.name === 'whirl') A('R', { x: -1.42 * o, out: lerp(0.2, 1.35, s(0, 0.2)) * o + 0.1, bend: 0.12, tw: 0.5, grip: 1 }); else A('R', { x: lerp(-1.62, -1.34, c) * o, out: (back ? lerp(-0.95, 1.45, c) : lerp(1.5, -0.85, c)) * o, bend: lerp(0.85, 0.08, s(0.18, 0.4)), tw: back ? 0.9 : 0.35, grip: 1 });
      A('L', { x: 0.35 * o, out: 0.5 + 0.35 * c * o, bend: 1.15, tw: 0.5, grip: 1 }); P('torso', (up ? lerp(-0.25, 0.5, c) : 0.16) * o, tw * 0.8); P('chest', (up ? lerp(-0.2, 0.22, c) : 0.04) * o, tw * 0.55); P('head', up ? -0.2 * o : 0, -tw * 1.05); P('thighR', (-0.35 * w + 0.42 * c) * o, 0, -0.14); P('shinR', 0.35 * o); P('footR', 0.05 * o); P('thighL', (0.2 * w - 0.72 * c) * o, 0, 0.12); P('shinL', (0.2 + 0.62 * c) * o); P('footL', 0.02 * o);
    }
    else if (a.name === 'lasers') { const u = s(0.02, 0.16) * (1 - s(0.9, 1)); for (const n of ['L', 'R']) A(n, { x: 0, out: lerp(0.3, 1.56, u), bend: lerp(1.6, 0.03, u), tw: 0.5, ext: 0.35 * u, grip: 1 }); P('torso', 0.1 * u); P('chest', -0.12 * u); P('head', 0.12 * u); P('thighL', -0.55 * u, 0, 0.22 * u); P('shinL', 0.95 * u); P('footL', -0.38 * u); P('thighR', -0.18 * u, 0, -0.26 * u); P('shinR', 0.62 * u); P('footR', -0.42 * u); }
    else if (a.name === 'summon') { const u = s(0, 0.3) * (1 - s(0.72, 1)); A('R', { x: -2.75 * u, out: 0.22, bend: 0.25 + 0.5 * (1 - u), tw: 0.5, grip: lerp(0.4, 1, u) }); P('chest', -0.12 * u, -0.12 * u); P('head', -0.35 * u); }
    else if (a.name === 'lift') { const q = Math.sin(this.t * 2.1) * 0.03, u = smooth(a.t / 0.36), d = 1 - u; for (const n of ['L', 'R']) A(n, { x: lerp(-1.1, -2.92, u) + q, out: 0.3, bend: 0.35 + 0.5 * d, tw: 0.92, ext: 1.15, grip: 0.22 }); P('torso', 0.6 * d - 0.05 + q); P('chest', -0.08); P('head', -0.05); this.bent = d; }
    else if (a.name === 'cradle') { for (const n of ['L', 'R']) A(n, { x: -0.95, out: 0.02, y: 0.5, bend: 0.95, tw: 0.35, ext: 0, grip: 0.2 }); P('chest', -0.06); }
    else if (a.name === 'throw') { const u = s(0, 0.3), r = 1 - s(0.55, 1); for (const n of ['L', 'R']) A(n, { x: lerp(-3.15, -0.95, u) * r, out: 0.24, bend: lerp(0.7, 0.08, u), tw: 0.9, ext: lerp(1.2, 0.3, u), grip: 0.15 }); P('torso', lerp(-0.32, 0.5, u) * r); P('chest', lerp(-0.12, 0.16, u) * r); P('head', lerp(0.25, -0.45, u) * r); }
    else pose(this, a, P, A);
  }
  /** Bend a leg so its ankle moves by dy, without turning the foot. */
  reach(n, dy, pitch) {
    const T = this.joints['thigh' + n], S = this.joints['shin' + n], F = this.joints['foot' + n]; q2.copy(T.quaternion).multiply(S.quaternion).multiply(F.quaternion); // foot, in hip space
    v1.set(0, -this.L2, 0).applyQuaternion(S.quaternion); v1.y -= this.L1; v1.applyQuaternion(T.quaternion); v2.copy(v1); v2.y += dy; const d0 = v1.length(), d = clamp(v2.length(), 0.25, this.L1 + this.L2 - 0.003), bend = Math.acos(clamp((d * d - this.L1 * this.L1 - this.L2 * this.L2) / (2 * this.L1 * this.L2), -1, 1)); S.quaternion.setFromEuler(e1.set(bend, 0, 0)); // a knee is a hinge
    v3.set(0, -this.L2, 0).applyQuaternion(S.quaternion); v3.y -= this.L1; v3.applyQuaternion(T.quaternion).normalize(); T.quaternion.premultiply(q1.setFromUnitVectors(v3, v2.normalize())); F.quaternion.copy(q1.copy(T.quaternion).multiply(S.quaternion).invert()).multiply(q2).multiply(q1.setFromEuler(e1.set(pitch, 0, 0)));
  }
  /** Keep the soles on the real ground: the lower foot carries the body, and neither may sink in. */
  plant(oL, oR, pL, pR) {
    const J = this.joints, low = (n) => { const T = J['thigh' + n], S = J['shin' + n], F = J['foot' + n]; q2.copy(T.quaternion).multiply(S.quaternion); v1.set(0, -this.L1, 0).applyQuaternion(T.quaternion); v2.set(0, -this.L2, 0).applyQuaternion(q2); const y = v1.add(v2).applyQuaternion(J.legs.quaternion).y; q2.multiply(F.quaternion); v3.set(0, -0.06, 0.15).applyQuaternion(q2); v1.set(0, -0.06, -0.08).applyQuaternion(q2); return y + Math.min(v3.y, v1.y) - 0.01; };
    const a = low('L'), b = low('R'), y = this.body.position.y + this.hip, m = Math.min(a, b) + y; this.body.position.y -= m > 0 ? m * this.stick : m; /* walking, one foot always carries him; running, he flies between two steps, but never sinks in */ const base = this.body.position.y + this.hip; for (const [n, l, o, p] of [['L', a, oL, pL], ['R', b, oR, pR]]) { const h = l + base, up = clamp(1 - h / 0.3); this.reach(n, o * (o > 0 ? 1 : up) - this.motion.drop, p * up); } this.body.position.y += this.motion.drop;
  }
  /** Ground height under a foot, at the heel and the toe, relative to the soles. */
  feel(n, s) { const p = this.joints['foot' + n].getWorldPosition(v1); p.x += s.v.x * 0.045; p.z += s.v.z * 0.045; const Z = this.size, fx = Math.sin(s.yaw) * Z, fz = Math.cos(s.yaw) * Z, y = s.sole, g = (d) => (s.ground(p.x + fx * d, p.z + fz * d, y) - y) / Z; return { heel: g(-0.08), toe: g(0.14) }; }
  /**
   * s: {mode, speed, moveAngle, thrust, aim (world dir), aimL, aimR, landT, landHard, launchT, strikeT, vy, beam, bank, v, yaw, lookYaw, lookPitch,
   * alt, hurt (0..1 hull lost), power, sole, ground(x, z, y), show}
   */
  update(dt, s) {
    this.t += dt; const t = this.t, M = this.motion, P = (...a) => this.pose(...a), J = this.joints, A = this.arm.bind(this), aiming = s.aimL > 0.05 || s.aimR > 0.05 || s.beam;
    M.sense(dt, s.v, s.yaw); const low = smooth((s.hurt - 0.6) / 0.25), breath = Math.sin(t * (1.7 + low * 1.9)) * (0.014 + low * 0.03);
    this.q.legs.copy(ID); let bob = 0, shift = 0, rate = 16, legYaw = 0, w = 1, look = 0.8, still = false, clip = 0; this.stick = 0;
    const open = s.mode === 'boost' ? 1 : s.mode === 'hover' ? 0.62 : 0.12, fast = clamp(s.v.length() / 60); P('finL', 0.1 + open * 0.55 + clamp(-M.a.f / 60) * 0.7, open * 0.35, open * 0.2); P('finR', 0.1 + open * 0.55 + clamp(-M.a.f / 60) * 0.7, -open * 0.35, -open * 0.2); this.visor += (this.visorTo - this.visor) * ease(7, dt); this.man.visible = (this.visor > 0.04 || (!this.big && this.build.value < 0.97)) && !this.inside; this.inner.visible = !this.man.visible && !this.inside; P('face', -this.visor * 1.75); J.face.position.set(0, 0.16 + this.visor * 0.012, -0.012 - this.visor * 0.004);
    // a landing is held for a moment when nothing pushes on, and shaken off at once when running
    if (s.landT > this.lastLand) { this.landK = s.landHard; this.land = 0.35 + 0.65 * s.landHard; } this.lastLand = s.landT; this.land = Math.max(0, this.land - dt * (s.skid > 0.5 ? 0.55 : s.speed > 2 || s.mode !== 'ground' ? 3 : 1));
    if (s.mode === 'ground') {
      const v = s.speed; still = v <= 0.4; const G = M.planted(dt, s.yaw, still && !this.land); if (dt > 0) M.ground(dt, this.feel('L', s), this.feel('R', s)); const H = this.hip - 0.06;
      const mv = this.moves, C = mv.clips, B = mv.clear(this.B), g = (n) => C[n].gait * this.leg;
      if (!still) {
        // Four recorded gaits share one stride clock that starts when the left foot lands, so any speed in between is a real gait. Above the speed of the recording both the stride and the step rate grow, as with a real sprinter.
        const run = clamp((v - 2) / 7); let ang = s.moveAngle, dir = 1; if (Math.abs(ang) > Math.PI / 2 + 0.1) { ang -= Math.sign(ang) * Math.PI; dir = -1; } legYaw = ang * (dir < 0 ? 1 : 0.9);
        const j = smooth((v - 1.9) / 1.5), k = smooth((v - 3.7) / 1.4), l = smooth((v - 5) / 2.6), K = { walk: 1 - j, jog: j * (1 - k), run: j * k * (1 - l), sprint: j * k * l }; let stride = 0, own = 0; for (const n in K) { stride += K[n] * g(n) * C[n].t; own += K[n] * g(n); }
        const over = v / own, long = over > 1 ? over ** 0.52 : over ** 0.35, prev = this.phase; this.phase = (this.phase + (dt * v * dir) / (stride * long) + 1) % 1; M.resting(dt, false);
        if (dt > 0 && Math.floor(prev * 2) !== Math.floor(this.phase * 2)) this.onStep?.(run);
        for (const n in K) mv.mix(B, n, this.phase * C[n].t, K[n]); this.fromClip(B); this.tuck(0.07 + 0.04 * run, 0.35 + run * 0.35); const reach = clamp(long, 0.72, 1.34); for (const n of ['thighL', 'thighR']) { q2.copy(this.q[n]); this.q[n].copy(ID).slerp(q2, reach); } // longer steps swing the thigh further
        const air = Math.max(0, long - 1) * 0.1 * Math.abs(Math.sin((this.phase - 0.2) * 6.283)); bob = B.h[1] * this.leg + 0.012 + air; this.stick = 1 - smooth((v - 2.2) / 1.6); clip = 1; rate = 34; look = 0.6; w = 0.4; if (low > 0) this.q.torso.multiply(q1.setFromEuler(e1.set(low * 0.16, 0, 0)));
      } else {
        const a = M.resting(dt, !aiming && !this.land), sw = M.sway.x, c = aiming ? 0.05 : 0, k = a?.k ?? 0, is = (n) => (a?.name === n ? k : 0), p = (a?.p ?? 0) * 6.283, S = a?.s ?? 1; legYaw = s.brawl ? 0 : G.yaw;
        shift = sw * 0.035; bob = -0.013 - c + breath * 0.25 + M.drop - M.sink.x * 0.35;
        mv.mix(B, 'idle', t * 0.8, 1); this.fromClip(B); this.q.legs.copy(ID); this.legIK('L', 0.08, H + bob - G.L - M.offL, M.pitL, 0.1 - shift / this.leg, 0.24); this.legIK('R', -0.09, H + bob - G.R - M.offR, M.pitR, -0.1 - shift / this.leg, -0.3);
        const palm = is('palm'), fist = is('fists'), sh = is('shoulders'), flex = 0.5 - 0.5 * Math.cos(p * 3);
        A('L', { x: lerp(0.05, -0.5, low) + breath * 1.4 - 0.1 * fist + Math.sin(p) * 0.25 * sh, out: 0.19 + 0.16 * fist + breath + Math.max(0, -sw) * 0.03, y: 0.5 * low, bend: lerp(0.34, 1.75, low) + 0.4 * fist, tw: 0.42, ext: 0.06, grip: lerp(0.42, 0.95, Math.max(fist * flex, low)) });
        A('R', { x: 0.09 + breath * 1.4 - 0.75 * palm - 0.1 * fist + Math.sin(p) * 0.25 * sh, out: 0.19 + 0.16 * fist + breath + Math.max(0, sw) * 0.03 - 0.05 * palm, y: 0.35 * palm, bend: 0.3 + 1.3 * palm + 0.4 * fist, tw: lerp(0.42, 0.04, palm), ext: 0.06 - 0.25 * palm, grip: lerp(lerp(0.42, 0.95, fist * flex), flex, palm) });
        P('torso', 0.02 + breath * 0.6 + low * 0.24 - 0.05 * fist, Math.sin(p) * S * 0.1 * is('look'), sw * 0.045); P('chest', breath - 0.09 * (sh + fist + is('sky')) + low * 0.08, Math.sin(p) * S * 0.2 * is('look') - 0.12 * palm, -sw * 0.05);
        P('head', -0.02 + low * 0.18 + 0.42 * palm - 0.5 * is('sky') + Math.sin(p) * 0.12 * is('neck'), Math.sin(t * 0.45) * 0.06 + Math.sin(p) * S * (0.85 * is('look') + 0.4 * is('sky')) - 0.32 * palm, Math.sin(p) * S * 0.34 * is('neck') + sw * 0.03); rate = a ? 7 : 11; look = 0.8 * (1 - k);
      }
      if (s.skid > 0.02 && Math.abs(s.moveAngle) < 1.7) { // boots dug in: one leg out in front, weight behind it
        const k = smooth(s.skid) * smooth(v / 4), side = s.pivot || 1, F = side > 0 ? 'L' : 'R', K = side > 0 ? 'R' : 'L', m = side; bob = lerp(bob, -0.24, k); const keep = this.keep; for (const n of LEGS) keep[n].copy(this.q[n]);
        this.legIK(F, 0.56, H + bob - 0.02, 0.22, 0.1 * m, 0.2 * m); this.legIK(K, -0.3, H + bob, 0.62, -0.16 * m, -0.45 * m); for (const n of LEGS) this.q[n].copy(q1.copy(keep[n]).slerp(this.q[n], k));
        for (const [n, x, y] of [['torso', -0.3, 0.32 * m], ['chest', -0.02, 0.2 * m], ['head', 0.22, -0.4 * m]]) this.q[n].slerp(q1.setFromEuler(e1.set(x, y, -0.1 * m * (n !== 'head'), 'XYZ')), k); for (const n of ARMS) keep[n].copy(this.q[n]);
        A(F, { x: 0.75, out: 0.85, bend: 0.55, tw: 0.7, ext: 0.7, grip: 0.1 }); A(K, { x: -0.7, out: 0.75, bend: 0.6, tw: 0.7, ext: 0.6, grip: 0.15 }); for (const n of ARMS) this.q[n].copy(q1.copy(keep[n]).slerp(this.q[n], k)); this.stick = Math.max(this.stick, k); rate = 24;
      }
      if (this.land > 0) { // one knee and one fist to the ground after a hard drop, then rise
        const k = smooth(this.land / 0.42) * this.landK, drop = 0.5 * k; bob -= drop;
        this.legIK('L', lerp(0.1, 0.24, k), H + bob - M.offL, M.pitL, 0.09, 0.15); this.legIK('R', lerp(-0.1, -0.36, k), H + bob - M.offR, 0.85 * k + M.pitR, -0.12, -0.1);
        P('torso', 0.8 * k, -0.25 * k); P('chest', 0.18 * k, -0.2 * k); A('R', { x: -0.95 * k, out: 0.12, bend: 0.12, tw: 0.5, grip: 1 }); A('L', { x: 0.85 * k, out: 0.25 + 0.5 * k, bend: 0.35, tw: 0.8, ext: 0.4 * k, grip: 0.3 }); P('head', -0.6 * k, 0.2 * k); rate = 26; look = 0; w = 0.4;
      }
    } else if (s.mode === 'boost') { // slow: half upright, arms spread to steady him, legs trailing. Fast: one straight line, arms along the body.
      M.resting(dt, false); M.planted(dt, s.yaw, false); const f = s.flat ?? 1, u = 1 - f, br = smooth(s.brake ?? 0), B = s.bank, q = Math.sin(t * 41) * 0.012 * f * fast + Math.sin(t * 9) * 0.012, slow = Math.sin(t * 1.5) * 0.09 * u, sv = Math.sin(t * 0.53) > 0.72 ? Math.sin(t * 1.1) * u : 0; look = lerp(0.6, 0.3, f);
      const arm = (n, k, o) => A(n, { x: lerp(lerp(0.34, 0.14, f) + q * k, -1.18, br), out: lerp(lerp(0.52, 0.17, f) + Math.max(0, B * k) * lerp(0.2, 0.42, f) - Math.max(0, -B * k) * 0.06 + o, 0.42, br), bend: lerp(lerp(0.42, 0.08, f), 0.5, br), tw: 0.95, ext: lerp(lerp(1.0, 1.42, f), 1.35, br), grip: lerp(0.2, 0.06, f) }); arm('L', 1, slow); arm('R', -1, -slow);
      P('thighL', lerp(lerp(-0.3, 0.04, f) + slow + q - B * 0.1, -1.15, br), 0, lerp(0.1, 0.03, f) + 0.08 * br); P('thighR', lerp(lerp(0.12, 0.08, f) - slow - q + B * 0.1, -0.72, br), 0, -lerp(0.1, 0.03, f) - 0.08 * br); P('shinL', lerp(lerp(0.62, 0.05, f) + Math.max(0, B) * 0.4, 0.75, br)); P('shinR', lerp(lerp(0.34, 0.1, f) + Math.max(0, -B) * 0.4, 0.95, br)); P('footL', lerp(lerp(0.55, 0.92, f), -0.35, br)); P('footR', lerp(lerp(0.6, 0.92, f), -0.2, br));
      P('torso', lerp(lerp(0.02, -0.08, f), 0.12, br), 0, -B * 0.12); P('chest', lerp(-0.1, -0.06, br), B * 0.24, -B * 0.1); P('head', lerp(lerp(-0.2, -0.95, f), -0.1, br), sv * 0.5, B * 0.28); rate = lerp(9, 13, br); w = lerp(0.5, 0.3, f);
    } else { // hover, jump, fall
      M.resting(dt, false); M.planted(dt, s.yaw, false); const air = s.mode === 'air', q = Math.sin(t * 2.3) * 0.05, q2 = Math.sin(t * 1.7 + 1) * 0.05, fall = air ? clamp(-s.vy / 25) : 0, up = air && s.vy > 0 ? 1 : 0, brk = air ? 0 : smooth((-M.a.f - 14) / 34), kick = smooth(s.launchT / 0.35), reach = fall * smooth(1 - s.alt / Math.max(4, -s.vy * 0.35)), wind = Math.sin(t * 7) * 0.12 * fall, hv = air ? 0 : 1, sn = Math.sin(s.yaw), cn = Math.cos(s.yaw), vf = clamp((s.v.x * sn + s.v.z * cn) / 15, -1, 1) * hv, vl = clamp((s.v.x * cn - s.v.z * sn) / 15, -1, 1) * hv, cl = clamp(s.vy / 14, -1, 1) * hv, rise = Math.max(0, cl), sink = Math.max(0, -cl), tread = Math.sin(t * 1.25) * 0.1 * hv * (1 - Math.abs(vf)); // where the push goes, the legs trail the other way
      const arm = (n, o, wv, k) => A(n, { x: 0.12 - fall * 0.5 - brk * 1.05 + kick * 0.1 + wv + 0.3 * vf - 0.35 * sink, out: 0.38 + o + fall * 0.65 - kick * 0.2 - brk * 0.1 - 0.16 * rise + 0.34 * sink + 0.22 * Math.max(0, -vl * k), bend: 0.32 + fall * 0.35 - kick * 0.25 + up * 0.3 - 0.18 * rise + 0.3 * sink, tw: lerp(0.9, 0.5, fall), ext: air ? lerp(0.1, 0.5, fall) : 0.95 + kick * 0.2, grip: air ? 0.5 - fall * 0.35 : 0.12 }); arm('L', q, wind, 1); arm('R', q2, -wind, -1);
      P('thighL', -0.14 - q + tread - up * 0.75 - brk * 0.65 + kick * 0.12 - reach * 0.2 + 0.3 * vf - 0.3 * sink + 0.1 * rise, 0, 0.07 - 0.24 * vl); P('thighR', 0.05 + q2 - tread - fall * 0.35 - brk * 0.4 + kick * 0.02 + 0.2 * vf - 0.12 * sink, 0, -0.07 - 0.24 * vl); P('shinL', 0.36 + up * 0.8 - kick * 0.25 + brk * 0.15 - reach * 0.1 + 0.28 * Math.max(0, vf) + 0.4 * sink - 0.24 * rise); P('shinR', 0.26 + fall * 0.5 - kick * 0.2 + brk * 0.3 - reach * 0.4 + 0.16 * Math.max(0, vf) + 0.25 * sink - 0.16 * rise); P('footL', 0.5 + kick * 0.45 - brk * 0.7 - reach * 0.6); P('footR', 0.5 + kick * 0.45 - brk * 0.7 - reach * 0.6);
      P('torso', 0.05 - kick * 0.12 + brk * 0.18 + fall * 0.12 + low * 0.12, 0, q2 * 0.4); P('chest', q * 0.4 + breath - kick * 0.08, 0, -q2 * 0.3); P('head', -0.05 - kick * 0.25); rate = kick > 0 ? 18 : 10; w = 0.55; look = 0.7;
    }
    if (s.evade && s.mode !== 'ground') { P('shinL', 0.9); P('shinR', 0.7); P('thighL', -0.6); P('thighR', -0.25); rate = 26; }
    if (s.beam) { P('chest', -0.16); for (const n of ['L', 'R']) A(n, { x: 0.5, out: 0.75, bend: 0.6, tw: 0.4, grip: 1 }); }
    if (s.strikeT > 0) { const k = Math.sin(smooth(1 - s.strikeT) * Math.PI); P('torso', 0.2, 0.75 * k); P('chest', 0.05, 0.4 * k); A('L', { x: 0.8, out: 0.4, bend: 1.6, grip: 1 }); s.aimR = 1; }

    this.overlay(dt, s.mode !== 'ground' || !still); this.acts(dt); if (this.clip?.full) { bob = lerp(bob, this.clipH, smooth(this.clip.w)); clip = 1; this.stick = 0; legYaw = 0; w = 0.2; look = 0; } if (this.clip || this.act) rate = this.act?.name === 'lift' ? Math.max(rate, 22) : 46; if (s.brawl) { look = 0; w = 0.25; if (s.mode === 'ground') { clip = 1; this.stick = 1; bob = -0.05; if (this.clip && this.clip.name !== 'swing') { this.legIK('L', 0.27, this.hip - 0.13, 0, 0.13, 0.12); this.legIK('R', -0.3, this.hip - 0.13, 0.42, -0.14, -0.5); } } }
    const k = ease(rate, dt);
    for (const n of Object.keys(J)) { this.b[n].slerp(this.q[n], k); if (n !== 'legs') J[n].quaternion.copy(this.b[n]); }
    this.legTurn = (this.legTurn ?? 0) + (legYaw - (this.legTurn ?? 0)) * ease(still ? 40 : 14, dt); J.legs.quaternion.setFromAxisAngle(YUP, this.legTurn).multiply(this.b.legs);
    this.body.position.y += (bob - this.body.position.y) * ease(clip ? 60 : 28, dt); this.body.position.x += (shift - this.body.position.x) * ease(20, dt);
    if (clip) this.plant(M.offL, M.offR, M.pitL, M.pitR);
    // weight and follow-through, layered over whatever the pose is
    // one hand up: that shoulder comes forward. A target far to the side or behind turns the whole trunk, and the head looks over the shoulder.
    const one = (s.aimR ?? 0) - (s.aimL ?? 0), up = Math.max(s.aimL ?? 0, s.aimR ?? 0), rel = Math.atan2(Math.sin((s.aimYaw ?? 0)), Math.cos(s.aimYaw ?? 0)), away = (Math.abs(rel) > 2.9 ? (one >= 0 ? -1 : 1) : Math.sign(rel)) * Math.max(0, Math.abs(rel) - 0.95), tw = this.tw.step((one * 0.3 + clamp(away, -1.75, 1.75)) * up * (1 - 0.85 * (s.flat ?? 0)), dt);
    if (Math.abs(tw) > 0.002) { this.turnY('torso', tw * 0.46); this.turnY('chest', tw * 0.54); }
    const back = up > 0.3 && Math.abs(rel) > 1.9; M.look(dt, back ? clamp(Math.atan2(Math.sin(rel - tw), Math.cos(rel - tw)), -1.25, 1.25) : s.lookYaw - tw * 0.8, s.lookPitch, back ? 1 : look); const { lean, tilt, twist, lead, jerkP, jerkR, jerkY } = M, hy = M.lookY.x, hp = M.lookP.x;
    this.add('torso', lean.x * 0.75 * w + jerkP.x * 0.6, -twist.x * 0.55 * w + jerkY.x * 0.5, -tilt.x * w + jerkR.x * 0.6); this.add('chest', lean.x * 0.3 * w + jerkP.x * 0.5 - hp * 0.18, -twist.x * 0.35 * w + jerkY.x * 0.3 + hy * 0.25, -tilt.x * 0.35 * w + jerkR.x * 0.4);
    this.add('head', -lean.x * 0.6 * w + jerkP.x * 0.8 - hp * 0.75, lead.x * w - jerkY.x * 0.6 + hy * 0.72, tilt.x * 0.7 * w - jerkR.x * 0.5);
    this.add('armL', M.armL.x * w + jerkP.x * 0.5, 0, M.outL.x * w + jerkR.x * 0.4); this.add('armR', M.armR.x * w + jerkP.x * 0.5, 0, -M.outR.x * w + jerkR.x * 0.4); this.add('foreL', -Math.abs(M.armL.x) * 0.4 * w); this.add('foreR', -Math.abs(M.armR.x) * 0.4 * w);
    { const f = Math.sin(t * 47) * 0.05 * fast; this.add('finL', M.finA.x + f, 0, M.outL.x * 0.4); this.add('finR', M.finB.x - f, 0, -M.outR.x * 0.4); }
    // Aiming arms: rotate the straight arm onto the exact aim direction, palm open, fingers back.
    for (const [n, w] of [['L', s.aimL], ['R', s.aimR]]) if (w > 0.01) {
      const sd = n === 'L' ? 1 : -1, fist = s.strikeT > 0 && n === 'R', i = n === 'L' ? 0 : 1, rc = this.rec[i]; this.rec[i] = Math.max(0, rc - dt * 6.5); this.root.updateWorldMatrix(true, true);
      v1.copy(s.aim).applyQuaternion(J.chest.getWorldQuaternion(q1).invert()).normalize();
      const bend = 0.16 + 0.5 * rc; v1.applyAxisAngle(v2.crossVectors(v1, YUP).normalize(), 0.5 * bend * -0.9).normalize(); /* never a stick: the elbow gives, and the palm stays on the line */ q1.setFromUnitVectors(DOWN, v1); if (w < 0.12) this.aq[i].copy(J['arm' + n].quaternion); this.aq[i].rotateTowards(q1, dt * 15); J['arm' + n].quaternion.slerp(this.aq[i], w); J['fore' + n].quaternion.slerp(q1.setFromEuler(e1.set(-bend, -sd * 0.95, 0, 'XYZ')), w); J['hand' + n].quaternion.slerp(q1.setFromEuler(e1.set(fist ? 0 : 1.3 + 0.25 * rc, -sd * 2.19, 0, 'YXZ')), w); const g = fist ? 1 : 0.02; J['fing' + n].quaternion.slerp(q1.setFromEuler(e1.set(-g * 1.45, 0, 0, 'XYZ')), w); J['tip' + n].quaternion.slerp(q1.setFromEuler(e1.set(-0.1 - g * 1.6, 0, 0, 'XYZ')), w);
    }
    // the suit shows how much it has taken: soot and embers, and lights that fail near the end
    this.dmg.value += (clamp(s.hurt * 1.15) - this.dmg.value) * ease(3, dt); this.root.getWorldQuaternion(q1); this.scars.forEach((o, i) => { o.w = Math.max(0, Math.min(o.w, s.hurt * 5) - dt * 0.012); v1.copy(o.d).applyQuaternion(q1); this.scarU.value[i].set(v1.x, v1.y, v1.z, o.w); }); const fail = low > 0.1 && Math.sin(t * 31) * Math.sin(t * 7.3) > 0.62 ? 0.25 : 1; this.glow.color.copy(this.glowC).multiplyScalar((this.one ? 1.9 : 3) * fail * (1 + 0.8 * s.power) * (1 + 0.05 * Math.sin(t * 3)));
    this.flames.forEach((f) => {
      const kd = f.userData.kind, aim = kd === 'L' ? s.aimL : s.aimR, th = kd === 'L' || kd === 'R' ? s.thrust * (1 - aim) * 0.85 : kd === 'back' ? Math.max(0, s.thrust - 0.35) * 1.4 : s.thrust, u = f.material.uniforms;
      u.k.value += (th - u.k.value) * ease(18, dt); u.time.value = t; f.visible = u.k.value > 0.03 && !(this.inside && kd.length > 1);
      const len = f.userData.len * (0.35 + u.k.value) * (0.92 + Math.random() * 0.16); f.scale.set(f.userData.w * (0.7 + u.k.value * 0.5), len, f.userData.w * (0.7 + u.k.value * 0.5));
    });
  }
}
