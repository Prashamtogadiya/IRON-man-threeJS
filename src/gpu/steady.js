// WebGPU counterpart of the Steady pass in core/deep.js: calm edges from several frames.
import * as THREE from 'three';
import { uniform, uv, vec2, vec3, vec4, float, Fn, If, texture, passTexture, mix, max, min, abs, floor, sqrt, length, clamp, smoothstep, dot, perspectiveDepthToViewZ, convertToTexture } from 'three/tsl';
const quad = new THREE.QuadMesh(), size = new THREE.Vector2(); let state;
class SteadyNode extends THREE.Node {
  static get type() { return 'SteadyNode'; }
  constructor(color, depth, camera, shutter) {
    super('vec4'); this.updateBeforeType = THREE.NodeUpdateType.FRAME; this.color = color; this.depth = depth; this.eye = camera; this.S = shutter; const rt = () => new THREE.RenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
    this.now = rt(); this.old = rt(); this.material = new THREE.NodeMaterial(); this.material.name = 'Steady'; this.out = passTexture(this, this.now.texture); this.px = uniform(new THREE.Vector2(1, 1)); this.keep = uniform(0); this.hold = uniform(8); this.M = uniform(shutter.M); this.N = uniform(shutter.N); this.nr = uniform(0.1); this.fr = uniform(1000); this.first = true;
  }
  getTextureNode() { return this.out; }
  updateBefore({ renderer: r }) {
    const { width: w, height: h } = r.getDrawingBufferSize(size); if (this.wide !== w || this.high !== h) { this.wide = w; this.high = h; this.now.setSize(w, h); this.old.setSize(w, h); this.px.value.set(1 / w, 1 / h); this.first = true; }
    this.keep.value = this.first || this.S.fresh ? 0 : 1; this.first = false; this.hold.value = this.S.hold ?? 8; this.nr.value = this.eye.near; this.fr.value = this.eye.far; state = THREE.RendererUtils.resetRendererState(r, state);
    r.setRenderTarget(this.now); quad.material = this.material; quad.name = 'Steady'; quad.render(r); r.setRenderTarget(null); r.copyTextureToTexture(this.now.texture, this.old.texture); THREE.RendererUtils.restoreRendererState(r, state);
  }
  setup(builder) {
    this.depth.build(builder); this.color.build(builder); const { color, depth, px, M, N } = this, H = texture(this.old.texture);
    const to = (c) => vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))), back = (c) => { const t = c.x.sub(c.z); return clamp(vec3(t.add(c.y), c.x.add(c.z), t.sub(c.y)), 0, 1); };
    const past = Fn(([v]) => {
      const p = v.div(px).toVar(), c = floor(p.sub(0.5)).add(0.5).toVar(), f = p.sub(c).toVar(), a = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)).toVar(), b = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar(), d = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)).toVar(), e = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar(), g = b.add(d).toVar(), m = c.add(d.div(g)).mul(px).toVar(), l = c.sub(1).mul(px).toVar(), h = c.add(2).mul(px).toVar(), s = vec4(0).toVar();
      for (const [q, k] of [[vec2(m.x, l.y), g.x.mul(a.y)], [vec2(l.x, m.y), a.x.mul(g.y)], [m, g.x.mul(g.y)], [vec2(h.x, m.y), e.x.mul(g.y)], [vec2(m.x, h.y), g.x.mul(e.y)]]) s.addAssign(vec4(H.sample(q).level(0).rgb, 1).mul(k)); return clamp(s.rgb.div(s.a), 0, 1);
    });
    this.material.fragmentNode = Fn(() => {
      const u = uv().toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), c0 = vec3(0).toVar(), lo = vec3(9).toVar(), hi = vec3(-9).toVar(), own = float(0).toVar(), z = float(1).toVar(), zo = vec2(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const o = vec2(x, y).mul(px).toVar(), c = to(color.sample(u.add(o)).level(0).rgb).toVar(); m1.addAssign(c); m2.addAssign(c.mul(c)); lo.assign(min(lo, c)); hi.assign(max(hi, c)); if (!x && !y) c0.assign(c); const d = depth.sample(u.add(o)).level(0).r.toVar(); If(d.lessThan(z), () => { z.assign(d); zo.assign(o); }); }
      const mu = m1.div(9).toVar(), sg = sqrt(max(m2.div(9).sub(mu.mul(mu)), 0)).mul(1.1).add(0.0015).toVar(); lo.assign(max(lo, mu.sub(sg))); hi.assign(min(hi, mu.add(sg))); mu.assign(lo.add(hi).mul(0.5)); sg.assign(hi.sub(lo).mul(0.5).add(0.0008)); const at = u.add(zo).toVar(), q = vec4(at.x.mul(2).sub(1), float(1).sub(at.y.mul(2)), z, 1).toVar(), was = (X) => { const a = X.mul(q).toVar(); return vec2(a.x.div(a.w).mul(0.5).add(0.5), float(0.5).sub(a.y.div(a.w).mul(0.5))); };
      const v = at.sub(was(M)).toVar(), h = u.sub(v).toVar(), o = to(past(h)).toVar(), off = (c) => { const k = abs(c.sub(mu)).div(sg).toVar(); return max(k.x, max(k.y, k.z)); }, far = off(o).toVar();
      If(perspectiveDepthToViewZ(z, this.nr, this.fr).negate().lessThan(this.hold), () => { const v2 = at.sub(was(N)).toVar(), o2 = to(past(u.sub(v2))).toVar(), f2 = off(o2).toVar(); If(f2.lessThan(far), () => { o.assign(o2); far.assign(f2); v.assign(v2); h.assign(u.sub(v2)); }); own.assign(0.13); });
      const c = mu.add(o.sub(mu).div(max(far, 1))), w = max(own, mix(float(0.075), float(0.2), clamp(length(v.div(px)).div(30), 0, 1))).toVar(); w.assign(own.greaterThan(0).select(mix(w, float(0.8), smoothstep(1.1, 2.6, far)), mix(w, float(0.3), smoothstep(1.5, 5, far)))); If(this.keep.lessThan(0.5).or(h.x.lessThan(0)).or(h.y.lessThan(0)).or(h.x.greaterThan(1)).or(h.y.greaterThan(1)), () => { w.assign(1); });
      return vec4(back(mix(c, c0, w)), 1);
    })(); this.material.needsUpdate = true; return this.out;
  }
  dispose() { super.dispose(); this.now.dispose(); this.old.dispose(); this.material.dispose(); }
}
export const steady = (node, depth, camera, shutter) => new SteadyNode(convertToTexture(node), depth, camera, shutter);
