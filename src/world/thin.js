import * as THREE from 'three';
// Lamps, signs, posts and trees are drawn hundreds at a time, all over the city. This leaves out the ones behind the camera, before the graphics card has to look at them.
const V = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3(), CO = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
/** How much of the small things in the distance is left out on a weak PC, 0 to 1 (see Pace). n counts the changes. */
export const lean = { k: 0, n: 0 };
/** What lies in the picture, seen from above. see(x, z, r): could a thing of radius r standing there be in it, or its mirror image in a puddle? */
export class View {
  constructor() { this.x = this.z = 1e9; this.fx = 0; this.fz = 1; this.c = 0; this.s = 1; this.all = true; this.n = 0; this.keep = 0; }
  /** True when the camera has moved or turned enough to look again. keep: metres around the camera within which nothing is left out, because it may throw a shadow into the picture. */
  aim(camera, keep = 0) {
    const e = camera.matrixWorld.elements, tv = Math.tan((camera.fov * Math.PI) / 360), th = tv * camera.aspect, h = Math.hypot(e[8], e[10]); let all = h < 0.05, wide = 0; const fx = -e[8] / (h || 1), fz = -e[10] / (h || 1);
    for (const [a, b] of CO) { const dx = -e[8] + a * th * e[0] + b * tv * e[4], dz = -e[10] + a * th * e[2] + b * tv * e[6], f = dx * fx + dz * fz; if (f < 0.12) all = true; else wide = Math.max(wide, Math.atan2(Math.abs(dx * fz - dz * fx), f)); }
    wide += 0.06; if (wide > 1.5) all = true; const moved = Math.hypot(e[12] - this.x, e[14] - this.z) > 2.5 || fx * this.fx + fz * this.fz < 0.9992 || all !== this.all || Math.abs(wide - (this.wide ?? 0)) > 0.03 || keep !== this.keep || lean.n !== this.ln; if (!moved) return false; this.ln = lean.n;
    this.x = e[12]; this.z = e[14]; this.fx = fx; this.fz = fz; this.wide = wide; this.c = Math.cos(wide); this.s = Math.sin(wide); this.all = all; this.keep = keep; this.n++; return true;
  }
  see(x, z, r) { if (this.all) return true; const dx = x - this.x, dz = z - this.z; if (r + this.keep > 0 && dx * dx + dz * dz < (r + this.keep) ** 2) return true; return Math.abs(dx * this.fz - dz * this.fx) * this.c - (dx * this.fx + dz * this.fz) * this.s < r + 3.5; }
}
/** One mesh with many instances. The full list is kept here; the mesh gets the part that is needed. Writing with setMatrixAt and setColorAt goes to the full list. far: hide a thing when it is smaller than this part of its distance (0: never). */
export class Thin {
  constructor(o, far = 0) {
    if (Object.values(o.geometry.attributes).some((a) => a.isInstancedBufferAttribute)) { const g = new THREE.BufferGeometry(), was = o.geometry; g.index = was.index; g.boundingSphere = was.boundingSphere; for (const [k, a] of Object.entries(was.attributes)) g.setAttribute(k, a.isInstancedBufferAttribute ? a.clone() : a); o.geometry = g; was.dispose(); } // two meshes may share one list, but each picks for itself
    const n = (this.n = o.count), g = o.geometry; this.o = o; this.front = !!o.userData.walls && !o.userData.twin; this.far = far; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere; this.list = [o.instanceMatrix, o.instanceColor, ...Object.values(g.attributes).filter((a) => a.isInstancedBufferAttribute)].filter(Boolean).map((a) => ({ a, k: a.itemSize, full: a.array.slice(0, n * a.itemSize) })); for (const { a } of this.list) a.setUsage(THREE.DynamicDrawUsage);
    this.at = new Float32Array(n * 3); this.stamp = -1; this.last = -1; const Ma = this.list[0].full, Co = o.instanceColor ? this.list[1].full : null, spot = (i) => { M.fromArray(Ma, i * 16); V.copy(b.center).applyMatrix4(M); S.setFromMatrixScale(M); this.at[i * 3] = V.x; this.at[i * 3 + 1] = V.z; this.at[i * 3 + 2] = b.radius * Math.max(Math.abs(S.x), Math.abs(S.y), Math.abs(S.z)); }; for (let i = 0; i < n; i++) spot(i);
    o.setMatrixAt = (i, m) => { m.toArray(Ma, i * 16); spot(i); this.stamp = -1; this.dirty = true; }; o.getMatrixAt = (i, m) => m.fromArray(Ma, i * 16); if (Co) { o.setColorAt = (i, c) => { c.toArray(Co, i * 3); this.stamp = -1; this.dirty = true; }; o.getColorAt = (i, c) => c.fromArray(Co, i * 3); }
    const all = new THREE.InstancedBufferAttribute(Ma, 16).setUsage(THREE.DynamicDrawUsage); o.userData.full = { matrix: all, count: n };
  }
  update(view) {
    if (this.stamp === view.n) return; this.stamp = view.n; const { n, at, list, o } = this, far = this.far * (1 + lean.k); let k = 0, sum = 0; const pick = (Thin.pick.length < n ? (Thin.pick = new Uint32Array(n * 2)) : Thin.pick);
    for (let i = 0; i < n; i++) { const x = at[i * 3], z = at[i * 3 + 1], r = at[i * 3 + 2]; if (r === 0 || !view.see(x, z, r)) continue; if (far && r < far * Math.hypot(x - view.x, z - view.z)) continue; pick[k++] = i; }
    if (this.front) { const D = (this.dist ??= new Float32Array(n)); for (let j = 0; j < k; j++) { const i = pick[j]; D[i] = Math.hypot(at[i * 3] - view.x, at[i * 3 + 1] - view.z) - at[i * 3 + 2]; } pick.subarray(0, k).sort((a, b) => D[a] - D[b]); } for (let j = 0; j < k; j++) sum = (sum * 31 + pick[j]) | 0; // buildings go front to back: what stands behind another one is then never painted
    if (k !== o.count || sum !== this.last || this.dirty) for (const { a, k: w, full } of list) { const T = a.array; for (let j = 0; j < k; j++) { const s = pick[j] * w, d = j * w; for (let e = 0; e < w; e++) T[d + e] = full[s + e]; } a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
    this.last = sum; this.dirty = false; o.count = k; o.layers.mask = k ? 1 : 0; const twin = o.userData.twin; if (twin) { twin.count = k; twin.layers.mask = o.layers.mask; }
  }
}
/** Things with a full and a light model. near: how many times its own size away a thing gets the light one. */
export class Levels {
  constructor(group, mat, hi, lo, m, c, near, shadow) {
    const n = (this.n = m.length / 16), put = (g) => { const o = new THREE.InstancedMesh(g, mat, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true; o.userData.moves = false; o.userData.own = true; group.add(o); return o; };
    this.near = near; this.m = Float32Array.from(m); this.c = c; this.sets = [put(hi), put(lo)]; this.stamp = -1; this.r = new Float32Array(n); if (!hi.boundingSphere) hi.computeBoundingSphere(); for (let i = 0; i < n; i++) { M.fromArray(this.m, i * 16); S.setFromMatrixScale(M); this.r[i] = hi.boundingSphere.radius * Math.max(S.x, S.y, S.z); }
    this.sets[0].userData.full = { count: 0 }; this.sets[1].userData.full = { matrix: new THREE.InstancedBufferAttribute(this.m, 16), count: n }; this.write(1, () => true);
  }
  write(only, see, view) { const k = [0, 0], { m, c, r, sets } = this; for (let i = 0; i < this.n; i++) { const x = m[i * 16 + 12], z = m[i * 16 + 14]; if (!see(x, z, r[i])) continue; const f = view ? (Math.hypot(x - view.x, z - view.z) > r[i] * this.near ? 1 : 0) : only, o = sets[f], j = k[f]++; for (let e = 0; e < 16; e++) o.instanceMatrix.array[j * 16 + e] = m[i * 16 + e]; for (let e = 0; e < 3; e++) o.instanceColor.array[j * 3 + e] = c[i * 3 + e]; } sets.forEach((o, f) => { o.count = k[f]; o.layers.mask = k[f] ? 1 : 0; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; }); }
  update(view) { if (this.stamp === view.n) return; this.stamp = view.n; this.write(0, (x, z, r) => view.see(x, z, r), view); }
}
Thin.pick = new Uint32Array(4096);
/** Low only: a cell of small pieces is not drawn from so far away that each of them would be a dot. list: [mesh, radius of its largest piece]. */
export function cut(list, view) { for (const [o, r] of list) { const b = o.boundingSphere ?? o.geometry.boundingSphere; o.layers.mask = Math.hypot(b.center.x - view.x, b.center.z - view.z) - b.radius < r / (0.0042 * (1 + lean.k)) ? 1 : 0; } }
