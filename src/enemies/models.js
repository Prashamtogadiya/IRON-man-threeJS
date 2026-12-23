import * as THREE from 'three';
import { part, buildParts, rng } from '../core/util.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MATLIB, tex } from '../core/assets.js';
import { farPatch } from '../world/sunshadow.js';
import { blade } from '../player/plates.js';

export const rock = (r, seed, det = r > 1.1 ? 9 : r > 0.55 ? 7 : 4) => { // lumpy, watertight and smooth: displacement depends only on position
  let g = new THREE.IcosahedronGeometry(r, det); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4 * r); const p = g.attributes.position, R = rng(seed), a = R() * 9, b = R() * 9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, k = 0.86 + 0.24 * Math.abs(Math.sin(x * 4.1 + a) * Math.cos(y * 3.7 + b) + Math.sin(z * 5.3 + a)) + 0.045 * Math.sin(x * 13 + b) * Math.sin(y * 11 + a) * Math.sin(z * 12) - 0.075 * Math.pow(1 - Math.abs(Math.sin(x * 5.2 + y * 3.1 + a) * Math.cos(z * 4.4 - y * 2.7 + b)), 5) + 0.022 * Math.sin(x * 23 + a) * Math.sin(y * 19 + b) * Math.sin(z * 21 + a); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g.toNonIndexed();
};
export const cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n);
const TINT = {
  prime: { hide: [0x4d4a55, 0x2c2a33, 0x8a8191], glow: 0xb45cff }, neon: { hide: [0x262a4a, 0x15172c, 0x5b4f9a], glow: 0x39f0d8 },
  cinder: { hide: [0x3a2c28, 0x1e1715, 0x6d4a3a], glow: 0xff5a14 }, cryon: { hide: [0x7f9db3, 0x4a6478, 0xd2e4ee], glow: 0x5ad0ff },
  dune: { hide: [0x8a5f3c, 0x4f3423, 0xd9b27c], glow: 0xffb02e }, xanthe: { hide: [0x3d2f6b, 0x211a40, 0x7fd8c8], glow: 0xff4fc8 },
};
/** What grows on a monster's back depends on its world, so the same species looks different everywhere. spots: [x, y, z, size, tilt] */
export function crest(world, spots) {
  const P = [], L = [], push = (o, s, t = 0) => P.push(part(o, s, ...t));
  spots.forEach(([x, y, z, k, tilt = -0.5], i) => {
    const s = Math.sign(x) || (i % 2 ? 1 : -1);
    if (world === 'cryon') for (const [a, h, b] of [[0, 1.5, 0], [0.5, 1, 0.3], [-0.45, 0.85, -0.35]]) push(new THREE.ConeGeometry(0.2 * k, h * k, 5), 2, [[x + a * 0.35 * k, y + h * 0.35 * k, z + b * 0.4 * k], [tilt + b, 0, -a * 0.9]]);
    else if (world === 'neon') { push(new THREE.BoxGeometry(0.07 * k, 1.1 * k, 0.55 * k), 2, [[x, y + 0.4 * k, z], [tilt, 0, -s * 0.35]]); L.push(part(new THREE.BoxGeometry(0.09 * k, 1.15 * k, 0.07 * k), 0, [x, y + 0.42 * k, z + 0.27 * k], [tilt, 0, -s * 0.35])); }
    else if (world === 'cinder') { push(rock(0.42 * k, 90 + i, 2), 1, [[x, y + 0.1 * k, z], [0, i, 0], [1.2, 0.8, 1.1]]); L.push(part(new THREE.IcosahedronGeometry(0.17 * k, 0), 0, [x + s * 0.08 * k, y + 0.42 * k, z])); }
    else if (world === 'dune') for (let j = 0; j < 2; j++) P.push(blade([[0.5 * k, 0], [0.1 * k, 0.5 * k], [-0.75 * k, 0.75 * k], [-0.45 * k, 0.05 * k]], (0.5 - j * 0.16) * k, 2 - j, [x, y + j * 0.14 * k, z - j * 0.22 * k], [tilt * 0.3, 0, -s * 0.3], 0.03 * k));
    else if (world === 'xanthe') { push(new THREE.CylinderGeometry(0.03 * k, 0.09 * k, 1.3 * k, 5), 1, [[x, y + 0.5 * k, z], [tilt, 0, -s * 0.3]]); L.push(part(new THREE.SphereGeometry(0.15 * k, 8, 6), 0, [x + s * 0.2 * k, y + 1.08 * k, z + Math.sin(tilt) * 0.6 * k])); }
    else push(new THREE.ConeGeometry(0.17 * k, 1.2 * k, 5), 2, [[x, y + 0.4 * k, z], [tilt, 0, -s * 0.2]]);
  });
  return { P, L };
}
export const glowOf = (w) => TINT[w].glow;

/** Rough hide with glowing veins that breathe; veins flare white on a hit through emissiveIntensity. */
function hide_(m, glow, layer) {
  const c = new THREE.Color(glow);
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex); s.uniforms.uVein = { value: c }; s.uniforms.uT = m.userData.t = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vL,vLn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vLn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vLn; uniform mat3 normalMatrix; vec3 gD; ${MATLIB} uniform vec3 uVein; uniform float uT; float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); } float gV,gRg;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float n1=ns(vL*2.3), n2=ns(vL*9.), k=abs(ns(vL*1.35+5.)-.5)+abs(ns(vL*4.1)-.5)*.28; gV=((1.-smoothstep(.0,.022,k))+.16*(1.-smoothstep(.0,.12,k)))*smoothstep(.42,.62,n1);
      { vec3 N=normalize(vLn), W=pow(abs(N),vec3(5.)); W/=W.x+W.y+W.z; vec3 q=vL*.55; vec2 a=q.zy, b=q.xz, e=q.xy; vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b),ex=dFdx(e),ey=dFdy(e); vec3 mc=vec3(0.); gD=vec3(0.); gRg=0.; const float L=${layer.toFixed(1)};
        if(W.x>.04){ mc+=matC(a,ax,ay,L)*W.x; vec3 t=matN(a,ax,ay,L); gD+=vec3(0.,t.y,t.x)*W.x; gRg+=t.z*W.x; } if(W.y>.04){ mc+=matC(b,bx,by,L)*W.y; vec3 t=matN(b,bx,by,L); gD+=vec3(t.x,0.,t.y)*W.y; gRg+=t.z*W.y; } if(W.z>.04){ mc+=matC(e,ex,ey,L)*W.z; vec3 t=matN(e,ex,ey,L); gD+=vec3(t.x,t.y,0.)*W.z; gRg+=t.z*W.z; }
        diffuseColor.rgb*=mix(vec3(1.),mc,.9); } diffuseColor.rgb*=(.55+.6*n1)*(.72+.56*n2)*(1.-.6*(1.-smoothstep(.0,.13,k))); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.7+.015,smoothstep(.55,.9,n2)*.5);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp((.34+.5*gRg)*(.72+.5*n2),.2,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+normalMatrix*gD*1.25);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=uVein*gV*(1.7+1.1*sin(uT*2.2+vL.y*1.6));');
  };
  m.customProgramCacheKey = () => 'hide2' + layer;
}
export function rig(world) {
  const { hide, glow } = TINT[world], root = new THREE.Group(), geos = [];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04, emissive: 0xffffff, emissiveIntensity: 0 });
  hide_(mat, glow, { cinder: 11, cryon: 9, dune: 5 }[world] ?? 12);
  const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(2.6) });
  const node = (parent, x, y, z, parts, lights) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    if (parts) { const geo = buildParts(parts, hide); geos.push(geo); const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); }
    if (lights) { const geo = buildParts(lights, [0xffffff]); geos.push(geo); g.add(new THREE.Mesh(geo, gm)); }
    return g;
  };
  return { root, mat, gm, node, glow, dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); gm.dispose(); root.removeFromParent(); } };
}

export function skitter(world) {
  const R = rig(world), cr = crest(world, [[0.3, 0.32, -0.1, 0.55], [-0.3, 0.32, -0.1, 0.55], [0.26, 0.36, -0.75, 0.6, -0.8], [-0.26, 0.36, -0.75, 0.6, -0.8]]), b = R.node(R.root, 0, 1.05, 0, [...cr.P, part(rock(0.62, 3), 0, [0, 0, -0.35], [0, 0, 0], [1, 0.75, 1.35]), part(rock(0.42, 5), 1, [0, -0.02, 0.55]), part(cone(0.1, 0.6), 2, [0.16, 0.02, 1], [1.4, 0, 0.2]), part(cone(0.1, 0.6), 2, [-0.16, 0.02, 1], [1.4, 0, -0.2]), part(cone(0.13, 0.5), 2, [0, 0.55, -0.4], [-0.5, 0, 0]), part(cone(0.1, 0.4), 2, [0, 0.48, -0.9], [-0.8, 0, 0])],
    [...cr.L, part(new THREE.SphereGeometry(0.075, 8, 6), 0, [0.17, 0.14, 0.88]), part(new THREE.SphereGeometry(0.075, 8, 6), 0, [-0.17, 0.14, 0.88]), part(new THREE.SphereGeometry(0.2, 8, 6), 0, [0, 0.2, -0.85], [0, 0, 0], [1.2, 0.8, 1.2])]);
  const legs = [];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
    const hip = R.node(b, s * 0.42, 0, 0.35 - i * 0.45); hip.rotation.y = s * (0.5 - i * 0.5);
    R.node(hip, 0, 0, 0, [part(new THREE.CylinderGeometry(0.09, 0.06, 0.85, 5), 1, [s * 0.36, 0.2, 0], [0, 0, -s * 1.05]), part(cone(0.08, 1.45, 5), 2, [s * 0.95, -0.35, 0], [Math.PI, 0, s * 0.3])]); legs.push({ hip, s, i });
  }
  R.anim = (t, e) => { const mv = Math.min(1, e.spd / 4); legs.forEach(({ hip, s, i }) => { const p = t * 17 + (i % 2 ? 0 : Math.PI) + (s > 0 ? 0 : Math.PI); hip.rotation.z = s * Math.max(0, Math.sin(p)) * 0.5 * mv; hip.rotation.y = s * (0.5 - i * 0.5) + Math.cos(p) * 0.4 * mv; }); b.rotation.x = e.air ? -0.35 : 0; b.position.y = 1.05 + Math.sin(t * 6) * 0.04; };
  R.spheres = [[0, 1.05, 0, 0.95]]; R.height = 1.8; return R;
}

export function brute(world, big = false) {
  const R = rig(world), k = big ? 2.35 : 1, r2 = R.root; const S = new THREE.Group(); S.scale.setScalar(k); r2.add(S);
  const pelvis = R.node(S, 0, 3.5, 0, [part(rock(0.95, 11), 1, [0, 0, 0], [0, 0, 0], [1.2, 0.8, 0.9])]);
  const cr = crest(world, [[1.75, 3.3, -0.1, 1.5, -0.2], [-1.75, 3.3, -0.1, 1.5, -0.2], [1.1, 3.6, -0.7, 1.7], [-1.1, 3.6, -0.7, 1.7], [0, 3.8, -0.5, 1.9, -0.6]]);
  const torso = R.node(pelvis, 0, 0.5, 0, [...cr.P, part(rock(1.25, 12), 0, [0, 0.8, 0], [0, 0, 0], [1.15, 1, 0.9]), part(rock(1.7, 13), 0, [0, 2.3, 0.1], [0, 0, 0], [1.35, 0.95, 0.95]), part(rock(0.75, 14), 2, [0.8, 2.6, 1], [0, 0, 0], [1.1, 0.8, 0.6]), part(rock(0.75, 15), 2, [-0.8, 2.6, 1], [0, 0, 0], [1.1, 0.8, 0.6]),
    ...[0, 1, 2].flatMap((i) => [part(cone(0.42, 1.9 - i * 0.3), 2, [0.55, 3.3 - i * 0.9, -1.25], [-0.95, 0, -0.2]), part(cone(0.42, 1.9 - i * 0.3), 2, [-0.55, 3.3 - i * 0.9, -1.25], [-0.95, 0, 0.2])])],
    [...cr.L, part(new THREE.OctahedronGeometry(0.46), 0, [0, 2.15, 1.45], [0, 0, 0], [1, 1.35, 0.7]), part(new THREE.BoxGeometry(0.12, 1.3, 0.1), 0, [0.5, 1.1, 1.05], [0.2, 0, 0.5]), part(new THREE.BoxGeometry(0.12, 1.3, 0.1), 0, [-0.5, 1.1, 1.05], [0.2, 0, -0.5])]);
  const head = R.node(torso, 0, 3.45, 0.85, [part(rock(0.72, 16), 1, [0, 0.1, 0.1], [0, 0, 0], [1, 0.9, 1.1]), part(rock(0.45, 17), 0, [0, -0.35, 0.55], [0, 0, 0], [1.3, 0.6, 1]), part(cone(0.26, big ? 2.2 : 1.4), 2, [0.62, 0.65, -0.1], [-0.3, 0, -0.65]), part(cone(0.26, big ? 2.2 : 1.4), 2, [-0.62, 0.65, -0.1], [-0.3, 0, 0.65])],
    [part(new THREE.SphereGeometry(0.14, 8, 6), 0, [0.3, 0.15, 0.82], [0, 0, 0.3], [1.4, 0.6, 0.7]), part(new THREE.SphereGeometry(0.14, 8, 6), 0, [-0.3, 0.15, 0.82], [0, 0, -0.3], [1.4, 0.6, 0.7])]);
  const arms = [], legs = [];
  for (const s of [1, -1]) {
    const up = R.node(torso, s * 2.25, 2.7, 0, [part(rock(0.95, 20 + s), 2), part(rock(0.62, 23 + s), 0, [s * 0.1, -1.05, 0], [0, 0, 0], [0.9, 1.6, 0.9])]);
    const fo = R.node(up, s * 0.1, -2.05, 0, [part(rock(0.8, 27 + s), 0, [0, -0.9, 0], [0, 0, 0], [0.95, 1.6, 0.95]), part(rock(0.88, 30 + s), 1, [0, -2.2, 0.1])], [part(new THREE.TorusGeometry(0.72, 0.07, 5, 9), 0, [0, -1.5, 0], [Math.PI / 2, 0, 0])]);
    const th = R.node(S, s * 0.85, 3.3, 0, [part(rock(0.72, 33 + s), 0, [0, -0.75, 0], [0, 0, 0], [1, 1.5, 1])]);
    const sh = R.node(th, 0, -1.6, 0, [part(rock(0.62, 36 + s), 1, [0, -0.65, 0], [0, 0, 0], [1, 1.5, 1]), part(rock(0.7, 39 + s), 2, [0, -1.4, 0.3], [0, 0, 0], [1.05, 0.45, 1.4])]);
    arms.push({ up, fo, s }); legs.push({ th, sh, s });
  }
  let ph = 0, last = 0;
  R.anim = (t, e, dt) => {
    const mv = Math.min(1, e.spd / 3), prev = ph; ph += dt * e.spd * (0.62 / k); if (Math.floor(ph / Math.PI) !== Math.floor(prev / Math.PI) && mv > 0.4 && t - last > 0.2) { last = t; e.onStep?.(); }
    const w = e.wind ?? 0; // attack wind-up, 0..1, then -1 at the hit
    for (const { th, sh, s } of legs) { const a = Math.sin(ph + (s > 0 ? 0 : Math.PI)); th.rotation.x = -a * 0.55 * mv - (e.air ? 0.7 : 0); sh.rotation.x = Math.max(0, Math.cos(ph + (s > 0 ? 0 : Math.PI))) * 0.8 * mv + (e.air ? 1 : 0); }
    pelvis.position.y = 3.5 + Math.abs(Math.cos(ph)) * 0.16 * mv - (w < 0 ? 0.5 : 0); torso.rotation.x = 0.16 - w * 0.4; torso.rotation.y = Math.sin(ph) * 0.13 * mv; torso.scale.setScalar(1 + Math.sin(t * 1.8) * 0.012);
    for (const { up, fo, s } of arms) { const a = Math.sin(ph + (s > 0 ? Math.PI : 0)), one = e.throwing && s > 0; up.rotation.x = w > 0 && !one ? -w * 2.7 : w < 0 ? -0.9 : -a * 0.5 * mv; up.rotation.z = s * (0.24 + (e.air ? 0.6 : 0)); fo.rotation.x = -0.35 - Math.max(0, w) * 0.5; }
    head.rotation.y = Math.sin(t * 0.9) * 0.18;
  };
  R.spheres = [[0, 4.2, 0, 1.7], [0, 6.2, 0.1, 2.35], [0, 7.7, 0.9, 1.1], [2.5, 4.8, 0, 1.2], [-2.5, 4.8, 0, 1.2], [0, 1.8, 0, 1.6]].map((s) => s.map((x) => x * k)); R.weak = 2; R.height = 8.6 * k; R.hand = [2.4 * k, 8 * k, 0.6 * k]; return R;
}

export function drake(world) {
  const R = rig(world), cr = crest(world, [[0.35, 0.6, 0.9, 0.9], [-0.35, 0.6, 0.9, 0.9], [0.35, 0.55, -0.4, 1], [-0.35, 0.55, -0.4, 1], [0, 0.6, -1.4, 0.9]]), b = R.node(R.root, 0, 0, 0, [...cr.P, part(rock(0.95, 41), 0, [0, 0, 0], [0, 0, 0], [1, 0.85, 2]), part(rock(0.7, 42), 2, [0, 0.35, 0.3], [0, 0, 0], [0.8, 0.6, 2]), ...[0, 1, 2, 3].map((i) => part(cone(0.18, 0.9, 5), 2, [0, 0.85 - i * 0.07, 1.2 - i * 0.8], [-0.7, 0, 0]))], [...cr.L, part(new THREE.OctahedronGeometry(0.36), 0, [0, -0.6, 0.9], [0, 0, 0], [1, 0.6, 1.6])]);
  const neck = R.node(b, 0, 0.2, 1.6, [part(rock(0.5, 43), 0, [0, 0.18, 0.5], [0, 0, 0], [0.8, 0.8, 1.7])]);
  const head = R.node(neck, 0, 0.42, 1.3, [part(rock(0.5, 44), 1, [0, 0.05, 0.25], [0, 0, 0], [0.9, 0.75, 1.4]), part(cone(0.3, 1.1, 5), 2, [0, 0, 1.05], [Math.PI / 2, 0, 0]), part(cone(0.13, 1.2, 5), 2, [0.3, 0.45, -0.35], [-1.1, 0, -0.25]), part(cone(0.13, 1.2, 5), 2, [-0.3, 0.45, -0.35], [-1.1, 0, 0.25])], [part(new THREE.SphereGeometry(0.1, 8, 6), 0, [0.32, 0.2, 0.55]), part(new THREE.SphereGeometry(0.1, 8, 6), 0, [-0.32, 0.2, 0.55])]);
  const tail = []; let p = b; for (let i = 0; i < 4; i++) { p = R.node(p, 0, 0, i ? -1.15 : -1.6, [part(rock(0.52 - i * 0.1, 50 + i), i % 2, [0, 0, -0.5], [0, 0, 0], [0.8, 0.7, 1.5])], i === 3 ? [part(new THREE.OctahedronGeometry(0.42), 0, [0, 0, -1.2], [0, 0, 0], [1.3, 0.25, 1.4])] : null); tail.push(p); }
  const sheet = (s, w0, w1, len) => { const g = new THREE.BufferGeometry(), q = [[0, 0, w0], [0, 0, -w0], [s * len, 0, w1], [s * len, 0, -w1 - 0.9], [s * len * 0.5, -0.02, -w0 - 0.5]]; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 4, 2, 3, 4, 0, 4, 1].flatMap((i) => q[i]).concat([0, 4, 2, 2, 4, 3, 0, 1, 4].flatMap((i) => q[i])), 3)); g.computeVertexNormals(); return g; };
  const wings = [1, -1].map((s) => { const a = R.node(b, s * 0.65, 0.35, 0.4, [part(sheet(s, 1.1, 1.05, 2.9), 2), part(new THREE.CylinderGeometry(0.16, 0.1, 3, 5), 1, [s * 1.45, 0.03, 1.05], [0, 0, Math.PI / 2])]); const c = R.node(a, s * 2.9, 0, 0, [part(sheet(s, 1.1, 0.12, 3.6), 0), part(cone(0.11, 3.8, 5), 1, [s * 1.8, 0.03, 0.62], [0, s * 0.27, -s * Math.PI / 2])]); return { a, c, s }; });
  R.anim = (t, e) => { const f = e.diving ? 0.12 : 1, p2 = t * (e.diving ? 3 : 6.5); wings.forEach(({ a, c, s }) => { a.rotation.z = s * (Math.sin(p2) * 0.62 * f + (e.diving ? 0.35 : 0.1)); c.rotation.z = s * (Math.sin(p2 - 0.9) * 0.6 * f - 0.1); a.rotation.y = e.diving ? s * 0.55 : 0; }); b.position.y = -Math.sin(p2) * 0.28 * f; tail.forEach((n, i) => { n.rotation.y = Math.sin(t * 2.6 - i * 0.8) * 0.2; n.rotation.x = Math.sin(t * 2 - i * 0.7) * 0.12; }); neck.rotation.x = -(e.wind ?? 0) * 0.5; head.rotation.x = (e.wind ?? 0) * 0.4; };
  R.spheres = [[0, 0, 0, 1.6], [0, 0.5, 2.6, 1.15], [2.2, 0.3, 0, 1.2], [-2.2, 0.3, 0, 1.2], [0, 0, -2.4, 0.9]]; R.weak = 1; R.height = 2; return R;
}

/** Hooded, legless and all blades: shards hang under it like a torn cloak. */
export function wraith(world) {
  const R = rig(world), b = R.node(R.root, 0, 0, 0, [part(rock(0.62, 61), 0, [0, 0.1, 0], [0, 0, 0], [1.15, 1.35, 0.8]), part(rock(0.5, 62), 2, [0, 0.95, -0.12], [0, 0, 0], [1.9, 0.5, 0.9]), part(cone(0.55, 1.5, 6), 1, [0, 1.35, -0.12], [-0.25, 0, 0], [0.9, 1, 1]), part(rock(0.34, 63), 1, [0, 1.25, 0.18])],
    [part(new THREE.OctahedronGeometry(0.27), 0, [0, 0.25, 0.52], [0, 0, 0], [1, 1.6, 0.6]), ...[1, -1].map((s) => part(new THREE.SphereGeometry(0.07, 8, 6), 0, [s * 0.13, 1.3, 0.49], [0, 0, s * 0.4], [1.8, 0.6, 0.6]))]);
  const rag = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, n = R.node(b, Math.cos(a) * 0.5, -0.45, Math.sin(a) * 0.36, [part(cone(0.2, 1.9 + (i % 3) * 0.5, 4), i % 3, [0, -0.85, 0], [Math.PI, a, 0], [1, 1, 0.45])]); rag.push({ n, a, i }); }
  const arms = [1, -1].map((s) => { const up = R.node(b, s * 0.95, 0.85, 0, [part(rock(0.32, 66 + s), 2), part(cone(0.17, 1.2, 5), 0, [s * 0.18, -0.55, 0], [Math.PI, 0, s * 0.25])]), fo = R.node(up, s * 0.32, -1.1, 0, [part(blade_(), 2, [0, 0, 0.1])], [part(new THREE.BoxGeometry(0.03, 0.05, 1.5), 0, [0, 0.0, 0.95])]); return { up, fo, s }; });
  R.anim = (t, e) => { const w = Math.max(0, e.wind ?? 0); b.position.y = Math.sin(t * 2.1) * 0.18; b.rotation.x = Math.min(0.5, e.spd * 0.02) - w * 0.25; rag.forEach(({ n, a, i }) => { n.rotation.x = Math.sin(a) * -0.3 + Math.sin(t * 2.6 + i) * 0.13; n.rotation.z = Math.cos(a) * 0.3 + Math.cos(t * 2.2 + i * 1.7) * 0.13; }); arms.forEach(({ up, fo, s }) => { up.rotation.x = -0.35 - w * 1.5 + Math.sin(t * 1.7 + s) * 0.08; up.rotation.z = s * (0.35 + w * 0.7); fo.rotation.x = -0.5 + w * 0.9; }); };
  R.spheres = [[0, 0, 0, 1.0], [0, 1.2, 0, 0.75], [0, -1.4, 0, 0.8]]; R.weak = 1; R.height = 2.4; return R;
}
const blade_ = () => { const g = new THREE.ConeGeometry(0.2, 2.2, 4); g.scale(0.22, 1, 1); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.9); return g; };
