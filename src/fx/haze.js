import { Vector4, Vector3 } from 'three';
/** Places on the screen where hot air or a blast wave bends the picture. xy: position, z: size in screen heights, w: strength, negative for a blast ring that grows. */
export const HAZE = 6, haze = Array.from({ length: HAZE }, () => new Vector4()), clock = { value: 0 };
const list = [], v = new Vector3();
export const shimmer = {
  add(p, r, kind, d) { if (list.length > 14) list.shift(); list.push({ p: p.clone(), r, kind, d, t: 0 }); },
  clear() { list.length = 0; this.lens = null; for (const h of haze) h.set(0, 0, 0, 0); },
  /** Sorts what is on screen into the few slots the shader has. */
  update(dt, camera, player, on) {
    clock.value += dt; for (const h of haze) h.w = 0; if (!on) return; let n = 0; const f = 1 / Math.tan((camera.fov * Math.PI) / 360) / 2, put = (p, r, k) => { if (n >= HAZE) return; v.copy(p).applyMatrix4(camera.matrixWorldInverse); const z = -v.z; if (z < 0.6) return; v.applyMatrix4(camera.projectionMatrix); if (Math.abs(v.x) > 1.4 || Math.abs(v.y) > 1.4) return; haze[n++].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, Math.min(1.2, (r * f) / z), k); };
    if (this.lens) put(this.lens.p, this.lens.r, 1 + this.lens.k); // more than one means a black hole
    for (const o of list) { o.t += dt; const k = o.t / o.d; if (k >= 1) continue; if (o.kind === 'ring') put(o.p, o.r * (0.15 + k) , -(1 - k) * 0.022); else { o.p.y += dt * 2.2; put(o.p, o.r * (0.8 + k * 0.5), (1 - k) * 0.0042); } } for (let i = list.length; i--; ) if (list[i].t >= list[i].d) list.splice(i, 1);
    if (player && !player.fp && !player.dead && player.thrust > 0.25) for (const s of ['footL', 'footR']) { const j = player.suit.joints[s]; if (!j) continue; j.getWorldPosition(P); P.y -= player.mode === 'boost' ? 0 : 0.7; if (player.mode === 'boost') P.addScaledVector(player.vel, -0.016); put(P, 0.75, 0.0032 * player.thrust); }
  },
};
const P = new Vector3();
