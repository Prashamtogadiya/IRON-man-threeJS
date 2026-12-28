import * as THREE from 'three';
import { MATLIB, NORMAL_OUT, tex } from '../core/assets.js';
import { farPatch } from './sunshadow.js';
import { NOISE, LAND } from './shaders.js';
import { mood } from './mood.js';
import { KERB_GLSL } from './pavement.js';
import { CRAG, LAND_VERT } from './crag.js';
const col = (h) => new THREE.Color(h);

/** The city floor: streets, crossings, pavement, squares and parks, all from world position. Layers: see MAT in assets.js. */
export function groundMaterial(def, blockTex, shadeTex, city, detail, mirror) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), g = def.ground, D = (a, b = '') => (detail ? a : b);
  m.onBeforeCompile = (s) => {
    const U = { uT: { value: blockTex }, uAO: { value: shadeTex }, uWet: mood.wet, uNight: { value: 0 }, uLeaf: { value: def.glow ? 0 : def.streetTrees ?? 0 } }; farPatch(s); Object.assign(s.uniforms, tex);
    if (def.lit > 0.08 || def.shops) U.uNight = mood.night;
    for (const k of ['road', 'walk', 'lot', 'park', 'wild', 'line', 'edge']) U['c_' + k] = { value: col(g[k]) }; U.c_rock = { value: col(g.rock ?? 0x6f6a62) }; U.uAlp = { value: new THREE.Vector2(g.snow ?? 1e4, g.wood ?? 0) };
    Object.assign(s.uniforms, U, mirror?.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vW; varying vec4 vNw;' + LAND_VERT.head).replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position.xz; vNw=vec4(normal,position.y);' + LAND_VERT.body);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vW; varying vec4 vNw; varying vec2 vL; uniform vec3 c_rock; uniform vec2 uAlp; ${MATLIB} uniform sampler2D uT,uAO; uniform float uWet,uNight,uLeaf; uniform vec3 c_road,c_walk,c_lot,c_park,c_wild,c_line,c_edge; vec3 gE; float gR; ${NOISE} ${LAND(city)} ${KERB_GLSL} ${CRAG(detail)} ${mirror ? `uniform sampler2D uRef; uniform mat4 uRM; uniform float uRk,uRT;
      vec2 drops(vec2 q){ vec2 o=vec2(0.); for(int i=0;i<2;i++){ vec2 g=q*(i==0?1.7:2.9)+float(i)*7.3, c=floor(g), f=fract(g)-.5; float h=h21(c), t=fract(uRT*(.9+h*.5)+h*9.); vec2 d=f-(vec2(h21(c+3.),h21(c+8.))-.5)*.45; float r=length(d); o+=d/max(r,.01)*sin((r-t*.42)*70.)*smoothstep(.07,0.,abs(r-t*.42))*(1.-t); } return o; }` : ''}
      float lamps_(vec2 q){ float r=0.; for(int k=0;k<2;k++){ vec2 a=k==0?q:q.yx; float i=floor((a.x+H_)/P_+.5), j=floor((a.y+H_)/P_), f=fract((a.y+H_)/P_), s=mod(i+j,2.)>.5?1.:-1.; vec2 e=a-vec2(i*P_-H_+s*(R_-4.4),(j+(f<.5?.32:.68))*P_-H_); float d=dot(e,e); r+=exp(-d*.014)*.75+exp(-d*.12)*.5; } return r; }
      float band(float x,float c,float hw,float w){ return 1.-smoothstep(hw-w,hw+w,abs(x-c)); }
      float vein(vec2 p,float hw,float w){ float f=vn(p)-.5; vec2 g=vec2(vn(p+vec2(.06,0.))-vn(p-vec2(.06,0.)),vn(p+vec2(0.,.06))-vn(p-vec2(0.,.06)))/.12; return 1.-smoothstep(hw,hw+w,abs(f)/max(length(g),.35)); }
      vec2 plates_(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.,k=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); float d=length(g+vec2(h21(i+g),h21(i+g+17.3))-f); if(d<a){ b=a; a=d; k=h21(i+g+5.); } else if(d<b) b=d; } return vec2(b-a,k); }
      vec3 turf(vec3 c,vec2 q,float n,float fine){ float big=vn(q*.021+3.); vec3 dry=mix(c,vec3(dot(c,vec3(.4,.5,.1)))*vec3(1.25,1.12,.62),.45); c=mix(c,dry,smoothstep(.35,.8,big)); return c*(.66+.5*n)*(.8+.36*fine); }`)
      .replace('#include <color_fragment>', `
      gE=vec3(0.); gR=.95; vec2 q=vW; vec3 Nw=normalize(vNw.xyz); vec2 w2=fwidth(q); float w=max(max(w2.x,w2.y),.004), wa=max(length(dFdx(q)),length(dFdy(q)));
      float hill=0.; vec3 rock_=Nw; float L_=0.,SC=.2,TK=.85,leaf=0.,dent=0.,pool=0.,soak=1.; vec2 bump=vec2(0.); vec3 c; vec2 aq=abs(q); float m0=max(aq.x,aq.y);
      float nearK=clamp(1.-w*5.,0.,1.), n=vn(q*.09)*.6+vn(q*.7)*.4, fine=${D('mix(.5,vn(q*4.)*.55+vn(q*17.)*.45,clamp(1.-w*3.,0.,1.))', 'mix(.5,vn(q*4.),clamp(1.-w*3.,0.,1.))')};
      bool inPark=m0<P_-R_, town=m0<H_+R_, side=Nw.y<.5; float kd=town?kerb_(q):-9., stone=0.;
      vec2 rc=floor((q+H_)/P_+.5)*P_-H_, d=abs(q-rc); float dr=min(d.x,d.y); bool alongZ=d.x<d.y; vec2 a=alongZ?q-rc:(q-rc).yx; float al=abs(a.y), as=abs(a.x), cross=step(max(d.x,d.y),R_);
      if(!town){ c=turf(c_wild,q,n,fine); L_=7.; SC=.17; 
        // open land: meadow, woods, loose stone below the cliffs, bare rock, snow where it can lie
        float hy=vNw.w, sl=1.-Nw.y, rough_=vn(q*.021+40.)*.55+vn(q*.083)*.3+vn(q*.31)*.15, up_=smoothstep(26.,80.,hy); c*=1.-.3*max(vL.x,0.)*up_;
        float woods=uAlp.y*smoothstep(14.,34.,hy+rough_*22.)*smoothstep(uAlp.x*.86,uAlp.x*.6,hy+rough_*40.)*smoothstep(.3,.2,sl)*smoothstep(.34,.5,vn(q*.0062+2.)*.6+rough_*.4+vL.x*.25+vL.y*.12);
        if(woods>.01){ float cr_=vn(q*.27)*.55+vn(q*.61+7.)*.45; vec3 wd=mix(vec3(.018,.034,.014),vec3(.052,.078,.026),smoothstep(.3,.75,mix(cr_,.5,smoothstep(1.2,5.,w))))*(.8+.5*vn(q*.03+9.)); c=mix(c,wd,woods*smoothstep(.3,.6,woods*.7+cr_*.5)); }
        float scree=smoothstep(.09,.17,sl+(rough_-.5)*.12+vL.y*.05)*up_, bare_=smoothstep(.17,.29,sl+(rough_-.5)*.16-vL.x*.05)*smoothstep(4.,20.,hy);
        c=mix(c,c_rock*vec3(1.12,1.1,1.06)*(.72+.5*rough_)*mix(1.,.55+.9*vn(q*.9),clamp(1.2-w,0.,1.)),scree*.85*(1.-woods));
        if(bare_>.01){ vec3 rn, ck=crag(vec3(q.x,hy,q.y),Nw,vec3(dFdx(q.x),dFdx(hy),dFdx(q.y)),vec3(dFdy(q.x),dFdy(hy),dFdy(q.y)),9.,wa,rn); float st=strata(hy+dot(q,vec2(.12,.07)),q,wa); vec3 rk=c_rock*mix(vec3(.62,.6,.6),vec3(1.32,1.27,1.2),st)*ck*(1.+.35*max(-vL.x,0.)-.5*max(vL.x,0.)); c=mix(c,rk,bare_); vec3 sT=abs(Nw.x)>abs(Nw.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); rock_=normalize(Nw+(sT*rn.x-vec3(0.,1.,0.)*rn.y)*bare_*.9); }
        float white=smoothstep(uAlp.x,uAlp.x+70.,hy+(rough_-.5)*90.+vL.x*45.)*smoothstep(.4,.24,sl+(rough_-.5)*.1-vL.x*.1); c=mix(c,vec3(.74,.8,.88)*(.92+.12*rough_),white); rock_=mix(rock_,Nw,white*.7); gR=mix(.95,.7,white); TK*=1.-max(max(bare_,white),woods); hill=max(bare_,white); }
      else if(side||(kd<0.&&kd>-.3)){ // kerb stones
        float t=alongZ?q.y:q.x; stone=1.; L_=2.; SC=.55; c=c_walk*(1.02+.24*(h21(vec2(floor(t/.92),dr>7.?1.:2.))-.5)+.2*(fine-.5)); c*=1.-.55*band(fract(t/.92),0.,.012,w/.92)*clamp(1.-w*6.,0.,1.); c*=side?.6+.5*smoothstep(-.14,-.02,vNw.w):1.-.3*band(kd,-.3,.012,w); gR=.78;
      }
      else if(kd>=0.){ // ---- carriageway
        float sd=alongZ?1.:-1., lane=a.x*sd; vec2 sec=vec2(floor((a.y+43.)/21.5)+rc.x*.31,rc.y*.17+(alongZ?3.:11.)); float age=h21(sec+(cross>.5?vec2(7.):vec2(0.))), old=step(.45,age); // each stretch was laid in another year
        float grit=${D('mix(.5,vn(q*31.)*.5+vn(q*53.)*.5,nearK)', 'fine')};
        c=c_road*vec3(.96,.98,1.03)*(.7+.26*n+.34*(grit-.5)+.22*(age-.5)); L_=old>.5?13.:0.; gR=.86;
        ${D(`float far_=clamp(1.-wa*3.,0.,1.), line=0., tar=0.;
        if(wa<.35){ // cracks: long ones that were sealed with tar, fine ones that were not, and worn-out areas like dry mud
          vec2 wq=q+vec2(vn(q*.9),vn(q*.9+7.))*.5; tar=vein(wq*.1+3.+age*9.,.007,wa*.11+.001)*smoothstep(.34,.5,vn(q*.045+age*7.)); line=vein(wq*.23+11.,.005,wa*.25+.001)*smoothstep(.4,.6,vn(q*.11+4.))*(.35+.65*old);
          float bad=smoothstep(.7,.82,vn(q*.13+21.)*.7+vn(q*.9)*.3+old*.06); if(bad>0.&&wa<.12){ vec2 pl=plates_(q*4.3+vec2(vn(q*3.1),vn(q*3.1+5.))*1.1); line=max(line,(1.-smoothstep(.0,.035+wa*3.,pl.x))*bad*(.3+.7*vn(q*2.3+8.))); c*=1.+(pl.y-.5)*.16*bad; } }
        // repairs: squares and trenches of newer asphalt with a tar edge
        vec2 pc=vec2(a.x+7.,a.y+43.)/vec2(3.5,8.6), pi=floor(pc), pf=(pc-pi)*vec2(3.5,8.6); float ph=h21(pi+sec*3.+rc*.01); if(ph<.2&&cross<.5){ vec2 lo=vec2(.3+1.1*h21(pi+2.),.6+3.*h21(pi+4.)), hi=vec2(3.3-.8*h21(pi+6.),lo.y+1.2+3.6*h21(pi+8.)), e=min(pf-lo,hi-pf); float ed=min(e.x,e.y)+(vn(q*7.)-.5)*.03; float in_=smoothstep(-wa,wa,ed); c=mix(c,c_road*(.52+.3*ph*4.+.3*(grit-.5)),in_); line*=1.-in_; if(ed>0.) L_=0.; tar=max(tar*(1.-in_),band(ed,0.,.035,wa)); }
        float tr=mod(a.y,57.)-24.*h21(sec+5.)-14.; if(cross<.5&&h21(sec+9.)<.42&&abs(tr)<.62){ float ed=.55-abs(tr+(vn(q*5.)-.5)*.025), in_=smoothstep(-wa,wa,ed); c=mix(c,c_road*(.6+.3*(grit-.5)),in_); if(ed>0.) L_=0.; line*=1.-in_; tar=max(tar*(1.-in_),band(ed,0.,.03,wa)); }
        float seam=band(mod(a.y+43.,21.5),0.,.03,wa)+band(a.x,3.5,.018,wa)*.6+band(a.x,-3.5,.018,wa)*.6; tar=max(tar,min(seam,1.)*(1.-cross)*.8);
        c*=1.-.72*line*far_; c=mix(c,vec3(.018,.018,.02),tar*.86*clamp(1.3-wa*3.,.25,1.)); gR=mix(gR,.42,tar*.8); dent=max(line,tar*.5);`)}
        // wheels polish two tracks per lane; engines drip between them, most of all where cars wait
        float wh=band(as,1.62,.42,.35)+band(as,3.28,.42,.35), wait=(1.-cross)*smoothstep(34.,15.,al)*step(R_+3.,al)*step(0.,-lane*a.y); c*=1.-.17*wh*(.4+n)*(1.-cross); gR-=.09*wh;
        float drip=smoothstep(.52,.78,vn(vec2(a.x*2.3,a.y*.9)+9.)*.55+vn(q*3.7)*.45)*band(as,2.45,.5,.4); c*=1.-(.25+.42*wait)*drip; gR=mix(gR,.5,drip*wait*.6);
        ${D('float sk=vn(rc*.3+5.); if(sk>.38&&wa<.3){ vec2 sq=q-rc-vec2(sk*9.-5.,2.); float rad=length(sq-vec2(14.,3.))-15.; float mark=max(band(rad,.72,.07,.05),band(rad,-.72,.07,.05))*smoothstep(9.,4.,length(sq))*(.45+.55*vn(q*3.)); c*=1.-.42*mark; }')}
        if(cross<.5){ // paint, thinner where wheels run and chipped with age
          float dash=band(a.x,0.,.075,w)*step(.42,fract(a.y/7.))*step(R_+9.,al), solid_=band(a.x,0.,.075,w)*step(al,R_+9.)*step(R_+4.7,al), bay=band(as,4.72,.05,w)*step(R_+10.,al), tick=band(mod(a.y+43.,6.2),0.,.05,w)*step(4.7,as)*step(as,6.75)*step(R_+10.,al);
          float ze=band(al,R_+2.2,1.5,w)*smoothstep(.25-w,.25+w,abs(fract(a.x/1.2+.25)-.5))*step(as,6.75), stop_=band(al,R_+4.9,.2,w)*step(as,6.75)*step(0.,-lane*a.y);
          vec2 av=vec2(as-2.45,al-R_-9.5); float arrow=max(band(av.x,0.,.075,w)*step(-.5,av.y)*step(av.y,1.7),step(-1.7,av.y)*step(av.y,-.5)*smoothstep(w,-w,abs(av.x)-.34*(av.y+1.7)/1.2))*step(0.,-lane*a.y);
          float yel=(band(kd,.32,.05,w)+band(kd,.52,.05,w))*step(al,R_+9.5)*step(R_+.4,al);
          float chip=vn(q*2.3)*.45+vn(q*11.)*.3+grit*.25, wear=smoothstep(.2,.5,chip+.16-.2*wh*nearK-.12*old), p=max(max(max(dash,solid_),max(bay,tick)*.75),max(max(ze,stop_),arrow))*wear*clamp(.16/w+.25,0.,.88);
          c=mix(c,c_line*(.82+.18*grit),p); c=mix(c,vec3(.72,.5,.1)*(.8+.2*grit),yel*wear*.85*clamp(.12/w,0.,1.)); L_=p>.5?0.:L_; dent*=1.-p; gR=mix(gR,.7,p);
          gE+=c_edge*band(kd,.09,.09,w)*1.6*clamp(.2/w,.15,1.);
        }
        ${D(`{ // manholes and drains
          vec2 mh=vec2(a.x-(h21(sec+3.)<.5?2.45:-.9),mod(a.y,43.)-21.); float md=length(mh); if(md<.62&&cross<.5){ float ir=smoothstep(.4+wa,.4-wa,md), ring=band(md,.375,.018,wa)+band(md,.2,.014,wa)*.7, sp=band(fract(atan(mh.y,mh.x)*1.27324),.5,.09,.05+wa*2.)*step(.21,md)*step(md,.35); vec2 st=abs(fract(mh*9.)-.5); float stud=step(max(st.x,st.y),.28)*step(md,.19); c=mix(c,vec3(.085,.075,.068)*(.75+.5*fine),ir); c*=1.-.6*min(ring,1.)*ir; c*=1.+.5*(sp+stud)*ir*nearK; c*=1.-.45*smoothstep(.6,.41,md)*(1.-ir); L_=ir>.5?16.:L_; TK=mix(TK,.35,ir); gR=mix(gR,.5,ir); dent*=1.-ir; }
          float gy=mod(a.y+9.,43.)-21.; if(kd<.62&&kd>.06&&abs(gy)<.42&&cross<.5){ float in_=step(abs(gy),.36)*step(.12,kd)*step(kd,.56), bar=step(.5,fract(gy*11.)); c=mix(c,mix(vec3(.05),vec3(.004),bar*clamp(1.2-wa*9.,.3,1.)),in_); TK=mix(TK,.2,in_); gR=mix(gR,.5,in_); }
          pool=max(0.,1.-length(vec2(gy*.35,kd))*.8)*.12; }`)}
        float gut=smoothstep(1.5,.1,kd+(vn(q*1.7)-.5)*.8); c=mix(c,mix(c,vec3(.13,.115,.095)*(.6+.8*fine),.55),gut*(1.-cross*.4)); pool+=smoothstep(1.4,.2,kd)*.1; leaf=uLeaf*(smoothstep(.55,.1,kd)*smoothstep(.42,.62,vn(q*.4+2.))+.35*smoothstep(.74,.82,vn(q*.23+8.)));
      }
      else if(!inPark&&dr<R_+.01||kd>-4.||m0>H_+R_-4.){ // ---- pavement
        vec2 bk=floor((q+H_)/P_); float kind=h21(bk+31.), t=texture2D(uT,(clamp(bk,0.,N_-1.)+.5)/N_).r*255.; bool grand=kind>.7;
        L_=grand?19.:14.; SC=grand?.2:.2778; c=c_walk*(grand?.84:.95)*(.84+.22*n+.14*(fine-.5)); gR=.82; TK=.95;
        ${D(`if(wa<.05){ vec2 g=floor(q/.31), f=q/.31-g; float h=h21(g+3.); if(h<.1){ float r=length(f-.2-.6*vec2(h21(g+5.),h21(g+7.))); c*=1.-.5*smoothstep(.075,.05,r)*nearK; } } // chewing gum
        float tac=band(al,R_+2.2,1.45,w)*band(kd,-1.05,.62,w)*step(7.,as); if(tac>0.){ vec2 f=fract(q*13.)-.5; float dome=smoothstep(.36,.2,length(f)); c=mix(c,vec3(.6,.44,.16)*(.7+.25*fine),tac*.8); c*=1.+(dome-.35)*.35*tac*clamp(1.-wa*30.,0.,1.); bump-=normalize(f+.001)*smoothstep(.1,.3,length(f))*smoothstep(.42,.3,length(f))*.5*tac*clamp(1.-wa*25.,0.,1.); TK=mix(TK,.3,tac); }`)}
        c*=1.-.22*smoothstep(.55,.8,vn(q*.31+5.)*.6+vn(q*1.9)*.4); leaf=uLeaf*(.8*smoothstep(-1.1,-.3,kd)*smoothstep(.5,.7,vn(q*.35+2.))+.45*smoothstep(.7,.8,vn(q*.2+18.)));
      } else {
        vec2 b=floor((q+H_)/P_); float t=texture2D(uT,(b+.5)/N_).r*255.; if(inPark) t=2.;
        if(t>1.5&&t<2.5){ // park
          float path=parkPath(q,inPark), rag=(vn(q*1.3)-.5)*.35+(fine-.5)*.3, r=length(q); bool plaza=inPark&&r<25.; float edge=path-2.2;
          if(plaza){ // paved round square: rings of dark stone between granite
            float ring=max(max(band(r,12.7,.3,w),band(r,18.2,.3,w)),band(r,23.7,.45,w)), ray=band(abs(fract(atan(q.y,q.x)*2.546479+.5)-.5)*r*.3927,0.,.16,w)*step(12.7,r)*step(r,23.7); L_=19.; SC=.2; c=mix(c_walk*(.86+.16*n+.1*(fine-.5)),c_walk*vec3(.36,.35,.36),max(ring,ray)); gR=.62; edge=r-24.15; TK=.9; leaf=uLeaf*.5*smoothstep(.62,.74,vn(q*.17+3.));
          } else { bool main_=inPark&&min(aq.x,aq.y)<2.4; L_=main_?17.:8.; SC=main_?.3125:.24; c=c_walk*(main_?.92:.74)*(.78+.2*n+.22*(fine-.5)); leaf=uLeaf*.5*smoothstep(.6,.72,vn(q*.21+3.)); }
          float k=smoothstep(-w,w,edge+(plaza?0.:rag*.6*(1.-min(w,1.)))), bald=smoothstep(1.5,.1,edge+rag*2.)*.75+smoothstep(.74,.84,vn(q*.12+31.)*.7+vn(q*.9)*.3)*.7; vec3 tf=turf(c_park,q,n,fine); float cl=smoothstep(.58,.66,vn(q*.19+13.)*.65+vn(q*1.1)*.35); tf=mix(tf,tf*vec3(.62,.92,.6),cl*.6);
          soak=1.-k*.9; if(k>.5){ float soil=step(.5,bald+(vn(q*6.)-.5)*.5); L_=soil>.5?8.:7.; SC=.24; TK=.85; gR=.95; tf=mix(tf,vec3(.17,.125,.08)*(.7+.6*fine),soil*.8); leaf=uLeaf*(.42*smoothstep(.62,.78,vn(q*.085+6.))+.2*smoothstep(.65,.8,vn(q*.5))); } c=mix(c,tf,k); c*=1.-.3*band(edge,.02,.12,.12);
        } else { bool sq=t>2.5; L_=sq?17.:19.; SC=sq?.3125:.1667; c=(sq?mix(c_walk,c_lot,.4):c_lot)*(.78+.24*n+.16*(fine-.5)+.1*(h21(floor(q/4.))-.5)); gR=.8; TK=.9; leaf=uLeaf*.4*smoothstep(.66,.78,vn(q*.16+3.)); }
      }
      { vec2 uv=side?vec2(alongZ?q.y:q.x,vNw.w):q, mu=uv*SC, mx=dFdx(uv)*SC, my=dFdy(uv)*SC; vec3 mc=matC(mu,mx,my,L_), mn=vec3(0.,0.,.8); bool tiled=L_>13.5&&L_!=15.;
        ${D(`mn=matN(mu,mx,my,L_); if(!tiled){ mat2 rt=mat2(.8,.6,-.6,.8)*.31; vec3 m2=matC(rt*mu,rt*mx,rt*my,L_); mc=L_==13.?mix(max(mc,vec3(.8)),mc,smoothstep(.45,.6,vn(q*.17+13.))):mix(mc,m2,.42); }
        if(w<.03&&!side){ vec2 nu=mu*4.7+.37; float DL=L_==13.||L_==19.||L_==14.||L_==17.?0.:L_; vec3 m3=matC(nu,mx*4.7,my*4.7,DL), n3=matN(nu,mx*4.7,my*4.7,DL); float k=1.-smoothstep(.008,.03,w); mc*=mix(vec3(1.),m3,.45*k); mn.xy+=n3.xy*.7*k; }`)}
        c*=mix(vec3(1.),mc,TK); ${D(`if(leaf>.02&&wa<.6){ vec2 lu=q*.42, lx=dFdx(q)*.42, ly=dFdy(q)*.42; vec3 lc=textureGrad(uMatC,vec3(lu,15.),lx,ly).rgb; float lum=dot(lc,vec3(.5,.4,.1)), on=smoothstep(.015,.045,lum-mix(.17,.02,min(leaf,1.))); lc*=mix(vec3(1.7,1.05,.55),vec3(1.2,1.1,.7),vn(q*2.7)); c=mix(c,lc*1.35,on*.94); mn=mix(mn,matN(lu,lx,ly,15.),on); gR=mix(gR,.8,on); dent*=1.-on; }`)}
        gNw=Nw; gNk=0.; ${D(`gNw=normalize(gNw+vec3(mn.x+bump.x,0.,mn.y+bump.y)*(side?.35:1.15)); gNk=clamp(1.2-w*2.5,0.,1.); c*=1.-.25*dent;`)} gR*=.55+.55*mn.z; if(hill>0.){ gNw=normalize(mix(gNw,rock_,hill)); gNk=max(gNk,hill*(1.-smoothstep(12.,40.,w))); } }
      // rain pools on streets and paving; they mirror the baked city
      if(uWet>0.&&!side){ float pud=smoothstep(.5,.62,vn(q*.16+9.)*.7+vn(q*.55)*.3+pool*1.2)*uWet*soak*soak; c*=mix(1.,.45,max(pud,uWet*.35)); gR=mix(mix(gR,.42,uWet*soak),.03,pud); /* grass drinks the rain */ gNk*=1.-pud*.97;
        ${mirror ? `if(uRk>0.){ vec3 vd=cameraPosition-vec3(q.x,vNw.w,q.y); float ds=length(vd), fr=pow(1.-clamp(vd.y/ds,0.,1.),3.); vec2 rp=ds<38.?drops(q)*(1.-smoothstep(12.,38.,ds)):vec2(0.); vec4 h=uRM*vec4(q.x,vNw.w,q.y,1.); vec2 gt=vec2(h21(floor(q*40.)),h21(floor(q*40.)+3.)); vec2 ruv=h.xy/h.w+(rp*.012+(vec2(vn(q*2.3+uRT*.6),vn(q*2.3-uRT*.5+9.))-.5)*.01)*pud+(gt-.5)*.03*(1.-pud);
          vec3 rf=texture2D(uRef,ruv).rgb*.4, far2=vec3(0.); for(int i=1;i<3;i++){ float o=float(i)*1.7; far2+=texture2D(uRef,ruv+vec2(0.,o*.012)).rgb+texture2D(uRef,ruv-vec2(0.,o*.009)).rgb; } rf=mix(far2*.21,rf+far2*.11,pud); gE+=min(rf,vec3(3.))*(.16+.84*fr)*mix(.42,.95,pud)*uRk*soak; gR=mix(gR,.5,uRk*.8*soak); c+=vec3(.5,.55,.8)*max(0.,rp.x+rp.y)*.1; } }` : '}'}
      if(uNight>.01&&town&&m0>P_){ gE+=c*vec3(1.,.68,.38)*lamps_(q)*uNight*1.5; }
      c*=mix(1.,texture2D(uAO,q/${(2 * (city.HALF + city.ROAD)).toFixed(1)}+.5).r,step(m0,H_+R_));   // soft contact shade around buildings
      diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;').replace('#include <normal_fragment_maps>', NORMAL_OUT);
  };
  m.customProgramCacheKey = () => 'street' + detail + !!mirror; return m;
}
