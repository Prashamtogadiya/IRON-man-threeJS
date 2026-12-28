import * as THREE from 'three';
import { buildParts, part, clamp, ease } from '../../core/util.js';
import { LATTICE as D } from './spec.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), P0 = new THREE.Vector3(), S = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Q = new THREE.Quaternion(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1);
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const box = (x, y, z, sx, sy, sz, t = 0) => part(new THREE.BoxGeometry(sx, sy, sz), t, [x, y, z]), PAL = [0x3a4048, 0xb8791e, 0x15171b, 0x9aa2aa];
/** Stand-in shapes, used when the model files are missing. */
const rough = () => Object.fromEntries(Object.entries({
  body: [box(0, 0.3, 0, 5, 3, 7), box(0, 1.5, -5.5, 4.4, 4, 4.6, 1), box(0, 0, 3.6, 2.2, 1.6, 1.4, 2)], head: [box(0, 0, 0.6, 2.2, 1.5, 2.6, 1), box(0, 0, 1.9, 1.2, 0.5, 0.4, 3)], door: [box(0.8, 0, 0, 1.6, 0.25, 3.6, 1)], core: [part(new THREE.SphereGeometry(1.1, 20, 14), 3)], mast: [box(0, 2, 0, 0.3, 4, 0.3, 3)],
  coxa: [box(0, 0.75, 0, 1.1, 1.7, 1.1)], femur: [box(0, 4.2, 0, 0.9, 8.4, 1.3, 1)], tibia: [box(0, 5, 0, 0.6, 10.2, 0.9)], foot: [box(0, 0, 0, 1.5, 0.5, 1.8, 2)], cyl: [part(new THREE.CylinderGeometry(0.24, 0.24, 2.6, 10), 2, [0, 1.3, 0])], rod: [part(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 8), 3, [0, 1.3, 0])],
}).map(([n, l]) => [n, buildParts(l, PAL)]));
export const KIT = { geo: null, mat: null };

/** Frame with y along a to b; z points to the outside of the bend. */
function limb(a, b, out, M_, s = 1) { Y.copy(b).sub(a).normalize(); Z.copy(out).addScaledVector(Y, -out.dot(Y)); if (Z.lengthSq() < 1e-5) Z.set(Y.y, Y.z, Y.x); Z.normalize(); X.crossVectors(Y, Z); if (s !== 1) { X.multiplyScalar(s); Y.multiplyScalar(s); Z.multiplyScalar(s); } return M_.makeBasis(X, Y, Z).setPosition(a); }

export function latticeRig() {
  const G = KIT.geo ?? (KIT.geo = rough()), root = new THREE.Group(), mat = KIT.mat?.() ?? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.42, envMapIntensity: 1.2 }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 0.55, 0.25) });
  const mesh = (n, m = mat) => { const o = new THREE.Mesh(G[n], m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; o.matrixAutoUpdate = false; root.add(o); return o; }, many = (n, k, m = mat) => { const o = new THREE.InstancedMesh(G[n], m, k); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(o); return o; };
  const body = mesh('body'), head = mesh('head'), doors = [mesh('door'), mesh('door')], core = mesh('core', lamp), mast = mesh('mast'), T = { coxa: many('coxa', 8), femur: many('femur', 8), tibia: many('tibia', 8), foot: many('foot', 8), cyl: many('cyl', 16), rod: many('rod', 16) };
  // cables: a dark wire and a glow around it
  const cy = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), wire = new THREE.InstancedMesh(cy, new THREE.MeshStandardMaterial({ color: 0x20262c, metalness: 0.8, roughness: 0.4 }), 24), glow = new THREE.InstancedMesh(cy, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 c; varying float z,f; void main(){ c=instanceColor; mat4 m=modelViewMatrix*instanceMatrix; z=position.z*length(instanceMatrix[2].xyz); vec3 n=normalize(mat3(m)*vec3(position.xy/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),0.)); vec4 p=m*vec4(position,1.); vec3 a=normalize((m*vec4(0.,0.,1.,0.)).xyz), e=normalize(-p.xyz); e=normalize(e-a*dot(e,a)); f=abs(dot(n,e)); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 c; varying float z,f; uniform float t; void main(){ float g=pow(f,3.), r=pow(.5+.5*sin(z*.9-t*21.),18.)*1.4+.55+.2*sin(z*7.+t*37.); gl_FragColor=vec4(c*(g*r+smoothstep(.93,1.,f)*1.6),1.);' + TONE }), 24);
  for (const o of [wire, glow]) { o.frustumCulled = false; o.count = 0; o.userData.moves = true; root.add(o); } glow.setColorAt(0, new THREE.Color()); glow.renderOrder = 7;
  const R = { root, mat: { emissive: new THREE.Color(), emissiveIntensity: 0, userData: {} }, free: true, spheres: [[0, 0, 0, 5]], height: 9, hand: [0, 0, 0], anim() {}, beams: [0, 1].map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), on: 0, show: false, m: null })) }, J = new THREE.Vector3(), K = new THREE.Vector3(), A = new THREE.Vector3(), foot = new THREE.Vector3(), H = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), C = new THREE.Color(); let lastA = 1;
  const strut = (i, from, to) => { limb(from, to, F, M); T.cyl.setMatrixAt(i, M); limb(to, from, F, M); T.rod.setMatrixAt(i, M); };
  R.place = (e, c, back, now) => {
    const B = e.S, W = B.W; if (e.dead) { B.after(e.dead); c = e.pos; } const mv = e.prev.distanceTo(e.pos), al = mv > 1e-3 ? clamp(c.distanceTo(e.prev) / mv) : lastA; lastA = al; const g = e.grow < 1 ? 0.25 + 0.75 * e.grow * (2 - e.grow) : 1;
    Q.copy(W.q0).slerp(W.q, al); const L = W.lean; if (L.lengthSq() > 1e-6) { v.crossVectors(UP, L); const l = v.length(); if (l > 1e-4) Q.premultiply(q.setFromAxisAngle(v.multiplyScalar(1 / l), l * 0.16)); } P0.copy(c).addScaledVector(L, 0.7).addScaledVector(W.up, W.dip);
    S.setScalar(g); body.matrix.compose(P0, Q, S);
    // head: follows the hero, within what the neck allows
    v.copy(B.look).applyQuaternion(q.copy(Q).invert()); v.z = Math.max(v.z, Math.hypot(v.x, v.y) * 0.45); v.normalize(); q.setFromUnitVectors(ZZ, v); w.set(...D.head).multiplyScalar(g).applyQuaternion(Q).add(P0); head.matrix.compose(w, q.premultiply(Q), S);
    doors.forEach((d, i) => { const s = i ? -1 : 1; v.set(s * 1.75, -1.35, -0.35).multiplyScalar(g).applyQuaternion(Q).add(P0); q.setFromAxisAngle(ZZ, s * B.doors * -1.9 + (i ? 0 : Math.PI)); d.matrix.compose(v, q.premultiply(Q), S); });
    v.set(...D.core).multiplyScalar(g).applyQuaternion(Q).add(P0); core.matrix.compose(v, Q, S.setScalar(g * (0.92 + 0.1 * Math.sin(now * 9) * B.doors))); lamp.color.setRGB(4.2, 0.55, 0.25).multiplyScalar(0.25 + 0.75 * B.doors * (0.85 + 0.15 * Math.sin(now * 23)));
    v.set(0, 1.4 - 2.6 * (1 - B.mast), -1).applyQuaternion(Q).add(P0); mast.visible = B.mast > 0.02; mast.matrix.compose(v, Q, S.setScalar(1));
    for (const L of W.legs) {
      const i = L.i; foot.lerpVectors(L.foot0, L.foot, al); if (g < 1) foot.sub(P0).multiplyScalar(g).add(P0); if (L.jolt > 0) foot.addScaledVector(W.up, L.jolt * 0.12 * Math.sin(now * 70)); W.solve(L, P0, Q, foot, J, K, A); F.copy(L.P); H.copy(L.hip).multiplyScalar(g).applyQuaternion(Q).add(P0);
      T.coxa.setMatrixAt(i, limb(H, J, F, M, g)); T.femur.setMatrixAt(i, limb(J, K, F, M, g));
      // two struts: hip to thigh, thigh to shin
      Y.set(0, 1, 0).applyQuaternion(Q); a.copy(H).addScaledVector(Y, -0.95 * g).lerp(J, 0.35); b.copy(J).lerp(K, 0.36).addScaledVector(F, -0.55 * g); strut(i * 2, a, b);
      if (L.off) { const R_ = L.wreck; if (R_) { v.lerpVectors(R_.p0, R_.p, al); q.copy(R_.q0).slerp(R_.q, al); w.set(0, -D.tibia / 2, 0).applyQuaternion(q).add(v); S.setScalar(1); T.tibia.setMatrixAt(i, M.compose(w, q, S)); w.set(0, D.tibia / 2, 0).applyQuaternion(q).add(v); T.foot.setMatrixAt(i, M.compose(w, q.multiply(Q.setFromAxisAngle(X.set(1, 0, 0), 2.5)), S)); Q.copy(W.q0).slerp(W.q, al); } S.setScalar(0); T.cyl.setMatrixAt(i * 2 + 1, M.compose(K, Q, S)); T.rod.setMatrixAt(i * 2 + 1, M); S.setScalar(1); continue; }
      T.tibia.setMatrixAt(i, limb(K, A, F, M, g)); a.copy(J).lerp(K, 0.62).addScaledVector(F, 0.62 * g); Y.copy(A).sub(K).normalize(); Z.copy(F).addScaledVector(Y, -F.dot(Y)).normalize(); b.copy(K).addScaledVector(Y, 2.1 * g).addScaledVector(Z, 0.72 * g); strut(i * 2 + 1, a, b);
      v.copy(A).sub(H).addScaledVector(L.n, -v.dot(L.n)).normalize(); Y.copy(L.n); Z.copy(v); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); T.foot.setMatrixAt(i, M.makeBasis(X, Y, Z).scale(S.setScalar(g)).setPosition(A)); S.setScalar(1);
    }
    for (const o of Object.values(T)) o.instanceMatrix.needsUpdate = true;
    // cables
    let n = 0; const seg = (p, r, k, c) => { const l = p.distanceTo(r); if (l < 0.05 || n >= 24) return; q.setFromUnitVectors(ZZ, v.copy(r).sub(p).multiplyScalar(1 / l)); wire.setMatrixAt(n, M.compose(p, q, S.set(0.055 * k, 0.055 * k, l))); glow.setMatrixAt(n, M.compose(p, q, S.set(0.3 * k, 0.3 * k, l))); glow.setColorAt(n++, c); };
    for (const o of B.cables.list) { if (o.st === 0) { if (o.t > 0) seg(o.a, o.b, 0.32, C.setRGB(2.4, 0.22, 0.1).multiplyScalar(0.5 + 0.5 * Math.sin(o.t * 26) ** 2)); } else if (o.st < 3) { b.copy(o.a).lerp(o.b, o.k); seg(o.a, b, 1, C.setRGB(0.25, 1.5, 1.9)); } else { const k = 1 - o.t / 0.55; b.copy(o.a).lerp(o.b, o.at); w.copy(o.a).lerp(b, k * k); w.y -= o.t * o.t * 14; seg(o.a, w, k, C.setRGB(0.3, 1, 1.2)); w.copy(o.b).lerp(b, k * k); w.y -= o.t * o.t * 14; seg(o.b, w, k, C.setRGB(0.3, 1, 1.2)); } } S.setScalar(1);
    wire.count = glow.count = n; wire.visible = glow.visible = n > 0; if (n) { wire.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = glow.instanceColor.needsUpdate = true; glow.material.uniforms.t.value = now; }
    const fx = B.g.fx; for (const o of R.beams) { if (!o.show && !o.m) continue; if (!o.m) { o.m = new THREE.Mesh(fx.beam.geometry, fx.beam.material.clone()); o.m.frustumCulled = false; o.m.userData.moves = true; root.add(o.m); } o.m.visible = o.show && !e.dead; if (!o.show) continue; const l = o.a.distanceTo(o.b), k = o.on < 1 ? 0.07 : 0.85 * (0.92 + 0.16 * Math.random()), U = o.m.material.uniforms; o.m.position.copy(o.a); o.m.quaternion.setFromUnitVectors(ZZ, v.copy(o.b).sub(o.a).multiplyScalar(1 / l)); o.m.scale.set(k, k, l); U.c.value.set(o.on < 1 ? 0xff2a18 : 0xff5a28); U.len.value = l; U.time.value = now; }
  };
  R.dispose = () => { root.removeFromParent(); mat.dispose(); lamp.dispose(); for (const o of [...Object.values(T), wire, glow]) o.dispose(); cy.dispose(); wire.material.dispose(); glow.material.dispose(); for (const o of R.beams) o.m?.material.dispose(); };
  return R;
}
