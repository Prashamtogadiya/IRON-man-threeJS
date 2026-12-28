import * as THREE from 'three';
import { far, farPatch } from '../../world/sunshadow.js';
import { NZ, TONE } from '../../fx/smoke.js';
// What the Prism is made of: eighteen blades of clear crystal, a heart of white light, and rays in all colours.
const P = new THREE.Vector3(), H = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Color();
/** Half the size of each blade: six long petals, six middle ones, six short ones for the tail. */
export const BLADE = Array.from({ length: 18 }, (_, i) => (i < 6 ? [0.95, 4.1, 0.62] : i < 12 ? [0.72, 2.9, 0.5] : [0.52, 2.0, 0.4]).map((x, j) => x * (1 + 0.12 * Math.sin(i * 2.3 + j * 1.7))));
export const N = BLADE.length, RAYS = 20;
/** The colours of split light, from red to violet, and white at the end. */
export const HUES = [[1, 0.1, 0.05], [1, 0.4, 0.03], [1, 0.82, 0.08], [0.16, 1, 0.22], [0.06, 0.8, 1], [0.2, 0.28, 1], [0.7, 0.16, 1], [1, 1, 1]];

/** A crystal with n sides and a slanted point at each end, inside a box from -1 to 1. No two sides are equal. */
function blade(n, seed) {
  const p = [], r = (i) => 0.78 + 0.22 * Math.sin(i * 2.6 + seed), a = (i) => ((i % n) / n) * 6.2832 + 0.22 * Math.sin((i % n) * 3.1 + seed), at = (i, k, y, s) => [Math.cos(a(i)) * r(i % n) * k, y + s * Math.cos(a(i) + seed), Math.sin(a(i)) * r(i % n) * k], T = [0.1, 1, -0.06], D = [-0.08, -1, 0.1];
  for (let i = 0; i < n; i++) { const b0 = at(i, 0.6, -0.72, 0.05), b1 = at(i + 1, 0.6, -0.72, 0.05), m0 = at(i, 1, 0.18, 0.1), m1 = at(i + 1, 1, 0.18, 0.1), t0 = at(i, 0.66, 0.62, 0.12), t1 = at(i + 1, 0.66, 0.62, 0.12); p.push(...b0, ...D, ...b1, ...b0, ...b1, ...m0, ...m0, ...b1, ...m1, ...m0, ...m1, ...t0, ...t0, ...m1, ...t1, ...t0, ...t1, ...T); }
  const g = new THREE.BufferGeometry(); for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  { const q = g.attributes.position, o = g.attributes.normal; if (q.getX(9) * o.getX(9) + q.getZ(9) * o.getZ(9) < 0) { for (let i = 0; i < q.count; i += 3) { const x = [q.getX(i), q.getY(i), q.getZ(i)]; q.setXYZ(i, q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)); q.setXYZ(i + 1, ...x); } g.computeVertexNormals(); } } return g;
}
/** Clear crystal. The three colours of light bend by different amounts, so every crack inside it has a coloured edge; and the heart shines into it from the root. */
function crystal(detail) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.12, envMapIntensity: 1.7 }), U = (m.userData.u = { uCore: { value: new THREE.Vector3() }, uPow: { value: 1 }, uTm: { value: 0 } });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aHot; uniform vec3 uCore; varying vec2 vHot; varying vec3 vTp,vTn,vLv,vLc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n { mat3 im=mat3(instanceMatrix); vec3 k=vec3(length(im[0]),length(im[1]),length(im[2])); mat3 r=mat3(im[0]/k.x,im[1]/k.y,im[2]/k.z); vHot=aHot; vTp=position*k; vTn=normal/k; vec3 o=instanceMatrix[3].xyz; vLv=vTp-(cameraPosition-o)*r; vLc=(uCore-o)*r; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vHot; varying vec3 vTp,vTn,vLv,vLc; uniform float uPow,uTm;\n#define HAS_NZ\n${NZ} vec3 gE;
      float ins(vec3 p){ float a=vn(p.xy*vec2(1.5,.55)+p.z*1.3+vHot.y*17.), b=vn(p.zy*vec2(2.1,.8)+p.x*1.7+vHot.y*31.); return smoothstep(.07,0.,abs(a-.5))*.75+smoothstep(.045,0.,abs(b-.52))*.7+smoothstep(.6,.95,a*.5+b*.5)*.4; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N=normalize(vTn), V=normalize(vLv); float nv=clamp(-dot(N,V),0.,1.), f=pow(1.-nv,4.); vec3 r=refract(V,N,.7), g=refract(V,N,.66), b=refract(V,N,.62); float th=.35+.9*nv;
        vec3 c=vec3(ins(vTp+r*th),ins(vTp+g*th),ins(vTp+b*th))${detail ? '*.7+vec3(ins(vTp*1.7+r*th*2.4),ins(vTp*1.7+g*th*2.4),ins(vTp*1.7+b*th*2.4))*.45' : ''};
        vec3 L=vLc-vTp; float d=length(L), th2=max(0.,dot(normalize(-V),normalize(-L)))*.5+.5, li=uPow*(1./(1.+d*d*.06))*(.35+.65*th2*th2); float hue=vTp.y*.55+nv*3.+vHot.y*6.; vec3 rb=clamp(abs(mod(hue+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);
        diffuseColor.rgb=mix(vec3(.05,.07,.1),vec3(.55,.6,.68),clamp(c*.8,0.,1.)); gE=c*(vec3(.12,.15,.22)+vec3(1.,.95,.9)*li*1.5)+mix(vec3(1.),rb*1.7,.75)*f*(.2+li*1.3)+vec3(.55,.75,1.)*li*.16+mix(vec3(1.,.96,.9),rb*1.8,.45)*vHot.x*(.35+1.3*c.g+f*1.6); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=.04+.1*vn(vTp.xy*3.+vTp.z);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;');
  };
  m.customProgramCacheKey = () => `prism${detail}${far.fast}`; return m;
}
const heart = () => new THREE.ShaderMaterial({ uniforms: { uNz: far.uNz, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 n,v,p; void main(){ p=position; n=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position,1.); v=-q.xyz; gl_Position=projectionMatrix*q; }',
  fragmentShader: `varying vec3 n,v,p; uniform float t,k; ${NZ} void main(){ vec3 d=normalize(p); float f=max(0.,dot(normalize(n),normalize(v))), a=vn(d.xy*3.+vec2(t*.7,d.z*2.))*.6+vn(d.zy*7.-t*1.1)*.4, h=(1.-f)*5.+t*.8; vec3 rb=clamp(abs(mod(h+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); gl_FragColor=vec4((vec3(1.5,1.6,1.9)*(.55+1.5*a*f)+rb*pow(1.-f,1.4)*2.6)*k,1.);` + TONE });
/** The glow around the heart, with thin spikes like light in a lens. */
const halo = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNz: far.uNz, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 q; varying float nr; void main(){ q=position.xy; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); nr=smoothstep(3.,30.,-v.z)*.85+.15; v.xyz-=normalize(v.xyz)*1.5; v.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*v; }',
  fragmentShader: `varying vec2 q; varying float nr; uniform float t,k; ${NZ} void main(){ float r=length(q); if(r>1.) discard; float a=atan(q.y,q.x), sp=pow(vn(vec2(a*5.+t*.13,3.))*.55+vn(vec2(a*13.-t*.2,8.))*.45,3.)*2.4; float h=r*6.5+.4; vec3 rb=clamp(abs(mod(h+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); float g=pow(1.-r,3.); vec3 c=vec3(.8,.88,1.)*(g*g*1.1+g*sp*.8)+rb*g*.3; gl_FragColor=vec4(c*k*nr,1.);` + TONE });
/** A ray: white inside, coloured outside, with light that runs along it. colour: hue times strength. */
const ray = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNz: far.uNz, t: { value: 0 } }, vertexShader: 'varying vec3 c; varying vec2 q; varying float f; void main(){ c=instanceColor; mat4 m=modelViewMatrix*instanceMatrix; vec4 p=m*vec4(position,1.); q=vec2(position.y*length(instanceMatrix[1].xyz),atan(position.x,position.z)); f=abs(dot(normalize(mat3(m)*vec3(position.x,0.,position.z)),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying vec3 c; varying vec2 q; varying float f; uniform float t; ${NZ} void main(){ float k=max(c.r,max(c.g,c.b)), n=vn(vec2(q.x*.35-t*26.,q.y*.6))*.6+vn(vec2(q.x*1.3-t*47.,q.y*1.3))*.4, e=pow(f,2.2), core=smoothstep(.8,.99,f); vec3 h=c/max(k,1e-3); gl_FragColor=vec4((h*e*(.45+1.1*n)+mix(h,vec3(1.),.8)*core*2.2)*k,1.);` + TONE });

export function prismRig(world, detail = true) {
  const root = new THREE.Group(), mat = crystal(detail), n = N / 2, sets = [blade(6, 1.3), blade(5, 4.1)].map((g) => { const hot = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHot', hot); const o = new THREE.InstancedMesh(g, mat, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(o); return o; });
  const hm = heart(), core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, detail ? 1 : 0), hm), gm = halo(), glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gm); for (const o of [core, glow]) { o.frustumCulled = false; root.add(o); } glow.renderOrder = 7;
  const rm = ray(), rays = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, detail ? 14 : 7, 1, true).translate(0, 0.5, 0), rm, RAYS); rays.setColorAt(0, C.set(0)); rays.frustumCulled = false; rays.count = 0; rays.userData.moves = true; rays.renderOrder = 8; root.add(rays);
  const R = { root, mat: new THREE.MeshStandardMaterial(), free: true, spheres: [[0, 0, 0, 5]], height: 9, hand: [0, 0, 0], anim() {}, meshes: sets };
  R.place = (e, c, back, now, alpha) => {
    const D = e.S; H.lerpVectors(D.H0, D.H, alpha); core.position.copy(H); glow.position.copy(H); const z = Math.max(0.01, D.size); core.visible = D.size > 0.02; glow.visible = D.size > 0.02; core.scale.setScalar(z * (1 + 0.04 * Math.sin(now * 6))); core.rotation.set(now * 0.7, now * 1.1, 0); glow.scale.setScalar(z * (5 + 4.5 * D.open + 3 * D.glow)); hm.uniforms.t.value = gm.uniforms.t.value = rm.uniforms.t.value = now; hm.uniforms.k.value = 0.6 + 0.6 * D.glow + e.hitT * 0.8; gm.uniforms.k.value = 0.22 + 0.42 * D.glow; const u = mat.userData.u; u.uCore.value.copy(H); u.uPow.value = D.glow * D.size; u.uTm.value = now;
    for (let i = 0; i < N; i++) { const s = D.L[i], o = sets[i % 2], k = i >> 1; P.lerpVectors(s.p0, s.p, alpha); Q.slerpQuaternions(s.q0, s.q, alpha); const b = BLADE[i], g = Math.max(1e-3, s.k); o.setMatrixAt(k, M.compose(P, Q, S.set(b[0] * g, b[1] * g, b[2] * g))); const h = o.geometry.attributes.aHot.array; h[k * 2] = s.hot; h[k * 2 + 1] = (i * 0.37) % 1; }
    for (const o of sets) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aHot.needsUpdate = true; }
    let q = 0; for (const r of D.rays) { if (r.k <= 0.004 || q >= RAYS) continue; A.lerpVectors(r.a0, r.a, alpha); B.lerpVectors(r.b0, r.b, alpha); Y.copy(B).sub(A); const l = Y.length() || 1; Y.multiplyScalar(1 / l); Z.set(Y.y, Y.z, -Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y - Y.x * Y.z)).normalize(); X.crossVectors(Y, Z); rays.setMatrixAt(q, M.makeBasis(X, Y, Z).scale(S.set(r.w, l, r.w)).setPosition(A)); rays.setColorAt(q++, C.setRGB(r.c[0] * r.k, r.c[1] * r.k, r.c[2] * r.k)); }
    rays.count = q; rays.visible = q > 0; if (q) { rays.instanceMatrix.needsUpdate = true; rays.instanceColor.needsUpdate = true; }
  };
  R.dispose = () => { root.removeFromParent(); mat.dispose(); for (const o of [...sets, core, glow, rays]) { o.geometry.dispose(); o.dispose?.(); } hm.dispose(); gm.dispose(); rm.dispose(); }; return R;
}
