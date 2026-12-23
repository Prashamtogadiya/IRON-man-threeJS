import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Frame-rate independent smoothing factor. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
/** One part of a merged model: geometry, palette slot, position, rotation, scale. */
export function part(geo, tint, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  if (typeof s === 'number') s = [s, s, s];
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s));
  return { geo, tint, m };
}
/** Merge parts into one geometry with vertex colours, so a limb costs one draw call. */
export function buildParts(parts, palette) {
  const geos = parts.map(({ geo, tint, m }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  });
  const out = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  recolor(out, palette);
  return out;
}
const _c = new THREE.Color();
export function recolor(geo, palette) {
  const t = geo.attributes.tint, c = geo.attributes.color;
  for (let i = 0; i < t.count; i++) { _c.set(palette[t.getX(i)]); c.setXYZ(i, _c.r, _c.g, _c.b); }
  c.needsUpdate = true;
}
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) for (const m of [].concat(o.material)) m.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  root.removeFromParent();
}
/** Distance test of a moving point (segment a->b) against a sphere. Returns t in 0..1 or -1. */
export function segSphere(a, b, c, r) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const fx = a.x - c.x, fy = a.y - c.y, fz = a.z - c.z;
  const C = fx * fx + fy * fy + fz * fz - r * r;
  if (C <= 0) return 0;
  const A = dx * dx + dy * dy + dz * dz, B = fx * dx + fy * dy + fz * dz;
  const D = B * B - A * C;
  if (D < 0 || A === 0) return -1;
  const t = (-B - Math.sqrt(D)) / A;
  return t >= 0 && t <= 1 ? t : -1;
}
