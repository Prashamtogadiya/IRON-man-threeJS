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
  await Promise.all(['worm', 'kraken'].map(async (name) => {
    const [n, m, bin] = await Promise.all([pic(`${name}_n.jpg`), pic(`${name}_m.jpg`), fetch(`${base}deep/${name}.bin`).then((r) => r.arrayBuffer())]); SKIN[name]?.maps.forEach((t) => t.dispose()); if (name === 'kraken') n.wrapT = m.wrapT = THREE.RepeatWrapping;
    const f = new Float32Array(bin), grids = []; for (let i = 0; i < f.length; ) { const c = f[i], r = f[i + 1], N = (c + 1) * (r + 1); grids.push({ c, r, h: f.subarray(i + 2, i + 2 + N) }); i += 2 + N; } SKIN[name] = { maps: [n, m], grids, small, up: false };
  })); deep.worm = wormParts; deep.kraken = krakenParts;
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

/** Height of the large shapes in one sheet. */
const reader = (grids) => (g, u, v) => { const G = grids[g], x = clamp(u) * G.c, y = clamp(v) * G.r, i = Math.min(G.c - 1, x | 0), j = Math.min(G.r - 1, y | 0), a = x - i, b = y - j, W = G.c + 1, h = G.h, q = j * W + i; return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + W] * (1 - a) + h[q + W + 1] * a) * b; };
const wrap = (u) => u - Math.floor(u), ship = (S) => { if (!S.up && foes.upload) { S.up = true; S.maps.forEach(foes.upload); } };
/** The body of Sandmaw from the sheets of tools/worm.py: 34 rings of armour over flesh, a skull with a throat, four jaws, teeth. */
function wormParts(low) {
  return (count, at, M) => {
    const { grids, maps } = SKIN.worm, { RINGS, GAP, HEAD, girth, JAWS } = M, H = reader(grids), R = rng(41), B = new Skin();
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
    ship(SKIN.worm); return { body: B.geometry(), skull: S.geometry(), mats: [wormSkin(maps), wormSkin(maps)] };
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

/** Undertow from the sheets of tools/kraken.py: one arm, which is drawn six times, and the head with its eyes and beak. */
function krakenParts(low) {
  return (M) => {
    const { grids, maps } = SKIN.kraken, H = reader(grids), { LINKS, SPAN, thick, EYE, headAt, ROOTS, RSEG, rootR } = M, R = rng(77), B = new Skin(), N = low ? 60 : 118, A = low ? 12 : 24, LEN = LINKS * SPAN;
    // the arm lies along -z, tip first. v grows with the length divided by the girth, so the suckers stay round and shrink towards the tip
    const run = [0]; for (let j = 1; j <= N; j++) { const s = ((j - 0.5) / N) ** 1.25 * LEN; run.push(run[j - 1] + (((j / N) ** 1.25 - ((j - 1) / N) ** 1.25) * LEN) / (6.4 * Math.max(0.36, thick(s)[2]))); }
    const place = (u, v, o) => { const s = v ** 1.25 * LEN, [rx, ry, r] = thick(s), a = u * 6.283185, k = r * 0.62, h = H(0, u, wrap(run[Math.round(v * N)])) * k; o[0] = Math.sin(a) * (rx + h); o[1] = Math.cos(a) * (ry + h); o[2] = -s; return o; }, links = (s) => { const x = clamp(s / SPAN, 0, LINKS - 0.001), i = x | 0; return [i, i + 1, x - i]; };
    B.sheet(A, N, place, (u, v) => [0.002 + u * 0.496, run[Math.round(v * N)]], (u, v) => [0, v, 1], (v) => links(v ** 1.25 * LEN), { round: true, flip: true });
    const p = new THREE.Vector3(), d = new THREE.Vector3(), b = new THREE.Vector3(), o = [0, 0, 0]; if (!low) { for (let i = 0; i < 16; i++) { const s = 0.7 + i * 0.42, side = i % 2 ? 1 : -1, [rx, ry] = thick(s), q = R(); B.tooth(p.set(side * rx * 0.86, -ry * 0.55, -s), d.set(side * 0.75, -0.75, 0.25), b.set(-side * 0.7, -0.9, 0), 0.55 + 0.35 * q, 0.13, 0, q, 5); const L = links(s); for (let e = B.n - 6 * 5; e < B.n; e++) { B.SI[e * 4] = L[0]; B.SI[e * 4 + 1] = L[1]; B.SW[e * 4] = 1 - L[2]; B.SW[e * 4 + 1] = L[2]; } } }
    for (let i = 0; i < (low ? 10 : 26); i++) { const s = 9 + 27 * R(), [, ry, r] = thick(s), f = (R() - 0.5) * 1.5, L = links(s), n0 = B.n; crystal(B, p.set(Math.sin(f) * r * 0.9, Math.cos(f) * ry * 0.9, -s), d.set(Math.sin(f) + (R() - 0.5) * 0.7, Math.cos(f), 0.2 + R() * 0.6), (0.35 + 0.75 * R()) * r, (0.1 + 0.09 * R()) * r, 0, R()); for (let e = n0; e < B.n; e++) { B.SI[e * 4] = L[0]; B.SI[e * 4 + 1] = L[1]; B.SW[e * 4] = 1 - L[2]; B.SW[e * 4 + 1] = L[2]; } }
    // the head, from below the water to the crown. Front is +z
    const S = new Skin(), U = low ? 36 : 72, V = low ? 26 : 52, spine = (y) => { const x = clamp((y + 3) / 21, 0, 0.9999) * 2, i = x | 0; return [i, i + 1, x - i]; };
    S.sheet(U, V, (u, v, q) => headAt(u, v, H(1, u, v) * 0.95, q), (u, v) => [0.502 + u * 0.496, 0.004 + v * 0.992], (u, v) => [0, 0.5, 1 - 0.75 * Math.exp(-((Math.min(u, 1 - u) / 0.045) ** 2) - ((v - 0.225) / 0.035) ** 2)], (v) => spine(-3 + v * 21), { round: true, flip: true });
    for (const s of [1, -1]) { const e = 3 + (s < 0 ? 1 : 0), r = EYE.r; S.sheet(low ? 14 : 26, low ? 8 : 14, (u, v, q) => { const a = v * 1.9, f = u * 6.283185, k = Math.sin(a) * r; q[0] = Math.sin(f) * k; q[1] = Math.cos(f) * k; q[2] = Math.cos(a) * r; }, (u, v) => { const k = Math.sin(v * 1.9); return [Math.sin(u * 6.283185) * k, Math.cos(u * 6.283185) * k]; }, (u, v) => [5, v, 1], () => [e], { round: true, flip: true });
      for (const up of [1, -1]) S.sheet(low ? 9 : 18, low ? 5 : 8, (u, v, q) => { const k = r * (v === 0 ? 1.01 : 1.05 + 0.13 * Math.sin(Math.min(1, v * 1.6) * 3.1416) + 0.04 * v), x = Math.sin((u - 0.5) * 3.0) * k, top = Math.sqrt(k * k - x * x), edge = clamp((up > 0 ? 0.34 + 0.3 * x * s : 0.72 - 0.1 * x * s) * r, -top, top * 0.985), y = edge + (top - edge) * v ** 1.2; q[0] = x; q[1] = y * up; q[2] = Math.sqrt(Math.max(0, k * k - x * x - y * y)) - (up < 0 ? 0.04 : 0); }, (u, v) => [0.52 + u * 0.1, 0.3 + v * 0.07], (u, v) => [0, 0.5, v === 0 ? 0.35 : 0.7 + 0.3 * v], () => [up > 0 ? e + 4 : e + 7], { flip: up < 0 }); }
    { const nr = low ? 8 : 16, nl = low ? 14 : 34, L4 = RSEG * 4, vr = [0]; for (let j = 1; j <= nl; j++) vr.push(vr[j - 1] + L4 / nl / (6.4 * Math.max(0.4, rootR(((j - 0.5) / nl) * L4)))); for (let k = 0; k < ROOTS; k++) S.sheet(nr, nl, (u, v, q) => { const s2 = v * L4, a = u * 6.283185, k2 = rootR(s2), h = H(0, u, wrap(vr[Math.round(v * nl)] + k * 0.37)) * k2 * 0.6; q[0] = Math.sin(a) * (k2 * 1.08 + h); q[1] = Math.cos(a) * (k2 * 0.92 + h); q[2] = s2 * (v === 1 ? 1.02 : 1); }, (u, v) => [0.002 + u * 0.496, vr[Math.round(v * nl)] + k * 0.37], (u, v) => [0, v, 0.55 + 0.45 * clamp(v * 5)], (v) => { const x = clamp(v * 4, 0, 3.999), i = Math.min(3, x | 0); return i < 3 ? [12 + k * 4 + i, 13 + k * 4 + i, x - i] : [12 + k * 4 + 3]; }, { round: true }); }
    for (const [bone, l, w, h] of [[5, 3.3, 1.15, 1.25], [6, 2.5, 1, 0.8]]) S.sheet(low ? 10 : 18, low ? 6 : 10, (u, v, q) => { const f = u * 6.283185, k = (1 - v ** 2.2) ** 0.8, up = bone === 5; q[0] = Math.sin(f) * w * k; q[1] = Math.cos(f) * h * k * (Math.cos(f) > 0 === up ? 1 : 0.35) + (up ? -1.5 * v * v : 0.8 * v * v); q[2] = v * l; }, (u, v) => [0.05 + 0.1 * u, v * 0.3], (u, v) => [2, 0.05 + 0.42 * v ** 2, 0.45 + 0.55 * v], () => [bone], { round: true });
    S.sheet(low ? 16 : 32, low ? 6 : 9, (u, v, q) => { const f = u * 6.283185, w = v * 3.1416, k = 2.35 + 0.62 * Math.cos(w) + 0.1 * Math.sin(f * 9) * Math.sin(w); q[0] = Math.sin(f) * k; q[1] = Math.cos(f) * k * 0.92; q[2] = -0.5 + 1.25 * Math.sin(w); }, (u, v) => [0.5 + 0.06 + u * 0.4, 0.02 + v * 0.09], (u, v) => [0, 0.5, 0.35 + 0.65 * v < 0.5 ? 1 : 1 - 0.5 * v], () => [9], { round: true, flip: true });
    S.sheet(low ? 12 : 24, 5, (u, v, q) => { const f = u * 6.283185, k = 2.1 * (1 - v * 0.7); q[0] = Math.sin(f) * k * 1.1; q[1] = Math.cos(f) * k * 0.95; q[2] = -0.3 - 2.6 * v * v + 0.4 * Math.sin(v * 3.14); }, (u, v) => [0.2 + 0.1 * Math.abs(u * 2 - 1), v * 0.4], (u, v) => [3, v, 1 - 0.6 * v], () => [9], { round: true }); // the throat behind the beak
    for (let i = 0; i < (low ? 20 : 56); i++) { const crest = i % 2, yc = 8.2 + 8 * R(), v = crest ? (yc + 3) / 21 : 0.52 + 0.42 * R(), sg = i % 4 < 2 ? 1 : -1, u = crest ? wrap((sg * (1.55 + 0.095 * (yc - 8) + (R() - 0.5) * 0.22)) / 6.28319) : 0.5 + (R() - 0.5) * (0.35 + 0.5 * R()), e = 0.004; headAt(u, v, 0, o); p.fromArray(o); headAt(u + e, v, 0, o); d.fromArray(o).sub(p); headAt(u, v + e, 0, o); b.fromArray(o).sub(p); d.cross(b).normalize(); const n0 = S.n, big = R(); crystal(S, p.addScaledVector(d, -0.3), d.addScaledVector(b.set(0, 0.45, crest ? -1.1 : -0.4), 1), (crest ? 1.3 : 0.8) + (crest ? 3.6 : 2.2) * big * big, 0.22 + 0.36 * big, 0, R()); const L = spine(-3 + v * 21); for (let q = n0; q < S.n; q++) { S.SI[q * 4] = L[0]; S.SI[q * 4 + 1] = L[1]; S.SW[q * 4] = 1 - L[2]; S.SW[q * 4 + 1] = L[2]; } }
    ship(SKIN.kraken); return { arm: B.geometry(), head: S.geometry(), mat: krakenSkin(maps) };
  };
}
/** A six-sided needle of ice. */
function crystal(S, p, d, len, rad, bone, seed) { const D = d.clone().normalize(), X = new THREE.Vector3().crossVectors(D, Math.abs(D.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), Y = new THREE.Vector3().crossVectors(D, X), cut = 0.62 + 0.2 * seed; S.sheet(6, 2, (u, v, o) => { const a = u * 6.28319 + seed * 5, r = v === 0 ? rad : v < 0.9 ? rad * 0.86 : 0, l = v === 0 ? 0 : v < 0.9 ? len * cut : len, c = Math.cos(a) * r, s = Math.sin(a) * r; o[0] = p.x + X.x * c + Y.x * s + D.x * l; o[1] = p.y + X.y * c + Y.y * s + D.y * l; o[2] = p.z + X.z * c + Y.z * s + D.z * l; }, () => [0, 0], (u, v) => [4, v, 1], () => [bone], { round: true, flip: true }); }

function krakenSkin(maps) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0 }), U = { uSN: { value: maps[0] }, uSM: { value: maps[1] }, uT: { value: 0 }, uThr: { value: 0 }, uGl: { value: 0.6 }, uDust: { value: 0 } }; Object.assign(m.userData, { t: U.uT, throat: U.uThr, glow: U.uGl, dust: U.uDust });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 aK; varying vec3 vL; varying vec3 vK; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vK=aK; vS=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; varying vec3 vK; varying vec2 vS; uniform sampler2D uSN; uniform sampler2D uSM; uniform float uT,uThr,uGl,uDust; vec3 gC,gE; float gR,gAo;
      float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 K=texture2D(uSM,vS).rgb; float T=floor(vK.x+.5), n1=ns(vL*.45), n2=ns(vL*2.1), n3=ns(vL*8.), tone=clamp(K.g+(n1-.5)*.4+(n3-.5)*.12,0.,1.), ao=K.r*vK.z; gE=vec3(0.); gR=.4;
        if(T<.5){ float arm=step(vS.x,.5), side=arm*abs(vS.x*2.-.5)*2.+(1.-arm), belly=arm*smoothstep(.62,.3,side); vec3 back=mix(vec3(.012,.03,.045),vec3(.07,.15,.19),smoothstep(.15,.85,tone)); back=mix(back,vec3(.13,.05,.1),smoothstep(.5,.8,n1)*.55); back=mix(back,vec3(.2,.32,.36),smoothstep(.75,1.,tone)*.5);
          float pale=max(belly,step(.7,K.b)*arm); vec3 c=mix(back,mix(vec3(.2,.1,.11),vec3(.56,.4,.38),tone),pale); c=mix(c,mix(vec3(.25,.12,.13),vec3(.66,.5,.46),tone),step(.7,K.b)); gR=mix(.36,.3,pale)+.2*(n2-.5);
          float ic=smoothstep(.36,.46,K.b)*(1.-smoothstep(.54,.64,K.b)); c=mix(c,mix(vec3(.24,.45,.56),vec3(.75,.86,.92),tone),ic); gR=mix(gR,.22+.3*n2,ic);
          float sp=smoothstep(.16,.21,K.b)*(1.-smoothstep(.29,.34,K.b))*smoothstep(.72,.84,K.g); c=mix(c,vec3(.02,.2,.24),sp); gE+=vec3(.06,.85,1.)*sp*uGl*(.75+.5*sin(uT*2.6-vL.z*.8+vL.y*.6)); gC=c; }
        else if(T<2.5){ gC=mix(vec3(.02,.018,.02),vec3(.24,.19,.15),smoothstep(.1,1.,vK.y+(n3-.5)*.35)); gR=.24+.2*n3; }
        else if(T<3.5){ gC=mix(vec3(.2,.04,.06),vec3(.05,.01,.02),vK.y); gR=.25; gE+=vec3(.1,.8,1.)*uThr*smoothstep(.1,1.,vK.y)*2.2; }
        else if(T<4.5){ gC=mix(vec3(.12,.36,.5),vec3(.7,.86,.95),smoothstep(0.,.9,vK.y)+(n3-.5)*.3); gR=.12+.2*n2; gE+=vec3(.05,.3,.42)*(.25+.5*uGl)*(1.-vK.y*.5); }
        else { float r=length(vS), a=atan(vS.y,vS.x); vec2 w=vec2(vS.x,vS.y+.1*cos(vS.x*7.)); float pu=max(smoothstep(.1,.15,abs(w.y)),smoothstep(.42,.47,abs(vS.x))); float fib=ns(vec3(a*9.,r*5.,1.))*.6+ns(vec3(a*26.,r*3.,4.))*.4, ir=1.-smoothstep(.6,.68,r); vec3 col=mix(vec3(.9,.42,.05),vec3(.04,.5,.52),smoothstep(.12,.46,r+(fib-.5)*.25)); col*=.35+1.1*fib; col*=1.-.75*smoothstep(.44,.62,r); gC=mix(vec3(.04,.05,.055),col*.7,ir)*pu; gE+=col*ir*pu*(.15+uGl*1.1); gR=.05; ao=1.; }
        gAo=ao; gC*=.25+.75*ao; diffuseColor.rgb=gC; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition), N=normalize(normal), X=cross(q0,q1); float hd=dot(X,N)<0.?-1.:1.; if(vK.x>3.5&&vK.x<4.5) normal=normalize(X*hd);
        else if(vK.x<.5){ vec3 m=texture2D(uSN,vS).xyz*2.-1.; vec2 s0=dFdx(vS), s1=dFdy(vS); vec3 a=cross(q1,N), b=cross(N,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float dt=max(dot(T,T),dot(B,B)), k=dt<=0.?0.:inversesqrt(dt)*hd; normal=normalize(T*m.x*k+B*m.y*k+N*max(m.z,.15)); }
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float up=smoothstep(.5,.95,wn.y+(ns(vL*1.7)-.5)*.6)*step(vK.x,.5)*.55; gC=mix(gC,vec3(.72,.8,.86)*(.35+.65*gAo),up); gR=mix(gR,.8,up); gC=mix(gC,vec3(.6,.72,.8),uDust*.8); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `diffuseColor.rgb=gC; roughnessFactor=clamp(gR,.04,1.); { float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5); totalEmissiveRadiance=totalEmissiveRadiance*(.05+.8*f)+gE*(1.-uDust); }`);
  };
  m.customProgramCacheKey = () => 'krakenskin'; return m;
}
