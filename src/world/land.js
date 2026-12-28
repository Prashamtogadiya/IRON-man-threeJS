import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex } from '../core/assets.js';
import { farPatch, matte, far } from './sunshadow.js';
import { NOISE } from './shaders.js';
import { CRAG, LAND_VERT } from './crag.js';
const col = (h) => new THREE.Color(h);

/** Open terrain. sand: wind ripples, slip faces, glints, banded cliffs. alien: mossy shelves, rock faces, glowing veins and shoreline. */
export function landMaterial(def, detail, paint = null) {
  const m = matte(detail, { roughness: 1 }), L = def.land, sand = L.type === 'sand', ash = L.type === 'ash', ice = L.type === 'ice', d = new THREE.Vector3(...def.sunDir).normalize();
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, { cA: { value: col(L.a) }, cB: { value: col(L.b) }, cR: { value: col(L.rock) }, cG: { value: col(L.glow ?? 0) }, uT: m.userData.time = { value: 0 }, uSun: { value: d }, uPaint: { value: paint } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vW,vNw;' + LAND_VERT.head).replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position; vNw=normal;' + LAND_VERT.body);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW,vNw; varying vec2 vL; uniform vec3 cA,cB,cR,cG,uSun; uniform float uT; vec3 gE; float gRg; ${ash || ice ? 'uniform sampler2D uPaint;' : ''} ${NOISE} ${MATLIB} ${CRAG(detail)}
      vec2 cells(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.,k=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h21(i+g),h21(i+g+17.3)); float d=length(g+o-f); if(d<a){ b=a; a=d; k=o.x; } else if(d<b) b=d; } return vec2(b-a,k); }`)
      .replace('#include <color_fragment>', `{
        vec2 q=vW.xz; vec3 N=normalize(vNw); float slope=1.-N.y, h=vW.y; vec2 qx=dFdx(q),qy=dFdy(q); float w=max(length(qx),length(qy)); gE=vec3(0.);
        float big=vn(q*.012+3.)*.6+vn(q*.05)*.4, mid=vn(q*.31);
        vec3 sn=vec3(0.,0.,.8), side=vec3(1.), pX=dFdx(vW), pY=dFdy(vW); if(slope>.05) side=crag(vW,N,pX,pY,9.,w,sn); float st_=strata(h,q,w), calm=1.-smoothstep(.12,.7,w);
        vec3 sT=abs(N.x)>abs(N.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); ${sand ? `
        float rock=max(smoothstep(.3,.42,slope+(mid-.5)*.1)*smoothstep(20.,34.,h), smoothstep(60.,95.,h+big*30.)); rock=max(rock,smoothstep(.26,.4,slope+(mid-.5)*.1));
        vec3 c=mix(cB,cA,smoothstep(.2,.8,big))*(.94+.12*mid); c=mix(c,c*vec3(1.1,.93,.8),smoothstep(.02,.22,slope)*.5); c*=1.+.1*smoothstep(4.,26.,h);
        vec2 uv=q*.22; vec3 g=matC(uv,qx*.22,qy*.22,8.); c*=mix(vec3(1.),g,.22*calm);
        vec2 dir=normalize(vec2(.93,.37)); float ph=dot(q,dir)*6.2+vnx(q*.13)*9.+vnx(q*.6)*1.6, fw=fwidth(ph), rk=(1.-smoothstep(.7,2.2,fw))*(1.-smoothstep(.12,.3,slope))*(.35+.65*vn(q*.03+8.));
        float sa=sin(ph)+.28*sin(2.*ph+.9); c*=1.+.07*sa*rk; float dh=(cos(ph)+.56*cos(2.*ph+.9))*rk;
        vec3 n2=N; n2.xz-=dir*dh*.24; float ph2=dot(q,normalize(vec2(.8,-.45)))*.9+vnx(q*.04)*7.; n2.xz-=normalize(vec2(.8,-.45))*cos(ph2)*.028*(1.-smoothstep(.5,1.6,fwidth(ph2)));
        ${detail ? `vec3 fn=matN(uv,qx*.22,qy*.22,8.); n2.xz+=fn.xy*.3*calm; 
        vec2 gc=floor(q*150.); vec3 V=normalize(cameraPosition-vW), Hh=normalize(V+uSun); vec3 gn=normalize(vec3(h21(gc)-.5,.55,h21(gc+7.3)-.5)+N*.3); float gl=pow(max(dot(gn,Hh),0.),220.)*(1.-smoothstep(.002,.009,w))*smoothstep(.5,.2,length(fract(q*150.)-.5)); gE+=vec3(1.,.86,.62)*min(gl,1.)*.8*max(dot(N,uSun)*3.,0.);` : ''}
        vec3 rc=cR*(.55+.85*st_)*side; c=mix(c,rc,rock); n2=mix(n2,normalize(N+(sT*sn.x-vec3(0.,1.,0.)*sn.y)),rock);
        gRg=mix(.97,.86,rock);` : ash ? `
        float rock=smoothstep(.17,.34,slope+(mid-.5)*.14), pt=texture2D(uPaint,q/1600.+.5).r; pt=smoothstep(.3,.62,pt+(mid-.5)*.3+(vn(q*1.1)-.5)*.16)*(1.-rock);
        vec2 uv=q*.17, rq=mat2(.8,-.6,.6,.8)*q; vec3 g=mix(matC(uv,qx*.17,qy*.17,11.),matC(rq*.061,qx*.061,qy*.061,9.),.35+.45*smoothstep(.02,.3,w)); g=mix(g,vec3(1.),smoothstep(.15,1.1,w)*.7); vec3 fn=${detail ? 'matN(uv,qx*.17,qy*.17,11.)' : 'vec3(0.,0.,.9)'};
        vec3 c=mix(cB,cA,smoothstep(.3,.72,big))*(.62+.7*mid)*mix(vec3(1.),g,.8); vec3 rc=cR*(.45+.85*st_)*side; c=mix(c,rc,rock);
        vec2 av=q*.24; vec3 as=matC(av,qx*.24,qy*.24,0.)*vec3(.082,.078,.076)*(.6+.8*big)*(.8+.4*mid); vec2 ck=cells(q*.31+vn(q*.8)*.35); as*=1.-.8*(1.-smoothstep(.0,.05+w*.6,ck.x))*step(.35,vn(q*.07)); as=mix(as,c*.55,smoothstep(.55,.75,vn(q*.21+4.))*.6); c=mix(c,as,pt*.92);
        vec3 n2=normalize(mix(N+vec3(fn.x,0.,fn.y)*.8*calm,N+(sT*sn.x-vec3(0.,1.,0.)*sn.y),rock));
        float vk=abs(vn(q*.04+7.)-.5)+abs(vn(q*.16)-.5)*.34+(vn(q*1.3)-.5)*.03, low=smoothstep(7.,-3.,h); float vein=(1.-smoothstep(0.,.045,vk))*low; c*=1.-.6*(1.-smoothstep(0.,.13,vk))*low;
        float up_=h+5., sh=up_+(mid-.5)*2.8+(vn(q*1.3)-.5)*1.1, slag=1.-smoothstep(1.4,6.5,sh); vein*=1.-slag; if(slag>.01){ vec2 cu=q*.19; vec3 k1=matC(cu,qx*.19,qy*.19,18.); ${detail ? 'vec3 kn=matN(cu,qx*.19,qy*.19,18.); n2=normalize(mix(n2,N+vec3(kn.x,0.,kn.y)*1.6,slag));' : ''} vec2 pl=cells(q*.62+vec2(vn(q*1.5),vn(q*1.5+6.))*.4+vec2(k1.r)*.05); c=mix(c,vec3(.03,.026,.025)*(.4+.75*k1.r)*(.65+.7*pl.y),slag); float gap=(1.-smoothstep(.0,.035+w*1.2,pl.x+(k1.r-1.)*.03))*smoothstep(.35,.7,vn(q*.35+uT*.03)+slag*.3), hot=smoothstep(3.6,.2,sh)*(.7+.3*sin(uT*.8+pl.y*20.)); gE+=mix(cG*vec3(.9,.3,.12),mix(cG,vec3(1.,.55,.12),.45),hot)*gap*hot*slag*1.7; float lip=1.-smoothstep(.0,.42,up_+(vn(q*2.1)-.5)*.55+(vn(q*.7)-.5)*.3); lip*=smoothstep(1.35,.7,k1.r); gE+=mix(cG,vec3(1.,.45,.08),.3)*lip*lip*1.1; }
        float pulse=.6+.4*sin(uT*.8+vn(q*.02)*18.); gE+=cG*vein*vein*pulse*2.2; gE+=c*cG*exp(-max(up_,0.)*.16)*(1.6+.5*sin(uT*1.3+q.x*.05))*max(0.,1.15-N.y*.55);
        gRg=mix(.95,.7,max(rock,pt));` : ice ? `
        float face=smoothstep(.2,.42,slope+(mid-.5)*.16), pt=texture2D(uPaint,q/1600.+.5).r; pt=smoothstep(.35,.6,pt+(mid-.5)*.4);
        vec2 uv=q*.14; vec3 g=matC(uv,qx*.14,qy*.14,10.), fn=${detail ? 'matN(uv,qx*.14,qy*.14,10.)' : 'vec3(0.,0.,.9)'};
        float bare=smoothstep(.5,.64,vn(q*.019+4.)+(mid-.5)*.22+(vn(q*.9)-.5)*.1)*(1.-smoothstep(.015,.06,slope))*(1.-smoothstep(.8,2.6,abs(h)))*(1.-pt);
        vec3 snow=mix(cB,cA,smoothstep(.2,.7,big+(mid-.5)*.3))*mix(vec3(1.),g,.45); snow=mix(snow,snow*vec3(.62,.63,.66),pt*.7);
        vec3 V=normalize(cameraPosition-vW); vec2 deep=q-V.xz/max(V.y,.18)*.55; vec2 wq=q+vec2(vn(q*.21),vn(q*.21+8.))*2.6; float c1=cells(wq*.055).x*18., c2=cells(wq*.19+4.).x*5.2+step(vn(q*.045+2.),.52)*9., c3=cells(deep*.09+7.).x; float hair=1.-smoothstep(.02,.1+w*1.6,min(c1,c2)), under=1.-smoothstep(0.,.09,c3); hair*=.35+.65*vn(q*.35+1.);
        vec3 ic=mix(cR*.62,cR*vec3(.1,.17,.22),smoothstep(.2,.75,vn(q*.045+vn(q*.2)))); ic=mix(ic,ic*1.5+.03,vn(q*.6)*vn(q*.13)); ic+=vec3(.5,.56,.58)*hair*.75+vec3(.14,.2,.22)*under*.5+vec3(.5)*step(.992,h21(floor(deep*2.2)))*smoothstep(.3,.1,length(fract(deep*2.2)-.5))*.5;
        float st=vn(vec2(h*.55+vn(q*.03)*6.,3.))*.6+vn(vec2(h*2.3+vn(q*.07)*4.,8.))*.4; float al=abs(N.x)>abs(N.z)?q.y:q.x; float v1=abs(vn(vec2(al*.11+vn(q*.03)*2.,h*.012+4.))-.5), v2=abs(vn(vec2(al*.47,h*.05+vn(vec2(h*.2,al*.1))))-.5); float cre=(1.-smoothstep(0.,.07,v1))*.8+(1.-smoothstep(0.,.05,v2))*.35; vec3 fc=mix(vec3(.55,.67,.74),vec3(.84,.89,.92),smoothstep(.2,.8,st*.45+vn(vec2(al*.05,h*.06))*.55)); fc=mix(fc,cR*vec3(.42,.78,1.),clamp(cre+smoothstep(16.,0.,h)*.28,0.,.85)); fc*=.5+.62*side;
        vec2 wd=vec2(.86,.51), sq=vec2(dot(q,wd)*.16,dot(q,vec2(-wd.y,wd.x))*.62)+vec2(vn(q*.09),vn(q*.11+5.))*1.6; float e_=.09, z0=vn(sq)*.7+vn(sq*2.7+4.)*.3, zx=vn(sq+vec2(e_,0.))*.7+vn((sq+vec2(e_,0.))*2.7+4.)*.3, zy=vn(sq+vec2(0.,e_))*.7+vn((sq+vec2(0.,e_))*2.7+4.)*.3; vec2 sg=(wd*(zx-z0)*.35+vec2(-wd.y,wd.x)*(zy-z0))/e_; float carve=smoothstep(.35,.65,vn(q*.017+9.))*(1.-smoothstep(.35,2.2,w))*(1.-bare)*(1.-pt); snow*=1.-.1*carve*smoothstep(.55,.25,z0);
        vec3 c=mix(mix(snow,ic,bare),fc,face); vec3 n2=normalize(mix(N+vec3(fn.x,0.,fn.y)*.6*calm*(1.-bare*.85)-vec3(sg.x,0.,sg.y)*.32*carve,N+(sT*sn.x-vec3(0.,1.,0.)*sn.y)*.8,face)); gE+=cR*face*.05;
        ${detail ? `vec2 gc=floor(q*60.); vec3 Hh=normalize(V+uSun), gn=normalize(vec3(h21(gc)-.5,.6,h21(gc+7.3)-.5)+N*.3); gE+=vec3(.9,.96,1.)*min(pow(max(dot(gn,Hh),0.),240.)*(1.-smoothstep(.004,.02,w)),1.)*1.4*(1.-bare)*(1.-face);` : ''}
        gRg=mix(mix(.92,.13+.3*hair,bare),.34,face);` : `
        float rock=smoothstep(.1,.24,slope+(mid-.5)*.12); float high=smoothstep(75.,150.,h+big*40.);
        vec2 uv=q*.2, rq=mat2(.8,-.6,.6,.8)*q; vec3 g=mix(matC(uv,qx*.2,qy*.2,7.),matC(rq*.047,qx*.047,qy*.047,9.)*matC(rq*.013,qx*.013,qy*.013,7.),.3+.5*smoothstep(.02,.4,w)), fn=${detail ? 'matN(uv,qx*.2,qy*.2,7.)' : 'vec3(0.,0.,.9)'};
        vec3 c=mix(cB,cA,smoothstep(.3,.7,big+(g.g-1.)*.22))*(.86+.28*mid)*mix(vec3(1.),g,.85); vec3 rc=cR*(.5+.9*st_)*side; c=mix(c,rc,max(rock,high));
        vec3 n2=normalize(mix(N+vec3(fn.x,0.,fn.y)*.8*calm,N+(sT*sn.x-vec3(0.,1.,0.)*sn.y),max(rock,high)*smoothstep(.03,.1,slope)));
        float vk=abs(vn(q*.045+7.)-.5)+abs(vn(q*.17)-.5)*.32+(vn(q*1.3)-.5)*.04; float some=smoothstep(.5,.72,vn(q*.011+2.)*.75+vn(q*.05)*.25), vein=(1.-smoothstep(.0,.03,vk))*some; c*=1.-.6*(1.-smoothstep(.0,.14,vk))*some;
        float pulse=.55+.45*sin(uT*1.1+vn(q*.02)*18.); gE+=cG*vein*vein*pulse*1.6*(1.-high);
        float shore=1.-smoothstep(0.,2.6,abs(h+4.1)+mid*.8); gE+=cG*shore*.32; c*=1.-.4*step(h,-3.9);
        float sp=step(.994,h21(floor(q*3.)))*smoothstep(.2,.06,length(fract(q*3.)-.5))*(1.-smoothstep(.02,.14,w))*(1.-rock); gE+=mix(cG,vec3(1.,.5,.9),h21(floor(q*3.)+4.))*sp*(.6+.6*sin(uT*2.+h21(floor(q*3.)+2.)*40.));
        gRg=mix(.9,.55,max(rock,high));`}
        c*=1.-.42*max(vL.x,0.)+.22*max(-vL.x,0.); diffuseColor.rgb=c; gNw=normalize(n2); gNk=${detail ? '1.' : '.75'}*(1.-smoothstep(12.,40.,w)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRg;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;').replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  m.customProgramCacheKey = () => 'land' + L.type + detail; return m;
}

/** Lava: dark plates that drift apart over the melt. */
export function lavaMaterial(color, detail) {
  const m = new THREE.MeshStandardMaterial({ color: 0x120a08, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex); s.uniforms.uT = m.userData.time = { value: 0 }; s.uniforms.cG = { value: col(color) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vW; uniform float uT; uniform vec3 cG; ${NOISE} ${MATLIB} float gHot;
      vec2 plates(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=.5+.42*sin(uT*.22+6.283*vec2(h21(i+g),h21(i+g+17.3))); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return vec2(a,b-a); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vW.xz+vec2(vn(vW.xz*.12+uT*.03),vn(vW.xz*.12+9.-uT*.02))*5.+vec2(uT*.55,uT*.32); vec2 dq=vec2(vn(q*.8),vn(q*.8+5.))-.5, dr=vec2(uT*.55,uT*.32), lx=dFdx(vW.xz)*.11, ly=dFdy(vW.xz)*.11; vec3 cr=matC((vW.xz+dr)*.11,lx,ly,18.), ck=matC((vW.xz+dr)*.043,lx*.4,ly*.4,9.); float rag=(cr.r-1.)*.16+(ck.r-1.)*.07; ${detail ? 'vec3 cn=matN((vW.xz+dr)*.11,lx,ly,18.); gNw=normalize(vec3(cn.x*1.4,1.,cn.y*1.4)); gNk=.9;' : 'gNk=0.;'} vec2 v=plates(q*.16+dq*.5), v2=plates(q*.55+3.+dq*.9); v.y=max(0.,v.y-rag); v2.y=max(0.,v2.y-rag*1.2); float heat=vn(q*.028+uT*.015); float e=1.-smoothstep(.02,.1+.26*heat,v.y), e2=(1.-smoothstep(.0,.09,v2.y))*smoothstep(.35,.75,heat+.12); float open_=smoothstep(.6,.78,heat+(vn(q*.4)-.5)*.25);
        gHot=clamp(max(max(e,e2*.6),open_*(.72+.28*vn(q*1.3))),0.,1.)*(.86+.14*sin(uT*1.7+heat*20.)); diffuseColor.rgb*=(.5+.9*vn(q*1.7))*(.5+1.1*cr.r*ck.r); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=mix(cG*vec3(.9,.28,.1),mix(cG,vec3(1.,.55,.12),.5),smoothstep(.45,1.,gHot))*pow(gHot,1.7)*2.3+cG*.018;').replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  m.customProgramCacheKey = () => 'lava' + far.fast; return m;
}

/** River and sea: three sizes of moving waves, dark below, the sky and the sun on top. */
export function waterMaterial(color, detail) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.09, metalness: 0 });
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.uT = m.userData.time = { value: 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vW; uniform float uT; ${NOISE} float gFoam,gFar; vec3 gWv;
      float swell(vec2 p){ return vnx(p*.055+vec2(uT*.16,uT*.07))*2.1+vnx(p*.17-vec2(uT*.21,-uT*.13))*.85+vnx(p*.52+vec2(-uT*.34,uT*.4))*.3${detail ? '+(vnx(p*1.5-vec2(uT*.7,uT*.5))*.1+vnx(p*3.9+vec2(uT*1.1,-uT*.9))*.034)' : ''}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p=vW.xz; float fw=length(fwidth(p)); gFar=smoothstep(.25,5.,fw); float e=.12+fw*.6, h=swell(p); vec2 g=vec2(swell(p+vec2(e,0.))-h,swell(p+vec2(0.,e))-h)/e; gWv=normalize(vec3(-g.x,2.9+gFar*5.,-g.y));
        gFoam=smoothstep(2.62,2.95,h+vnx(p*1.9+uT*.3)*.3)*smoothstep(.3,.8,vn(p*4.3-uT*.2)*.55+vn(p*13.+uT*.4)*.45)*(1.-gFar)*.75; vec3 V=normalize(cameraPosition-vW); float thin=pow(1.-clamp(V.y,0.,1.),2.); diffuseColor.rgb=mix(diffuseColor.rgb*(.7+.25*h),vec3(.06,.1,.115),.4*thin); diffuseColor.rgb+=vec3(.014,.032,.034)*smoothstep(1.6,2.6,h); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.84,.86),gFoam); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.07,.3,max(gFar,gFoam));').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gWv,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'water' + far.fast + detail; return m;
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
