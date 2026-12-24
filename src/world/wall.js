import * as THREE from 'three';
import { far } from './sunshadow.js';
// Thirteen wall bays with real depth, modelled by tools/facade.py. 0-3 masonry, 4-6 concrete, 7-9 glass walls, 10-12 shopfronts.
export const bays = { uWa: { value: null }, uWb: { value: null }, uBay: { value: Array.from({ length: 13 }, () => new THREE.Vector4(0, 0, 1, 1)) }, uSunT: far.uFarP, uWs: { value: 1024 } };
/** Floors of a building: shops take the first 4.4 m, the rest is split evenly. at(f) is the height of floor f; n floors in all. */
export function floors(b, shops) { const s = shops && b.y === 0 && b.sy > 9, base = s ? 4.4 : 0, m = Math.max(1, Math.floor((b.sy - base) / 3.6 + 0.5)), fh = (b.sy - base) / m; return { fh, n: m + (s ? 1 : 0), at: (f) => b.y + (s && f > 0 ? base + (f - 1) * fh : f * fh) }; }
export const WALL_PARS = 'uniform mediump sampler2DArray uWa; uniform mediump sampler2DArray uWb; uniform vec4 uBay[13]; uniform vec4 uSunT; uniform float uWs; float gMt;';
/** Follows the view ray into the relief, then paints what it meets. Sets base, gWin, gGlow, gNw, gNk, gRg, gMt. */
export const WALL = (T) => /* glsl */`
        float mU=u*width, mV=vP.y*vS.y, pick=fract(vD.x*17.77), hue=fract(vD.x*43.17), b0=(uShop>0.&&vS.y>9.&&vWp.y-mV<.5)?4.4:0.; bool shop=b0>0.&&mV<4.4, blank=vD.z<=0.&&vS.y<5.2;
        vec2 cnt=vec2(max(1.,floor(width/cw+.5)),max(1.,floor((vS.y-b0)/3.6+.5))), cell=vec2(width,vS.y-b0)/cnt, g=vec2(mU,mV-b0)/cell; float B=vD.y<1.?floor(pick*4.):(vD.y<2.?4.+floor(pick*3.):7.+floor(pick*3.));
        if(shop){ cnt.x=max(1.,floor(width/5.5+.5)); cell=vec2(width/cnt.x,4.4); g=vec2(mU,mV)/cell; B=vD.y<1.?(pick<.5?10.:12.):(vD.y<2.&&pick<.45?10.:11.); }
        vec4 bay=uBay[int(B+.5)]; vec2 lo=bay.xy, hi=bay.zw, gx=vec2(dFdx(mU),dFdx(mV)), gy=vec2(dFdy(mU),dFdy(mV)), cx=gx/cell, cy=gy/cell, w=max(abs(cx)+abs(cy),vec2(1e-4));
        vec3 V=normalize(vWp-cameraPosition), N=normalize(vNb), T=${T}; float dist=distance(vWp,cameraPosition), dn=max(-dot(V,N),.27), lod=max(0.,log2(max(length(cx),length(cy))*uWs)), pk=blank?0.:1.-smoothstep(70.,115.,dist), dep=.28; vec2 gp=g;
        if(pk>0.){ vec2 full=vec2(dot(V,T),V.y)/dn/cell*.5*pk; float n=floor(mix(30.,9.,clamp(dn*1.15,0.,1.))*mix(.5,1.,pk)), st=1./n, la=0., pl=0., ph=0., h=0.; vec2 p=g-full*.28, ds=full*st; // half a metre deep, the wall itself .14 below the top
          for(int i=0;i<30;i++){ h=1.-textureLod(uWa,vec3(p.x,-p.y,B),lod).b; if(la>=h) break; pl=la; ph=h; la+=st; p+=ds; }
          float af=la-h, k=la>0.?clamp(af/max(af+ph-pl,1e-4),0.,1.):0.; gp=p-ds*k; dep=la-st*k; }
        vec2 f=fract(gp), id=floor(gp)+vec2(0.,shop?-9.:(b0>0.?1.:0.)); vec3 A=vec3(.5,.5,.72), M=vec3(0.,1.,.66);
        if(!blank){ vec3 q=vec3(gp.x,-gp.y,B); vec2 qx=vec2(cx.x,-cx.y), qy=vec2(cy.x,-cy.y); A=textureGrad(uWa,q,qx,qy).rgb; M=textureGrad(uWb,q,qx,qy).rgb; }
        float far_=clamp(max(w.x,w.y)*1.5-.35,0.,1.), px=max(length(gx),length(gy)), near_=1.-smoothstep(.02,.09,px); gWin=M.r;
        float r=h21(id*1.37+vD.x*91.7+face*7.3), r2=h21(id*2.11+vD.x*31.3+face), on=mix(step(1.-uLit,r),uLit,far_); if(shop) on=step(1.-max(uShop,uLit),r); vec3 lc=uLitC[int(mod(floor(r*977.+vD.x*13.),4.))];

        // ---- wall, stone, metal and paint
        vec3 dif=diffuseColor.rgb; float grime=(.84+.16*vn(vec2(mU*.35,mV*.12)+vD.x*40.))*(.93+.07*vn(vec2(mU*1.7,mV*.25)+vD.x*9.))*mix(.7,1.,smoothstep(0.,7.,mV));
        float LY=vD.y<1.?(vD.x<.62?3.:5.):(vD.y<2.?(vD.x<.5?4.:2.):(vD.x<.45?6.:2.)), sc=LY==3.?.86:(LY==5.?.42:(LY==6.?.24:.2)); vec2 at=vec2(gp.x*cell.x,-gp.y*cell.y-(shop?0.:b0)), muv=at*sc, mdx=vec2(gx.x,-gx.y)*sc, mdy=vec2(gy.x,-gy.y)*sc;
        vec3 scan=mix(vec3(1.),matC(muv,mdx,mdy,LY),LY==6.?.35:(LY==3.||LY==5.?.92:.6)), mn=matN(muv,mdx,mdy,LY), wallc=dif*scan, stone=wallc; float mt=M.b, rough_=mn.z;
        if(vD.y<1.&&mt<.97){ vec3 c2=matC(at*.45,mdx/sc*.45,mdy/sc*.45,2.); stone=mix(vec3(.56,.52,.44),dif,.28)*(uTrim>0.?.34:1.)*mix(vec3(1.),c2,.7); }
        vec3 metal=hue<.3?vec3(.1,.106,.115):(hue<.62?vec3(.33,.345,.36):(hue<.82?vec3(.15,.11,.072):vec3(.2,.235,.24))), paint=vD.y>=1.?metal:(hue<.35?vec3(.026,.028,.03):(hue<.68?vec3(.5,.485,.44):(hue<.85?vec3(.025,.055,.04):vec3(.1,.035,.025))));
        vec3 sg=.5+.5*cos(6.283*(r2+vec3(0.,.33,.62))); sg=mix(vec3(dot(sg,vec3(.33))),sg,.45)*(r2>.62?.62:.11)+.015; if(shop) paint=sg*.6;
        vec3 base=mt<.33?mix(paint,metal,mt/.33):(mt<.66?mix(metal,stone,(mt-.33)/.33):mix(stone,wallc,clamp((mt-.66)/.31,0.,1.))); float solid=smoothstep(.45,.62,mt); gMt=(1.-smoothstep(.08,.2,abs(mt-.33)))*.4; gRg=mix(gMt>.3?.4:.5,rough_,solid);
        base*=mix(1.,grime,mix(.5,1.,solid))*mix(1.,M.g,.92); if(vD.y>=1.) base*=.94+.1*h21(id+vD.x);
        if(shop){ float band=step(.757,f.y)*step(f.y,.948)*step(.034,f.x)*step(f.x,.966); base=mix(base,sg*.55,band); vec2 tu=vec2((f.x-.5)*(vNb.x>.5||vNb.z<-.5?-1.:1.)*cell.x/3.6+.5,(f.y-.775)/.155); float txt=0.; if(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.) txt=textureGrad(uNames,vec2(tu.x,(floor(r2*97.)-16.*floor(floor(r2*97.)/16.)+tu.y)/16.),vec2(gx.x/3.6,0.),vec2(0.,gy.y/11.)).r; vec3 ink=r2>.62?vec3(.03):vec3(.92,.88,.78); base=mix(base,ink,txt*band); gGlow+=(sg*.12+ink*txt*1.6)*band*max(uGlow,uNight*.7); }
        vec3 an=vec3(A.xy*2.-1.,0.); an.z=sqrt(max(1.-dot(an.xy,an.xy),.02)); gNw=normalize(T*an.x+vec3(0.,1.,0.)*an.y+N*an.z+(T*mn.x-vec3(0.,1.,0.)*mn.y)*1.1*solid*near_); gNk=1.;

        // ---- glass, with a room, a blind or curtains behind it
        vec3 inside=lc*on, dir=vec3(dot(V,T),V.y,max(dot(V,-N),.02)); bool panel_=f.y<lo.y-.01; float roomK=panel_?0.:(1.-smoothstep(.12,.42,max(w.x,w.y)))*step(.02,gWin);
        if(roomK>.01){ vec3 rm=room(f,cell,dir,r2+vD.x,lc,on); float blind=shop?0.:step(.45,r2)*(hi.y-(hi.y-lo.y)*fract(r2*7.)*.8); 
          if(blind>0.){ float bl=smoothstep(blind-w.y,blind+w.y,f.y); rm=mix(rm,mix(vec3(.55,.52,.46)*uDay*1.5,lc*.55,on)*(.85+.15*step(.5,fract(f.y*cell.y*7.))),bl); }
          else if(vD.y<1.&&!shop){ float cu=min(f.x-lo.x,hi.x-f.x)/(hi.x-lo.x), op=.1+.16*fract(r2*13.); rm=mix(rm,mix(mix(vec3(.6,.56,.5),vec3(.34,.2,.17),step(.3,fract(r2*31.)))*uDay*1.5,lc*.5,on)*(.72+.28*sin(f.x*cell.x*62.+sin(f.y*5.+r*9.)*1.2)),1.-smoothstep(op-w.x,op+w.x,cu+.02*sin(f.y*6.+r*20.))); }
          inside=mix(inside,rm,roomK); }
        if(panel_) inside=vec3(0.); inside*=mix(1.,M.g,.75);
        float fr=pow(max(0.,1.-abs(dot(V,N))),3.); gGlassMetal=mix(.72,.95,fr); vec3 glass=mix(uGlass*(.75+.5*r2),vec3(.82,.88,.92),.18+.6*fr)*mix(1.,M.g,.6);
        { vec2 tl=vec2(h21(id+3.7),h21(id+9.1))-.5; vec2 wv=vec2(vn(vec2(mU*.9,mV*.7)+id*7.)-.5,vn(vec2(mU*.7,mV*.9)+id*3.)-.5); vec3 Tg=vec3(N.z,0.,-N.x); gNg=normalize(N+Tg*(tl.x*.035+wv.x*.02)+vec3(0.,1.,0.)*(tl.y*.03+wv.y*.02)); }

        // ---- sun shadow of ledges and reveals: the shaded side is turned away from the sun, so only sky light reaches it
        vec3 Ls=normalize(vec3(uSunT.x,1.,uSunT.y)); float ln=dot(Ls,N), ss=0.;
        if(pk>0.&&ln>.03){ vec2 sd=vec2(dot(Ls,T),Ls.y)/max(ln,.14)/cell*.5*pk; for(int i=1;i<=9;i++){ float q=dep*(float(i)-.4)/9.; float h=1.-textureLod(uWa,vec3(gp.x+sd.x*q,-(gp.y+sd.y*q),B),lod).b; ss=max(ss,dep-q-h); } ss=smoothstep(.012,.05,ss)*pk; }
        if(ss>0.) gNw=normalize(mix(gNw,normalize(gNw-Ls*(max(dot(gNw,Ls),0.)+.04)),ss)); if(gWin>.5){ gNw=gNg; gNk=1.-far_; }
        gGlow+=inside*gWin*(1.-fr*.8)*mix(.75,1.9,uGlow*on);
        diffuseColor.rgb=mix(base,glass,gWin); gGlow+=base*(1.-gWin)*vec3(1.,.66,.36)*uNight*exp(-vWp.y*.17)*.42; // street light climbing the wall`;
