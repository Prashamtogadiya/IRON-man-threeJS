import * as THREE from 'three';
import { mood } from '../mood.js';
// The war table: the city as light, with everything that moves in it.
const R = 1.72, SPAN = 430, K = R / SPAN, SHOW = 14, M = new THREE.Matrix4(), C = new THREE.Color(), Y0 = 0.04;
const holoMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: mood.time, uK: { value: 1 }, uC: { value: new THREE.Color(0.16, 0.62, 0.95) } },
  vertexShader: 'attribute vec3 aE; varying vec3 vE; varying vec3 vP; void main(){ vE=aE; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 vE; varying vec3 vP; uniform float uT,uK; uniform vec3 uC; void main(){ float r=length(vP.xz); vec2 e=min(vE.xy,1.-vE.xy); vec2 w=max(fwidth(vE.xy),vec2(1e-4)); float ln=1.-min(smoothstep(0.,w.x*1.6,e.x),smoothstep(0.,w.y*1.6,e.y)); float sc=.5+.5*sin(vP.y*190.-uT*3.); float sweep=pow(1.-fract(r/${R.toFixed(2)}-uT*.13),9.); float a=(.075+.04*sc+ln*.5+sweep*.35)*(vE.z)*uK*(1.-smoothstep(${(R - 0.12).toFixed(2)},${R.toFixed(2)},r)); gl_FragColor=vec4(uC*(1.+ln*1.4)*a,1.); }` });
export class WarTable {
  constructor(world, parent, at) {
    this.w = world; const G = this.group = new THREE.Group(); G.position.set(...at); G.position.y += Y0; G.rotation.y = -parent.rotation.y; parent.add(G); this.p = parent.localToWorld(new THREE.Vector3(...at)); /* the map lies like the city outside */ const P = [], E = [], I = [];
    const quad = (a, b, c, d, w, h, k) => { const n = P.length / 3; P.push(...a, ...b, ...c, ...d); E.push(0, 0, k, 1, 0, k, 1, 1, k, 0, 1, k); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    for (const b of world.buildings) { const x = b.x * K, z = b.z * K, w = (b.sx / 2) * K, d = (b.sz / 2) * K, y = Math.max(b.y, 0) * K, h = y + b.sy * K; if (Math.hypot(x, z) + Math.max(w, d) > R || b.sy < 4 || w < 0.01) continue; const k = 0.8 + Math.min(h * 0.5, 0.7); quad([x - w, y, z - d], [x + w, y, z - d], [x + w, h, z - d], [x - w, h, z - d], 0, 0, k); quad([x - w, y, z + d], [x + w, y, z + d], [x + w, h, z + d], [x - w, h, z + d], 0, 0, k); quad([x - w, y, z - d], [x - w, y, z + d], [x - w, h, z + d], [x - w, h, z - d], 0, 0, k); quad([x + w, y, z - d], [x + w, y, z + d], [x + w, h, z + d], [x + w, h, z - d], 0, 0, k); quad([x - w, h, z - d], [x + w, h, z - d], [x + w, h, z + d], [x - w, h, z + d], 0, 0, k * 1.5); }
    for (let i = 0; i < 24; i++) { const s = (R * 2) / 24, u = -R + i * s; for (let j = 0; j < 24; j++) { const v = -R + j * s; if (Math.hypot(u + s / 2, v + s / 2) < R) quad([u, 0, v], [u + s, 0, v], [u + s, 0, v + s], [u, 0, v + s], 0, 0, 0.28); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 3)); g.setIndex(I); this.city = new THREE.Mesh(g, holoMat()); this.city.renderOrder = 5; G.add(this.city);
    this.dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.032), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), SHOW); this.dots.setColorAt(0, C.set(0xffffff)); this.dots.frustumCulled = false; this.dots.renderOrder = 6; G.add(this.dots); this.dots.count = 0; this.k = 0;
  }
  hide(on) { this.group.visible = !on; }
  step() {}
  render(dt, d, g) {
    const near = d < 34; this.k += ((near ? 1 : 0) - this.k) * Math.min(1, dt * 2); this.group.visible = d < 60 && this.k > 0.01; if (!this.group.visible || !g) return; this.city.material.uniforms.uK.value = this.k * (0.75 + 0.25 * mood.night.value); this.city.scale.y = 0.05 + 0.95 * this.k; let n = 0; const t = this.w.time;
    const dot = (p, c, s = 1) => { const x = p.x * K, z = p.z * K; if (n >= SHOW || Math.hypot(x, z) > R - 0.04) return; M.makeRotationY(t * 2 + n); M.scale(V.setScalar(s * (1 + 0.18 * Math.sin(t * 5 + n)))); M.setPosition(x, Math.max(0.03, p.y * K + 0.03), z); this.dots.setMatrixAt(n, M); this.dots.setColorAt(n, C.set(c).multiplyScalar(2.4)); n++; };
    dot(g.player.pos, 0xffc46a, 1.1); for (const e of g.enemies.list) if (!e.dead) dot(e.pos, 0xff4030, e.boss ? 1.7 : 0.8); for (const s of g.goals.shards ?? []) if (!s.got) dot(s.p, 0xb98cff, 0.7); this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }
  dispose() { this.city.geometry.dispose(); }
}
const V = new THREE.Vector3();
