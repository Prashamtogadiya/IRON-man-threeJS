import * as THREE from 'three';
import { MATLIB, tex } from '../core/assets.js';
import { farPatch } from '../world/sunshadow.js';
/** Monster bodies made by tools/foes.py: one skin stretched over a set of bones. The fine relief, materials and glow come from its pictures. */
export const foes = { kinds: {}, upload: null };
let got = 0;
export async function loadFoes(base, small) {
  if (got >= (small ? 1 : 2)) return; got = small ? 1 : 2; const dir = base + 'foes/', [J, buf] = await Promise.all([fetch(dir + 'foes.json').then((r) => r.json()), fetch(dir + 'foes.bin').then((r) => r.arrayBuffer())]);
  await Promise.all(Object.entries(J).map(async ([name, k]) => {
    const pic = async (s) => { const b = await (await fetch(`${dir}${name}_${s}.jpg`)).blob(); let im = await createImageBitmap(b, { colorSpaceConversion: 'none' }); if (small) { const h = await createImageBitmap(im, { resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, resizeQuality: 'high' }); im.close(); im = h; } const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = small ? 1 : 4; t.needsUpdate = true; return t; };
    const [n, m, g] = await Promise.all(['n', 'm', 'g'].map(pic)), old = foes.kinds[name]; if (old) { old.maps.forEach((t) => t.dispose()); old.maps = [n, m, g]; old.up = false; return; }
    const V = k.v, P = new Float32Array(V * 3), N = new Float32Array(V * 3), q = new Uint16Array(buf, k.off, V * 4), a = new Int8Array(buf, k.off + V * 8, V * 4), G = new THREE.BufferGeometry(); for (let i = 0; i < V; i++) for (let j = 0; j < 3; j++) { P[i * 3 + j] = k.min[j] + (q[i * 4 + j] / 65535) * k.size[j]; N[i * 3 + j] = a[i * 4 + j] / 127; }
    G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(new Uint16Array(buf, k.off + V * 12, V * 2), (x) => x / 65535), 2));
    G.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(new Uint8Array(buf, k.off + V * 16, V * 4)), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(buf, k.off + V * 20, V * 4), (x) => x / 255), 4)); G.setIndex(new THREE.BufferAttribute(new (k.wide ? Uint32Array : Uint16Array)(buf, k.off + V * 24, k.t * 3), 1));
    G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, k.min[1] + k.size[1] / 2, 0), Math.hypot(...k.size) * 0.8); foes.kinds[name] = { geo: G, maps: [n, m, g], bones: k.bones, u: k.u, inv: k.bones.map((b) => new THREE.Matrix4().fromArray(b.m).invert()) };
  }));
}
/** Hide, stone and horn. The world decides the colours and which scanned rock the stone is made of. */
export function hide(kind, pal, glow, layer, scale = 1) {
  const K = foes.kinds[kind], m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.02, emissive: 0xffffff, emissiveIntensity: 0 }); if (!K.up && foes.upload) { K.up = true; K.maps.forEach(foes.upload); }
  const gone = m.userData.gone = { value: 0 }; m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.uGone = gone; Object.assign(s.uniforms, tex, { uFn: { value: K.maps[0] }, uFm: { value: K.maps[1] }, uFg: { value: K.maps[2] }, uPal: { value: pal.map((c) => new THREE.Color(c)) }, uVein: { value: new THREE.Color(glow) }, uFk: { value: new THREE.Vector4(layer, scale / K.u, 0, 0) }, uT: m.userData.t = { value: 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vL,vLn; varying vec2 vUk;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vLn=normal; vUk=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vLn; varying vec2 vUk; ${MATLIB} uniform sampler2D uFn; uniform sampler2D uFm; uniform sampler2D uFg; uniform vec3 uPal[3]; uniform vec3 uVein; uniform vec4 uFk; uniform float uT,uGone; float gV,gRg,gAsh; vec3 gD; float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 K=texture2D(uFm,vUk).rgb, q=vL*uFk.y; gV=texture2D(uFg,vUk).r*(1.-.9*clamp(uGone,0.,1.)); gAsh=0.; if(uGone>1.){ float ez=ns(q*1.1+3.)*.65+ns(q*4.6)*.35-(uGone-1.)*1.12; if(ez<0.) discard; gAsh=1.-smoothstep(0.,.1,ez); } float rk=clamp(1.3-abs(K.g-.5)*2.6,0.,1.), hn=smoothstep(.65,.95,K.g), n1=ns(q*1.7), n2=ns(q*8.), L=uFk.x;
        vec3 W=pow(abs(normalize(vLn)),vec3(5.)); W/=W.x+W.y+W.z; vec3 p=q*.5; vec2 a=p.zy, b=p.xz, e=p.xy, ax=dFdx(a), ay=dFdy(a), bx=dFdx(b), by=dFdy(b), ex=dFdx(e), ey=dFdy(e); vec3 mc=vec3(0.); gD=vec3(0.); gRg=0.;
        if(W.x>.04){ mc+=matC(a,ax,ay,L)*W.x; vec3 t=matN(a,ax,ay,L); gD+=vec3(0.,t.y,t.x)*W.x; gRg+=t.z*W.x; } if(W.y>.04){ mc+=matC(b,bx,by,L)*W.y; vec3 t=matN(b,bx,by,L); gD+=vec3(t.x,0.,t.y)*W.y; gRg+=t.z*W.y; } if(W.z>.04){ mc+=matC(e,ex,ey,L)*W.z; vec3 t=matN(e,ex,ey,L); gD+=vec3(t.x,t.y,0.)*W.z; gRg+=t.z*W.z; }
        vec3 c=K.b<.5?mix(uPal[0],uPal[1],K.b*2.):mix(uPal[1],uPal[2],K.b*2.-1.); c*=mix(vec3(1.),mc,rk*.85+(1.-rk)*(1.-hn)*.35); c*=(.72+.5*n1)*(.85+.3*n2); c=mix(c,c*vec3(1.3,.82,.78),(1.-rk)*(1.-hn)*smoothstep(.5,.85,ns(q*3.1+7.))*.5);
        diffuseColor.rgb=c*(.3+.7*K.r)*(1.-.5*gV)*(1.-.35*clamp(uGone,0.,1.)); gRg=mix(mix(.58+.22*n2,clamp(.35+.6*gRg,0.,1.),rk),.4+.15*n2,hn)+(1.-K.r)*.15; gD*=(rk*.9+(1.-rk)*(1.-hn)*.3); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(gRg,.2,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 N=normalize(normal), P=-vViewPosition, q0=dFdx(P), q1=dFdy(P); vec2 s0=dFdx(vUk), s1=dFdy(vUk); vec3 a=cross(q1,N), b=cross(N,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float k=sign(dot(cross(q0,q1),N))/sqrt(max(max(dot(T,T),dot(B,B)),1e-24)); // the sign: WebGPU counts rows downwards
        vec3 d=texture2D(uFn,vUk).xyz*2.-1.; d.xy+=vec2(gD.x+gD.z,gD.y)*.55; normal=normalize(T*(d.x*k)+B*(d.y*k)+N*max(d.z,.05)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float f=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.5); totalEmissiveRadiance*=.34+3.2*f+3.5*gV; } totalEmissiveRadiance+=uVein*gAsh*7.; totalEmissiveRadiance+=uVein*gV*(2.1+1.2*sin(uT*2.2+vL.y*1.6*uFk.y));');
  };
  m.customProgramCacheKey = () => 'flesh2'; return m;
}
/** Hangs a body on fresh bones inside `into`. Returns the bones by name; the right-hand one of a pair ends in R. */
export function flesh(kind, into, mat) {
  const K = foes.kinds[kind], B = {}, list = K.bones.map((b) => { const g = B[b.n] = new THREE.Group(); g.position.fromArray(b.at); (b.p ? B[b.p] : into).add(g); return g; });
  const mesh = new THREE.SkinnedMesh(K.geo, mat); mesh.castShadow = true; mesh.bind(new THREE.Skeleton(list, K.inv), new THREE.Matrix4()); into.add(mesh); B.mesh = mesh; return B;
}
