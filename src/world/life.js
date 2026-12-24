import * as THREE from 'three';
import { CITY } from '../config.js';
import { rng, buildParts, part } from '../core/util.js';
import { blade } from '../player/plates.js';
import { cards } from '../fx/sheets.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), { N, PITCH } = CITY, HALF = CITY.HALF;

const AIR = { // clouds: colour, count, height; low: ground mist; wing: what flies here
  prime: { cloud: [0xffffff, 44, 285, 0.85], steam: 0xd8dde0, birds: [0x22262b, 70, 1] },
  neon: { cloud: [0x3a2c5c, 26, 300, 0.5], mist: [0x7a5fc0, 46, 0.17, 1.5], steam: 0x9a86d8, traffic: 1 },
  cinder: { cloud: [0x6b4a3e, 30, 300, 0.32], smoke: 0x2a1c18 },
  cryon: { cloud: [0xeef6fb, 40, 260, 0.8], mist: [0xe8f2f8, 34, 0.2, 5], birds: [0xf2f6f8, 40, 1.2] },
  dune: { cloud: [0xffd2a0, 16, 340, 0.55], mist: [0xe8b98a, 40, 0.2, 9], birds: [0x2a1d14, 24, 1.8] },
  xanthe: { cloud: [0x9a6fe0, 30, 230, 0.5], mist: [0x3fd0c0, 34, 0.13, 1.2], birds: [0x5fe8d8, 12, 13] },
};
/** Everything that moves in the background: clouds, mist, steam, flocks and air traffic. */
export class Life {
  constructor(world) {
    this.w = world; const { def, id, group, land } = world, r = rng(def.seed + 99), A = AIR[id], full = world.detail, k = full ? 1 : 0.35, put = (m) => { if (!m) return; m.material.uniforms.fogC?.value.set(def.fog[0]); group.add(m); this.cards.push(m); }; this.cards = []; const around = (R) => { const a = r() * 6.283, d = Math.sqrt(r()) * R; return [Math.cos(a) * d, Math.sin(a) * d]; };
    if (A.cloud) { const [c, n, y, o] = A.cloud, L = []; for (let i = 0; i < n * k * 0.34; i++) { const [x, z] = around(1300), s = 55 + r() * 60; for (let j = 0; j < 3; j++) L.push([x + (r() - 0.5) * s * 2.2, y + r() * 70 + (r() - 0.5) * 22, z + (r() - 0.5) * s * 1.4, s * (0.6 + r() * 0.5)]); } put(this.sky = cards(L, { map: 'cloud', color: c, fade: 90, far: 1500, opacity: o, drift: 3, dark: 0.55, speed: 2 })); }
    const near = () => { if (world.wild) { const [x, z] = around(520); return [x, land.at(x, z), z]; } const a = -HALF + Math.floor(r() * (N + 1)) * PITCH + (r() - 0.5) * 9, b = (r() - 0.5) * 2 * HALF; return r() < 0.5 ? [a, -0.14, b] : [b, -0.14, a]; };
    if (A.mist && full) { const [c, n, o, d] = A.mist; put(cards(Array.from({ length: n * 3 }, () => { const [x, y, z] = near(); return [x, y + 2.5, z, 9 + r() * 9]; }), { map: 'wisp', color: c, fade: 22, far: 190, opacity: o * 1.5, drift: d, dark: 0.75 })); }
    if (A.steam && full) { const L = []; for (let i = 0; i < 46; i++) { const [x, y, z] = near(); for (let j = 0; j < 3; j++) L.push([x + (r() - 0.5) * 0.4, y + 0.3, z + (r() - 0.5) * 0.4, 1.3 + r() * 0.8]); } put(cards(L, { map: 'wisp', color: A.steam, fade: 5, far: 150, opacity: 0.5, rise: 3.2, dark: 0.7, speed: 14 })); }
    if (A.smoke) { const L = []; for (const [x, y, z, s] of world.smokes ?? []) for (let j = 0; j < 22 * k; j++) L.push([x + (r() - 0.5) * 5 * s, y + r() * 5, z + (r() - 0.5) * 5 * s, (14 + r() * 13) * s]); put(cards(L, { map: 'cloud', color: A.smoke, fade: 34, far: 1300, opacity: 0.34, rise: 0.5, dark: 0.45, speed: 6 })); }
    if (A.birds) this.flock(...A.birds, r); if (A.traffic) this.traffic(r, full ? 340 : 110);
  }
  flock(color, n, size, r) {
    const g = new THREE.InstancedBufferGeometry(), b = size > 5; g.setAttribute('position', new THREE.Float32BufferAttribute(b ? [0, 0, 0.9, 0, 0, -0.5, 1.5, 0, -0.35, 0, 0, 0.9, 0, 0, -0.5, -1.5, 0, -0.35, 0.05, 0, -0.45, -0.05, 0, -0.45, 0, 0, -2.4] : [0, 0, 0.35, 0, 0, -0.3, 1, 0, -0.25, 0, 0, 0.35, 0, 0, -0.3, -1, 0, -0.25, 0.05, 0, 0.5, -0.05, 0, 0.5, 0, 0, -0.6], 3)); const at = []; let c = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { if (i % (b ? 1 : 10) === 0) c = [(r() - 0.5) * 900, (b ? 90 : 130) + r() * 90, (r() - 0.5) * 900, 60 + r() * 120]; at.push(c[0] + (r() - 0.5) * 26, c[1] + (r() - 0.5) * 12, c[2] + (r() - 0.5) * 26, c[3] + r() * 9); } g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, time: { value: 0 }, fogC: { value: new THREE.Color() } }, vertexShader: `attribute vec4 iB; uniform float time; varying float f,e; void main(){ float ph=iB.x*.37+iB.w, w=time*${(b ? 5 : 11).toFixed(1)}/iB.w+floor(iB.w/40.)*2.; vec3 p=position*${size.toFixed(1)}; p.y+=abs(position.x)*sin(time*${(b ? 1.1 : 8).toFixed(1)}+ph)*${(size * 0.42).toFixed(2)}*(.4+.6*step(0.,sin(time*.5+ph)+.5)); float h=w+1.5708; mat2 R=mat2(cos(h),-sin(h),sin(h),cos(h)); p.xz=R*p.xz; vec3 q=vec3(iB.x+sin(w)*iB.w,iB.y+sin(time*.4+ph)*5.,iB.z+cos(w)*iB.w)+p; vec4 v=viewMatrix*vec4(q,1.); f=smoothstep(150.,900.,-v.z); e=abs(position.x); gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform vec3 c,fogC; varying float f,e; void main(){ gl_FragColor=vec4(mix(c*${b ? '(.35+e*e*.9)' : '1.'},fogC,f*.8),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.material.uniforms.fogC.value.set(this.w.def.fog[0]); m.frustumCulled = false; this.w.group.add(m); this.cards.push(m);
  }
  traffic(r, n) { // two lanes each way above every street
    const body = buildParts([blade([[2.3, -0.1], [1.4, 0.25], [0.3, 0.72], [-1.2, 0.72], [-2.2, 0.3], [-2.3, -0.2], [-1.6, -0.42], [1.6, -0.42]], 1.9, 0, [0, 0, 0], [0, 0, 0], 0.14), blade([[1.1, 0.32], [0.3, 0.7], [-1.1, 0.7], [-1.7, 0.34]], 1.96, 1, [0, 0.03, 0], [0, 0, 0], 0.05), ...[1, -1].map((s) => part(new THREE.BoxGeometry(0.5, 0.26, 2.6), 1, [s * 1.1, -0.3, -0.2]))], [0xffffff, 0x0b0d12]), lights = buildParts([part(new THREE.BoxGeometry(1.5, 0.16, 0.1), 0, [0, 0.0, 2.3]), part(new THREE.BoxGeometry(1.7, 0.18, 0.1), 1, [0, 0.12, -2.3]), ...[1, -1].map((s) => part(new THREE.BoxGeometry(0.3, 0.06, 2.3), 2, [s * 1.1, -0.45, -0.2]))], [0xfff2d8, 0xff2a3a, 0x58d8ff]);
    this.tm = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.28 }), n); this.tl = new THREE.InstancedMesh(lights, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(5, 5, 5) }), n); this.tl.instanceMatrix = this.tm.instanceMatrix; for (const m of [this.tm, this.tl]) { m.frustumCulled = false; this.w.group.add(m); }
    const C = new THREE.Color(), paint = [0x2b3a66, 0x5b2350, 0x20262f, 0x8a93a6, 0x7a2430]; this.veh = Array.from({ length: n }, (_, i) => { this.tm.setColorAt(i, C.set(paint[Math.floor(r() * paint.length)])); const dir = r() < 0.5 ? 1 : -1, lane = Math.floor(r() * 3); return { line: -HALF + Math.floor(r() * (N + 1)) * PITCH + dir * 4.4, axis: r() < 0.5, dir, y: 27 + lane * 19 + (r() - 0.5) * 3, at: (r() - 0.5) * 1180, sp: 19 + lane * 7 + r() * 5, p: new THREE.Vector3(), off: 0 }; });
    this.veh.forEach((c) => { if (c.axis) c.y += 9; });
  }
  update(dt, time, player) {
    for (const m of this.cards) m.material.uniforms.time.value = time; if (!this.veh) return;
    this.veh.forEach((c, i) => {
      c.at += c.dir * c.sp * dt; if (Math.abs(c.at) > 600) c.at = -c.dir * 600; const x = c.axis ? c.at : c.line, z = c.axis ? c.line : c.at; c.off += ((player && Math.hypot(x - player.pos.x, z - player.pos.z) < 26 && Math.abs(player.pos.y - c.y) < 7 ? (player.pos.y > c.y ? -7 : 7) : 0) - c.off) * Math.min(1, dt * 3.5); // they give way to the suit
      c.p.set(x, c.y + c.off + Math.sin(time + i) * 0.4, z); const a = c.axis ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI, e = Math.min(1, (600 - Math.abs(c.at)) / 60); this.tm.setMatrixAt(i, M.compose(c.p, Q.setFromAxisAngle(UP, a), S.setScalar(e)));
    }); this.tm.instanceMatrix.needsUpdate = true;
  }
}

/** Mirror image of the street for wet ground: the city drawn once more, small, from below. */
export class Mirror {
  constructor() { this.rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cam = new THREE.PerspectiveCamera(); this.uniforms = { uRef: { value: this.rt.texture }, uRM: { value: new THREE.Matrix4() }, uRk: { value: 0 }, uRT: { value: 0 } }; this.t = new THREE.Vector3(); }
  render(R, scene, cam, hide, time) {
    const U = this.uniforms, y = cam.position.y; U.uRT.value = time; U.uRk.value = Math.min(1, Math.max(0, (75 - y) / 25)) * (this.level ?? 1); if (U.uRk.value <= 0) return; const c = this.cam;
    c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = 900; c.position.set(cam.position.x, -y - 0.28, cam.position.z); cam.getWorldDirection(this.t); c.up.set(0, 1, 0); this.t.y *= -1; this.t.add(c.position); c.lookAt(this.t); c.updateProjectionMatrix(); c.updateMatrixWorld(); U.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const was = hide.map((o) => o?.visible); hide.forEach((o) => o && (o.visible = false)); const tm = R.toneMapping, au = R.shadowMap.autoUpdate, nu = R.shadowMap.needsUpdate; R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false; R.setRenderTarget(this.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null); R.toneMapping = tm; R.shadowMap.autoUpdate = au; R.shadowMap.needsUpdate = nu; hide.forEach((o, i) => o && (o.visible = was[i]));
  }
  dispose() { this.rt.dispose(); }
}
