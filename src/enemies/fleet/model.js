import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, rand } from '../../core/util.js';
import { portalMaterial } from '../../world/shaders.js';
import { cards } from '../../fx/sheets.js';
import { blocks, plan, SPLIT, V3 } from './hull.js';
import { HINGE, EMBER } from './ship.js';
const M = new THREE.Matrix4(), H = [new THREE.Matrix4(), new THREE.Matrix4()], N = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color(), v = new THREE.Vector3(), w = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), FLIP = new THREE.Quaternion().setFromAxisAngle(Z, Math.PI);

/** Guns, emitters and the like: the ship draws them all, so each one is only a place to hit. */
export function partRig(r) { const mat = new THREE.MeshBasicMaterial(); mat.emissive = new THREE.Color(); mat.emissiveIntensity = 0; return { root: new THREE.Object3D(), mat, free: true, place() {}, anim() {}, spheres: [[0, 0, 0, r]], height: 1.5, dispose() { mat.dispose(); } }; }

const glowMat = (frag, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(EMBER) }, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 p; varying vec2 u; void main(){ p=position; u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 p; varying vec2 u; uniform vec3 c; uniform float t,k; ${frag}
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, ...o });

export function shipRig(world) {
  const root = new THREE.Group(), half = [new THREE.Group(), new THREE.Group()], mat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, metalness: 0.5, roughness: 0.55 }); mat.emissive = new THREE.Color(); const own = [];
  const mesh = (g, m, to = root) => { const o = new THREE.Mesh(g, m); own.push(o); o.userData.moves = true; to.add(o); return o; };
  half.forEach((h) => { root.add(h); h.in = new THREE.Group(); h.in.position.copy(HINGE).negate(); h.add(h.in); });
  const L = [[], []]; for (const b of blocks()) { const g = new ConvexGeometry(b.map(V3)); L[b.reduce((n, c) => n + c[2], 0) / b.length < SPLIT ? 1 : 0].push(g); } L.forEach((l, i) => { const o = mesh(mergeGeometries(l), mat, half[i].in); o.castShadow = o.receiveShadow = true; });
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; o.userData.moves = true; o.castShadow = true; own.push(o); root.add(o); return o; }, red = new THREE.MeshStandardMaterial({ color: 0x5a1512, metalness: 0.4, roughness: 0.5 });
  const cyl = (r, l, x = 0) => new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2).translate(x, 0, l / 2);
  const KIT = { dn_gun: [new THREE.BoxGeometry(5, 3, 6.4), mergeGeometries([cyl(0.34, 10.4, 0.95), cyl(0.34, 10.4, -0.95)])], dn_flak: [new THREE.SphereGeometry(1.7, 12, 8), mergeGeometries([cyl(0.2, 4.4, 0.6), cyl(0.2, 4.4, -0.6)])], dn_pod: [new THREE.BoxGeometry(4.4, 3.4, 5), null], dn_emit: [new THREE.CylinderGeometry(0.6, 2, 7, 10), new THREE.TorusGeometry(2.6, 0.4, 8, 20)], dn_sentry: [new THREE.SphereGeometry(0.8, 10, 8), cyl(0.12, 1.8)], dn_core: [new THREE.IcosahedronGeometry(3.6, 2), null], dn_vent: [new THREE.BoxGeometry(7, 0.4, 8), null], dn_lance: [new THREE.SphereGeometry(4.6, 16, 12), cyl(1.6, 34)] };
  const kit = Object.fromEntries(Object.entries(KIT).map(([k, [a, b]]) => [k, [a && inst(a, red, 10), b && inst(b, mat, 10)]]));
  const field = glowMat('float h(vec2 q){ q=abs(fract(q)-.5); return max(q.x,q.y); } void main(){ vec2 q=p.zy*.45; float g=smoothstep(.42,.5,h(q)), e=pow(max(abs(u.x*2.-1.),abs(u.y*2.-1.)),6.), b=.5+.5*sin(p.y*1.3-t*5.+sin(p.z*.6+t)); gl_FragColor=vec4(c*(.06+.22*g*b+.5*e+.1*b)*k,1.);'), fields = [[24.6, -6.5, 26, 36, 11], [-24.6, -6.5, 26, 36, 11], [0, -1.5, -137, 9, 9]].map(([x, y, z, a, b]) => { const g = new THREE.PlaneGeometry(a, b, 1, 1); if (x) g.rotateY(Math.PI / 2); const o = mesh(g, field.clone(), half[z < SPLIT ? 1 : 0].in); o.position.set(x, y, z); return o; });
  const doors = plan.doors.map((d) => [-1, 1].map(() => mesh(new THREE.BoxGeometry(d[3] / 2, d[4], 1), red, half[d[2] < SPLIT ? 1 : 0].in))), exit = mesh(new THREE.BoxGeometry(9, 9, 1.2), red, half[1].in);
  const laser = new THREE.MeshBasicMaterial({ color: C.set(EMBER).multiplyScalar(3).clone() }), grid = [1, -1].map((s) => { const l = []; for (let i = 0; i < 4; i++) l.push(new THREE.CylinderGeometry(0.045, 0.045, plan.grid[3], 5).rotateZ(Math.PI / 2).translate(0, s * (0.5 + i * 0.95), 0)); const o = mesh(mergeGeometries(l), laser, half[1].in); o.position.set(...plan.grid.slice(0, 3)); return o; });
  const waveM = glowMat('void main(){ float n=sin(u.x*90.+t*9.)*sin(p.y*9.-t*14.); gl_FragColor=vec4(c*(.5+.6*n*n+pow(abs(u.y*2.-1.),10.)*2.)*k,1.);'), waves = [0, 1, 2].map(() => mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), waveM.clone(), half[1].in));
  const rift = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), portalMaterial(EMBER)); rift.visible = false; let clouds = null, home = [], beam = null, coreL = 0;
  const R = { root, mat, free: true, spheres: [], height: 2, anim() {}, own, half, kit, fields, dispose() { for (const o of own) { o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); } rift.geometry.dispose(); rift.material.dispose(); clouds?.geometry.dispose(); }, z: -999,
    /** ship: a new one takes this model; null: put it away. */
    reset(ship) {
      R.ship = ship; root.visible = !!ship; for (const o of [rift, clouds, beam]) o?.removeFromParent(); if (!ship) return; const { g, C: K } = ship, D = g.director; R.grow = D.mesh.visible ? D.grow : 0; D.mesh.visible = false; g.scene.add(rift); rift.visible = true; rift.position.set(K.qx, K.y, K.qz); rift.rotation.y = Math.atan2(K.hx, K.hz); R.open = 1;
      beam ??= (() => { const o = new THREE.Mesh(g.fx.beam.geometry, g.fx.beam.material.clone()); o.frustumCulled = false; return o; })(); beam.visible = false; g.scene.add(beam);
      if (!ship.small) { const r = (n, s) => { const t = Math.sin(n * 91.7 + s * 17.3) * 4375.5; return t - Math.floor(t); }; home = Array.from({ length: 34 }, (_, i) => { const t = r(i, 1) * 6.283, d = 0.35 + r(i, 2) * 0.9; return [Math.cos(t) * d, Math.sin(t) * d * 0.75, (r(i, 3) - 0.5) * 60, 34 + r(i, 4) * 34]; }); const F = g.world.scene?.fog?.color ?? g.scene.fog?.color ?? new THREE.Color(0x8890a0); if (clouds) clouds.geometry.dispose(); clouds = cards(home.map(() => [0, -900, 0, 1]), { map: 'cloud', color: C.copy(F).lerp(new THREE.Color(0xffffff), 0.25).getHex(), dark: 0.35, fade: 30, far: 1300, opacity: 0.85, speed: 3 }); clouds.material.uniforms.fogC.value.copy(F); g.scene.add(clouds); }
    },
    broke() {},
    place(e, c, back, t, alpha, dt) {
      const s = R.ship; if (!s || s.gone) return; const { g } = s; root.position.lerpVectors(s.p0, s.pp, alpha); root.quaternion.slerpQuaternions(s.q0, s.q, alpha); if (e.dead) { s.smoulder(dt); root.position.y -= s.sink ?? 0; }
      const zE = -260 - s.s, em = s.stage === 'enter' && zE > -150; for (const i of [0, 1]) { s.half(i, half[i].position, half[i].quaternion); half[i].updateMatrix(); H[i].copy(half[i].matrix).multiply(N.makeTranslation(-HINGE.x, -HINGE.y, -HINGE.z)); } R.z = em ? zE : -999;
      // the great rift, and the clouds it pushes aside
      if (R.open > 0) { R.grow += ((em ? 1 : 0) - R.grow) * (1 - Math.exp(-(em ? 1.4 : 1.1) * dt)); if (!em && R.grow < 0.02) { R.open = 0; rift.visible = false; if (clouds) clouds.visible = false; } rift.scale.setScalar(62 * R.grow); rift.material.uniforms.time.value += dt; if (clouds) { clouds.visible = true; clouds.material.uniforms.time.value += dt; clouds.material.uniforms.vis.value = smooth(clamp(R.grow * 1.4)); const A = clouds.geometry.attributes.iP, K = s.C, k = 60 + 62 * R.grow; home.forEach(([x, y, z, r], i) => { A.setXYZW(i, K.qx + K.hz * x * k + K.hx * z, K.y + y * k, K.qz - K.hx * x * k + K.hz * z, r); }); A.needsUpdate = true; } }
      // guns and other parts
      for (const [type, list] of [['dn_gun', s.guns], ['dn_flak', s.flak], ['dn_pod', s.pods], ['dn_emit', s.emit], ['dn_sentry', s.sentries], ['dn_core', [s.core]], ['dn_vent', s.vents], ['dn_lance', [s.lance]]]) {
        const [A, B] = kit[type]; let n = 0; for (const p of list) { if (p.dead || p.pv.z < R.z) continue; const h = H[p.pv.z < SPLIT ? 1 : 0], turn = type === 'dn_vent' || type === 'dn_core' ? 0 : p.yaw; E.set(0, turn, 0, 'YXZ'); if (type === 'dn_lance') Q.setFromUnitVectors(Z, s.L.dir); else Q.setFromEuler(E); if (p.up < 0 && type !== 'dn_lance') Q.multiply(FLIP); A.setMatrixAt(n, M.compose(P.copy(p.pv), Q, S).premultiply(h)); if (B) { if (type !== 'dn_lance') { E.set(-p.pit, p.yaw, 0, 'YXZ'); Q.setFromEuler(E); v.copy(Z).applyQuaternion(Q).multiplyScalar(-p.kick * 0.9); P.add(v); } B.setMatrixAt(n, M.compose(P, Q, S).premultiply(h)); } n++; } for (const o of [A, B]) if (o) { o.count = n; o.instanceMatrix.needsUpdate = true; }
      }
      s.fields.forEach((f, i) => { const o = fields[i]; o.visible = f.k > 0.02 && !em; o.material.uniforms.k.value = f.k; o.material.uniforms.t.value = t; });
      s.doors.forEach((d, i) => doors[i].forEach((o, j) => { o.position.set(d.x + (j ? 1 : -1) * (d.w / 4 + (d.k * d.w) / 2.05), d.y, d.z); o.visible = !em; })); exit.position.set(0, -1.5 + s.exit.k * 9, plan.tunnelDoor); exit.visible = !em && s.exit.k < 1;
      grid[0].visible = s.stage === 'open' && (s.grid.up === 1 || (s.grid.up > 0 && Math.sin(t * 60) > 0)); grid[1].visible = s.stage === 'open' && (s.grid.low === 1 || (s.grid.low > 0 && Math.sin(t * 60) > 0));
      waves.forEach((o, i) => { const W = s.R.waves[i], warn = !W && i === 2 && s.R.phase === 'warn'; o.visible = !!W || warn; if (!o.visible) return; const band = W ? W.band : s.R.band, r = W ? W.r : 4 + (1 - s.R.t) * 1.2; o.position.set(0, band ? 7.2 : -7.2, plan.core[2]); o.scale.set(r, 13.4, r); o.material.uniforms.k.value = W ? 1.4 * clamp((26 - W.r) / 8) : 0.35; o.material.uniforms.t.value = t; });
      const L = s.L; beam.visible = L.on > 0; if (L.on) { const u = beam.material.uniforms; v.copy(L.to).sub(L.from); const l = v.length(), k = L.on < 1 ? 0.16 : 4.6 * rand(0.9, 1.1); beam.position.copy(L.from); beam.quaternion.setFromUnitVectors(Z, v.multiplyScalar(1 / l)); beam.scale.set(k, k, l); u.c.value.set(EMBER); u.len.value = l; u.time.value = t; }
    } };
  return R;
}
/** The fighter: about seven metres. */
export function dartRig(world) {
  const root = new THREE.Group(), body = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x24262a, metalness: 0.5, roughness: 0.5 }); root.add(body); const o = new THREE.Mesh(mergeGeometries([new THREE.ConeGeometry(0.8, 7, 6).rotateX(Math.PI / 2), new THREE.BoxGeometry(6, 0.18, 2).translate(0, 0, -1.6)].map((g) => g.toNonIndexed())), mat); o.castShadow = true; o.userData.moves = true; body.add(o);
  return { root, mat, height: 1.4, spheres: [[0, 0, 0.8, 1.2], [0, 0, -1.6, 1.7]], hand: [0, 0, 3], anim(t, e) { body.rotation.set(-(e.pit ?? 0), 0, e.bank ?? 0, 'YXZ'); }, dispose() { o.geometry.dispose(); mat.dispose(); } };
}
