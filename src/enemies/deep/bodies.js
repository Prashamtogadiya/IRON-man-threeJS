import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../../core/util.js';
import { farPatch } from '../../world/sunshadow.js';
import { foes } from '../flesh.js';

/** Sculpted bodies of the two bosses that belong to their world. Filled by the loader below; until then plain ones are used. */
export const deep = { low: false, worm: null, kraken: null };
const SKIN = {}; // pictures and height grids by name
export async function loadDeep(base, small) {
  deep.low = small; const had = SKIN.worm; if (had && (small || !had.small)) return;
  const pic = async (f) => { let im = await createImageBitmap(await (await fetch(`${base}deep/${f}`)).blob(), { colorSpaceConversion: 'none' }); if (small) { const h = await createImageBitmap(im, { resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, resizeQuality: 'high' }); im.close(); im = h; } const t = new THREE.Texture(im); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = small ? 2 : 8; t.needsUpdate = true; return t; };
  const [n, m, bin] = await Promise.all([pic('worm_n.jpg'), pic('worm_m.jpg'), fetch(`${base}deep/worm.bin`).then((r) => r.arrayBuffer())]); had?.maps.forEach((t) => t.dispose());
  const f = new Float32Array(bin), grids = []; for (let i = 0; i < f.length; ) { const c = f[i], r = f[i + 1], N = (c + 1) * (r + 1); grids.push({ c, r, h: f.subarray(i + 2, i + 2 + N) }); i += 2 + N; }
  SKIN.worm = { maps: [n, m], grids, small, up: false }; deep.worm = wormParts;
}

/** Collects sheets, tubes and teeth into one mesh for bones. */
class Skin {
  constructor() { this.P = []; this.N = []; this.U = []; this.K = []; this.SI = []; this.SW = []; this.I = []; }
  get n() { return this.P.length / 3; }
  /** A grid of corners. f(u, v, out) sets the place; uv(u, v); k(u, v): kind, extra number, shade. bone(v): [first, second, share]. */
  sheet(nu, nv, f, uv, k, bone, { flip = false, round = false } = {}) {
    const at = this.n, o = [0, 0, 0]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; f(u, v, o, i, j); this.P.push(...o); this.U.push(...uv(u, v)); this.K.push(...k(u, v)); const [a, b = a, w = 0] = bone(v); this.SI.push(a, b, 0, 0); this.SW.push(1 - w, w, 0, 0); this.N.push(0, 0, 0); }
    const { P, N, I } = this, W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at + j * W + i, t = [q, q + W, q + 1, q + 1, q + W, q + W + 1]; if (flip) t.reverse(); for (let e = 0; e < 6; e += 3) { const [A, B, C] = [t[e] * 3, t[e + 1] * 3, t[e + 2] * 3], ax = P[B] - P[A], ay = P[B + 1] - P[A + 1], az = P[B + 2] - P[A + 2], bx = P[C] - P[A], by = P[C + 1] - P[A + 1], bz = P[C + 2] - P[A + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; if (x * x + y * y + z * z < 1e-12) continue; I.push(t[e], t[e + 1], t[e + 2]); for (const c of [A, B, C]) { N[c] += x; N[c + 1] += y; N[c + 2] += z; } } }
    if (round) for (let j = 0; j <= nv; j++) { const a = (at + j * W) * 3, b = (at + j * W + nu) * 3; for (let e = 0; e < 3; e++) N[a + e] = N[b + e] = N[a + e] + N[b + e]; }
    for (let i = at * 3; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
  /** A curved tooth: from p along d, bent towards b. */
  tooth(p, d, b, len, rad, bone, seed, sides = 7) {
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), D = d.clone().normalize(); X.crossVectors(D, Math.abs(D.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(); Y.crossVectors(D, X); const f = (u, v, o) => { const a = u * 6.28319, r = rad * (1 - v) ** 0.72 * (1 + 0.18 * Math.max(0, 1 - v * 7)), c = Math.cos(a) * r, s = Math.sin(a) * r, l = v * len, q = v * v * len * 0.42; o[0] = p.x + X.x * c + Y.x * s + D.x * l + b.x * q; o[1] = p.y + X.y * c + Y.y * s + D.y * l + b.y * q; o[2] = p.z + X.z * c + Y.z * s + D.z * l + b.z * q; };
    this.sheet(sides, 4, f, (u, v) => [0.34 + 0.12 * v, 0.8 + 0.05 * Math.abs(u * 2 - 1) + 0.1 * (seed % 1)], (u, v) => [2, v, 0.3 + 0.7 * smooth(v * 3)], () => [bone], { round: true, flip: true });
  }
  geometry() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', F(this.N, 3)); g.setAttribute('uv', F(this.U, 2)); g.setAttribute('aK', F(this.K, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4)); g.setAttribute('skinWeight', F(this.SW, 4)); g.setIndex(this.I); return g; }
}
const RECT = [[0, 0, 1, 0.25], [0, 0.25, 1, 0.25], [0, 0.5, 0.5, 0.25], [0.5, 0.5, 0.5, 0.25], [0, 0.75, 0.5, 0.25], [0.5, 0.75, 0.5, 0.25]].map(([x, y, w, h]) => (u, v) => [x + (0.002 + u * 0.996) * w, y + (0.012 + v * 0.976) * h]); RECT[0] = (u, v) => [u, (0.012 + v * 0.976) * 0.25]; RECT[1] = (u, v) => [u, 0.25 + (0.012 + v * 0.976) * 0.25];

/** The body of Sandmaw from the sheets of tools/worm.py: 34 rings of armour over flesh, a skull with a throat, four jaws, teeth. */
function wormParts(low) {
  return (count, at, M) => {
    const { grids, maps } = SKIN.worm, { RINGS, GAP, HEAD, girth, JAWS } = M, H = (g, u, v) => { const G = grids[g], x = clamp(u) * G.c, y = clamp(v) * G.r, i = Math.min(G.c - 1, x | 0), j = Math.min(G.r - 1, y | 0), a = x - i, b = y - j, W = G.c + 1, h = G.h, q = j * W + i; return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + W] * (1 - a) + h[q + W + 1] * a) * b; }, wrap = (u) => u - Math.floor(u), R = rng(41), B = new Skin();
    for (let i = 0; i < RINGS; i++) {
      const g0 = girth(HEAD + i * GAP), g1 = girth(HEAD + (i + 1) * GAP), fine = !low && i < 17, A = fine ? 72 : 36, V = fine ? 10 : 5, k = (g0 + g1) / 9.4, seed = R(), which = i % 2, off = (Math.floor(R() * 3) - 1) / 9, mirror = R() < 0.5, uu = (u) => (mirror ? off - u : u + off), end = (u) => 1.13 + (0.075 * Math.cos(u * 56.55) + 0.05 * Math.sin(u * 144 + seed * 40) + 0.03 * Math.sin(u * 340 + seed * 9)) * k;
      const rad = (u, v) => lerp(g0, g1, v) * (0.88 + 0.12 * smooth(v / 0.3) + 0.045 * v) + H(which, wrap(uu(u)), v) * k * 0.95, ring = (r, z, u, o) => { const a = u * 6.283185; o[0] = Math.sin(a) * r; o[1] = Math.cos(a) * r; o[2] = z; };
      B.sheet(A, V, (u, v, o) => ring(rad(u, v), -(i + v * end(u)) * GAP, u, o), (u, v) => RECT[which](uu(u), v), (u, v) => [0, seed, smooth(0.25 + v * 5)], () => [at.shell + i], { round: true, flip: true });
      B.sheet(A, 2, (u, v, o) => { const e = end(u); ring(lerp(rad(u, 1), g1 * 0.93, Math.min(1, v * 1.7)) - (v > 0 ? 0.12 * k : 0), -(i + (v < 0.6 ? e : e - 0.36)) * GAP, u, o); }, (u, v) => RECT[which](uu(u), 1 - v * 0.3), (u, v) => [0, seed, 0.75 - 0.65 * v], () => [at.shell + i], { round: true, flip: true }); // under the edge
      B.sheet(A, fine ? 6 : 3, (u, v, o) => ring(lerp(g0, g1, v) * 0.9 + H(2, wrap(u * 2), v) * k * 1.2, -(i + v) * GAP, u, o), (u, v) => RECT[2](u * 2 > 1 ? u * 2 - 1 + (u === 1 ? 0 : 0) : u * 2, v), (u, v) => [1, seed, 0.5 + 0.5 * Math.min(1, (1 - v) * 3)], (v) => [at.flesh + i, at.flesh + i + 1, v], { round: true, flip: true });
    }
    const S = new Skin(), hd = at.head, A = low ? 36 : 72, an = (u) => u * 6.283185, turn = (r, z, u, o) => { o[0] = Math.sin(an(u)) * r; o[1] = Math.cos(an(u)) * r; o[2] = z; };
    S.sheet(A, low ? 5 : 10, (u, v, o) => turn(3.62 + 0.72 * smooth(v * 1.7) + H(3, u, v) * 0.95, -1.5 + 4.9 * v, u, o), RECT[3], (u, v) => [0, 0.45, smooth(0.3 + v * 3)], () => [hd], { round: true });
    const lip = (u) => 4.34 + H(3, u, 1) * 0.95; S.sheet(A, 2, (u, v, o) => turn(lerp(lip(u), 3.3, v), 3.4 + 0.28 * Math.sin(v * 3.14), u, o), (u, v) => RECT[3](u, 0.99 - 0.1 * v), (u, v) => [0, 0.45, 1 - 0.55 * v], () => [hd], { round: true });
    S.sheet(A, 9, (u, v, o) => turn(3.3 * (1 - v ** 2.4) + 0.32 * H(5, wrap(u * 3), v) + (v < 1 ? 0.12 * Math.sin(v * 38) * (1 - v) : -0.1), 3.4 - 11 * v, u, o), (u, v) => RECT[5](Math.abs(((u * 4) % 2) - 1) * 0.94, v), (u, v) => [3, 0.25 + 0.75 * v, 1 - 0.55 * v], () => [hd]);
    const p = new THREE.Vector3(), d = new THREE.Vector3(), b = new THREE.Vector3(), rim = low ? 4 : 7; for (const [z, r, n, l] of low ? [[2.7, 3.15, 16, 1]] : [[2.75, 3.2, 26, 0.95], [1.3, 3.05, 22, 1.15], [-0.5, 2.7, 18, 1.2]]) for (let i = 0; i < n; i++) { const a = ((i + (z < 2 ? 0.5 : 0)) / n) * 6.2832, x = Math.sin(a), y = Math.cos(a), s = R(); S.tooth(p.set(x * r, y * r, z), d.set(-x, -y, -0.25 - 0.3 * s), b.set(0, 0, -1.1), l * (0.75 + 0.5 * s), 0.17 + 0.05 * s, hd, s, low ? 5 : 6); }
    // the jaws: closed, they meet in a blunt bud. a runs across, b from the hinge to the tip
    JAWS.forEach((J, j) => {
      const bone = hd + 1 + j, f0 = [0, 1.5708, -1.5708, 3.1416][j], L = [6.9, 5.7, 5.7, 4.7][j], wide = [0.8, 0.74, 0.74, 0.7][j], hook = [0.55, 0.12, 0.12, -0.1][j], prof = (b) => 4.3 * (1 - (b * 0.985) ** 2.1) ** 0.7 + 0.1 - hook * smooth((b - 0.62) / 0.38), span = (b) => wide * (1 - 0.12 * b) * (1 - Math.max(0, (b - 0.72) / 0.28) ** 2 * 0.55), T = (a, b) => (0.6 * (1 - b) + 0.2) * (1 - 0.6 * Math.abs(a) ** 3);
      const point = (a, b, k, o) => { const e = 0.01, r = prof(b), dr = prof(Math.min(1, b + e)) - prof(Math.max(0, b - e)), dz = (Math.min(1, b + e) - Math.max(0, b - e)) * L, l = Math.hypot(dr, dz) || 1, nr = dz / l, nz = -dr / l, f = f0 + a * span(b), R1 = r + k * nr; o[0] = Math.sin(f) * R1 - J.at[0]; o[1] = Math.cos(f) * R1 - J.at[1]; o[2] = 2.75 + L * b + k * nz - J.at[2]; return o; };
      const V = low ? 6 : 12, out = (a, b) => H(4, b, a * 0.5 + 0.5) * 0.9, inn = (a, b) => -T(a, b) - H(5, b, a * 0.5 + 0.5) * 0.35; S.sheet(V, V, (u, v, o) => point(v * 2 - 1, u, out(v * 2 - 1, u), o), (u, v) => RECT[4](u, v), (u, v) => [0, 0.5 + 0.1 * j, smooth(0.35 + u * 4)], () => [bone], { flip: true });
      S.sheet(V, V, (u, v, o) => point(v * 2 - 1, u, inn(v * 2 - 1, u), o), (u, v) => RECT[5](u, v), (u) => [3, 0.22 * (1 - u), 0.55 + 0.45 * u], () => [bone]);
      for (const s of [1, -1]) S.sheet(V, 1, (u, v, o) => point(s, u, v ? inn(s, u) : out(s, u), o), (u, v) => RECT[4](u, s > 0 ? 0.97 - v * 0.05 : 0.03 + v * 0.05), (u) => [0, 0.5, 0.8], () => [bone], { flip: s > 0 }); S.sheet(1, V, (u, v, o) => point(v * 2 - 1, 1, u ? inn(v * 2 - 1, 1) : out(v * 2 - 1, 1), o), (u, v) => RECT[4](0.99 - u * 0.03, v), () => [0, 0.5, 0.9], () => [bone], { flip: true });
      const o = [0, 0, 0], ax = new THREE.Vector3(Math.sin(f0), Math.cos(f0), 0); const put = (a, b, depth, len, rad, s) => { point(a, b, depth, o); p.fromArray(o); const f = f0 + a * span(b); d.set(-Math.sin(f), -Math.cos(f), 0.35 + 0.5 * b).normalize(); b_.set(-Math.sin(f) * 0.2, -Math.cos(f) * 0.2, -0.9); S.tooth(p, d, b_, len, rad, bone, s, low ? 5 : 7); }, b_ = b;
      for (const s of [1, -1]) for (let i = 0; i < rim; i++) { const q = R(), t = 0.1 + (0.82 * (i + 0.3 * q)) / rim, big = i % 2 ? 0.62 : 1; put(s * 0.93, t, -T(0.93, t) * 0.7, (0.65 + 1.05 * Math.sin(t * 2.7)) * big * (0.85 + 0.3 * q), 0.2 * big + 0.05, q); if (!low) put(s * 0.66, t + 0.04, -T(0.66, t) - 0.05, (0.3 + 0.45 * q) * (1.1 - t * 0.5), 0.12, 1 - q); }
      if (!low) for (let i = 0; i < 5; i++) { const q = R(); put(0.4 * (q - 0.5), 0.24 + i * 0.14, -T(0, 0.3 + i * 0.13) - 0.08, 0.32 + 0.2 * q, 0.11, q); } ax.set(0, 0, 0);
    });
    if (!SKIN.worm.up && foes.upload) { SKIN.worm.up = true; maps.forEach(foes.upload); } return { body: B.geometry(), skull: S.geometry(), mats: [wormSkin(maps), wormSkin(maps)] };
  };
}

function wormSkin(maps) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.FrontSide }), U = { uSN: { value: maps[0] }, uSM: { value: maps[1] }, uT: { value: 0 }, uThr: { value: 0 }, uHeat: { value: new THREE.Vector4() }, uDust: { value: 0 } }; Object.assign(m.userData, { t: U.uT, throat: U.uThr, heat: U.uHeat, dust: U.uDust });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 aK; varying vec3 vL; varying vec3 vK; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vK=aK; vS=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; varying vec3 vK; varying vec2 vS; uniform sampler2D uSN; uniform sampler2D uSM; uniform float uT,uThr,uDust; uniform vec4 uHeat; vec3 gC,gE; float gR,gAo;
      float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 K=texture2D(uSM,vS).rgb; float T=floor(vK.x+.5), n1=ns(vL*.55), n2=ns(vL*2.3), n3=ns(vL*9.), tone=clamp(K.g+(n1-.5)*.35+(n3-.5)*.14,0.,1.), ao=K.r*vK.z; gE=vec3(0.); gAo=ao;
        if(T<.5){ vec3 c=mix(vec3(.09,.066,.05),vec3(.35,.27,.195),smoothstep(.12,.7,tone)); c=mix(c,vec3(.64,.53,.39),smoothstep(.66,1.,tone)*.8); c*=.8+.42*vK.y; c=mix(c,c*vec3(1.12,.86,.7),smoothstep(.45,.75,n1)*.6);
          float cr=smoothstep(.3,.5,K.b)*(1.-smoothstep(.55,.7,K.b)), horn=smoothstep(.6,.78,K.b); c=mix(c,vec3(.52,.44,.34)*(.7+.6*n3),cr*.7); c=mix(c,vec3(.6,.5,.35)*(.5+.75*tone),horn*.75);
          float sand=smoothstep(.75,.25,K.r)*smoothstep(.25,.6,n2+.15); c=mix(c,vec3(.56,.37,.21),sand*.6); gR=mix(.86-.22*smoothstep(.6,1.,tone),.42,horn); gR=mix(gR,.95,sand); gC=c;
          float pit=smoothstep(.12,.22,K.b)*(1.-smoothstep(.27,.36,K.b))*smoothstep(.34,.18,K.g)*step(.5,vS.x)*step(.5,vS.y)*step(vS.y,.75); gE+=vec3(1.,.42,.08)*pit*(.35+2.*uHeat.x)*(.7+.3*sin(uT*3.+vL.z*2.)); }
        else if(T>1.5&&T<2.5){ gC=mix(vec3(.17,.1,.06),vec3(.7,.6,.44),smoothstep(0.,.75,vK.y+(n3-.5)*.3)); gR=.34+.2*n3; }
        else { gC=mix(vec3(.11,.022,.018),vec3(.4,.13,.09),tone); gC=mix(gC,vec3(.5,.3,.2),smoothstep(.75,1.,tone)*.5); gR=.34+.25*n2;
          float cre=1.-smoothstep(.1,.6,K.r); if(T<1.5){ float i=-vL.z/2.9, w=.5+.5*sin(i*.95+uHeat.y); float gl=uHeat.z>=0.?exp(-pow((i/34.-uHeat.z)/.05,2.))*1.5:0.; gE+=vec3(1.,.33,.05)*(uHeat.x*(.25+.75*w)+gl)*(cre*2.2+.12); }
          else { float dp=vK.y; gE+=vec3(1.,.4,.08)*uThr*(smoothstep(.42,1.,dp)*(.5+cre*2.6)*(.4+1.2*tone)+dp*.1+cre*.12)*(.82+.18*sin(uT*7.+vL.z*1.7)); gC*=1.-.8*smoothstep(.25,.9,dp); } }
        gC=mix(gC,vec3(.6,.41,.25)*(.85+.3*n2),uDust*.92); gR=mix(gR,.97,uDust); gE*=1.-uDust; gC*=.22+.78*ao; diffuseColor.rgb=gC; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition), N=normalize(normal), m=texture2D(uSN,vS).xyz*2.-1.; vec2 s0=dFdx(vS), s1=dFdy(vS); vec3 a=cross(q1,N), b=cross(N,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float dt=max(dot(T,T),dot(B,B)), k=dt<=0.?0.:inversesqrt(dt)*(dot(cross(q0,q1),N)<0.?-1.:1.); normal=normalize(T*m.x*k+B*m.y*k+N*max(m.z,.15));
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float up=smoothstep(.45,.95,wn.y+(ns(vL*1.4)-.5)*.5)*(vK.x<.5?.62:.12); gC=mix(gC,vec3(.62,.42,.255)*(.3+.7*gAo),up*(1.-uDust)); gR=mix(gR,.96,up); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `diffuseColor.rgb=gC; roughnessFactor=clamp(gR,.1,1.); { float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5); totalEmissiveRadiance=totalEmissiveRadiance*(.05+.8*f)+gE; }`);
  };
  m.customProgramCacheKey = () => 'wormskin'; return m;
}
