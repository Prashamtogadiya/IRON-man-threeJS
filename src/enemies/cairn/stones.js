import * as THREE from 'three';
import { rocks, pebbles, tex, MATLIB, MAT } from '../../core/assets.js';
import { far, farPatch } from '../../world/sunshadow.js';
import { NZ } from '../../fx/smoke.js';
// What Cairn is made of: thirty scanned rocks, a burning heart, and threads of melt that tie them together.
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color(), A = new THREE.Vector3();
/** Half the size of every stone, in metres. The order is that of a body: back, chest, collar, head, belly, hips, then arms and legs in pairs, then loose ones. */
export const SIZE = [[2.3, 2.1, 1.15], [1.3, 1.7, 1.3], [1.3, 1.7, 1.3], [1.8, 0.85, 1.35], [0.9, 1.05, 1.0], [1.45, 1.0, 1.15], [1.75, 0.95, 1.3], [1.5, 1.3, 1.4], [1.5, 1.3, 1.4], [0.9, 1.35, 0.95], [0.9, 1.35, 0.95], [1.1, 1.55, 1.1], [1.1, 1.55, 1.1], [1.45, 1.25, 1.4], [1.45, 1.25, 1.4], [1.1, 1.5, 1.15], [1.1, 1.5, 1.15], [1.05, 1.45, 1.1], [1.05, 1.45, 1.1], [1.2, 0.65, 1.7], [1.2, 0.65, 1.7],
  [0.8, 1.2, 0.7], [0.7, 1.0, 0.7], [0.7, 0.95, 0.6], [0.6, 0.8, 0.6], [0.6, 0.75, 0.55], [0.55, 0.7, 0.5], [0.5, 0.6, 0.5], [0.45, 0.6, 0.45], [0.45, 0.5, 0.4]];
export const N = SIZE.length;
/** Which stone hangs on which while it has the shape of a body. -1: on the heart. */
export const TIE = [-1, -1, -1, 0, 3, -1, 5, 0, 0, 7, 8, 9, 10, 11, 12, 6, 6, 15, 16, 17, 18, 0, 0, 7, 8, 0, 3, 6, 11, 12];

const made = {};
/** The scans, each stretched to fill a box from -1 to 1. */
export function shapes(small) {
  return (made[small ? 1 : 0] ??= (small ? pebbles : rocks).map((r) => {
    const g = new THREE.BufferGeometry(), p = r.attributes.position.clone(), n = r.attributes.normal.clone(); r.computeBoundingBox(); const b = r.boundingBox, c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    for (let i = 0; i < p.count; i++) { p.setXYZ(i, (p.getX(i) - c.x) / h.x, (p.getY(i) - c.y) / h.y, (p.getZ(i) - c.z) / h.z); P.set(n.getX(i) * h.x, n.getY(i) * h.y, n.getZ(i) * h.z).normalize(); n.setXYZ(i, P.x, P.y, P.z); }
    g.setAttribute('position', p); g.setAttribute('normal', n); g.setIndex(r.index); return g;
  }));
}
/** Black basalt with glowing seams. It is lit from inside by the heart. */
export function basalt(detail) {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a8480, roughness: 0.92, metalness: 0 }), U = (m.userData.u = { uCore: { value: new THREE.Vector3() }, uPow: { value: 1 }, uTm: { value: 0 } });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aHot; varying float vHot; varying vec3 vTp,vTn,vA,vB,vC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n { mat3 im=mat3(instanceMatrix); vec3 k=vec3(length(im[0]),length(im[1]),length(im[2])); vHot=aHot; vTp=position*k; vTn=normal/k; vA=(viewMatrix*vec4(im[0]/k.x,0.)).xyz; vB=(viewMatrix*vec4(im[1]/k.y,0.)).xyz; vC=(viewMatrix*vec4(im[2]/k.z,0.)).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vHot; varying vec3 vTp,vTn,vA,vB,vC; uniform vec3 uCore; uniform float uPow,uTm;\n#define HAS_NZ\n${NZ} ${MATLIB} float gHot; float gRg; vec3 gNl;
      vec2 seam(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(vn((i+g)*7.31+.5),vn((i+g)*5.17+21.3)); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return vec2(a,b-a); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 N=normalize(vTn), p=vTp*.42, W=pow(abs(N),vec3(6.)); W/=W.x+W.y+W.z; vec2 a=vec2(p.z,-p.y), b=p.xz, e=vec2(p.x,-p.y); vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b),ex=dFdx(e),ey=dFdy(e); vec3 c=vec3(0.), nn=vec3(0.); float rr=0., L=${MAT.rock}.;
        ${detail ? `if(W.x>.02){ c+=matC(a,ax,ay,L)*W.x; vec3 t=matN(a,ax,ay,L); nn+=vec3(0.,-t.y,t.x)*W.x; rr+=t.z*W.x; }
        if(W.y>.02){ c+=matC(b,bx,by,L)*W.y; vec3 t=matN(b,bx,by,L); nn+=vec3(t.x,0.,t.y)*W.y; rr+=t.z*W.y; }
        if(W.z>.02){ c+=matC(e,ex,ey,L)*W.z; vec3 t=matN(e,ex,ey,L); nn+=vec3(t.x,-t.y,0.)*W.z; rr+=t.z*W.z; }`
        : 'if(W.y>W.x&&W.y>W.z) c=matC(b,bx,by,L); else if(W.x>W.z) c=matC(a,ax,ay,L); else c=matC(e,ex,ey,L); rr=.8;'}
        gNl=normalize(N+nn*1.3); gRg=rr; vec2 s=W.x>.45?p.zy:W.y>.45?p.xz:p.xy; s=s*1.9+(vec2(vn(s*6.),vn(s*6.+9.))-.5)*.34; vec2 k=seam(s), k2=seam(s*2.3+4.); float edge=1.-smoothstep(.0,.075+.05*vHot,k.y), fine=(1.-smoothstep(.0,.06,k2.y))*.55, some=smoothstep(.4,.72,vn(s*.7+3.)+vHot*.3);
        gHot=clamp(max(edge,fine*some)*some,0.,1.); diffuseColor.rgb*=c*mix(vec3(.4,.37,.36),vec3(.22,.19,.18),smoothstep(.12,.0,k.y))*(.75+.5*vn(s*3.)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(.45+.6*gRg,.3,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(vA*gNl.x+vB*gNl.y+vC*gNl.z);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 L=(viewMatrix*vec4(uCore,1.)).xyz+vViewPosition; float d=dot(L,L), li=max(dot(normal,L)/sqrt(d)*.8+.2,0.)*uPow/(1.+d*.11), be=.8+.2*sin(uTm*2.1+vTp.y*1.4+vTp.x); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.27,.05)*li*8.+mix(vec3(1.,.07,.004),vec3(1.,.3,.035),gHot*gHot)*pow(gHot,1.7)*(.12+vHot*1.55)*be; }');
  };
  m.customProgramCacheKey = () => `cairn${detail}${far.fast}`; return m;
}
const FIRE = `float fire(vec2 q,float t){ float w=vn(q*1.3+vec2(0.,-t*1.1)); return vn(q*2.6+vec2(w*1.8,-t*1.9))*.6+vn(q*6.1+vec2(w*2.6,-t*3.1))*.4; }`;
const heart = () => new THREE.ShaderMaterial({ uniforms: { uNz: far.uNz, t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec3 n,v,p; uniform float t; void main(){ p=normalize(position); float b=sin(p.x*4.+t*2.1)*sin(p.y*5.-t*2.7)*sin(p.z*4.+t*1.7); n=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position*(1.+.1*b),1.); v=-q.xyz; gl_Position=projectionMatrix*q; }',
  fragmentShader: `varying vec3 n,v,p; uniform float t,k; ${NZ} ${FIRE} void main(){ float f=max(0.,dot(normalize(n),normalize(v))), a=atan(p.x,p.z); vec2 q=vec2(a*1.1,p.y*1.7); float h=fire(q*1.5,t*.5)*.72+fire(q*4.3+7.,t*.8)*.28, r=1.-abs(vn(q*3.1+vec2(h*2.4,-t*.35))*2.-1.), vein=pow(r,7.); vec3 c=mix(vec3(.1,.008,.002),vec3(1.15,.19,.018),smoothstep(.4,.68,h)); c+=vec3(2.3,.7,.1)*vein+vec3(2.6,1.35,.42)*smoothstep(.62,.8,h)+vec3(1.1,.2,.02)*pow(1.-f,2.2); gl_FragColor=vec4(c*k,1.);` + TONE });
/** Melt between the stones: bright inside, torn at the sides, dark when it is stretched thin. */
const melt = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { uNz: far.uNz, t: { value: 0 } }, vertexShader: 'varying vec3 c; varying vec2 q; varying float f; void main(){ c=instanceColor; mat4 m=modelViewMatrix*instanceMatrix; float w=1.-.62*sin(position.y*3.1416)*c.y; vec4 p=m*vec4(position.x*w,position.y,position.z*w,1.); q=vec2(atan(position.x,position.z)*.9,position.y*length(instanceMatrix[1].xyz)*.55); vec3 e=normalize(-p.xyz); f=abs(dot(normalize(mat3(m)*vec3(position.x,0.,position.z)),e)); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying vec3 c; varying vec2 q; varying float f; uniform float t; ${NZ} ${FIRE} void main(){ float h=fire(q+c.z*7.,t*.8)+f*.35, a=smoothstep(.34+.22*c.y,.5+.22*c.y,h); if(a<.04) discard; vec3 k=mix(vec3(.55,.035,.0),vec3(1.9,.48,.05),smoothstep(.5,.95,h))+vec3(1.3,.75,.25)*smoothstep(.9,1.15,h); gl_FragColor=vec4(k*c.x,a);` + TONE });
/** A jet out of the ground. x of the colour: how strong it is now. */
const jet = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNz: far.uNz, t: { value: 0 } }, vertexShader: 'varying vec3 c; varying vec2 q; varying float f,y; void main(){ c=instanceColor; y=position.y; mat4 m=modelViewMatrix*instanceMatrix; vec4 p=m*vec4(position.x*(.55+.6*y),y,position.z*(.55+.6*y),1.); q=vec2(atan(position.x,position.z)*1.6,y*3.2); f=abs(dot(normalize(mat3(m)*vec3(position.x,0.,position.z)),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying vec3 c; varying vec2 q; varying float f,y; uniform float t; ${NZ} ${FIRE} void main(){ float h=fire(q+c.z*9.,t*2.4)*(.45+.75*f), a=smoothstep(.25+.5*y,.62+.3*y,h+c.x*.22)*smoothstep(.0,.05,y)*(1.-smoothstep(.7,1.,y))*c.x; gl_FragColor=vec4(mix(vec3(1.1,.12,.01),vec3(3.2,1.25,.3),smoothstep(.4,.85,h)*(1.-y*.5))*a,1.);` + TONE });

export const JETS = 26;
export function cairnRig(world, detail = true) {
  // R.mat is only a stand-in: a warning shows in the seams and the heart, not as a red wash over the stone
  const small = !detail, root = new THREE.Group(), mat = basalt(detail), G = shapes(small), n = N / 3, sets = G.map((g0) => { const g = g0.clone(), hot = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(0.3), 1); hot.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHot', hot); const o = new THREE.InstancedMesh(g, mat, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.moves = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(o); return o; });
  const hm = heart(), core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, small ? 3 : 5), hm); core.frustumCulled = false; root.add(core);
  const cy = new THREE.CylinderGeometry(1, 1, 1, small ? 7 : 12, 6, true).translate(0, 0.5, 0), rm = melt(), ties = new THREE.InstancedMesh(cy, rm, N), jm = jet(), jets = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 18, 8, true).translate(0, 0.5, 0), jm, JETS); for (const o of [ties, jets]) { o.setColorAt(0, C.set(0)); o.frustumCulled = false; o.count = 0; o.userData.moves = true; root.add(o); } jets.renderOrder = 7;
  const R = { root, mat: new THREE.MeshStandardMaterial(), free: true, spheres: [[0, 0, 0, 5]], height: 12.6, hand: [0, 0, 0], anim() {}, meshes: sets }, at = Array.from({ length: N }, () => new THREE.Vector3()), H = new THREE.Vector3();
  const span = (o, i, a, b, r, x, y, z) => { Y.copy(b).sub(a); const l = Y.length() || 1; Y.multiplyScalar(1 / l); Z.set(Y.y, Y.z, -Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y - Y.x * Y.z)).normalize(); X.crossVectors(Y, Z); o.setMatrixAt(i, M.makeBasis(X, Y, Z).scale(S.set(r, l, r)).setPosition(a)); o.setColorAt(i, C.setRGB(x, y, z)); };
  R.place = (e, c, back, now, alpha) => {
    const B = e.S; H.lerpVectors(B.H0, B.H, alpha); core.position.copy(H); core.visible = B.size > 0.02; core.scale.setScalar(Math.max(0.01, B.size * (1 + 0.05 * Math.sin(now * 5)))); core.rotation.y = now * 0.5; hm.uniforms.t.value = rm.uniforms.t.value = jm.uniforms.t.value = now; hm.uniforms.k.value = B.glow * (1 + e.hitT * 0.6); const u = mat.userData.u; u.uCore.value.copy(H); u.uPow.value = B.glow * B.size; u.uTm.value = now;
    for (let i = 0; i < N; i++) { const s = B.L[i], o = sets[i % 3], k = (i / 3) | 0; P.lerpVectors(s.p0, s.p, alpha); at[i].copy(P); Q.slerpQuaternions(s.q0, s.q, alpha); const z = SIZE[i], g = Math.max(1e-3, s.k * (s.big ?? 1)); o.setMatrixAt(k, M.compose(P, Q, S.set(z[0] * g, z[1] * g, z[2] * g))); o.geometry.attributes.aHot.array[k] = s.hot; }
    for (const o of sets) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aHot.needsUpdate = true; }
    let n = 0; for (let i = 0; i < N; i++) { const s = B.L[i]; if (s.k < 0.6 || !s.tied || !(B.size > 0.3)) continue; const whole = B.mode === 'giant', t = whole ? s.tie : -1; if (!whole && (B.mode === 'wall' || B.mode === 'halo') && i % 3) continue; const a = t < 0 || B.L[t].k < 0.6 || !B.L[t].tied ? H : at[t], d = a.distanceTo(at[i]), w = Math.min(SIZE[i][0], SIZE[i][1]) * (!whole ? 0.24 : t < 0 ? 0.42 : 0.55), thin = Math.min(1, d / 14); if (d > 16 || d < 0.4) continue; span(ties, n++, a, at[i], w * (1 - 0.72 * thin), (0.75 + 0.5 * s.hot) * B.glow, thin, (i * 0.37) % 1); }
    ties.count = n; if (n) { ties.instanceMatrix.needsUpdate = true; ties.instanceColor.needsUpdate = true; }
    n = 0; for (const j of B.jets) { const f = j.t - j.T; if (f < 0 || n >= JETS) continue; const k = Math.min(1, f * 7) * Math.min(1, (j.last - f) * 2.6); if (k <= 0) continue; P.set(j.p.x, j.p.y - 0.4, j.p.z); A.set(j.p.x, j.p.y + j.h * Math.min(1, f * 6), j.p.z); span(jets, n++, P, A, j.r, k, 0, j.seed); }
    jets.count = n; if (n) { jets.instanceMatrix.needsUpdate = true; jets.instanceColor.needsUpdate = true; }
  };
  R.dispose = () => { root.removeFromParent(); mat.dispose(); for (const o of [...sets, ties, jets, core]) { o.geometry.dispose(); o.dispose?.(); } hm.dispose(); rm.dispose(); jm.dispose(); }; return R;
}
