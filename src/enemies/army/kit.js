import * as THREE from 'three';
import { EXTRAS } from '../../core/extras.js';
import { Moves } from '../../player/moves.js';
import { farPatch, far } from '../../world/sunshadow.js';
import { foes } from '../flesh.js';

/** Everything the Hollow Guard is made of: bodies from tools/army.py, recorded movement from tools/army_moves.py. */
export const army = { ready: false, small: false, joints: {}, maps: {}, moves: null };
const get = (base, f) => fetch(`${base}army/${f}`);
EXTRAS.push(async (base, small) => {
  if (army.ready && (small || !army.small)) return; const again = army.ready;
  const pic = async (f) => { let im = await createImageBitmap(await (await get(base, f)).blob(), { colorSpaceConversion: 'none' }); if (small) { const h = await createImageBitmap(im, { resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, resizeQuality: 'high' }); im.close(); im = h; } const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = small ? 1 : 4; t.needsUpdate = true; return t; };
  const kinds = ['guard', 'lattice'], maps = await Promise.all(kinds.map((k) => Promise.all([pic(`${k}_n.jpg`), pic(`${k}_m.jpg`)]))); kinds.forEach((k, i) => { army.maps[k]?.forEach((t) => t.dispose()); army.maps[k] = maps[i]; army.maps[k].up = false; }); army.small = small; if (again) return;
  const [mm, mb, ...parts] = await Promise.all([get(base, 'moves.json').then((r) => r.json()), get(base, 'moves.bin').then((r) => r.arrayBuffer()), ...kinds.flatMap((k) => [get(base, `${k}.json`).then((r) => r.json()), get(base, `${k}.bin`).then((r) => r.arrayBuffer())])]);
  army.moves = new Moves(mm, mb); army.parent = mm.parent; kinds.forEach((k, i) => { army.joints[k] = unpack(parts[i * 2], parts[i * 2 + 1]); }); army.ready = true;
});
function unpack(meta, bin) {
  const out = {}; for (const [j, h] of Object.entries(meta)) { let at = h.at; const V = h.v, next = (T, n) => { const a = new T(bin, at, n); at += Math.ceil((n * T.BYTES_PER_ELEMENT) / 4) * 4; return a; }; out[j] = { V, k: h.k, pos: next(Int16Array, V * 3), nor: next(Int16Array, V * 3), uv: next(Uint16Array, V * 2), id: next(Uint8Array, V * 2), tri: h.t.map((n) => next(Uint16Array, n * 3)), plates: h.plates }; }
  return out;
}
const made = new Map();
/**
 * One body: all its parts in one mesh, each corner tied to one bone, at three levels of detail that share the corners.
 * parts: [[joint in the file, bone number, side (1 as drawn, -1 mirrored), scale (one number or three), moved by]]. marks: { plate: [cell, size, x, y, axis] } puts a stencil from the decal sheet on a plate.
 */
export function build(key, from, parts, marks = {}) {
  if (made.has(key)) return made.get(key); const J = army.joints[from]; let V = 0; const n = [0, 0, 0]; for (const [j] of parts) { V += J[j].V; J[j].tri.forEach((t, i) => (n[i] += t.length)); }
  const P = new Float32Array(V * 3), N = new Float32Array(V * 3), U = new Float32Array(V * 2), T = new Float32Array(V * 2), D = new Float32Array(V * 2).fill(-1), S = new Uint16Array(V * 4), W = new Float32Array(V * 4), I = n.map((c) => new (V > 65535 ? Uint32Array : Uint16Array)(c)), o = [0, 0, 0]; let b = 0;
  for (const [j, bone, side = 1, scale = 1, move = [0, 0, 0]] of parts) {
    const h = J[j], k = Array.isArray(scale) ? scale : [scale, scale, scale]; for (let i = 0; i < h.V; i++) {
      const a = b + i; let l = 0; for (let e = 0; e < 3; e++) { const s = e ? 1 : side; P[a * 3 + e] = ((h.pos[i * 3 + e] / h.k) * k[e] + move[e]) * s; const n = (N[a * 3 + e] = (h.nor[i * 3 + e] / (32767 * k[e])) * s); l += n * n; } l = Math.sqrt(l) || 1; for (let e = 0; e < 3; e++) N[a * 3 + e] /= l;
      U[a * 2] = h.uv[i * 2] / 65535; U[a * 2 + 1] = h.uv[i * 2 + 1] / 65535; T[a * 2] = h.id[i * 2] & 127 || (j.startsWith('cape') ? 2 : 0); T[a * 2 + 1] = h.id[i * 2] > 127 ? -side : side; S[a * 4] = bone; W[a * 4] = 1;
      const m = marks[h.plates[h.id[i * 2 + 1]][0]]; if (m) { const [cell, size, mx, my, ax] = m, half = h.id[i * 2] > 127 ? -1 : 1, p = [(h.pos[i * 3] / h.k) * half, h.pos[i * 3 + 1] / h.k, h.pos[i * 3 + 2] / h.k], x = (ax === 'x' ? -p[2] * side : p[0] * side * half) / size, y = (ax === 'y' ? p[2] : p[1]) / size; D[a * 2] = cell + 0.5 + Math.min(0.49, Math.max(-0.49, x - (mx * (ax === 'x' ? 1 : side * half)) / size)); D[a * 2 + 1] = 0.5 - (y - my / size); }
    }
    for (let l = 0; l < 3; l++) { const t = h.tri[l]; for (let i = 0; i < t.length; i += 3) { I[l][o[l]++] = b + t[i]; I[l][o[l]++] = b + t[i + (side < 0 ? 2 : 1)]; I[l][o[l]++] = b + t[i + (side < 0 ? 1 : 2)]; } } b += h.V;
  }
  const at = { position: [P, 3], normal: [N, 3], uv: [U, 2], aT: [T, 2], aD: [D, 2], skinIndex: [S, 4], skinWeight: [W, 4] }; for (const k in at) at[k] = new THREE.BufferAttribute(...at[k]);
  const out = I.map((ix) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 4); return g; }); made.set(key, out); return out;
}
/** The unit's own signs, drawn once: an empty doorway with three strokes under it, serial numbers, warning stripes. White on black; six cells in a row. */
let sheet = null;
function decals() {
  if (sheet) return sheet; const c = document.createElement('canvas'), n = 128; c.width = n * 8; c.height = n; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, n); x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = 'miter';
  const door = (cx, cy, w, h) => { x.beginPath(); x.moveTo(cx, cy - h); x.lineTo(cx + w * 0.72, cy - h * 0.5); x.lineTo(cx + w, cy); x.lineTo(cx + w * 0.72, cy + h * 0.5); x.lineTo(cx, cy + h); x.lineTo(cx - w * 0.72, cy + h * 0.5); x.lineTo(cx - w, cy); x.lineTo(cx - w * 0.72, cy - h * 0.5); x.closePath(); };
  x.lineWidth = 9; door(64, 50, 26, 42); x.stroke(); x.fillRect(61, 26, 6, 48); for (const i of [-1, 0, 1]) x.fillRect(64 + i * 17 - 5, 101, 10, i ? 12 : 19); // 0: the mark
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 74px "Arial Narrow", "Roboto Condensed", Arial, sans-serif'; for (let i = 0; i < 4; i++) { x.save(); x.translate(n * (i + 1) + 64, 66); x.scale(0.78, 1.15); x.fillText(['VII', '04', '19', '31'][i], 0, 0); x.restore(); x.fillRect(n * (i + 1) + 22, 110, 84, 6); } x.globalCompositeOperation = 'destination-out'; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; for (let i = 0; i < 4; i++) for (const y of [48, 82]) x.fillRect(n * (i + 1), y, n, 3); // cut like a stencil
  x.save(); x.beginPath(); x.rect(n * 5 + 6, 44, n - 12, 40); x.clip(); x.fillStyle = '#fff'; for (let i = -2; i < 8; i++) { x.beginPath(); x.moveTo(n * 5 + i * 26, 84); x.lineTo(n * 5 + i * 26 + 13, 84); x.lineTo(n * 5 + i * 26 + 37, 44); x.lineTo(n * 5 + i * 26 + 24, 44); x.fill(); } x.restore(); // 5: warning stripes
  x.fillStyle = '#fff'; x.font = '700 21px Arial, sans-serif'; ['HOLLOW GUARD', 'CELL 7 / 440 V', 'NO STEP'].forEach((s, i) => x.fillText(s, n * 6 + 64, 36 + i * 28, 112)); // 6: small print
  x.beginPath(); x.moveTo(n * 7 + 64, 18); x.lineTo(n * 7 + 104, 60); x.lineTo(n * 7 + 78, 60); x.lineTo(n * 7 + 78, 108); x.lineTo(n * 7 + 50, 108); x.lineTo(n * 7 + 50, 60); x.lineTo(n * 7 + 24, 60); x.fill(); // 7: arrow
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.NoColorSpace; sheet.flipY = false; sheet.anisotropy = 4; return sheet;
}
/** How each world has treated them. pal: black steel, dark red, under, bare steel, light, mask. fin: which weathering (0 oil and rain, 1 wet with neon rims, 2 ash and embers, 3 frost, 4 sandblasted, 5 void sheen), how much. */
const LOOK = {
  prime: { pal: [0x9aa0a8, 0xb8291c, 0x2b2e34, 0xc4c8cc, 0xff2a10, 0x15181d], fin: [0, 0.5], mark: 0xb9b4a8 },
  neon: { pal: [0x848ca8, 0xb01a4a, 0x252833, 0xb6c0d0, 0xff1c3c, 0x12151e], fin: [1, 1], mark: 0x9fd8e8 },
  cinder: { pal: [0x94867e, 0xac3018, 0x302925, 0xb8aa9e, 0xff3a0c, 0x171210], fin: [2, 1], mark: 0xb0a08c },
  cryon: { pal: [0xa0aebc, 0x9e2c38, 0x2d333b, 0xc8d4de, 0xff3020, 0x161b21], fin: [3, 1], mark: 0xdfeaf0 },
  dune: { pal: [0xaa9880, 0xb84428, 0x362f28, 0xd0c0a6, 0xff3612, 0x1a1613], fin: [4, 1], mark: 0xd8c8a8 },
  xanthe: { pal: [0x8a7cbc, 0xaa286a, 0x2a253a, 0xbab6d4, 0xff2450, 0x130f1e], fin: [5, 1], mark: 0xcfc2ee },
};
const glsl = (V) => V;
/** Painted steel for soldiers, their weapons, the big one and the ship. Relief, contact shadow and worn edges are baked; paint, oil, weather and unit signs are added here. */
export function plating(from, world, { grain = 1, pal = null } = {}) {
  const K = army.maps[from], L = LOOK[world] ?? LOOK.prime, m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.8, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.25 }); if (!K.up && foes.upload) { K.up = true; K.forEach(foes.upload); foes.upload(decals()); }
  const u = (m.userData.u = { uGone: { value: 0 }, uLit: { value: 1 }, uT: { value: 0 }, uSeed: { value: Math.random() }, uDmg: { value: 0 }, uFin: { value: new THREE.Vector4(L.fin[0], L.fin[1], grain, 0) } }); m.userData.gone = u.uGone; m.userData.t = u.uT;
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, u, { uSN: { value: K[0] }, uSM: { value: K[1] }, uSD: { value: decals() }, uPal: { value: (pal ?? L.pal).map((c) => new THREE.Color(c)) }, uInk: { value: new THREE.Color(L.mark) }, uSky3: far.uAmb });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aT; attribute vec2 aD; varying vec3 vL,vLn; varying vec4 vS; varying vec2 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vLn=normal; vS=vec4(uv,aT); vD=aD;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', glsl(`#include <common>
      varying vec3 vL,vLn; varying vec4 vS; varying vec2 vD; uniform sampler2D uSN; uniform sampler2D uSM; uniform sampler2D uSD; uniform vec3 uPal[6]; uniform vec3 uInk; uniform vec3 uSky3; uniform vec4 uFin; uniform float uGone,uLit,uT,uSeed,uDmg; float gR,gM,gLt,gAsh,gAo,gHot; vec3 gC,gEx;
      float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`))
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 K=texture2D(uSM,vS.xy).rgb, q=vL*uFin.z+uSeed*7.; float T=floor(vS.z+.5); gAo=K.r; gEx=vec3(0.); gAsh=0.; gHot=0.; gLt=step(3.5,T)*step(T,4.5);
        float n1=ns(q*7.), n2=ns(q*31.), n3=ns(q*vec3(95.,260.,95.)); if(uGone>1.){ float ez=n1*.6+n2*.4-(uGone-1.)*1.12; if(ez<0.) discard; gAsh=1.-smoothstep(0.,.1,ez); }
        vec3 base=T<.5?uPal[0]:T<1.5?uPal[1]:T<2.5?uPal[2]:T<3.5?uPal[3]:T<4.5?uPal[4]*.12:uPal[5]; float under=step(1.5,T)*step(T,2.5), steel=step(2.5,T)*step(T,3.5), mask=step(4.5,T);
        gM=under>.5?.12:steel>.5?1.:mask>.5?.5:.6; gR=under>.5?.7:steel>.5?.3:mask>.5?.07:.43; base*=1.+(n1-.5)*.3*(1.-mask); gR+=((n3-.5)*.1+(n1-.45)*.2)*(1.-mask*.8);
        if(vD.x>-.5){ vec2 du=vec2((floor(vD.x)+clamp(fract(vD.x),.01,.99))/8.,clamp(vD.y,0.,1.)); float ink=texture2D(uSD,du).r*step(0.,vD.y)*step(vD.y,1.)*smoothstep(.28,.5,n2*.6+n1*.5)*.85; base=mix(base,uInk,ink); gR=mix(gR,.6,ink); gM=mix(gM,.05,ink); }
        float wear=smoothstep(.3,.72,K.g*(.5+.95*n2)+uFin.w*.2*n1)*(1.-under)*(1.-mask*.7); base=mix(base,vec3(.46,.45,.44),wear*.8); gR=mix(gR,.28,wear); gM=mix(gM,1.,wear);
        float scr=smoothstep(.8,.9,ns(vec3(q.x*30.+q.y*60.,q.y*230.-q.x*90.,q.z*24.)))*smoothstep(.56,.7,ns(q*vec3(11.,7.,11.)+3.))*(1.-under); base=mix(base,vec3(.5),scr*.45); gR=mix(gR,.35,scr*.6);
        float grime=smoothstep(.05,.45,K.b)*(.6+.8*n1), oil=smoothstep(.56,.72,ns(vec3(q.x*16.,q.y*2.6,q.z*16.)))*smoothstep(1.,.55,K.r); base*=1.-.72*clamp(grime,0.,1.); gR+=grime*.32; base*=1.-.6*oil; gR=mix(gR,.16,oil*.7);
        float burn=smoothstep(1.05-uDmg*.62,1.2-uDmg*.62,n1*.62+n2*.38+.3); base=mix(base,vec3(.02),burn*.85); gR=mix(gR,.85,burn); gM*=1.-.6*burn; gHot=burn*(1.-smoothstep(1.2-uDmg*.62,1.28-uDmg*.62,n1*.62+n2*.38+.3))*uDmg;
        base*=.28+.72*K.r; gC=base; diffuseColor.rgb=base; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 N=normalize(normal); float dist=length(vViewPosition); vec3 d=texture2D(uSN,vS.xy).xyz*2.00787-1.00787; d*=abs(d); d.x*=vS.w; vec3 P=-vViewPosition, f1=dFdx(P), f2=dFdy(P), e1=dFdx(vL), e2=dFdy(vL), n0=cross(e1,e2), nf=cross(f1,f2); float dt=max(dot(n0,n0),1e-26);
        float a=dot(cross(e2,n0),d)/dt, b=dot(cross(n0,e1),d)/dt, c=dot(n0,d)/dt, sc=sqrt(dt/max(dot(nf,nf),1e-26)); vec3 R=(a*f1+b*f2)*sqrt(sc)+c*nf*sc; float rl=length(R), dl=length(d); R*=dl/max(rl,1e-6); normal=normalize(N+R*(1.-smoothstep(22.,60.,dist))); // the bones turn the baked relief with them
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz), q=vL*uFin.z+uSeed*7.; float up=wn.y, k=uFin.x, m1=ns(q*11.), m2=ns(q*46.), am=uFin.y; gEx=vec3(0.);
        if(k<.5){ float w=smoothstep(.35,.95,up)*smoothstep(.4,.6,m1)*am; gC=mix(gC,vec3(.21,.19,.165),w*.4); gR=mix(gR,.75,w*.6); }
        else if(k<1.5){ float w=smoothstep(.42,.62,m1)*am; gR=mix(gR,.07,w*.75); gC*=1.-.25*w; float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.); gEx=mix(vec3(.02,.5,.6),vec3(.7,.05,.45),smoothstep(-.3,.3,wn.x))*f*.22*am; }
        else if(k<2.5){ float w=smoothstep(.15,.75,up+(m1-.5)*.9)*am; gC=mix(gC,vec3(.13,.12,.115),w*.85); gR=mix(gR,.95,w); gM*=1.-.85*w; float em=smoothstep(.66,.74,m2)*smoothstep(.5,.62,m1)*w; gEx=vec3(1.6,.3,.03)*em*(.55+.45*sin(uT*2.+m1*20.)); }
        else if(k<3.5){ float w=smoothstep(.1,.62,up+(m1-.5)*.8+(1.-gAo)*.35)*am, cr=smoothstep(.35,.7,m2); gC=mix(gC,vec3(.72,.8,.86)*(.75+.35*cr),w*.86); gR=mix(gR,mix(.28,.7,cr),w); gM*=1.-.9*w; }
        else if(k<4.5){ float w=smoothstep(.3,.62,m1*.6+m2*.25+max(wn.x,wn.z)*.25)*am, ds=smoothstep(.2,.8,up+(1.-gAo)*.9+(m1-.5)*.5); gC=mix(gC,vec3(.36,.32,.27),w*.5); gR=mix(gR,.52,w*.7); gC=mix(gC,vec3(.52,.37,.23),ds*.62*am); gM*=1.-.75*ds; gR=mix(gR,.92,ds*.8); }
        else { float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),1.6), w=f*(.6+.6*m1)+m1*.15; vec3 ir=.5+.5*cos(6.283*(vec3(.0,.33,.67)+w*1.1+m1*.25)); gC=mix(gC,gC*.6+ir*vec3(.16,.1,.24),am*.75*(1.-gLt)); gR=mix(gR,.2,.4*am); gEx=ir*vec3(.5,.12,.7)*pow(f,3.)*.12*am; }
      }`);
    // the weather is worked out with the normal, so roughness and metal are set again after it
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `diffuseColor.rgb=gC*(1.-.6*clamp(uGone,0.,1.)); roughnessFactor=clamp(gR,.06,1.); metalnessFactor=clamp(gM,0.,1.);
      { vec3 V=normalize(vViewPosition); float f=pow(1.-abs(dot(normal,V)),2.5); totalEmissiveRadiance*=.02+.5*f; vec3 r=reflect(-V,normal); float up=smoothstep(-.35,.35,r.y), k=smoothstep(.34,.46,-r.x)*smoothstep(.8,.68,-r.x)*up+.8*smoothstep(.7,.78,r.x)*smoothstep(.97,.9,r.x)*up+.55*smoothstep(.6,.72,r.y)*smoothstep(.95,.84,r.y);
        totalEmissiveRadiance+=(gC*gM*1.2+vec3(.035)*gM)*dot(uSky3,vec3(.34))*k*(1.-smoothstep(.4,.75,gR))*(.25+.75*gAo);
        float fl=uLit*(.86+.14*sin(uT*5.3+uSeed*20.)); totalEmissiveRadiance+=uPal[4]*gLt*fl*(1.15+1.3*pow(abs(dot(normal,V)),2.))+gEx+uPal[4]*gHot*1.6+uPal[4]*gAsh*6.; }`);
  };
  m.customProgramCacheKey = () => 'plating5'; return m;
}
