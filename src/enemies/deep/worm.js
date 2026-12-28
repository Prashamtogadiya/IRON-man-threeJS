import * as THREE from 'three';
import { clamp } from '../../core/util.js';
import { Spine } from './spine.js';
import { Sand } from './sand.js';

/** Measures of the body in metres. A ring is one plate of armour; the head ends at the neck. */
export const RINGS = 34, GAP = 2.9, HEAD = 9, LENGTH = HEAD + RINGS * GAP;
/** Half the thickness of the body, d metres behind the tip. */
export const girth = (d) => { const x = (d - HEAD) / (LENGTH - HEAD); return x < 0 ? 4.3 : 4.15 + 0.75 * Math.sin(Math.min(1, x * 3.2) * 1.5708) - 4.1 * Math.max(0, (x - 0.42) / 0.58) ** 1.7; };
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Yv = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), U = new THREE.Vector3();

export function worm(low, parts) {
  const root = new THREE.Group(), mk = () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; root.add(b); return b; }, flesh = Array.from({ length: RINGS + 1 }, mk), shell = Array.from({ length: RINGS }, mk), head = mk(), jaws = [0, 1, 2, 3].map(mk), list = [...flesh, ...shell, head, ...jaws];
  const { body, skull, mats } = parts(list.length, { flesh: 0, shell: RINGS + 1, head: RINGS * 2 + 1 }, { RINGS, GAP, HEAD, girth, JAWS }), inv = list.map((b, i) => { const m = new THREE.Matrix4(); if (i <= RINGS) m.setPosition(0, 0, -i * GAP); else if (i <= RINGS * 2) m.setPosition(0, 0, -(i - RINGS - 1 + 0.5) * GAP); return m.invert(); });
  const sk = new THREE.Skeleton(list, inv), meshes = [new THREE.SkinnedMesh(body, mats[0]), new THREE.SkinnedMesh(skull, mats[1])]; for (const m of meshes) { m.castShadow = !low; m.receiveShadow = true; m.frustumCulled = false; m.bind(sk, new THREE.Matrix4()); root.add(m); }
  const N = RINGS + 3, cur = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), u: new THREE.Vector3(0, 1, 0) })), old = cur.map((c) => ({ p: c.p.clone(), u: c.u.clone() })), now = cur.map((c) => ({ p: c.p.clone(), u: c.u.clone() }));
  const spine = new Spine(170), R = { root, mat: mats[0], mats, spine, sand: new Sand(low), spheres: [], height: 24, free: true, meshes, cur, gape: 0.05, heat: 0, throat: 0, bristle: 0, wave: 0, gulp: -1, off: new Float32Array(RINGS), jolt: new Float32Array(RINGS + 1), lift: 0, aim: new THREE.Vector3(0, 0, 0), aimK: 0, hold: () => {} };
  /** Reads the body from its track once per step. Entry 0 is the tip, 1 the neck, then every joint between two rings. */
  R.read = (snap) => { for (let i = 0; i < N; i++) { const c = cur[i], o = old[i]; if (!snap) { o.p.copy(c.p); o.u.copy(c.u); } spine.at(i ? HEAD + (i - 1) * GAP : 0, c.p, c.u); if (snap) { o.p.copy(c.p); o.u.copy(c.u); } } };
  const frame = (b, p, fwd, up, sx, sy) => { Z.copy(fwd).normalize(); X.crossVectors(up, Z).normalize(); Yv.crossVectors(Z, X); M.makeBasis(X, Yv, Z).scale(S.set(sx, sy, 1)); M.setPosition(p); b.matrix.copy(M); b.matrixWorldNeedsUpdate = true; };
  R.place = (e, at, back, t, alpha = 1) => {
    for (let i = 0; i < N; i++) { now[i].p.lerpVectors(old[i].p, cur[i].p, alpha); now[i].u.lerpVectors(old[i].u, cur[i].u, alpha); }
    const swell = (i) => { const d = i / RINGS, g = R.gulp >= 0 ? Math.exp(-(((d - R.gulp) / 0.05) ** 2)) * 0.2 : 0; return 1 + 0.028 * Math.sin(i * 0.95 + R.wave) + g - (R.jolt[Math.min(RINGS, i)] ?? 0) * 0.07; };
    for (let i = 0; i <= RINGS; i++) { const c = now[i + 1], a = now[i], b = now[Math.min(N - 1, i + 2)], k = swell(i) * (R.hide?.(c.p) ?? 1); frame(flesh[i], c.p, O.copy(a.p).sub(b.p), c.u, k, k); }
    for (let i = 0; i < RINGS; i++) { const a = now[i + 1], b = now[i + 2]; P.copy(a.p).add(b.p).multiplyScalar(0.5); O.copy(a.p).sub(b.p); const rise = R.bristle * (0.55 + 0.45 * Math.sin(i * 0.7 - t * 9)), k = R.off[i] ? 1e-3 : (0.5 * (swell(i) + swell(i + 1)) + rise * 0.055 + R.jolt[i] * 0.05) * (R.hide?.(P) ?? 1); frame(shell[i], P, O, U.copy(a.u).add(b.u), k, k); }
    const n = now[1], kh = R.hide?.(n.p) ?? 1; O.copy(now[0].p).sub(n.p).normalize(); if (R.aimK > 0) O.lerp(R.aim, R.aimK * 0.8).normalize(); frame(head, n.p, O, n.u, kh, kh);
    // four jaws of unequal size: the shovel above, one at each side, a short one below
    const g = R.gape, sh = R.shiver ? Math.sin(t * 47) * 0.02 * R.shiver : 0; for (let j = 0; j < 4; j++) { const J = JAWS[j], b = jaws[j]; b.matrix.compose(P.fromArray(J.at), Q.setFromEuler(E.set(J.open[0] * (g + sh) + J.open[0] * 0.03 * Math.sin(t * 2.1 + j), J.open[1] * (g + sh), 0)), S.set(1, 1, 1)); b.matrix.premultiply(head.matrix); b.matrixWorldNeedsUpdate = true; }
    mats[1].emissive.copy(mats[0].emissive); mats[1].emissiveIntensity = mats[0].emissiveIntensity; R.sand.render(t);
    for (const m of mats) { const u = m.userData; if (u.t) u.t.value = t; if (u.throat) u.throat.value = R.throat; if (u.heat) u.heat.value.set(R.heat, R.wave, R.gulp, 0); }
  };
  R.dispose = () => { root.removeFromParent(); sk.dispose(); R.sand.dispose(); for (const m of mats) m.dispose(); };
  return R;
}
/** Hinges of the jaws, measured from the neck, and how far each swings when the mouth is wide open. */
export const JAWS = [{ at: [0, 2.1, 2.6], open: [-0.95, 0] }, { at: [2.3, -0.2, 2.8], open: [0.1, 0.92] }, { at: [-2.3, -0.2, 2.8], open: [0.1, -0.92] }, { at: [0, -2.0, 2.6], open: [0.8, 0] }];

/** A plain body of tubes and cones, for when the sculpted one could not be loaded. */
export function plainParts(low) {
  return (count, at) => {
    const P = [], N = [], C = [], I = [], SI = [], SW = [], put = (x, y, z, c, b0, b1 = b0, w = 0) => { P.push(x, y, z); C.push(...c); SI.push(b0, b1, 0, 0); SW.push(1 - w, w, 0, 0); return P.length / 3 - 1; }, A = low ? 20 : 40, tube = (rows, col) => { let last = null; for (const [z, r, b0, b1, w, k] of rows) { const base = []; for (let j = 0; j <= A; j++) { const an = (j / A) * 6.2832, q = k ? 1 + k * (Math.abs(((j / A) * 9) % 1 - 0.5) < 0.42 ? 0 : -1) : 1; base.push(put(Math.sin(an) * r * q, Math.cos(an) * r * q, z, col, b0, b1, w)); } if (last) for (let j = 0; j < A; j++) I.push(last[j], base[j], last[j + 1], last[j + 1], base[j], base[j + 1]); last = base; } };
    for (let i = 0; i < RINGS; i++) { const r0 = girth(HEAD + i * GAP), r1 = girth(HEAD + (i + 1) * GAP), rows = []; for (let k = 0; k <= 6; k++) { const w = k / 6; rows.push([-(i + w) * GAP, (r0 + (r1 - r0) * w) * (0.9 + 0.03 * Math.cos(w * 12.566)), at.flesh + i, at.flesh + i + 1, w, 0]); } tube(rows, [0.42, 0.25, 0.19]); const b = at.shell + i, z = (w) => -(i + w) * GAP; tube([[z(0.02), r0 * 0.93, b, b, 0, 0], [z(0.2), r0 * 1.0, b, b, 0, 0.02], [z(0.7), (r0 + r1) * 0.51, b, b, 0, 0.03], [z(1.12), r1 * 1.05, b, b, 0, 0.04], [z(1.14), r1 * 0.97, b, b, 0, 0]], [0.5, 0.38, 0.26]); }
    const make = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex([...I]); g.computeVertexNormals(); P.length = C.length = I.length = SI.length = SW.length = N.length = 0; return g; }, body = make();
    tube([[0, 4.1, at.head, at.head, 0, 0], [2, 4.2, at.head, at.head, 0, 0], [3, 3.6, at.head, at.head, 0, 0], [3.2, 2.9, at.head, at.head, 0, 0], [-1, 2.2, at.head, at.head, 0, 0]], [0.4, 0.3, 0.2]); JAWS.forEach((J, j) => { const b = at.head + 1 + j, ax = j === 0 ? [0, 1] : j === 3 ? [0, -1] : j === 1 ? [1, 0] : [-1, 0], L = [6.4, 5.2, 5.2, 4.2][j]; let last = null; for (let k = 0; k <= 6; k++) { const t = k / 6, r = 3.3 * (1 - t * 0.72), base = []; for (let q = 0; q <= 8; q++) { const an = Math.atan2(ax[0], ax[1]) + ((q / 8) * 2 - 1) * 0.75; base.push(put(Math.sin(an) * r - J.at[0] + (J.at[0] ? ax[0] * 0.5 : 0), Math.cos(an) * r - J.at[1] + (J.at[1] ? ax[1] * 0.5 : 0), t * L, [0.55, 0.42, 0.3], b)); } if (last) for (let q = 0; q < 8; q++) I.push(last[q], last[q + 1], base[q], last[q + 1], base[q + 1], base[q]); last = base; } });
    const skull = make(), m = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }); return { body, skull, mats: [m(), m()] };
  };
}
