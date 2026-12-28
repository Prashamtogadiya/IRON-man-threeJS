import { react } from './react.js';
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { vael } from './vael.js';
import { beast, brute } from './models.js';
// Bodies come from tools/foes.py. Here they get their movement, the spheres that shots can hit, and their weak point.
const pair = (B, ...names) => [1, -1].map((s) => Object.assign({ s }, ...names.map((n) => ({ [n]: B[n + (s > 0 ? '' : 'R')] }))));

/** Six-legged hunter: small and quick. */
function skitter(world) {
  const R = beast('skitter', world), { b, head } = R.B, turn = [-0.55, 0, 0.5], legs = [0, 1, 2].flatMap((i) => pair(R.B, 'hip' + i, 'lo' + i).map((l) => ({ s: l.s, i, hip: l['hip' + i], lo: l['lo' + i] })));
  R.anim = (t, e) => {
    const mv = Math.min(1, e.spd / 4), w = Math.max(0, e.wind ?? 0); for (const { hip, lo, s, i } of legs) { const p = t * 17 + (i % 2 ? 0 : Math.PI) + (s > 0 ? 0 : Math.PI), up = Math.max(0, Math.sin(p)) * mv, idle = Math.sin(t * 1.7 + i * 2 + s) * 0.03; hip.rotation.set(0, s * turn[i] + Math.cos(p) * 0.38 * mv, s * (up * 0.42 + idle + (e.air ? 0.5 : 0) + w * (i ? -0.15 : 0.5))); lo.rotation.z = -s * (up * 0.35 + idle * 2 - (e.air ? 0.5 : 0) + w * (i ? -0.2 : 0.1)); }
    b.rotation.x = (e.air ? -0.35 : 0) - w * 0.25; b.position.y = 1.05 + Math.sin(t * 6) * 0.025 - w * 0.12; b.rotation.z = Math.sin(t * 8.5) * 0.05 * mv; head.rotation.set(Math.sin(t * 2.3) * 0.08 + w * 0.3, Math.sin(t * 1.4) * 0.25 * (1 - mv), 0);
  };
  R.spheres = [[0, 1.05, 0, 0.95]]; R.height = 1.8; return R;
}
/** Wasp: small, quick, always in a flock. */
function stinger(world) {
  const R = beast('stinger', world, 1, 1.2), { b, head, ab } = R.B, wings = pair(R.B, 'wing');
  R.anim = (t, e) => { const f = Math.sin(t * 62) * 0.55, w = Math.max(0, e.wind ?? 0), dive = e.state === 'dive' ? 1 : 0; wings.forEach(({ s, wing }) => wing.rotation.set(0, dive * s * 0.5, s * (0.12 + f + (e.wind > 0 ? 0.5 : 0.1)))); b.rotation.x = e.wind > 0 ? -0.5 : clamp(-e.vel.y * 0.03, -0.7, 0.7); b.rotation.z = Math.sin(t * 3 + e.orbit) * 0.15; ab.rotation.x = Math.sin(t * 5 + e.orbit) * 0.12 + w * 0.7 + dive * 0.5; head.rotation.set(-w * 0.3, Math.sin(t * 2.1 + e.orbit) * 0.3, 0); };
  R.spheres = [[0, 0, 0.1, 0.75], [0, 0, -0.85, 0.5]]; R.height = 0.8; return R;
}
const four = (B) => [...pair(B, 'th0', 'sh0').map((l, i) => ({ s: l.s, th: l.th0, sh: l.sh0, i })), ...pair(B, 'th1', 'sh1').map((l, i) => ({ s: l.s, th: l.th1, sh: l.sh1, i: 3 - i }))];
/** Diagonal trot; calls onStep on heavy animals. */
function gait(legs, st, e, dt, rate, amp) { const mv = Math.min(1, e.spd / 4), was = st.p; st.p += dt * Math.min(e.spd, 26) * rate; if (Math.floor(st.p / Math.PI) !== Math.floor(was / Math.PI) && mv > 0.4) e.onStep?.(); for (const { th, sh, i } of legs) { const a = st.p + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.5 : 0); const up = Math.max(0, Math.cos(a)); th.rotation.x = -Math.sin(a) * amp * mv + (e.air ? 0.5 : 0) - 0.06; sh.rotation.x = up * amp * 1.5 * mv + 0.08; } return mv; }

/** Armoured ram: all shoulder and horn. */
function gorehorn(world) {
  const R = beast('gorehorn', world), { b, chest, head, tail } = R.B, legs = four(R.B), st = { p: 0 };
  R.anim = (t, e, dt) => { gait(legs, st, e, dt, 0.42, e.state === 'charge' ? 0.95 : 0.6); const w = Math.max(0, e.wind ?? 0), run = e.state === 'charge' ? 1 : 0, mv = Math.min(1, e.spd / 6); b.position.y = 2.5 + Math.abs(Math.sin(st.p)) * 0.12 * mv - w * 0.35; b.rotation.set(w * 0.16 + run * 0.1 + Math.sin(st.p * 2) * 0.03 * mv, 0, Math.sin(st.p) * 0.04 * mv); chest.scale.setScalar(1 + Math.sin(t * (2 + w * 5)) * (0.012 + w * 0.02)); head.rotation.x = 0.2 + w * 0.65 + run * 0.45 + Math.sin(t * 1.3) * 0.03 + (e.stun > 0 ? 0.5 + Math.sin(t * 5) * 0.1 : 0); head.rotation.y = e.stun > 0 ? Math.sin(t * 7) * 0.35 : Math.sin(t * 0.8) * 0.15 * (1 - w); tail.rotation.set(Math.sin(t * 1.9) * 0.12 - run * 0.5, Math.sin(t * 2.6) * 0.4, 0); if (w > 0) legs[0].th.rotation.x = -Math.max(0, Math.sin(t * 13)) * 0.9; };
  R.spheres = [[0, 2.8, 0.7, 1.55], [0, 2.4, -1.2, 1.3], [0, 2.8, 2.5, 0.95], [0, 3.4, -2.0, 0.75]]; R.weak = 3; R.height = 4.4; R.hand = [0, 3, 3.6]; return R;
}
/** Walking missile battery. The vents on its back are the weak point. */
function siege(world) {
  const R = beast('siege', world), { b, rack, head } = R.B, legs = four(R.B), st = { p: 0 }; for (const { th, s, i } of legs) th.rotation.y = s * (i > 1 ? -0.5 : 0.5);
  R.anim = (t, e, dt) => { gait(legs, st, e, dt, 0.55, 0.42); const w = Math.max(0, e.wind ?? 0), mv = Math.min(1, e.spd / 3); b.position.y = 2.6 + Math.abs(Math.sin(st.p)) * 0.1 * mv - w * 0.45; rack.position.y = 1.1 + w * 0.35; rack.scale.set(1 + w * 0.1 + Math.sin(t * 1.6) * 0.015, 1 + w * 0.18, 1 + w * 0.1 + Math.sin(t * 1.6) * 0.015); rack.rotation.set(Math.sin(t * 41) * 0.02 * w, Math.sin(t * 0.7) * 0.05, Math.sin(t * 37) * 0.02 * w); head.rotation.set(-w * 0.5 + Math.sin(t * 1.1) * 0.05, Math.sin(t * 0.7) * 0.25 * (1 - w), 0); b.rotation.z = Math.sin(st.p) * 0.03; };
  R.spheres = [[0, 2.7, 0, 2.2], [0, 2.5, 2.2, 0.85], [0, 4.4, 0, 1.25]]; R.weak = 2; R.height = 5.4; R.hand = [0, 5.4, 0]; return R;
}
/** Tall, thin and patient. Throws a barbed harpoon and reels in. */
function harrower(world) {
  const R = beast('harrower', world), { b, head } = R.B, arms = pair(R.B, 'up', 'fo', 'ha'), legs = pair(R.B, 'th', 'sh', 'ft'), st = { p: 0 };
  R.anim = (t, e, dt) => {
    const mv = Math.min(1, e.spd / 4), w = Math.max(0, e.wind ?? 0), pull = e.state === 'reel' ? 1 : 0; st.p += dt * e.spd * 0.62; legs.forEach(({ th, sh, ft, s }, i) => { const a = st.p + i * Math.PI, up = Math.max(0, Math.cos(a)); th.rotation.set(-Math.sin(a) * 0.65 * mv, 0, s * 0.06); sh.rotation.set(up * 0.7 * mv, 0, -s * 0.06); ft.rotation.x = -(th.rotation.x + sh.rotation.x) * 0.8 + up * 0.35 * mv; });
    b.position.y = 3.35 + Math.abs(Math.cos(st.p)) * 0.12 * mv - w * 0.3; b.rotation.set(0.2 + mv * 0.15 - w * 0.25 - pull * 0.3 + Math.sin(t * 1.2) * 0.015, -w * 0.5, 0); const [l, r] = arms;
    l.up.rotation.x = -0.3 - w * 2.3 - pull * 1.25 + Math.sin(st.p) * 0.4 * mv; l.fo.rotation.x = -0.4 - w * 0.3 + pull * (0.2 + Math.sin(t * 16) * 0.25); r.up.rotation.x = -0.3 - Math.sin(st.p) * 0.4 * mv - pull * 1.1; r.fo.rotation.x = -0.7; arms.forEach(({ up, ha, s }) => { up.rotation.z = s * (0.24 + Math.sin(t * 1.2) * 0.02); ha.rotation.x = -0.15 + Math.sin(t * 2.3 + s) * 0.08 - w * 0.3; }); head.rotation.set(-0.12 + Math.sin(t * 0.9) * 0.06, Math.sin(t * 1.3) * 0.2 * (1 - w), Math.sin(t * 0.7) * 0.12);
  };
  R.spheres = [[0, 4.4, 0.1, 0.95], [0, 2.4, 0.1, 0.9], [0, 5.6, 0.25, 0.65]]; R.weak = 2; R.height = 6.1; R.hand = [1.1, 5.4, 0.9]; return R;
}
/** A burning heart in a cage of ribs, trailing strips of itself. */
function wraith(world) {
  const R = beast('wraith', world), { b, head } = R.B, arms = pair(R.B, 'up', 'fo'), rag = Object.entries(R.B).filter(([n]) => n.startsWith('rag')).map(([, n], i) => ({ n, a: Math.atan2(n.position.z, n.position.x), i }));
  R.anim = (t, e) => { const w = Math.max(0, e.wind ?? 0), back = Math.min(0.7, e.spd * 0.03); b.position.y = Math.sin(t * 2.1) * 0.18; b.rotation.x = Math.min(0.5, e.spd * 0.02) - w * 0.25; rag.forEach(({ n, a, i }) => { n.rotation.x = -Math.sin(a) * 0.12 + back + Math.sin(t * 2.6 + i) * 0.13; n.rotation.z = Math.cos(a) * 0.14 + Math.cos(t * 2.2 + i * 1.7) * 0.13; }); arms.forEach(({ up, fo, s }) => { up.rotation.x = -0.35 - w * 1.5 + Math.sin(t * 1.7 + s) * 0.08; up.rotation.z = s * (0.42 + w * 0.7); fo.rotation.x = -0.5 + w * 0.9; }); head.rotation.set(-b.rotation.x * 0.7 + w * 0.2, Math.sin(t * 0.8) * 0.2 * (1 - w), Math.sin(t * 1.1) * 0.1); };
  R.spheres = [[0, 0, 0, 1.0], [0, 1.2, 0, 0.75], [0, -1.4, 0, 0.8]]; R.weak = 1; R.height = 2.4; return R;
}
/** Floating core inside turning rings. Shields everything near it. */
function warden(world) {
  const R = beast('warden', world), { b, ring0, ring1 } = R.B;
  R.anim = (t, e) => { const w = Math.max(0, e.wind ?? 0); ring0.rotation.set(0.5 + Math.sin(t * 0.7) * 0.3, t * 1.5, 0); ring1.rotation.set(-0.35, -t * 1.1, Math.cos(t * 0.6) * 0.4); ring0.scale.setScalar(1 + w * 0.35); ring1.scale.setScalar(1 + w * 0.35); b.position.y = Math.sin(t * 1.9) * 0.15; b.rotation.y = Math.sin(t) * 0.3; };
  R.spheres = [[0, 0, 0, 1.75], [0, 0, 0, 0.95]]; R.weak = 1; R.height = 2; return R;
}
/** Rift dragon: dives after you, so give it a wall to meet. */
function drake(world) {
  const R = beast('drake', world), { b, neck, head, jaw } = R.B, wings = pair(R.B, 'wing', 'tip'), tail = [0, 1, 2, 3].map((i) => R.B['tail' + i]); let fold = 0;
  R.anim = (t, e, dt) => { fold += ((e.diving ? 1 : 0) - fold) * Math.min(1, dt * 6); const f = 1 - fold * 0.88, p = t * (e.diving ? 3 : 6.5), w = Math.max(0, e.wind ?? 0); wings.forEach(({ wing, tip, s }) => { wing.rotation.set(0, s * fold * 0.55, s * (Math.sin(p) * 0.62 * f + 0.1 + fold * 0.25)); tip.rotation.set(0, s * fold * 0.75, s * (Math.sin(p - 0.9) * 0.6 * f - 0.1)); }); b.position.y = -Math.sin(p) * 0.28 * f; tail.forEach((n, i) => { n.rotation.y = Math.sin(t * 2.6 - i * 0.8) * 0.2; n.rotation.x = Math.sin(t * 2 - i * 0.7) * 0.12; }); neck.rotation.x = -w * 0.5 + Math.sin(p - 0.5) * 0.06 * f; head.rotation.set(w * 0.4 - Math.sin(p - 0.5) * 0.05 * f, Math.sin(t * 0.9) * 0.15 * (1 - fold), 0); jaw.rotation.x = 0.08 + w * 0.5 + fold * 0.35 + Math.max(0, Math.sin(t * 1.3)) * 0.1; };
  R.spheres = [[0, 0, 0, 1.6], [0, 0.5, 2.6, 1.15], [2.2, 0.3, 0, 1.2], [-2.2, 0.3, 0, 1.2], [0, 0, -2.4, 0.9]]; R.weak = 1; R.height = 2; return R;
}
const SEG = 13, GAP = 3.5;
/** Sky serpent: one skin over a head, a jaw and thirteen joints that follow the path the head has flown. */
function leviathan(world) {
  const R = beast('leviathan', world, 1, 1.5), k = 1.9, { head, jaw } = R.B, segs = Array.from({ length: SEG }, (_, i) => R.B['seg' + i]);
  const D = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), P = Array.from({ length: SEG + 2 }, () => new THREE.Vector3());
  /** Point on the travelled path, d metres behind the head. */
  R.along = (path, head, d, out) => { let a = head, left = d; for (const p of path) { const l = a.distanceTo(p); if (l >= left) return out.copy(a).lerp(p, left / (l || 1)); left -= l; a = p; } return out.copy(a); };
  R.place = (e, headPos, back, t) => {
    const g = Math.max(0.01, e.dead ? Math.max(0.01, 1 - e.dead * 1.4) : e.grow); for (let i = 0; i <= SEG + 1; i++) R.along(e.path, headPos, i * GAP * 0.94 + back, P[i]);
    head.position.copy(P[0]); D.copy(e.vel); if (D.lengthSq() < 1) D.copy(P[0]).sub(P[1]); if (e.state === 'coil' || e.state === 'ray') D.set(Math.sin(e.yaw), e.look ?? 0, Math.cos(e.yaw)); head.quaternion.setFromRotationMatrix(M.lookAt(D.normalize(), R.zero, UP)); head.scale.setScalar(k * g);
    segs.forEach((s, i) => { s.position.copy(P[i + 1]); D.copy(P[i]).sub(P[Math.min(SEG + 1, i + 2)]); if (D.lengthSq() > 1e-4) s.quaternion.setFromRotationMatrix(M.lookAt(D.normalize(), R.zero, UP)); s.rotateZ(Math.sin(t * 1.4 - i * 0.5) * 0.14); s.scale.setScalar(k * g); });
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
  constructor() { this.free = {}; this.queue = []; this.known = new Set(); }
  take(type, world) { const r = this.free[type]?.pop(); return r ?? this.make(type, world); }
  make(type, world) { const r = META[type].make(world); r.kind = type; r.root.visible = true; react.remember(r); return r; }
  give(r) { react.tidy(r); r.root.removeFromParent(); r.root.scale.setScalar(1); r.mat.emissiveIntensity = 0; (this.free[r.kind] ??= []).push(r); }
  warm(type, n) { const have = (this.free[type]?.length ?? 0) + this.queue.filter((q) => q === type).length; for (let i = have; i < n; i++) this.queue.push(type); }
  tick(world) { const t = this.queue.shift(); if (!t) return; const r = this.make(t, world); (this.free[t] ??= []).push(r); if (!this.known.has(t)) { this.known.add(t); this.ready?.(r.root); } }
  clear() { for (const l of Object.values(this.free)) for (const r of l) r.dispose(); this.free = {}; this.queue.length = 0; this.known.clear(); }
}
