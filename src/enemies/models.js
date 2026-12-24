import * as THREE from 'three';
import { hide, flesh } from './flesh.js';

const TINT = {
  prime: { hide: [0x4d4a55, 0x2c2a33, 0x8a8191], glow: 0xb45cff }, neon: { hide: [0x262a4a, 0x15172c, 0x5b4f9a], glow: 0x39f0d8 },
  cinder: { hide: [0x3a2c28, 0x1e1715, 0x6d4a3a], glow: 0xff5a14 }, cryon: { hide: [0x7f9db3, 0x4a6478, 0xd2e4ee], glow: 0x5ad0ff },
  dune: { hide: [0x8a5f3c, 0x4f3423, 0xd9b27c], glow: 0xffb02e }, xanthe: { hide: [0x3d2f6b, 0x211a40, 0x7fd8c8], glow: 0xff4fc8 },
};
export const glowOf = (w) => TINT[w].glow;
/** A sculpted body from tools/foes.py on its bones. scale: how large the model stands in the game. */
export function beast(kind, world, scale = 1, grain = 1) {
  const { hide: pal, glow } = TINT[world], root = new THREE.Group(), S = new THREE.Group(); S.scale.setScalar(scale); root.add(S); const mat = hide(kind, pal, glow, { cinder: 11, cryon: 9, dune: 5 }[world] ?? 9, grain), B = flesh(kind, S, mat);
  return { root, S, mat, B, glow, dispose() { B.mesh.skeleton.dispose(); mat.dispose(); root.removeFromParent(); } };
}
export function brute(world, big = false) {
  const k = big ? 2.35 : 1, R = beast(big ? 'titan' : 'brute', world, k, big ? 1.7 : 1), { pelvis, torso, head, ...B } = R.B, two = (n) => [B[n], B[n + 'R']], sides = [1, -1].map((s, i) => ({ s, up: two('up')[i], fo: two('fo')[i], ha: two('ha')[i], th: two('th')[i], sh: two('sh')[i], ft: two('ft')[i] }));
  let ph = 0, last = 0, lean = 0;
  R.anim = (t, e, dt) => {
    const mv = Math.min(1, e.spd / 3), prev = ph; ph += dt * e.spd * (0.62 / k); if (Math.floor(ph / Math.PI) !== Math.floor(prev / Math.PI) && mv > 0.4 && t - last > 0.2) { last = t; e.onStep?.(); }
    const w = e.wind ?? 0, up0 = Math.max(0, w), hit = w < 0 ? 1 : 0, br = Math.sin(t * (big ? 1.1 : 1.8)); lean += ((e.stun > 0 ? 0.5 : 0) - lean) * Math.min(1, dt * 5); // wind-up 0..1, then -1 at the hit
    for (const { th, sh, ft, s } of sides) { const p = ph + (s > 0 ? 0 : Math.PI), a = Math.sin(p), lift = Math.max(0, Math.cos(p)); th.rotation.x = -a * 0.55 * mv - (e.air ? 0.7 : 0) - 0.12 * (1 - mv) * (1 + hit); th.rotation.z = s * 0.07; sh.rotation.x = lift * 0.85 * mv + (e.air ? 1 : 0) + 0.2 * (1 - mv) * (1 + hit); ft.rotation.x = -(th.rotation.x + sh.rotation.x) * (e.air ? 0.3 : 0.85) - lift * 0.25 * mv; }
    pelvis.position.y = 3.5 + Math.abs(Math.cos(ph)) * 0.16 * mv - hit * 0.5 - 0.06 * (1 - mv); pelvis.rotation.z = Math.sin(ph) * 0.05 * mv; torso.rotation.set(0.16 - w * 0.4 + lean + br * 0.012, Math.sin(ph) * 0.13 * mv, -Math.sin(ph) * 0.05 * mv); torso.scale.setScalar(1 + br * 0.012);
    for (const { up, fo, ha, s } of sides) { const a = Math.sin(ph + (s > 0 ? Math.PI : 0)), one = e.throwing && s > 0; up.rotation.x = w > 0 && !one ? -w * 2.7 : hit ? -0.9 : -a * 0.5 * mv + br * 0.03; up.rotation.z = s * (0.3 + (e.air ? 0.6 : 0) + br * 0.02); fo.rotation.x = -0.4 - up0 * 0.5 - Math.max(0, -a) * 0.25 * mv; ha.rotation.x = -0.15 - up0 * 0.5 + br * 0.05; }
    head.rotation.set(-0.12 + w * 0.25 - lean * 0.5 + br * 0.02, Math.sin(t * 0.9) * 0.18 * (1 - up0), Math.sin(t * 0.63) * 0.05);
  };
  R.spheres = [[0, 4.2, 0, 1.7], [0, 6.2, 0.1, 2.35], [0, 7.7, 0.9, 1.1], [2.5, 4.8, 0, 1.2], [-2.5, 4.8, 0, 1.2], [0, 1.8, 0, 1.6]].map((s) => s.map((x) => x * k)); R.weak = 2; R.height = 8.6 * k; R.hand = [2.4 * k, 8 * k, 0.6 * k]; return R;
}
