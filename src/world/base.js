import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKINS } from '../config.js';
import { Suit } from '../player/suit.js';
import { CONTRACTS } from '../game/goals.js';
import { CHAPTERS } from '../core/lines.js';
const W = 23, D = 15, H = 5.6, LIFT = 3.4, V = new THREE.Vector3();

/** The pilot's own place: a glass hall on a tower roof in Meridian, with every suit on its stand. Walk up to one and put it on. */
export class Base {
  constructor(world) {
    const B = world.buildings, free = (b) => !B.some((o) => o !== b && o.y >= b.y + b.sy - 0.5 && Math.abs(o.x - b.x) < (o.sx + b.sx) / 2 && Math.abs(o.z - b.z) < (o.sz + b.sz) / 2), top = (b) => b.y + b.sy;
    const l = B.filter((b) => !b.ghost && !b.round && b.sx > 17 && b.sz > 17 && top(b) > 45 && top(b) < 110 && Math.hypot(b.x, b.z) > 60 && Math.hypot(b.x, b.z) < 300 && free(b)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), open = l.find((b) => !B.some((o) => top(o) > top(b) + 2 && Math.hypot(o.x - b.x, o.z - b.z) < 44)) ?? l[0]; if (!open) return;
    this.w = world; const b = open, G = this.group = new THREE.Group(), y = this.y = top(b) + LIFT, a = Math.atan2(-b.x, -b.z), yaw = this.yaw = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); G.position.set(b.x, y, b.z); G.rotation.y = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); world.group.add(G); this.at = new THREE.Vector3(b.x, y, b.z);
    const M = (o) => new THREE.MeshStandardMaterial(o), deck = M({ color: 0x7d7a74, roughness: 0.72 }), floor = M({ color: 0x6d7073, roughness: 0.2, metalness: 0.05, emissive: 0x15171a }), steel = M({ color: 0x45494e, roughness: 0.34, metalness: 0.9 }), dark = M({ color: 0x4a4e53, roughness: 0.46, metalness: 0.3, emissive: 0x16191d }), light = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.5, 2.3) }), cool = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.35, 1.8) }), glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd2d8, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const lists = new Map(), add = (mat, w, h, d, x, y_, z, solid = false, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, y_, z); (lists.get(mat) ?? lists.set(mat, []).get(mat)).push(g); if (solid) { const p = this.out(x, y_, z); world.physics.box(p.x, p.y, p.z, w / 2, h / 2, d / 2, yaw + ry); } }, cyl = (mat, r, h, x, y_, z, r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, h, 40).toNonIndexed(); g.translate(x, y_, z); const i = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) i.setAttribute(k, g.attributes[k]); i.setIndex([...Array(i.attributes.position.count).keys()]); (lists.get(mat) ?? lists.set(mat, []).get(mat)).push(i); };
    this.inner = [floor, dark, steel]; // deck and landing pad on short legs over the roof
    add(deck, W + 5, 0.6, D + 15, 0, -0.32, 5, true); for (const x of [-9, -3, 3, 9]) for (const z of [-6, 0, 6]) add(steel, 0.5, LIFT, 0.5, x, -LIFT / 2 - 0.4, z); add(floor, W, 0.04, D, 0, 0, 0); cyl(dark, 4.6, 0.05, 0, 0.005, 14); cyl(cool, 4.75, 0.03, 0, 0, 14); cyl(steel, 1.5, 0.07, 0, 0.01, 14); for (const x of [-1, 1]) for (let i = 0; i < 6; i++) add(cool, 0.5, 0.03, 0.12, x * 6.6, 0, 9.5 + i * 1.9);
    for (const x of [-1, 1]) { add(steel, 0.07, 0.07, 11, x * (W / 2 + 2), 1.05, 13.8); add(glass, 0.03, 0.95, 11, x * (W / 2 + 2), 0.5, 13.8, true); }
    // hall
    add(dark, W, H, 0.4, 0, H / 2, -D / 2, true); add(dark, W + 3, 0.45, D + 3.2, 0, H + 0.22, 0.6, true); add(steel, W + 3.1, 0.16, D + 3.3, 0, H + 0.02, 0.6); for (const x of [-1, 1]) { add(glass, 0.06, H, D, x * (W / 2), H / 2, 0, true); for (let i = 0; i <= 5; i++) add(steel, 0.16, H, 0.12, x * (W / 2), H / 2, -D / 2 + (i * D) / 5); add(steel, 0.12, 0.08, D, x * (W / 2), 2.7, 0); add(glass, 5.6, H, 0.06, x * (W / 2 - 2.8), H / 2, D / 2, true); add(steel, 0.18, H, 0.18, x * (W / 2 - 5.6), H / 2, D / 2); add(steel, 0.18, H, 0.18, x * (W / 2 - 2.8), H / 2, D / 2); }
    for (let i = -2; i <= 2; i++) add(light, 0.14, 0.05, D - 2, i * 4.2, H - 0.08, 0); add(light, W - 1, 0.06, 0.06, 0, H - 0.25, -D / 2 + 0.24);
    // workbench with two folding arms
    add(steel, 4.4, 0.1, 1.5, -6, 0.95, 2.4, true); add(dark, 4, 0.9, 1.1, -6, 0.45, 2.4, true); add(cool, 4.2, 0.02, 0.05, -6, 1.01, 3.1); for (const x of [-7.6, -4.4]) { add(steel, 0.3, 0.16, 0.3, x, 1.06, 2); add(steel, 0.11, 1, 0.11, x, 1.6, 2, false, 0.4); add(steel, 0.1, 0.1, 0.9, x + 0.12, 2.1, 2.4, false, 0.3); add(cool, 0.05, 0.05, 0.05, x + 0.25, 2.03, 2.83); }
    // suits stand along the back wall
    const ids = Object.keys(SKINS), geo = this.dummy(), step = (W - 2.6) / (ids.length - 1); this.stands = ids.map((id, i) => {
      const x = -W / 2 + 1.3 + i * step, z = -D / 2 + 1.35; cyl(steel, 0.62, 0.12, x, 0.06, z, 0.72); cyl(cool, 0.58, 0.02, x, 0.125, z); add(dark, 0.1, 3.2, 0.9, x - step / 2 + 0.05, 1.6, -D / 2 + 0.6); add(cool, 0.03, 2.8, 0.03, x - 0.72, 1.5, -D / 2 + 0.24); add(cool, 0.03, 2.8, 0.03, x + 0.72, 1.5, -D / 2 + 0.24);
      const S = new Suit(id), g = new THREE.Group(); g.position.set(x, 1.09, z); const body = new THREE.Mesh(geo[0], S.mat), lamp = new THREE.Mesh(geo[1], S.glow); body.castShadow = true; g.add(body, lamp); S.mat.clearcoat = world.detail ? 1 : 0; G.add(g); return { id, g, glow: S.glow, p: this.out(x, 1, z), name: SKINS[id].name }; });
    for (const [mat, l2] of lists) { const m = new THREE.Mesh(mergeGeometries(l2), mat); m.castShadow = mat !== glass && mat !== light && mat !== cool; m.receiveShadow = true; m.renderOrder = mat === glass ? 3 : 0; G.add(m); }
    // wall screen
    const cv = this.cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; const sc = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.5, 1.5, 1.5) })); sc.position.set(0, 4.25, -D / 2 + 0.22); G.add(sc); this.door = this.out(0, 1, 9.2);
  }
  /** Hall coordinates to world coordinates. */
  out(x, y, z) { return new THREE.Vector3(this.at.x + x * this.c + z * this.s, this.at.y + y, this.at.z - x * this.s + z * this.c); }
  /** One standing suit as two merged meshes, painted and lit; every stand shares them. */
  dummy() {
    const S = new Suit('crimson'), J = S.joints; J.armL.rotation.z = 0.16; J.armR.rotation.z = -0.16; J.foreL.rotation.x = J.foreR.rotation.x = -0.22; J.thighL.rotation.z = 0.05; J.thighR.rotation.z = -0.05; S.root.updateMatrixWorld(true); const l = [[], []]; S.root.traverse((o) => { if (!o.isMesh || (o.material !== S.mat && o.material !== S.glow)) return; l[o.material === S.mat ? 0 : 1].push(o.geometry.clone().applyMatrix4(o.matrixWorld)); }); return l.map((x) => mergeGeometries(x.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aT', 'aC'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; })));
  }
  /** Lamps in here are drawn, not computed, so the sky's light is turned up indoors instead. */
  setSky(env) { if (this.env === env) return; this.env = env; for (const s of this.stands) { const m = s.g.children[0].material; m.envMap = env; m.envMapIntensity = 2.6; m.needsUpdate = true; } for (const m of this.inner) { m.envMap = env; m.envMapIntensity = 1.5; m.needsUpdate = true; } }
  inside(p) { return Math.abs(p.y - this.y - 2) < 5 && p.distanceTo(this.at) < 19; }
  step(dt, g) {
    const P = g.player, near = P.pos.distanceTo(this.at); this.t = (this.t ?? 0) - dt; if (this.t <= 0) { this.t = 0.4; this.setSky(this.w.scene.environment); for (const s of this.stands) s.g.visible = near < 48 && g.save.skin !== s.id; } const here = this.inside(P.pos);
    if (here) { g.director.state === 'calm' && (g.director.t = Math.max(g.director.t, 6)); if (!this.was) { this.draw(g); if (g.world.time > 2) g.voice.say('base'); } P.hp = Math.min(P.st.hp, P.hp + P.st.hp * 0.12 * dt); P.energy = Math.min(P.st.energy, P.energy + 40 * dt); } this.was = here;
    this.near = null; if (here && P.pos.y < this.y + 2.4) { let d = 1.9; for (const s of this.stands) { const e = Math.hypot(s.p.x - P.pos.x, s.p.z - P.pos.z); if (e < d && g.save.skin !== s.id) { d = e; this.near = s; } } }
  }
  get hint() { const s = this.near, g = this.w.game; if (!s) return ''; const x = SKINS[s.id], own = g.save.skins.includes(s.id), k = g.input.label('KeyG'); return own ? `${k}  Wear ${x.name}` : x.earn ? `${x.name}. ${x.earn} to unlock it` : g.save.credits >= x.cost ? `${k}  Buy ${x.name} for ${x.cost.toLocaleString('en-US')}` : `${x.name}. ${x.cost.toLocaleString('en-US')} credits`; }
  use() { const s = this.near, g = this.w.game; if (!s) return false; g.wear(s.id); this.t = 0; this.draw(g); return true; }
  draw(g) {
    const c = this.cv.getContext('2d'), s = g.save; c.fillStyle = '#071018'; c.fillRect(0, 0, 1024, 256); c.strokeStyle = '#1d4a5c'; for (let i = 0; i < 33; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 256); c.stroke(); } c.fillStyle = '#8fe0ff'; c.font = '700 30px "Saira Condensed"'; const n = CHAPTERS.find((x) => !s.story.includes(x.id)); [['Rank', g.goals.rank.name], ['Rifts closed', s.wins], ['Chapters', `${s.story.length} of 6`], ['Contracts', `${s.done.length} of ${CONTRACTS.length}`]].forEach(([a, b], i) => { c.fillStyle = '#7fb6c9'; c.font = '500 27px "Saira Condensed"'; c.fillText(a, 34 + i * 250, 56); c.fillStyle = '#e9fbff'; c.font = '700 54px "Saira Condensed"'; c.fillText(String(b), 34 + i * 250, 112); }); c.fillStyle = '#e3b04b'; c.font = '700 34px "Saira Condensed"'; c.fillText(n ? `Next chapter: ${n.name}` : 'All six worlds are quiet', 34, 200); this.tex.needsUpdate = true;
  }
  dispose() { this.tex?.dispose(); }
}
