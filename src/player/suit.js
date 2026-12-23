import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SKINS } from '../config.js';
import { Shell, blade, slab } from './plates.js';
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
function armour() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.62, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.55 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float tint; varying vec3 vL,vLn; varying float vTi;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vLn=normal; vTi=tint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vLn; varying float vTi; float gSeam,gWear; float hh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4758.5); }
      float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
      // engraved lines: irregular rectangles, so neighbouring plates never match
      float lines(vec2 p){ p*=vec2(17.,13.); float row=floor(p.y); p.x+=h2(vec2(row,3.))*2.; vec2 c=floor(p),f=fract(p),w=fwidth(p); float fade=clamp(1.-max(w.x,w.y)*3.5,0.,1.); vec2 e=min(f,1.-f); float a=(1.-smoothstep(.012,.012+w.x*1.2,e.x))*step(.45,h2(c+floor(f.x+.5)*vec2(1.,0.))), b=(1.-smoothstep(.012,.012+w.y*1.2,e.y))*step(.35,h2(vec2(floor(c.x*.5),row+floor(f.y+.5))+7.));
        vec2 q=f-vec2(.14); float bolt=(1.-smoothstep(.035,.035+max(w.x,w.y),length(q)))*step(.72,h2(c+19.)); return max(max(a,b),bolt)*fade; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an=abs(vLn); vec2 pu=an.x>an.y&&an.x>an.z?vL.zy:(an.y>an.z?vL.xz:vL.xy); float hard=step(vTi,1.5); gSeam=lines(pu+vTi*.37)*hard; float grime=ns(vL*26.)*.6+ns(vL*90.)*.4; gWear=smoothstep(.74,.8,ns(vL*46.+3.))*smoothstep(.5,.75,ns(vL*11.))*hard;
      float mesh=hard>.5?1.:.72+.28*smoothstep(.15,.4,abs(fract(pu.y*95.)-.5))*smoothstep(.05,.3,abs(fract(pu.x*60.)-.5)); diffuseColor.rgb*=(.88+.22*grime)*(1.-.78*gSeam)*mesh; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.42,.44),gWear*.55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(ns(vL*vec3(20.,170.,20.))-.5)*.2+gSeam*.4+(1.-hard)*.3,.05,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,.95,gWear)*mix(.35,1.,hard);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>');
  };
  m.customProgramCacheKey = () => 'armour2'; return m;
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
    this.mat = armour();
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
        ...[0, 1, 2, 3].flatMap((i) => [part(rb(0.0165, 0.045, 0.021, 0.005), DRK, [(i - 1.5) * 0.0205, -0.094, 0.002], [-0.25, 0, 0]), slab([[-0.008, -0.019], [0.008, -0.019], [0.008, 0.019], [-0.008, 0.019]], 0.004, PRI, [(i - 1.5) * 0.0205, -0.092, -0.013], [-0.25, 0, 0], 0.0015), part(rb(0.0155, 0.038, 0.02, 0.005), DRK, [(i - 1.5) * 0.0205, -0.129, 0.015], [-0.65, 0, 0])]), part(rb(0.02, 0.058, 0.023, 0.006), DRK, [-s * 0.048, -0.048, 0.014], [-0.2, 0, -s * 0.55]), part(new THREE.TorusGeometry(0.027, 0.005, 5, 12), SEC, [0, -0.034, 0.017])]);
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
      flame(sh, -L2 - 0.05, 1.5, 1.5, 'foot'); flame(hand, -0.05, 1, 0.8, n); flame(chest, 0.05, 0.95, 0.9, 'back', s * 0.115, -0.183, 0.3);
    }
    this.q = {}; // pose targets
    for (const k of Object.keys(this.joints)) this.q[k] = new THREE.Quaternion();
    this.setSkin(skin);
  }
  setDetail(on) { this.mat.clearcoat = on ? 1 : 0; this.mat.roughness = on ? 0.36 : 0.28; this.mat.needsUpdate = true; }
  setSkin(id) {
    const p = SKINS[id].c; this.geos.forEach((g) => recolor(g, palette(id))); this.glow.color.set(p[3]).multiplyScalar(3);
    this.flames.forEach((f) => f.material.uniforms.c.value.set(p[3])); this.glowHex = p[3];
  }
  pose(name, x = 0, y = 0, z = 0) { this.q[name].setFromEuler(e1.set(x, y, z)); }
  legIK(n, f, h, toe) { // place the ankle at (f forward, h below the hip)
    const d = clamp(Math.hypot(f, h), 0.2, L1 + L2 - 0.002), a = Math.atan2(f, h);
    const bend = Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1));
    const c = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    this.pose('thigh' + n, -(a + c)); this.pose('shin' + n, bend); this.pose('foot' + n, a + c - bend + toe);
  }
  /** s: {mode, speed, moveAngle, thrust, aim (local dir), aimL, aimR, landT, strikeT, vy, beam, bank} */
  update(dt, s) {
    this.t += dt; const t = this.t, P = (...a) => this.pose(...a);
    let bob = 0, rate = 16, hipYaw = 0; const open = s.mode === 'boost' ? 1 : s.mode === 'hover' ? 0.62 : 0.12; P('finL', 0.25 - open * 0.5, open * 0.95, open * 0.3); P('finR', 0.25 - open * 0.5, -open * 0.95, -open * 0.3);
    if (s.mode === 'ground') {
      const v = s.speed;
      if (v > 0.4) {
        // Stance length = ground speed x stance time, so planted feet do not slide.
        const run = clamp((v - 2) / 10), duty = lerp(0.6, 0.3, run), stride = lerp(0.42, 1.08, clamp(v / 9)), cycle = stride / (v * duty);
        let ang = s.moveAngle, dir = 1; if (Math.abs(ang) > Math.PI / 2 + 0.1) { ang -= Math.sign(ang) * Math.PI; dir = -1; }
        hipYaw = ang; const prev = this.phase; this.phase = (this.phase + dt / cycle) % 1;
        if (Math.floor(prev * 2) !== Math.floor(this.phase * 2)) this.onStep?.(run);
        const crouch = lerp(0.03, 0.09, run); bob = -crouch + Math.abs(Math.sin(this.phase * Math.PI * 2)) * 0.05 * run;
        for (const [n, o] of [['L', 0], ['R', 0.5]]) {
          const p = (this.phase + o) % 1; let f, lift = 0, toe = 0;
          if (p < duty) { const k = p / duty; f = lerp(stride / 2, -stride / 2, k); toe = k > 0.7 ? (k - 0.7) * 1.5 : 0; }
          else { const k = (p - duty) / (1 - duty); f = lerp(-stride / 2, stride / 2, smooth(k)); lift = Math.sin(k * Math.PI) * lerp(0.12, 0.38, run); toe = Math.sin(k * Math.PI) * 0.6 * (1 - k); }
          this.legIK(n, f * dir, HIP - 0.06 + bob - lift, toe);
        }
        const sw = Math.sin(this.phase * Math.PI * 2 + 0.6) * dir, amp = lerp(0.35, 0.95, run);
        P('armL', sw * amp, 0, 0.16); P('armR', -sw * amp, 0, -0.16); P('foreL', -lerp(0.35, 1.45, run)); P('foreR', -lerp(0.35, 1.45, run));
        P('torso', lerp(0.03, 0.26, run) * dir, -sw * 0.1 * run); P('chest', 0.02, -sw * 0.1); P('head', -lerp(0, 0.2, run) * dir, sw * 0.1 * run); rate = 30;
      } else {
        const b = Math.sin(t * 1.7) * 0.012; bob = -0.022 + b * 0.3;
        this.legIK('L', 0.09, HIP - 0.06 + bob, 0); this.legIK('R', -0.09, HIP - 0.06 + bob, 0);
        P('armL', 0.04 + b, 0, 0.17); P('armR', 0.04 + b, 0, -0.17); P('foreL', -0.28); P('foreR', -0.28); P('torso', 0.015 + b); P('chest', b); P('head', -0.02, Math.sin(t * 0.45) * 0.12);
      }
      if (s.landT > 0) { // landing crouch, deeper after a hard drop
        const k = smooth(s.landT / 0.45) * s.landHard; bob -= 0.42 * k;
        this.legIK('L', 0.2, HIP - 0.06 + bob, 0); this.legIK('R', -0.26, HIP - 0.06 + bob, 0.7 * k);
        P('torso', 0.75 * k); P('armR', -0.5 * k, 0, -0.35); P('armL', 0.9 * k, 0, 0.7 * k); P('head', -0.45 * k); rate = 34;
      }
    } else if (s.mode === 'boost') {
      const w = Math.sin(t * 9) * 0.02;
      P('armL', 0.16, 0, 0.2 + w); P('armR', 0.16, 0, -0.2 - w); P('foreL', -0.1); P('foreR', -0.1); P('handL'); P('handR');
      P('thighL', 0.05 + w, 0, 0.03); P('thighR', 0.09 - w, 0, -0.03); P('shinL', 0.06); P('shinR', 0.12); P('footL', 0.9); P('footR', 0.9);
      P('torso', -0.08); P('chest', -0.1, s.bank * 0.2); P('head', -0.95, 0, s.bank * 0.25); rate = 9;
    } else { // hover, jump, fall
      const w = Math.sin(t * 2.3) * 0.05, fall = s.mode === 'air' ? clamp(-s.vy / 25) : 0, up = s.mode === 'air' && s.vy > 0 ? 1 : 0;
      P('armL', 0.12 - fall * 0.5, 0, 0.42 + w + fall * 0.7); P('armR', 0.12 - fall * 0.5, 0, -0.42 - w - fall * 0.7); P('foreL', -0.25 - fall * 0.4); P('foreR', -0.25 - fall * 0.4);
      P('handL', 0.1); P('handR', 0.1);
      P('thighL', -0.12 - w - up * 0.75, 0, 0.07); P('thighR', 0.06 + w - fall * 0.35, 0, -0.07); P('shinL', 0.3 + up * 0.8); P('shinR', 0.22 + fall * 0.5); P('footL', 0.5); P('footR', 0.5);
      P('torso', 0.05); P('chest', w * 0.4); P('head', -0.05); rate = 10;
    }
    if (s.beam) { P('chest', -0.16); P('armL', 0.5, 0, 0.75); P('armR', 0.5, 0, -0.75); P('foreL', -0.6); P('foreR', -0.6); }
    if (s.strikeT > 0) { const k = Math.sin(smooth(1 - s.strikeT) * Math.PI); P('torso', 0.2, 0.75 * k); P('chest', 0.05, 0.4 * k); P('armL', 0.8, 0, 0.4); P('foreL', -1.6); s.aimR = 1; }

    const J = this.joints, k = ease(rate, dt);
    for (const n of Object.keys(J)) if (n !== 'legs') J[n].quaternion.slerp(this.q[n], k);
    J.legs.rotation.y += (hipYaw - J.legs.rotation.y) * ease(14, dt);
    this.body.position.y += (bob - this.body.position.y) * ease(28, dt);
    // Aiming arms: rotate the straight arm onto the exact aim direction.
    for (const [n, w] of [['L', s.aimL], ['R', s.aimR]]) if (w > 0.01) {
      this.root.updateWorldMatrix(true, true);
      v1.copy(s.aim).applyQuaternion(J.chest.getWorldQuaternion(q1).invert()).normalize();
      J['arm' + n].quaternion.slerp(q1.setFromUnitVectors(DOWN, v1), w); J['fore' + n].quaternion.slerp(q1.identity(), w); J['hand' + n].quaternion.slerp(q1.setFromEuler(e1.set(-1.3, 0, 0)), w * 0.9);
    }
    this.flames.forEach((f) => {
      const kd = f.userData.kind, aim = kd === 'L' ? s.aimL : s.aimR, th = kd === 'L' || kd === 'R' ? s.thrust * (1 - aim) * 0.85 : kd === 'back' ? Math.max(0, s.thrust - 0.35) * 1.4 : s.thrust, u = f.material.uniforms;
      u.k.value += (th - u.k.value) * ease(18, dt); u.time.value = t; f.visible = u.k.value > 0.03;
      const len = f.userData.len * (0.35 + u.k.value) * (0.92 + Math.random() * 0.16); f.scale.set(f.userData.w * (0.7 + u.k.value * 0.5), len, f.userData.w * (0.7 + u.k.value * 0.5));
    });
    { const k = 1 + (s.beam ? 0.35 : 0) + Math.sin(t * 3) * 0.03; this.core.scale.set(k, 1.35 * k, 0.5 * k); }
  }
}
