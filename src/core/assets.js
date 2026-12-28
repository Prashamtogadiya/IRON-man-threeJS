import * as THREE from 'three';
import { farPatch } from '../world/sunshadow.js';
import { loadHero } from '../player/moves.js';
import { loadSheets } from '../fx/sheets.js';
import { WORLDS } from '../config.js';
import { at, bitmap, group, json, need, pantry, raw } from './depot.js';
import { bays } from '../world/wall.js';
// Scanned CC0 materials (Poly Haven), packed as <layer>_c.jpg (colour x AO) and <layer>_n.jpg (normal xy, roughness).
export const MAT = { asphalt: 0, paving: 1, concrete: 2, brick: 3, plaster: 4, stone: 5, metal: 6, grass: 7, sand: 8, rock: 9, snow: 10, burnt: 11, bark: 12, broken: 13, slabs: 14, leaves: 15, rust: 16, flags: 17, crust: 18, granite: 19 }, KINDS = 20;
export const tex = { uMatC: { value: null }, uMatN: { value: null }, uMatM: { value: Array.from({ length: KINDS }, () => new THREE.Vector3(0.2, 0.2, 0.2)) } }; // shared uniforms
export const rocks = [], pebbles = []; // full scans, and light versions for small stones
const skies = new Map();

const lin = (x) => (x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255));
async function pack(suffix, size, srgb, LAYERS = KINDS, dir = 'mat') {
  const out = new Uint8Array(size * size * 4 * LAYERS), c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  const imgs = await Promise.all(Array.from({ length: LAYERS }, async (_, i) => bitmap(`${dir}/${i}_${suffix}.jpg`, size < 1024)));
  imgs.forEach((im, i) => { g.drawImage(im, 0, 0, size, size); out.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); im.close(); });
  if (srgb) for (let i = 0; i < LAYERS; i++) { const a = [0, 0, 0], o = i * size * size * 4; let c2 = 0; for (let k = 0; k < size * size; k += 7, c2++) for (let j = 0; j < 3; j++) a[j] += LIN[out[o + k * 4 + j]]; tex.uMatM.value[i].set(a[0] / c2, a[1] / c2, a[2] / c2); }
  const t = new THREE.DataArrayTexture(out, size, size, LAYERS); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = size > 512 ? 8 : 2;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
/** Merge vertices that share a grid cell: a quick, watertight simplification. */
function cluster(g, n) {
  const p = g.attributes.position, id = g.index, cell = new Map(), of = [], P = [], cnt = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * n * 0.5)).join(); let c = cell.get(k); if (c === undefined) { c = cnt.length; cell.set(k, c); cnt.push(0); P.push(0, 0, 0); } of.push(c); cnt[c]++; P[c * 3] += p.getX(i); P[c * 3 + 1] += p.getY(i); P[c * 3 + 2] += p.getZ(i); }
  cnt.forEach((c, i) => { P[i * 3] /= c; P[i * 3 + 1] /= c; P[i * 3 + 2] /= c; }); const I = []; for (let i = 0; i < id.count; i += 3) { const a = of[id.getX(i)], b = of[id.getX(i + 1)], c = of[id.getX(i + 2)]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); return o;
}
/** A stone for the distance: a lump of thirty-six triangles that fills the same box. */
export function lump(g) {
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), h = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.53), p = new THREE.DodecahedronGeometry(1, 0).attributes.position, a = [], n = [], v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.9 + 0.17 * Math.sin(x * 5.1 + y * 3.3 + z * 7.7); a.push(c.x + x * k * h.x, c.y + y * k * h.y, c.z + z * k * h.z); v.set(x / h.x, y / h.y, z / h.z).normalize(); n.push(v.x, v.y, v.z); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return o;
}
async function rock(i) {
  const b = await raw(`rock/${i}.bin`), h = new DataView(b), V = h.getUint32(0, true), I = h.getUint32(4, true), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(b.slice(8, 8 + V * 6)), (x) => x / 32767), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(b.slice(8 + V * 6, 8 + V * 9)), (x) => x / 127), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(8 + V * 9, 8 + V * 9 + I * 2)), 1)); return g;
}
/** Relief of windows and shopfronts, for every setting but Low. */
group('walls', async () => { if (bays.uWa.value) return; const j = await json('wall/bays.json'), n = j.bays.length; [bays.uWa.value, bays.uWb.value] = await Promise.all(['a', 'b'].map((k) => pack(k, 1024, false, n, 'wall'))); j.bays.forEach((b, i) => bays.uBay.value[i].set(...b.glass)); });
/** Low draws its surfaces without relief: one grey-blue point says "flat" for every layer. */
function flat() { const t = new THREE.DataArrayTexture(new Uint8Array(4 * KINDS).map((_, i) => [128, 128, 204, 255][i % 4]), 1, 1, KINDS); t.minFilter = t.magFilter = THREE.LinearFilter; /* without it WebGPU gives it no sampler */ t.needsUpdate = true; return t; }
group('base', async (small) => {
  const size = small ? 512 : 1024, [c, n, , ...r] = await Promise.all([pack('c', size, true), small ? flat() : pack('n', size, false), Promise.all([loadHero(small), loadSheets()]), ...(rocks.length ? [] : [0, 1, 2].map(rock))]);
  tex.uMatC.value?.dispose(); tex.uMatN.value?.dispose(); tex.uMatC.value = c; tex.uMatN.value = n; if (!rocks.length) { rocks.push(...r); pebbles.push(...r.map((g) => cluster(g, 7))); }
});
/** The sky pictures of each world. */
export const photos = {};
for (const [id, w] of Object.entries(WORLDS)) group(`sky:${id}`, async () => { if (photos[id] !== undefined) return; if (id !== 'prime') { photos[id] = await loadSky(w.sky.tex); return; } const [day, dusk, storm] = await Promise.all([w.sky.tex, 'belfast_sunset', 'overcast_soil'].map(loadSky)); photos.prime = { day, dusk, storm }; });
/** All that a world needs before it can be built. */
export const provide = (world, small, step) => need(pantry(world, small), step);
async function loadSky(name) {
  if (!name) return null; if (skies.has(name)) return skies.get(name);
  const t = await new THREE.TextureLoader().loadAsync(at(`sky/${name}.jpg`)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; skies.set(name, t); return t;
}

/** GLSL: sample a scanned layer relative to its own average, so palettes still control the hue. */
export const MATLIB = /* glsl */`
uniform mediump sampler2DArray uMatC; uniform mediump sampler2DArray uMatN; uniform vec3 uMatM[${KINDS}]; vec3 gNw; float gNk;
vec3 matC(vec2 uv,vec2 dx,vec2 dy,float L){ vec3 m=uMatM[int(L+.5)]; vec3 c=textureGrad(uMatC,vec3(uv,L),dx,dy).rgb; return clamp(c/max(m,vec3(.012)),0.,3.); }
vec3 matN(vec2 uv,vec2 dx,vec2 dy,float L){ vec3 n=textureGrad(uMatN,vec3(uv,L),dx,dy).xyz; return vec3(n.x*2.-1.,1.-n.y*2.,n.z); } // xy tangent normal, z roughness
`;
export const NORMAL_OUT = '#include <normal_fragment_maps>\n if(gNk>0.) normal=normalize(mix(normal,normalize((viewMatrix*vec4(gNw,0.)).xyz),gNk));';

/** Adds world-space scanned texture to any standard material. top: optional second layer for upward faces. */
export function textured(m, { layer, top = -1, scale = 0.25, normal = 1, topColor = null, tint = 1, detail = true, local = false, extra = '', key = '', many = false }) {
  if (!many) m.userData.tx = { layer, top, scale, tint, top3: topColor, plain: !extra && !local };
  const inst = '#ifdef USE_INSTANCING\n vTp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vTn=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));\n#else\n vTp=(modelMatrix*vec4(transformed,1.)).xyz; vTn=normalize(mat3(modelMatrix)*normal);\n#endif';
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, many ? {} : { uTopC: { value: new THREE.Color(topColor ?? 0xffffff) }, uTx: { value: new THREE.Vector4(layer, top, scale, tint) }, uTk: { value: new THREE.Vector2(normal, topColor !== null ? 1 : 0) } }); // values, not text: every surface then shares one compiled program
    if (many) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aTx,aTop; varying vec4 vTx,vTop;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vTx=aTx; vTop=aTop;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vTp; varying vec3 vTn;').replace('#include <project_vertex>', (local ? 'vTp=position; vTn=normal;' : inst) + '\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vTp; varying vec3 vTn; ${many ? 'varying vec4 vTx,vTop;\n#define uTopC vTop.rgb\n#define uTx vec4(floor(vTx.x+.5),floor(vTx.y+.5),vTx.zw)\n#define uTk vec2(1.,vTop.a)\n' : 'uniform vec3 uTopC; uniform vec4 uTx; uniform vec2 uTk;'} float gRg; ${MATLIB}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N=normalize(vTn), p=vTp*uTx.z, W=pow(abs(N),vec3(6.)); W/=W.x+W.y+W.z; float up=smoothstep(.55,.8,N.y); float L=uTx.x; gNk=${detail ? 'uTk.x' : '0.'}; gRg=.85; vec3 c=vec3(0.), nn=vec3(0.); float rr=0.;
        vec2 a=vec2(p.z,-p.y), b=p.xz, e=vec2(p.x,-p.y); vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b),ex=dFdx(e),ey=dFdy(e); float LT=mix(L,uTx.y,step(.5,up)*step(0.,uTx.y));
        ${detail ? `if(W.x>.02){ c+=matC(a,ax,ay,L)*W.x; vec3 t=matN(a,ax,ay,L); nn+=vec3(0.,-t.y,t.x)*W.x; rr+=t.z*W.x; }
        if(W.y>.02){ c+=matC(b,bx,by,LT)*W.y; vec3 t=matN(b,bx,by,LT); nn+=vec3(t.x,0.,t.y)*W.y; rr+=t.z*W.y; }
        if(W.z>.02){ c+=matC(e,ex,ey,L)*W.z; vec3 t=matN(e,ex,ey,L); nn+=vec3(t.x,-t.y,0.)*W.z; rr+=t.z*W.z; }`
        : 'if(W.y>W.x&&W.y>W.z) c=matC(b,bx,by,LT); else if(W.x>W.z) c=matC(a,ax,ay,L); else c=matC(e,ex,ey,L); rr=.8;'}
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,uTopC,up*uTk.y)*c,uTx.w); gNw=normalize(N+nn); gRg=rr; ${extra} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*(.45+.75*gRg),.04,1.);')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  const k = `tx${many ? 'many' : ''}${detail}|${local}|${extra}|${m.type}`; m.customProgramCacheKey = () => k; return m;
}
