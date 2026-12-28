import { wound, heal, smoulder } from './wounds.js';
import * as THREE from 'three';
import { CITY, WORLDS } from '../config.js';
import { rng, part, buildParts, disposeTree, clamp, smooth } from '../core/util.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundMaterial } from './ground.js';
import { pave, drop, KERB } from './pavement.js';
import { facadeMaterial, grassMaterial, skyMaterial, bakeSky, portalMaterial, weatherMaterial } from './shaders.js';
import { makeFog } from './atmosphere.js';
import { signAtlas, signMaterial, SIGNS } from './signs.js';
import { Terrain } from './terrain.js';
import { buildWild } from './wild.js';
import { meridianPlan, buildMeridian } from './maps/meridian.js';
import { neonPlan, buildNeon } from './maps/neon.js';
import { landMaterial } from './land.js';
import { Life, Mirror } from './life.js';
import { Clouds } from './clouds.js';
import { FarBake, far } from './sunshadow.js';
import { textured, MAT } from '../core/assets.js';
import { Hours, hourSky } from './hours.js';
import { Cars, signals } from './cars.js';
import { People, crowd } from './people.js';
import { mood } from './mood.js';
import { Street, props } from './street.js';
import { Grove, Woods, restPlants } from './plants.js';
import { Thin, View, cut } from './thin.js';
import { settle } from './settle.js';
import { Skylight, lampMap } from './skylight.js';
import { Scatter } from './scatter.js';
import { Breakables } from './breakables.js';
import { Breach } from './breach.js';
import { PLACES } from './places/index.js';

const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF;
const MAPS = { prime: { plan: meridianPlan, build: buildMeridian }, neon: { plan: neonPlan, build: buildNeon } };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
const UPV = new THREE.Vector3(0, 1, 0), BLOCK = { tower: 0, mid: 1, park: 2, plaza: 3 };

/** Colour of shadows and highlights per world, as film would show it: cool against warm. */
const GRADE = { prime: [[-0.014, 0, 0.018], [0.014, 0.005, -0.014]], neon: [[0, -0.008, 0.02], [0.012, 0.002, -0.004]], cinder: [[-0.012, 0.003, 0.016], [0.012, 0.002, -0.014]], cryon: [[-0.012, 0, 0.012], [0.014, 0.006, -0.01]], dune: [[-0.016, 0.003, 0.02], [0.01, 0.003, -0.012]], xanthe: [[-0.004, 0.002, 0.012], [0.01, 0.002, -0.004]] };
export class World {
  constructor(id, scene, physics, quality, photo) {
    this.photo = photo;
    this.id = id; this.def = WORLDS[id]; this.scene = scene; this.physics = physics; this.q = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.r = rng(this.def.seed); this.buildings = []; this.props = []; this.time = 0; this.detail = quality.tier.detail; far.fast = !this.detail; this.wind = { value: 0 }; mood.night.value = { neon: 0.7, cinder: 0.3 }[id] ?? 0; mood.lit.value = this.def.lit; mood.glow.value = this.def.glow; mood.day.value = this.def.day ?? 0.3; mood.wet.value = this.def.wet ?? 0; const [lo, hi] = GRADE[id]; mood.lo.value.set(...lo); mood.hi.value.set(...hi);
    this.wild = !!this.def.land; this.cars = []; this.flora = []; this.groves = []; this.land = new Terrain(this.wild ? { sand: 'dunes', alien: 'cosmic', ash: 'ash', ice: 'ice' }[this.def.land.type] : id === 'prime' ? 'bay' : 'city', this.def.seed); this.sunDir = new THREE.Vector3(...this.def.sunDir).normalize();
    this.breaks = new Breakables(this); this.claimed = new Uint8Array(N * N); const here = PLACES.filter((p) => p.worlds.includes(id)); for (const p of here) p.claim?.(this); if (this.wild) buildWild(this); else { this.layout(); MAPS[id]?.build(this); this.buildCity(); this.buildRoofs(); this.buildSigns(); this.buildGround(); this.buildFlora(); this.buildStreet(); this.buildCars(); }
    this.spots = []; this.places = here.map((p) => p.build(this)).filter(Boolean);
    if (this.detail) this.buildWoods(); this.buildGate(); this.buildGrass(); this.buildSky(); quality.begin?.(true); this.hours = new Hours(this); (this.farMap ??= new FarBake(this, this.wild ? 1000 : 720)).now(this.sunDir); if (this.detail) this.skylight = new Skylight(this, this.wild ? 1000 : 600); if (id !== 'prime') this.bakeReflections(); this.life = new Life(this); if (quality.tier.clouds && !quality.renderer.isWebGPURenderer) { this.clouds = new Clouds(this); if (this.life.sky) this.life.sky.visible = false; } this.hours.start(quality.hour); this.skylight?.now(); restPlants(new Set([...this.groves.map((g) => g.K), ...(this.woods?.used ?? [])]));
    if (!this.wild && props.ready) this.street = new Street(this); this.scatter = new Scatter(this); this.breach = new Breach(this);
    if (!this.wild && id !== 'cinder' && crowd.ready) this.people = new People(this, Math.round((this.detail ? 230 : 40) * (id === 'cryon' ? 0.5 : 1)));
    if (!quality.renderer.isWebGPURenderer) { if (!this.detail) settle(this); this.view_ = new View(); const own = new Set(this.groves.flatMap((g) => [...g.hi, ...g.lo, ...(g.far ?? [])])); this.thin = this.group.children.filter((o) => o.isInstancedMesh && !o.frustumCulled && !o.userData.moves && !o.userData.own && !own.has(o) && o.count > 24).map((o) => new Thin(o, this.detail ? 0 : o.material.isMeshBasicMaterial ? 0.0013 : 0.0036)); }
    quality.begin?.(); physics.step(); // builds the query structures before the first ray cast
  }

  layout() {
    const { r, def } = this; this.blocks = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = -HALF + (i + 0.5) * PITCH, cz = -HALF + (j + 0.5) * PITCH, d = Math.hypot(cx, cz) / HALF;
      const centre = (i === N / 2 || i === N / 2 - 1) && (j === N / 2 || j === N / 2 - 1);
      let t = d < 0.62 ? BLOCK.tower : BLOCK.mid;
      const k = r();
      if (centre) t = BLOCK.park; else if (k < 0.09) t = BLOCK.park; else if (k < 0.15 || r() > def.density) t = BLOCK.plaza;
      const own = centre ? 0 : this.claimed[j * N + i] ? BLOCK.plaza : MAPS[this.id]?.plan(i, j) ?? 0; this.blocks[j * N + i] = own || t;
      if (t === BLOCK.park || t === BLOCK.plaza) continue;
      this.skip = !!own; this.fillBlock(cx, cz, d, t); this.skip = false; // a block with its own design still uses up the same random numbers, so its neighbours stay put
    }
  }
  fillBlock(cx, cz, d, type) {
    const { r, def } = this, [h0, h1] = def.heights;
    const height = (f = 1) => h0 + (h1 - h0) * f * Math.pow(1 - clamp(d * 0.85), 1.4) * (0.35 + 0.65 * r()) + r() * 8;
    const k = r();
    if (type === BLOCK.tower && k < 0.4) { // one landmark tower on a podium
      const w = 30 + r() * 10, ph = 8 + r() * 6;
      this.add(cx, 0, cz, 56, ph, 56);
      this.stack(cx, ph, cz, w, height(1.15), w * (0.8 + r() * 0.2), r() < 0.25);
    } else if (k < 0.8) { // four around a courtyard
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        if (r() < 0.08) continue;
        const w = 21 + r() * 6, dp = 21 + r() * 6;
        this.stack(cx + sx * 16.5, 0, cz + sz * 16.5, w, height(0.8), dp, r() < 0.08);
      }
    } else { // two slabs with an alley
      const flip = r() < 0.5;
      for (const s of [-1, 1]) this.stack(cx + (flip ? 0 : s * 17), 0, cz + (flip ? s * 17 : 0), flip ? 54 : 20, height(0.7), flip ? 20 : 54, false);
    }
  }
  stack(x, y, z, w, h, d, round) {
    const { r } = this, look = { style: Math.floor(r() * 3), seed: r(), color: this.def.walls[Math.floor(r() * this.def.walls.length)] }; if (this.def.brick && look.style === 0 && look.seed < 0.62) look.color = this.def.brick[Math.floor(look.seed * 97) % this.def.brick.length];
    if (round) { const s = Math.min(w, d); this.add(x, y, z, s, h, s, look, true); return; }
    const tiers = h > 60 ? 1 + Math.floor(r() * 3) : 1;
    let yy = y, left = h;
    for (let i = 0; i < tiers; i++) {
      const th = i === tiers - 1 ? left : left * (0.45 + r() * 0.2);
      this.add(x, yy, z, w, th, d, look); yy += th; left -= th; w *= 0.78; d *= 0.78;
    }
    // rooftop plant room
    if (w > 9 && r() < 0.75) this.add(x + (r() - 0.5) * w * 0.4, yy, z + (r() - 0.5) * d * 0.4, 3 + r() * 4, 2.2 + r() * 2, 3 + r() * 4, { style: 1, color: 0x6b6b6b, plain: true });
  }
  add(x, y, z, sx, sy, sz, look = {}, round = false) {
    const { r } = this;
    const b = { x, y, z, sx, sy, sz, round, seed: look.seed ?? r(), style: look.style ?? 1, trim: look.plain ? 0 : r(), color: look.color ?? this.def.walls[Math.floor(r() * this.def.walls.length)] }; if (this.skip) return; this.buildings.push(b);
    if (round) this.physics.cylinder(x, y + sy / 2, z, sy / 2, sx / 2); else this.physics.box(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2);
  }
  instanced(geo, mat, count, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = count;
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
  }
  buildCity() {
    for (const round of [false, true]) {
      const list = this.buildings.filter((b) => !b.ghost && b.round === round); if (!list.length) continue;
      const geo = round ? new THREE.CylinderGeometry(0.5, 0.5, 1, 28) : new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
      const size = new Float32Array(list.length * 3), data = new Float32Array(list.length * 3);
      const mesh = this.instanced(geo, facadeMaterial(this.def, round, this.detail), list.length); mesh.userData.walls = true; if (!this.detail) mesh.renderOrder = -0.5;
      list.forEach((b, i) => {
        mesh.setMatrixAt(i, M.compose(V.set(b.x, b.y, b.z), Q.identity(), S.set(b.sx, b.sy, b.sz))); mesh.setColorAt(i, C.set(b.color));
        size.set([b.sx, b.sy, b.sz], i * 3); data.set([b.seed, b.style + 0.5, b.trim], i * 3);
      });
      // Depth first: hidden walls are then rejected before their expensive shader runs. Low paints them from front to back instead (see Thin).
      if (this.detail || this.q.renderer.isWebGPURenderer) { const pre = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), list.length); pre.instanceMatrix = mesh.instanceMatrix; pre.frustumCulled = false; pre.renderOrder = -20; this.group.add(pre); mesh.userData.twin = pre; pre.userData.own = true; }
      geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 3)); geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 3));
    }
  }
  buildGround() {
    const px = new Uint8Array(N * N * 4); this.blocks.forEach((b, i) => { px[i * 4] = b; px[i * 4 + 3] = 255; });
    const tex = this.tex = new THREE.DataTexture(px, N, N); tex.needsUpdate = true;
    this.mirror = (this.def.wet || this.id === 'prime') && this.q.tier.mirror ? new Mirror() : null; const mat = groundMaterial(this.def, tex, this.shadeMap(), CITY, this.detail, this.mirror); this.land.build(mat, this.group, false, this.detail); this.land.beyond(mat, this.group, this.detail); this.physics.terrain(this.land); for (const m of pave(this.physics, (i) => this.id === 'prime' && i === 8, this.decks).meshes(mat)) { m.geometry.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 2), 2)); this.group.add(m); this.land.chunks.push(m); } // drawn after buildings, so covered ground is skipped
    const over = this.span; if (over) this.span = (x, z) => { const y = over(x, z); return y === 0 ? -drop(x, z) : y; };
  }
  finishLand(paint) { this.landMat = landMaterial(this.def, this.detail, paint); this.land.build(this.landMat, this.group, true, this.detail); this.land.beyond(this.landMat, this.group, this.detail); this.physics.terrain(this.land); }
  /** Blurred building footprints: cheap contact shade that works on every graphics tier. */
  shadeMap() {
    const n = 1024, span = 2 * (HALF + ROAD), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), k = n / span;
    g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.fillStyle = '#000';
    for (const [blur, a] of [[7, 0.4], [2.2, 0.55]]) { g.filter = `blur(${blur}px)`; g.globalAlpha = a; for (const b of this.buildings) if (b.y === 0) g.fillRect((b.x - b.sx / 2 + span / 2) * k, (b.z - b.sz / 2 + span / 2) * k, b.sx * k, b.sz * k); }
    const t = this.shade = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t;
  }
  buildRoofs() { // parapets, plant, tanks and masts
    const { r } = this, wall = [], plant = [], tank = [], mast = [];
    for (const b of this.buildings) {
      const top = b.y + b.sy, plain = b.trim === 0; if (plain) continue;
      const above = this.buildings.find((o) => o !== b && Math.abs(o.y - top) < 0.01 && Math.abs(o.x - b.x) < b.sx / 2 && Math.abs(o.z - b.z) < b.sz / 2);
      if (!b.round) for (const [dx, dz, sx, sz] of [[0, 1, b.sx, 0.35], [0, -1, b.sx, 0.35], [1, 0, 0.35, b.sz], [-1, 0, 0.35, b.sz]]) wall.push([b.x + dx * (b.sx / 2 - 0.17), top, b.z + dz * (b.sz / 2 - 0.17), sx + 0.02, 0.85, sz + 0.02, b.color]);
      if (above && !(above.trim === 0)) continue; const w = b.sx * (b.round ? 0.5 : 0.8), d = b.sz * (b.round ? 0.5 : 0.8);
      for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) { const x = b.x + (r() - 0.5) * w, z = b.z + (r() - 0.5) * d; if (above && Math.abs(x - above.x) < above.sx / 2 + 1.5 && Math.abs(z - above.z) < above.sz / 2 + 1.5) continue; plant.push([x, top, z, 1.2 + r() * 0.8, 1 + r() * 0.6, 1.2 + r() * 1.2, r() < 0.5 ? 0 : Math.PI / 2]); }
      if (r() < 0.13 && b.sy < 70) tank.push([b.x + w * 0.3, top, b.z + d * 0.3]); if (b.sy > 38 && r() < 0.6) mast.push([b.x + w * 0.12, top + (above ? above.sy : 0), b.z + d * 0.1, 6 + r() * 12]);
    }
    const put = (geo, mat, list, f, shadow) => { const m = this.instanced(geo, mat, list.length, shadow); list.forEach((o, i) => f(m, o, i)); return m; }, std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...o });
    const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    put(cube, new THREE.MeshStandardMaterial({ roughness: 0.9 }), wall, (m, [x, y, z, sx, sy, sz, c], i) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(sx, sy, sz))); m.setColorAt(i, C.set(c).multiplyScalar(this.def.snow ? 1.15 : 0.82)); this.physics.box(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2); }, this.detail);
    const ac = !this.detail ? buildParts([part(new THREE.BoxGeometry(1, 0.95, 1), 0, [0, 0.47, 0])], [0x85898a]) : buildParts([part(new THREE.BoxGeometry(1, 0.9, 1), 0, [0, 0.5, 0]), part(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 10, 1), 1, [0, 0.97, 0]), part(new THREE.BoxGeometry(0.8, 0.55, 0.02), 1, [0, 0.5, 0.505]), part(new THREE.BoxGeometry(0.16, 0.16, 1.1), 0, [0.3, 0.12, 1])], [0x9a9d9c, 0x2e3233]);
    put(ac, std({ metalness: 0.3 }), plant, (m, [x, y, z, sx, sy, sz, a], i) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, a, 0)), S.set(sx, sy, sz))); this.physics.box(x, y + sy / 2, z, (a ? sz : sx) / 2, sy / 2, (a ? sx : sz) / 2); }, false);
    const wt = buildParts([part(new THREE.CylinderGeometry(1.5, 1.6, 2.8, 14), 0, [0, 3.2, 0]), part(new THREE.ConeGeometry(1.75, 1, 14), 1, [0, 5.1, 0]), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => part(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 5), 1, [a, 0.95, b]))], [0x7a5a42, 0x3a3532]);
    put(wt, std(), tank, (m, [x, y, z], i) => { m.setMatrixAt(i, M.makeTranslation(x, y, z)); this.physics.cylinder(x, y + 2.7, z, 2.7, 1.6); }, this.detail);
    const ma = buildParts([part(new THREE.CylinderGeometry(0.05, 0.16, 1, 5), 0, [0, 0.5, 0])], [0x8b9095]); put(ma, std({ metalness: 0.6 }), mast, (m, [x, y, z, h], i) => m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(1, h, 1))), false);
    const beacon = put(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.2) }), mast, (m, [x, y, z, h], i) => m.setMatrixAt(i, M.makeTranslation(x, y + h, z)), false); beacon.receiveShadow = false; this.beacon = beacon;
  }
  buildSigns() { // blade signs and billboards facing the streets
    const { r, def } = this; if (!def.signs) return; const list = [];
    for (const b of this.buildings) {
      if (b.ghost || b.y !== 0 || b.round || b.sy < 14) continue; const i = Math.floor((b.x + HALF) / PITCH), j = Math.floor((b.z + HALF) / PITCH), cx = -HALF + (i + 0.5) * PITCH, cz = -HALF + (j + 0.5) * PITCH;
      for (const [nx, nz] of [[Math.sign(b.x - cx) || 1, 0], [0, Math.sign(b.z - cz) || 1]]) {
        if (r() > def.signs * 0.62) continue; const w = nx ? b.sz : b.sx, k = Math.floor(r() * SIGNS), blade = r() < 0.5, h = blade ? 6 : 3.2 + r() * 2.2, sw = blade ? 1.5 : h * 2, y = 6.4 + h / 2 + r() * Math.max(0, Math.min(b.sy - h - 9, 14)), t = (r() - 0.5) * (w - sw - 3);
        const off = blade ? 1.05 : b.style === 2 ? 0.55 : 0.46,  x = b.x + nx * (b.sx / 2 + off) + (nx ? 0 : t), z = b.z + nz * (b.sz / 2 + off) + (nz ? 0 : t); list.push({ x, y, z, sw, h, k, blade, ry: Math.atan2(nx, nz) + (blade ? Math.PI / 2 : 0) });
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1), at = new Float32Array(list.length * 3), m = this.instanced(geo, signMaterial(this.atlas = signAtlas(), def), list.length, false);
    list.forEach((s, i) => { m.setMatrixAt(i, M.compose(V.set(s.x, s.y, s.z), Q.setFromEuler(E.set(0, s.ry, 0)), S.set(s.sw, s.h, 0.22))); at.set([s.k, s.blade ? 1 : 0, r()], i * 3); }); geo.setAttribute('iSign', new THREE.InstancedBufferAttribute(at, 3));
  }
  buildGrass() {
    const n = this.def.grass ? this.q.tier.grass : 0; if (!n) return; const { r } = this, range = n > 90000 ? 48 : n > 9000 ? 38 : n > 3000 ? 32 : 24, fine = n > 9000;
    // Close to the eye a tuft has bent blades of three triangles; the ones that reach further out (see B in the shader) have fewer and wider blades of one triangle.
    const tuft = (blades, wide, bent, count, near) => {
      const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let b = 0; b < blades; b++) { const a = b * 2.4, o = 0.055 * Math.sqrt(b) * (fine ? 1.25 : 1.6), ox = Math.cos(a) * o, oz = Math.sin(a) * o, wd = wide, t = a + 0.9 * b, dx = Math.cos(t) * wd, dz = Math.sin(t) * wd, le = 0.03 + (b % 4) * 0.02, lx = Math.sin(t) * le, lz = -Math.cos(t) * le, h = 0.62 + ((b * 5) % 7) * 0.06, i = pos.length / 3; pos.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz); if (bent) { pos.push(ox + dx * 0.6 + lx * 0.4, h * 0.55, oz + dz * 0.6 + lz * 0.4, ox - dx * 0.6 + lx * 0.4, h * 0.55, oz - dz * 0.6 + lz * 0.4, ox + lx, h, oz + lz); idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 3, i + 2, i + 4); } else { pos.push(ox + lx, h, oz + lz); idx.push(i, i + 1, i + 2); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); g.instanceCount = count; const at = new Float32Array(count * 4); for (let i = 0; i < count; i++) { at[i * 4] = r(); at[i * 4 + 1] = r(); at[i * 4 + 2] = r() * 6.283; let w = r(); while ((w * 57.3) % 1 < 0.45 !== near) w = r(); at[i * 4 + 3] = w; } g.setAttribute('iOff', new THREE.InstancedBufferAttribute(at, 4)); return g;
    };
    const mat = grassMaterial(this.def, this.tex ?? null, CITY, range, this.heights = this.land.texture()), k = Math.round(n * 0.45), make = (g) => { const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; return o; };
    this.grass = make(fine ? tuft(8, 0.0085, true, k, true) : tuft(5, 0.013, true, k, true)); this.grass.add(make(fine ? tuft(6, 0.0135, false, n - k, false) : tuft(4, 0.017, false, n - k, false))); this.group.add(this.grass);
  }
  /** Capture the finished city once, so glass, armour and puddles reflect real buildings. */
  bakeReflections() { const was = this.env; this.env = this.capture(); this.scene.environment = this.env.texture; was.dispose(); }
  /** Photograph of the surroundings for reflections, from the middle of town or from a given place. */
  get envSize() { return this.q.tier.env ?? (this.detail ? 256 : 128); }
  capture(at) {
    const R = this.q.renderer, pm = new THREE.PMREMGenerator(R), w = this.weather, U = this.sky.material.uniforms, sun = U.sunD.value, keep = sun.clone();
    this.group.updateMatrixWorld(true); if (w) w.visible = false; if (this.grass) this.grass.visible = false; if (U.mA) U.sunC.value.set(0); else sun.set(0, -1, 0); this.sun.position.copy(this.sunDir).multiplyScalar(330); this.sky.position.set(0, 0, 0);
    const env = pm.fromScene(this.scene, 0, 0.5, 7000, { size: this.envSize, position: at ?? (this.wild ? new THREE.Vector3(0, this.land.at(0, 70) + 14, 70) : new THREE.Vector3(43, 9, 129)) }); pm.dispose(); sun.copy(keep); if (w) w.visible = true; if (this.grass) this.grass.visible = true; return env;
  }
  /** Random open spots in parks and outside the city. */
  buildFlora() {
    const { r, def } = this, spots = [];
    const tryAdd = (x, z, s) => { if (Math.hypot(x, z) > 26 && Math.min(Math.abs(x), Math.abs(z)) > 4) spots.push([x, z, s]); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t = this.blocks[j * N + i]; if (t !== BLOCK.park) continue;
      const cx = -HALF + (i + 0.5) * PITCH, cz = -HALF + (j + 0.5) * PITCH;
      for (let k = 0; k < 15; k++) tryAdd(cx + (r() - 0.5) * 58, cz + (r() - 0.5) * 58, 0.75 + r() * 0.7);
    }
    for (let k = 0; k < 420; k++) {
      const a = r() * 6.283, d = HALF + 20 + r() * 330, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d * 1.15;
      const s = 0.8 + r() * 1.1; if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 18 && this.land.at(x, z) > -0.5 && !this.buildings.some((b) => b.ghost && Math.hypot(b.x - x, b.z - z) < b.sx * 0.72)) spots.push([x, z, s]);
    }
    const { kind, colors, trunk } = def.flora; let geo;
    if (def.streetTrees) for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const o of [0.22, 0.42, 0.58, 0.78]) for (const s of [-1, 1]) for (const ax of [0, 1]) {
      if (r() > def.streetTrees * 0.5) continue; const a = -HALF + i * PITCH + s * (ROAD / 2 - 2.6), b = -HALF + (j + o) * PITCH, x = ax ? a : b, z = ax ? b : a; if (Math.max(Math.abs(x), Math.abs(z)) > PITCH && this.land.at(x, z) > -3) spots.push([x, z, 0.8 + r() * 0.25, 1]);
    }
    if (kind === 'tree') { this.flora = spots; this.buildTrees(spots, colors, trunk); return; }
    if (kind === 'spire') geo = buildParts([part(new THREE.ConeGeometry(1.1, 6.5, 5), 1, [0, 3, 0], [0.08, 0, 0.1]), part(new THREE.ConeGeometry(0.8, 3.6, 5), 1, [1.1, 1.6, 0.4], [0, 1, -0.3]), part(new THREE.ConeGeometry(0.7, 2.8, 5), 1, [-0.8, 1.2, 0.7], [0.3, 0, 0.3])], [0, 0xffffff]);
    else geo = buildParts([part(new THREE.OctahedronGeometry(1), 1, [0, 2.4, 0], [0, 0, 0.1], [0.8, 3.2, 0.8]), part(new THREE.OctahedronGeometry(1), 1, [1, 1.2, 0.3], [0, 0.5, -0.5], [0.5, 1.9, 0.5]), part(new THREE.OctahedronGeometry(1), 1, [-0.9, 1, -0.4], [0.3, 0, 0.5], [0.5, 1.6, 0.5])], [0, 0xffffff]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: kind === 'crystal' ? 0.12 : 0.9, metalness: kind === 'crystal' ? 0.3 : 0 }); if (kind === 'spire') { mat.flatShading = false; textured(mat, { layer: MAT.rock, scale: 0.3, detail: this.detail }); }
    const mesh = this.instanced(geo, mat, spots.length);
    this.flora = spots;
    spots.forEach(([x, z, s], i) => {
      const y = this.land.at(x, z); mesh.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, r() * 6.28, 0)), S.set(s, s * (0.85 + r() * 0.4), s)));
      mesh.setColorAt(i, C.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(0.85 + r() * 0.3));
      this.physics.cylinder(x, y + 2 * s, z, 2 * s, 0.9 * s);
    });
  }
  /** Real trees from scans. In the neon city their leaves take the colours of that world. */
  buildTrees(spots, colors, trunk) {
    const odd = rng(41), kinds = { park: [], street: [], scrub: [] }, wild = this.id !== 'prime'; for (const [x, z, s, road] of spots) { const y = this.land.at(x, z) - 0.06, k = road ? 'street' : odd() < 0.42 ? 'park' : odd() < 0.62 ? 'street' : 'scrub', h = { park: 11, street: road ? 7.4 : 6.4, scrub: 2.1 }[k] * s; kinds[k].push([x, y, z, h, wild ? colors[Math.floor(odd() * colors.length)] : undefined]); if (k !== 'scrub') this.physics.cylinder(x, y + h * 0.22, z, h * 0.22, h * 0.03); }
    for (const [k, L] of Object.entries(kinds)) if (L.length) this.groves.push(new Grove(this, k, L, { dye: wild ? 0.85 : k === 'scrub' ? 0.5 : 0, tint: wild ? new THREE.Color(4.5, 4.5, 4.5) : 0x8fae4e, trunk: wild ? trunk : 0xffffff, time: this.wind, near: k === 'scrub' ? 0.6 : 1 }));
  }
  /** Trees on the slopes around the map. The city's stand exactly where its ground is drawn as woodland. */
  buildWoods() {
    const L = this.land, vn = far.noise, ss = (a, b, x) => smooth((x - a) / (b - a)), many = this.q.tier.grass > 90000 ? 1.6 : 1, slope = (x, z) => 1 - L.normal(x, z, V).y, rough = (x, z) => vn(x * 0.021 + 40, z * 0.021 + 40) * 0.55 + vn(x * 0.083, z * 0.083) * 0.3 + vn(x * 0.31, z * 0.31) * 0.15;
    if (this.id === 'prime') { const top = this.def.ground.snow; this.woods = new Woods(this, 3000 * many, [640, 1420], (x, z) => { const h = L.raw(x, z); if (h < 8) return 0; const n = rough(x, z); return ss(14, 34, h + n * 22) * ss(top * 0.86, top * 0.6, h + n * 40) * ss(0.3, 0.2, slope(x, z)) * ss(0.34, 0.5, vn(x * 0.0062 + 2, z * 0.0062 + 2) * 0.6 + n * 0.4 + L.trace(x, z, 'hollow') * 0.25 + L.trace(x, z, 'flow') * 0.12); }, [['fir', 0.5, 19], ['fir2', 0.3, 15], ['park', 0.2, 12]], { tint: 0x6f8a3c, dye: 0.35, time: this.wind }); }
    if (this.id === 'cryon') this.woods = new Woods(this, 2200 * many, [560, 1400], (x, z) => { const h = L.raw(x, z); if (h < 9) return 0; const n = rough(x, z); return ss(210, 130, h + n * 50) * ss(0.24, 0.13, slope(x, z)) * ss(0.46, 0.6, vn(x * 0.0058 + 11, z * 0.0058 + 11) * 0.65 + n * 0.35); }, [['fir', 0.6, 18], ['fir2', 0.4, 14]], { snow: 0.9, time: this.wind });
  }
  showTrees(camera) { const e = camera.matrixWorld.elements; mood.sun.value.copy(this.sun.position).sub(this.sun.target.position).normalize(); if (!this.view_) { for (const g of this.groves) g.show(e[12], e[14]); return; } const look = this.view_.aim(camera, this.q.tier.shadow ? this.shadowR + 45 : 0); if (look && !this.detail) for (const k of this.kits ?? []) if (k.cut) cut(k.cut, this.view_); for (const g of this.groves) g.show(e[12], e[14], this.view_); for (const t of this.thin) t.update(this.view_); for (const l of this.levels ?? []) l.update(this.view_); }
  buildStreet() { // lamps
    const list = [], { def } = this; far.uDarkX.value.setScalar(1e5); far.uDarkZ.value.setScalar(1e5);
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const o of [0.32, 0.68]) {
      const a = -HALF + i * PITCH, b = -HALF + (j + o) * PITCH, side = (i + j) % 2 ? 1 : -1, off = side * (ROAD / 2 - 2.8);
      for (const [x, z, ry] of [[a + off, b, side > 0 ? Math.PI : 0], [b, a + off, side > 0 ? Math.PI / 2 : -Math.PI / 2]])
        if (Math.max(Math.abs(x), Math.abs(z)) > PITCH) list.push([x, z, ry]);
    }
    this.bakeLamps(list); const pole = buildParts([part(new THREE.CylinderGeometry(0.07, 0.11, 6.4, 6), 0, [0, 3.2, 0]), part(new THREE.BoxGeometry(1.9, 0.09, 0.12), 0, [0.9, 6.4, 0])], [0x3b4046]);
    const head = new THREE.BoxGeometry(0.85, 0.1, 0.28); head.translate(1.6, 6.32, 0);
    const on = def.lit > 0.08, pm = this.instanced(pole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 }), list.length, false);
    const hm = this.lampHeads = this.instanced(head, new THREE.MeshBasicMaterial({ color: C.set(def.litColors[0]).clone().multiplyScalar(on ? 3 : 0.75) }), list.length, false);
    hm.setColorAt(0, C.set(0xffffff)); list.forEach(([x, z, ry], i) => {
      const home = new THREE.Matrix4().compose(V.set(x, 0, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(1, 1, 1)); pm.setMatrixAt(i, home); hm.setMatrixAt(i, home);
      this.physics.post(x, 3.2, z, 3.2, 0.12); this.breaks.add({ x, y: 0, z, ry, hx: 0.12, hh: 3.2, hz: 0.12, mass: 130, need: 3.4, kind: 'lamp', move: (m) => { this.lampOut(x + Math.cos(ry) * 1.6, z - Math.sin(ry) * 1.6, !!m, i); pm.setMatrixAt(i, m ?? home); hm.setMatrixAt(i, m ?? home); hm.setColorAt(i, C.setScalar(m ? 0.02 : 1)); pm.instanceMatrix.needsUpdate = hm.instanceMatrix.needsUpdate = hm.instanceColor.needsUpdate = true; } });
    });
  }
  /** A lamp fell over (or stands again): its light goes out. The last four are remembered. */
  lampOut(x, z, off, id) { const l = (this.outs ??= []), k = l.findIndex((o) => o.id === id), U = far.uLamp.value; if (off === k >= 0) return; if (off) { l.push({ id, x, z }); if (l.length > 4) l.shift(); } else l.splice(k, 1); this.out = l.length > 0; for (let i = 0; i < 4; i++) { far.uDarkX.value.setComponent(i, l[i]?.x ?? 1e5); far.uDarkZ.value.setComponent(i, l[i]?.z ?? 1e5); } if (U.w > 0) U.w = this.out ? 2 : 1; }
  /** Where lamp light falls, and what comes out of the shop windows. */
  bakeLamps(list) {
    const { def } = this, L = list.map(([x, z, ry]) => [x + Math.cos(ry) * 1.6, 6.3, z - Math.sin(ry) * 1.6, 1, 27]), r = rng(def.seed + 91); for (const b of this.buildings) { if (b.ghost || b.y !== 0 || b.round || b.sy < 9) continue; const shop = (def.shops ?? 0) > 0.05 ? 1 : 0.35; for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = nx ? b.sz : b.sx, n = Math.round(w / 6.5); for (let i = 0; i < n; i++) { if (r() > 0.62 * shop + 0.1) continue; const t = ((i + 0.5) / n - 0.5) * w; L.push([b.x + nx * (b.sx / 2 - 0.2) + (nx ? 0 : t), 2.6, b.z + nz * (b.sz / 2 - 0.2) + (nz ? 0 : t), 0.1 + r() * 0.16, 11, nx, nz]); } } } lampMap(L);
  }
  buildCars() { const d = this.detail, dead = this.id === 'cinder' || this.id === 'cryon'; this.traffic = new Cars(this, dead ? (d ? 60 : 34) : d ? 120 : 44, dead ? 0 : d ? 92 : 24); this.cars = this.traffic.list; if (!dead) this.lights = signals(this, buildParts, part); }
  buildGate() { // the multiverse gate in the central park
    const g = this.gate = new THREE.Group(); g.position.set(0, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.4, metalness: 0.7 }); textured(mat, { layer: MAT.metal, scale: 0.3, tint: 0.5, detail: this.detail });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.42, 10, 56), mat); ring.position.y = 6.1; ring.castShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 11, 0.4, 48), mat); base.position.y = 0.2; base.receiveShadow = true; this.gateBase = base;
    this.gateFx = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 10.6), portalMaterial(this.def.portal)); this.gateFx.position.y = 6.1;
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 5, 1.6), mat); p.position.set(s * 5.3, 2.5, 0); p.castShadow = true; g.add(p); this.physics.box(s * 5.3, 2.5, 0, 0.65, 2.5, 0.8); }
    g.add(ring, base, this.gateFx); this.group.add(g);
    this.physics.dais(9, 11.6, 0.4);
  }
  buildSky() {
    const { def, scene } = this, low = this.q.name === 'low'; this.pano = def.sky.nebula ? bakeSky(def, this.q.renderer, low) : null; far.uAmb.value.set(def.fog[0]).multiplyScalar(def.env * 1.5);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.id === 'prime' ? hourSky(this.photo, low) : skyMaterial(def, low, this.photo, this.pano?.texture)); this.sky.frustumCulled = false; this.sky.renderOrder = 50; // last: only visible sky pixels are shaded
    this.group.add(this.sky);
    // Reflections come from the same sky, baked once.
    const pm = new THREE.PMREMGenerator(this.q.renderer), tmp = new THREE.Scene(), s2 = new THREE.Mesh(this.sky.geometry, skyMaterial(def, true, this.photo?.day ?? this.photo));
    s2.material.uniforms.sunD.value.set(0, -1, 0); tmp.add(s2);
    const tm = this.q.renderer.toneMapping; this.q.renderer.toneMapping = THREE.NoToneMapping;
    this.env = pm.fromScene(tmp, 0, 0.1, 50, { size: this.envSize }); /* the size is part of every lit shader: another one here would mean compiling them all twice */ this.q.renderer.toneMapping = tm; pm.dispose(); s2.material.dispose();
    scene.environment = this.env.texture; scene.environmentIntensity = def.env;
    this.q.renderer.toneMappingExposure = def.exposure; scene.fog = makeFog(def.fog, this.q.tier.far, def.sunDir);
    this.hemi = new THREE.HemisphereLight(...def.hemi); this.group.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(def.sky.sun, def.sun);
    this.group.add(sun, sun.target); this.setShadow();
    if (def.particles) {
      const n2 = Math.floor(def.particles.count * 3 * this.q.tier.particles), a = new Float32Array(n2 * 3).map(() => Math.random());
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      this.weather = new THREE.Points(g, weatherMaterial(def.particles, 900)); this.weather.frustumCulled = false; this.group.add(this.weather);
    }
  }
  setShadow() {
    const s = this.sun, t = this.q.tier; s.castShadow = t.shadow > 0; s.shadow.map?.dispose(); s.shadow.map = null;
    if (!t.shadow) return;
    const R = this.shadowR = t.shadow > 1024 ? 72 : 55, c = s.shadow.camera;
    c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 700; c.updateProjectionMatrix();
    s.shadow.mapSize.set(t.shadow, t.shadow); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.12;
  }
  /** Run just before the main picture. */
  reflect(camera) { if (this.mirror) this.mirror.level = clamp(mood.wet.value * 2.2); this.mirror?.render(this.q.renderer, this.scene, camera, [...this.land.chunks, ...(this.land.ranges ?? []), ...(this.woods?.meshes ?? []), this.grass, this.weather, this.hours?.rain, this.traffic?.lit, ...(this.people?.sets.flat() ?? []), this.life?.tm && null, ...(this.life?.cards ?? []), ...(this.kit?.fine ?? []), ...this.places.flatMap((p) => p.hide ?? []), this.flora_, this.gateBase], this.time); }
  render(dt, camera, focus, player) {
    for (const p of this.places) p.render?.(dt, camera, player); this.life?.update(dt, this.time, player); this.hours.render(dt, camera); this.people?.render(dt, camera); this.breaks.render(); this.street?.render(camera); this.scatter.render(camera); mood.time.value = this.time; if (this.traffic) { this.lights?.(this.traffic.t); this.traffic.sync(false); this.traffic.show(camera); } this.showTrees(camera); this.skylight?.update(dt);
    this.time += dt; this.wind.value = this.time; if (this.beacon) this.beacon.visible = this.time % 1.6 < 0.9;
    const gu = this.grass?.material.userData.u; if (gu) { this.grass.visible = camera.position.y - this.land.at(camera.position.x, camera.position.z) < 32; gu.uTime.value = this.time; gu.uCam.value.copy(camera.position); }
    this.sky.position.copy(camera.position); this.sky.material.uniforms.time.value = this.time;
    this.gateFx.material.uniforms.time.value = this.time;
    if (this.weather) { const u = this.weather.material.uniforms; u.time.value = this.time; u.cam.value.copy(camera.position); }
    this.tick?.(this.time); if (this.landMat?.userData.time) this.landMat.userData.time.value = this.time; far.uFarF.value.set(focus.x, focus.y, focus.z, this.q.tier.shadow ? this.shadowR : -1);
    // Move the shadow window in whole texels so edges don't shimmer.
    const t = this.sun.target.position.copy(focus);
    if (this.sun.castShadow) {
      const texel = (this.shadowR * 2) / this.q.tier.shadow, d = this.sunDir;
      const right = V.set(d.z, 0, -d.x).normalize(), up = S.crossVectors(d, right);
      const a = t.dot(right), b = t.dot(up);
      t.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    }
    this.sun.position.copy(t).addScaledVector(this.sunDir, 330);
  }
  /** One game tick: traffic, people and weather. */
  step(dt, game) { const foes = game.enemies.list; this.live?.(dt, game); if (this.scarred !== true) { this.scarred = true; heal(); game.fx.debris.clear(); } smoulder(dt, game.fx, game.player.pos); this.base?.step(dt, game); for (const p of this.places) p.step?.(dt, game); this.breaks.step(dt, game); this.physics.solidNear(game.player.pos.x, game.player.pos.z); this.hours.step(dt); this.traffic?.step(dt, this.time, game.player, foes, game); this.people?.step(dt, game.player, foes); }
  /** People for a mission in a world that has no crowds. */
  crew() { if (!this.people && crowd.ready) this.people = new People(this, 0); }
  blast(p, radius, force) { this.heard?.(p, radius, force); this.game?.story?.strike(p, Math.min(radius, 6), Math.abs(force) * 20); this.traffic?.blast(p, radius, force); this.breaks.blast(p, radius, force); this.game?.fx.debris.push(p, radius, force * 0.8); if (force > 3) this.people?.alarm(p, radius * 3.2); if (force >= 6.5 && this.game) { this.scar(p, radius, force); if (force >= 8) this.crater(p, radius); } }
  /** Heavy blows on open ground break it up. */
  crater(p, radius) { const y = this.physics.height(p.x, p.z), R = clamp(radius * 0.62, 2.2, 7.5); if (Math.abs(p.y - y) > 1.8 || Math.abs((this.span?.(p.x, p.z) ?? y) - y) > 0.3 || y < (this.def.land?.sea ?? -4)) return; if (!this.breach.crater(p.x, p.z, R, !this.wild)) return; const fx = this.game.fx; V.set(p.x, y + 0.5, p.z); fx.crack(V, R * 1.5); fx.debris.burst(V, UPV, Math.ceil(R * 3 * fx.scale), 6 + R, 0.1 + R * 0.02, 'stone', this.breach.tint ?? 0x8a7f70, 1); }
  /** A blast against a wall: broken windows, soot, and pieces of the building coming down. */
  scar(p, radius, force) { const G = this.game, h = wound(this, p, radius * 0.75, Math.min(12, force)); if (!h) return; const k = G.fx.scale; this.breach.tear(h); const big = Math.min(1.5, h.r / 4); G.fx.debris.burst(h.p, h.n, Math.ceil(16 * k * big), 7, 0.3 + 0.3 * big, 'stone', h.b.color); G.fx.debris.burst(h.p, h.n, Math.ceil(10 * k), 10, 0.22, 'glass'); G.fx.debris.burst(h.p, h.n, Math.ceil(4 * k * big), 6, 0.45, 'metal'); G.fx.fall(h.p, h.n, h.r); if (big > 0.8) G.sound.play('stone', G.near(h.p, 150), h.p); G.sound.play('glass', G.near(h.p, 170), h.p); }
  /** Nearest street crossing to a point. */
  crossing(x, z) {
    if (this.wild) return { x: x + (Math.random() - 0.5) * 14, z: z + (Math.random() - 0.5) * 14 };
    const f = (v) => clamp(Math.round((v + HALF) / PITCH), 0, N) * PITCH - HALF; return { x: f(x), z: f(z) };
  }
  /** Open crossing within [min,max] metres of p. */
  spawnPoint(p, min, max) {
    if (this.wild) for (let i = 0; i < 80; i++) { // open, fairly level ground
      const a = Math.random() * 6.283, d = min + Math.random() * (max - min), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.hypot(x, z) > CITY.LIMIT - 30 || Math.hypot(x, z) < 25) continue;
      const y = this.land.at(x, z); if (this.land.normal(x, z, V).y < 0.9 || y < (this.def.land.sea ?? -4) + 0.2) continue; if (Math.abs(this.physics.cast({ x, y: y + 24, z }, { x: 0, y: -1, z: 0 }, 30) - 24) < 0.6) return { x, z };
    }
    if (this.wild) return { x: p.x * 0.8, z: p.z * 0.8 + 40 };
    const c = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = -HALF + i * PITCH, z = -HALF + j * PITCH, d = Math.hypot(x - p.x, z - p.z);
      if (d >= min && d <= max && Math.hypot(x, z) > 20) c.push({ x, z });
    }
    return c.length ? c[Math.floor(Math.random() * c.length)] : this.crossing(p.x * 0.7, p.z * 0.7 + 90);
  }
  drawMap() {
    const c = document.createElement('canvas'), k = 0.5, half = CITY.LIMIT, g = c.getContext('2d'); c.width = c.height = half * 2 * k;
    const hex = (h) => '#' + C.set(h).getHexString();
    if (this.wild) { // shaded relief
      const n = 200, im = new ImageData(n, n), A = new THREE.Color(this.def.land.b), B = new THREE.Color(this.def.land.a), L = this.land; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n) * 1600 - 800, z = (j / n) * 1600 - 800, h = L.at(x, z), l = clamp(0.62 + (h - L.at(x + 6, z + 6)) * 0.06, 0.25, 1.2); C.copy(A).lerp(B, clamp(h / 30 + 0.3)).multiplyScalar(l * 0.7); if (h < (this.def.land.sea ?? -4)) C.set(this.def.land.water ?? this.def.land.glow ?? 0).multiplyScalar(0.35); C.convertLinearToSRGB(); im.data.set([C.r * 255, C.g * 255, C.b * 255, 255], (j * n + i) * 4); }
      const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d').putImageData(im, 0, 0); g.drawImage(t, 0, 0, c.width, c.height); g.translate(half * k, half * k); g.scale(k, k); g.fillStyle = '#e9dcc0'; g.globalAlpha = 0.55; for (const b of this.buildings) g.fillRect(b.x - b.sx / 2, b.z - b.sz / 2, b.sx, b.sz); return { canvas: c, k, half };
    }
    g.fillStyle = '#0d1418'; g.fillRect(0, 0, c.width, c.height); g.translate(half * k, half * k); g.scale(k, k);
    g.fillStyle = '#1a252b'; g.fillRect(-HALF, -HALF, HALF * 2, HALF * 2);
    g.fillStyle = '#2b6480'; for (const [x, z, a, b] of this.water ?? []) g.fillRect(x, z, a, b);
    g.fillStyle = '#33424a'; for (let i = 0; i <= N; i++) { const a = -HALF + i * PITCH - ROAD / 2; g.fillRect(a, -HALF, ROAD, HALF * 2); g.fillRect(-HALF, a, HALF * 2, ROAD); }
    g.fillStyle = hex(this.def.flora.colors[0]); g.globalAlpha = 0.6;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (this.blocks[j * N + i] === BLOCK.park) g.fillRect(-HALF + i * PITCH + 11, -HALF + j * PITCH + 11, 64, 64);
    g.fillRect(-75, -75, 150, 150); g.globalAlpha = 1;
    for (const b of this.buildings) if (b.y === 0) { g.fillStyle = b.sy > 60 ? '#7d929d' : '#5b6d77'; g.fillRect(b.x - b.sx / 2, b.z - b.sz / 2, b.sx, b.sz); }
    return { canvas: c, k, half };
  }
  dispose() { for (const p of this.places) p.dispose?.(); this.skylight?.dispose(); this.clouds?.dispose(); this.base?.dispose(); this.scene.environment = null; this.env.dispose(); this.hours.dispose(); this.people?.dispose(); this.street?.dispose(); this.tex?.dispose(); this.shade?.dispose(); this.heights?.dispose(); this.mirror?.dispose(); this.farMap.dispose(); this.pano?.dispose(); this.pitch?.dispose(); this.atlas?.dispose(); this.sun.shadow.map?.dispose(); disposeTree(this.group); }
}
