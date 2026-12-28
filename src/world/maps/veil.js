import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { textured, MAT } from '../../core/assets.js';
import { matte, farPatch } from '../sunshadow.js';
import { NOISE } from '../shaders.js';
// What grows and stands on Xanthe: giant mushrooms with gills, quartz that is lit from within, monoliths whose upper parts float, roots under the islands.
const col = (h) => new THREE.Color(h), attr = (g, name, l) => g.setAttribute(name, new THREE.Float32BufferAttribute(l, 1));
const HEAD = '#include <common>\n attribute float aK; varying float vK; varying vec3 vO,vWp;', BODY = '#include <begin_vertex>\n vK=aK; vO=position; vWp=(modelMatrix*\n#ifdef USE_INSTANCING\n instanceMatrix*\n#endif\n vec4(position,1.)).xyz;';

/** Flesh of the mushrooms. aK: 0 stem, 1 cap, 2 gills, 3 light. The sun shines through the thin rim, the gills glow softly. */
export function fungusMaterial(def, detail) {
  const m = matte(detail, { roughness: 0.62 }); m.color = col(0xffffff);
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.cG = { value: col(def.land.glow) }; s.uniforms.uT = m.userData.time = { value: 0 }; s.uniforms.uS = { value: new THREE.Vector3(...def.sunDir).normalize() }; s.uniforms.uL = { value: col(def.sky.sun).multiplyScalar(def.sun) };
    s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', BODY);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vK; varying vec3 vO,vWp; uniform vec3 cG,uS,uL; uniform float uT; vec3 gE; float gR; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      { float r=length(vO.xz)+1e-4; vec2 d=vO.xz/r; vec3 c=diffuseColor.rgb; float fib=vn(d*17.+r*1.6)*.6+vn(d*41.+r*3.)*.4, blot=vn(vO.xz*5.+vO.y*3.); gE=vec3(0.); gR=1.; float cap=step(.5,vK)*step(vK,1.5), gill=step(1.5,vK)*step(vK,2.5), stem=step(vK,.5), lit=step(2.5,vK);
        vec3 top=mix(c*.42,c*1.15,smoothstep(.05,.95,r))*(.72+.5*fib)*(.8+.4*blot); float wart=smoothstep(.66,.74,vn(vO.xz*13.+3.)*.7+vn(vO.xz*29.)*.3+(.45-r)*.16); top=mix(top,vec3(.74,.7,.6)*(.7+.5*vn(vO.xz*60.)),wart*.85); top*=1.-.35*smoothstep(.9,1.,r)*vn(d*9.); float dirt=smoothstep(.5,.8,vn(vO.xz*7.+9.)*.6+vn(vO.xz*23.+4.)*.4)*.55+smoothstep(.6,.95,vn(vec2(d.x*31.,d.y*31.)+r*2.))*r*.4; top=mix(top,top*vec3(.42,.38,.34),dirt);
        float an=atan(d.y,d.x)*(44./3.14159), aw=fwidth(an); aw=aw>8.?0.:aw; float g=mix(abs(fract(an)-.5)*2.,.55,smoothstep(.3,.9,aw)); vec3 under=mix(c*.4,mix(c,vec3(.74,.7,.6),.45),smoothstep(-.1,.9,g))*(.42+.5*r)*(.75+.5*vn(d*23.+r*2.));
        vec3 st=mix(vec3(.62,.58,.5),c,.25)*(.5+.55*vn(d*7.+vec2(vO.y*.8,0.)))*(.62+.5*smoothstep(0.,.35,vO.y))*(.75+.4*vn(vec2(vO.y*22.,d.x*2.)));
        diffuseColor.rgb=st*stem+top*cap+under*gill+cG*.3*lit; float pulse=.8+.2*sin(uT*.9+vWp.x*.07+vWp.z*.09); gE+=cG*gill*(.16+.26*smoothstep(0.,1.,g))*exp(-r*1.9)*pulse+cG*lit*2.6*pulse;
        vec3 V=normalize(vWp-cameraPosition); float thr=pow(clamp(dot(V,uS)*.5+.5,0.,1.),3.)*(cap*.16+gill*.34)*smoothstep(.25,1.,r); gE+=c*uL*thr*.5; gR=mix(1.,.62,cap*(1.-wart)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=gR;');
  };
  m.customProgramCacheKey = () => 'fungus' + detail; return m;
}
/** Kinds: a broad parasol, a bell, a shallow bowl. One outline runs up the stem, out along the gills and back over the cap. */
export function fungus(kind, seg = 30) {
  const P = [[[0.17, 0], [0.12, 0.05], [0.085, 0.2], [0.07, 0.42], [0.068, 0.6], [0.075, 0.71]], [[0.075, 0.71], [0.3, 0.715], [0.6, 0.68], [0.82, 0.62], [0.93, 0.555]], [[0.93, 0.555], [0.965, 0.545], [0.985, 0.575], [0.94, 0.66], [0.82, 0.755], [0.62, 0.84], [0.4, 0.89], [0.2, 0.915], [0.06, 0.935], [0.001, 0.94]]], B = [[[0.12, 0], [0.085, 0.05], [0.06, 0.25], [0.052, 0.5], [0.055, 0.66]], [[0.055, 0.66], [0.2, 0.66], [0.34, 0.6], [0.43, 0.5], [0.47, 0.42]], [[0.47, 0.42], [0.5, 0.405], [0.51, 0.44], [0.47, 0.56], [0.4, 0.7], [0.3, 0.83], [0.18, 0.93], [0.07, 0.985], [0.001, 1]]], F = [[[0.2, 0], [0.13, 0.06], [0.09, 0.22], [0.095, 0.45], [0.16, 0.6]], [[0.16, 0.6], [0.42, 0.7], [0.72, 0.765], [0.97, 0.79]], [[0.97, 0.79], [1.03, 0.8], [1.03, 0.825], [0.9, 0.84], [0.65, 0.81], [0.4, 0.775], [0.2, 0.76], [0.001, 0.755]]];
  const parts = [P, B, F][kind].map((pts, k) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), k ? seg : Math.round(seg / 2)); attr(g, 'aK', new Array(g.attributes.position.count).fill([0, 2, 1][k])); g.deleteAttribute('uv'); return g; }); const g = mergeGeometries(parts), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x), r = Math.hypot(x, z), e = Math.max(0, r - 0.12); y += e * e * (0.1 * Math.sin(a * 3 + kind) + 0.05 * Math.sin(a * 7 + 1)); const k = 1 + (r > 0.2 ? 0.05 * Math.sin(a * 4 + 2) + 0.03 * Math.sin(a * 9) : 0.12 * Math.sin(a * 3 + y * 6)); x *= k; z *= k; x += 0.09 * Math.sin(y * 2.6 + kind * 2) - 0.02; z += 0.06 * Math.sin(y * 3.4 + 1 + kind); p.setXYZ(i, x, y, z); } g.computeVertexNormals(); const N = g.attributes.normal; // a closed ring: both ends of the seam share one normal
  for (let q = 0, o = 0; q < 3; q++) { const pts = [P, B, F][kind][q].length, s = q ? seg : Math.round(seg / 2); for (let j = 0; j < pts; j++) { const a = o + j, b = o + s * pts + j; const v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } o += (s + 1) * pts; }
  return g;
}
/** Six-sided quartz with a point, several growing from one foot. */
export function quartz(n = 8) {
  const l = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, big = i === 0, R = big ? 0.42 : 0.16 + 0.12 * ((i * 5) % 7) / 7, H = big ? 3.5 : 1.1 + 1.6 * ((i * 3) % 7) / 7, lean = big ? 0.1 : 0.32 + 0.4 * ((i * 4) % 5) / 5, tip = R * (1.5 + (i % 3) * 0.5), p = [], ring = (y, r, q) => { const b = (q / 6) * 6.2832 + i, k = 1 + 0.16 * Math.sin(q * 2.4 + i * 3); return [Math.cos(b) * r * k, y + (y > H * 0.5 ? 0.2 * R * Math.sin(q * 1.9 + i) : 0), Math.sin(b) * r * k]; };
    for (let q = 0; q < 6; q++) { const A = ring(-0.4, R * 1.06, q), B = ring(-0.4, R * 1.06, (q + 1) % 6), C = ring(H, R * 0.86, (q + 1) % 6), D = ring(H, R * 0.86, q), T = [R * 0.18, H + tip, R * 0.1]; p.push(...A, ...D, ...B, ...B, ...D, ...C, ...D, ...T, ...C); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.rotateZ(-lean * Math.cos(a)).rotateX(lean * Math.sin(a)).translate(big ? 0 : Math.cos(a) * (0.3 + (i % 3) * 0.12), 0, big ? 0 : Math.sin(a) * (0.3 + (i % 3) * 0.12)); l.push(g); }
  const g = mergeGeometries(l); g.computeVertexNormals(); attr(g, 'aK', new Array(g.attributes.position.count).fill(0)); return g;
}
/** Clear stone: you look through the face at veils and cracks inside, and at light that comes up from the foot. */
export function quartzMaterial(def, detail) {
  const m = new THREE.MeshStandardMaterial({ roughness: detail ? 0.07 : 0.3, metalness: 0, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.cG = { value: col(def.land.glow) }; s.uniforms.uT = m.userData.time = { value: 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', BODY);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vK; varying vec3 vO,vWp; uniform vec3 cG; uniform float uT; vec3 gE; ${NOISE} float veil(vec3 p){ return vn(p.xy*1.1+p.z*.7)*.6+vn(p.zy*2.7+p.x*1.3)*.4; }`).replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N=normalize(cross(dFdx(vWp),dFdy(vWp))), V=normalize(vWp-cameraPosition); if(dot(N,V)>0.) N=-N; vec3 R=refract(V,N,.66), c=diffuseColor.rgb; float s1=veil(vWp*.9+R*.25), s2=veil(vWp*.9+R*.9+4.), s3=veil(vWp*.9+R*1.8+9.); float crack=smoothstep(.05,.0,abs(s2-.5))*.8+smoothstep(.035,0.,abs(s3-.47))*.6, milk=smoothstep(.45,.9,s1*.5+s2*.5);
        float up=clamp(vO.y/3.4,0.,1.), f=pow(1.-abs(dot(N,V)),4.); vec3 deep=c*c*1.4; diffuseColor.rgb=mix(deep*.35,mix(c,vec3(.8),.35),milk*.55+crack*.25); gE=c*(exp(-up*3.2)*1.15*(.5+.8*s3)+.16*milk+crack*.32)*(.85+.15*sin(uT*.8+vWp.x*.2))+mix(c,vec3(1.),.4)*f*.22; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;');
  };
  m.customProgramCacheKey = () => 'quartz' + detail; return m;
}
/** A monolith one metre wide and high: twisted stone drums, the upper ones float. Returns [stone, light]. */
export function monolith() {
  const seg = 24, cuts = [[0, 0.36], [0.375, 0.6], [0.63, 0.76], [0.81, 0.9], [0.95, 1]], stone = [], light = [], at = (y, k, a) => { const t = 1 - 0.68 * y ** 0.9, w = a + y * 1.5, R = t * k * (1 + 0.13 * Math.cos(3 * a) + 0.03 * Math.cos(9 * a)); return [Math.cos(w) * R, y, Math.sin(w) * R]; };
  cuts.forEach(([a, b], c) => { const h = b - a, rows = [[a, 0.0], [a, 0.9], [a + 0.006, 1], ...(c < 1 ? [0.2, 0.4, 0.6, 0.8].map((q) => [a + h * q, 1]) : [[a + h * 0.5, 1]]), [b - 0.006, 1], [b, 0.9], [b, 0.0]], p = [], ix = []; rows.forEach(([y, k]) => { for (let i = 0; i <= seg; i++) p.push(...at(y, Math.max(k, 0.001), (i / seg) * 6.2832)); }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const o = j * (seg + 1) + i; ix.push(o, o + seg + 1, o + 1, o + 1, o + seg + 1, o + seg + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const n = g.toNonIndexed(); n.computeVertexNormals(); stone.push(n); });
  for (const y of [0.367, 0.615, 0.785, 0.925]) { const p = []; for (const d of [-1, 1]) for (let i = 0; i < seg; i++) { const A = at(y, 0.72, (i / seg) * 6.2832), B = at(y, 0.72, ((i + 1) / seg) * 6.2832), T = [0, y + d * 0.004, 0]; d > 0 ? p.push(...A, ...T, ...B) : p.push(...A, ...B, ...T); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); light.push(g); }
  for (let q = 0; q < 3; q++) { const p = [], a0 = q * 2.0944 + 1.047; for (let i = 0; i < 22; i++) { const y0 = 0.05 + i * 0.013, y1 = y0 + 0.0135, w = 0.022 * (i % 7 === 3 ? 4 : 1), A = at(y0, 1.012, a0 - w), B = at(y0, 1.012, a0 + w), C = at(y1, 1.012, a0 + w), D = at(y1, 1.012, a0 - w); p.push(...A, ...D, ...B, ...B, ...D, ...C); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); light.push(g); }
  return [mergeGeometries(stone), mergeGeometries(light)];
}
/** A bundle of roots, one metre long, that hangs from an island. The thin ends carry small lights. */
export function roots(n = 9) {
  const l = []; for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.04 + 0.16 * Math.sqrt(i / n), len = 0.45 + 0.55 * ((i * 5) % 7) / 6, p = [], k = [], pt = (t) => [Math.cos(a) * (d + 0.07 * Math.sin(t * 5 + i)), -t * len, Math.sin(a) * (d + 0.07 * Math.cos(t * 4 + i * 2))], S = 9, ring = (t, q) => { const c = pt(t), r = 0.016 * (1 - t * 0.85), b = (q / 3) * 6.2832; return [c[0] + Math.cos(b) * r, c[1], c[2] + Math.sin(b) * r]; }; for (let j = 0; j < S; j++) for (let q = 0; q < 3; q++) { const A = ring(j / S, q), B = ring(j / S, q + 1), C = ring((j + 1) / S, q + 1), D = ring((j + 1) / S, q); p.push(...A, ...B, ...D, ...B, ...C, ...D); for (let z = 0; z < 6; z++) k.push(j === S - 1 && i % 2 ? 3 : 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); attr(g, 'aK', k); l.push(g); } return mergeGeometries(l);
}
export const slate = (detail) => textured(matte(detail, { roughness: 0.75 }), { layer: MAT.granite, scale: 0.14, tint: 0.75, normal: 1.2, detail });
