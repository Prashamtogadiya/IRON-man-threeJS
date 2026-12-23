import { hits, WOUND, SHARD } from './wounds.js';
import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex, leaf } from '../core/assets.js';
import { farPatch, far } from './sunshadow.js';
import { mood } from './mood.js';

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
#ifdef FAR_SHADOW_LIB
uniform sampler2D uNz; float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNz,(i+f+.5)/256.,0.).r; }
#else
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
#endif
#ifdef FAST_NOISE
#define vnx vn
#else
float vnx(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); } // exact: safe to differentiate
#endif
`;
const col = (h) => new THREE.Color(h);

let names;
/** Shop names: sixteen invented businesses, one per row, white on black. */
function nameStrip() {
  if (names) return names; const c = document.createElement('canvas'), W = 768, H = 2304, g = c.getContext('2d'); c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const F = ['600 96px Georgia, serif', '700 88px "Segoe UI", Arial, sans-serif', 'italic 600 96px Georgia, serif', '400 90px "Segoe UI", sans-serif', '800 80px "Arial Black", Arial, sans-serif', '600 88px "Trebuchet MS", sans-serif'];
  ['Marlow & Finch', 'NORTHSIDE DELI', 'Juniper Florist', 'corner pharmacy', 'BARGE COFFEE', 'Tilly Bakes', 'Aldous Books', 'QUAY OPTICIANS', 'The Copper Pot', 'fold laundry', 'GRANITE GYM', 'Saffron Kitchen', 'Wren & Sons', 'METRO HARDWARE', 'Petal & Thorn', 'little harbour'].forEach((t, i) => { g.font = F[i % 6]; g.fillText(t, W / 2, H - (i + 0.5) * (H / 16) + 3, W - 60); });
  names = new THREE.CanvasTexture(c); names.anisotropy = 8; return names;
}
/** Building walls. Windows, rooms behind the glass, brick and shopfronts are all computed per pixel. */
export function facadeMaterial(def, round, detail) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
  const lit = [...def.litColors]; while (lit.length < 4) lit.push(lit[lit.length % def.litColors.length]);
  m.onBeforeCompile = (s) => {
    farPatch(s); Object.assign(s.uniforms, tex, {
      uGlass: { value: col(def.glass) }, uLit: mood.lit, uGlow: mood.glow, uSnow: { value: def.snow ?? 0 }, uDay: mood.day, uNight: mood.night,
      uHit: hits.uHit, uHot: hits.uHot, uShop: { value: def.shops ?? 0 }, uNames: { value: nameStrip() }, uTrim: { value: def.glow }, uLitC: { value: lit.map(col) },
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 iSize; attribute vec3 iData; varying vec3 vP; varying vec3 vNb; varying vec3 vS; varying vec3 vD; varying float vU; varying vec3 vWp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vP=position; vNb=normal; vS=iSize; vD=iData; vU=uv.x; vWp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vNb; varying vec3 vS; varying vec3 vD; varying float vU; varying vec3 vWp;
      uniform vec3 uGlass; uniform float uLit,uGlow,uSnow,uDay,uShop,uNight; uniform vec3 uLitC[4]; uniform sampler2D uNames; uniform float uTrim; uniform vec4 uHit[8]; uniform vec4 uHot[8]; ${NOISE} ${MATLIB} ${SHARD} float gRg;
      float gWin; vec3 gGlow; float gGlassMetal; vec3 gNg;
      /** Trace the view ray into a box-shaped room behind the window. */
      vec3 room(vec2 f, vec2 size, vec3 dir, float seed, vec3 lamp, float on){
        const float D=4.6; vec3 p=vec3(f*size,0.); vec3 b=vec3(size,D);
        vec3 t3=(mix(vec3(0.),b,step(0.,dir))-p)/(dir+vec3(1e-5)*(step(0.,dir)*2.-1.)); float t=min(min(t3.x,t3.y),t3.z);
        vec3 h=p+dir*t; vec3 wall=mix(vec3(.62,.56,.48),vec3(.42,.5,.56),h21(vec2(seed,3.1))); vec3 c=wall;
        if(t==t3.y) c=dir.y>0.?vec3(.75):wall*vec3(.45,.36,.3);
        else if(t==t3.z){ vec2 q=h.xy/size; float pic=step(.25,q.x)*step(q.x,.62)*step(.42,q.y)*step(q.y,.78); c=mix(c,wall*.45+.1*h21(vec2(seed,9.)),pic); }
        else c*=.82;
        float tm=(D*.52-p.z)/max(dir.z,1e-3); vec3 q=p+dir*tm; // furniture on a middle plane
        if(tm<t){ float col_=floor(q.x/.8); float hh=size.y*(.12+.34*h21(vec2(col_,seed*7.))); if(q.y<hh&&h21(vec2(col_,seed*3.))>.35){ c=wall*(.16+.2*h21(vec2(col_,seed))); h=q; } }
        float shade=mix(1.,.45,h.z/D); vec3 L=h-vec3(size.x*.5,size.y*.96,D*.45); float lampL=1.6/(.6+dot(L,L)*.35);
        vec3 r=c*mix(vec3(uDay)*shade*(1.-h.z/D*.7),lamp*(lampL+.28),on);
        if(on>.5&&t==t3.y&&dir.y>0.) r+=lamp*2.2*(1.-smoothstep(.25,.42,length((h.xz-vec2(size.x*.5,D*.45))*vec2(.55,1.4))));
        return r;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      gWin=0.; gGlow=vec3(0.); gGlassMetal=.65; gNk=0.; gRg=.8; gNg=vec3(0.,1.,0.);
      if(abs(vNb.y)<.5){
        bool fx=abs(vNb.x)>.5;
        float width=${round ? '3.1416*vS.x' : '(fx?vS.z:vS.x)'};
        float u=${round ? 'vU' : '(fx?vP.z:vP.x)+.5'};
        float face=${round ? '0.' : '(fx?1.:2.)+sign(vNb.x+vNb.z)*4.'};
        float cw=vD.y<1.?3.1:(vD.y<2.?6.4:1.7);
        vec2 lo=vD.y<1.?vec2(.2,.24):(vD.y<2.?vec2(.03,.3):vec2(.07,.05));
        vec2 hi=vD.y<1.?vec2(.8,.84):(vD.y<2.?vec2(.97,.87):vec2(.93,.95));
        float mU=u*width, mV=vP.y*vS.y; vec2 fw=fwidth(vec2(mU,mV)); float px=max(fw.x,fw.y);
        vec2 cnt=vec2(max(1.,floor(width/cw+.5)),max(1.,floor(vS.y/3.6+.5)));
        vec2 g=vec2(u,vP.y)*cnt; vec2 cell=vec2(width,vS.y)/cnt;
        bool shop=uShop>0.&&vWp.y<4.4&&vS.y>9.; // street level: tall glass bays under a sign band
        if(shop){ cnt.x=max(1.,floor(width/5.5+.5)); g=vec2(u*cnt.x,vWp.y/4.4); cell=vec2(width/cnt.x,4.4); lo=vec2(.05,.09); hi=vec2(.95,.72); }
        vec2 w=max(fwidth(g),vec2(1e-4)); vec2 f=fract(g), id=floor(g)+(shop?vec2(0.,-9.):vec2(0.));
        vec2 a=smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f));
        float avg=(hi.x-lo.x)*(hi.y-lo.y);
        float far_=clamp(max(w.x,w.y)*1.5-.35,0.,1.);
        gWin=mix(a.x*a.y,avg,far_);
        float r=h21(id*1.37+vD.x*91.7+face*7.3), r2=h21(id*2.11+vD.x*31.3+face);
        float on=mix(step(1.-uLit,r),uLit,far_); if(shop) on=step(1.-max(uShop,uLit),r);
        vec3 lc=uLitC[int(mod(floor(r*977.+vD.x*13.),4.))];

        // ---- wall
        float near_=1.-smoothstep(.02,.09,px); vec3 base=diffuseColor.rgb;
        float grime=.84+.16*vn(vec2(mU*.35,mV*.12)+vD.x*40.); ${detail ? 'grime*=.93+.07*vn(vec2(mU*1.7,mV*.25)+vD.x*9.);' : ''}
        base*=grime*mix(.7,1.,smoothstep(0.,7.,mV));
        // scanned surface: brick or stone blocks, plaster, concrete or metal panels, chosen per building
        float LY=vD.y<1.?(vD.x<.62?3.:5.):(vD.y<2.?(vD.x<.5?4.:2.):(vD.x<.45?6.:2.)), sc=LY==3.?.86:(LY==5.?.42:(LY==6.?.24:.2)); vec2 muv=vec2(mU,-mV)*sc, mdx=dFdx(muv), mdy=dFdy(muv);
        base*=mix(vec3(1.),matC(muv,mdx,mdy,LY),LY==6.?.35:(LY==3.||LY==5.?.92:.6)); ${detail ? `{ vec3 mn=matN(muv,mdx,mdy,LY); vec3 Nn=normalize(vNb), Tt=${round ? 'vec3(Nn.z,0.,-Nn.x)' : '(fx?vec3(0.,0.,1.):vec3(1.,0.,0.))'}; gNw=normalize(Nn+(Tt*mn.x-vec3(0.,1.,0.)*mn.y)*1.15); gNk=near_; gRg=mn.z; }` : ''}
        if(vD.y>=1.){ float jx=1.-smoothstep(0.,.03+fw.x,abs(f.x-.5)*cell.x-cell.x*.5+.05), jy=1.-smoothstep(.0,.04+fw.y,min(f.y,1.-f.y)*cell.y); base*=1.-.3*jy*(1.-far_); base*=.94+.1*h21(id+vD.x); }
        float rim=1.-smoothstep(0.,.16,max(max(lo.x-f.x,f.x-hi.x)*cell.x,max(lo.y-f.y,f.y-hi.y)*cell.y)); base*=1.-.22*rim*(1.-far_); float ledge=smoothstep(lo.y-.07-w.y,lo.y-.07+w.y,f.y)*(1.-smoothstep(lo.y-w.y,lo.y,f.y))*a.x; base*=1.+.35*ledge*(1.-far_);
        if(shop){ float band=smoothstep(.76-w.y,.76+w.y,f.y)*(1.-smoothstep(.95-w.y,.95+w.y,f.y))*step(.03,f.x)*step(f.x,.97); vec3 sg=.5+.5*cos(6.283*(r2+vec3(0.,.33,.62))); sg=mix(vec3(dot(sg,vec3(.33))),sg,.45)*(r2>.62?.75:.13)+.015;
          base=mix(base*.6,sg*.55,band); vec2 tu=vec2((f.x-.5)*(vNb.x>.5||vNb.z<-.5?-1.:1.)*cell.x/3.6+.5,(f.y-.775)/.155); float txt=0.; if(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.) txt=textureGrad(uNames,vec2(tu.x,(floor(r2*97.)-16.*floor(floor(r2*97.)/16.)+tu.y)/16.),vec2(dFdx(mU)/3.6,0.),vec2(0.,dFdy(mV)/11.)).r; vec3 ink=r2>.62?vec3(.03):vec3(.92,.88,.78); base=mix(base,ink,txt*band); gGlow+=(sg*.12+ink*txt*1.6)*band*max(uGlow,uNight*.7); }

        // ---- glass
        vec3 glass=uGlass*(.6+.4*r2); ${detail ? 'vec3 inside=lc*on;' : 'vec3 inside=lc*on*mix(.62,1.,uGlow)*(.3+.75*f.y)*(1.-.55*step(f.y,.2+.25*h21(vec2(floor(f.x*5.),r*50.)))*(1.-far_));'} // low tier: gradient and furniture silhouettes only
        ${detail ? `
        vec3 V=normalize(vWp-cameraPosition); vec3 N=normalize(vNb); vec3 T=${round ? 'vec3(N.z,0.,-N.x)' : '(fx?vec3(0.,0.,1.):vec3(1.,0.,0.))'};
        vec3 dir=vec3(dot(V,T),V.y,max(dot(V,-N),.02));
        float roomK=(1.-smoothstep(.12,.42,max(w.x,w.y)))*a.x*a.y;
        if(roomK>.01){
          vec3 rm=room(f,cell,dir,r2+vD.x,lc,on);
          float blind=shop?0.:step(.45,r2)*(hi.y-(hi.y-lo.y)*fract(r2*7.)*.8); // roller blinds, some half down
          if(blind>0.){ float bl=smoothstep(blind-w.y,blind+w.y,f.y); rm=mix(rm,mix(vec3(.55,.52,.46)*uDay*1.5,lc*.55,on)*(.85+.15*step(.5,fract(f.y*cell.y*7.))),bl); }
          inside=mix(inside,rm,roomK); glass*=1.-.5*roomK;
        }
        vec2 e=min((f-lo)*cell,(hi-f)*cell); // frame, mullion and the shadow of the recess
        float frame=1.-smoothstep(.055,.055+max(px,.004),min(min(e.x,e.y),abs(f.x-.5)*cell.x+(cw>3.||shop?.02:9.)));
        gWin*=1.-frame*(1.-far_)*.95; base=mix(base,vec3(.07,.075,.08),frame*a.x*a.y*(1.-far_));
        inside*=mix(1.,smoothstep(0.,.5,(hi.y-f.y)*cell.y)*.6+.4,1.-far_);` : ''}
        float fr=pow(max(0.,1.-abs(dot(normalize(vWp-cameraPosition),normalize(vNb)))),3.);
        gGlassMetal=mix(.72,.95,fr); glass=mix(uGlass*(.75+.5*r2),vec3(.82,.88,.92),.18+.6*fr); { vec3 Nn=normalize(vNb); vec2 tl=vec2(h21(id+3.7),h21(id+9.1))-.5; vec2 wv=vec2(vn(vec2(mU*.9,mV*.7)+id*7.)-.5,vn(vec2(mU*.7,mV*.9)+id*3.)-.5); vec3 Tg=vec3(Nn.z,0.,-Nn.x); gNg=normalize(Nn+Tg*(tl.x*.035+wv.x*.02)+vec3(0.,1.,0.)*(tl.y*.03+wv.y*.02)); } if(gWin>.5){ gNw=gNg; gNk=1.-far_; } else gNk*=1.-gWin;
        gGlow+=inside*gWin*(1.-fr*.8)*mix(.75,1.9,uGlow*on);
        diffuseColor.rgb=mix(base,glass,gWin); gGlow+=base*(1.-gWin)*vec3(1.,.66,.36)*uNight*exp(-vWp.y*.17)*.42; // street light climbing the wall
        ${WOUND(detail)}
        float ey=(1.-vP.y)*vS.y, ex=min(u,1.-u)*width; // neon trim on roof line and corners
        float trim=max(step(ey,.4),${round ? '0.' : 'step(ex,.22)*step(.55,vD.z)'});
        gGlow+=uTrim*trim*uLitC[int(mod(vD.x*37.,4.))]*1.9;
      } else if(vNb.y>.5){
        vec2 rq=vWp.xz; float n=vn(rq*.35)*.6+vn(rq*2.)*.4; vec2 pl=fract(rq/2.5); float sm=1.-smoothstep(0.,.05+fwidth(rq.x),min(pl.x,pl.y));
        diffuseColor.rgb=mix(mix(vec3(.3,.3,.29),diffuseColor.rgb,.35)*(.65+.5*n)*(1.-.2*sm),vec3(.9,.94,1.)*(.88+.12*n),uSnow);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(clamp(gRg*1.1,.25,1.),.14,gWin);')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,gGlassMetal,gWin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gGlow;');
  };
  m.customProgramCacheKey = () => 'facade2' + round + detail;
  return m;
}

/** Shared by the ground and the grass so blades only grow where the ground is green. */
const LAND = (city) => `
      const float N_=${city.N}.,P_=${city.PITCH}.,R_=${city.ROAD / 2}.,H_=${city.HALF}.;
      float parkPath(vec2 q,bool centre){ vec2 aq=abs(q); vec2 b=floor((q+H_)/P_);
        return centre? min(abs(length(q)-52.),min(min(aq.x,aq.y),abs(length(q)-14.)-8.)) : abs(length(q-(b+.5)*P_+H_)-15.); }`;

/** Whole ground in one plane: streets, crossings, pavement, parks, lava, all from world position. */
export function groundMaterial(def, blockTex, shadeTex, city, detail, mirror) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const g = def.ground;
  m.onBeforeCompile = (s) => {
    const U = { uT: { value: blockTex }, uAO: { value: shadeTex }, uWet: mood.wet, uNight: { value: 0 }, uIce: { value: def.snow ?? 0 }, uLay: { value: new THREE.Vector2(def.ground.park3 ?? 7, def.ground.wild3 ?? 7) } }; farPatch(s); Object.assign(s.uniforms, tex);
    if (def.lit > 0.08 || def.shops) U.uNight = mood.night;
    for (const k of ['road', 'walk', 'lot', 'park', 'wild', 'line', 'edge', 'crack']) U['c_' + k] = { value: col(g[k]) };
    Object.assign(s.uniforms, U, mirror?.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vW; varying vec4 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position.xz; vNw=vec4(normal,position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vW; varying vec4 vNw; uniform vec2 uLay; ${MATLIB} uniform sampler2D uT,uAO; uniform float uWet,uIce,uNight; uniform vec3 c_road,c_walk,c_lot,c_park,c_wild,c_line,c_edge,c_crack; vec3 gE; float gR,gBump; ${NOISE} ${LAND(city)} ${mirror ? `uniform sampler2D uRef; uniform mat4 uRM; uniform float uRk,uRT;
      vec2 drops(vec2 q){ vec2 o=vec2(0.); for(int i=0;i<2;i++){ vec2 g=q*(i==0?1.7:2.9)+float(i)*7.3, c=floor(g), f=fract(g)-.5; float h=h21(c), t=fract(uRT*(.9+h*.5)+h*9.); vec2 d=f-(vec2(h21(c+3.),h21(c+8.))-.5)*.45; float r=length(d); o+=d/max(r,.01)*sin((r-t*.42)*70.)*smoothstep(.07,0.,abs(r-t*.42))*(1.-t); } return o; }` : ''}
      float lamps_(vec2 q){ float r=0.; for(int k=0;k<2;k++){ vec2 a=k==0?q:q.yx; float i=floor((a.x+H_)/P_+.5), j=floor((a.y+H_)/P_), f=fract((a.y+H_)/P_), s=mod(i+j,2.)>.5?1.:-1.; vec2 e=a-vec2(i*P_-H_+s*(R_-4.4),(j+(f<.5?.32:.68))*P_-H_); float d=dot(e,e); r+=exp(-d*.014)*.75+exp(-d*.12)*.5; } return r; }
      float grit_(vec2 p){ return h21(floor(p*40.)); }
      float band(float x,float c,float hw,float w){ return 1.-smoothstep(hw-w,hw+w,abs(x-c)); }
      vec3 turf(vec3 c,vec2 q,float n,float fine){ float big=vn(q*.021+3.); vec3 dry=mix(c,vec3(dot(c,vec3(.4,.5,.1)))*vec3(1.25,1.12,.62),.45*(1.-uIce)); c=mix(c,dry,smoothstep(.35,.8,big)); return c*(.66+.5*n)*(.8+.36*fine); }`)
      .replace('#include <color_fragment>', `
      gE=vec3(0.); gR=.95; gBump=0.; vec2 q=vW; float L_=0.,SC=.2,TK=.85; vec2 w2=fwidth(q); float w=max(max(w2.x,w2.y),.01);
      float nearK=clamp(1.-w*5.,0.,1.);
      float n=vn(q*.09)*.6+vn(q*.7)*.4; float fine=${detail ? 'mix(.5,vn(q*4.)*.55+vn(q*17.)*.45,clamp(1.-w*3.,0.,1.))' : 'mix(.5,vn(q*4.),clamp(1.-w*3.,0.,1.))'};
      vec3 c; vec2 aq=abs(q); float m0=max(aq.x,aq.y);
      vec2 rc=floor((q+H_)/P_+.5)*P_-H_; vec2 d=abs(q-rc); float dr=min(d.x,d.y);
      bool inPark=m0<P_-R_; float road=0.;                      // the central park spans four blocks
      if(m0>H_+R_){ c=turf(c_wild,q,n,fine); L_=uLay.y; SC=.17; float cl=smoothstep(.16,.32,1.-normalize(vNw.xyz).y+(n-.5)*.1); if(cl>.5){ L_=9.; SC=.06; } c=mix(c,vec3(.42,.4,.37)*(uIce>0.?1.5:1.)*(.7+.5*n),cl); c=mix(c,vec3(.86,.9,.95),smoothstep(150.,210.,vNw.w+n*40.)*(1.-cl*.7)*step(c_crack.r,.1)); }
      else if(!inPark && dr<R_){
        float patch_=step(.72,h21(floor(q/vec2(9.,6.5)+floor(q.y/19.)*.37))); // resurfaced strips
        float grit=${detail ? 'mix(.5,vn(q*31.)*.5+h21(floor(q*48.))*.5,nearK)' : 'fine'};
        c=c_road*(.78+.2*n+.42*(grit-.5)+.1*patch_);
        ${detail ? 'float ck=abs(vn(q*.33+4.)-.5)+abs(vn(q*1.6)-.5)*.22; c*=1.-.5*(1.-smoothstep(.0,.012+w*.3,ck))*nearK*(1.-uIce);' : ''}  // cracks
        road=1.; gBump=grit*.5; gR=.86;
        bool cross=max(d.x,d.y)<R_;
        vec2 a=d.x<d.y?vec2(q.x-rc.x,q.y-rc.y):vec2(q.y-rc.y,q.x-rc.x);
        float side=R_-abs(a.x), kerb=side;
        float pave=1.-smoothstep(4.-w,4.+w,side);
        if(cross){ vec2 k=R_-d; pave=min(1.-smoothstep(4.-w,4.+w,k.x),1.-smoothstep(4.-w,4.+w,k.y)); kerb=max(k.x,k.y); }
        else {
          float al=abs(a.y);
          c*=1.-.16*band(abs(a.x),3.4,.9,.6)*(.5+n);                         // tyre-darkened lanes
          float dash=band(a.x,0.,.13,w)*step(.45,fract(a.y/7.)), park_=band(abs(a.x),4.6,.05,w)*step(R_+8.,al);
          float zebra=band(al,R_+2.2,1.5,w)*step(.5,fract(a.x/1.4+.25))*(1.-step(7.,abs(a.x))), stop_=band(al,R_+4.9,.2,w)*step(abs(a.x),6.8);
          dash*=step(R_+5.,al); float wear=.55+.45*smoothstep(.25,.6,vn(q*2.3)*.6+grit*.4);
          c=mix(c,c_line,max(max(dash,park_*.6),max(zebra,stop_))*clamp(.16/w+.25,0.,.85)*wear);
          gE+=c_edge*(band(side,4.,.09,w))*1.6*clamp(.2/w,.15,1.);
          vec2 mh=vec2(a.x-2.6,mod(a.y,43.)-21.); float md=length(mh); c=mix(c,c*.45+.03*step(.5,fract(mh.x*6.)),(1.-smoothstep(.42-w,.42+w,md))*step(R_+6.,al)); // manholes
        }
        vec2 tl=fract(q/1.5); float joint=max(band(tl.x,0.,.018,w),band(tl.y,0.,.018,w))*clamp(1.-w*5.,0.,1.); float tile=h21(floor(q/1.5));
        vec3 pc=c_walk*(.8+.16*n+.12*(tile-.5)*nearK+.14*(fine-.5))*(1.-.4*joint);
        c=mix(c,pc,pave); road*=1.-pave; if(pave>.5){ L_=1.; SC=.33; } gR=mix(gR,.8,pave);
        float kb=band(kerb,3.9,.12,w); c=mix(c,c_walk*1.12,kb); c*=1.-.5*band(kerb,4.2,.16,w+.1);          // kerb stone and gutter
      } else {
        vec2 b=floor((q+H_)/P_); float t=texture2D(uT,(b+.5)/N_).r*255.; L_=2.; SC=.16;
        if(inPark) t=2.;
        if(t>1.5&&t<2.5){
          float path=parkPath(q,inPark), k=smoothstep(2.2-w,2.2+w,path+(vn(q*1.3)-.5)*.35*(1.-w));
          vec3 pv=c_walk*(.74+.2*n+.22*(fine-.5)); c=mix(pv,turf(c_park,q,n,fine),k); L_=k>.5?uLay.x:8.; SC=.24; c*=1.-.22*band(path,2.3,.25,.2);
        } else {
          vec2 tl=fract(q/4.); float joint=max(band(tl.x,0.,.012,w),band(tl.y,0.,.012,w))*clamp(1.-w*2.,0.,1.);
          c=(t>2.5?mix(c_walk,c_lot,.4):c_lot)*(.78+.24*n+.16*(fine-.5)+.1*(h21(floor(q/4.))-.5))*(1.-.3*joint); gR=.85; L_=1.; SC=.25; TK=.75;
        }
      }
      { vec2 mu=q*SC, mx=dFdx(q)*SC, my=dFdy(q)*SC; vec3 mc=matC(mu,mx,my,L_), mn=vec3(0.,0.,.8);
        ${detail ? 'mat2 rt=mat2(.8,.6,-.6,.8)*.31; mc=mix(mc,matC(rt*mu,rt*mx,rt*my,L_),.42); mn=matN(mu,mx,my,L_);' : ''}
        c*=mix(vec3(1.),mc,TK); gNw=normalize(vNw.xyz); gNk=0.; ${detail ? 'gNw=normalize(gNw+vec3(mn.x,0.,mn.y)*1.1); gNk=clamp(1.2-w*2.5,0.,1.);' : ''} gR*=.55+.55*mn.z; }
      // rain pools on streets and paving; they mirror the baked city
      if(uWet>0.&&m0<H_+R_){ float pud=smoothstep(.5,.62,vn(q*.16+9.)*.7+vn(q*.55)*.3)*uWet; c*=mix(1.,.45,max(pud,uWet*.35)); gR=mix(mix(gR,.42,uWet),.03,pud); gBump*=1.-pud; gNk*=1.-pud*.97;
        ${mirror ? `if(uRk>0.){ vec3 vd=cameraPosition-vec3(q.x,vNw.w,q.y); float ds=length(vd), fr=pow(1.-clamp(vd.y/ds,0.,1.),3.); vec2 rp=ds<38.?drops(q)*(1.-smoothstep(12.,38.,ds)):vec2(0.); vec4 h=uRM*vec4(q.x,vNw.w,q.y,1.); vec2 ruv=h.xy/h.w+(rp*.012+(vec2(vn(q*2.3+uRT*.6),vn(q*2.3-uRT*.5+9.))-.5)*.01)*pud+(vec2(grit_(q),grit_(q+3.))-.5)*.03*(1.-pud);
          vec3 rf=texture2D(uRef,ruv).rgb*.4, far_=vec3(0.); for(int i=1;i<3;i++){ float o=float(i)*1.7; far_+=texture2D(uRef,ruv+vec2(0.,o*.012)).rgb+texture2D(uRef,ruv-vec2(0.,o*.009)).rgb; } rf=mix(far_*.21,rf+far_*.11,pud); gE+=min(rf,vec3(3.))*(.16+.84*fr)*mix(.42,.95,pud)*uRk; gR=mix(gR,.5,uRk*.8); c+=vec3(.5,.55,.8)*max(0.,rp.x+rp.y)*.1; } }` : '}'}
      if(uNight>.01&&m0<H_+R_&&m0>P_){ gE+=c*vec3(1.,.68,.38)*lamps_(q)*uNight*1.5; }
      if(uIce>0.){ gR=mix(gR,.2,road*.75); gNk*=1.-road*.8; }
      c*=mix(1.,texture2D(uAO,q/${(2 * (city.HALF + city.ROAD)).toFixed(1)}+.5).r,step(m0,H_+R_));   // soft contact shade around buildings
      if(c_crack.r>0.){
        float k=abs(vn(q*.055+7.)-.5)+abs(vn(q*.19)-.5)*.35+(vn(q*1.4)-.5)*.05; float cr=1.-smoothstep(.0,.075,k);
        c*=1.-.75*(1.-smoothstep(.0,.2,k)); gE+=mix(c_crack,vec3(1.,.62,.16),cr*cr*.7)*cr*cr*(.55+.9*vn(q*.8))*4.;
      }
      diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;')
      .replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  m.customProgramCacheKey = () => 'ground' + detail + !!mirror;
  return m;
}

/** Blades wrap around the camera on the GPU, so a few thousand tufts cover every park. */
export function grassMaterial(def, blockTex, city, range, heights) {
  const wild = !!def.land;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    m.userData.u = s.uniforms; farPatch(s); Object.assign(s.uniforms, { uH: { value: heights }, cG: { value: col(def.land?.glow ?? 0) }, uT: { value: blockTex }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, gPark: { value: col(def.ground.park) }, gWild: { value: col(def.ground.wild) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iOff; varying vec3 vG; varying float vTip; uniform sampler2D uH; float hgt(vec2 p){ vec2 u=(p+1500.)/5.; ivec2 i=ivec2(floor(u)); vec2 f=fract(u); float a=texelFetch(uH,i,0).r,d=texelFetch(uH,i+ivec2(1,0),0).r,b=texelFetch(uH,i+ivec2(0,1),0).r,c=texelFetch(uH,i+ivec2(1,1),0).r; return f.x+f.y<=1.?a+(d-a)*f.x+(b-a)*f.y:c+(b-c)*(1.-f.x)+(d-c)*(1.-f.y); } uniform sampler2D uT; uniform float uTime; uniform vec3 uCam,gPark,gWild; ${NOISE} ${LAND(city)}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', `const float B=${range}.;
      vec2 o=mod(iOff.xy*B-uCam.xz+B*.5,B)-B*.5+uCam.xz; vec2 ao=abs(o); float m0=max(ao.x,ao.y); float k=0.; bool wild=${wild ? 'true' : 'm0>H_+R_+1.'}; float gy=wild?hgt(o):0.;
      if(wild) k=${wild ? 'smoothstep(.34,.5,vn(o*.05+5.))*step(-3.7,gy)' : '1.'}*step(abs(hgt(o+vec2(2.,0.))-gy)+abs(hgt(o+vec2(0.,2.))-gy),1.6); else if(m0<P_-R_-.6) k=smoothstep(2.4,3.2,parkPath(o,true));
      else { vec2 b=floor((o+H_)/P_); vec2 rel=abs(o-((b+.5)*P_-H_)); float t=texture2D(uT,(b+.5)/N_).r*255.; if(t>1.5&&t<2.5&&max(rel.x,rel.y)<P_*.5-R_-.4) k=smoothstep(2.4,3.2,parkPath(o,false)); }
      float big=vn(o*.021+3.); k*=step(.12,vn(o*.45+2.)+iOff.w*.5); if(length(o)<11.4) k=0.;
      k*=1.-smoothstep(B*.3,B*.5,length(o-uCam.xz));
      float hg=${wild ? '(.13+.2*iOff.w)*1.35' : '(wild?.12+.26*iOff.w*iOff.w+.12*big:.055+.075*iOff.w)'}*k; vTip=position.y*step(.8,iOff.w); float cs=cos(iOff.z),sn=sin(iOff.z);
      vec3 transformed=vec3(position.x*cs-position.z*sn,position.y*hg,position.x*sn+position.z*cs);
      float gust=sin(uTime*1.7+o.x*.35+o.y*.22)*.6+sin(uTime*3.1+o.x*1.1)*.25; transformed.xz+=vec2(.8,.5)*gust*position.y*position.y*hg*.45;
      transformed.xz=transformed.xz*step(.01,k)+o; transformed.y+=gy;
      vec3 bc=wild?gWild:gPark; bc=mix(bc,vec3(dot(bc,vec3(.4,.5,.1)))*vec3(1.3,1.15,.6),smoothstep(.35,.8,big)*${wild ? '0.' : '.5'}); ${wild ? 'bc=mix(bc,vec3(.32,.2,.62),smoothstep(.45,.75,big)*.7);' : ''} float tn=fract(iOff.w*7.31+position.x*9.); vG=bc*mix(vec3(1.),${wild ? 'vec3(1.)' : 'mix(vec3(1.5,1.22,.7),vec3(.88,1.06,.8),smoothstep(.1,.45,tn))'},position.y)*mix(${wild ? '.5,1.25' : '.95,1.85'},position.y)*(.85+.35*iOff.w);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vG; varying float vTip; uniform vec3 cG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=cG*smoothstep(.55,1.,vTip)*.9;').replace('#include <normal_fragment_begin>', FLAT_UP);
  };
  m.customProgramCacheKey = () => 'grass' + range + wild + far.fast;
  return m;
}
// Two-sided leaves and blades keep their outward normal, otherwise half of them render black.
const FLAT_UP = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');

export function foliageMaterial(time) {
  const m = new THREE.MeshStandardMaterial({ map: leaf.map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 });
  m.onBeforeCompile = (s) => { farPatch(s); s.uniforms.uTime = time; s.uniforms.uGust = mood.wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uTime,uGust;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2; transformed+=vec3(sin(uTime*1.3+ph+position.y),0.,cos(uTime*1.1+ph+position.x))*.035*uGust*max(0.,position.y-2.); transformed+=vec3(sin(uTime*5.+position.x*3.+ph),cos(uTime*4.3+position.z*3.),0.)*.012*uGust; }');
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { vec2 lf=fwidth(vMapUv)*vec2(2048.,1024.); diffuseColor.a*=1.+clamp(log2(max(lf.x,lf.y)+.001),0.,4.)*.32; vec3 fn=cross(dFdx(vViewPosition),dFdy(vViewPosition)); diffuseColor.a*=smoothstep(.1,.42,abs(dot(normalize(fn+vec3(1e-9)),normalize(vViewPosition)))); }').replace('#include <normal_fragment_begin>', FLAT_UP); };
  m.customProgramCacheKey = () => 'foliage'; m.dispose = function () { this.dispatchEvent({ type: 'dispose' }); }; // texture is shared, keep it
  return m;
}

/** Paints an expensive sky into one panorama, so weak GPUs only pay for a texture lookup. */
export function bakeSky(def, R, low) {
  const m = skyMaterial(def, false, null, null, !low), T = new THREE.WebGLRenderTarget(low ? 4096 : 2048, low ? 2048 : 1024, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }), s = new THREE.Scene(), tm = R.toneMapping;
  m.vertexShader = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }'; m.fragmentShader = m.fragmentShader.replace('varying vec3 d;', 'varying vec2 u;').replace('vec3 v=normalize(d);', 'float A=(u.x-.5)*6.2831853,Z=(1.-u.y)*3.14159265; vec3 v=vec3(cos(A)*sin(Z),cos(Z),sin(A)*sin(Z));');
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); m.depthTest = false; m.side = THREE.DoubleSide; q.frustumCulled = false; s.add(q); R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(T); R.render(s, new THREE.OrthographicCamera()); R.setRenderTarget(null); R.toneMapping = tm; m.dispose(); q.geometry.dispose(); return T;
}
export function skyMaterial(def, low, photo, pano, cloudsOnly = false) {
  const baked = low ? pano : null, clouds = low ? null : pano; // low: whole sky baked; otherwise only the nebula, with live stars and planets
  const k = def.sky, sd = new THREE.Vector3(...def.sunDir).normalize(), neb = k.nebula;
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: col(k.top) }, mid: { value: col(k.mid) }, bot: { value: col(k.bottom) }, sunC: { value: col(k.sun) }, sunD: { value: sd }, cl: { value: k.clouds }, st: { value: k.stars }, time: { value: 0 },
      map: { value: pano ?? photo }, uo: { value: (k.sunU ?? 0) - Math.atan2(sd.z, sd.x) / (2 * Math.PI) }, tint: { value: col(k.tint ?? 0xffffff).multiplyScalar(k.gain ?? 1) }, fogC: { value: col(def.fog[0]) },
      nA: { value: col(neb?.[0] ?? 0) }, nB: { value: col(neb?.[1] ?? 0) }, nC: { value: col(neb?.[2] ?? 0) },
    },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,bot,sunC,sunD,tint,fogC,nA,nB,nC; uniform float cl,st,time,uo; uniform sampler2D map; ${NOISE}
      float h31(vec3 p){ p=fract(p*vec3(.1031,.11369,.13787)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
      float v3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float a=.5,t=0.; for(int i=0;i<${low ? 3 : 5};i++){ t+=a*v3(p); p=p*2.07+vec3(3.1,1.7,5.3); a*=.5; } return t; }
      vec3 stars(vec3 v,float n,float cut){ vec3 g=v*n, i=floor(g), f=fract(g)-.5; float r=h31(i); if(r<cut) return vec3(0.); vec3 o=(vec3(h31(i+7.),h31(i+13.),h31(i+29.))-.5)*.6; float s=smoothstep(.14,.0,length(f-o)); float m=(r-cut)/(1.-cut); return mix(vec3(.65,.78,1.),vec3(1.,.8,.6),h31(i+3.))*s*(.35+2.2*m*m*m)*(.75+.25*sin(time*2.+r*900.)); }
      /** Lit sphere in the sky. Returns alpha in w. */
      vec4 planet(vec3 v,vec3 P,float R,vec3 c1,vec3 c2,float bands){ float b=dot(v,P), q=R*R-(1.-b*b); if(b<0.) return vec4(0.); float e=sqrt(max(1.-b*b,0.)); vec3 L=normalize(sunD+vec3(0.,.12,0.));
        if(q<0.){ float g=exp(-(e-R)/R*9.); return vec4(c1*g*.45*max(.15,dot(normalize(v-P*b),L)),0.); }
        vec3 n=(v*(b-sqrt(q))-P)/R; float y=n.y+n.x*.25, w=fb(n*3.+7.)*.9; float s=bands>0.?v3(vec3(y*bands+w*2.5,w,3.))*.6+v3(vec3(y*bands*2.7+w*4.,2.,w))*.4:fb(n*4.); vec3 c=mix(c1,c2,smoothstep(.25,.75,s)); float l=smoothstep(-.12,.7,dot(n,L)); float rim=pow(1.-max(dot(n,-v),0.),3.);
        return vec4(c*(l*.72+.012)+c1*rim*l*.9,smoothstep(0.,.0016,q)); }
      void main(){ vec3 v=normalize(d); float y=v.y; vec3 c; float s=max(dot(v,sunD),0.);
        ${baked ? 'c=texture2D(map,vec2(atan(v.z,v.x)/6.2831853+.5,1.-acos(clamp(y,-1.,1.))/3.14159265)).rgb;' : photo ? `
        vec2 uv=vec2(atan(v.z,v.x)/6.2831853+uo,1.-acos(clamp(max(y,.004),-1.,1.))/3.14159265); c=texture2D(map,uv).rgb; float mx=max(c.r,max(c.g,c.b)); c=c*tint/(1.07-.86*mx*mx);
        c=mix(fogC,c,smoothstep(-.005,.07,y)); c+=sunC*pow(s,1400.)*6.*step(.5,cl);` : neb ? `
        ${clouds ? 'vec4 nb=texture2D(map,vec2(atan(v.z,v.x)/6.2831853+.5,1.-acos(clamp(y,-1.,1.))/3.14159265)); c=nb.rgb; float dk=nb.a;' : `vec3 w=v*1.7+fb(v*1.3+4.)*1.5; float a=fb(w+1.), b2=fb(w*1.9+9.), dk=fb(w*3.3+20.); c=top; c+=nA*pow(smoothstep(.36,.78,a),1.6)*1.5; c+=nB*pow(smoothstep(.42,.8,b2),1.8)*1.5; c+=nC*pow(smoothstep(.45,.72,a*b2*2.1),2.)*1.3; c*=1.-.62*smoothstep(.45,.7,dk); float band_=max(0.,1.-abs(dot(v,normalize(vec3(.35,.75,-.55))))); c+=mix(nA,nC,.4)*pow(band_,7.)*.35*a;`}
        ${cloudsOnly ? 'if(dk>-1.){ gl_FragColor=vec4(c,dk); return; }' : ''}
        c+=(stars(v,95.,.982)+stars(v,190.,.985)*.6)*(1.-.6*smoothstep(.45,.7,dk));
        vec3 P=normalize(vec3(-.52,.40,-.76)); float R=.3; vec4 pl=planet(v,P,R,vec3(1.,.55,.36),vec3(.42,.16,.42),5.); c=mix(c,pl.rgb,pl.a)+pl.rgb*(1.-pl.a);
        vec3 rn=normalize(vec3(.32,.86,.34)); float t2=dot(P,rn)/dot(v,rn); if(t2>0.){ vec3 pt=v*t2, r3=pt-P; float rr=length(r3)/R; float bq=dot(v,P), q2=R*R-(1.-bq*bq); bool front=q2<0.||t2<bq-sqrt(max(q2,0.)); if(rr>1.28&&rr<2.35&&front){ float dn=v3(vec3(rr*26.,1.,1.))*.55+v3(vec3(rr*90.,4.,2.))*.45; dn*=smoothstep(1.28,1.36,rr)*smoothstep(2.35,2.1,rr)*(1.-.85*smoothstep(.03,.0,abs(rr-1.92))); float sh=dot(r3,sunD); float dsh=length(r3-sunD*sh)/R; float lit=sh<0.&&dsh<1.?.06:1.; c=mix(c,vec3(1.,.8,.66)*lit*(.22+.5*dn),clamp(dn*1.15,0.,.92)); } }
        vec4 m1=planet(v,normalize(vec3(.62,.46,-.52)),.055,vec3(.55,.8,.95),vec3(.2,.3,.5),0.); c=mix(c,m1.rgb,m1.a)+m1.rgb*(1.-m1.a)*.7;
        c+=sunC*(pow(s,2600.)*14.+pow(s,60.)*.35+pow(s,8.)*.12); c=mix(fogC,c,smoothstep(-.02,.2,y));` : `
        c=mix(bot,mid,smoothstep(-.04,.2,y)); c=mix(c,top,smoothstep(.12,.75,y));
        if(st>0.&&y>.0) c+=st*(stars(v,110.,.984)+stars(v,210.,.988)*.5)*smoothstep(.0,.25,y);
        vec4 mo=planet(v,normalize(vec3(-.38,.34,-.72)),.085,vec3(.75,.8,1.),vec3(.35,.38,.55),0.); c=mix(c,mo.rgb*1.5,mo.a*st)+mo.rgb*(1.-mo.a)*st*.5;
        c+=sunC*(pow(s,24.)*.12+pow(s,5.)*.08);
        if(y>.02){ vec2 p=v.xz/(y+.12)*1.3+time*.006; float n=vn(p)*.5+vn(p*2.1+3.)*.27${low ? '+.115' : '+vn(p*4.3)*.15+vn(p*9.)*.08'}; float a=smoothstep(.5,.85,n)*cl*smoothstep(.02,.22,y); c=mix(c,mix(mid,sunC,.25+.3*pow(s,3.)),a*.8); }`}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function portalMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: col(color) }, time: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform vec3 c; uniform float time,k; ${NOISE}
      void main(){ float r=length(u); if(r>1.) discard; float a=atan(u.y,u.x);
        float tw=a*.955+r*4.-time*2.; float n=vn(vec2(cos(tw),sin(tw))*2.6+vec2(r*5.-time,time*.3));
        float rim=smoothstep(.72,.95,r)*smoothstep(1.,.95,r);
        gl_FragColor=vec4((c*(.25+n*n*1.7)*(.4+r)+c*rim*3.5)*k, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Weather: points wrap around the camera in the vertex shader, no CPU cost. */
export function weatherMaterial(p, scale) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: p.color === 0xffffff ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { cam: { value: new THREE.Vector3() }, time: { value: 0 }, c: { value: col(p.color) }, size: { value: p.size }, fall: { value: p.fall }, drift: { value: p.drift }, px: { value: scale }, lift: { value: 0 }, blow: { value: 0 } },
    vertexShader: `uniform vec3 cam; uniform float time,size,fall,drift,px,lift,blow; varying float a; const float B=60.;
      void main(){ vec3 q=position*B; q.y+=time*fall+lift; q.x+=blow*(.8+.4*position.z); q.x+=sin(time*.6+position.z*40.)*drift; q.z+=cos(time*.5+position.x*40.)*drift;
        q=mod(q-cam+B*.5,B)-B*.5; a=1.-smoothstep(B*.3,B*.5,length(q));
        vec4 v=viewMatrix*vec4(cam+q,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(size*px/max(-v.z,.5),1.,14.); }`,
    fragmentShader: `uniform vec3 c; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c,a*.75*smoothstep(.5,.15,d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
