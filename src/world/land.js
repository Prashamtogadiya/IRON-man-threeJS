import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex } from '../core/assets.js';
import { farPatch, matte, far } from './sunshadow.js';
import { NOISE } from './shaders.js';
const col = (h) => new THREE.Color(h);

/** Open terrain. sand: wind ripples, slip faces, glints, banded cliffs. alien: mossy shelves, rock faces, glowing veins and shoreline. */
export function landMaterial(def, detail) {
  const m = matte(detail, { roughness: 1 }), L = def.land, sand = L.type === 'sand', d = new THREE.Vector3(...def.sunDir).normalize();
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, { cA: { value: col(L.a) }, cB: { value: col(L.b) }, cR: { value: col(L.rock) }, cG: { value: col(L.glow ?? 0) }, uT: m.userData.time = { value: 0 }, uSun: { value: d } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vW,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position; vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW,vNw; uniform vec3 cA,cB,cR,cG,uSun; uniform float uT; vec3 gE; float gRg; ${NOISE} ${MATLIB}`)
      .replace('#include <color_fragment>', `{
        vec2 q=vW.xz; vec3 N=normalize(vNw); float slope=1.-N.y, h=vW.y; vec2 qx=dFdx(q),qy=dFdy(q); float w=max(length(qx),length(qy)); gE=vec3(0.);
        float big=vn(q*.012+3.)*.6+vn(q*.05)*.4, mid=vn(q*.31);
        vec2 sd=abs(N.x)>abs(N.z)?q.yx:q; vec2 sv=vec2(sd.x,-h)*.09; vec2 svx=dFdx(sv),svy=dFdy(sv); vec3 side=slope>.08?matC(sv,svx,svy,9.):vec3(1.); vec3 sn=${detail ? 'slope>.08?matN(sv,svx,svy,9.):vec3(0.,0.,.8)' : 'vec3(0.,0.,.8)'};
        vec3 sT=abs(N.x)>abs(N.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); ${sand ? `
        float rock=max(smoothstep(.3,.42,slope+(mid-.5)*.1)*smoothstep(20.,34.,h), smoothstep(60.,95.,h+big*30.));
        vec3 c=mix(cB,cA,smoothstep(.25,.75,big))*(.9+.2*mid);
        vec2 uv=q*.22; vec3 g=matC(uv,qx*.22,qy*.22,8.); c*=mix(vec3(1.),g,.22);
        vec2 dir=normalize(vec2(.93,.37)); float ph=dot(q,dir)*6.2+vnx(q*.13)*9.+vnx(q*.6)*1.6, fw=fwidth(ph), rk=(1.-smoothstep(.7,2.2,fw))*(1.-smoothstep(.12,.3,slope))*(.35+.65*vn(q*.03+8.));
        float sa=sin(ph)+.28*sin(2.*ph+.9); c*=1.+.07*sa*rk; float dh=(cos(ph)+.56*cos(2.*ph+.9))*rk;
        vec3 n2=N; n2.xz-=dir*dh*.27; float ph2=dot(q,normalize(vec2(.8,-.45)))*.9+vnx(q*.04)*7.; n2.xz-=normalize(vec2(.8,-.45))*cos(ph2)*.07*(1.-smoothstep(.8,2.4,fwidth(ph2)));
        ${detail ? `vec3 fn=matN(uv,qx*.22,qy*.22,8.); n2.xz+=fn.xy*.3; 
        vec2 gc=floor(q*75.); vec3 V=normalize(cameraPosition-vW), Hh=normalize(V+uSun); vec3 gn=normalize(vec3(h21(gc)-.5,.55,h21(gc+7.3)-.5)+N*.3); float gl=pow(max(dot(gn,Hh),0.),220.)*(1.-smoothstep(.004,.02,w)); gE+=vec3(1.,.86,.62)*min(gl,1.)*1.1*max(dot(N,uSun)*3.,0.);` : ''}
        float band=vn(vec2(h*.42+vn(q*.02)*5.,3.))*.6+vn(vec2(h*1.7+vn(q*.05)*3.,8.))*.4; vec3 rc=cR*(.6+.75*band)*side; c=mix(c,rc,rock); n2=mix(n2,normalize(N+(sT*sn.x-vec3(0.,1.,0.)*sn.y)),rock);
        gRg=mix(.97,.86,rock);` : `
        float rock=smoothstep(.1,.24,slope+(mid-.5)*.12); float high=smoothstep(75.,150.,h+big*40.);
        vec2 uv=q*.2; vec3 g=matC(uv,qx*.2,qy*.2,7.), fn=${detail ? 'matN(uv,qx*.2,qy*.2,7.)' : 'vec3(0.,0.,.9)'};
        vec3 c=mix(cB,cA,smoothstep(.3,.7,big))*(.75+.5*mid)*mix(vec3(1.),g,.75); vec3 rc=cR*(.55+.8*vn(vec2(h*.5,big*6.)))*side; c=mix(c,rc,max(rock,high));
        vec3 n2=normalize(mix(N+vec3(fn.x,0.,fn.y)*.8,N+(sT*sn.x-vec3(0.,1.,0.)*sn.y),max(rock,high)));
        float vk=abs(vn(q*.045+7.)-.5)+abs(vn(q*.17)-.5)*.32+(vn(q*1.3)-.5)*.04; float vein=1.-smoothstep(.0,.05,vk); c*=1.-.6*(1.-smoothstep(.0,.14,vk));
        float pulse=.55+.45*sin(uT*1.1+vn(q*.02)*18.); gE+=cG*vein*vein*pulse*1.6*(1.-high);
        float shore=1.-smoothstep(0.,2.6,abs(h+4.1)+mid*.8); gE+=cG*shore*.32; c*=1.-.4*step(h,-3.9);
        float sp=step(.994,h21(floor(q*3.)))*smoothstep(.2,.06,length(fract(q*3.)-.5))*(1.-smoothstep(.02,.14,w))*(1.-rock); gE+=mix(cG,vec3(1.,.5,.9),h21(floor(q*3.)+4.))*sp*(.6+.6*sin(uT*2.+h21(floor(q*3.)+2.)*40.));
        gRg=mix(.9,.55,max(rock,high));`}
        diffuseColor.rgb=c; gNw=normalize(n2); gNk=${detail ? '1.' : '.75'}*(1.-smoothstep(1.5,9.,w)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRg;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;').replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  m.customProgramCacheKey = () => 'land' + L.type + detail; return m;
}

/** Glowing shallow water for the alien world. */
export function liquidMaterial(color, detail) {
  const m = new THREE.MeshStandardMaterial({ color: col(color).multiplyScalar(0.12), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 });
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.uT = m.userData.time = { value: 0 }; s.uniforms.cG = { value: col(color) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vW; uniform float uT; uniform vec3 cG; ${NOISE}`)
      .replace('#include <normal_fragment_maps>', `{ float f=1.-smoothstep(.1,1.2,fwidth(vW.x)+fwidth(vW.y)); vec2 p=vW*.55+vec2(uT*.35,-uT*.2), p2=vW*1.3-vec2(uT*.3,uT*.45); vec2 g=vec2(vnx(p+vec2(.2,0.))-vnx(p-vec2(.2,0.)),vnx(p+vec2(0.,.2))-vnx(p-vec2(0.,.2)))*.6+vec2(vnx(p2+vec2(.2,0.))-vnx(p2-vec2(.2,0.)),vnx(p2+vec2(0.,.2))-vnx(p2-vec2(0.,.2)))*.35; normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*f*.9); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float c1=abs(vn(vW*.3+uT*.12)-.5)+abs(vn(vW*.8-uT*.17)-.5)*.5; totalEmissiveRadiance+=cG*(.07+.5*pow(1.-smoothstep(0.,.22,c1),2.)*(1.-smoothstep(60.,420.,distance(vW,cameraPosition.xz)))); }');
  };
  m.customProgramCacheKey = () => 'liquid' + far.fast; return m;
}

/** Alien solids: rim-lit skin with an emissive mask from vertex alpha channel "glow". */
export function glowMaterial(glow, { rough = 0.6, metal = 0, rim = 0.5, base = 0xffffff, scan = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: base, vertexColors: true, roughness: rough, metalness: metal });
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.cG = { value: col(glow) }; s.uniforms.uT = m.userData.time = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float tint; varying float vG; varying vec3 vO;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vG=step(1.5,tint); vO=(modelMatrix*\n#ifdef USE_INSTANCING\n instanceMatrix*\n#endif\n vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vG; varying vec3 vO; uniform vec3 cG; uniform float uT; ${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=.7+.5*vn(vec2(vO.x+vO.z,vO.y)*1.3);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { vec3 k=cG;
        #ifdef USE_COLOR
        k=mix(cG,vColor.rgb*2.,.45);
        #endif
        float fr=pow(max(0.,1.-abs(dot(normalize(normal),normalize(vViewPosition)))),3.); float pulse=.75+.25*sin(uT*1.6+vO.x*.13+vO.z*.17); totalEmissiveRadiance+=k*vG*pulse*2.2+k*fr*${rim.toFixed(2)}${scan ? '+k*vG*step(.55,fract(vO.y*.6))*1.2' : ''}; }`);
  };
  m.customProgramCacheKey = () => `glow${rim}${scan}${far.fast}`; return m;
}
