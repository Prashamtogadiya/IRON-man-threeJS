import { floors } from './wall.js';
import * as THREE from 'three';
import { at, bin as load, group, json } from '../core/depot.js';
import { CITY } from '../config.js';
import { farPatch } from './sunshadow.js';
import { rng } from '../core/util.js';
import { KERB } from './pavement.js';
import { mesh } from './people.js';
// Scanned street furniture (Poly Haven, CC0). Only the pieces near the camera are drawn.
const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const props = { ready: false, geo: {}, size: {}, map: null };
group('props', async (small) => {
  const map = await new THREE.TextureLoader().loadAsync(at('props/props.webp', small)); if (props.ready) { props.map.image = map.image; props.map.dispose(); props.map.needsUpdate = true; return; } const [meta, bin] = await Promise.all([json('props/props.json'), load('props/props.bin')]);
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; props.map = map; for (const [k, h] of Object.entries(meta)) { props.geo[k] = mesh(bin, h, false); props.size[k] = h.size; } props.ready = true;
});
export class Street {
  constructor(world) {
    this.w = world; const r = rng(world.def.seed + 777), { physics } = world, snow = world.def.snow; this.at = new THREE.Vector3(1e9, 0, 0); this.range = world.detail ? 125 : 55; this.items = Object.fromEntries(Object.keys(props.geo).map((k) => [k, []])); const cafes = (world.def.shops ?? 0) > 0.2 && !snow;
    const HEAVY = { hydrant: [90, 2.6], planter: [260, 3], planter2: [260, 3], cabinet: [150, 2.6], cabinet2: [150, 2.6], bench: [60, 1.6], barrier: [45, 1.2], ac: [40, 2], bag: [6, 0.8], bin: [30, 1.1], cafe: [24, 0.9] };
    const put = (k, x, z, ry, s = 1, y = 0) => { const it = [x, y, z, ry, s, null]; this.items[k].push(it); const [a, h, b] = props.size[k]; if (y <= 0) physics.post(x, y + (h * s) / 2, z, (h * s) / 2, Math.min(a, b) * 0.5 * s + 0.04); const [mass, need] = HEAVY[k] ?? [40, 1.5]; world.breaks?.add({ x, y, z, ry, hx: Math.max(0.08, (a * s) / 2), hh: Math.max(0.08, (h * s) / 2), hz: Math.max(0.08, (b * s) / 2), mass, need, kind: k.replace('2', ''), move: (m) => { it[5] = m ? (it[5] ?? new THREE.Matrix4()).copy(m) : null; this.dirty = true; } }); };
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const s of [-1, 1]) for (const ax of [0, 1]) {
      const line = -HALF + i * PITCH, on = (o, off) => { const b = -HALF + (j + o) * PITCH, a = line + s * off; return ax ? [a, b] : [b, a]; }, face = ax ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : s > 0 ? 0 : Math.PI, mid = Math.max(Math.abs(on(0.5, 8)[0]), Math.abs(on(0.5, 8)[1])) < PITCH; if (mid) continue; // the gate stays clear
      const slots = [0.2, 0.27, 0.37, 0.46, 0.5, 0.54, 0.63, 0.73, 0.81]; for (const o of slots) { if (r() > 0.42) continue; const k = r(), [x, z] = on(o + (r() - 0.5) * 0.02, ROAD / 2 - 3.2); if (k < 0.15) put('hydrant', x, z, face, 1.05); else if (k < 0.42) put('bin', x, z, face + r()); else if (k < 0.58) put(r() < 0.5 ? 'planter' : 'planter2', x, z, face, 1.35); else if (k < 0.72) put(r() < 0.5 ? 'cabinet' : 'cabinet2', x, z, face + Math.PI, 1.15); else if (k < 0.9) put('bench', x, z, face + Math.PI, 1); else { put('bag', x, z, r() * 6); put('bag', x + 0.5, z + 0.25, r() * 6, 0.85); } }
      const outer = (i === 0 && s < 0) || (i === N && s > 0); if (cafes && !outer && r() < 0.3) { const o = 0.3 + r() * 0.35; for (let n = 0; n < 3; n++) { const [x, z] = on(o + n * 0.03, ROAD / 2 + 0.9); put('cafe', x, z, face + (r() - 0.5) * 0.5); } } if (r() < 0.05) for (let n = 0; n < 4; n++) { const [x, z] = on(0.4 + n * 0.021, ROAD / 2 - 5.2); put('barrier', x, z, face, 1, -KERB); }
    }
    for (const b of world.buildings) { // window air conditioners on the older brick houses
      if (b.ghost || b.round || b.style >= 1 || b.trim === 0 || b.sy < 9 || b.y > 30) continue; const lv = floors(b, world.def.shops), fl = Math.min(9, lv.n); for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = nx ? b.sz : b.sx, n = Math.max(1, Math.floor(w / 3.1 + 0.5)); for (let f = b.y > 0 ? 0 : 2; f < fl; f++) for (let c = 0; c < n; c++) { if (r() > 0.11) continue; const t = ((c + 0.5) / n - 0.5) * w; put('ac', b.x + nx * (b.sx / 2 + 0.17) + (nx ? 0 : t), b.z + nz * (b.sz / 2 + 0.17) + (nz ? 0 : t), Math.atan2(nx, nz), 0.82, lv.at(f) + 0.02); } }
    }
    const mat = new THREE.MeshStandardMaterial({ map: props.map, roughness: 1, metalness: 0.05, color: new THREE.Color(1.35, 1.35, 1.35) }); mat.onBeforeCompile = (s) => { farPatch(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(texture2D(map,vMapUv).a,.15,1.);'); }; mat.customProgramCacheKey = () => 'props';
    this.sets = Object.entries(this.items).filter(([, l]) => l.length).map(([k, l]) => { const m = new THREE.InstancedMesh(props.geo[k].clone(), mat, Math.min(l.length, 420)); m.count = 0; m.castShadow = world.detail; m.receiveShadow = true; m.frustumCulled = false; m.userData.moves = true; world.group.add(m); return [m, l]; });
  }
  render(cam) {
    if (!this.dirty && this.at.distanceToSquared(cam.position) < 100) return; this.dirty = false; this.at.copy(cam.position); const R = this.range, { x, y, z } = this.at;
    for (const [m, l] of this.sets) { let n = 0; for (const o of l) { const dx = o[0] - x, dz = o[2] - z, dy = o[1] - y; if (n < m.instanceMatrix.count && dx * dx + dy * dy + dz * dz < R * R) m.setMatrixAt(n++, o[5] ? M.copy(o[5]).scale(S.setScalar(o[4])) : M.compose(V.set(o[0], o[1], o[2]), Q.setFromAxisAngle(UP, o[3]), S.setScalar(o[4]))); } m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const [m] of this.sets) m.material.map = null; }
}
