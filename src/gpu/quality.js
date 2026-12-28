// WebGPU counterpart of core/quality.js: same tiers and the same live resolution control, different renderer and post effects.
import { guess, below } from './cards.js';
import * as THREE from 'three';
import { pass, uniform, uv, vec2, vec3, vec4, float, Fn, Loop, If, fog, mix, smoothstep, clamp, length, floor, fract, normalize, pow, max, min, dot, cos, sin, sqrt, step, exp, uniformArray, screenCoordinate, positionWorld, cameraPosition, renderOutput, convertToTexture, acesFilmicToneMapping, sRGBTransferEOTF, sRGBTransferOETF, textureSize, int, perspectiveDepthToViewZ } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { smaa } from 'three/examples/jsm/tsl/display/SMAANode.js';
import { clamp as cl } from '../core/util.js';
import { far } from '../world/sunshadow.js';
import { setFar, out } from './compat.js';
import { TIERS } from './tiers.js';
import { steady } from './steady.js';
import { Shutter } from '../core/half.js';
import { haze, clock } from '../fx/haze.js';
import { mood } from '../world/mood.js';
export { TIERS };
const V = new THREE.Vector3(), r_ = new THREE.Vector2();

export class Quality {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); setFar(far); this.gpu = '';
    r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; out.renderer = r; Object.defineProperty(r, 'compile', { value: () => this.compile() }); let au = true; const q = this; Object.defineProperty(r.shadowMap, 'autoUpdate', { get: () => au, set(v) { au = v; if (q.sun) q.sun.shadow.autoUpdate = v; } });
    this.integrated = true; this.scale = 1; this.avg = 16.7; this.hold = 0; this.fps = 60; this.sunU = uniform(new THREE.Vector3()); this.tint = uniform(new THREE.Color());
    // the browser gives the WebGPU adapter no full name, so ask WebGL what the graphics chip is called
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), ext = gl?.getExtension('WEBGL_debug_renderer_info'); this.gpu = String(gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : ''); gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.fit_ = guess(this.gpu); this.integrated = this.fit_ === 'low';
    this.ready = r.init().then(() => { if (!r.backend.isWebGPUBackend) { location.replace('/'); return new Promise(() => {}); } /* no WebGPU here: open the normal version instead */ });
  }
  get gpuName() { return this.gpu.replace(/^ANGLE \([^,]*, ?/, '').replace(/ ?\(?0x.*$/, '').replace(/ Direct3D.*/, '').trim() + ', WebGPU'; }
  /** What auto stands for on this PC: by the name of the card, or lower if play has shown that it is too much. */
  get best() { const o = this.opt?.auto; return o in TIERS ? o : this.fit_; }
  apply(choice, scene, camera) {
    this.auto = choice === 'auto'; this.name = this.auto ? this.best : choice; this.heavy = 0; const t = this.tier = TIERS[this.name], r = this.renderer; this.scene = scene; this.camera = camera; this.composer?.dispose(); this.composer = null; r.shadowMap.enabled = t.shadow > 0; this.fogNodes(scene);
    if (t.bloom) { r.toneMapping = THREE.NoToneMapping; this.composer = this.post(scene, camera, t); } else r.toneMapping = THREE.NoToneMapping;
    out.direct = !this.composer; r.outputColorSpace = out.direct ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace; // Low: materials write final colours themselves, which saves a full-screen copy
   
    scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); this.scale = this.integrated ? Math.min(0.7, t.maxScale) : t.maxScale; this.hold = 1.5; this.resize();
  }
  /** Same haze as the WebGL version: thinner with height, warmer toward the sun. */
  fogNodes(scene) {
    const f = { near: 0, far: 1, a: 0, color: new THREE.Color() }; this.fogU = f; const nr = uniform(0).onRenderUpdate(() => Math.floor(scene.fog?.near ?? 0)), fr = uniform(1).onRenderUpdate(() => scene.fog?.far ?? 1e6), an = uniform(0).onRenderUpdate(() => ((scene.fog?.near ?? 0) % 1) * 6.283185), co = uniform(new THREE.Color()).onRenderUpdate(() => scene.fog?.color ?? f.color);
    const node = Fn(() => { const d = positionWorld.sub(cameraPosition).toVar(), D = length(d).toVar(), k = smoothstep(0, 1, clamp(D.sub(nr.mul(0.6)).div(fr.sub(nr.mul(0.6))), 0, 1)).toVar(); k.mulAssign(mix(float(1), float(0.62), smoothstep(30, 240, positionWorld.y).mul(smoothstep(fr.mul(0.75), fr, D).oneMinus()))); k.assign(min(k, smoothstep(20, 190, positionWorld.y).mul(smoothstep(700, 1500, D)).mul(smoothstep(260, 900, fr)).mul(exp(D.div(-5000))).mul(0.66).oneMinus())); const th = smoothstep(0.03, 0.16, d.y.div(D)).mul(smoothstep(900, 2600, D)).mul(0.38).oneMinus(); const s = pow(max(dot(normalize(d.xz.add(1e-4)), vec2(cos(an), sin(an))), 0), 5); return vec4(co.mul(th).mul(mix(vec3(1), vec3(1.22, 1.09, 0.92), s)), k); })().toVar(); scene.fogNode = fog(node.rgb, node.a);
  }
  post(scene, camera, t) {
    const S_ = (this.shutter ??= new Shutter()), rk = uniform(0).onRenderUpdate(() => S_.k), rh = uniform(8).onRenderUpdate(() => S_.hold ?? 8), rm = uniform(S_.M), nr = uniform(0.1).onRenderUpdate(() => camera.near), fr = uniform(1000).onRenderUpdate(() => camera.far);
    const P = new THREE.RenderPipeline(this.renderer), sp = pass(scene, camera, { type: THREE.HalfFloatType, samples: 0 }), col = sp.getTextureNode(), depth = sp.getTextureNode('depth'), S = this.sunU, tint = this.tint, asp = uniform(1).onRenderUpdate(() => camera.aspect), expo = uniform(1).onRenderUpdate(() => this.renderer.toneMappingExposure); let c = max(col, vec4(0)).toVar();
    if (t.ao) { const a = this.aoPass = ao(depth, null, camera); a.resolutionScale = 0.5; a.radius.value = 2.2; a.thickness.value = 2; a.samples.value = 8; a.scale.value = 1.2; const A = a.getTextureNode(); const blur = Fn(() => { const px = vec2(1).div(vec2(textureSize(A, int(0)))), s = float(0).toVar(); for (const [x, y] of [[-1.5, -1.5], [0.5, -1.5], [-1.5, 0.5], [0.5, 0.5], [2, 0], [0, 2], [-2, 0], [0, -2]]) s.addAssign(A.sample(uv().add(vec2(x, y).mul(px))).r); return s.div(8); })(); c = vec4(c.rgb.mul(blur), c.a); }
    const rays = Fn(() => { const a = float(0).toVar(), u = uv(); If(S.z.greaterThan(0), () => { const d = S.xy.sub(u).div(18).toVar(), p = u.add(d.mul(fract(float(52.9829).mul(fract(dot(screenCoordinate.xy, vec2(0.06711, 0.00584))))))).toVar(), w = float(1).toVar(); Loop(18, () => { a.addAssign(step(0.99999, depth.sample(clamp(p, vec2(0.002), vec2(0.998))).level(0).r).mul(w)); w.mulAssign(0.95); p.addAssign(d); }); a.divAssign(12.06); const e = S.xy.sub(u).mul(vec2(asp, 1)).toVar(); a.mulAssign(a.mul(exp(dot(e, e).mul(-2.4)))); }); return tint.mul(a).mul(S.z); })();
    const b = this.bloomPass = bloom(vec4(min(max(col.rgb, vec3(0)), vec3(2000)), 1), 0.42, 0.55, 1); b.smoothWidth.value = 0.25;
    const graded = Fn(() => { let x = c.rgb.add(rays).add(b.rgb).toVar(); x.mulAssign(smoothstep(float(0.8), float(0.28 * 0.799), length(uv().sub(0.5)).mul(0.42 + 0.28))); x.assign(acesFilmicToneMapping(x, expo)); const av = x.r.add(x.g).add(x.b).div(3); x.addAssign(av.sub(x).mul(1 - 1 / (1.001 - 0.06))); const g = sRGBTransferOETF(clamp(x, 0, 1)).toVar(); return vec4(clamp(g.sub(0.5).div(1 - 0.08).add(0.5), 0, 1), 1); })();
    const st = t.steady ? steady(smaa(graded), depth, camera, S_) : null; this.steady = !!st; const aa = st ? st.getTextureNode() : convertToTexture(smaa(graded)), HZ = uniformArray(haze), hc = uniform(0).onRenderUpdate(() => clock.value), bend = Fn(() => { const o = vec2(0).toVar(), u = uv(); Loop(haze.length, ({ i }) => { const h = HZ.element(i).toVar(), d = u.sub(vec2(h.x, float(1).sub(h.y))).mul(vec2(asp, 1)).toVar(), r = length(d).div(max(h.z, 1e-3)).toVar(); If(h.w.notEqual(0).and(r.lessThan(1)), () => { If(h.w.lessThan(0), () => { const e = r.sub(0.82).div(0.16); o.addAssign(d.div(max(length(d), 1e-4)).mul(h.w).mul(exp(e.mul(e).negate())).mul(vec2(float(1).div(asp), 1))); }).ElseIf(h.w.greaterThan(0.5), () => { const s = r.oneMinus(); o.subAssign(d.div(max(length(d), 1e-4)).mul(min(float(0.14).div(max(r, 0.02)).mul(s).mul(s), r)).mul(h.w.sub(1)).mul(h.z).mul(vec2(float(1).div(asp), 1))); }).Else(() => { const a = r.oneMinus().mul(r.oneMinus()).mul(h.w), q = u.mul(vec2(asp, 1)).mul(62); o.addAssign(vec2(sin(q.y.mul(1.9).add(hc.mul(21)).add(sin(q.x.mul(1.3).add(hc.mul(7))).mul(1.7))), cos(q.x.mul(1.7).sub(q.y.mul(0.8)).sub(hc.mul(17)))).mul(a)); }); }); }); return u.add(o); })().toVar('bent'), sharp = Fn(() => { const uv = () => bend, px = vec2(1).div(vec2(textureSize(aa, int(0)))), at = (x, y) => aa.sample(uv().add(vec2(x, y).mul(px))).rgb, e = aa.sample(uv()).rgb.toVar(), A = at(0, 1).toVar(), B = at(0, -1).toVar(), C = at(1, 0).toVar(), D = at(-1, 0).toVar(), lo = min(e, min(min(A, B), min(C, D))), hi = max(e, max(max(A, B), max(C, D))), w = sqrt(clamp(min(lo, vec3(1).sub(hi)).div(max(hi, vec3(0.001))), 0, 1)).mul(-0.16).toVar(), res = clamp(e.add(A.add(B).add(C).add(D).mul(w)).div(w.mul(4).add(1)), 0, 1).toVar();
      // speed blur: follow each pixel back to where it was in the last picture
      if (t.blur) If(rk.greaterThan(0.03), () => { const at0 = bend, away = (q) => perspectiveDepthToViewZ(depth.sample(q).level(0).r, nr, fr).negate(), m = smoothstep(rh, rh.add(5), away(at0)).toVar(); If(m.greaterThan(0), () => { const q = rm.mul(vec4(at0.x.mul(2).sub(1), float(1).sub(at0.y.mul(2)), depth.sample(at0).level(0).r, 1)).toVar(), v = at0.sub(vec2(q.x.div(q.w).mul(0.5).add(0.5), float(0.5).sub(q.y.div(q.w).mul(0.5)))).mul(rk).mul(m).toVar(), l = length(v.mul(vec2(asp, 1))).toVar(); v.mulAssign(min(float(0.055).div(max(l, 1e-5)), 1)); If(l.greaterThan(0.0012), () => { const s = res.toVar(), n = float(1).toVar(), j = fract(float(52.9829).mul(fract(dot(screenCoordinate.xy, vec2(0.06711, 0.00584))))); Loop(10, ({ i }) => { const p = clamp(at0.add(v.mul(float(i).add(j).div(10).sub(0.5))), vec2(0.001), vec2(0.999)).toVar(), ok = smoothstep(rh, rh.add(5), away(p)).toVar(); s.addAssign(aa.sample(p).level(0).rgb.mul(ok)); n.addAssign(ok); }); res.assign(s.div(n)); }); }); });
      { const lum = dot(res, vec3(0.3, 0.59, 0.11)).toVar(), p = screenCoordinate.xy.add(floor(hc.mul(24)).mul(vec2(7.13, 3.71))), q = fract(p.div(vec2(613, 547))).mul(vec2(613, 547)), n = fract(sin(dot(q, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5); res.addAssign(uniform(mood.lo.value).mul(smoothstep(0.05, 0.55, lum).oneMinus()).mul(smoothstep(0, 0.1, lum)).add(uniform(mood.hi.value).mul(smoothstep(0.35, 0.95, lum)))); res.addAssign(n.mul(0.02).mul(lum.mul(0.75).oneMinus()).mul(smoothstep(0, 0.12, lum))); res.assign(clamp(res, 0, 1)); } // film
      return vec4(sRGBTransferEOTF(res), 1); })();
    P.outputColorTransform = false; P.outputNode = renderOutput(sharp, THREE.NoToneMapping, THREE.SRGBColorSpace); this.scenePass = sp; return P;
  }
  motion(P, dt) { this.shutter?.aim(this.camera, P, this.opt?.blur ?? 1, dt); }
  resize() { const w = innerWidth, h = innerHeight, r = this.renderer; r.setPixelRatio(Math.min(devicePixelRatio, 1.25) * this.scale); r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  aimRays(world) { this.sun = world.sun; if (!this.composer) return; const s = this.sunU.value.copy(world.sunDir).multiplyScalar(1000).add(this.camera.position).project(this.camera), front = V.copy(world.sunDir).applyQuaternion(this.camera.quaternion.clone().invert()).z < 0, m = Math.max(Math.abs(s.x), Math.abs(s.y)); s.set(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5, front ? world.hours.rays * Math.max(0, Math.min(1, 2.2 - m)) : 0); this.tint.value.copy(world.hours.flare); }
  tick(ms) {
    if (ms > 250) return; this.avg += (ms - this.avg) * 0.05; this.fps = 1000 / this.avg; this.hold -= ms / 1000; if (this.auto && this.name !== 'low') { this.heavy = this.avg > 28 && this.scale <= this.tier.minScale + 0.001 ? this.heavy + ms / 1000 : Math.max(0, this.heavy - ms / 4000); if (this.heavy > 15) { this.heavy = -1e9; this.tooMuch?.(below[this.name]); } } if (this.hold > 0) return; let s = this.scale; if (this.avg > 18.6) s -= this.avg > 26 ? 0.1 : 0.05; else if (this.avg < 17.0) s += 0.03; s = cl(s, this.tier.minScale, this.tier.maxScale);
    if (Math.abs(s - this.scale) > 0.001) { this.hold = s < this.scale ? 1 : 5; this.scale = s; this.resize(); } else this.hold = 0.5;
  }
  /** Draw everything once, hidden effects included, so nothing has to be compiled in the middle of a fight. */
  compile() { const v = [], c = []; this.scene.traverse((o) => { if (o.isLight) return; if (!o.visible) { v.push(o); o.visible = true; } if (o.frustumCulled) { c.push(o); o.frustumCulled = false; } }); try { this.render(); } finally { for (const o of v) o.visible = false; for (const o of c) o.frustumCulled = true; } }
  /** Resolves when the graphics chip has caught up, so freezes stay behind the loading screen. */
  async warm() { const q = this.renderer.backend.device?.queue; if (q) for (let i = 0; i < 3; i++) { await q.onSubmittedWorkDone(); this.render(); } await q?.onSubmittedWorkDone(); }
  render() { this.renderer._nodes.nodeFrame.update(); this.renderer.info.reset(); // one draw is one frame, even if several are drawn between two screen refreshes
    if (this.composer && this.steady && !this.plain) { const s = this.renderer.getDrawingBufferSize(r_); this.shutter.shake(this.camera, s.x, s.y); this.composer.render(); this.shutter.still(this.camera); } else if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
}
