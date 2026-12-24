import * as THREE from 'three';
import { CITY } from '../config.js';
import { farPatch } from './sunshadow.js';
import { clamp, angDiff } from '../core/util.js';
import { mood } from './mood.js';
import { KERB } from './pavement.js';
import { SHAPES, shape, simple, wreck } from './carbody.js';
export { wreck };
const { N, PITCH, ROAD } = CITY, HALF = CITY.HALF, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), QI = new THREE.Quaternion(), ROLL = 4096;
const KINDS = ['sedan', 'suv', 'taxi', 'van', 'bus'], WEIGHT = { neon: [5, 4, 4, 2, 1], prime: [6, 5, 3, 2, 1] }, COLORS = [0x9c1c1e, 0x274a80, 0xc3c6c9, 0x2a2d31, 0x7a7f85, 0xe2e2de, 0x3c5a48, 0x9a9ea3, 0x1c1f24, 0x6a4c36, 0x35678a];
const LONG = { sedan: 2.3, suv: 2.3, taxi: 2.3, van: 2.65, bus: 5.1 };
/** Paint, glass, rubber, lamps: one material for all of it. aK.x says which. */
function paint(detail) {
  const m = detail ? new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });
  m.onBeforeCompile = (s) => { farPatch(s); s.uniforms.uNight = mood.night; s.uniforms.uWetK = mood.wet;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aK,aD1,aD2; varying float vDn,vMan; varying vec3 vL,vWn,vWq,vRd; varying vec4 vK;
      vec4 dent(vec3 q,vec4 d,float w){ float R=.75+abs(d.w)*1.5, l=distance(q,d.xyz), k=1.-smoothstep(0.,R,l); vec3 c=floor(q*vec3(3.,4.,2.6)+w*7.); vec3 n=fract(sin(vec3(dot(c,vec3(12.9,78.2,37.7)),dot(c,vec3(39.3,11.1,83.1)),dot(c,vec3(73.1,52.2,9.7))))*43758.5)-.5; vec3 in_=-normalize(vec3(d.x,d.y*1.4,d.z*.45)+vec3(1e-4)); return vec4((in_*(.62+n.x*.35)+n*.38)*k*d.w,k*d.w); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vK=aK; vL=position; vDn=0.; vMan=floor(aD2.w); vec3 nn=normal; vec4 d1=vec4(aD1.xyz,fract(aD1.w)), d2=vec4(aD2.xyz,fract(aD2.w));
      if(aK.w>0.&&aK.x>6.5&&aK.x<8.5){ float ro=floor(aD1.w)*${(Math.PI * 2 / ROLL).toFixed(9)}, rc=cos(ro), rs=sin(ro), ry=position.y-aK.z, rz=position.z-aK.y; transformed=vec3(position.x,aK.z+rc*ry-rs*rz,aK.y+rs*ry+rc*rz); nn=vec3(normal.x,rc*normal.y-rs*normal.z,rs*normal.y+rc*normal.z); }
      if(d1.w>.01){ vec4 e1=dent(position,d1,0.); transformed+=e1.xyz; vDn+=e1.w; } if(d2.w>.01){ vec4 e2=dent(position,d2,1.); transformed+=e2.xyz; vDn+=e2.w; }
      vWn=mat3(modelMatrix)*mat3(instanceMatrix)*nn; vWq=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vec3 wd=vWq-cameraPosition; vRd=vec3(dot(wd,instanceMatrix[0].xyz),dot(wd,instanceMatrix[1].xyz),dot(wd,instanceMatrix[2].xyz));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vDn,vMan; varying vec3 vL,vWn,vWq,vRd; varying vec4 vK; uniform float uNight,uWetK; float hc(float n){ return fract(sin(n*91.7)*4375.5); } float h3(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); } float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1.,0.,0.)),f.x),mix(h3(i+vec3(0.,1.,0.)),h3(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h3(i+vec3(0.,0.,1.)),h3(i+vec3(1.,0.,1.)),f.x),mix(h3(i+vec3(0.,1.,1.)),h3(i+vec3(1.,1.,1.)),f.x),f.y),f.z); } float gCr,gCm; vec3 gCe;
    float rbox(vec2 p,vec2 h,float r){ vec2 q=abs(p)-h+r; return length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-r; }
    /** What is behind the glass: seats in rows, a wheel, whoever sits there, the windows of the other side. d: front seat, rows, belt line. */
    vec3 cabin(vec3 ro,vec3 rd,vec3 d,float man,float id){
      float bus=step(5.,d.y), hx=mix(.74,1.12,bus), low=d.z-mix(.5,.62,bus), top=d.z+mix(.52,1.85,bus), gap=mix(.92,.9,bus), back=d.x-d.y*gap+.1, front=d.x+mix(1.05,1.5,bus);
      vec3 iv=1./(rd+vec3(1e-5)); float tx=((rd.x>0.?hx:-hx)-ro.x)*iv.x, ty=((rd.y>0.?top:low)-ro.y)*iv.y, tz=((rd.z>0.?front:back)-ro.z)*iv.z, best=min(max(tx,.02),min(max(ty,.02),max(tz,.02)));
      vec3 h=ro+rd*best, col=vec3(.03); float lit=smoothstep(low,top,h.y);
      if(best==max(ty,.02)) col=rd.y>0.?vec3(.075,.072,.07):vec3(.02); else if(best==max(tx,.02)) col=h.y>d.z?mix(vec3(.1,.105,.11),vec3(.2,.235,.27),smoothstep(d.z,top,h.y)):vec3(.045)*(.5+lit); else col=h.y>d.z?mix(vec3(.09,.095,.1),vec3(.19,.22,.25),smoothstep(d.z,top,h.y)):vec3(.03);
      if(d.y<5.||rd.z>0.){ float tb=(d.z-.05-ro.y)*iv.y; vec3 b=ro+rd*tb; if(tb>0.&&tb<best&&b.z>d.x+.62){ best=tb; col=vec3(.028)+.02*step(.5,fract(b.x*9.))*step(abs(b.z-d.x-.95),.03); } }
      float k0=(d.x-ro.z)/gap, dir=rd.z>0.?-1.:1., k=dir>0.?ceil(k0):floor(k0);
      for(int i=0;i<4;i++){ if(k>=0.&&k<d.y){ float zs=d.x-k*gap; for(int j=0;j<2;j++){ float zp=zs+(j==0?0.:.13)*1., tt=(zp-ro.z)*iv.z; if(tt>.0&&tt<best){ vec3 p=ro+rd*tt; float sx=p.x>0.?1.:-1., off=mix(.36,.62,bus); vec2 q=vec2(abs(p.x)-off,p.y-d.z);
        if(j==0){ float s=min(rbox(q-vec2(0.,-.18),vec2(mix(.23,.4,bus),.3),.09),rbox(q-vec2(0.,.2),vec2(.12,.075),.05)); if(s<0.){ best=tt; col=mix(vec3(.06,.058,.056),vec3(.05,.07,.12),bus)*(.45+.9*smoothstep(-.4,.25,q.y))*(1.-.35*smoothstep(-.03,0.,s)); } }
        else { float r1=hc(id*3.1+k*7.3+sx*2.7), sit=(k<.5&&sx>0.)?step(.5,man):step(mix(.72,.55,bus),r1)*step(.5,man); if(sit>.5){ vec2 e=q-vec2((r1-.5)*.05,.17); float hd=length(e/vec2(.085,.115))-1., bd=rbox(q-vec2(0.,-.24),vec2(.21,.23),.12); if(hd<0.){ best=tt; float hair=smoothstep(.03,.045,e.y+abs(e.x)*.25)+(rd.z>0.?1.:0.); col=mix(mix(vec3(.42,.27,.19),vec3(.2,.12,.08),step(.6,hc(r1*9.))),mix(vec3(.02,.015,.012),vec3(.2,.13,.06),step(.7,hc(r1*5.))),min(1.,hair))*(1.+e.x*3.); } else if(bd<0.){ best=tt; col=mix(vec3(.07,.09,.14),mix(vec3(.3,.29,.27),vec3(.22,.05,.05),step(.6,hc(r1*3.))),step(.4,hc(r1*7.)))*(.6+.8*smoothstep(-.4,0.,q.y)); } } } } } } k+=dir; }
      { float tt=(d.x+mix(.47,.75,bus)-ro.z)*iv.z; vec3 p=ro+rd*tt; float o=length((p.xy-vec2(mix(.36,.62,bus),d.z-.03))*vec2(1.,1.12)); if(tt>0.&&tt<best+.05&&abs(o-.18)<.016) col=vec3(.012); }
      return col; }`)
      .replace('#include <color_fragment>', `vec3 own=vec3(1.);\n#include <color_fragment>
      { float K=floor(vK.x+.5); gCr=.3; gCm=.18; gCe=vec3(0.); vec3 pc=diffuseColor.rgb; float burnt=1.-step(.0045,dot(pc,vec3(1.)));
        if(K<.5){ float seam=min(min(abs(vL.z-vK.y),abs(vL.z-vK.z)),abs(vL.z-vK.w)), fs=fwidth(vL.z)+1e-4, sm=(1.-smoothstep(.004,.005+fs*1.3,seam))*min(1.,.009/fs)*step(.6,abs(vL.x))*step(abs(vWn.y),.5); diffuseColor.rgb*=1.-.85*sm; float dirt=smoothstep(-.1,-.55,vL.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.12,.1),dirt*.35); gCr=.28+dirt*.45; gCm=.38*(1.-dirt); }
        else if(K<1.5){ vec3 V=normalize(vWq-cameraPosition), N=normalize(vWn), R=reflect(V,N); float fr=.07+.93*pow(1.-abs(dot(V,N)),4.);
          if(vK.z>.5){ vec3 rd=normalize(vRd), inn=cabin(vL,rd,vK.yzw,vMan,dot(pc,vec3(17.,31.,53.)))*mix(.8,.12,uNight)*vec3(.86,.95,.92); diffuseColor.rgb=mix(inn,vec3(.8,.86,.9),fr*.8); gCr=.03; gCm=min(1.,fr*1.6); }
          else { float az=atan(R.x,R.z)*4.+floor(vWq.x*.02)*3., sky=smoothstep(-.03,.03,R.y-.12-.38*hc(floor(az))*step(R.y,.6)); diffuseColor.rgb=mix(vec3(.05,.055,.06),vec3(.62,.68,.72),fr*(.3+.7*sky)+.12*sky); gCr=.06; gCm=.92; } }
        else if(K<2.5){ diffuseColor.rgb=vec3(.022); gCr=.78; gCm=0.; }
        else if(K<3.5){ diffuseColor.rgb=vec3(.55); gCr=.28; gCm=.95; }
        else if(K<4.5){ if(vK.w<=0.){ diffuseColor.rgb=vec3(.7); gCr=.12; gCe=vec3(1.,.93,.8)*(.25+uNight*5.)*(1.-burnt); } else { vec2 u=vec2(abs(vL.x)-vK.y,vL.y-vK.z)/vK.w; float a=length(u-vec2(-.34,.02)), b=length(u-vec2(.32,.02)), o=min(a,b), bowl=smoothstep(.3,.27,o), bulb=smoothstep(.17,.13,o), day=smoothstep(.05,.02,abs(u.y+.21))*step(abs(u.x),.86); diffuseColor.rgb=mix(mix(vec3(.07),vec3(.75),bowl*(1.-smoothstep(.24,.2,o)*.7)),vec3(.5,.55,.6),bulb); gCr=.06; gCm=.75*bowl*(1.-bulb); gCe=vec3(1.,.95,.85)*(bulb*(.12+uNight*9.)+bowl*uNight*1.2+day*(1.1+uNight*2.))*(1.-burnt); } }
        else if(K<5.5){ if(vK.w<=0.){ diffuseColor.rgb=vec3(.25,.01,.01); gCr=.2; gCe=vec3(1.,.04,.02)*(.12+uNight*1.7)*(1.-burnt); } else { vec2 u=vec2(abs(vL.x)-vK.y,vL.y-vK.z)/vK.w; float bar=smoothstep(.09,.05,abs(abs(u.y)-.26))*step(abs(u.x),.84), rev=step(u.x,-.35)*step(abs(u.y),.1), rib=.75+.25*sin(vL.x*420.); diffuseColor.rgb=mix(vec3(.2,.006,.008)*rib,vec3(.55),rev); gCr=.1; gCe=vec3(1.,.035,.02)*(bar*(.35+uNight*2.6)+.03+uNight*.25)*(1.-rev)*(1.-burnt); } }
        else if(K>9.5){ vec2 u=vec2(vL.x,vL.y-vK.z)/vec2(.25,.0575); float id=floor(dot(pc,vec3(917.,331.,553.))), n=floor((u.x+.84)/.24), f=fract((u.x+.84)/.24), g=0.; if(n>=0.&&n<7.&&n!=3.&&abs(u.y)<.55){ float s=hc(n*3.7+id), s2=hc(n*5.3+id*1.7), v=u.y/.55, l=step(abs(f-.28),.09), r=step(abs(f-.72),.09), h=step(abs(v-.86),.14), m=step(abs(v),.13), b=step(abs(v+.86),.14), mid=step(.19,f)*step(f,.81); g=max(l*step(.3,fract(s*4.+step(0.,v)*.37)),max(r*step(.25,fract(s2*3.+step(0.,v)*.61)),mid*max(h*step(.35,s),max(m*step(.4,s2),b*step(.45,fract(s*7.)))))); } diffuseColor.rgb=mix(vec3(.72,.73,.7),vec3(.03,.05,.12),g); diffuseColor.rgb*=1.-.6*smoothstep(.93,.96,max(abs(u.x),abs(u.y)*.985)); gCr=.45; gCm=0.; }
        else if(K>8.5){ float fw=fwidth(vL.y)*36.+1e-3, bars=mix(smoothstep(.3-fw,.3+fw,abs(fract(vL.y*36.)-.5)),.45,clamp(fw*1.4-.3,0.,1.)); diffuseColor.rgb=mix(vec3(.006),vec3(.075),bars); gCr=.4; gCm=.2; }
        else if(K>7.5){ float dy=smoothstep(.9,.4,length(vec2(vL.y-vK.z,vL.z-vK.y))/max(vK.w,.01)); diffuseColor.rgb=mix(vec3(.55,.56,.58),vec3(.3,.28,.26),dy*.35); gCr=.3+.15*dy; gCm=.42; }
        else if(K>6.5&&vK.w>0.){ vec2 u=vec2(vL.y-vK.z,vL.z-vK.y)/vK.w; float l=length(u), an=atan(u.x,u.y), tr=smoothstep(.955,.975,l), fw=fwidth(vL.x)*60.+1e-3, gr=step(.8,l)*tr*max(smoothstep(.1,.06,abs(fract(vL.x*28.+.5)-.5)),smoothstep(.16,.1,abs(fract(an*14.+sign(fract(vL.x*7.)-.5)*.2)-.5))); diffuseColor.rgb=mix(vec3(.024),vec3(.05,.045,.04),smoothstep(.75,1.,l)*.7)*(1.-.75*gr*clamp(1.5-fw,0.,1.)); diffuseColor.rgb+=.02*smoothstep(.012,.0,abs(l-.86)); gCr=.88; gCm=0.; }
        else if(K>6.5){ diffuseColor.rgb=vec3(.018); gCr=.92; gCm=0.; }
        else if(K<6.5){ diffuseColor.rgb=vec3(.9,.8,.4); gCe=vec3(1.,.72,.2)*(.15+uNight*1.8)*(1.-burnt); }
        if(vDn>.03&&burnt<.5){ if(K<.5){ float d1=min(1.,vDn*2.6), sc=smoothstep(.66,.8,n3(vL*vec3(16.,70.,9.)))*smoothstep(.35,.6,n3(vL*4.+3.))*d1, du=smoothstep(.3,.8,n3(vL*5.+9.))*d1; diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.45*d1),vec3(.12,.11,.1),du*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4,.39,.38),sc*.8); gCr=mix(mix(gCr,.62,d1*.7),.42,sc); gCm=mix(gCm,.85,sc); } else if(K>.5&&K<1.5){ vec3 q=vL*vec3(17.,17.,13.); vec3 c=floor(q+n3(q*.7)*1.6); float cr=step(.72,h3(c)), web=smoothstep(.06,.0,abs(fract(q.x+q.y*.7+n3(q)*1.2)-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.74,.76),web*.7*min(1.,vDn*4.)); if(vDn>.16&&cr>.3) { diffuseColor.rgb=vec3(.012); gCr=.9; gCm=0.; } } }
        if(burnt>.5&&K<2.5){ float a=n3(vL*vec3(2.,2.6,1.6))*.6+n3(vL*7.+2.)*.4, b=n3(vL*31.+4.)*.6+n3(vL*vec3(9.,3.,9.))*.4; diffuseColor.rgb=K<.5?mix(mix(vec3(.026,.024,.023),vec3(.07,.04,.027),smoothstep(.4,.72,a)*(.5+.8*b)),vec3(.13,.125,.12),smoothstep(.5,.8,b)*smoothstep(-.1,.5,vL.y)*.5):vec3(.007); gCr=.94; gCm=.1; } if(burnt>.5&&(K>3.5&&K<5.5||K>9.5)) diffuseColor.rgb=vec3(.02); if(burnt>.5&&K>2.5&&K<3.5){ diffuseColor.rgb=vec3(.09,.06,.045); gCr=.85; } gCr=mix(gCr,gCr*.55,uWetK); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gCr;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gCm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gCe;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if(vK.w>0.&&vK.x>6.5&&vK.x<8.5) normal=normalize((viewMatrix*vec4(vWn,0.)).xyz);\n if(vDn>.03){ vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(dot(fn,normalize(vViewPosition))<0.) fn=-fn; vec3 cp=vL*4.5; float c0=n3(cp); vec3 cg=vec3(n3(cp+vec3(.12,0.,0.)),n3(cp+vec3(0.,.12,0.)),n3(cp+vec3(0.,0.,.12)))-c0; normal=normalize(mix(normal,fn,min(.75,vDn*4.))+(viewMatrix*vec4(cg,0.)).xyz*min(1.,vDn*4.)*2.4); }'); };
  m.customProgramCacheKey = () => 'car4' + detail; return m;
}
const heading = (axis, dir) => (axis ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI), LANE = 2.45;
/** Which way has green at a crossing. axis 1 runs along x. */
export const green = (t, axis) => { const k = t % 26; return axis ? k < 11 : k > 13 && k < 24; };

/** Parked and driving cars. All are real bodies: a driving one follows its lane until something throws it. */
export class Cars {
  constructor(world, parked, driving) {
    this.w = world; const { r } = world, detail = world.detail, mat = paint(detail), pick = WEIGHT[world.id] ?? WEIGHT.prime, total = pick.reduce((a, b) => a + b); this.list = []; this.t = r() * 20; this.k = 0; const n = parked + driving;
    this.mesh = Object.fromEntries(KINDS.map((k) => { const make = (lo) => { const m = new THREE.InstancedMesh(lo || !detail ? simple(SHAPES[k]) : shape(SHAPES[k]), mat, n); m.count = 0; for (const a of ['aD1', 'aD2']) m.geometry.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); m.castShadow = detail; m.receiveShadow = true; m.frustumCulled = false; m.userData.moves = true; m.setColorAt(0, C.set(0xffffff)); world.group.add(m); return m; }; const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, n); m.count = 0; m.draws = [make(false), make(true)]; m.dents = [new Float32Array(n * 4), new Float32Array(n * 4)]; m.roll = new Float32Array(n); m.man = new Uint8Array(n); return [k, m]; })); // m keeps every car; its two draws show them in full or simple form
    const kind = (bus) => { let x = r() * total, i = 0; while ((x -= pick[i]) > 0) i++; return !bus && KINDS[i] === 'bus' ? 'sedan' : KINDS[i]; };
    const make = (k, x, z, yaw, drive) => { const s = SHAPES[k], m = this.mesh[k], i = m.count++, c = { kind: k, m, i, x, z, hh: s.hh, hl: LONG[k], drive, hp: 26, body: null, color: C.set(k === 'taxi' ? 0xd49a12 : k === 'bus' ? (r() < 0.5 ? 0x9c2a22 : 0x2d5a86) : COLORS[Math.floor(r() * COLORS.length)]).clone() }; c.body = world.physics.dynamicBox(x, s.hh + 0.02 - KERB, z, yaw, k === 'bus' ? 1.24 : 0.95, s.hh - 0.02, c.hl, k === 'bus' ? 4200 : 1000); if (drive) { c.body.setBodyType(2, true); m.man[i] = 1; } m.setColorAt(i, c.color); this.list.push(c); return c; };
    let guard = 0; while (this.list.length < parked && guard++ < 4000) {
      const line = -HALF + Math.floor(r() * (N + 1)) * PITCH, along = (r() - 0.5) * 2 * (HALF - 20), side = r() < 0.5 ? -1 : 1, k = (along + HALF) % PITCH; if (k < 21 || k > PITCH - 21) continue; const alongX = r() < 0.5, x = alongX ? along : line + side * 5.75, z = alongX ? line + side * 5.75 : along;
      if (Math.max(Math.abs(x), Math.abs(z)) < PITCH || this.list.some((c) => Math.hypot(c.x - x, c.z - z) < 6.6)) continue; make(kind(false), x, z, heading(alongX ? 1 : 0, alongX ? side : -side), null);
    }
    guard = 0; while (this.list.length < n && guard++ < 4000) { const d = this.route(r), [x, z] = this.at(d); if (this.list.some((c) => Math.hypot(c.x - x, c.z - z) < 12)) continue; make(kind(true), x, z, heading(d.axis, d.dir), d); }
    this.beams(world, driving); this.sync(true);
  }
  route(r = Math.random) { const axis = r() < 0.5 ? 1 : 0, dir = r() < 0.5 ? 1 : -1; let i; do i = Math.floor(r() * (N + 1)); while (i === N / 2); return { axis, dir, i, s: (r() - 0.5) * 2 * (HALF - 12), v: 0, top: 9.5 + r() * 5, turn: null, wait: 0, gap: 60 }; }
  /** Right-hand traffic: the lane sits to the right of the centre line. */
  at(d) { const line = -HALF + d.i * PITCH; return d.axis ? [d.s, line + d.dir * LANE] : [line - d.dir * LANE, d.s]; }
  beams(world, n) { // light thrown on the road at night
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); this.lit = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { k: mood.night }, vertexShader: 'varying vec2 u; void main(){ u=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k; void main(){ float w=.16+u.y*.75, a=exp(-pow(abs(u.x)/w,2.)*2.2)*pow(1.-u.y,1.6)*smoothstep(0.,.07,u.y); gl_FragColor=vec4(vec3(1.,.9,.72)*a*k*.34,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), Math.max(1, n)); this.lit.count = 0; this.lit.frustumCulled = false; this.lit.renderOrder = 3; this.lit.userData.moves = true; world.group.add(this.lit);
  }
  /** Leave the lane and become a loose object. */
  loose(c) { if (!c.drive) return; const d = c.drive; c.route = d; c.drive = null; c.m.man[c.i] = 0; c.away = 0; c.body.setBodyType(0, true); const a = heading(d.axis, d.dir); c.body.setLinvel({ x: Math.sin(a) * d.v, y: 0, z: Math.cos(a) * d.v }, true); }
  step(dt, time, player, foes, game) {
    this.t += dt; const P = player.pos, ground = player.altitude < 2.4; this.k = (this.k + 1) % 4;
    this.list.forEach((c, n) => {
      const d = c.drive; if (!d) { // wrecks far from the player quietly return to the road
        if (!c.held && !c.body.isSleeping()) { const L = c.body.linvel(), o = c.lv; if (o) { const dx = L.x - o.x, dy = L.y - o.y, dz = L.z - o.z, k = Math.hypot(dx, dy, dz); if (k > 5.5) { const t = c.body.translation(), l = Math.hypot(o.x, o.y, o.z) || 1, at = S.set(t.x + (o.x / l) * 2, t.y + (o.y / l) * 1.2, t.z + (o.z / l) * 2).clone(); S.set(1, 1, 1); this.dent(c, at, Math.min(0.6, (k - 4) * 0.035)); if (game) { game.fx.sparks(at, Math.ceil(k * 1.6), 0xffc070, 9, 0.1); game.sound.play('crash', game.near(at, 130) * Math.min(1, k / 16), at); game.fx.dust(at, 4); } this.hurt(c, (k - 5) * 0.8); } } (c.lv ??= new THREE.Vector3()).copy(L); } else c.lv = null; // it ran into something
        if (c.route && !c.held) { c.away += dt; if (c.away > 25 && Math.hypot(c.x - P.x, c.z - P.z) > 130) { const nd = this.route(); const [x, z] = this.at(nd); if (Math.hypot(x - P.x, z - P.z) > 130 && !this.list.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 14)) { c.drive = nd; c.route = null; c.m.man[c.i] = 1; c.hp = 26; c.fire = 0; c.boomed = false; this.mend(c); c.body.setBodyType(2, true); c.m.setColorAt(c.i, c.color); c.m.instanceColor.needsUpdate = true; } } } return; }
      if ((n & 3) === this.k) { // look ahead: red light, another car, the player, a monster
        let gap = 60; const a = d.turn ? d.turn.yaw : heading(d.axis, d.dir), fx = Math.sin(a), fz = Math.cos(a), see = (x, z, pad) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); if (f > 0 && f < 30 && s < 1.6 + pad * 0.3) gap = Math.min(gap, f - c.hl - pad); };
        for (const o of this.list) if (o !== c && Math.abs(o.x - c.x) < 32 && Math.abs(o.z - c.z) < 32 && !(o.drive && o.drive.axis === d.axis && o.drive.dir !== d.dir && !o.drive.turn)) see(o.x, o.z, o.hl); if (ground) see(P.x, P.z, 1.2); for (const e of foes) if (!e.dead && !e.fly) see(e.pos.x, e.pos.z, e.radius + 3);
        if (!d.turn) { const next = d.dir > 0 ? Math.ceil((d.s + HALF) / PITCH) : Math.floor((d.s + HALF) / PITCH), cr = -HALF + next * PITCH, l = Math.abs(cr - d.s) - ROAD / 2 - 5; if (l > -1.5 && l < 30 && !green(this.t, d.axis)) gap = Math.min(gap, l - c.hl + 1.6); } d.gap = gap;
      }
      const want = d.gap < 3 ? 0 : Math.min(d.turn ? 6 : d.top, (d.gap - 2) * 0.75); d.v += clamp(want - d.v, -11 * dt, 3.4 * dt); d.wait = d.v < 0.3 ? d.wait + dt : 0; if (d.wait > 9 && d.gap < 4 && ground && Math.hypot(P.x - c.x, P.z - c.z) < 12) { d.wait = 4; game?.sound.play('horn', game.near(V.set(c.x, 1, c.z), 60), V.set(c.x, 1, c.z)); }
      let x, z, yaw; const T = d.turn; if (T) {
        T.k += (d.v * dt) / T.len; const k = Math.min(1, T.k), u = 1 - k; x = u * u * T.a[0] + 2 * u * k * T.b[0] + k * k * T.c[0]; z = u * u * T.a[1] + 2 * u * k * T.b[1] + k * k * T.c[1]; yaw = Math.atan2(u * (T.b[0] - T.a[0]) + k * (T.c[0] - T.b[0]), u * (T.b[1] - T.a[1]) + k * (T.c[1] - T.b[1])); T.yaw = yaw; if (k >= 1) d.turn = null;
      } else {
        const was = d.s; d.s += d.dir * d.v * dt; const idx = Math.round((d.s + HALF) / PITCH), cr = -HALF + idx * PITCH, gate = cr - d.dir * 9; // nine metres before the crossing: straight on, or turn
        if ((was - gate) * d.dir < 0 && (d.s - gate) * d.dir >= 0 && idx >= 0 && idx <= N) {
          const out = d.dir > 0 ? idx >= N : idx <= 0, o = []; for (const nd of [1, -1]) { const e = nd > 0 ? idx : idx; const edge = nd > 0 ? d.i >= N : d.i <= 0; if (!edge && idx !== N / 2) o.push(nd); } if (o.length && (out || Math.random() < 0.3)) {
            const nd = o[Math.floor(Math.random() * o.length)], a = this.at(d), D = { axis: 1 - d.axis, dir: nd, i: idx, s: -HALF + d.i * PITCH + nd * 9 }, e = this.at(D), b = d.axis ? [e[0], a[1]] : [a[0], e[1]]; d.turn = { k: 0, a, b, c: e, yaw: heading(d.axis, d.dir), len: (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(e[0] - b[0], e[1] - b[1])) * 0.86 }; Object.assign(d, D);
          } else if (out) { d.dir *= -1; }
        }
        [x, z] = d.turn ? d.turn.a : this.at(d); yaw = heading(d.axis, d.dir); if (d.turn) yaw = d.turn.yaw;
      }
      { const R = c.m.roll; R[c.i] = (R[c.i] + (d.v * dt) / (SHAPES[c.kind].wheel[2] * 6.2832)) % 1; } c.x = x; c.z = z; c.yaw = yaw; V.set(x, c.hh - 0.02 - KERB, z); c.body.setNextKinematicTranslation(V); c.body.setNextKinematicRotation(Q.setFromAxisAngle(UP, yaw));
    });
    for (const c of this.list) if (c.thrown) { // a car the player threw: it goes off on the first thing it meets
      const F = c.thrown, L = c.body.linvel(), s = Math.hypot(L.x, L.y, L.z), t = c.body.translation(); F.t += dt; const hit = game.enemies.within(V.set(t.x, t.y, t.z), 1.9).filter((e) => !e.held); if (F.t > 6) { c.thrown = null; continue; } if (!hit.length && s > F.s * 0.72) { F.s = Math.max(s, F.s * 0.985); continue; } c.thrown = null; const at = V.clone();
      for (const e of hit) { game.abilities.hit(e, F.dmg, at, 'strike'); game.enemies.shove(e, V.set(L.x, 0, L.z).normalize(), 20); if (!e.dead && !e.boss) game.enemies.stun(e, 1.2); } if (hit.length) { game.goals.bump('carhit'); game.slow(0.12); } this.hurt(c, 99);
    }
    for (const c of this.list) if (c.fire > 0) { c.fire -= dt; if (game && Math.random() < 0.6 * game.fx.scale) { const p = c.body.translation(); V.set(p.x + (Math.random() - 0.5) * 1.4, p.y + 0.4, p.z + (Math.random() - 0.5) * 2.4); game.fx.fireAt(V, 1); } }
  }
  /** Shock wave: loose cars fly, driving cars are knocked off their lane, and too much of it sets them on fire. */
  blast(p, radius, force) {
    for (const c of this.list) {
      if (c.held) continue; const t = c.body.translation(), dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz); if (d > radius + (c.kind === 'bus' ? 3 : 0)) continue; const a = Math.max(0, 1 - d / (radius + 1)); c.lv = null; if (c.drive) { if (Math.abs(force) * a < 0.7) continue; this.loose(c); }
      const mass = c.kind === 'bus' ? 2.6 : 1, k = a * force * 1000 * mass, l = Math.max(d, 0.5); c.body.applyImpulse({ x: (dx / l) * k, y: (0.45 + Math.max(0, dy / l)) * k, z: (dz / l) * k }, true); c.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * k * 1.4, y: (Math.random() - 0.5) * k, z: (Math.random() - 0.5) * k * 1.4 }, true);
      if (force > 2) { this.dent(c, p, Math.min(0.55, a * force * 0.05)); this.hurt(c, force * a); }
    }
  }
  /** Sheet metal gives way on the side of the blow. p: where it came from, k: depth in metres. */
  dent(c, p, k) {
    if (k < 0.05) return; const t = c.body.translation(), q = c.body.rotation(), hx = c.kind === 'bus' ? 1.24 : 0.92; V.set(p.x - t.x, p.y - t.y, p.z - t.z).applyQuaternion(QI.set(-q.x, -q.y, -q.z, q.w)); const l = Math.max(Math.abs(V.x) / hx, Math.abs(V.y) / c.hh, Math.abs(V.z) / c.hl) || 1; if (l > 1) V.multiplyScalar(1 / l); else V.y = c.hh; V.z = clamp(V.z, -c.hl * 0.85, c.hl * 0.85);
    const D = c.m.dents, o = c.i * 4, a = [0, 1].map((e) => D[e][o + 3]), near = [0, 1].findIndex((e) => a[e] > 0 && Math.hypot(D[e][o] - V.x, D[e][o + 1] - V.y, D[e][o + 2] - V.z) < 0.9), e = near >= 0 ? near : a[0] <= a[1] ? 0 : 1, F = D[e]; if (near >= 0) F[o + 3] = Math.min(0.7, a[e] + k * 0.6); else if (a[e] < k) { F[o] = V.x; F[o + 1] = V.y; F[o + 2] = V.z; F[o + 3] = k; }
    const g = this.w.game; if (!g || k < 0.14) return; V.set(p.x, p.y, p.z).lerp(S.set(t.x, t.y + 0.3, t.z), 0.6).clone(); g.fx.debris.burst(V, UP, Math.ceil(5 * k * 6 * g.fx.scale), 5, 0.1, 'glass'); g.sound.play('scrap', g.near(V, 80) * Math.min(1, k * 2.5), V); S.set(1, 1, 1);
  }
  mend(c) { for (const D of c.m.dents) D.fill(0, c.i * 4, c.i * 4 + 4); c.gone = 0; }
  hurt(c, n) { c.hp -= n; if (c.hp > 0 || c.boomed) return; c.boomed = true; c.fire = 14; { const [A, B] = c.m.dents, o = c.i * 4; A.set([0, c.hh, 0.1, 0.42], o); if (B[o + 3] < 0.2) B.set([0.3, 0.1, c.hl * 0.8, 0.34], o); } c.m.setColorAt(c.i, C.setRGB(0.001, 0.001, 0.001)); c.m.instanceColor.needsUpdate = true; const g = this.w.game, p = V.copy(c.body.translation()).clone(); if (!g) return; setTimeout(() => { if (g.world !== this.w) return; g.fx.explode(p, 5.5, 0xff9a40); g.sound.play('boom', g.near(p, 190), p); this.blast(p, 9, 8); this.w.people?.alarm(p, 60); for (const e of g.enemies.within(p, 8)) g.enemies.damage(e, 140, e.center); g.player.shake = Math.max(g.player.shake, g.near(p, 45) * 0.8); }, 60); }
  /** Hands each car to its full or its simple model by distance. Called last, just before the picture is drawn. */
  show(camera) {
    const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], far2 = this.w.detail ? 4200 : 900; for (const m of Object.values(this.mesh)) {
      const [hi, lo] = m.draws, A = m.instanceMatrix.array, K = m.instanceColor?.array; let h = 0, l = 0; for (let i = 0; i < m.count; i++) { const o = i * 16, dx = A[o + 12] - x, dy = A[o + 13] - y, dz = A[o + 14] - z, near = dx * dx + dy * dy + dz * dz < far2, d = near ? hi : lo, n = near ? h++ : l++; const T = d.instanceMatrix.array, q = n * 16; for (let j = 0; j < 16; j++) T[q + j] = A[o + j]; const U = d.instanceColor.array; U[n * 3] = K[i * 3]; U[n * 3 + 1] = K[i * 3 + 1]; U[n * 3 + 2] = K[i * 3 + 2]; for (let e = 0; e < 2; e++) { const F = m.dents[e], X = (e ? d.geometry.attributes.aD2 : d.geometry.attributes.aD1).array; for (let j = 0; j < 4; j++) X[n * 4 + j] = F[i * 4 + j]; X[n * 4 + 3] += e ? m.man[i] : Math.floor(m.roll[i] * ROLL); } }
      hi.count = h; lo.count = l; for (const d of m.draws) { d.visible = d.count > 0; d.instanceMatrix.needsUpdate = d.instanceColor.needsUpdate = d.geometry.attributes.aD1.needsUpdate = d.geometry.attributes.aD2.needsUpdate = true; }
    }
  }
  sync(all) {
    const dirty = new Set(); let b = 0; for (const c of this.list) {
      if (c.held || (!c.drive && !all && c.body.isSleeping())) continue; const p = c.body.translation(), q = c.body.rotation(); c.x = p.x; c.z = p.z; dirty.add(c.m); c.m.setMatrixAt(c.i, M.compose(V.copy(p), Q.copy(q), S.set(1, 1, 1)));
      if (c.drive && mood.night.value > 0.05 && b < this.lit.instanceMatrix.count) this.lit.setMatrixAt(b++, M.compose(V.set(p.x + Math.sin(c.yaw) * c.hl, 0.06 - KERB, p.z + Math.cos(c.yaw) * c.hl), Q, S.set(7, 1, 15)));
    } for (const m of dirty) m.instanceMatrix.needsUpdate = true; this.lit.count = b; this.lit.visible = b > 0; if (b) this.lit.instanceMatrix.needsUpdate = true;
  }
}
/** Signals at every crossing. */
export function signals(world, buildParts, part) {
  const at = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = -HALF + i * PITCH, z = -HALF + j * PITCH; if (Math.max(Math.abs(x), Math.abs(z)) < PITCH - 1) continue; for (const [sx, sz, axis, ry] of [[1, 1, 1, -Math.PI / 2], [-1, -1, 1, Math.PI / 2], [-1, 1, 0, Math.PI], [1, -1, 0, 0]]) at.push([x + sx * (ROAD / 2 - 2.3), z + sz * (ROAD / 2 - 2.3), ry, axis]); }
  const pole = buildParts([part(new THREE.CylinderGeometry(0.07, 0.1, 5.6, 8), 0, [0, 2.8, 0]), part(new THREE.CylinderGeometry(0.045, 0.06, 3.6, 6).rotateZ(Math.PI / 2), 0, [-1.7, 5.4, 0]), part(new THREE.BoxGeometry(0.34, 0.98, 0.24), 1, [-3.3, 5.1, 0]), part(new THREE.BoxGeometry(0.3, 0.86, 0.22), 1, [0, 3.1, 0.14])], [0x50565c, 0x15171a]), lamp = buildParts([part(new THREE.SphereGeometry(0.105, 8, 2, 0, Math.PI, 0.35, 2.45).scale(1, 1, 0.5), 0, [-3.3, 0, 0.13]), part(new THREE.SphereGeometry(0.09, 8, 2, 0, Math.PI, 0.35, 2.45).scale(1, 1, 0.5), 0, [0, -1.99, 0.26])], [0xffffff]);
  const pm = world.instanced(pole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), at.length, false), lm = world.instanced(lamp, new THREE.MeshBasicMaterial({ color: 0xffffff }), at.length * 3, false); lm.receiveShadow = false;
  at.forEach(([x, z, ry], i) => { Q.setFromAxisAngle(UP, ry); pm.setMatrixAt(i, M.compose(V.set(x, 0, z), Q, S.set(1, 1, 1))); for (let k = 0; k < 3; k++) lm.setMatrixAt(i * 3 + k, M.compose(V.set(x, 5.4 - k * 0.3, z), Q, S)); world.physics.post(x, 2.8, z, 2.8, 0.12); const home = new THREE.Matrix4(), lamps = [0, 1, 2].map((k) => { const L = new THREE.Matrix4(); lm.getMatrixAt(i * 3 + k, L); return L; }); pm.getMatrixAt(i, home); world.breaks.add({ x, y: 0, z, ry, hx: 0.12, hh: 2.8, hz: 0.12, mass: 150, need: 3.6, kind: 'lamp', move: (m) => { pm.setMatrixAt(i, m ?? home); for (let k = 0; k < 3; k++) lm.setMatrixAt(i * 3 + k, m ? NONE : lamps[k]); pm.instanceMatrix.needsUpdate = lm.instanceMatrix.needsUpdate = true; } }); });
  let was = ''; const show = (t) => { const g1 = green(t, 1), g0 = green(t, 0), y = !g1 && !g0, key = `${g1}${g0}`; if (key === was) return; was = key; at.forEach((a, i) => { const on = a[3] ? g1 : g0, amber = y && (t % 26 < 14 ? a[3] : !a[3]); for (let k = 0; k < 3; k++) { const l = k === 0 ? !on && !amber : k === 1 ? amber : on; C.set([0xff2412, 0xffa010, 0x18ff62][k]).multiplyScalar(l ? 3.2 : 0.05); lm.setColorAt(i * 3 + k, C); } }); lm.instanceColor.needsUpdate = true; }; show(0); return show;
}
