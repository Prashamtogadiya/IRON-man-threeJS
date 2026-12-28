/** The graphics driver finishes a shader when something is first drawn with it, and the game stands still for that moment: at the first shot, the first monster, the first power.
 *  So everything that is still hidden is drawn once while nobody plays (title, menus, the way to another world), without leaving a mark in the picture. One thing per picture; one of each kind is enough. */
export class Warm {
  constructor(r) {
    this.seen = new WeakSet(); this.kinds = new Set(); this.list = []; this.now = null; this.rest = 0; const real = r.renderBufferDirect, me = this;
    r.renderBufferDirect = function (camera, scene, g, m, o, group) {
      if (scene === null || (me.now !== o && me.seen.has(o))) return real.call(this, camera, scene, g, m, o, group); // a shadow, or known already
      if (me.now !== o) { real.call(this, camera, scene, g, m, o, group); if (o.count !== 0 && g.drawRange.count > 0 && g.instanceCount !== 0) { me.seen.add(o); me.kinds.add(me.kind(o, m)); } return; }
      const { colorWrite, depthWrite } = m, n = o.count, d = g.drawRange.count, k = g.instanceCount; m.colorWrite = m.depthWrite = false; if (n === 0) o.count = 1; if (d === 0) g.drawRange.count = 3; if (k === 0) g.instanceCount = 1;
      try { real.call(this, camera, scene, g, m, o, group); } finally { m.colorWrite = colorWrite; m.depthWrite = depthWrite; if (n === 0) o.count = n; g.drawRange.count = d; if (k === 0) g.instanceCount = k; }
    };
  }
  kind(o, m) { let s = `${m.type}|${m.customProgramCacheKey()}|${m.fragmentShader ?? ''}|${o.type}|${!!o.instanceColor}|${o.receiveShadow}|${m.transparent}|${m.side}|${m.alphaTest > 0}|${m.vertexColors}|${!!m.map}${!!m.normalMap}${!!m.roughnessMap}${!!m.emissiveMap}|${m.blending}|${m.fog}`; const A = o.geometry.attributes; for (const k in A) s += `,${k}${A[k].itemSize}${A[k].normalized ? 'n' : ''}${A[k].array?.constructor.name[0]}`; return s; }
  /** Looks for things that were never drawn. */
  find(scene) { this.list = []; scene.traverse((o) => { if (o.geometry && o.material && !Array.isArray(o.material) && o.material.visible && !this.seen.has(o)) this.list.push(o); }); this.list.reverse(); } // effects and the suit were made first and are needed first
  /** Puts the next one into the scene for one picture. Returns what takes it out again, or null when all are done. */
  next(scene) {
    let o; for (;;) { o = this.list.pop(); if (!o) return null; if (this.seen.has(o)) continue; let p = o; while (p.parent) p = p.parent; if (p !== scene) continue; const k = this.kind(o, o.material); if (this.kinds.has(k)) { this.seen.add(o); continue; } this.kinds.add(k); break; }
    const { visible, frustumCulled, castShadow, children } = o, mask = o.layers.mask, own = o.parent === scene; o.visible = true; o.frustumCulled = o.castShadow = false; o.children = []; o.layers.mask = 1; if (!own) scene.children.push(o); this.now = o; this.seen.add(o);
    return () => { this.now = null; o.visible = visible; o.frustumCulled = frustumCulled; o.castShadow = castShadow; o.children = children; o.layers.mask = mask; if (!own) { const i = scene.children.lastIndexOf(o); if (i >= 0) scene.children.splice(i, 1); } };
  }
}
