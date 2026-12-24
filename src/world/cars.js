import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY } from '../config.js';
import { farPatch } from './sunshadow.js';
import { clamp, angDiff } from '../core/util.js';
import { mood } from './mood.js';
import { KERB } from './pavement.js';
const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const PAINT = 0, GLASS = 1, DARK = 2, CHROME = 3, HEAD = 4, TAIL = 5, SIGN = 6, TYRE = 7;
// Each station along the car, nose to tail: z, half width, sill, belt line, roof line, roof half width, cabin (1 = glass between belt and roof)
const SHAPES = {
  sedan: { at: [[2.3, 0.62, 0.36, 0.6, 0.64, 0.55, 0], [2.22, 0.8, 0.3, 0.64, 0.7, 0.7, 0], [1.95, 0.89, 0.24, 0.7, 0.77, 0.78, 0], [1.35, 0.92, 0.24, 0.78, 0.86, 0.8, 0], [0.98, 0.92, 0.24, 0.84, 0.92, 0.79, 0], [0.22, 0.92, 0.24, 0.88, 1.38, 0.6, 1], [0.12, 0.92, 0.24, 0.88, 1.41, 0.62, 2], [-0.42, 0.92, 0.24, 0.89, 1.45, 0.63, 1], [-0.5, 0.92, 0.24, 0.89, 1.45, 0.63, 2], [-1.08, 0.92, 0.24, 0.9, 1.38, 0.6, 1], [-1.2, 0.92, 0.24, 0.91, 1.34, 0.6, 2], [-1.78, 0.9, 0.26, 0.93, 1.0, 0.74, 1], [-2.12, 0.88, 0.3, 0.9, 0.98, 0.74, 0], [-2.28, 0.8, 0.38, 0.8, 0.86, 0.68, 0]], wheel: [1.4, -1.36, 0.33], hh: 0.72 },
  suv: { at: [[2.28, 0.7, 0.42, 0.72, 0.8, 0.62, 0], [2.2, 0.88, 0.36, 0.78, 0.9, 0.78, 0], [1.9, 0.95, 0.32, 0.86, 0.98, 0.84, 0], [1.1, 0.96, 0.32, 0.96, 1.07, 0.84, 0], [0.45, 0.96, 0.32, 1.02, 1.64, 0.68, 1], [0.33, 0.96, 0.32, 1.02, 1.68, 0.7, 2], [-0.4, 0.96, 0.32, 1.03, 1.72, 0.71, 1], [-0.5, 0.96, 0.32, 1.03, 1.72, 0.71, 2], [-1.3, 0.96, 0.32, 1.04, 1.7, 0.7, 1], [-1.42, 0.96, 0.32, 1.04, 1.69, 0.7, 2], [-2.02, 0.95, 0.34, 1.05, 1.62, 0.66, 1], [-2.2, 0.92, 0.38, 1.04, 1.2, 0.8, 1], [-2.28, 0.84, 0.46, 0.9, 0.98, 0.76, 0]], wheel: [1.42, -1.38, 0.38], hh: 0.86 },
  van: { at: [[2.62, 0.76, 0.42, 0.8, 0.9, 0.66, 0], [2.5, 0.94, 0.36, 0.9, 1.04, 0.84, 0], [2.1, 0.99, 0.34, 1.08, 1.24, 0.86, 0], [1.42, 1.0, 0.34, 1.16, 2.06, 0.8, 1], [1.28, 1.0, 0.34, 1.16, 2.12, 0.82, 2], [0.5, 1.0, 0.34, 1.16, 2.16, 0.83, 1], [0.38, 1.0, 0.34, 1.16, 2.16, 0.83, 2], [-2.5, 1.0, 0.34, 1.16, 2.14, 0.83, 2], [-2.62, 0.96, 0.4, 1.1, 2.04, 0.78, 2]], wheel: [1.72, -1.6, 0.37], hh: 1.08 },
  bus: { at: [[5.1, 1.1, 0.42, 1.0, 1.1, 1.0, 0], [5.02, 1.22, 0.34, 1.05, 2.86, 1.12, 1], [4.86, 1.25, 0.32, 1.05, 2.98, 1.16, 2], ...[3.6, 2.4, 1.2, 0, -1.2, -2.4, -3.6].flatMap((z) => [[z + 0.06, 1.25, 0.32, 1.05, 3.02, 1.16, 1], [z - 0.06, 1.25, 0.32, 1.05, 3.02, 1.16, 2]]), [-4.7, 1.25, 0.32, 1.05, 3.02, 1.16, 1], [-4.94, 1.22, 0.36, 1.05, 2.94, 1.12, 2], [-5.05, 1.12, 0.44, 1.05, 2.8, 1.02, 2]], wheel: [3.2, -2.9, 0.48], hh: 1.5 },
};
SHAPES.taxi = { ...SHAPES.sedan, taxi: true };
const KINDS = ['sedan', 'suv', 'taxi', 'van', 'bus'], WEIGHT = { neon: [5, 4, 4, 2, 1], prime: [6, 5, 3, 2, 1] }, COLORS = [0x9c1c1e, 0x274a80, 0xc3c6c9, 0x2a2d31, 0x7a7f85, 0xe2e2de, 0x3c5a48, 0x9a9ea3, 0x1c1f24, 0x6a4c36, 0x35678a];
const LONG = { sedan: 2.3, suv: 2.3, taxi: 2.3, van: 2.65, bus: 5.1 };

/** Lofted body: one skin over all stations, split into paint and glass, with real wheels and lamps. */
function shape(s, lo) {
  const tri = [[], [], []], ring = ([z, w, y0, belt, roof, rw, cab]) => [[w * 0.84, y0], [w * 0.985, y0 + 0.1], [w, (y0 + belt) * 0.52], [w * 0.985, belt - 0.05], [w * 0.955, belt], [rw + (cab ? 0 : 0.04), roof - (cab ? 0.05 : 0.012)], [rw * 0.93, roof], [0, roof + (cab ? 0.035 : 0.02)]].map(([x, y]) => [x, y, z]);
  const quad = (k, a, b, c, d) => { tri[k].push(...a, ...b, ...c, ...a, ...c, ...d); }, R = s.at.map(ring), mir = ([x, y, z]) => [-x, y, z];
  for (let i = 0; i + 1 < R.length; i++) { const A = R[i], B = R[i + 1], ca = s.at[i][6], cb = s.at[i + 1][6], jump = Math.abs(s.at[i + 1][4] - s.at[i][4]) > 0.2; for (let j = 0; j < 7; j++) { let k = 0; if (j === 4 && (cb === 1 || (ca === 1 && jump))) k = 1; if (j >= 5 && jump) k = 1; if (j === 4 && ca === 1 && cb === 2) k = 2; if (j === 4 && ca === 0 && cb === 1) k = 1; quad(k, A[j], B[j], B[j + 1], A[j + 1]); quad(k, mir(A[j + 1]), mir(B[j + 1]), mir(B[j]), mir(A[j])); } }
  for (const [e, f] of [[R[0], 1], [R.at(-1), 0]]) for (let j = 0; j < 7; j++) { const k = s.at.length && f === 0 && s.at.at(-1)[6] === 2 && j === 4 ? 1 : 0, q = [e[j], e[j + 1], mir(e[j + 1]), mir(e[j])]; if (f) quad(k, q[0], q[1], q[2], q[3]); else quad(k, q[3], q[2], q[1], q[0]); }
  const parts = [], add = (g, kind) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(kind), 1)); parts.push(g); };
  tri.forEach((t, k) => { if (!t.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); add(toCreasedNormals(g, 0.75), [PAINT, GLASS, DARK][k]); });
  const box = (kind, x, y, z, w, h, d, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); add(g, kind); }, F = s.at[2], T = s.at.at(-2), [zf, zr, r] = s.wheel, W = s.at[4][1], big = s === SHAPES.bus, nose = s.at[0], tail = s.at.at(-1);
  for (const z of big ? [zf, zr, zr - 1.05] : [zf, zr]) for (const x of [-1, 1]) { if (lo) { for (const [q, w, kind] of [[r, 0.2, TYRE], [r * 0.62, 0.21, CHROME]]) { const g = new THREE.CylinderGeometry(q, q, w, 10); g.rotateZ(Math.PI / 2); g.translate(x * (W - 0.095), r, z); add(g, kind); } continue; } const put = (g, kind, dx) => { g.rotateZ(Math.PI / 2); g.translate(x * dx, r, z); add(g, kind); }; put(new THREE.CylinderGeometry(r + 0.055, r + 0.055, 0.02, 26), DARK, W - 0.018); { const q = new THREE.TorusGeometry(r + 0.06, 0.028, 5, 24, Math.PI * 1.12); q.rotateZ(-Math.PI * 0.06); q.rotateY(Math.PI / 2); q.translate(x * (W - 0.012), r, z); add(q, big ? DARK : PAINT); } put(new THREE.CylinderGeometry(r, r, 0.2, 26), TYRE, W - 0.095); put(new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.205, 20), DARK, W - 0.095); for (let k = 0; k < 5; k++) { const q = new THREE.BoxGeometry(0.02, r * 0.6, r * 0.17); q.translate(0, r * 0.33, 0); q.rotateX((k / 5) * 6.283); q.translate(x * (W + 0.004), r, z); add(q, CHROME); } put(new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.225, 10), CHROME, W - 0.095); { const q = new THREE.TorusGeometry(r * 0.63, 0.012, 5, 22); q.rotateY(Math.PI / 2); q.translate(x * (W + 0.005), r, z); add(q, CHROME); } }
  const ly = (F[3] + F[2]) * 0.62 + 0.06; for (const x of [-1, 1]) { box(HEAD, x * F[1] * 0.72, ly + (big ? 0.1 : 0.02), nose[0] - (big ? 0.02 : 0.065), 0.3, 0.11, 0.1, -0.2); box(TAIL, x * T[1] * 0.78, T[3] - 0.1, tail[0] + 0.035, 0.26, big ? 0.3 : 0.13, 0.1); box(DARK, x * (W + 0.09), s.at[4][3] + 0.1, s.at[4][0] - (big ? -0.05 : 0.1), 0.18, big ? 0.36 : 0.12, 0.1); }
  box(DARK, 0, ly - 0.02, nose[0] - 0.03, F[1] * 0.8, 0.13, 0.08); box(DARK, 0, nose[2] + 0.01, nose[0] - 0.08, nose[1] * 1.8, 0.1, 0.16); box(DARK, 0, tail[2] + 0.01, tail[0] + 0.08, tail[1] * 1.7, 0.1, 0.16); box(CHROME, 0, tail[2] + 0.26, tail[0] - 0.012, 0.46, 0.11, 0.03); box(CHROME, 0, nose[2] + 0.13, nose[0] + 0.018, 0.46, 0.1, 0.03); if (s.taxi) box(SIGN, 0, 1.55, -0.35, 0.5, 0.17, 0.2); if (big) { box(SIGN, 0, 2.78, 5.06, 1.5, 0.2, 0.06); box(DARK, 0, 3.12, -1, 1.7, 0.2, 2.4); }
  const g = mergeGeometries(parts); g.translate(0, -s.hh, 0); parts.forEach((p) => p.dispose()); return g; // origin at the middle of the body
}
/** A burnt-out shell: no glass, lamps or tyres, roof sagging, panels bent. Stands on y = 0. */
export function wreck(kind = 'sedan', seed = 1) {
  const g = shape(SHAPES[kind], false), p = g.attributes.position, k = g.attributes.aK, P = [], h = (x, y, z) => { const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed * 7.1) * 43758.5; return s - Math.floor(s) - 0.5; }, hh = SHAPES[kind].hh, roof = hh * 1.55;
  for (let i = 0; i < p.count; i += 3) { const K = Math.round(k.getX(i)); if (K !== PAINT && K !== DARK) continue; for (let j = 0; j < 3; j++) { let x = p.getX(i + j), y = p.getY(i + j) + hh, z = p.getZ(i + j); const q = [Math.round(x * 3), Math.round(y * 3), Math.round(z * 2)]; if (y > roof) y -= 0.1 + 0.16 * Math.abs(Math.cos(z * 1.3 + seed)) * (1 - Math.abs(x) * 0.6); x += h(...q) * 0.07; y += h(q[1], q[2], q[0]) * 0.055 + (z > 1.2 ? Math.sin(x * 3 + seed) * 0.05 : 0); z += h(q[2], q[0], q[1]) * 0.07; P.push(x, y - 0.13, z); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.dispose(); return toCreasedNormals(o, 0.6);
}
function paint(detail) {
  const m = detail ? new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });
  m.onBeforeCompile = (s) => { farPatch(s); s.uniforms.uNight = mood.night; s.uniforms.uWetK = mood.wet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aK; varying float vK; varying vec3 vL,vWn,vWq;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vK=aK; vL=position; vWn=mat3(modelMatrix)*mat3(instanceMatrix)*normal; vWq=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vK; varying vec3 vL,vWn,vWq; uniform float uNight,uWetK; float hc(float n){ return fract(sin(n*91.7)*4375.5); } float gCr,gCm; vec3 gCe;')
      .replace('#include <color_fragment>', `vec3 own=vec3(1.);\n#include <color_fragment>
      { float K=floor(vK+.5); gCr=.3; gCm=.18; gCe=vec3(0.); vec3 pc=diffuseColor.rgb; float burnt=1.-step(.0045,dot(pc,vec3(1.)));
        if(K<.5){ float seam=min(min(abs(vL.z-.86),abs(vL.z+.12)),abs(vL.z+1.02)); if(seam<.007&&vL.y<.16&&abs(vL.x)>.6) diffuseColor.rgb*=.18; float dirt=smoothstep(-.1,-.55,vL.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.12,.1),dirt*.35); gCr=.32+dirt*.4; }
        else if(K<1.5){ vec3 V=normalize(vWq-cameraPosition), N=normalize(vWn), R=reflect(V,N); float az=atan(R.x,R.z)*4.+floor(vWq.x*.02)*3., sky=smoothstep(-.03,.03,R.y-.12-.38*hc(floor(az))*step(R.y,.6)); float fr=.12+.88*pow(1.-abs(dot(V,N)),3.); diffuseColor.rgb=mix(vec3(.05,.055,.06),vec3(.62,.68,.72),fr*(.3+.7*sky)+.12*sky); gCr=.06; gCm=.92; }
        else if(K<2.5){ diffuseColor.rgb=vec3(.022); gCr=.78; gCm=0.; }
        else if(K<3.5){ diffuseColor.rgb=vec3(.55); gCr=.28; gCm=.95; }
        else if(K<4.5){ diffuseColor.rgb=vec3(.7); gCr=.12; gCe=vec3(1.,.93,.8)*(.25+uNight*5.)*(1.-burnt); }
        else if(K<5.5){ diffuseColor.rgb=vec3(.25,.01,.01); gCr=.2; gCe=vec3(1.,.04,.02)*(.12+uNight*1.7)*(1.-burnt); }
        else if(K>6.5){ diffuseColor.rgb=vec3(.018); gCr=.92; gCm=0.; }
        else { diffuseColor.rgb=vec3(.9,.8,.4); gCe=vec3(1.,.72,.2)*(.15+uNight*1.8)*(1.-burnt); }
        if(burnt>.5&&K<2.5){ diffuseColor.rgb=vec3(.018,.016,.015); gCr=.95; gCm=.1; } gCr=mix(gCr,gCr*.55,uWetK); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gCr;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gCm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gCe;'); };
  m.customProgramCacheKey = () => 'car' + detail; return m;
}
const heading = (axis, dir) => (axis ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI), LANE = 2.45;
/** Which way has green at a crossing. axis 1 runs along x. */
export const green = (t, axis) => { const k = t % 26; return axis ? k < 11 : k > 13 && k < 24; };

/** Parked and driving cars. All are real bodies: a driving one follows its lane until something throws it. */
export class Cars {
  constructor(world, parked, driving) {
    this.w = world; const { r } = world, detail = world.detail, mat = paint(detail), pick = WEIGHT[world.id] ?? WEIGHT.prime, total = pick.reduce((a, b) => a + b); this.list = []; this.t = r() * 20; this.k = 0; const n = parked + driving;
    this.mesh = Object.fromEntries(KINDS.map((k) => { const make = (lo) => { const m = new THREE.InstancedMesh(shape(SHAPES[k], lo), mat, n); m.count = 0; m.castShadow = detail; m.receiveShadow = true; m.frustumCulled = false; m.userData.moves = true; m.setColorAt(0, C.set(0xffffff)); world.group.add(m); return m; }; const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, n); m.count = 0; m.draws = [make(false), make(true)]; return [k, m]; })); // m keeps every car; its two draws show them in full or simple form
    const kind = (bus) => { let x = r() * total, i = 0; while ((x -= pick[i]) > 0) i++; return !bus && KINDS[i] === 'bus' ? 'sedan' : KINDS[i]; };
    const make = (k, x, z, yaw, drive) => { const s = SHAPES[k], m = this.mesh[k], i = m.count++, c = { kind: k, m, i, x, z, hh: s.hh, hl: LONG[k], drive, hp: 26, body: null, color: C.set(k === 'taxi' ? 0xd49a12 : k === 'bus' ? (r() < 0.5 ? 0x9c2a22 : 0x2d5a86) : COLORS[Math.floor(r() * COLORS.length)]).clone() }; c.body = world.physics.dynamicBox(x, s.hh + 0.02 - KERB, z, yaw, k === 'bus' ? 1.24 : 0.95, s.hh - 0.02, c.hl, k === 'bus' ? 4200 : 1000); if (drive) c.body.setBodyType(2, true); m.setColorAt(i, c.color); this.list.push(c); return c; };
    let guard = 0; while (this.list.length < parked && guard++ < 4000) {
      const line = -HALF + Math.floor(r() * (N + 1)) * PITCH, along = (r() - 0.5) * 2 * (HALF - 20), side = r() < 0.5 ? -1 : 1, k = (along + HALF) % PITCH; if (k < 21 || k > PITCH - 21) continue; const alongX = r() < 0.5, x = alongX ? along : line + side * 5.75, z = alongX ? line + side * 5.75 : along;
      if (Math.max(Math.abs(x), Math.abs(z)) < PITCH || this.list.some((c) => Math.hypot(c.x - x, c.z - z) < 6.6)) continue; make(kind(false), x, z, heading(alongX ? 1 : 0, alongX ? side : -side), null);
    }
    guard = 0; while (this.list.length < n && guard++ < 4000) { const d = this.route(r), [x, z] = this.at(d); if (this.list.some((c) => Math.hypot(c.x - x, c.z - z) < 12)) continue; make(kind(true), x, z, heading(d.axis, d.dir), d); }
    this.beams(world, driving); this.sync(true);
  }
  route(r = Math.random) { const axis = r() < 0.5 ? 1 : 0, dir = r() < 0.5 ? 1 : -1; let i; do i = Math.floor(r() * (N + 1)); while (i === N / 2); return { axis, dir, i, s: (r() - 0.5) * 2 * (HALF - 12), v: 0, top: 9.5 + r() * 5, turn: null, wait: 0, gap: 60 }; }
  /** Right-hand traffic: the lane sits to the right of the centre line. */
  at(d) { const line = -HALF + d.i * PITCH; return d.axis ? [d.s, line + d.dir * LANE] : [line - d.dir * LANE, d.s]; }
  beams(world, n) { // light thrown on the road at night
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); this.lit = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { k: mood.night }, vertexShader: 'varying vec2 u; void main(){ u=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k; void main(){ float w=.16+u.y*.75, a=exp(-pow(abs(u.x)/w,2.)*2.2)*pow(1.-u.y,1.6)*smoothstep(0.,.07,u.y); gl_FragColor=vec4(vec3(1.,.9,.72)*a*k*.34,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), Math.max(1, n)); this.lit.count = 0; this.lit.frustumCulled = false; this.lit.renderOrder = 3; this.lit.userData.moves = true; world.group.add(this.lit);
  }
  /** Leave the lane and become a loose object. */
  loose(c) { if (!c.drive) return; const d = c.drive; c.route = d; c.drive = null; c.away = 0; c.body.setBodyType(0, true); const a = heading(d.axis, d.dir); c.body.setLinvel({ x: Math.sin(a) * d.v, y: 0, z: Math.cos(a) * d.v }, true); }
  step(dt, time, player, foes, game) {
    this.t += dt; const P = player.pos, ground = player.altitude < 2.4; this.k = (this.k + 1) % 4;
    this.list.forEach((c, n) => {
      const d = c.drive; if (!d) { // wrecks far from the player quietly return to the road
        if (c.route && !c.held) { c.away += dt; if (c.away > 25 && Math.hypot(c.x - P.x, c.z - P.z) > 130) { const nd = this.route(); const [x, z] = this.at(nd); if (Math.hypot(x - P.x, z - P.z) > 130 && !this.list.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 14)) { c.drive = nd; c.route = null; c.hp = 26; c.fire = 0; c.boomed = false; c.body.setBodyType(2, true); c.m.setColorAt(c.i, c.color); c.m.instanceColor.needsUpdate = true; } } } return; }
      if ((n & 3) === this.k) { // look ahead: red light, another car, the player, a monster
        let gap = 60; const a = d.turn ? d.turn.yaw : heading(d.axis, d.dir), fx = Math.sin(a), fz = Math.cos(a), see = (x, z, pad) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); if (f > 0 && f < 30 && s < 1.6 + pad * 0.3) gap = Math.min(gap, f - c.hl - pad); };
        for (const o of this.list) if (o !== c && Math.abs(o.x - c.x) < 32 && Math.abs(o.z - c.z) < 32 && !(o.drive && o.drive.axis === d.axis && o.drive.dir !== d.dir && !o.drive.turn)) see(o.x, o.z, o.hl); if (ground) see(P.x, P.z, 1.2); for (const e of foes) if (!e.dead && !e.fly) see(e.pos.x, e.pos.z, e.radius + 3);
        if (!d.turn) { const next = d.dir > 0 ? Math.ceil((d.s + HALF) / PITCH) : Math.floor((d.s + HALF) / PITCH), cr = -HALF + next * PITCH, l = Math.abs(cr - d.s) - ROAD / 2 - 5; if (l > -1.5 && l < 30 && !green(this.t, d.axis)) gap = Math.min(gap, l - c.hl + 1.6); } d.gap = gap;
      }
      const want = d.gap < 3 ? 0 : Math.min(d.turn ? 6 : d.top, (d.gap - 2) * 0.75); d.v += clamp(want - d.v, -11 * dt, 3.4 * dt); d.wait = d.v < 0.3 ? d.wait + dt : 0; if (d.wait > 9 && d.gap < 4 && ground && Math.hypot(P.x - c.x, P.z - c.z) < 12) { d.wait = 4; game?.sound.play('horn', game.near(V.set(c.x, 1, c.z), 60), V.set(c.x, 1, c.z)); }
      let x, z, yaw; const T = d.turn; if (T) {
        T.k += (d.v * dt) / T.len; const k = Math.min(1, T.k), u = 1 - k; x = u * u * T.a[0] + 2 * u * k * T.b[0] + k * k * T.c[0]; z = u * u * T.a[1] + 2 * u * k * T.b[1] + k * k * T.c[1]; yaw = Math.atan2(u * (T.b[0] - T.a[0]) + k * (T.c[0] - T.b[0]), u * (T.b[1] - T.a[1]) + k * (T.c[1] - T.b[1])); T.yaw = yaw; if (k >= 1) d.turn = null;
      } else {
        const was = d.s; d.s += d.dir * d.v * dt; const idx = Math.round((d.s + HALF) / PITCH), cr = -HALF + idx * PITCH, gate = cr - d.dir * 9; // nine metres before the crossing: straight on, or turn
        if ((was - gate) * d.dir < 0 && (d.s - gate) * d.dir >= 0 && idx >= 0 && idx <= N) {
          const out = d.dir > 0 ? idx >= N : idx <= 0, o = []; for (const nd of [1, -1]) { const e = nd > 0 ? idx : idx; const edge = nd > 0 ? d.i >= N : d.i <= 0; if (!edge && idx !== N / 2) o.push(nd); } if (o.length && (out || Math.random() < 0.3)) {
            const nd = o[Math.floor(Math.random() * o.length)], a = this.at(d), D = { axis: 1 - d.axis, dir: nd, i: idx, s: -HALF + d.i * PITCH + nd * 9 }, e = this.at(D), b = d.axis ? [e[0], a[1]] : [a[0], e[1]]; d.turn = { k: 0, a, b, c: e, yaw: heading(d.axis, d.dir), len: (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(e[0] - b[0], e[1] - b[1])) * 0.86 }; Object.assign(d, D);
          } else if (out) { d.dir *= -1; }
        }
        [x, z] = d.turn ? d.turn.a : this.at(d); yaw = heading(d.axis, d.dir); if (d.turn) yaw = d.turn.yaw;
      }
      c.x = x; c.z = z; c.yaw = yaw; V.set(x, c.hh + 0.02 - KERB, z); c.body.setNextKinematicTranslation(V); c.body.setNextKinematicRotation(Q.setFromAxisAngle(UP, yaw));
    });
    for (const c of this.list) if (c.thrown) { // a car the player threw: it goes off on the first thing it meets
      const F = c.thrown, L = c.body.linvel(), s = Math.hypot(L.x, L.y, L.z), t = c.body.translation(); F.t += dt; const hit = game.enemies.within(V.set(t.x, t.y, t.z), 1.9).filter((e) => !e.held); if (F.t > 6) { c.thrown = null; continue; } if (!hit.length && s > F.s * 0.72) { F.s = Math.max(s, F.s * 0.985); continue; } c.thrown = null; const at = V.clone();
      for (const e of hit) { game.abilities.hit(e, F.dmg, at, 'strike'); game.enemies.shove(e, V.set(L.x, 0, L.z).normalize(), 20); if (!e.dead && !e.boss) game.enemies.stun(e, 1.2); } if (hit.length) { game.goals.bump('carhit'); game.slow(0.12); } this.hurt(c, 99);
    }
    for (const c of this.list) if (c.fire > 0) { c.fire -= dt; if (game && Math.random() < 0.6 * game.fx.scale) { const p = c.body.translation(); V.set(p.x + (Math.random() - 0.5) * 1.4, p.y + 0.4, p.z + (Math.random() - 0.5) * 2.4); game.fx.fireAt(V, 1); } }
  }
  /** Shock wave: loose cars fly, driving cars are knocked off their lane, and too much of it sets them on fire. */
  blast(p, radius, force) {
    for (const c of this.list) {
      if (c.held) continue; const t = c.body.translation(), dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz); if (d > radius + (c.kind === 'bus' ? 3 : 0)) continue; const a = Math.max(0, 1 - d / (radius + 1)); if (c.drive) { if (Math.abs(force) * a < 0.7) continue; this.loose(c); }
      const mass = c.kind === 'bus' ? 2.6 : 1, k = a * force * 1000 * mass, l = Math.max(d, 0.5); c.body.applyImpulse({ x: (dx / l) * k, y: (0.45 + Math.max(0, dy / l)) * k, z: (dz / l) * k }, true); c.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * k * 1.4, y: (Math.random() - 0.5) * k, z: (Math.random() - 0.5) * k * 1.4 }, true);
      if (force > 2) this.hurt(c, force * a);
    }
  }
  hurt(c, n) { c.hp -= n; if (c.hp > 0 || c.boomed) return; c.boomed = true; c.fire = 14; c.m.setColorAt(c.i, C.setRGB(0.001, 0.001, 0.001)); c.m.instanceColor.needsUpdate = true; const g = this.w.game, p = V.copy(c.body.translation()).clone(); if (!g) return; setTimeout(() => { if (g.world !== this.w) return; g.fx.explode(p, 5.5, 0xff9a40); g.sound.play('boom', g.near(p, 190), p); this.blast(p, 9, 8); this.w.people?.alarm(p, 60); for (const e of g.enemies.within(p, 8)) g.enemies.damage(e, 140, e.center); g.player.shake = Math.max(g.player.shake, g.near(p, 45) * 0.8); }, 60); }
  /** Hands each car to its full or its simple model by distance. Called last, just before the picture is drawn. */
  show(camera) {
    const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], far2 = this.w.detail ? 4200 : 900; for (const m of Object.values(this.mesh)) {
      const [hi, lo] = m.draws, A = m.instanceMatrix.array, K = m.instanceColor?.array; let h = 0, l = 0; for (let i = 0; i < m.count; i++) { const o = i * 16, dx = A[o + 12] - x, dy = A[o + 13] - y, dz = A[o + 14] - z, near = dx * dx + dy * dy + dz * dz < far2, d = near ? hi : lo, n = near ? h++ : l++; const T = d.instanceMatrix.array, q = n * 16; for (let j = 0; j < 16; j++) T[q + j] = A[o + j]; const U = d.instanceColor.array; U[n * 3] = K[i * 3]; U[n * 3 + 1] = K[i * 3 + 1]; U[n * 3 + 2] = K[i * 3 + 2]; }
      hi.count = h; lo.count = l; for (const d of m.draws) { d.visible = d.count > 0; d.instanceMatrix.needsUpdate = d.instanceColor.needsUpdate = true; }
    }
  }
  sync(all) {
    const dirty = new Set(); let b = 0; for (const c of this.list) {
      if (c.held || (!c.drive && !all && c.body.isSleeping())) continue; const p = c.body.translation(), q = c.body.rotation(); c.x = p.x; c.z = p.z; dirty.add(c.m); c.m.setMatrixAt(c.i, M.compose(V.copy(p), Q.copy(q), S.set(1, 1, 1)));
      if (c.drive && mood.night.value > 0.05 && b < this.lit.instanceMatrix.count) this.lit.setMatrixAt(b++, M.compose(V.set(p.x + Math.sin(c.yaw) * c.hl, 0.06 - KERB, p.z + Math.cos(c.yaw) * c.hl), Q, S.set(7, 1, 15)));
    } for (const m of dirty) m.instanceMatrix.needsUpdate = true; this.lit.count = b; this.lit.visible = b > 0; if (b) this.lit.instanceMatrix.needsUpdate = true;
  }
}
/** Signals at every crossing. */
export function signals(world, buildParts, part) {
  const at = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = -HALF + i * PITCH, z = -HALF + j * PITCH; if (Math.max(Math.abs(x), Math.abs(z)) < PITCH - 1) continue; for (const [sx, sz, axis, ry] of [[1, 1, 1, -Math.PI / 2], [-1, -1, 1, Math.PI / 2], [-1, 1, 0, Math.PI], [1, -1, 0, 0]]) at.push([x + sx * (ROAD / 2 - 2.3), z + sz * (ROAD / 2 - 2.3), ry, axis]); }
  const pole = buildParts([part(new THREE.CylinderGeometry(0.07, 0.1, 5.6, 8), 0, [0, 2.8, 0]), part(new THREE.CylinderGeometry(0.045, 0.06, 3.6, 6).rotateZ(Math.PI / 2), 0, [-1.7, 5.4, 0]), part(new THREE.BoxGeometry(0.34, 0.98, 0.24), 1, [-3.3, 5.1, 0]), part(new THREE.BoxGeometry(0.3, 0.86, 0.22), 1, [0, 3.1, 0.14])], [0x50565c, 0x15171a]), lamp = buildParts([part(new THREE.SphereGeometry(0.105, 8, 2, 0, Math.PI, 0.35, 2.45).scale(1, 1, 0.5), 0, [-3.3, 0, 0.13]), part(new THREE.SphereGeometry(0.09, 8, 2, 0, Math.PI, 0.35, 2.45).scale(1, 1, 0.5), 0, [0, -1.99, 0.26])], [0xffffff]);
  const pm = world.instanced(pole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), at.length, false), lm = world.instanced(lamp, new THREE.MeshBasicMaterial({ color: 0xffffff }), at.length * 3, false); lm.receiveShadow = false;
  at.forEach(([x, z, ry], i) => { Q.setFromAxisAngle(UP, ry); pm.setMatrixAt(i, M.compose(V.set(x, 0, z), Q, S.set(1, 1, 1))); for (let k = 0; k < 3; k++) lm.setMatrixAt(i * 3 + k, M.compose(V.set(x, 5.4 - k * 0.3, z), Q, S)); world.physics.post(x, 2.8, z, 2.8, 0.12); });
  let was = ''; const show = (t) => { const g1 = green(t, 1), g0 = green(t, 0), y = !g1 && !g0, key = `${g1}${g0}`; if (key === was) return; was = key; at.forEach((a, i) => { const on = a[3] ? g1 : g0, amber = y && (t % 26 < 14 ? a[3] : !a[3]); for (let k = 0; k < 3; k++) { const l = k === 0 ? !on && !amber : k === 1 ? amber : on; C.set([0xff2412, 0xffa010, 0x18ff62][k]).multiplyScalar(l ? 3.2 : 0.05); lm.setColorAt(i * 3 + k, C); } }); lm.instanceColor.needsUpdate = true; }; show(0); return show;
}
