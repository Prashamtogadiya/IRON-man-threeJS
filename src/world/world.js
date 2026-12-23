import * as THREE from 'three';
import { CITY, WORLDS } from '../config.js';
import { rng, part, buildParts, disposeTree, clamp } from '../core/util.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { facadeMaterial, groundMaterial, grassMaterial, foliageMaterial, skyMaterial, bakeSky, portalMaterial, weatherMaterial } from './shaders.js';
import { makeFog } from './atmosphere.js';
import { signAtlas, signMaterial, SIGNS } from './signs.js';
import { Terrain } from './terrain.js';
import { buildWild } from './wild.js';
import { landMaterial } from './land.js';
import { Life, Mirror } from './life.js';
import { bakeFar, far } from './sunshadow.js';
import { textured, MAT } from '../core/assets.js';

const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
const BLOCK = { tower: 0, mid: 1, park: 2, plaza: 3 };

export class World {
  constructor(id, scene, physics, quality, photo) {
    this.photo = photo;
    this.id = id; this.def = WORLDS[id]; this.scene = scene; this.physics = physics; this.q = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.r = rng(this.def.seed); this.buildings = []; this.props = []; this.time = 0; this.detail = quality.tier.detail; far.fast = !this.detail; this.wind = { value: 0 };
    this.wild = !!this.def.land; this.cars = []; this.flora = []; this.land = new Terrain(this.wild ? (this.def.land.type === 'sand' ? 'dunes' : 'cosmic') : 'city', this.def.seed); this.sunDir = new THREE.Vector3(...this.def.sunDir).normalize();
    if (this.wild) buildWild(this); else { this.layout(); this.buildCity(); this.buildRoofs(); this.buildSigns(); this.buildGround(); this.buildFlora(); this.buildStreet(); this.buildCars(); }
    this.buildGate(); this.buildGrass(); this.buildSky(); this.farMap = bakeFar(this, this.wild ? 1000 : 720); this.bakeReflections(); this.life = new Life(this);
    physics.step(); // builds the query structures before the first ray cast
  }

  layout() {
    const { r, def } = this; this.blocks = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = -HALF + (i + 0.5) * PITCH, cz = -HALF + (j + 0.5) * PITCH, d = Math.hypot(cx, cz) / HALF;
      const centre = (i === N / 2 || i === N / 2 - 1) && (j === N / 2 || j === N / 2 - 1);
      let t = d < 0.62 ? BLOCK.tower : BLOCK.mid;
      const k = r();
      if (centre) t = BLOCK.park; else if (k < 0.09) t = BLOCK.park; else if (k < 0.15 || r() > def.density) t = BLOCK.plaza;
      this.blocks[j * N + i] = t;
      if (t === BLOCK.park || t === BLOCK.plaza) continue;
      this.fillBlock(cx, cz, d, t);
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
    const { r } = this, look = { style: Math.floor(r() * 3), color: this.def.walls[Math.floor(r() * this.def.walls.length)] };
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
    this.buildings.push({ x, y, z, sx, sy, sz, round, seed: r(), style: look.style ?? 1, trim: look.plain ? 0 : r(), color: look.color ?? this.def.walls[Math.floor(r() * this.def.walls.length)] });
    if (round) this.physics.cylinder(x, y + sy / 2, z, sy / 2, sx / 2); else this.physics.box(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2);
  }
  instanced(geo, mat, count, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = count;
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
  }
  buildCity() {
    for (const round of [false, true]) {
      const list = this.buildings.filter((b) => b.round === round); if (!list.length) continue;
      const geo = round ? new THREE.CylinderGeometry(0.5, 0.5, 1, 28) : new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
      const size = new Float32Array(list.length * 3), data = new Float32Array(list.length * 3);
      const mesh = this.instanced(geo, facadeMaterial(this.def, round, this.detail), list.length);
      list.forEach((b, i) => {
        mesh.setMatrixAt(i, M.compose(V.set(b.x, b.y, b.z), Q.identity(), S.set(b.sx, b.sy, b.sz))); mesh.setColorAt(i, C.set(b.color));
        size.set([b.sx, b.sy, b.sz], i * 3); data.set([b.seed, b.style + 0.5, b.trim], i * 3);
      });
      // Depth first: hidden walls are then rejected before their expensive shader runs.
      const pre = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), list.length); pre.instanceMatrix = mesh.instanceMatrix; pre.frustumCulled = false; pre.renderOrder = -20; this.group.add(pre);
      geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 3)); geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 3));
    }
  }
  buildGround() {
    const px = new Uint8Array(N * N * 4); this.blocks.forEach((b, i) => { px[i * 4] = b; px[i * 4 + 3] = 255; });
    const tex = this.tex = new THREE.DataTexture(px, N, N); tex.needsUpdate = true;
    this.mirror = this.def.wet && this.q.tier.mirror ? new Mirror() : null; this.land.build(groundMaterial(this.def, tex, this.shadeMap(), CITY, this.detail, this.mirror), this.group, false); this.physics.terrain(this.land); // drawn after buildings, so covered ground is skipped
  }
  finishLand() { this.landMat = landMaterial(this.def, this.detail); this.land.build(this.landMat, this.group, true); this.physics.terrain(this.land); }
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
      if (b.y !== 0 || b.round || b.sy < 14) continue; const i = Math.floor((b.x + HALF) / PITCH), j = Math.floor((b.z + HALF) / PITCH), cx = -HALF + (i + 0.5) * PITCH, cz = -HALF + (j + 0.5) * PITCH;
      for (const [nx, nz] of [[Math.sign(b.x - cx) || 1, 0], [0, Math.sign(b.z - cz) || 1]]) {
        if (r() > def.signs * 0.62) continue; const w = nx ? b.sz : b.sx, k = Math.floor(r() * SIGNS), blade = r() < 0.5, h = blade ? 6 : 3.2 + r() * 2.2, sw = blade ? 1.5 : h * 2, y = 6.4 + h / 2 + r() * Math.max(0, Math.min(b.sy - h - 9, 14)), t = (r() - 0.5) * (w - sw - 3);
        const off = blade ? 0.95 : 0.16, x = b.x + nx * (b.sx / 2 + off) + (nx ? 0 : t), z = b.z + nz * (b.sz / 2 + off) + (nz ? 0 : t); list.push({ x, y, z, sw, h, k, blade, ry: Math.atan2(nx, nz) + (blade ? Math.PI / 2 : 0) });
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1), at = new Float32Array(list.length * 3), m = this.instanced(geo, signMaterial(this.atlas = signAtlas(), def), list.length, false);
    list.forEach((s, i) => { m.setMatrixAt(i, M.compose(V.set(s.x, s.y, s.z), Q.setFromEuler(E.set(0, s.ry, 0)), S.set(s.sw, s.h, 0.22))); at.set([s.k, s.blade ? 1 : 0, r()], i * 3); }); geo.setAttribute('iSign', new THREE.InstancedBufferAttribute(at, 3));
  }
  buildGrass() {
    const n = this.def.grass ? this.q.tier.grass : 0; if (!n) return; const { r } = this, range = n > 9000 ? 46 : n > 3000 ? 34 : 24, g = new THREE.InstancedBufferGeometry(), pos = [];
    for (let b = 0; b < 5; b++) { const a = b * 2.4, ox = Math.cos(a) * 0.1 * b * 0.5, oz = Math.sin(a) * 0.1 * b * 0.5, dx = Math.cos(a) * 0.022, dz = Math.sin(a) * 0.022, lx = Math.sin(a) * 0.09, lz = Math.cos(a) * 0.09, h = 0.7 + (b % 3) * 0.15; const A = [ox - dx, 0, oz - dz], B = [ox + dx, 0, oz + dz], c = [ox - dx * 0.6 + lx * 0.4, h * 0.55, oz - dz * 0.6 + lz * 0.4], d = [ox + dx * 0.6 + lx * 0.4, h * 0.55, oz + dz * 0.6 + lz * 0.4], e = [ox + lx, h, oz + lz]; pos.push(...A, ...B, ...d, ...A, ...d, ...c, ...c, ...d, ...e); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.instanceCount = n; g.setAttribute('iOff', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 2 ? r() * 6.283 : r())), 4));
    const m = this.grass = new THREE.Mesh(g, grassMaterial(this.def, this.tex ?? null, CITY, range, this.heights = this.land.texture())); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
  }
  /** Capture the finished city once, so glass, armour and puddles reflect real buildings. */
  bakeReflections() {
    const R = this.q.renderer, pm = new THREE.PMREMGenerator(R), was = this.env, w = this.weather, sun = this.sky.material.uniforms.sunD.value, keep = sun.clone();
    this.group.updateMatrixWorld(true); if (w) w.visible = false; if (this.grass) this.grass.visible = false; sun.set(0, -1, 0); this.sun.position.copy(this.sunDir).multiplyScalar(330); this.sky.position.set(0, 0, 0);
    this.env = pm.fromScene(this.scene, 0, 0.5, 2400, { size: this.detail ? 256 : 128, position: this.wild ? new THREE.Vector3(0, this.land.at(0, 70) + 14, 70) : new THREE.Vector3(43, 9, 129) }); this.scene.environment = this.env.texture; was.dispose(); pm.dispose(); sun.copy(keep); if (w) w.visible = true; if (this.grass) this.grass.visible = true;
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
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 18) spots.push([x, z, 0.8 + r() * 1.1]);
    }
    const { kind, colors, trunk } = def.flora; let geo;
    if (def.streetTrees) for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const o of [0.22, 0.42, 0.58, 0.78]) for (const s of [-1, 1]) for (const ax of [0, 1]) {
      if (r() > def.streetTrees * 0.5) continue; const a = -HALF + i * PITCH + s * (ROAD / 2 - 2.6), b = -HALF + (j + o) * PITCH, x = ax ? a : b, z = ax ? b : a; if (Math.max(Math.abs(x), Math.abs(z)) > PITCH) spots.push([x, z, 0.72 + r() * 0.25]);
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
  buildTrees(spots, colors, trunk) {
    const { r } = this, limb = (x, z, a, b) => part(new THREE.CylinderGeometry(0.05, 0.11, 2.1, 4, 1, true), 0, [x, 2.95, z], [a, 0, b]);
    const wood = !this.detail ? buildParts([part(new THREE.CylinderGeometry(0.13, 0.3, 3.4, 5, 1, true), 0, [0, 1.7, 0])], [trunk]) : buildParts([part(new THREE.CylinderGeometry(0.13, 0.27, 3.1, 7, 1, true), 0, [0, 1.55, 0]), part(new THREE.CylinderGeometry(0.27, 0.42, 0.35, 7, 1, true), 0, [0, 0.17, 0]), limb(0.5, 0.1, 0.1, -0.6), limb(-0.45, 0.25, 0.35, 0.55), limb(0, -0.5, -0.6, 0.05)], [trunk]);
    const cards = [], n = this.detail ? 34 : 14, c = new THREE.Vector3(0, 4.3, 0), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) { // leaf cards on a lumpy shell, lit as if the crown were one round volume
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y); d.set(Math.cos(a) * q, y, Math.sin(a) * q); const rad = 1.15 + 0.4 * r(), sz = (this.detail ? 1.75 : 2.25) + r() * 0.5, g = new THREE.PlaneGeometry(sz, sz);
      g.applyMatrix4(M.compose(V.set(d.x * rad * 1.1, c.y + d.y * rad * 0.95, d.z * rad * 1.1), Q.setFromEuler(E.set(r() * 6.28, r() * 6.28, r() * 6.28)), S.set(1, 1, 1))); const p = g.attributes.position, nn = g.attributes.normal, cl = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) { d.fromBufferAttribute(p, k).sub(c); const l = d.length(), sh = clamp(0.32 + 0.3 * l / 1.6 + 0.22 * (d.y / 1.6 + 0.5), 0.25, 1); d.normalize(); d.y += 0.25; d.normalize(); nn.setXYZ(k, d.x, d.y, d.z); cl.fill(sh, k * 3, k * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); cards.push(g);
    }
    const crown = mergeGeometries(cards); cards.forEach((g) => g.dispose());
    const wm = this.instanced(wood, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), spots.length), lm = this.instanced(crown, foliageMaterial(this.wind), spots.length);
    spots.forEach(([x, z, s], i) => { const y = this.land.at(x, z); M.compose(V.set(x, y - 0.05, z), Q.setFromEuler(E.set(0, r() * 6.28, 0)), S.set(s, s * (0.85 + r() * 0.4), s)); wm.setMatrixAt(i, M); lm.setMatrixAt(i, M); lm.setColorAt(i, C.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(1.35 + r() * 0.5)); this.physics.cylinder(x, y + 2 * s, z, 2 * s, 0.3 * s); });
  }
  buildStreet() { // lamps
    const list = [], { def } = this;
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const o of [0.32, 0.68]) {
      const a = -HALF + i * PITCH, b = -HALF + (j + o) * PITCH, side = (i + j) % 2 ? 1 : -1, off = side * (ROAD / 2 - 2.8);
      for (const [x, z, ry] of [[a + off, b, side > 0 ? Math.PI : 0], [b, a + off, side > 0 ? Math.PI / 2 : -Math.PI / 2]])
        if (Math.max(Math.abs(x), Math.abs(z)) > PITCH) list.push([x, z, ry]);
    }
    const pole = buildParts([part(new THREE.CylinderGeometry(0.07, 0.11, 6.4, 6), 0, [0, 3.2, 0]), part(new THREE.BoxGeometry(1.9, 0.09, 0.12), 0, [0.9, 6.4, 0])], [0x3b4046]);
    const head = new THREE.BoxGeometry(0.85, 0.1, 0.28); head.translate(1.6, 6.32, 0);
    const on = def.lit > 0.08, pm = this.instanced(pole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 }), list.length, false);
    const hm = this.instanced(head, new THREE.MeshBasicMaterial({ color: C.set(def.litColors[0]).clone().multiplyScalar(on ? 3 : 0.75) }), list.length, false);
    list.forEach(([x, z, ry], i) => {
      M.compose(V.set(x, 0, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(1, 1, 1)); pm.setMatrixAt(i, M); hm.setMatrixAt(i, M);
      this.physics.cylinder(x, 3.2, z, 3.2, 0.12);
    });
  }
  buildCars() { // real rigid bodies: they sleep until something hits them
    const { r } = this, n = 44, paint = [0x8c2f2b, 0x27466e, 0xc9ccd0, 0x26282c, 0x77805f, 0xb88732, 0x4c5a63];
    const geo = buildParts([
      part(new THREE.BoxGeometry(1.85, 0.62, 4.4), 0, [0, -0.12, 0]), part(new THREE.BoxGeometry(1.8, 0.2, 4.2), 0, [0, 0.24, 0]),
      part(new THREE.CylinderGeometry(1.12, 1.42, 0.56, 4, 1).rotateY(Math.PI / 4), 1, [0, 0.6, -0.15], [0, 0, 0], [0.82, 1, 1.35]), part(new THREE.BoxGeometry(1.4, 0.05, 1.9), 0, [0, 0.9, -0.15]),
      ...[[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]].map(([x, z]) => part(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateZ(Math.PI / 2), 1, [x, -0.38, z])),
      ...[-0.65, 0.65].flatMap((x) => [part(new THREE.BoxGeometry(0.36, 0.14, 0.06), 2, [x, 0, 2.21]), part(new THREE.BoxGeometry(0.36, 0.12, 0.06), 3, [x, 0, -2.21])]),
    ], [0xffffff, 0x15181c, 0xfff6dc, 0xc02018]);
    this.carMesh = this.instanced(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 }), n); this.carMesh.userData.moves = true;
    this.cars = [];
    while (this.cars.length < n) {
      const line = -HALF + Math.floor(r() * (N + 1)) * PITCH, along = (r() - 0.5) * 2 * (HALF - 20), off = (r() < 0.5 ? -1 : 1) * 5.6;
      const k = ((along + HALF) % PITCH); if (k < 20 || k > PITCH - 20) continue; // keep crossings clear
      const alongX = r() < 0.5, x = alongX ? along : line + off, z = alongX ? line + off : along;
      if (Math.max(Math.abs(x), Math.abs(z)) < PITCH || this.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 6)) continue;
      const yaw = (alongX ? Math.PI / 2 : 0) + (r() < 0.5 ? Math.PI : 0);
      this.carMesh.setColorAt(this.cars.length, C.set(paint[Math.floor(r() * paint.length)]));
      this.cars.push({ x, z, body: this.physics.dynamicBox(x, 0.76, z, yaw, 0.93, 0.74, 2.2, 900) });
    }
    this.syncCars(true);
  }
  syncCars(all) {
    let dirty = false;
    this.cars.forEach((c, i) => {
      if (!all && c.body.isSleeping()) return;
      const p = c.body.translation(), q = c.body.rotation();
      c.x = p.x; c.z = p.z; dirty = true;
      this.carMesh.setMatrixAt(i, M.compose(V.copy(p), Q.copy(q), S.set(1, 1, 1)));
    });
    if (dirty) this.carMesh.instanceMatrix.needsUpdate = true;
  }
  /** Shock wave pushes loose cars. */
  blast(p, radius, force) {
    for (const c of this.cars) {
      const t = c.body.translation(), dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz);
      if (d > radius) continue;
      const k = (1 - d / radius) * force * 900, l = Math.max(d, 0.5);
      c.body.applyImpulse({ x: (dx / l) * k, y: (0.45 + Math.max(0, dy / l)) * k, z: (dz / l) * k }, true);
      c.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * k * 1.4, y: (Math.random() - 0.5) * k, z: (Math.random() - 0.5) * k * 1.4 }, true);
    }
  }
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
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMaterial(def, low, this.photo, this.pano?.texture)); this.sky.frustumCulled = false; this.sky.renderOrder = 50; // last: only visible sky pixels are shaded
    this.group.add(this.sky);
    // Reflections come from the same sky, baked once.
    const pm = new THREE.PMREMGenerator(this.q.renderer), tmp = new THREE.Scene(), s2 = new THREE.Mesh(this.sky.geometry, skyMaterial(def, true, this.photo));
    s2.material.uniforms.sunD.value.set(0, -1, 0); tmp.add(s2);
    const tm = this.q.renderer.toneMapping; this.q.renderer.toneMapping = THREE.NoToneMapping;
    this.env = pm.fromScene(tmp, 0, 0.1, 50); this.q.renderer.toneMapping = tm; pm.dispose(); s2.material.dispose();
    scene.environment = this.env.texture; scene.environmentIntensity = def.env;
    this.q.renderer.toneMappingExposure = def.exposure; scene.fog = makeFog(def.fog, this.q.tier.far, def.sunDir);
    this.hemi = new THREE.HemisphereLight(...def.hemi); this.group.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(def.sky.sun, def.sun);
    this.group.add(sun, sun.target); this.setShadow();
    if (def.particles) {
      const n2 = Math.floor(def.particles.count * this.q.tier.particles), a = new Float32Array(n2 * 3).map(() => Math.random());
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
  reflect(camera) { this.mirror?.render(this.q.renderer, this.scene, camera, [...this.land.chunks, this.grass, this.weather, this.life?.tm && null, ...(this.life?.cards ?? []), this.flora_, this.gateBase], this.time); }
  render(dt, camera, focus, player) {
    this.life?.update(dt, this.time, player);
    this.time += dt; this.wind.value = this.time; if (this.beacon) this.beacon.visible = this.time % 1.6 < 0.9;
    const gu = this.grass?.material.userData.u; if (gu) { gu.uTime.value = this.time; gu.uCam.value.copy(camera.position); }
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
    this.syncCars(false);
  }
  /** Nearest street crossing to a point. */
  crossing(x, z) {
    if (this.wild) return { x: x + (Math.random() - 0.5) * 14, z: z + (Math.random() - 0.5) * 14 };
    const f = (v) => clamp(Math.round((v + HALF) / PITCH), 0, N) * PITCH - HALF; return { x: f(x), z: f(z) };
  }
  /** Open crossing within [min,max] metres of p. */
  spawnPoint(p, min, max) {
    if (this.wild) for (let i = 0; i < 80; i++) { // open, fairly level ground
      const a = Math.random() * 6.283, d = min + Math.random() * (max - min), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.hypot(x, z) > CITY.LIMIT - 30 || Math.hypot(x, z) < 25) continue;
      const y = this.land.at(x, z); if (this.land.normal(x, z, V).y < 0.9 || y < -3.9) continue; if (Math.abs(this.physics.cast({ x, y: y + 24, z }, { x: 0, y: -1, z: 0 }, 30) - 24) < 0.6) return { x, z };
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
      const n = 200, im = new ImageData(n, n), A = new THREE.Color(this.def.land.b), B = new THREE.Color(this.def.land.a), L = this.land; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n) * 1600 - 800, z = (j / n) * 1600 - 800, h = L.at(x, z), l = clamp(0.62 + (h - L.at(x + 6, z + 6)) * 0.06, 0.25, 1.2); C.copy(A).lerp(B, clamp(h / 30 + 0.3)).multiplyScalar(l * 0.7); if (h < -4) C.set(this.def.land.glow ?? 0).multiplyScalar(0.35); C.convertLinearToSRGB(); im.data.set([C.r * 255, C.g * 255, C.b * 255, 255], (j * n + i) * 4); }
      const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d').putImageData(im, 0, 0); g.drawImage(t, 0, 0, c.width, c.height); g.translate(half * k, half * k); g.scale(k, k); g.fillStyle = '#e9dcc0'; g.globalAlpha = 0.55; for (const b of this.buildings) g.fillRect(b.x - b.sx / 2, b.z - b.sz / 2, b.sx, b.sz); return { canvas: c, k, half };
    }
    g.fillStyle = '#0d1418'; g.fillRect(0, 0, c.width, c.height); g.translate(half * k, half * k); g.scale(k, k);
    g.fillStyle = '#1a252b'; g.fillRect(-HALF, -HALF, HALF * 2, HALF * 2);
    g.fillStyle = '#33424a'; for (let i = 0; i <= N; i++) { const a = -HALF + i * PITCH - ROAD / 2; g.fillRect(a, -HALF, ROAD, HALF * 2); g.fillRect(-HALF, a, HALF * 2, ROAD); }
    g.fillStyle = hex(this.def.flora.colors[0]); g.globalAlpha = 0.6;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (this.blocks[j * N + i] === BLOCK.park) g.fillRect(-HALF + i * PITCH + 11, -HALF + j * PITCH + 11, 64, 64);
    g.fillRect(-75, -75, 150, 150); g.globalAlpha = 1;
    for (const b of this.buildings) if (b.y === 0) { g.fillStyle = b.sy > 60 ? '#7d929d' : '#5b6d77'; g.fillRect(b.x - b.sx / 2, b.z - b.sz / 2, b.sx, b.sz); }
    return { canvas: c, k, half };
  }
  dispose() { this.scene.environment = null; this.env.dispose(); this.tex?.dispose(); this.shade?.dispose(); this.heights?.dispose(); this.mirror?.dispose(); this.farMap.dispose(); this.pano?.dispose(); this.atlas?.dispose(); this.sun.shadow.map?.dispose(); disposeTree(this.group); }
}
