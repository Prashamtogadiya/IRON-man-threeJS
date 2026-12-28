import * as THREE from 'three';
import { pack } from '../packs.js';
import { basalt, shapes } from '../cairn/stones.js';
import { NZ, TONE } from '../../fx/smoke.js';
import { far } from '../../world/sunshadow.js';
import { rand } from '../../core/util.js';
// Stones that fall out of a rift, burning. A mission throws them (game/missions/starfall.js); here is how they look, fly and break.
const v = new THREE.Vector3(), w = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), HOT = 0xff7a2a;
/** The glowing air in front of a falling stone and the tail behind it. Points along +y. */
const shell = () => { const P = []; for (let i = 0; i <= 26; i++) { const k = i / 26, z = 1.22 - k * 7.4, r = z > 0 ? Math.sqrt(Math.max(0, 1 - (z / 1.22) ** 2)) * 1.24 : 1.24 * Math.max(0, 1 + z / 6.18) ** 0.8; P.push(new THREE.Vector2(Math.max(0.001, r), z)); } return new THREE.LatheGeometry(P, 40); };
const plasma = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNz: far.uNz, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 n,v,p; void main(){ p=position; n=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position,1.); v=-q.xyz; gl_Position=projectionMatrix*q; }',
  fragmentShader: `varying vec3 n,v,p; uniform float t,k; ${NZ} void main(){ float f=abs(dot(normalize(n),normalize(v))), a=atan(p.x,p.z), z=(1.22-p.y)/7.4; float s=vn(vec2(a*2.2,p.y*.55+t*5.))*.6+vn(vec2(a*6.1+3.,p.y*1.1+t*9.))*.4; s=mix(s,vn(p.xz*2.3+vec2(t*3.,-t*2.))*.6+vn(p.xz*5.+t*4.)*.4,smoothstep(.34,.14,z)); float soft=smoothstep(0.,.95,f), nose=smoothstep(.24,0.,z); float e=(soft*soft*nose*(.35+s*.9)+smoothstep(.4,.8,s)*(1.-z)*(1.-z)*soft*1.1)*smoothstep(1.,.5,z); vec3 c=mix(vec3(1.,.13,.015),vec3(1.7,.75,.22),clamp(nose*.8+s*.5-.2,0.,1.)); gl_FragColor=vec4(c*e*k*1.7,1.);` + TONE });
let cone = null;
/** size: radius in metres. Big ones are several stones around a glowing middle. */
function rig(size, many) {
  return () => {
    const root = new THREE.Group(), m = basalt(true); m.color.set(0x4e4845); const u = m.userData.u, sh = shapes(size < 2.5), parts = []; root.add(new THREE.Group()); const body = root.children[0];
    for (let i = 0; i < many; i++) { const g = sh[Math.floor(rand(sh.length))].clone(); g.setAttribute('aHot', new THREE.InstancedBufferAttribute(new Float32Array([many > 1 ? 0.75 : 0.9]), 1)); const o = new THREE.InstancedMesh(g, m, 1), y = many > 1 ? 1 - (2 * (i + 0.5)) / many : 0, a = i * 2.4, r = Math.sqrt(1 - y * y), k = many > 1 ? 0.52 : 0.92; v.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(many > 1 ? size * 0.55 : 0); o.setMatrixAt(0, M.compose(v, Q.setFromUnitVectors(Y, w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize()), S.set(size * k * rand(0.85, 1.2), size * k * rand(0.8, 1), size * k * rand(0.85, 1.2)))); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; parts.push(o); body.add(o); }
    const pm = plasma(), tail = new THREE.Mesh((cone ??= shell()), pm); tail.renderOrder = 6; tail.frustumCulled = false; tail.scale.setScalar(size * 1.12); root.add(tail);
    const R = { root, mat: new THREE.MeshStandardMaterial(), free: true, spheres: [[0, 0, 0, size]], height: size * 2, hand: [0, 0, 0], anim() {}, meshes: parts, spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rate: 2.6 / Math.sqrt(size) };
    R.place = (e, c, back, now, alpha, dt) => { root.visible = !e.dead; if (e.dead) return; body.position.copy(c); body.quaternion.setFromAxisAngle(R.spin, now * R.rate); tail.position.copy(c); const s = e.vel.length(); if (s > 0.5) tail.quaternion.setFromUnitVectors(Y, v.copy(e.vel).multiplyScalar(1 / s)); pm.uniforms.t.value = now; pm.uniforms.k.value += (Math.min(1.25, s / 26) * (e.held ? 0.5 : 1) - pm.uniforms.k.value) * Math.min(1, dt * 5); body.getWorldPosition(u.uCore.value); u.uTm.value = now; u.uPow.value = size * size * (0.8 + 1.5 * e.hitT); };
    R.dispose = () => { root.removeFromParent(); m.dispose(); pm.dispose(); for (const o of parts) { o.geometry.dispose(); o.dispose(); } }; return R;
  };
}
/** One tick of the fall. What it hits is told to whoever threw it: e.land(e, point, normal, 'shield' | 'ground'). */
function mind(e, dt) {
  const { g } = this, F = g.physics, s = e.vel.length() || 1, L = e.size; e.falls = 1e9; e.grow = 1; w.copy(e.vel).multiplyScalar(1 / s); if (e.free_) return; const D = e.dome; if (D && v.copy(e.pos).addScaledVector(e.vel, dt).distanceTo(D.p) < D.r + L * 0.7 && D.k > 0.02) { v.sub(D.p).normalize(); e.land?.(e, w.copy(D.p).addScaledVector(v, D.r), v.clone(), 'shield'); return; }
  const h = F.castNormal(e.pos, w, s * dt + L * 0.8); if (h) { const p = e.pos.clone().addScaledVector(w, h.t);
    if (e.type === 'mountain' && !e.touched && p.y > g.world.land.at(p.x, p.z) + 7) { /* nobody has turned it aside: no roof stops a stone as big as a house */ e.pos.addScaledVector(e.vel, dt); if ((e.rip = (e.rip ?? 0) - dt) <= 0) { e.rip = 0.16; g.fx.impact(p, v.set(h.n.x, h.n.y, h.n.z), 8, 0xff8a3a); g.world.blast(p, 13, 16); g.fx.dust(p, 20); g.sound.play('crash', g.near(p, 320), p); g.player.shake = Math.max(g.player.shake, 0.6 * g.near(p, 160)); } return; }
    e.land?.(e, p, new THREE.Vector3(h.n.x, h.n.y, h.n.z), 'ground'); return; } e.pos.addScaledVector(e.vel, dt); if (e.pos.y < F.height(e.pos.x, e.pos.z)) e.land?.(e, e.pos.clone(), new THREE.Vector3(0, 1, 0), 'ground');
  if (Math.random() < 0.55) { const c = rand(0.1, 0.2); v.copy(e.pos).addScaledVector(w, -L * 1.4); g.fx.puffs.emit(v, rand(-1, 1) + e.vel.x * 0.08, rand(-0.5, 1), rand(-1, 1) + e.vel.z * 0.08, { size: L * 0.5, to: L * rand(1, 1.7), life: rand(1.8, 3.4), a: 0.5, color: [c, c * 0.95, c * 0.9], hot: 0.95, lift: 0.4, floor: -1e4 }); } if (Math.random() < 0.5) g.fx.hot.emit(v.randomDirection().multiplyScalar(L * 0.8).add(e.pos), e.vel.x * 0.5 + rand(-3, 3), e.vel.y * 0.5 + rand(-3, 3), e.vel.z * 0.5 + rand(-3, 3), 1, 0.45, 0.12, rand(0.3, 0.9), rand(0.1, 0.24), -4);
}
const stone = (id, name, size, many, hp, reward, extra = {}) => pack({ id, stats: { name, hp, dmg: 300, reward, speed: 30 }, mind,
  meta: { make: rig(size, many), r: size, fly: 1, boom: size * 1.8, small: true, calm: true, wake: 0.05, begin(e) { e.size = size; e.grow = 1; e.yaw = 0; },
    die(e, E) { const { g } = E; if (e.quiet) return true; g.fx.explode(e.pos, size * 1.9 + 1.4, HOT); g.fx.debris.burst(e.pos, v.copy(e.vel).normalize(), Math.round(8 + size * 3), 9 + size, 0.14 + size * 0.06, 'stone', 0x4a4442, 0.3); g.fx.ring(e.pos, size * 4.5, 0xffb070, undefined, 0.5); g.sound.play(size > 2.5 ? 'boom' : 'pop', g.near(e.pos, 260) * 1.2, e.pos); g.sound.play('stone', g.near(e.pos, 200), e.pos); e.split?.(e); return true; }, ...extra } });
stone('ember', 'Falling stone', 1.7, 1, 64, 25);
stone('bolide', 'Bolide', 3.3, 5, 300, 70);
stone('mountain', 'The last stone', 11, 12, 5200, 420, { fixed: true, small: false });
