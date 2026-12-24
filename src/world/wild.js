import * as THREE from 'three';
import { rng, part, buildParts, clamp } from '../core/util.js';
import { rocks, pebbles, textured, MAT } from '../core/assets.js';
import { matte } from './sunshadow.js';
import { desertPlaces, veilPlaces } from './maps/places.js';
import { buildCinder } from './maps/cinder.js';
import { buildCryon } from './maps/cryon.js';
import { landMaterial, liquidMaterial, glowMaterial } from './land.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
const UPY = new THREE.Vector3(0, 1, 0);

/** Builds everything that stands on open terrain. `w` is the World. */
export function buildWild(w) {
  if (w.def.land.type === 'ash') return buildCinder(w); if (w.def.land.type === 'ice') return buildCryon(w);
  const { def, physics } = w, T = w.land, r = rng(def.seed * 7 + 1), taken = [], detail = w.detail, animated = [];
  const free = (x, z, R) => Math.hypot(x, z) > 48 + R && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.R + R);
  const spot = (R, lo, hi) => { for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = lo + (hi - lo) * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d; if (free(x, z, R)) { taken.push({ x, z, R }); return { x, z }; } } return null; };
  const after = []; // colliders and meshes that need the final ground height
  const inst = (geo, mat, list, f, shadow = true) => { if (!list.length) return null; const m = w.instanced(geo, mat, list.length, shadow); list.forEach((o, i) => { f(o, i, m); }); return m; };
  const hull = (geo, m, step = 1) => { const p = geo.attributes.position, out = new Float32Array(Math.ceil(p.count / step) * 3); for (let i = 0, k = 0; i < p.count; i += step) { V.fromBufferAttribute(p, i).applyMatrix4(m); out[k++] = V.x; out[k++] = V.y; out[k++] = V.z; } physics.hull(out); };
  const boxes = [], box = (x, y, z, sx, sy, sz, ry = 0, c = 0xffffff, solid = true) => { boxes.push([x, y, z, sx, sy, sz, ry, c]); if (solid) after.push(() => physics.box(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2, ry)); if (sy > 3) w.buildings.push({ x, y, z, sx, sy, sz, round: ry !== 0, plain: true }); };
  const rockSet = (n, lo, hi, s0, s1, squash, tint, opt = {}) => {
    const lists = [[], [], []]; for (let i = 0; i < n; i++) { const s = s0 + (s1 - s0) * r() ** 2.2, p = spot(s * 0.8, lo, hi); if (p) lists[i % 3].push([p.x, p.z, s, r() * 6.283, r()]); }
    const src = s1 > 14 ? rocks : pebbles; lists.forEach((l, k) => inst(src[k], textured(matte(detail, { roughness: 0.95 }), { layer: MAT.rock, scale: s1 > 14 ? 0.07 : 0.22, normal: 1, detail, ...opt }), l, ([x, z, s, a, q], i, m) => { M.compose(V.set(x, T.at(x, z) + s * squash * 0.12, z), Q.setFromEuler(E.set((q - 0.5) * 0.4, a, (q - 0.5) * 0.3)), S.set(s, s * squash * (0.8 + q * 0.5), s)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(tint).multiplyScalar(0.8 + q * 0.4)); if (s > 0.8) hull(src[k], M, s1 > 14 ? 5 : 1); }));
  };

  if (def.land.type === 'sand') {
    desertPlaces(w, taken);
    const stone = [0xd6a878, 0xc99a6b, 0xe0b588];
    // stepped temple with a colonnade
    const temple = spot(62, 190, 250); T.level(temple.x, temple.z, 60, 2); { const { x, z } = temple; for (let i = 0; i < 6; i++) { const s = 84 - i * 13; box(x, 2 + i * 6, z, s, 6, s, 0, stone[i % 3]); } box(x, 38, z, 11, 8, 11, 0, stone[1]); box(x, 46, z, 14, 1.4, 14, 0, stone[2]); for (const s of [-1, 1]) box(x + s * 5, 2, z + 47, 2.4, 30, 14, 0, stone[0]); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(x + a * 33, 2, z + b * 33, 9, 17, 9, 0, stone[1]); }
    // villages of domed adobe houses
    const domes = [], doors = [], poles = []; for (let v = 0; v < 4; v++) {
      const p = spot(56, 120, 620); if (!p) continue; const y = T.at(p.x, p.z) * 0.6; T.level(p.x, p.z, 56, y); const tints = [0xe2bd92, 0xd5a87b, 0xeccfaa, 0xc99671];
      for (let i = 0; i < 17; i++) { const a = i * 2.39996, d = 9 + Math.sqrt(i) * 11.5, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, ry = Math.floor(r() * 4) * 0.785 + 0.2 * r(), sx = 7 + r() * 5, sz = 7 + r() * 5, h = 4 + r() * 3.5, c = tints[Math.floor(r() * 4)];
        box(x, y - 1, z, sx, h + 1, sz, ry, c); const top = y + h; if (r() < 0.55) { domes.push([x, top, z, Math.min(sx, sz) * 0.42, c]); after.push(() => physics.ball(x, top, z, Math.min(sx, sz) * 0.42)); } else if (r() < 0.6) { box(x, top, z, sx * 0.6, 3 + r() * 2, sz * 0.6, ry, c); }
        for (let f = 0; f < 4; f++) { const an = ry + (f * Math.PI) / 2, hw = f % 2 ? sx / 2 : sz / 2, nx = Math.sin(an), nz = Math.cos(an), door = f === 0, side = (f % 2 ? sz : sx) / 2 - 1.1; for (const o of door ? [0] : [-0.55, 0.55]) doors.push([x + nx * hw + nz * o * side, y + (door ? 1.15 : 2.5), z + nz * hw - nx * o * side, door ? 1.3 : 0.7, door ? 2.3 : 1, an]); for (let q = -1; q <= 1; q++) poles.push([x + nx * (hw + 0.2) + nz * q * side * 0.7, top - 0.7, z + nz * (hw + 0.2) - nx * q * side * 0.7, an]); }
      }
    }
    // broken colonnades
    const cols = []; for (let g = 0; g < 7; g++) { const p = spot(34, 80, 640); if (!p) continue; const y = T.at(p.x, p.z); T.level(p.x, p.z, 26, y); const a = r() * 6.283; for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) { const h = r() < 0.3 ? 2 + r() * 3 : 8.5, x = p.x + Math.cos(a) * i * 7 - Math.sin(a) * s * 6, z = p.z + Math.sin(a) * i * 7 + Math.cos(a) * s * 6; cols.push([x, y, z, h]); after.push(() => physics.cylinder(x, y + h / 2, z, h / 2, 1.05)); if (h > 8 && r() < 0.6 && i < 3) box(x + Math.cos(a) * 3.5, y + 8.5, z + Math.sin(a) * 3.5, 9, 1.4, 2.2, -a, stone[2]); } }
    // natural arches
    const arch = new THREE.TorusGeometry(1, 0.2, 12, 40, Math.PI); { const p = arch.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const an = Math.atan2(V.y, V.x), k = 1 + 0.55 * Math.abs(Math.cos(an)) ** 3, cx = Math.cos(an), cy = Math.sin(an); const n = 1 + 0.16 * Math.sin(V.x * 11 + V.z * 17) * Math.sin(V.y * 9 + 2) + 0.07 * Math.sin(V.y * 31 + V.z * 23); p.setXYZ(i, cx + (V.x - cx) * k * n, cy + (V.y - cy) * k * n, V.z * k * n); } arch.computeVertexNormals(); }
    const arches = []; for (let i = 0; i < 5; i++) { const p = spot(34, 90, 680); if (p) arches.push([p.x, p.z, 21 + r() * 16, r() * 3.14]); }
    w.finishLand();
    inst(arch, textured(matte(detail, { roughness: 0.95 }), { layer: MAT.rock, scale: 0.07, detail }), arches, ([x, z, s, a], i, m) => { const y = T.at(x, z) - 2.5; M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, a, 0)), S.set(s, s * 1.05, s)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(0xd08a5a)); for (let k = 0; k <= 16; k++) { const t = (k / 16) * Math.PI; V.set(Math.cos(t), Math.sin(t), 0).applyMatrix4(M); physics.ball(V.x, V.y, V.z, s * 0.2 * (1 + 0.5 * Math.abs(Math.cos(t)) ** 3)); } });
    rockSet(26, 260, 780, 22, 62, 1.25, 0xc98a5e); rockSet(150, 55, 760, 0.8, 6, 0.8, 0xc08a62);
    const column = buildParts([part(new THREE.CylinderGeometry(0.88, 1, 1, 14, 1), 0, [0, 0.5, 0]), part(new THREE.CylinderGeometry(1.4, 1.4, 0.07, 14), 0, [0, 0.03, 0]), part(new THREE.CylinderGeometry(1.35, 0.95, 0.08, 14), 0, [0, 0.96, 0])], [0xffffff]);
    inst(column, textured(matte(detail, { roughness: 0.95 }), { layer: MAT.stone, scale: 0.3, detail }), cols, ([x, y, z, h], i, m) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(1, h, 1))); m.setColorAt(i, C.set(0xe0b88c)); });
    inst(new THREE.SphereGeometry(1, 24, 12, 0, 6.283, 0, 1.571), textured(matte(detail, { roughness: 0.9 }), { layer: MAT.plaster, scale: 0.2, detail }), domes, ([x, y, z, s, c], i, m) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.identity(), S.set(s, s * 0.95, s))); m.setColorAt(i, C.set(c)); });
    inst(new THREE.BoxGeometry(1, 1, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d130d, roughness: 0.7 }), doors, ([x, y, z, a, b, ry], i, m) => m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(UPY, ry), S.set(a, b, 1))), false);
    inst(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.9 }), poles, ([x, y, z, ry], i, m) => m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(UPY, ry), S.set(1, 1, 1))), false);
    const cap = (R, h, p, rot) => part(new THREE.CapsuleGeometry(R, h, 2, 8), 0, p, rot), cactus = buildParts([cap(0.34, 3, [0, 1.6, 0]), cap(0.2, 0.7, [0.62, 1.5, 0], [0, 0, 1.4]), cap(0.21, 1.2, [0.98, 2.2, 0]), cap(0.18, 0.5, [-0.55, 2, 0], [0, 0, 1.5]), cap(0.19, 0.8, [-0.82, 2.5, 0])], [0xffffff]);
    const cs = []; for (let i = 0; i < 240; i++) { const p = spot(2, 50, 780); if (p && T.normal(p.x, p.z, V).y > 0.93) cs.push([p.x, p.z, 0.7 + r() * 0.9, r() * 6.283]); }
    inst(cactus, textured(matte(detail, { roughness: 0.85 }), { layer: MAT.grass, scale: 0.8, tint: 0.6, detail }), cs, ([x, z, s, a], i, m) => { const y = T.at(x, z); m.setMatrixAt(i, M.compose(V.set(x, y - 0.1, z), Q.setFromAxisAngle(UPY, a), S.set(s, s, s))); m.setColorAt(i, C.set(0x5f7d45).multiplyScalar(0.8 + 0.5 * ((i * 7) % 10) / 10)); physics.cylinder(x, y + 1.7 * s, z, 1.7 * s, 0.36 * s); });
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), textured(matte(detail, { roughness: 0.95 }), { layer: MAT.stone, scale: 0.22, detail }), boxes, ([x, y, z, sx, sy, sz, ry, c], i, m) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(UPY, ry), S.set(sx, sy, sz))); m.setColorAt(i, C.set(c)); });
  } else {
    const G = def.land.glow, spires = []; veilPlaces(w, taken); for (let i = 0; i < 16; i++) { const p = spot(26, 110, 700); if (!p) continue; const y = T.at(p.x, p.z); T.level(p.x, p.z, 16, y); spires.push([p.x, p.z, 45 + r() * 95, 6 + r() * 6, r() * 6]); }
    w.finishLand();
    // lathe-turned alien towers with lit bands
    const prof = [[1.25, 0], [0.95, 0.04], [0.62, 0.14], [0.5, 0.3], [0.62, 0.42], [0.86, 0.5], [0.9, 0.56], [0.55, 0.64], [0.36, 0.76], [0.42, 0.82], [0.3, 0.88], [0.06, 1]], lathe = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), detail ? 28 : 16);
    const tower = buildParts([part(lathe, 0), ...[[0.93, 0.53, 0.02], [0.55, 0.36, 0.012], [0.44, 0.82, 0.01], [0.68, 0.12, 0.012]].map(([a, y, t]) => part(new THREE.CylinderGeometry(a, a, t, 28, 1), 2, [0, y, 0])), ...[0, 1, 2, 3, 4, 5].map((i) => part(new THREE.BoxGeometry(0.1, 0.5, 0.05), 1, [Math.cos(i * 1.047) * 0.6, 0.25, Math.sin(i * 1.047) * 0.6], [0, -i * 1.047, 0.12]))], [0x6a5f8a, 0x3a3358, 0xffffff]);
    const tm = glowMaterial(G, { rough: 0.32, metal: 0.55, rim: 0.12 }); animated.push(tm); inst(tower, tm, spires, ([x, z, h, R, a], i, m) => { const y = T.at(x, z) - 1; M.compose(V.set(x, y, z), Q.setFromAxisAngle(UPY, a), S.set(R, h, R)); m.setMatrixAt(i, M); m.setColorAt(i, C.setHSL(0.68 + r() * 0.12, 0.25, 0.7)); physics.cylinder(x, y + h * 0.15, z, h * 0.15, R * 0.75); physics.cylinder(x, y + h * 0.5, z, h * 0.12, R * 0.9); physics.cylinder(x, y + h * 0.78, z, h * 0.18, R * 0.42); w.buildings.push({ x, y, z, sx: R * 1.6, sy: h, sz: R * 1.6, round: true, plain: true }); });
    // floating islands: scanned rock, flattened and mossy on top
    const isl = [[], [], []]; for (let i = 0; i < 30; i++) { const s = 11 + r() ** 1.6 * 34, a = i * 2.39996, d = 95 + (i / 30) * 600, x = Math.cos(a) * d, z = Math.sin(a) * d; isl[i % 3].push([x, Math.max(T.at(x, z), 0) + 34 + r() * 95 + s * 0.6, z, s, r() * 6.283]); }
    isl.flat().forEach(([x, y, z, s], i) => { if (i % 4 === 1 && s > 14) w.addFall(x + s * 0.3, y - s * 0.02, z + s * 0.2, s * 0.32, y - Math.max(-4, T.at(x, z)), i); });
    const crystals = [], tops = []; isl.forEach((l, k) => { const g = rocks[k].clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.12) p.setY(i, 0.12 + (y - 0.12) * 0.16); else p.setY(i, y * (1.15 + 0.9 * (1 - Math.min(1, Math.hypot(p.getX(i), p.getZ(i)))))); } g.computeVertexNormals();
      const mt = textured(matte(detail, { roughness: 0.95 }), { layer: MAT.rock, top: MAT.grass, topColor: def.land.a, scale: 0.08, detail });
      inst(g, mt, l, ([x, y, z, s, a], i, m) => { M.compose(V.set(x, y, z), Q.setFromAxisAngle(UPY, a), S.set(s, s * 0.8, s)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(def.land.rock).multiplyScalar(1.1)); hull(g, M, 4); tops.push([x, y + s * 0.11, z, s]); for (let q = 0; q < 5; q++) { const an = r() * 6.28, dd = r() * 0.45 * s; crystals.push([x + Math.cos(an) * dd, y - s * (0.62 + 0.3 * r()), z + Math.sin(an) * dd, s * 0.09 * (0.6 + r()), Math.PI, r() * 6]); } }); });
    // giant mushrooms
    const capG = new THREE.SphereGeometry(1, 18, 6, 0, 6.283, 0, 1.45), shroom = buildParts([part(new THREE.CylinderGeometry(0.1, 0.24, 1, 9, 5), 0, [0, 0.5, 0]), part(capG, 1, [0, 0.72, 0], [0, 0, 0], [0.86, 0.5, 0.86]), part(new THREE.CylinderGeometry(0.84, 0.16, 0.1, 18, 1, true), 2, [0, 0.74, 0]), ...Array.from({ length: 9 }, (_, i) => part(new THREE.SphereGeometry(0.05 + (i % 3) * 0.022, 5, 3), 2, [Math.cos(i * 2.4) * (0.2 + (i % 4) * 0.14), 0.8 + 0.42 * Math.sqrt(1 - (0.25 + (i % 4) * 0.16) ** 2), Math.sin(i * 2.4) * (0.2 + (i % 4) * 0.14)]))], [0xcabfe0, 0xffffff, 0xffffff]);
    const ms = []; for (let i = 0; i < (detail ? 190 : 110); i++) { const s = 2.5 + r() ** 2 * 13, p = spot(s * 0.5, 50, 760); if (p && T.at(p.x, p.z) > -3) ms.push([p.x, T.at(p.x, p.z) - 0.2, p.z, s]); } for (const [x, y, z, s] of tops) for (let q = 0; q < 2; q++) ms.push([x + (r() - 0.5) * s * 0.7, y - s * 0.02, z + (r() - 0.5) * s * 0.7, 2 + r() * 4]);
    const mm = glowMaterial(G, { rough: 0.55, rim: 0.3 }); animated.push(mm); inst(shroom, mm, ms, ([x, y, z, s], i, m) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set((r() - 0.5) * 0.25, r() * 6.28, (r() - 0.5) * 0.25)), S.set(s, s * (0.9 + r() * 0.4), s))); m.setColorAt(i, C.setHSL([0.86, 0.5, 0.76, 0.93][Math.floor(r() * 4)], 0.62, 0.5)); physics.cylinder(x, y + s * 0.36, z, s * 0.36, s * 0.18); });
    // crystal clusters, on the ground and hanging under the islands
    const oct = (p, rot, s) => part(new THREE.OctahedronGeometry(1), 2, p, rot, s), cg = buildParts([oct([0, 1.6, 0], [0, 0, 0.08], [0.5, 2.6, 0.5]), oct([0.75, 1, 0.2], [0, 0.4, -0.5], [0.34, 1.7, 0.34]), oct([-0.65, 0.9, -0.3], [0.3, 0, 0.5], [0.3, 1.5, 0.3]), oct([0.1, 0.7, 0.75], [0.6, 0, 0], [0.26, 1.2, 0.26])], [0, 0, 0xffffff]);
    for (let i = 0; i < 170; i++) { const p = spot(2, 45, 780); if (p) { const s = 0.6 + r() ** 2 * 3.4, y = T.at(p.x, p.z) - 0.2; crystals.push([p.x, y, p.z, s, 0, r() * 6]); physics.cylinder(p.x, y + 1.6 * s, p.z, 1.6 * s, 0.6 * s); } }
    const cm = glowMaterial(G, { rough: 0.08, metal: 0.1, rim: 1.1, scan: 0 }); cm.flatShading = true; animated.push(cm); inst(cg, cm, crystals, ([x, y, z, s, f, a], i, m) => { m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(f, a, 0)), S.set(s, s, s))); m.setColorAt(i, C.setHSL([0.5, 0.86, 0.6][i % 3], 0.75, 0.3)); });
    rockSet(130, 52, 780, 0.8, 9, 0.8, def.land.rock);
    const lm = liquidMaterial(G, detail), lake = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), lm); lake.position.y = -4.1; lake.renderOrder = 60; w.group.add(lake); animated.push(lm);
  }
  after.forEach((f) => f()); w.tick = (t) => { for (const m of animated) if (m.userData.time) m.userData.time.value = t; w.more?.(t); if (w.pond?.userData.time) w.pond.userData.time.value = t; };
}
