import * as THREE from 'three';
import { clamp, ease } from '../../core/util.js';
import { SITE } from './site.js';
// Eight arms that come up out of the deck beside the walk and work on the suit as its pilot passes.
const N = 8, L1 = 1.95, L2 = 1.75, TOOL = 0.34, DEPTH = 4.2, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), PART = ['arm', 'fore', 'thigh', 'shin', 'arm', 'shin', 'fore', 'thigh'];
const B = new THREE.Matrix4(), bx = new THREE.Vector3(), bz = new THREE.Vector3();
/** Rotation whose y points along dir and whose z leans toward side. */
const aim = (dir, side, q) => { bx.crossVectors(dir, side).normalize(); bz.crossVectors(bx, dir).normalize(); return q.setFromRotationMatrix(B.makeBasis(bx, dir, bz)); };
export class Gantry {
  constructor(world, K, hatch, mat) {
    const G = this.group = new THREE.Group(); G.position.set(SITE.x, SITE.deck, SITE.z); G.rotation.y = SITE.turn; world.group.add(G); /* everything below is in the tower's own plan, height 0 is the deck */ this.w = world; const inst = (n, k = N) => { const m = new THREE.InstancedMesh(K.geo(n), mat, k); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.userData.moves = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(m); return m; };
    this.m = { base: inst('armBase'), up: inst('armUp'), low: inst('armLow'), tool: inst('armTool'), lid: inst('armLid', N * 2) }; const pit = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x020203 }), N); hatch.forEach(([x, z], i) => pit.setMatrixAt(i, M.makeTranslation(x, 0.034, z))); pit.frustumCulled = false; G.add(pit);
    this.arms = hatch.map(([x, z], i) => ({ x, z, s: Math.sign(x), k: 0, part: PART[i], tool: new THREE.Vector3(x, 0, z), goal: SITE.out(x, SITE.deck, z), tip: new THREE.Vector3(), spark: new THREE.Vector3(), t: i * 0.37, work: 0 })); this.busy = 0; this.still = false;
  }
  step(dt, g) {
    const P = g.player, { x, z } = SITE.in(P.pos, a), on = Math.abs(x) < 2.9 && z > 9 && z < 28.5 && P.pos.y > SITE.deck && P.pos.y < SITE.deck + 3.4 && P.vel.length() < 11 && !P.dead; this.busy = 0;
    for (const A of this.arms) {
      const want = on && Math.abs(z - A.z) < 4.6 ? 1 : 0, was = A.k; A.k = clamp(A.k + (want ? dt / 0.75 : -dt / 0.9)); if (was === 0 && A.k > 0) g.sound.play('servo', 0.8, A.goal); if (was > 0.4 && was < 0.95 && A.k >= 0.95) g.sound.play('rack', 0.4, A.goal);
      A.t += dt; if (A.k > 0.9 && want) { this.busy++; if (A.t > 0.9) { A.t = Math.random() * 0.35; const o = ['arm', 'fore', 'thigh', 'shin']; A.part = o[(o.indexOf(A.part) + 1 + Math.floor(Math.random() * 2)) % 4]; A.off = (Math.random() - 0.5) * 0.3; } if (A.work > 0.8 && Math.random() < dt * 9) { g.fx.sparks(A.spark, 2, Math.random() < 0.6 ? 0xffc070 : 0x9fe6ff, 3.2, 0.05); if (Math.random() < 0.3) g.sound.play('spark', 0.35, A.spark); } }
    }
    if (this.busy) { P.hp = Math.min(P.st.hp, P.hp + P.st.hp * 0.09 * this.busy * dt); P.energy = Math.min(P.st.energy, P.energy + 25 * dt); } if (on && !this.was && g.world.time > 3 && P.hp < P.st.hp * 0.9) g.voice.say('base'); this.was = on;
  }
  render(dt, dist, P) {
    this.group.visible = dist < 160; if (!this.group.visible || !P) return; const live = this.arms.some((A) => A.k > 0); if (!live && this.still) return; this.still = !live; const J = P.suit.joints, sh = P.suit.root;
    this.arms.forEach((A, i) => {
      const k = A.k, r = clamp(k / 0.55), u = clamp((k - 0.45) / 0.55), s = u * u * (3 - 2 * u), y = -DEPTH * (1 - r * r * (3 - 2 * r)); a.set(A.x, y + 0.55, A.z);
      // where the tool wants to be: a hand's width off one part of the suit on this side
      const side = (sh.getWorldDirection(e), A.s * (e.x * Math.sin(SITE.turn) + e.z * Math.cos(SITE.turn) < 0 ? 1 : -1) > 0 ? 'R' : 'L'), j = J[A.part + side]; if (j) j.getWorldPosition(c); else c.copy(P.pos); SITE.in(c, c); c.y -= SITE.deck; c.y -= A.part === 'arm' || A.part === 'fore' ? 0.13 : 0.2; d.set(A.s, 0.12 + (A.off ?? 0), A.off ?? 0).normalize(); c.addScaledVector(d, 0.2 + 0.05 * Math.sin(A.t * 9)); A.tip.copy(c); SITE.out(c.x, c.y + SITE.deck, c.z, A.spark); c.addScaledVector(d, TOOL);
      b.set(A.x - A.s * 0.35, y + 1.0, A.z); c.lerpVectors(b, c, s); e.subVectors(c, a); const m = e.length(); if (m > L1 + L2 - 0.03) c.copy(a).addScaledVector(e, (L1 + L2 - 0.03) / m); A.tool.lerp(c, A.k < 0.5 ? 1 : ease(9, dt)); if (Math.abs(A.tool.y - y) > 5) A.tool.copy(c); A.work = s > 0.95 && A.tool.distanceTo(c) < 0.12 ? 1 : 0;
      // two links and a wrist
      e.subVectors(A.tool, a); const D = clamp(e.length(), 0.25, L1 + L2 - 0.01); e.normalize(); const q = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), h = Math.sqrt(1 - q * q) * L1; b.set(A.s * 0.5, 1, 0).addScaledVector(e, -b.dot(e)).normalize(); b.multiplyScalar(h).addScaledVector(e, q * L1).add(a);
      const set = (mesh, p, dir) => mesh.setMatrixAt(i, M.compose(p, aim(dir, bz.set(0, 0, 1), Q), S)); M.makeRotationY(Math.atan2(e.x, e.z)).setPosition(A.x, y, A.z); this.m.base.setMatrixAt(i, M);
      set(this.m.up, a, d.subVectors(b, a).normalize()); set(this.m.low, b, e.subVectors(A.tool, b).normalize()); c.copy(A.tip).sub(A.tool); if (s < 0.5 || c.lengthSq() < 1e-4) c.copy(e); c.normalize().lerp(e, 1 - s).normalize(); set(this.m.tool, A.tool, c);
      const o = clamp(k / 0.22), w = 0.4 + 0.78 * o; for (const t of [0, 1]) { M.makeRotationY(t ? Math.PI : 0).setPosition(A.x + (t ? w : -w), 0.06, A.z); this.m.lid.setMatrixAt(i * 2 + t, M); }
    });
    for (const m of Object.values(this.m)) m.instanceMatrix.needsUpdate = true;
  }
}
