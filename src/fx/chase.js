import * as THREE from 'three';
import { rand } from '../core/util.js';
import { buildParts, part } from '../core/util.js';
import { blade } from '../player/plates.js';
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), C = new THREE.Color();

/** Glowing ribbons behind anything that hunts the player. One draw call for all of them. */
export class Trails {
  constructor(scene, count = 26, len = 30) {
    this.len = len; this.t = 0; this.list = Array.from({ length: count }, () => ({ p: Array.from({ length: len }, () => new THREE.Vector3()), n: 0, live: false, used: false, head: new THREE.Vector3(), c: new THREE.Color(), w: 0.3, next: 0 }));
    const g = this.geo = new THREE.BufferGeometry(), V = count * len * 2, ix = []; for (let k = 0; k < count; k++) for (let i = 0; i < len - 1; i++) { const q = (k * len + i) * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    this.P = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage); this.K = new THREE.BufferAttribute(new Float32Array(V * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('k', this.K); g.setIndex(ix);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 k; varying vec4 c; varying float s; void main(){ c=k; s=mod(float(gl_VertexID),2.)*2.-1.; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec4 c; varying float s; void main(){ float f=max(0.,1.-abs(s)); gl_FragColor=vec4((c.rgb*pow(f,1.4)*1.5+vec3(1.)*pow(f,7.)*c.a)*c.a,1.);' + TONE })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m);
  }
  get(color, w = 0.3) { const t = this.list.find((o) => !o.used); if (!t) return null; t.used = t.live = true; t.n = 0; t.next = 0; t.c.set(color); t.w = w; return t; }
  drop(t) { if (t) t.live = false; }
  clear() { for (const t of this.list) { t.used = t.live = false; t.n = 0; } }
  render(dt, cam) {
    const { len } = this; let any = false; const P = this.P.array, K = this.K.array;
    this.list.forEach((t, k) => {
      if (!t.used) { if (t.hidden) return; t.hidden = true; for (let i = 0; i < len * 2; i++) K[(k * len * 2 + i) * 4 + 3] = 0; return; } t.hidden = false; any = true; t.next -= dt;
      if (t.next <= 0 && dt > 0) { t.next = 0.028; if (t.live) { t.n = Math.min(len, t.n + 1); for (let i = t.n - 1; i > 0; i--) t.p[i].copy(t.p[i - 1]); t.p[0].copy(t.head); if (t.n === 1) t.p[0].copy(t.head); } else if (--t.n <= 1) { t.used = false; t.n = 0; } } if (t.live && t.n) t.p[0].copy(t.head);
      for (let i = 0; i < len; i++) {
        const j = Math.min(i, Math.max(0, t.n - 1)), p = t.p[j], q = t.p[Math.min(j + 1, Math.max(0, t.n - 1))], o = t.p[Math.max(0, j - 1)], f = t.n > 1 ? 1 - j / (t.n - 1) : 0; a.copy(o).sub(q); b.copy(cam.position).sub(p); c.crossVectors(a, b); const l = c.length(); if (l > 1e-6) c.multiplyScalar((t.w * (0.25 + 0.75 * f)) / l); else c.set(0, 0, 0);
        const v = (k * len + i) * 2; P[v * 3] = p.x - c.x; P[v * 3 + 1] = p.y - c.y; P[v * 3 + 2] = p.z - c.z; P[v * 3 + 3] = p.x + c.x; P[v * 3 + 4] = p.y + c.y; P[v * 3 + 5] = p.z + c.z; const al = i > j ? 0 : f * f; for (const e of [v, v + 1]) { K[e * 4] = t.c.r; K[e * 4 + 1] = t.c.g; K[e * 4 + 2] = t.c.b; K[e * 4 + 3] = al; }
      }
    });
    this.m.visible = any; if (any) this.P.needsUpdate = this.K.needsUpdate = true;
  }
}
/** Straight glowing line: aim lines and the harpoon chain. links > 0 draws it as a chain. */
export class Line {
  constructor(scene) { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, len: { value: 1 }, links: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying float z; void main(){ z=position.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float z; uniform vec3 c; uniform float len,links,t; void main(){ float k=links>0.?.35+.9*step(.42,fract(z*len*1.3)):.55+.45*sin(z*len*2.-t*30.); gl_FragColor=vec4(c*k*1.6,1.);' + TONE })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 7; scene.add(this.m); }
  set(p, q, color, w, links = 0, dt = 0) { const m = this.m, u = m.material.uniforms; m.visible = true; m.position.copy(p); const l = p.distanceTo(q) || 1e-3; m.quaternion.setFromUnitVectors(Z, a.copy(q).sub(p).normalize()); m.scale.set(w, w, l); u.c.value.set(color); u.len.value = l; u.links.value = links; u.t.value += dt; }
  hide() { this.m.visible = false; }
}
/** Lane on the ground that fills towards the far end; the charge comes when it is full. */
export const laneMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ float e=smoothstep(.42,.48,abs(u.x-.5)), ch=step(.5,fract(u.y*9.+abs(u.x-.5)*1.6-k*3.)); float f=step(u.y,k)*(.16+.3*ch); gl_FragColor=vec4(c*1.5,max(e*.75,f)*(1.-u.y*.55));' + TONE });

/** Hunter missile: dark finned dart with a hot tail. */
export function dart() {
  const g = buildParts([part(new THREE.ConeGeometry(0.17, 0.62, 6), 1, [0, 0, 0.72], [Math.PI / 2, 0, 0]), part(new THREE.CylinderGeometry(0.17, 0.14, 0.95, 6), 0, [0, 0, -0.05], [Math.PI / 2, 0, 0]), ...[0, 1, 2, 3].map((i) => { const f = blade([[-0.6, 0.1], [-0.68, 0.46], [-0.4, 0.42], [0.05, 0.13]], 0.035, 1, [0, 0, 0], [0, 0, (i * Math.PI) / 2 + 0.78], 0.006); return f; })], [0x2a2630, 0x8f8794]);
  return g;
}
export const chaseFX = {
  /** Something fast has just hit a wall: fire, falling glass and masonry, a scar on the wall. */
  impact(p, n, r, color) {
    this.explode(p, r, color); const o = this.fire(this.marks, b.copy(p).addScaledVector(n, 0.06), r * 0.9, color, 12); o.m.material.uniforms.seed.value = Math.random() * 9; o.m.quaternion.setFromUnitVectors(Z, a.copy(n));
    const k = Math.ceil((14 + r * 9) * this.scale); for (let i = 0; i < k; i++) { a.randomDirection().multiplyScalar(rand(2, 5 + r * 2)).addScaledVector(n, rand(3, 7 + r * 1.5)); const g = i % 2; this.hot.emit(p, a.x, a.y + 2, a.z, g ? 0.5 : 0.22, g ? 0.62 : 0.2, g ? 0.72 : 0.18, rand(0.7, 1.7), rand(0.08, 0.24), -19); }
    for (let i = 0; i < 5 * r * this.scale; i++) { a.randomDirection().multiplyScalar(rand(1, r * 1.6)).addScaledVector(n, rand(1, r * 1.4)); this.smoke.emit(p, a.x, a.y, a.z, 0.46, 0.44, 0.42, rand(1, 2.4), rand(0.6, 1.2) * r * 0.5, -1.5); }
  },
  lane(p, dir, len, w, color, d) { const o = this.fire(this.lanes, p, 1, color, d); o.m.position.set(p.x, p.y + 0.2, p.z); o.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); o.lw = [w, len]; },
  /** Red flare on a monster that is about to strike. */
  tell(p, r) { this.flash(p, r * 2.6, 0xff4030, 0.3); this.ring(p, r * 2.2, 0xff4030, undefined, 0.3); },
};
