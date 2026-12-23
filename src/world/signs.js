import * as THREE from 'three';
import { farPatch } from './sunshadow.js';
// Invented businesses, drawn to one canvas. Top half: wide boards. Bottom half: vertical blades.
const NAMES = [['ORBITAL', 'NOODLES', '#ffd166', '#5b1330'], ['HALCYON', 'HOTEL', '#f4f1e6', '#123b4a'], ['VOLTA', 'REPAIRS', '#101418', '#e8b23a'], ['KESTREL', 'AIR', '#ffffff', '#b3261e'], ['LUMEN', 'CINEMA', '#7ff0ff', '#1a1238'], ['TIDEWAY', 'BANK', '#e9fff5', '#0f4f42'], ['PAPER MOON', 'BOOKS', '#2b1a12', '#f0d9b0'], ['NINE LIVES', 'ARCADE', '#ff8ad0', '#160f2e']];
export const SIGNS = NAMES.length;
export function signAtlas() {
  const W = 2048, H = 1024, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; const cw = W / 4, ch = 256, font = (s) => `700 ${s}px "Saira Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  NAMES.forEach(([a, b, fg, bg], i) => {
    const x = (i % 4) * cw, y = Math.floor(i / 4) * ch; g.fillStyle = bg; g.fillRect(x, y, cw, ch); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 14, y + 14, cw - 28, ch - 28); g.fillStyle = fg; g.font = font(112); g.fillText(a, x + cw / 2, y + 102, cw - 60); g.font = font(58); g.fillText(b, x + cw / 2, y + 196, cw - 80);
    const bx = i * (W / 8), bw = W / 8; g.fillStyle = bg; g.fillRect(bx, 512, bw, 512); g.strokeRect(bx + 10, 522, bw - 20, 492); g.fillStyle = fg; g.save(); g.translate(bx + bw / 2, 768); g.rotate(-Math.PI / 2); g.font = font(150); g.fillText(a, 0, 6, 450); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function signMaterial(tex, def) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  m.onBeforeCompile = (s) => {
    farPatch(s); s.uniforms.uS = { value: tex }; s.uniforms.uOn = { value: def.glow ? 2.1 : 0.12 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 iSign; varying vec2 vS; varying float vF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vF=abs(normal.z); vS=iSign.y>.5?vec2((iSign.x+uv.x)/8.,uv.y*.5):vec2((mod(iSign.x,4.)+uv.x)/4.,1.-(floor(iSign.x/4.)+1.-uv.y)*.25);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vS; varying float vF; uniform sampler2D uS; uniform float uOn;')
      .replace('#include <color_fragment>', 'vec3 sg=vF>.5?texture2D(uS,vS).rgb:vec3(.06); diffuseColor.rgb=sg;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=sg*uOn*step(.5,vF);');
  };
  return m;
}
