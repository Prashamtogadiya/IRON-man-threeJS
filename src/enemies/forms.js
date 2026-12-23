import * as THREE from 'three';
import { part, clamp } from '../core/util.js';
import { blade } from '../player/plates.js';
import { vael } from './vael.js';
import { rig, rock, cone, crest, skitter, brute, drake, wraith } from './models.js';
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), oct = (r) => new THREE.OctahedronGeometry(r), cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n), ball = (r) => new THREE.SphereGeometry(r, 9, 7);

/** Wasp built from blades: small, quick, always in a flock. */
function stinger(world) {
  const R = rig(world), cr = crest(world, [[0, 0.3, 0.05, 0.42, -0.4]]), b = R.node(R.root, 0, 0, 0, [...cr.P,
    blade([[0.75, 0.02], [0.45, 0.26], [0, 0.32], [-0.35, 0.16], [-0.3, -0.12], [0.35, -0.16]], 0.42, 0, [0, 0, 0], [0, 0, 0], 0.07), blade([[1.1, -0.02], [0.72, 0.2], [0.5, 0.14], [0.52, -0.13], [0.85, -0.14]], 0.34, 1, [0, 0.03, 0], [0, 0, 0], 0.05),
    blade([[-0.3, 0.1], [-0.75, 0.26], [-1.15, 0.05], [-1, -0.22], [-0.5, -0.2]], 0.4, 0, [0, 0, 0], [0, 0, 0], 0.08), part(cone(0.1, 1, 5), 2, [0, -0.12, -1.55], [-1.9, 0, 0]), ...[1, -1].flatMap((s) => [part(cone(0.05, 0.5, 4), 2, [s * 0.12, -0.12, 1.15], [1.9, 0, -s * 0.3]), part(cone(0.05, 0.75, 4), 1, [s * 0.24, -0.4, 0.1], [2.6, 0, s * 0.5]), part(cone(0.05, 0.75, 4), 1, [s * 0.24, -0.38, -0.2], [3.4, 0, s * 0.5])])],
  [...cr.L, ...[1, -1].map((s) => part(ball(0.09), 0, [s * 0.16, 0.12, 0.86], [0, 0, 0], [0.7, 1, 1.4])), part(ball(0.19), 0, [0, 0.02, -0.82], [0, 0, 0], [1.15, 0.8, 1.2])]);
  const wings = [1, -1].map((s) => ({ s, n: R.node(b, s * 0.16, 0.26, 0.05, [blade([[0.28, 0], [0.1, 1.5], [-0.12, 1.62], [-0.3, 0.9], [-0.2, 0]], 0.02, 2, [0, 0, 0], [0, 0, -s * 1.25], 0.005), blade([[-0.2, 0], [-0.55, 1.05], [-0.78, 1.0], [-0.5, 0]], 0.02, 2, [0, -0.02, 0], [0, 0, -s * 1.35], 0.005)]) }));
  R.anim = (t, e) => { const f = Math.sin(t * 62) * 0.55; wings.forEach(({ s, n }) => { n.rotation.z = s * (f + (e.wind > 0 ? 0.5 : 0.1)); n.rotation.y = e.state === 'dive' ? s * 0.5 : 0; }); b.rotation.x = e.wind > 0 ? -0.5 : clamp(-e.vel.y * 0.03, -0.7, 0.7); b.rotation.z = Math.sin(t * 3 + e.orbit) * 0.15; };
  R.spheres = [[0, 0, 0.1, 0.75], [0, 0, -0.85, 0.5]]; R.height = 0.8; return R;
}
const leg4 = (R, S, list, up, lo) => list.map(([x, y, z, i]) => { const th = R.node(S, x, y, z, up(Math.sign(x))), sh = R.node(th, 0, -1.25, 0, lo(Math.sign(x))); return { th, sh, i }; });
/** Diagonal trot; calls onStep on heavy animals. */
function gait(legs, st, e, dt, rate, amp) { const mv = Math.min(1, e.spd / 4), was = st.p; st.p += dt * Math.min(e.spd, 26) * rate; if (Math.floor(st.p / Math.PI) !== Math.floor(was / Math.PI) && mv > 0.4) e.onStep?.(); for (const { th, sh, i } of legs) { const a = st.p + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.5 : 0); th.rotation.x = -Math.sin(a) * amp * mv + (e.air ? 0.5 : 0); sh.rotation.x = Math.max(0, Math.cos(a)) * amp * 1.5 * mv + 0.12; } return mv; }

/** Armoured ram: all shoulder and horn. */
function gorehorn(world) {
  const R = rig(world), S = new THREE.Group(); R.root.add(S); const cr = crest(world, [[0.5, 1.5, 0.3, 1.2], [-0.5, 1.5, 0.3, 1.2], [0.42, 1.3, -0.8, 1.1], [-0.42, 1.3, -0.8, 1.1], [0, 1.2, -1.7, 0.9, -0.8]]);
  const b = R.node(S, 0, 2.5, 0, [...cr.P, part(rock(1.3, 71), 0, [0, 0.35, 0.75], [0, 0, 0], [1.05, 1.05, 1.1]), part(rock(1.05, 72), 0, [0, 0, -1.1], [0, 0, 0], [0.95, 0.9, 1.3]), ...[0, 1, 2, 3].map((i) => blade([[0.75, 0], [0.35, 0.55], [-0.75, 0.5], [-0.95, 0.12], [-0.4, -0.05]], 2 - i * 0.28, 2 - (i % 2), [0, 1.15 - i * 0.2, 1 - i * 0.85], [0.1, 0, 0], 0.1)), ...[1, -1].map((s) => blade([[1.1, -0.2], [0.8, 0.8], [-0.3, 0.9], [-0.6, 0], [0.2, -0.6]], 0.26, 1, [s * 1.3, 0.3, 0.8], [0, 0, s * 0.18], 0.09))],
    [...cr.L, ...[1, -1].map((s) => part(box(0.07, 0.12, 1.5), 0, [s * 1.02, 0.05, -1], [0.1, s * 0.1, 0])), part(oct(0.42), 0, [0, 0.25, -2.35], [0, 0, 0], [1, 1, 0.6])]);
  const head = R.node(b, 0, 0.25, 1.9, [part(rock(0.75, 73), 1, [0, 0, 0.35], [0, 0, 0], [0.95, 0.9, 1.25]), blade([[1.35, -0.35], [0.9, 0.35], [-0.1, 0.72], [-0.35, 0.2], [0.5, -0.45]], 1.05, 2, [0, 0.12, 0.25], [0, 0, 0], 0.12), ...[1, -1].flatMap((s) => [part(cyl(0.2, 0.34, 1, 7), 2, [s * 0.95, 0.35, 0.35], [0.5, 0, -s * 1.25]), part(cyl(0.12, 0.2, 0.95, 7), 2, [s * 1.45, 0.62, 0.85], [1.15, 0, -s * 0.35]), part(cone(0.12, 1.25, 7), 2, [s * 1.42, 0.78, 1.8], [1.5, 0, s * 0.18]), part(cone(0.09, 0.6, 5), 2, [s * 0.4, -0.45, 1.1], [0.7, 0, 0])])],
    [...[1, -1].map((s) => part(ball(0.12), 0, [s * 0.5, 0.2, 0.95], [0, 0, s * 0.4], [1, 0.6, 1]))]);
  const legs = leg4(R, S, [[0.95, 2.4, 1.05, 0], [-0.95, 2.4, 1.05, 1], [0.8, 2.3, -1.6, 3], [-0.8, 2.3, -1.6, 2]], (s) => [part(rock(0.55, 74 + s), 0, [0, -0.45, 0], [0, 0, 0], [0.8, 1.5, 0.95])], (s) => [part(rock(0.38, 76 + s), 1, [0, -0.4, 0.03], [0, 0, 0], [0.85, 1.6, 0.85]), blade([[0.42, -0.2], [0.2, 0.15], [-0.3, 0.15], [-0.32, -0.2]], 0.62, 2, [0, -0.85, 0.05], [0, 0, 0], 0.06)]), st = { p: 0 };
  R.anim = (t, e, dt) => { gait(legs, st, e, dt, 0.42, e.state === 'charge' ? 0.95 : 0.6); const w = Math.max(0, e.wind ?? 0), run = e.state === 'charge' ? 1 : 0; b.position.y = 2.5 + Math.abs(Math.sin(st.p)) * 0.12 * Math.min(1, e.spd / 6) - w * 0.35; b.rotation.x = w * 0.16 + run * 0.1; head.rotation.x = 0.1 + w * 0.75 + run * 0.55 + (e.stun > 0 ? 0.5 + Math.sin(t * 5) * 0.1 : 0); head.rotation.y = e.stun > 0 ? Math.sin(t * 7) * 0.35 : Math.sin(t * 0.8) * 0.15 * (1 - w); if (w > 0) legs[0].th.rotation.x = -Math.max(0, Math.sin(t * 13)) * 0.9; };
  R.spheres = [[0, 2.8, 0.7, 1.55], [0, 2.4, -1.2, 1.3], [0, 2.8, 2.5, 0.95], [0, 2.75, -2.5, 0.75]]; R.weak = 3; R.height = 4.4; R.hand = [0, 3, 3.6]; return R;
}
/** Walking missile battery. The rack on its back is the weak point. */
function siege(world) {
  const R = rig(world), S = new THREE.Group(); R.root.add(S); const cr = crest(world, [[1.55, 1, 0.9, 1.1, 0], [-1.55, 1, 0.9, 1.1, 0], [1.6, 0.9, -1, 1.1, -0.3], [-1.6, 0.9, -1, 1.1, -0.3]]);
  const petals = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * 6.283 + 0.39; return blade([[1.1, -0.35], [0.65, 0.5], [-0.35, 0.95], [-0.5, 0.35], [0.45, -0.45]], 1.35, i % 2 ? 0 : 2, [Math.sin(a) * 1.35, 0.35, Math.cos(a) * 1.35], [0, a, 0], 0.1); });
  const b = R.node(S, 0, 2.6, 0, [...cr.P, part(rock(1.75, 81), 1, [0, 0, 0], [0, 0, 0], [1.1, 0.62, 1.15]), ...petals, part(cyl(1.15, 1.35, 0.7, 8), 0, [0, 1.15, 0])], [...cr.L, part(new THREE.TorusGeometry(1.72, 0.05, 5, 24), 0, [0, 0.02, 0], [Math.PI / 2, 0, 0], [1.08, 1.08, 1])]);
  const rack = R.node(b, 0, 1.35, 0, [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 6.283; return part(cyl(0.34, 0.3, 1.25, 8), i % 2, [Math.sin(a) * 0.68, 0.45, Math.cos(a) * 0.68], [Math.cos(a) * 0.16, 0, -Math.sin(a) * 0.16]); }), [...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 6.283; return part(new THREE.CircleGeometry(0.26, 10).rotateX(-Math.PI / 2), 0, [Math.sin(a) * 0.79, 1.1, Math.cos(a) * 0.79], [Math.cos(a) * 0.16, 0, -Math.sin(a) * 0.16]); }), part(ball(0.3), 0, [0, 0.55, 0])]);
  const head = R.node(b, 0, -0.1, 1.95, [part(rock(0.6, 83), 0, [0, 0, 0.25], [0, 0, 0], [0.95, 0.8, 1.15]), blade([[1, -0.3], [0.7, 0.3], [-0.2, 0.55], [-0.3, 0]], 0.85, 2, [0, 0.1, 0.2], [0, 0, 0], 0.08)], [1, -1].map((s) => part(ball(0.1), 0, [s * 0.36, 0.1, 0.8])));
  const legs = leg4(R, S, [[1.75, 2.45, 1.15, 0], [-1.75, 2.45, 1.15, 1], [1.75, 2.45, -1.25, 3], [-1.75, 2.45, -1.25, 2]], (s) => [part(rock(0.65, 85 + s), 0, [s * 0.12, -0.35, 0], [0, 0, 0], [1, 1.35, 1])], (s) => [part(rock(0.56, 87 + s), 1, [s * 0.12, -0.45, 0], [0, 0, 0], [1, 1.35, 1]), part(cyl(0.6, 0.72, 0.35, 7), 2, [s * 0.12, -1.02, 0.05])]), st = { p: 0 };
  R.anim = (t, e, dt) => { gait(legs, st, e, dt, 0.55, 0.42); const w = Math.max(0, e.wind ?? 0); b.position.y = 2.6 + Math.abs(Math.sin(st.p)) * 0.1 * Math.min(1, e.spd / 3) - w * 0.55; rack.position.y = 1.0 + w * 0.75; rack.rotation.y = t * (0.3 + w * 4); rack.scale.setScalar(1 + w * 0.12); head.rotation.x = -w * 0.5; b.rotation.z = Math.sin(st.p) * 0.03; };
  R.spheres = [[0, 2.7, 0, 2.2], [0, 2.5, 2.2, 0.85], [0, 4.4, 0, 1.25]]; R.weak = 2; R.height = 5.4; R.hand = [0, 5.4, 0]; return R;
}
/** Tall, thin and patient. Throws a barbed harpoon and reels in. */
function harrower(world) {
  const R = rig(world), S = new THREE.Group(); R.root.add(S); const cr = crest(world, [[0.62, 1.55, -0.1, 0.85, -0.2], [-0.62, 1.55, -0.1, 0.85, -0.2], [0, 1.5, -0.4, 1, -0.9]]);
  const b = R.node(S, 0, 3.35, 0, [...cr.P, part(rock(0.42, 101), 1, [0, 0, 0], [0, 0, 0], [1.1, 0.8, 0.9]), part(cyl(0.2, 0.3, 0.9, 6), 0, [0, 0.5, 0]), ...[0, 1, 2].flatMap((i) => [1, -1].map((s) => part(cone(0.07, 0.7 - i * 0.1, 4), 2, [s * 0.3, 0.55 + i * 0.27, 0.22], [1.3, 0, -s * 1]))), blade([[0.4, 0], [0.45, 0.55], [0, 0.85], [-0.42, 0.6], [-0.3, 0]], 1.05, 0, [0, 0.95, 0], [0, 0, 0], 0.09), ...[1, -1].map((s) => blade([[0.35, -0.2], [0.3, 0.35], [-0.25, 0.5], [-0.4, -0.1]], 0.45, 2, [s * 0.78, 1.5, 0], [0, 0, -s * 0.35], 0.07))],
    [...cr.L, part(oct(0.24), 0, [0, 1.35, 0.42], [0, 0, 0], [0.8, 1.6, 0.6])]);
  const head = R.node(b, 0, 1.95, 0.15, [blade([[0.42, -0.5], [0.4, 0.15], [0, 0.62], [-0.5, 0.55], [-0.25, -0.05], [0.12, -0.35]], 0.42, 2, [0, 0, 0], [0, 0, 0], 0.07), ...[1, -1].map((s) => part(cone(0.07, 1.1, 5), 1, [s * 0.24, 0.6, -0.3], [-0.8, 0, -s * 0.3]))], [1, -1].map((s) => part(box(0.05, 0.2, 0.04), 0, [s * 0.12, 0.05, 0.42], [0, 0, s * 0.5])));
  const arm = (s) => { const up = R.node(b, s * 0.85, 1.45, 0, [part(cyl(0.13, 0.17, 1.4, 6), 0, [0, -0.7, 0])]), fo = R.node(up, 0, -1.4, 0, [part(cyl(0.1, 0.14, 1.5, 6), 1, [0, -0.7, 0]), ...(s > 0 ? [blade([[0.3, -1.3], [0.6, -1.9], [0.15, -2.5], [-0.1, -1.95], [-0.1, -1.3]], 0.12, 2, [0, 0, 0], [0, 0, 0], 0.03), blade([[-0.3, -1.3], [-0.55, -1.8], [-0.12, -2.4], [0.1, -1.9], [0.1, -1.3]], 0.12, 2, [0, 0, 0], [0, 0, 0], 0.03)] : [0, 1, 2].map((i) => blade([[0.05, 0], [0.12, -0.9], [0.5, -1.5], [-0.05, -1], [-0.1, 0]], 0.05, 2, [(i - 1) * 0.13, -1.35, 0], [0, 0, (i - 1) * -0.2], 0.01)))], s > 0 ? [part(oct(0.16), 0, [0, -1.35, 0])] : null); return { up, fo, s }; };
  const arms = [arm(1), arm(-1)], legs = [1, -1].map((s, i) => { const th = R.node(S, s * 0.34, 3.3, 0, [part(cyl(0.17, 0.24, 1.7, 6), 0, [0, -0.75, 0.28], [-0.4, 0, 0])]), sh = R.node(th, 0, -1.45, 0.58, [part(cyl(0.1, 0.16, 1.5, 6), 1, [0, -0.55, -0.35], [0.6, 0, 0]), part(cyl(0.08, 0.1, 0.85, 6), 0, [0, -1.4, -0.6], [-0.35, 0, 0]), blade([[0.55, 0], [0.1, 0.16], [-0.2, 0.1], [-0.2, 0]], 0.3, 2, [0, -1.82, -0.35], [0, 0, 0], 0.03)]); return { th, sh, i }; }), st = { p: 0 };
  R.anim = (t, e, dt) => { const mv = Math.min(1, e.spd / 4); st.p += dt * e.spd * 0.62; legs.forEach(({ th, sh, i }) => { const a = st.p + i * Math.PI; th.rotation.x = -Math.sin(a) * 0.65 * mv; sh.rotation.x = Math.max(0, Math.cos(a)) * 0.7 * mv; }); const w = Math.max(0, e.wind ?? 0), pull = e.state === 'reel' ? 1 : 0; b.position.y = 3.35 + Math.abs(Math.cos(st.p)) * 0.12 * mv - w * 0.3; b.rotation.x = 0.2 + mv * 0.15 - w * 0.25 - pull * 0.3; b.rotation.y = -w * 0.5; arms[0].up.rotation.x = -0.3 - w * 2.3 - pull * 1.25 + Math.sin(st.p) * 0.4 * mv; arms[0].fo.rotation.x = -0.4 - w * 0.3 + pull * (0.2 + Math.sin(t * 16) * 0.25); arms[1].up.rotation.x = -0.3 - Math.sin(st.p) * 0.4 * mv - pull * 1.1; arms[1].fo.rotation.x = -0.7; arms.forEach(({ up, s }) => (up.rotation.z = s * 0.16)); head.rotation.y = Math.sin(t * 1.3) * 0.2 * (1 - w); };
  R.spheres = [[0, 4.4, 0.1, 0.95], [0, 2.4, 0.1, 0.9], [0, 5.6, 0.25, 0.65]]; R.weak = 2; R.height = 6.1; R.hand = [1.1, 5.4, 0.9]; return R;
}
/** Floating core inside turning rings. Shields everything near it. */
function warden(world) {
  const R = rig(world), b = R.node(R.root, 0, 0, 0, [part(rock(0.55, 111), 1, [0, 0, 0], [0, 0, 0], [1, 1.25, 1]), ...[0, 1, 2, 3].map((i) => part(cone(0.13, 1.25, 4), 2, [Math.sin(i * 1.571) * 0.42, 0.95, Math.cos(i * 1.571) * 0.42], [Math.cos(i * 1.571) * 0.3, 0, -Math.sin(i * 1.571) * 0.3])), part(cone(0.3, 1.7, 5), 2, [0, -1.3, 0], [Math.PI, 0, 0])], [part(oct(0.52), 0, [0, 0, 0.32], [0, 0, 0], [0.8, 1, 0.7])]);
  const rings = [1.35, 1.8].map((r, k) => R.node(R.root, 0, 0, 0, Array.from({ length: 5 + k }, (_, i) => { const a = (i / (5 + k)) * 6.283; return blade([[0.2, -0.42 * r], [0.2, 0.42 * r], [-0.05, 0.5 * r], [-0.05, -0.5 * r]], 0.16, k ? 2 : 0, [Math.cos(a) * r, 0, Math.sin(a) * r], [Math.PI / 2, 0, a + Math.PI / 2 - Math.PI / 2], 0.04); }), [part(new THREE.TorusGeometry(r, 0.035, 5, 30), 0, [0, 0, 0], [Math.PI / 2, 0, 0])]));
  R.anim = (t, e) => { const w = Math.max(0, e.wind ?? 0); rings[0].rotation.set(0.5 + Math.sin(t * 0.7) * 0.3, t * 1.5, 0); rings[1].rotation.set(-0.35, -t * 1.1, Math.cos(t * 0.6) * 0.4); rings.forEach((n) => n.scale.setScalar(1 + w * 0.35)); b.position.y = Math.sin(t * 1.9) * 0.15; b.rotation.y = Math.sin(t) * 0.3; };
  R.spheres = [[0, 0, 0, 1.75], [0, 0, 0, 0.95]]; R.weak = 1; R.height = 2; return R;
}
/** Sky serpent. The body follows the exact path of the head, so it threads between buildings. */
const SEG = 13, GAP = 3.5;
function leviathan(world) {
  const R = rig(world), k = 1.9, cr = crest(world, [[0.5, 1.2, -0.6, 1.3, -0.8], [-0.5, 1.2, -0.6, 1.3, -0.8], [0, 1.35, -0.2, 1.5, -0.8]]), G = (n) => { n.scale.setScalar(k); return n; };
  const head = G(R.node(R.root, 0, 0, 0, [...cr.P, part(rock(1, 121), 0, [0, 0.35, 0], [0, 0, 0], [1, 0.85, 1.35]), blade([[2.6, 0.05], [1.9, 0.6], [0.4, 1.1], [-0.9, 1], [-1.1, 0.3], [1, 0]], 1.35, 1, [0, 0.12, 0], [0, 0, 0], 0.14), ...[1, -1].flatMap((s) => [part(cone(0.24, 2.6, 6), 2, [s * 0.85, 0.95, -1.1], [-1.25, 0, -s * 0.35]), blade([[0.8, 0], [0.2, 0.9], [-1.4, 1.5], [-0.8, 0.1]], 0.1, 2, [s * 0.95, 0.1, -0.6], [0, 0, -s * 1], 0.03), ...[0, 1, 2, 3].map((i) => part(cone(0.09, 0.55, 4), 2, [s * (0.56 - i * 0.07), -0.05, 0.9 + i * 0.4], [Math.PI, 0, 0]))])], [...cr.L, ...[1, -1].map((s) => part(ball(0.17), 0, [s * 0.68, 0.62, 0.95], [0, 0, s * 0.3], [0.8, 0.7, 1.6])), part(ball(0.36), 0, [0, -0.02, 0.5], [0, 0, 0], [1, 0.5, 1.8])]));
  const jaw = R.node(head, 0, -0.12, 0.1, [blade([[2.25, 0.02], [0.4, 0.1], [-0.3, -0.1], [0.3, -0.42], [1.7, -0.3]], 1.05, 0, [0, 0, 0], [0, 0, 0], 0.09), ...[1, -1].flatMap((s) => [0, 1, 2].map((i) => part(cone(0.08, 0.5, 4), 2, [s * (0.44 - i * 0.06), 0.2, 0.9 + i * 0.45])))]);
  const segs = Array.from({ length: SEG }, (_, i) => { const f = 1 - (i / SEG) * 0.72, fin = i % 3 === 1; return G(R.node(R.root, 0, 0, 0, [part(rock(0.95 * f, 130 + (i % 4), 2), i % 2, [0, 0, 0], [0, 0, 0], [1, 0.92, 1.35]), blade([[0.9 * f, 0.2 * f], [0.3 * f, 1.15 * f], [-1.1 * f, 1.3 * f], [-0.9 * f, 0.3 * f]], 0.9 * f, 2, [0, 0.05, 0], [0, 0, 0], 0.08 * f), part(cone(0.2 * f, 1.5 * f, 5), 2, [0, 1.35 * f, -0.4 * f], [-0.75, 0, 0]), ...(fin ? [1, -1].map((s) => blade([[0.7 * f, 0], [0.1, 2.1 * f], [-1.2 * f, 2.6 * f], [-0.6 * f, 0]], 0.07, 1, [s * 0.75 * f, 0, 0], [0, 0, -s * 1.35], 0.02)) : []), ...(i === SEG - 1 ? [blade([[0.3, 0], [-0.9, 1.6], [-2.4, 1.9], [-1.5, 0], [-2.4, -1.9], [-0.9, -1.6]], 0.1, 2, [0, 0, -0.4], [0, 0, 0], 0.03)] : [])], [part(box(1.7 * f, 0.09, 0.3), 0, [0, -0.25 * f, 0.55 * f]), ...(i % 4 === 2 ? [part(oct(0.42 * f), 0, [0, 0.2 * f, 0], [0, 0, 0], [2.6, 0.8, 0.8])] : [])])); });
  const D = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), P = Array.from({ length: SEG + 2 }, () => new THREE.Vector3());
  /** Point on the travelled path, d metres behind the head. */
  R.along = (path, head, d, out) => { let a = head, left = d; for (const p of path) { const l = a.distanceTo(p); if (l >= left) return out.copy(a).lerp(p, left / (l || 1)); left -= l; a = p; } return out.copy(a); };
  R.place = (e, headPos, back, t) => {
    const g = Math.max(0.01, e.dead ? Math.max(0.01, 1 - e.dead * 1.4) : e.grow); for (let i = 0; i <= SEG + 1; i++) R.along(e.path, headPos, i * GAP * 0.94 + back, P[i]);
    head.position.copy(P[0]); D.copy(e.vel); if (D.lengthSq() < 1) D.copy(P[0]).sub(P[1]); if (e.state === 'coil' || e.state === 'ray') D.set(Math.sin(e.yaw), e.look ?? 0, Math.cos(e.yaw)); head.quaternion.setFromRotationMatrix(M.lookAt(D.normalize(), R.zero, UP)); head.scale.setScalar(k * g);
    segs.forEach((s, i) => { s.position.copy(P[i + 1]); D.copy(P[i]).sub(P[Math.min(SEG + 1, i + 2)]); if (D.lengthSq() > 1e-4) s.quaternion.setFromRotationMatrix(M.lookAt(D.normalize(), R.zero, UP)); s.rotateZ(Math.sin(t * 1.4 - i * 0.5) * 0.3); s.scale.setScalar(k * g); });
    const w = Math.max(0, e.wind ?? 0); jaw.rotation.x = 0.12 + w * 0.6 + (e.state === 'ram' ? 0.45 : 0) + Math.sin(t * 1.7) * 0.05;
  };
  R.zero = new THREE.Vector3(); R.free = true; R.anim = () => {}; R.spheres = [[0, 0, 0, 2.4]]; R.seg = SEG; R.gap = GAP * 0.94; R.height = 3; return R;
}

/** r, hh: collision capsule. fly: moves freely. solid: blocks the player. boom: size of its last explosion. */
export const META = {
  skitter: { make: skitter, r: 0.75, hh: 0.12, boom: 2.5, mid: 1 }, stinger: { make: stinger, r: 0.8, fly: 1, boom: 2.2 }, drake: { make: drake, r: 1.8, fly: 1, boom: 7 }, wraith: { make: wraith, r: 1.5, fly: 1, boom: 6, up: 6 }, warden: { make: warden, r: 1.7, fly: 1, boom: 6, up: 14 },
  harrower: { make: harrower, r: 0.95, hh: 1.9, boom: 6 }, gorehorn: { make: gorehorn, r: 1.6, hh: 0.5, solid: 1, boom: 7 }, brute: { make: (w) => brute(w), r: 2.1, hh: 2, solid: 1, boom: 7 }, siege: { make: siege, r: 2.2, hh: 0.5, solid: 1, boom: 9 },
  vael: { make: vael, r: 0.85, fly: 1, boom: 9, boss: 1, up: 4 }, titan: { make: (w) => brute(w, true), r: 4.6, hh: 5, solid: 1, boom: 16, boss: 1 }, leviathan: { make: leviathan, r: 2.6, fly: 1, boom: 14, boss: 1, up: 40 },
};
/** Finished models are kept and reused. New ones are built one per tick while the rift opens, so a pack never stalls the game. */
export class Rigs {
  constructor() { this.free = {}; this.queue = []; }
  take(type, world) { const r = this.free[type]?.pop(); return r ?? this.make(type, world); }
  make(type, world) { const r = META[type].make(world); r.kind = type; r.root.visible = true; return r; }
  give(r) { r.root.removeFromParent(); r.root.scale.setScalar(1); r.mat.emissiveIntensity = 0; (this.free[r.kind] ??= []).push(r); }
  warm(type, n) { const have = (this.free[type]?.length ?? 0) + this.queue.filter((q) => q === type).length; for (let i = have; i < n; i++) this.queue.push(type); }
  tick(world) { const t = this.queue.shift(); if (t) (this.free[t] ??= []).push(this.make(t, world)); }
  clear() { for (const l of Object.values(this.free)) for (const r of l) r.dispose(); this.free = {}; this.queue.length = 0; }
}
