import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part } from '../core/util.js';

/** Radius of a body profile [[y, r], ...] at height y. */
function radius(prof, y) {
  if (y <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) { const [a, ra] = prof[i - 1], [b, rb] = prof[i], k = (y - a) / (b - a); return ra + (rb - ra) * k * k * (3 - 2 * k) * 0.5 + (rb - ra) * k * 0.5; }
  return prof[prof.length - 1][1];
}
const shapeOf = (pts) => { let area = 0; pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; area += x * v - u * y; }); const p = area < 0 ? [...pts].reverse() : pts; return new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))); };
const extrude = (pts, t, bevel) => new THREE.ExtrudeGeometry(shapeOf(pts), { depth: t, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });

/**
 * Armour that hugs a limb or torso: outlines are drawn flat in metres (x along the arc, y up),
 * extruded with a crisp bevel, then wrapped round the profile.
 */
export class Shell {
  constructor(prof, squash = 1, ref = 0) { this.prof = prof; this.k = squash; this.ref = ref || Math.max(...prof.map((p) => p[1])); }
  /** angle: 0 = front, PI = back. lift: gap above the body. */
  plate(pts, tint, { angle = 0, t = 0.012, lift = 0.002, bevel = 0.0035, edge = 0.034 } = {}) {
    let g = extrude(pts, t, bevel); g.deleteAttribute('uv'); g = new TessellateModifier(edge, 4).modify(g);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = angle + p.getX(i) / this.ref, y = p.getY(i), r = radius(this.prof, y) + lift + p.getZ(i); p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * (r - lift - p.getZ(i)) * this.k + Math.cos(a) * (lift + p.getZ(i))); }
    return part(toCreasedNormals(g, 0.62), tint);
  }
  /** Same outline on the left and right. */
  pair(pts, tint, o = {}) { const { angle = 0 } = o; return [this.plate(pts, tint, o), this.plate(pts.map(([x, y]) => [-x, y]), tint, { ...o, angle: -angle })]; }
  /** Dark undersuit just below the plates. */
  under(tint, n = 24) { const y0 = this.prof[0][0], y1 = this.prof.at(-1)[0], v = []; for (let i = 0; i <= 14; i++) { const y = y0 + ((y1 - y0) * i) / 14; v.push(new THREE.Vector2(Math.max(0.001, radius(this.prof, y)), y)); } return part(new THREE.LatheGeometry(v, n), tint, [0, 0, 0], [0, 0, 0], [1, 1, this.k]); }
}
/** Solid cut from a side view: outline in (z, y), thickness along x. Sharp fins, boots and blades. */
export function blade(pts, w, tint, p = [0, 0, 0], r = [0, 0, 0], bevel = 0.004) {
  const g = extrude(pts, Math.max(0.001, w - bevel * 2), bevel); g.deleteAttribute('uv'); g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(-Math.PI / 2); // (x,y,z) -> (-z,y,x)
  return part(toCreasedNormals(g, 0.5), tint, p, r);
}
/** Flat chamfered block. */
export function slab(pts, t, tint, p = [0, 0, 0], r = [0, 0, 0], bevel = 0.004) { const g = extrude(pts, t, bevel); g.deleteAttribute('uv'); return part(toCreasedNormals(g, 0.5), tint, p, r); }
