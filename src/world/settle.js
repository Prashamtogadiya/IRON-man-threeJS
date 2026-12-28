import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Low: every draw call costs a weak PC the same, however little is drawn. So when a world stands, all that never moves and looks alike becomes one mesh.
const M = new THREE.Matrix4(), L = new THREE.Matrix4(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), C = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
const tris = (o) => ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
/** Which meshes may go together. Null: leave it alone. */
function kind(o) {
  const m = o.material; if (!o.isMesh || o.isSkinnedMesh || !o.visible || o.userData.moves || o.userData.full || o.userData.own || !o.frustumCulled || o.children.length || Array.isArray(m) || m.transparent || m.alphaTest || o.renderOrder || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.morphTargetInfluences) return null;
  const key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '', tail = `|${o.castShadow}|${m.vertexColors || !!o.instanceColor}`; if (tris(o) > 16000) return null;
  if (key.startsWith('glass')) return `${key}|${m.userData.metal}|${m.side}|${o.castShadow}`; if (key.startsWith('txmany')) return null; if (key.startsWith('tx') || (key === '' && m.isMeshStandardMaterial && !m.map && !m.normalMap && !m.roughnessMap)) return m.uuid + tail; return null;
}
/** One mesh out of many. tint: the colour of each material goes into its corners. */
function join(l, tint) {
  const uv = l.every((o) => o.geometry.attributes.uv), colour = tint || l.some((o) => o.instanceColor || o.material.vertexColors); let nv = 0, ni = 0; for (const o of l) { const n = o.isInstancedMesh ? o.count : 1, g = o.geometry; nv += g.attributes.position.count * n; ni += (g.index?.count ?? g.attributes.position.count) * n; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = uv && new Float32Array(nv * 2), K = colour && new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
  for (const o of l) { const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, c = o.material.vertexColors && g.attributes.color, ix = g.index, count = o.isInstancedMesh ? o.count : 1; o.updateMatrix();
    for (let k = 0; k < count; k++) { M.copy(o.matrix); if (o.isInstancedMesh) { o.getMatrixAt(k, L); M.multiply(L); } N3.getNormalMatrix(M); const flip = M.determinant() < 0; C.copy(tint ? o.material.color : WHITE); if (o.instanceColor) C.multiply(V_.fromArray(o.instanceColor.array, k * 3));
      for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, (v + i) * 3); V.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); N[(v + i) * 4] = V.x * 127; N[(v + i) * 4 + 1] = V.y * 127; N[(v + i) * 4 + 2] = V.z * 127; if (U) { U[(v + i) * 2] = t.getX(i); U[(v + i) * 2 + 1] = t.getY(i); } if (K) { K[(v + i) * 3] = C.r * (c ? c.getX(i) : 1); K[(v + i) * 3 + 1] = C.g * (c ? c.getY(i) : 1); K[(v + i) * 3 + 2] = C.b * (c ? c.getZ(i) : 1); } }
      const m = ix?.count ?? p.count; for (let i = 0; i < m; i += 3) { const a = v + (ix ? ix.getX(i) : i), b = v + (ix ? ix.getX(i + 1) : i + 1), d = v + (ix ? ix.getX(i + 2) : i + 2); I[q++] = a; I[q++] = flip ? d : b; I[q++] = flip ? b : d; } v += p.count; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (K) g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
}
const V_ = new THREE.Color();
const painted = new WeakMap();
/** The same material, reading its colour from the corners. white: the colour itself is already in there. */
function paint(m, white) { let o = painted.get(m); if (!o) { o = m.clone(); o.vertexColors = true; if (white) o.color.set(0xffffff); o.onBeforeCompile = m.onBeforeCompile; if (Object.hasOwn(m, 'customProgramCacheKey')) o.customProgramCacheKey = m.customProgramCacheKey; painted.set(m, o); } return o; }
/** The ground: many tiles, drawn as one quarter of the map each. */
function ground(world) {
  const sets = new Map(); for (const o of world.group.children) if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.aL && o.renderOrder >= 2) { const b = o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere), far = o.renderOrder > 2, k = `${o.material.uuid}|${o.renderOrder}|${far ? (b.center.z > 0 ? 1 : 0) : (b.center.x > 0 ? 1 : 0) + (b.center.z > 0 ? 2 : 0)}`; (sets.get(k) ?? sets.set(k, []).get(k)).push(o); }
  for (const l of sets.values()) { if (l.length < 2) continue; for (const o of l) if (!o.geometry.index) o.geometry.setIndex(Array.from({ length: o.geometry.attributes.position.count }, (_, i) => i)); const names = Object.keys(l[0].geometry.attributes); if (!l.every((o) => o.geometry.index && names.every((n) => o.geometry.attributes[n]) && Object.keys(o.geometry.attributes).length === names.length)) continue; const g = mergeGeometries(l.map((o) => o.geometry)); if (!g) continue; g.computeBoundingSphere(); const o = new THREE.Mesh(g, l[0].material); o.renderOrder = l[0].renderOrder; o.receiveShadow = l[0].receiveShadow; o.castShadow = l[0].castShadow; world.group.add(o); for (const x of l) { x.removeFromParent(); x.geometry.dispose(); } }
}
export function settle(world) {
  ground(world);
  const sets = new Map(), gone = new Set(); for (const o of world.group.children) { const k = kind(o); if (k) (sets.get(k) ?? sets.set(k, []).get(k)).push(o); }
  for (const [k, l] of sets) { if (l.length < 2) continue; const glass = k.startsWith('glass'), g = join(l, glass), m = l[0].material, o = new THREE.Mesh(g, g.attributes.color ? (glass || !m.vertexColors ? paint(m, glass) : m) : m); o.castShadow = l[0].castShadow; o.receiveShadow = l.some((x) => x.receiveShadow); world.group.add(o); for (const x of l) { gone.add(x); x.removeFromParent(); x.geometry.dispose(); } }
  for (const kit of world.kits ?? []) if (kit.cut) kit.cut = kit.cut.filter(([o]) => !gone.has(o)); return gone.size;
}
