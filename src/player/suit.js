import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SKINS } from '../config.js';
import { Shell, blade, slab } from './plates.js';
import { Motion } from './motion.js';
import { part, buildParts, recolor, ease, lerp, clamp, smooth } from '../core/util.js';

const rb = (x, y, z, r = 0.04) => new RoundedBoxGeometry(x, y, z, 3, r);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const sph = (r) => new THREE.SphereGeometry(r, 16, 12);
const lat = (p, n = 22) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)).sort((a, b) => a.y - b.y), n);
const ringG = (r, t = 0.006) => new THREE.TorusGeometry(r, t, 6, 24).rotateX(Math.PI / 2);
const [PRI, SEC, DRK, VIS] = [0, 1, 2, 3];
const L1 = 0.45, L2 = 0.44, HIP = 0.95; // thigh, shin, hip height above the sole
const DOWN = new THREE.Vector3(0, -1, 0);
const v1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();

/** Lacquered metal: clear coat over paint, engraved panel lines, bolts and light wear, all in the shader. */
function armour(dmg) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.62, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.55 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uDmg = dmg; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float tint; varying vec3 vL,vLn; varying float vTi;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vLn=normal; vTi=tint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vLn; varying float vTi; float gSeam,gWear,gSoot,gEmber; uniform float uDmg; float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4758.5); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      // engraved lines: irregular rectangles, so neighbouring plates never match
      float lines(vec2 p){ p*=vec2(17.,13.); float row=floor(p.y); p.x+=h2(vec2(row,3.))*2.; vec2 c=floor(p),f=fract(p),w=fwidth(p); float fade=clamp(1.-max(w.x,w.y)*3.5,0.,1.); vec2 e=min(f,1.-f); float a=(1.-smoothstep(.012,.012+w.x*1.2,e.x))*step(.45,h2(c+floor(f.x+.5)*vec2(1.,0.))), b=(1.-smoothstep(.012,.012+w.y*1.2,e.y))*step(.35,h2(vec2(floor(c.x*.5),row+floor(f.y+.5))+7.));
        vec2 q=f-vec2(.14); float bolt=(1.-smoothstep(.035,.035+max(w.x,w.y),length(q)))*step(.72,h2(c+19.)); return max(max(a,b),bolt)*fade; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an=abs(vLn); vec2 pu=an.x>an.y&&an.x>an.z?vL.zy:(an.y>an.z?vL.xz:vL.xy); float hard=step(vTi,1.5); gSeam=lines(pu+vTi*.37)*hard; float grime=ns(vL*26.)*.6+ns(vL*90.)*.4; gWear=smoothstep(.74,.8,ns(vL*46.+3.))*smoothstep(.5,.75,ns(vL*11.))*hard;
      float mesh=hard>.5?1.:.72+.28*smoothstep(.15,.4,abs(fract(pu.y*95.)-.5))*smoothstep(.05,.3,abs(fract(pu.x*60.)-.5)); diffuseColor.rgb*=(.88+.22*grime)*(1.-.78*gSeam)*mesh; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.42,.44),gWear*.55);
      { float dn=ns(vL*9.+5.)*.62+ns(vL*34.)*.38, lim=1.02-uDmg*.42; gSoot=smoothstep(lim,lim+.16,dn); gEmber=smoothstep(lim-.015,lim+.02,dn)*(1.-smoothstep(lim+.02,lim+.055,dn))*step(.02,uDmg); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.032,.03),gSoot*.86); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(ns(vL*vec3(20.,170.,20.))-.5)*.2+gSeam*.4+(1.-hard)*.3+gSoot*.45,.05,1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.5,.34,.05)*gEmber*uDmg*uDmg*.6*ns(vL*17.+9.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,.95,gWear)*mix(.35,1.,hard);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>');
  };
  m.customProgramCacheKey = () => 'armour3'; return m;
}
const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { c: { value: new THREE.Color(0x8fe9ff) }, k: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying float y; varying vec3 n; varying vec3 e; void main(){ y=-position.y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
  fragmentShader: `varying float y; varying vec3 n; varying vec3 e; uniform vec3 c; uniform float k,time;
    void main(){ float f=pow(abs(dot(normalize(n),normalize(e))),2.2); float fl=.8+.2*sin(time*73.+y*21.)*sin(time*51.-y*13.); float a=pow(1.-clamp(y,0.,1.),2.4)*f*k*fl; float dm=pow(abs(sin(y*15.-time*3.)),6.)*(1.-y)*.9;
      gl_FragColor=vec4((c*(1.1+dm)+vec3(1.)*pow(max(1.-y*2.4,0.),2.)*1.2)*a*2.6,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Slot 3 is the visor glass; the glow colour only drives lights. */
const palette = (id) => [...SKINS[id].c.slice(0, 3), 0x05070a];
/** Original powered armour. Faces +Z; root origin sits at the hips. */
export class Suit {
  constructor(skin) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const pal = palette(skin); this.geos = []; this.joints = {}; this.flames = []; this.phase = 0; this.t = 0; this.legW = 1;
    this.dmg = { value: 0 }; this.mat = armour(this.dmg); this.motion = new Motion(); this.land = 0; this.landK = 0;
    this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal[3]).multiplyScalar(3) });
    const J = (name, parent, x, y, z, parts) => {
      const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); this.joints[name] = g;
      if (parts) { const geo = buildParts(parts, pal); this.geos.push(geo); const m = new THREE.Mesh(geo, this.mat); m.castShadow = true; g.add(m); }
      return g;
    };
    const light = (parent, geo, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, this.glow); m.position.set(x, y, z); m.rotation.x = rx; parent.add(m); return m; };

    const PI = Math.PI, both = (f) => [1, -1].flatMap(f);
    const plateLight = (parent, shell, list) => { const geo = buildParts(list.flatMap(([pts, o, one]) => (one ? [shell.plate(pts, 0, { t: 0.004, bevel: 0.0008, ...o })] : shell.pair(pts, 0, { t: 0.004, bevel: 0.0008, ...o }))), [0xffffff]); const m = new THREE.Mesh(geo, this.glow); parent.add(m); return m; };
    // ---- hips
    const hip = new Shell([[-0.09, 0.08], [-0.04, 0.128], [0.02, 0.146], [0.07, 0.142], [0.13, 0.136]], 0.74);
    const legs = J('legs', this.body, 0, 0, 0, [hip.under(DRK),
      hip.plate([[-0.05, 0.075], [0.05, 0.075], [0.038, 0.0], [0.018, -0.075], [-0.018, -0.075], [-0.038, 0.0]], PRI, { t: 0.016 }), hip.plate([[-0.05, 0.075], [0.05, 0.075], [0.04, -0.01], [0, -0.06], [-0.04, -0.01]], PRI, { angle: PI, t: 0.016 }),
      ...hip.pair([[0.062, 0.085], [0.148, 0.085], [0.142, 0.045], [0.056, 0.05]], SEC, { t: 0.014 }), ...hip.pair([[0.062, 0.085], [0.148, 0.085], [0.142, 0.045], [0.056, 0.05]], SEC, { angle: PI, t: 0.014 }),
      ...both((s) => [blade([[-0.055, 0.065], [0.055, 0.065], [0.068, 0.0], [0.03, -0.105], [-0.03, -0.105], [-0.068, 0.0]], 0.02, PRI, [s * 0.172, 0.0, 0], [0, 0, s * 0.2]), blade([[-0.03, 0.05], [0.03, 0.05], [0.036, 0.0], [0, -0.07], [-0.036, 0.0]], 0.016, SEC, [s * 0.186, 0.006, 0], [0, 0, s * 0.2])])]);
    // ---- waist: sliding chevrons
    const waist = new Shell([[-0.02, 0.138], [0.08, 0.128], [0.2, 0.146]], 0.74);
    const row = (y, w) => [[0.004, y], [w, y + 0.018], [w, y + 0.054], [0.004, y + 0.038]];
    const torso = J('torso', this.body, 0, 0.12, 0, [waist.under(DRK), ...[0, 1, 2].flatMap((i) => [...waist.pair(row(0.004 + i * 0.058, 0.064 + i * 0.01), PRI, { t: 0.011 + i * 0.002 }), ...waist.pair(row(0.004 + i * 0.058, 0.05), i === 1 ? SEC : DRK, { angle: PI, t: 0.013 })]),
      ...waist.pair([[-0.05, 0.012], [0.028, 0.012], [0.042, 0.1], [0.03, 0.176], [-0.03, 0.17], [-0.05, 0.09]], SEC, { angle: 1.42, t: 0.013 }), ...waist.pair([[-0.028, 0.02], [0.03, 0.03], [0.03, 0.16], [-0.024, 0.15]], PRI, { angle: 2.35, t: 0.012 })]);
    // ---- chest and back
    const ch = new Shell([[-0.01, 0.142], [0.06, 0.168], [0.14, 0.204], [0.21, 0.218], [0.27, 0.196], [0.31, 0.142], [0.345, 0.078]], 0.67);
    const chest = J('chest', torso, 0, 0.2, 0, [ch.under(DRK, 30),
      ...ch.pair([[0.05, 0.158], [0.1, 0.128], [0.17, 0.142], [0.25, 0.19], [0.235, 0.25], [0.1, 0.276], [0.05, 0.262], [0.062, 0.21]], PRI, { t: 0.022, bevel: 0.006 }), ...ch.pair([[0.012, 0.284], [0.1, 0.288], [0.23, 0.264], [0.24, 0.29], [0.13, 0.316], [0.02, 0.322]], SEC, { t: 0.02 }),
      ...ch.pair([[0.012, 0.082], [0.05, 0.098], [0.092, 0.118], [0.16, 0.13], [0.15, 0.078], [0.098, 0.04], [0.012, 0.018]], PRI, { t: 0.014 }), ...ch.pair([[0.03, 0.146], [0.092, 0.122], [0.17, 0.136], [0.17, 0.13], [0.092, 0.112], [0.02, 0.132]], SEC, { t: 0.02, bevel: 0.002 }),
      ...ch.pair([[-0.07, 0.03], [0.03, 0.02], [0.052, 0.12], [0.03, 0.19], [-0.045, 0.19], [-0.06, 0.12]], SEC, { angle: 1.5, t: 0.012 }), ...ch.pair([[-0.03, 0.05], [0.025, 0.045], [0.03, 0.16], [-0.02, 0.165]], PRI, { angle: 1.55, t: 0.024 }),
      // back: shoulder blades, segmented spine, twin thruster pack
      ...ch.pair([[0.042, 0.29], [0.16, 0.292], [0.25, 0.262], [0.24, 0.16], [0.14, 0.09], [0.042, 0.13]], PRI, { angle: PI, t: 0.018, bevel: 0.005 }), ...ch.pair([[0.042, 0.115], [0.115, 0.075], [0.16, 0.12], [0.165, 0.06], [0.1, 0.01], [0.042, 0.02]], SEC, { angle: PI, t: 0.013 }),
      ...[0, 1, 2, 3, 4].map((i) => slab([[-0.026, 0], [0.026, 0], [0.034, 0.026], [0.02, 0.046], [-0.02, 0.046], [-0.034, 0.026]], 0.022, i % 2 ? SEC : PRI, [0, 0.03 + i * 0.055, -0.128 - Math.sin(i * 0.8) * 0.018], [0, PI, 0])),
      ...both((s) => [blade([[0, 0.13], [-0.05, 0.12], [-0.075, 0.05], [-0.07, -0.05], [-0.045, -0.085], [0, -0.07]], 0.074, PRI, [s * 0.1, 0.185, -0.142], [0, 0, s * 0.13], 0.008), blade([[0, 0.1], [-0.05, 0.09], [-0.066, 0.03], [-0.05, -0.05], [0, -0.05]], 0.03, SEC, [s * 0.1, 0.195, -0.158], [0, 0, s * 0.13], 0.005), part(cyl(0.031, 0.04, 0.05, 10), DRK, [s * 0.112, 0.085, -0.178], [0.18, 0, s * 0.13]), part(ringG(0.037, 0.005), SEC, [s * 0.114, 0.066, -0.181], [0.18, 0, s * 0.13])]),
      // reactor housing: a cut diamond, not a disc
      slab([[0, -0.072], [0.05, -0.012], [0.05, 0.03], [0.026, 0.062], [-0.026, 0.062], [-0.05, 0.03], [-0.05, -0.012]], 0.02, SEC, [0, 0.19, 0.138], [-0.06, 0, 0], 0.006), slab([[0, -0.056], [0.038, -0.008], [0.038, 0.026], [0.02, 0.048], [-0.02, 0.048], [-0.038, 0.026], [-0.038, -0.008]], 0.012, DRK, [0, 0.19, 0.157], [-0.06, 0, 0], 0.003),
      part(lat([[0.082, 0.31], [0.07, 0.34], [0.066, 0.4]]), DRK), ...both((s) => [slab([[0, 0], [0.12, -0.03], [0.1, 0.0], [0.03, 0.044], [0.004, 0.044]].map(([x, y]) => [x * s, y]), 0.05, PRI, [s * 0.045, 0.306, 0.0], [-0.35, 0, 0], 0.006), slab([[0, 0], [0.12, -0.03], [0.1, 0.0], [0.03, 0.05], [0, 0.05]].map(([x, y]) => [x * s, y]), 0.045, PRI, [s * 0.03, 0.306, -0.08], [0.3, 0, 0], 0.006)])]);
    this.core = light(chest, new THREE.OctahedronGeometry(0.031, 0), 0, 0.189, 0.172); this.core.scale.set(1, 1.35, 0.5);
    plateLight(chest, ch, [[[[0.055, 0.151], [0.1, 0.1245], [0.165, 0.138], [0.165, 0.134], [0.1, 0.1205], [0.05, 0.146]], { lift: 0.02 }], [[[0.186, 0.15], [0.191, 0.15], [0.196, 0.235], [0.191, 0.24]], { angle: PI, lift: 0.012 }]]);
    this.fins = both((s) => { const f = J('fin' + (s > 0 ? 'L' : 'R'), chest, s * 0.125, 0.235, -0.185, [blade([[0.01, 0.03], [-0.06, 0.05], [-0.19, -0.075], [-0.2, -0.115], [-0.06, -0.045], [0.01, -0.035]], 0.012, PRI), blade([[-0.02, 0.022], [-0.06, 0.03], [-0.15, -0.055], [-0.055, -0.022], [-0.02, -0.014]], 0.02, SEC)]); return f; });
    // ---- helmet: cut planes, black visor, swept crest
    const hd = new Shell([[-0.01, 0.058], [0.03, 0.077], [0.075, 0.09], [0.12, 0.098], [0.165, 0.097], [0.205, 0.08], [0.236, 0.05], [0.25, 0.012]], 1.18, 0.095);
    const head = J('head', chest, 0, 0.335, 0, [part(lat([[0.058, -0.01], [0.077, 0.03], [0.0885, 0.075], [0.096, 0.12], [0.095, 0.165], [0.078, 0.205], [0.049, 0.236], [0.002, 0.25]], 28), VIS, [0, 0, 0], [0, 0, 0], [1, 1, 1.18]),
      ...hd.pair([[0.004, 0.166], [0.052, 0.176], [0.106, 0.192], [0.118, 0.216], [0.09, 0.238], [0.004, 0.238]], PRI, { t: 0.011, edge: 0.022 }), ...hd.pair([[0.108, 0.178], [0.128, 0.128], [0.12, 0.06], [0.16, 0.05], [0.24, 0.08], [0.262, 0.16], [0.23, 0.226], [0.13, 0.232]], PRI, { t: 0.01, edge: 0.022 }),
      ...hd.pair([[0.03, 0.018], [0.07, 0.03], [0.112, 0.062], [0.12, 0.122], [0.098, 0.134], [0.066, 0.1], [0.036, 0.086]], PRI, { t: 0.013, edge: 0.022 }), hd.plate([[-0.026, -0.004], [0.026, -0.004], [0.034, 0.05], [0.022, 0.088], [0, 0.1], [-0.022, 0.088], [-0.034, 0.05]], PRI, { t: 0.017, edge: 0.022 }), hd.plate([[-0.1, 0.05], [0.1, 0.05], [0.125, 0.12], [0.1, 0.215], [-0.1, 0.215], [-0.125, 0.12]], PRI, { angle: PI, t: 0.012, edge: 0.022 }), hd.plate([[-0.03, 0.03], [0.03, 0.03], [0.04, 0.09], [0, 0.13], [-0.04, 0.09]], SEC, { angle: PI, t: 0.02, edge: 0.022 }), ...hd.pair([[0.012, 0.03], [0.022, 0.032], [0.022, 0.06], [0.012, 0.062]], DRK, { t: 0.019, bevel: 0.001 }),
      blade([[0.125, 0.186], [0.1, 0.226], [0.03, 0.264], [-0.07, 0.272], [-0.165, 0.226], [-0.1, 0.236], [0, 0.23], [0.09, 0.19]], 0.022, SEC, [0, 0, 0], [0, 0, 0], 0.004), ...both((s) => [blade([[0.04, 0.098], [0.03, 0.142], [-0.03, 0.168], [-0.155, 0.212], [-0.05, 0.124], [-0.02, 0.09]], 0.014, SEC, [s * 0.112, 0, -0.002], [0, 0, -s * 0.06]), part(cyl(0.022, 0.026, 0.02, 6), DRK, [s * 0.119, 0.122, 0.004], [0, 0, PI / 2])])]);
    this.eyes = plateLight(head, hd, [[[[0.014, 0.132], [0.06, 0.144], [0.086, 0.158], [0.062, 0.156], [0.014, 0.147]], { lift: 0.002, edge: 0.02 }]]);

    const upSh = new Shell([[-0.29, 0.046], [-0.2, 0.058], [-0.12, 0.062], [0, 0.05]]), foSh = new Shell([[-0.285, 0.05], [-0.2, 0.06], [-0.12, 0.067], [-0.05, 0.056], [0.02, 0.046]]), pau = new Shell([[-0.12, 0.114], [-0.05, 0.12], [0.02, 0.112], [0.065, 0.088], [0.1, 0.046], [0.112, 0.01]], 1.08, 0.112);
    const thSh = new Shell([[-0.41, 0.064], [-0.33, 0.076], [-0.2, 0.094], [-0.08, 0.1], [0.02, 0.086]], 1.06), shSh = new Shell([[-0.41, 0.054], [-0.33, 0.056], [-0.2, 0.074], [-0.11, 0.078], [-0.03, 0.06]], 1.12);
    for (const [n, s] of [['L', 1], ['R', -1]]) {
      const o = s * PI / 2, S1 = (sh, pts, tint, q = {}) => sh.plate(pts.map(([x, y]) => [x * s, y]), tint, { ...q, angle: (q.angle ?? 0) * s });
      const up = J('arm' + n, chest, s * 0.246, 0.252, 0, [upSh.under(DRK, 14), part(sph(0.07), DRK),
        pau.plate([[-0.14, -0.06], [-0.07, -0.098], [0.07, -0.098], [0.14, -0.06], [0.13, 0.02], [0.08, 0.086], [-0.08, 0.086], [-0.13, 0.02]], PRI, { angle: o, t: 0.014, bevel: 0.005, edge: 0.03 }), pau.plate([[-0.16, 0.0], [-0.1, -0.03], [0.1, -0.03], [0.16, 0.0], [0.1, 0.08], [0.04, 0.1], [-0.04, 0.1], [-0.1, 0.08]], PRI, { angle: o, t: 0.012, lift: 0.018, bevel: 0.005, edge: 0.03 }), pau.plate([[-0.1, -0.04], [0.1, -0.04], [0.108, -0.028], [0, 0.0], [-0.108, -0.028]], SEC, { angle: o, t: 0.012, lift: 0.024 }), blade([[-0.075, 0], [0.06, 0], [0.03, 0.03], [-0.115, 0.058]], 0.014, SEC, [s * 0.052, 0.094, 0], [0, 0, -s * 0.5]),
        S1(upSh, [[-0.075, -0.12], [0.075, -0.12], [0.07, -0.2], [0.03, -0.255], [-0.03, -0.255], [-0.07, -0.2]], PRI, { angle: PI / 2, t: 0.013 }), S1(upSh, [[-0.045, -0.13], [0.045, -0.13], [0.036, -0.23], [-0.036, -0.23]], SEC, { angle: PI, t: 0.011 }), S1(upSh, [[-0.04, -0.13], [0.04, -0.13], [0.034, -0.22], [-0.034, -0.22]], PRI, { t: 0.011 })]);
      const fore = J('fore' + n, up, 0, -0.3, 0, [part(sph(0.05), DRK), part(cyl(0.027, 0.027, 0.122, 8), SEC, [0, 0, 0], [0, 0, PI / 2]), foSh.under(DRK, 14), blade([[-0.03, 0.035], [-0.062, 0.03], [-0.074, -0.02], [-0.05, -0.05], [-0.03, -0.045]], 0.05, PRI),
        S1(foSh, [[-0.085, -0.06], [0, -0.035], [0.085, -0.06], [0.09, -0.16], [0.06, -0.262], [-0.06, -0.262], [-0.09, -0.16]], PRI, { angle: PI / 2, t: 0.014, bevel: 0.005 }), S1(foSh, [[-0.05, -0.07], [0.05, -0.07], [0.052, -0.18], [0.034, -0.255], [-0.034, -0.255], [-0.052, -0.18]], PRI, { angle: PI, t: 0.012 }), S1(foSh, [[-0.045, -0.07], [0.045, -0.07], [0.04, -0.25], [-0.04, -0.25]], SEC, { t: 0.011 }), S1(foSh, [[-0.04, -0.075], [0.04, -0.075], [0.04, -0.25], [-0.04, -0.25]], PRI, { angle: -PI / 2, t: 0.01 }),
        blade([[0.022, -0.06], [-0.022, -0.05], [-0.055, 0.0], [-0.04, -0.12], [-0.02, -0.225], [0.016, -0.225]], 0.018, SEC, [s * 0.09, -0.01, 0], [0, 0, 0]), part(new THREE.TorusGeometry(0.058, 0.008, 6, 12).rotateX(PI / 2), SEC, [0, -0.272, 0])]);
      { const g = buildParts([S1(foSh, [[0.062, -0.09], [0.067, -0.09], [0.06, -0.215], [0.055, -0.215]], 0, { angle: PI / 2, t: 0.004, lift: 0.014, bevel: 0.0008 }), S1(foSh, [[-0.067, -0.09], [-0.062, -0.09], [-0.055, -0.215], [-0.06, -0.215]], 0, { angle: PI / 2, t: 0.004, lift: 0.014, bevel: 0.0008 })], [0xffffff]); fore.add(new THREE.Mesh(g, this.glow)); }
      const hand = J('hand' + n, fore, 0, -0.29, 0, [part(rb(0.076, 0.08, 0.036, 0.012), DRK, [0, -0.034, -0.002]), slab([[-0.036, 0.0], [0.036, 0.0], [0.04, -0.05], [0.024, -0.076], [-0.024, -0.076], [-0.04, -0.05]], 0.01, PRI, [0, 0.002, -0.026], [0, 0, 0]),
        part(rb(0.02, 0.058, 0.023, 0.006), DRK, [-s * 0.048, -0.048, 0.014], [-0.2, 0, -s * 0.55]), part(new THREE.TorusGeometry(0.027, 0.005, 5, 12), SEC, [0, -0.034, 0.017])]);
      const row4 = (f) => [0, 1, 2, 3].flatMap((i) => f((i - 1.5) * 0.0205)), fing = J('fing' + n, hand, 0, -0.072, 0.001, row4((x) => [part(rb(0.0165, 0.045, 0.021, 0.005), DRK, [x, -0.022, 0]), slab([[-0.008, -0.019], [0.008, -0.019], [0.008, 0.019], [-0.008, 0.019]], 0.004, PRI, [x, -0.02, -0.015], [0, 0, 0], 0.0015)]));
      J('tip' + n, fing, 0, -0.043, 0, row4((x) => [part(rb(0.0155, 0.04, 0.02, 0.005), DRK, [x, -0.016, 0]), slab([[-0.007, -0.013], [0.007, -0.013], [0.006, 0.011], [-0.006, 0.011]], 0.003, SEC, [x, -0.014, -0.0125], [0, 0, 0], 0.001)]));
      const palm = light(hand, cyl(0.022, 0.022, 0.01, 12), 0, -0.034, 0.018, PI / 2); this['palm' + n] = palm;
      const th = J('thigh' + n, legs, s * 0.098, -0.01, 0, [part(sph(0.08), DRK), thSh.under(DRK, 18),
        S1(thSh, [[-0.075, -0.05], [0.07, -0.035], [0.1, -0.11], [0.085, -0.25], [0.045, -0.35], [-0.04, -0.35], [-0.085, -0.22], [-0.095, -0.11]], PRI, { angle: 0.12, t: 0.014, bevel: 0.005 }), S1(thSh, [[-0.032, -0.1], [0.036, -0.09], [0.042, -0.2], [0.012, -0.3], [-0.03, -0.24]], SEC, { angle: 0.15, t: 0.012, lift: 0.012 }), S1(thSh, [[-0.05, -0.07], [0.055, -0.07], [0.06, -0.2], [0.03, -0.34], [-0.03, -0.34], [-0.055, -0.2]], PRI, { angle: 1.62, t: 0.013 }), S1(thSh, [[-0.022, -0.12], [0.022, -0.12], [0.022, -0.27], [0, -0.3], [-0.022, -0.27]], SEC, { angle: 1.62, t: 0.012, lift: 0.011 }),
        S1(thSh, [[-0.09, -0.08], [0.09, -0.08], [0.09, -0.21], [0.05, -0.33], [-0.05, -0.33], [-0.09, -0.21]], PRI, { angle: PI, t: 0.013, bevel: 0.005 }), S1(thSh, [[-0.04, -0.13], [0.04, -0.13], [0.03, -0.25], [0, -0.28], [-0.03, -0.25]], DRK, { angle: PI, t: 0.012, lift: 0.01 }), part(new THREE.TorusGeometry(0.07, 0.008, 6, 14).rotateX(PI / 2), SEC, [0, -0.385, 0], [0, 0, 0], [1, 1, 1.06])]);
      const sh = J('shin' + n, th, 0, -L1, 0, [part(sph(0.058), DRK), part(cyl(0.032, 0.032, 0.138, 8), SEC, [0, 0, 0], [0, 0, PI / 2]), shSh.under(DRK, 18), blade([[0.03, 0.066], [0.07, 0.05], [0.094, 0.0], [0.078, -0.05], [0.04, -0.06]], 0.078, PRI, [0, 0, 0], [0, 0, 0], 0.012), blade([[0.05, 0.04], [0.09, 0.022], [0.104, -0.002], [0.09, -0.03], [0.05, -0.03]], 0.03, SEC),
        S1(shSh, [[-0.07, -0.075], [0, -0.05], [0.07, -0.075], [0.08, -0.17], [0.05, -0.29], [0.04, -0.37], [-0.04, -0.37], [-0.05, -0.29], [-0.08, -0.17]], PRI, { t: 0.014, bevel: 0.005 }), blade([[0.075, -0.09], [0.112, -0.1], [0.108, -0.18], [0.078, -0.33], [0.06, -0.33]], 0.018, SEC), S1(shSh, [[-0.045, -0.08], [0.045, -0.08], [0.05, -0.18], [0.032, -0.33], [-0.032, -0.33], [-0.05, -0.18]], SEC, { angle: 1.65, t: 0.012 }), S1(shSh, [[-0.045, -0.1], [0.045, -0.1], [0.05, -0.18], [0.032, -0.33], [-0.032, -0.33], [-0.05, -0.18]], PRI, { angle: -1.65, t: 0.011 }),
        S1(shSh, [[-0.07, -0.06], [0.07, -0.06], [0.082, -0.15], [0.05, -0.25], [-0.05, -0.25], [-0.082, -0.15]], PRI, { angle: PI, t: 0.016, bevel: 0.006 }), S1(shSh, [[-0.03, -0.265], [0.03, -0.265], [0.034, -0.35], [-0.034, -0.35]], DRK, { angle: PI, t: 0.016 }), ...both((k) => [blade([[-0.05, -0.1], [-0.105, -0.085], [-0.145, -0.03], [-0.13, -0.13], [-0.08, -0.215], [-0.05, -0.215]], 0.012, SEC, [k * 0.052, 0, 0], [0, -k * 0.25, 0])]), part(new THREE.TorusGeometry(0.06, 0.01, 6, 14).rotateX(PI / 2), SEC, [0, -0.39, 0], [0, 0, 0], [1, 1, 1.12])]);
      { const g = buildParts([shSh.plate([[-0.004, -0.09], [0.004, -0.09], [0.004, -0.225], [-0.004, -0.225]], 0, { angle: PI, t: 0.004, lift: 0.016, bevel: 0.0008 }), ...shSh.pair([[-0.0025, -0.12], [0.0025, -0.12], [0.0025, -0.28], [-0.0025, -0.28]], 0, { angle: 0.95, t: 0.004, lift: 0.004, bevel: 0.0008 })], [0xffffff]); sh.add(new THREE.Mesh(g, this.glow)); }
      J('foot' + n, sh, 0, -L2, 0, [part(sph(0.056), DRK, [0, 0.012, 0]), blade([[-0.085, 0.03], [-0.03, 0.052], [0.045, 0.045], [0.12, 0.012], [0.196, -0.012], [0.212, -0.036], [-0.09, -0.036], [-0.1, -0.005]], 0.1, PRI, [0, 0, 0], [0, 0, 0], 0.012), blade([[-0.1, -0.03], [0.222, -0.03], [0.21, -0.06], [0.05, -0.06], [0.03, -0.048], [-0.02, -0.048], [-0.03, -0.06], [-0.09, -0.06]], 0.108, DRK), blade([[0.055, 0.052], [0.13, 0.024], [0.18, 0.004], [0.13, 0.0], [0.05, 0.02]], 0.05, SEC), blade([[-0.06, 0.06], [-0.13, 0.05], [-0.115, 0.0], [-0.07, -0.01]], 0.03, SEC)]);
      const flame = (p, y, w, len, kind, x = 0, z = 0, rx = 0) => { const g = new THREE.ConeGeometry(0.05, 1, 14, 6, true); g.rotateX(PI); g.translate(0, -0.5, 0); const m = new THREE.Mesh(g, flameMat()); m.position.set(x, y, z); m.rotation.x = rx; m.userData = { w, len, kind }; m.visible = false; m.frustumCulled = false; p.add(m); this.flames.push(m); };
      flame(sh, -L2 - 0.05, 1.5, 1.5, 'foot'); flame(hand, -0.034, 1, 0.8, n, 0, 0.02, -PI / 2); flame(chest, 0.05, 0.95, 0.9, 'back', s * 0.115, -0.183, 0.3);
    }
    this.q = {}; this.b = {}; // pose targets, and the smoothed pose before motion is layered on top
    for (const k of Object.keys(this.joints)) { this.q[k] = new THREE.Quaternion(); this.b[k] = new THREE.Quaternion(); }
    this.setSkin(skin);
  }
  /** Inside the helmet only the arms stay in view. */
  setInside(on) { if (this.inside === on) return; this.inside = on; for (const [n, g] of Object.entries(this.joints)) if (!/^(arm|fore|hand|fing|tip)/.test(n)) for (const c of g.children) if (c.isMesh && !this.flames.includes(c)) c.visible = !on; }
  setDetail(on) { this.mat.clearcoat = on ? 1 : 0; this.mat.roughness = on ? 0.36 : 0.28; this.mat.needsUpdate = true; }
  setSkin(id) {
    const p = SKINS[id].c; this.geos.forEach((g) => recolor(g, palette(id))); this.glowC = new THREE.Color(p[3]); this.glow.color.copy(this.glowC).multiplyScalar(3);
    this.flames.forEach((f) => f.material.uniforms.c.value.set(p[3])); this.glowHex = p[3];
  }
  pose(name, x = 0, y = 0, z = 0) { this.q[name].setFromEuler(e1.set(x, y, z, 'XYZ')); }
  /** One arm. x: swing (minus is forward), out: away from the body, bend: elbow, tw: palm in (0.5) to palm back (1), ext: wrist bent back, grip: 0 open, 1 fist. */
  arm(n, { x = 0, out = 0.15, y = 0, bend = 0.2, tw = 0.45, ext = 0, grip = 0.35 }) {
    const k = n === 'L' ? 1 : -1; this.pose('arm' + n, x, -k * y, k * out); this.pose('fore' + n, -bend, -k * tw * 0.95); this.q['hand' + n].setFromEuler(e1.set(ext, -k * tw * 2.19, 0, 'YXZ')); this.pose('fing' + n, -grip * 1.45, 0, 0); this.pose('tip' + n, -0.12 - grip * 1.6);
  }
  /** Extra rotation on top of the current pose. */
  add(name, x, y = 0, z = 0) { this.joints[name].quaternion.multiply(q1.setFromEuler(e1.set(x, y, z, 'XYZ'))); }
  legIK(n, f, h, toe = 0, side = 0, turn = 0) { // place the ankle at (f forward, h below the hip); side: leg angle outward
    const d = clamp(Math.hypot(f, h), 0.2, L1 + L2 - 0.002), a = Math.atan2(f, h);
    const bend = Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1));
    const c = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    this.pose('thigh' + n, -(a + c), turn, side); this.pose('shin' + n, bend); this.pose('foot' + n, a + c - bend + toe, 0, -side);
  }
  /** Ground height under a foot, at the heel and the toe, relative to the soles. */
  feel(n, s) { const p = this.joints['foot' + n].getWorldPosition(v1), fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), y = s.sole, g = (d) => s.ground(p.x + fx * d, p.z + fz * d, y) - y; return { heel: g(-0.08), toe: g(0.14) }; }
  /**
   * s: {mode, speed, moveAngle, thrust, aim (world dir), aimL, aimR, landT, landHard, launchT, strikeT, vy, beam, bank, v, yaw, lookYaw, lookPitch,
   * alt, hurt (0..1 hull lost), power, sole, ground(x, z, y), show}
   */
  update(dt, s) {
    this.t += dt; const t = this.t, M = this.motion, P = (...a) => this.pose(...a), J = this.joints, A = this.arm.bind(this), aiming = s.aimL > 0.05 || s.aimR > 0.05 || s.beam;
    M.sense(dt, s.v, s.yaw); const low = smooth((s.hurt - 0.6) / 0.25), breath = Math.sin(t * (1.7 + low * 1.9)) * (0.014 + low * 0.03);
    let bob = 0, shift = 0, rate = 16, legYaw = 0, w = 1, look = 0.8, still = false;
    const open = s.mode === 'boost' ? 1 : s.mode === 'hover' ? 0.62 : 0.12, fast = clamp(s.v.length() / 60); P('finL', 0.25 - open * 0.5, open * 0.95, open * 0.3); P('finR', 0.25 - open * 0.5, -open * 0.95, -open * 0.3);
    // a landing is held for a moment when nothing pushes on, and shaken off at once when running
    if (s.landT > this.lastLand) { this.landK = s.landHard; this.land = 0.35 + 0.65 * s.landHard; } this.lastLand = s.landT; this.land = Math.max(0, this.land - dt * (s.speed > 2 || s.mode !== 'ground' ? 3 : 1));
    if (s.mode === 'ground') {
      const v = s.speed; still = v <= 0.4; const G = M.planted(dt, s.yaw, still && !this.land); if (dt > 0) M.ground(dt, this.feel('L', s), this.feel('R', s)); const H = HIP - 0.06;
      if (!still) {
        // Stance length = ground speed x stance time, so planted feet do not slide.
        const run = clamp((v - 2) / 10), duty = lerp(0.6, 0.3, run), stride = lerp(0.42, 1.08, clamp(v / 9)), cycle = stride / (v * duty);
        let ang = s.moveAngle, dir = 1; if (Math.abs(ang) > Math.PI / 2 + 0.1) { ang -= Math.sign(ang) * Math.PI; dir = -1; }
        legYaw = ang; const prev = this.phase; this.phase = (this.phase + dt / cycle) % 1; M.resting(dt, false);
        if (Math.floor(prev * 2) !== Math.floor(this.phase * 2)) this.onStep?.(run);
        const crouch = lerp(0.03, 0.09, run), th = this.phase * Math.PI * 2; bob = -crouch + Math.abs(Math.sin(th)) * 0.05 * lerp(0.35, 1, run) + M.drop - M.sink.x * 0.35; shift = Math.sin(th - 0.4) * lerp(0.03, 0.012, run);
        for (const [n, o, off, pit] of [['L', 0, M.offL, M.pitL], ['R', 0.5, M.offR, M.pitR]]) {
          const p = (this.phase + o) % 1; let f, lift = 0, toe = 0;
          if (p < duty) { const k = p / duty; f = lerp(stride / 2, -stride / 2, k); toe = k > 0.7 ? (k - 0.7) * 1.5 : k < 0.18 ? (k - 0.18) * 1.6 * dir : 0; }
          else { const k = (p - duty) / (1 - duty); f = lerp(-stride / 2, stride / 2, smooth(k)); lift = Math.sin(k * Math.PI) * lerp(0.12, 0.38, run); toe = Math.sin(k * Math.PI) * 0.6 * (1 - k); }
          this.legIK(n, f * dir, H + bob - lift - off, toe + pit, -shift / 0.89);
        }
        const sw = Math.sin(th + 0.6) * dir, amp = lerp(0.38, 0.95, run), bend = lerp(0.4, 1.5, run), g = lerp(0.4, 0.95, run);
        A('L', { x: sw * amp, out: 0.15, y: -0.12 * run * -sw, bend: bend + sw * 0.18, tw: 0.42, grip: g }); A('R', { x: -sw * amp, out: 0.15, y: 0.12 * run * -sw, bend: bend - sw * 0.18, tw: 0.42, grip: g });
        P('torso', lerp(0.04, 0.34, run) * dir + low * 0.15, -sw * lerp(0.05, 0.12, run), Math.sin(th - 0.4) * 0.04); P('chest', 0.02 + breath, -sw * lerp(0.06, 0.14, run)); P('head', -lerp(0, 0.28, run) * dir, sw * lerp(0.09, 0.2, run)); rate = 30; look = 0.55;
      } else {
        const a = M.resting(dt, !aiming && !this.land), sw = M.sway.x, c = aiming ? 0.05 : 0, k = a?.k ?? 0, is = (n) => (a?.name === n ? k : 0), p = (a?.p ?? 0) * 6.283, S = a?.s ?? 1; legYaw = G.yaw;
        shift = sw * 0.035; bob = -0.03 - c + breath * 0.25 + M.drop - M.sink.x * 0.35;
        this.legIK('L', 0.1, H + bob - G.L - M.offL, M.pitL, 0.09 - shift / 0.89, 0.2); this.legIK('R', -0.1, H + bob - G.R - M.offR, M.pitR, -0.09 - shift / 0.89, -0.24);
        const palm = is('palm'), fist = is('fists'), sh = is('shoulders'), flex = 0.5 - 0.5 * Math.cos(p * 3);
        A('L', { x: lerp(0.05, -0.5, low) + breath * 1.4 - 0.1 * fist + Math.sin(p) * 0.25 * sh, out: 0.19 + 0.16 * fist + breath + Math.max(0, -sw) * 0.03, y: 0.5 * low, bend: lerp(0.34, 1.75, low) + 0.4 * fist, tw: 0.42, ext: 0.06, grip: lerp(0.42, 0.95, Math.max(fist * flex, low)) });
        A('R', { x: 0.09 + breath * 1.4 - 0.75 * palm - 0.1 * fist + Math.sin(p) * 0.25 * sh, out: 0.19 + 0.16 * fist + breath + Math.max(0, sw) * 0.03 - 0.05 * palm, y: 0.35 * palm, bend: 0.3 + 1.3 * palm + 0.4 * fist, tw: lerp(0.42, 0.04, palm), ext: 0.06 - 0.25 * palm, grip: lerp(lerp(0.42, 0.95, fist * flex), flex, palm) });
        P('torso', 0.02 + breath * 0.6 + low * 0.24 - 0.05 * fist, Math.sin(p) * S * 0.1 * is('look'), sw * 0.045); P('chest', breath - 0.09 * (sh + fist + is('sky')) + low * 0.08, Math.sin(p) * S * 0.2 * is('look') - 0.12 * palm, -sw * 0.05);
        P('head', -0.02 + low * 0.18 + 0.42 * palm - 0.5 * is('sky') + Math.sin(p) * 0.12 * is('neck'), Math.sin(t * 0.45) * 0.06 + Math.sin(p) * S * (0.85 * is('look') + 0.4 * is('sky')) - 0.32 * palm, Math.sin(p) * S * 0.34 * is('neck') + sw * 0.03); rate = a ? 7 : 11; look = 0.8 * (1 - k);
      }
      if (this.land > 0) { // one knee and one fist to the ground after a hard drop, then rise
        const k = smooth(this.land / 0.42) * this.landK, drop = 0.5 * k; bob -= drop;
        this.legIK('L', lerp(0.1, 0.24, k), H + bob - M.offL, M.pitL, 0.09, 0.15); this.legIK('R', lerp(-0.1, -0.36, k), H + bob - M.offR, 0.85 * k + M.pitR, -0.12, -0.1);
        P('torso', 0.8 * k, -0.25 * k); P('chest', 0.18 * k, -0.2 * k); A('R', { x: -0.95 * k, out: 0.12, bend: 0.12, tw: 0.5, grip: 1 }); A('L', { x: 0.85 * k, out: 0.25 + 0.5 * k, bend: 0.35, tw: 0.8, ext: 0.4 * k, grip: 0.3 }); P('head', -0.6 * k, 0.2 * k); rate = 26; look = 0; w = 0.4;
      }
    } else if (s.mode === 'boost') {
      M.resting(dt, false); M.planted(dt, s.yaw, false); const q = Math.sin(t * 41) * 0.01 * fast + Math.sin(t * 9) * 0.015, B = s.bank;
      A('L', { x: 0.2 + q, out: 0.2 + Math.max(0, B) * 0.34 - q, bend: 0.12, tw: 0.95, ext: 1.4, grip: 0.12 }); A('R', { x: 0.2 - q, out: 0.2 + Math.max(0, -B) * 0.34 + q, bend: 0.12, tw: 0.95, ext: 1.4, grip: 0.12 });
      P('thighL', 0.05 + q - B * 0.1, 0, 0.035); P('thighR', 0.09 - q + B * 0.1, 0, -0.035); P('shinL', 0.06 + Math.max(0, B) * 0.35); P('shinR', 0.12 + Math.max(0, -B) * 0.35); P('footL', 0.9); P('footR', 0.9);
      P('torso', -0.08, 0, -B * 0.1); P('chest', -0.1, B * 0.2, -B * 0.08); P('head', -0.95, 0, B * 0.25); rate = 9; w = 0.3; look = 0.35;
    } else { // hover, jump, fall
      M.resting(dt, false); M.planted(dt, s.yaw, false); const air = s.mode === 'air', q = Math.sin(t * 2.3) * 0.05, q2 = Math.sin(t * 1.7 + 1) * 0.05, fall = air ? clamp(-s.vy / 25) : 0, up = air && s.vy > 0 ? 1 : 0, brk = air ? 0 : smooth((-M.a.f - 14) / 34), kick = smooth(s.launchT / 0.35), reach = fall * smooth(1 - s.alt / Math.max(4, -s.vy * 0.35)), wind = Math.sin(t * 7) * 0.12 * fall;
      const arm = (n, o, wv) => A(n, { x: 0.12 - fall * 0.5 - brk * 1.05 + kick * 0.1 + wv, out: 0.4 + o + fall * 0.65 - kick * 0.2 - brk * 0.1, bend: 0.3 + fall * 0.35 - kick * 0.25 + up * 0.3, tw: lerp(0.9, 0.5, fall), ext: air ? lerp(0.1, 0.5, fall) : 0.95 + kick * 0.2, grip: air ? 0.5 - fall * 0.35 : 0.12 }); arm('L', q, wind); arm('R', q2, -wind);
      P('thighL', -0.12 - q - up * 0.75 - brk * 0.65 + kick * 0.12 - reach * 0.2, 0, 0.07); P('thighR', 0.06 + q2 - fall * 0.35 - brk * 0.4 + kick * 0.02, 0, -0.07); P('shinL', 0.3 + up * 0.8 - kick * 0.25 + brk * 0.15 - reach * 0.1); P('shinR', 0.26 + fall * 0.5 - kick * 0.2 + brk * 0.3 - reach * 0.4); P('footL', 0.5 + kick * 0.45 - brk * 0.7 - reach * 0.6); P('footR', 0.5 + kick * 0.45 - brk * 0.7 - reach * 0.6);
      P('torso', 0.05 - kick * 0.12 + brk * 0.18 + fall * 0.12 + low * 0.12, 0, q2 * 0.4); P('chest', q * 0.4 + breath - kick * 0.08, 0, -q2 * 0.3); P('head', -0.05 - kick * 0.25); rate = kick > 0 ? 18 : 10; w = 0.55; look = 0.7;
    }
    if (s.evade) { P('shinL', 0.9); P('shinR', 0.7); P('thighL', -0.6); P('thighR', -0.25); rate = 26; }
    if (s.beam) { P('chest', -0.16); for (const n of ['L', 'R']) A(n, { x: 0.5, out: 0.75, bend: 0.6, tw: 0.4, grip: 1 }); }
    if (s.strikeT > 0) { const k = Math.sin(smooth(1 - s.strikeT) * Math.PI); P('torso', 0.2, 0.75 * k); P('chest', 0.05, 0.4 * k); A('L', { x: 0.8, out: 0.4, bend: 1.6, grip: 1 }); s.aimR = 1; }

    const k = ease(rate, dt);
    for (const n of Object.keys(J)) if (n !== 'legs') { this.b[n].slerp(this.q[n], k); J[n].quaternion.copy(this.b[n]); }
    J.legs.rotation.y += (legYaw - J.legs.rotation.y) * ease(still ? 40 : 14, dt);
    this.body.position.y += (bob - this.body.position.y) * ease(28, dt); this.body.position.x += (shift - this.body.position.x) * ease(20, dt);
    // weight and follow-through, layered over whatever the pose is
    M.look(dt, s.lookYaw, s.lookPitch, look); const { lean, tilt, twist, lead, jerkP, jerkR, jerkY } = M, hy = M.lookY.x, hp = M.lookP.x;
    this.add('torso', lean.x * 0.75 * w + jerkP.x * 0.6, -twist.x * 0.55 * w + jerkY.x * 0.5, -tilt.x * w + jerkR.x * 0.6); this.add('chest', lean.x * 0.3 * w + jerkP.x * 0.5 - hp * 0.18, -twist.x * 0.35 * w + jerkY.x * 0.3 + hy * 0.25, -tilt.x * 0.35 * w + jerkR.x * 0.4);
    this.add('head', -lean.x * 0.6 * w + jerkP.x * 0.8 - hp * 0.75, lead.x * w - jerkY.x * 0.6 + hy * 0.72, tilt.x * 0.7 * w - jerkR.x * 0.5);
    this.add('armL', M.armL.x * w + jerkP.x * 0.5, 0, M.outL.x * w + jerkR.x * 0.4); this.add('armR', M.armR.x * w + jerkP.x * 0.5, 0, -M.outR.x * w + jerkR.x * 0.4); this.add('foreL', -Math.abs(M.armL.x) * 0.4 * w); this.add('foreR', -Math.abs(M.armR.x) * 0.4 * w);
    { const f = Math.sin(t * 47) * 0.05 * fast; this.add('finL', M.finA.x + f, 0, M.outL.x * 0.4); this.add('finR', M.finB.x - f, 0, -M.outR.x * 0.4); }
    // Aiming arms: rotate the straight arm onto the exact aim direction, palm open, fingers back.
    for (const [n, w] of [['L', s.aimL], ['R', s.aimR]]) if (w > 0.01) {
      const sd = n === 'L' ? 1 : -1, fist = s.strikeT > 0 && n === 'R'; this.root.updateWorldMatrix(true, true);
      v1.copy(s.aim).applyQuaternion(J.chest.getWorldQuaternion(q1).invert()).normalize();
      J['arm' + n].quaternion.slerp(q1.setFromUnitVectors(DOWN, v1), w); J['fore' + n].quaternion.slerp(q1.setFromEuler(e1.set(0, -sd * 0.95, 0, 'XYZ')), w); J['hand' + n].quaternion.slerp(q1.setFromEuler(e1.set(fist ? 0 : 1.3, -sd * 2.19, 0, 'YXZ')), w); const g = fist ? 1 : 0.02; J['fing' + n].quaternion.slerp(q1.setFromEuler(e1.set(-g * 1.45, 0, 0, 'XYZ')), w); J['tip' + n].quaternion.slerp(q1.setFromEuler(e1.set(-0.1 - g * 1.6, 0, 0, 'XYZ')), w);
    }
    // the suit shows how much it has taken: soot and embers, and lights that fail near the end
    this.dmg.value += (clamp(s.hurt * 1.15) - this.dmg.value) * ease(3, dt); const fail = low > 0.1 && Math.sin(t * 31) * Math.sin(t * 7.3) > 0.62 ? 0.25 : 1; this.glow.color.copy(this.glowC).multiplyScalar(3 * fail * (1 + 0.8 * s.power) * (1 + 0.05 * Math.sin(t * 3)));
    this.flames.forEach((f) => {
      const kd = f.userData.kind, aim = kd === 'L' ? s.aimL : s.aimR, th = kd === 'L' || kd === 'R' ? s.thrust * (1 - aim) * 0.85 : kd === 'back' ? Math.max(0, s.thrust - 0.35) * 1.4 : s.thrust, u = f.material.uniforms;
      u.k.value += (th - u.k.value) * ease(18, dt); u.time.value = t; f.visible = u.k.value > 0.03 && !(this.inside && kd.length > 1);
      const len = f.userData.len * (0.35 + u.k.value) * (0.92 + Math.random() * 0.16); f.scale.set(f.userData.w * (0.7 + u.k.value * 0.5), len, f.userData.w * (0.7 + u.k.value * 0.5));
    });
    { const k = 1 + (s.beam ? 0.35 : 0) + Math.sin(t * 3) * 0.03; this.core.scale.set(k, 1.35 * k, 0.5 * k); }
  }
}
