import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKINS } from '../../config.js';
import { CHAPTERS } from '../../core/lines.js';
import { CONTRACTS } from '../../game/goals.js';
import { Suit } from '../../player/suit.js';
import { kits, own, solidMaterial, clearGlass, Mirror } from './parts.js';
import { SITE } from './site.js';
import { Gantry } from './gantry.js';
import { WarTable } from './table.js';
const X = SITE.x, Y = SITE.deck, Z = SITE.z, L = new THREE.Vector3(), QA = new THREE.Quaternion();
/** The pilot's own place: the hall on the flight deck of Ardent Tower, with every suit in its bay, a war table and a bench. Made by tools/home/hall.py. */
export class Hall {
  constructor(world, tower) {
    const K = kits.hall, D = world.detail, G = this.group = new THREE.Group(); this.w = world; this.K = K; this.y = Y; this.yaw = SITE.turn; this.at = SITE.out(0, Y, -2); this.door = SITE.out(0, Y + 1, SITE.pad - 4); G.position.set(X, Y, Z); G.rotation.y = SITE.turn; G.updateMatrixWorld(true); world.group.add(G);
    const put = (n, m, cast = false) => { const x = new THREE.Mesh(K.geo(n), m); x.castShadow = cast; x.receiveShadow = true; x.name = 'hall ' + n; G.add(x); return x; };
    this.mat = solidMaterial(D, { lamps: own.light, wet: false }); this.mat2 = solidMaterial(D, { wet: false, amb: 0.8 }); this.shell = put('hall', this.mat, D); this.near_ = put('near', this.mat2); this.shellLow = put('hallLow', this.mat, D); /* on Low the tower round it casts the shadow; its own light is baked */ this.nearLow = put('nearLow', this.mat2); const c = put('clear', clearGlass()); c.renderOrder = 3; this.panes = c;
    for (const [x, y, z, a, b, d, qx, qy, qz, qw] of K.J.solids) { SITE.out(x, Y + y, z, L); QA.set(qx, qy, qz, qw).premultiply(SITE.quat); world.physics.slab(L.x, L.y, L.z, a, b, d, { x: QA.x, y: QA.y, z: QA.z, w: QA.w }); }
    // suits on their stands
    const ids = Object.keys(SKINS), geo = this.dummy(), far = this.dummy('far'); this.stands = K.J.stands.slice(0, ids.length).map(([x, y, z, ry], i) => { const id = ids[i], S = new Suit(id), g = new THREE.Group(); g.position.set(x, y + 0.98, z); g.rotation.y = ry; const body = new THREE.Mesh(far[0], S.mat), lamp = new THREE.Mesh(far[1], S.glow); body.receiveShadow = true; g.add(body, lamp); S.mat.clearcoat = D ? 1 : 0; G.add(g); return { id, g, body, lamp, glow: S.glow, p: SITE.out(x, Y + 1, z), name: SKINS[id].name }; });
    this.geo = [geo, far]; this.close = D ? 6.5 : 4; const cv = this.cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; const sc = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.5, 1.5, 1.5) })); sc.position.set(...K.J.screen); G.add(sc);
    world.spots.push(this); this.gantry = new Gantry(world, K, tower.K.J.hatch, tower.solidMat); this.table = new WarTable(world, G, K.J.table); this.sky = new Mirror(world, SITE.out(0, Y + 3.4, 1.5)); this.bench = SITE.out(6.6, Y + 1, -8.2); this.lifts = (K.J.lifts ?? []).map(([x, y, z, ry]) => ({ p: SITE.out(x, Y + y + 1, z), yaw: SITE.turn + ry + Math.PI })); this.low = K.J.low ?? -14;
  }
  /** One standing suit as two merged meshes, painted and lit; every stand shares them. */
  dummy(kind = 'suit') {
    const S = new Suit('crimson', kind), J = S.joints; J.armL.rotation.z = 0.16; J.armR.rotation.z = -0.16; J.foreL.rotation.x = J.foreR.rotation.x = -0.22; J.thighL.rotation.z = 0.05; J.thighR.rotation.z = -0.05; S.root.updateMatrixWorld(true); const l = [[], []]; S.root.traverse((o) => { if (!o.isMesh || (o.material !== S.mat && o.material !== S.glow)) return; l[o.material === S.mat ? 0 : 1].push(o.geometry.clone().applyMatrix4(o.matrixWorld)); }); return l.map((x) => mergeGeometries(x.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aT', 'aC'].includes(k)) g.deleteAttribute(k); return g; })));
  }
  /** Reflections as seen from the middle of the room. */
  snap() { const v = this.stands.map((s) => s.g.visible); for (const s of this.stands) s.g.visible = false; this.table.hide(true); this.sky.snap(); this.table.hide(false); this.stands.forEach((s, i) => (s.g.visible = v[i])); this.setSky(this.sky.texture); }
  setSky(env) { if (!env || this.env === env) return; this.env = env; for (const m of [this.mat, this.mat2, this.panes.material, ...this.stands.map((s) => s.g.children[0].material)]) { m.envMap = env; m.needsUpdate = true; } this.mat.envMapIntensity = this.mat2.envMapIntensity = 0.9; for (const s of this.stands) s.g.children[0].material.envMapIntensity = 2.8; }
  /** In the lounge behind the lower balcony. */
  below(p) { const { x, z } = SITE.in(p, L), y = p.y - Y - this.low; return y > -0.5 && y < 4.7 && x > -20.5 && x < -7 && z > -7.6 && z < 9.9; }
  inside(p) { if (this.below(p)) return true; const { x, z } = SITE.in(p, L); return p.y > Y - 1 && p.y < Y + 11 && Math.abs(x) < 19.5 && z > -16 && z < 7.4 - 5 * (x / 20.6) ** 2; }
  /** On the deck or in the hall: nothing attacks here. */
  onDeck(p) { const { x, z } = SITE.in(p, L), y = p.y - Y - this.low; if (y > -0.5 && y < 5.5 && x < -7 && x > -30.5 && z > -9 && z < 25.5) return true; /* the lower balcony */ return p.y > Y - 1 && p.y < Y + 13 && Math.abs(x) < 23 && z > -16 && z < 50; }
  step(dt, g) {
    const P = g.player, near = P.pos.distanceTo(this.at); this.t = (this.t ?? 0) - dt; if (this.t <= 0) { this.t = 0.4; for (const s of this.stands) s.g.visible = near < (this.w.detail ? 70 : 24) && g.save.skin !== s.id; } const here = this.inside(P.pos), deck = here || this.onDeck(P.pos);
    if (deck && g.director.state === 'calm') g.director.t = Math.max(g.director.t, 6);
    if (here) { if (!this.was) { this.draw(g); if (g.world.time > 2) g.voice.say('base'); } P.hp = Math.min(P.st.hp, P.hp + P.st.hp * 0.12 * dt); P.energy = Math.min(P.st.energy, P.energy + 40 * dt); } this.was = here;
    this.near = null; this.spot = null; if (here && this.lifts.some((l) => l.p.distanceTo(P.pos) < 1.7)) this.spot = 'lift'; else if (here && P.pos.y > Y && P.pos.y < Y + 2.6) { let d = 1.9; for (const s of this.stands) { const e = Math.hypot(s.p.x - P.pos.x, s.p.z - P.pos.z); if (e < d && g.save.skin !== s.id) { d = e; this.near = s; } } if (!this.near) { if (this.table.p.distanceTo(P.pos) < 3.3) this.spot = 'table'; else if (Math.hypot(this.bench.x - P.pos.x, this.bench.z - P.pos.z) < 3) this.spot = 'bench'; } }
    this.gantry.step(dt, g); this.table.step(dt, g, near < 60);
  }
  get hint() { const s = this.near, g = this.w.game, k = g.input.label('KeyG'); if (this.spot === 'lift') return this.below(g.player.pos) ? `${k}  Lift to the penthouse` : `${k}  Lift to the lounge and the balcony`; if (this.spot) return this.spot === 'table' ? `${k}  War table` : `${k}  Workshop`; if (!s) return ''; const x = SKINS[s.id], got = g.save.skins.includes(s.id); return got ? `${k}  Wear ${x.name}` : x.earn ? `${x.name}. ${x.earn} to unlock it` : g.save.credits >= x.cost ? `${k}  Buy ${x.name} for ${x.cost.toLocaleString('en-US')}` : `${x.name}. ${x.cost.toLocaleString('en-US')} credits`; }
  use() { const s = this.near, g = this.w.game; if (this.spot === 'lift') return this.ride(g); if (this.spot) { g.sound.play('open'); g.menuPage(this.spot === 'table' ? 'missions' : 'shop'); return true; } if (!s) return false; g.wear(s.id); this.t = 0; this.draw(g); return true; }
  /** Up or down with the lift: the doors close, the picture goes dark for a moment, and he steps out on the other floor. */
  ride(g) {
    const P = g.player, to = this.lifts.reduce((a, b) => (Math.abs(b.p.y - P.pos.y) > Math.abs(a.p.y - P.pos.y) ? b : a)), f = document.getElementById('flash'); if (this.riding) return true; this.riding = true; P.hold = true; g.sound.play('servo'); f.textContent = ''; f.style.opacity = 1;
    setTimeout(() => { this.riding = false; P.hold = false; f.style.opacity = 0; if (g.world !== this.w || P.dead) return; P.pos.copy(to.p); P.prev.copy(P.pos); P.vel.set(0, 0, 0); P.char.teleport(P.pos); P.mode = 'ground'; P.grounded = true; P.yaw = to.yaw; P.pitch = 0; P.facing = to.yaw + Math.PI; g.sound.play('open'); }, 620); return true;
  }
  draw(g) {
    const c = this.cv.getContext('2d'), s = g.save; c.fillStyle = '#071018'; c.fillRect(0, 0, 1024, 256); c.strokeStyle = '#1d4a5c'; for (let i = 0; i < 33; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 256); c.stroke(); } c.fillStyle = '#8fe0ff'; c.font = '700 30px "Saira Condensed"'; const n = CHAPTERS.find((x) => !s.story.includes(x.id)); [['Rank', g.goals.rank.name], ['Rifts closed', s.wins], ['Chapters', `${s.story.length} of 6`], ['Contracts', `${s.done.length} of ${CONTRACTS.length}`]].forEach(([a, b], i) => { c.fillStyle = '#7fb6c9'; c.font = '500 27px "Saira Condensed"'; c.fillText(a, 34 + i * 250, 56); c.fillStyle = '#e9fbff'; c.font = '700 54px "Saira Condensed"'; c.fillText(String(b), 34 + i * 250, 112); }); c.fillStyle = '#e3b04b'; c.font = '700 34px "Saira Condensed"'; c.fillText(n ? `Next chapter: ${n.name}` : 'All six worlds are quiet', 34, 200); this.tex.needsUpdate = true;
  }
  render(dt, cam) {
    const e = cam.matrixWorld.elements, d = Math.hypot(e[12] - X, e[13] - Y - 4, e[14] - Z), T = this.time = (this.time ?? 0) + dt; this.shell.visible = this.panes.visible = d < 900; if (d < 60) for (const s of this.stands) { const k = Math.hypot(e[12] - s.p.x, e[13] - s.p.y, e[14] - s.p.z) < this.close ? 0 : 1; if (s.k !== k) { s.k = k; s.body.geometry = this.geo[k][0]; s.lamp.geometry = this.geo[k][1]; s.body.castShadow = !k; } } /* full armour only for the suits he stands in front of */ { const x = (this.view_ ??= new THREE.Vector3()).set(e[12], e[13], e[14]), low = this.below(x); this.indoor = !low && this.inside(x); /* what one of the two rooms hides of the other */ this.shell.visible &&= !low; const small = this.w.detail ? 90 : 34; this.near_.visible = d < small && !low; this.shellLow.visible = d < 900 && !this.indoor; this.nearLow.visible = d < small && !this.indoor; } this.sky.render(dt); this.setSky(this.sky.texture); const n = this.w.hours.k.night;
    this.mat.userData.u.uLampK.value = (0.62 + 0.38 * n) * this.K.J.peak * 1.15 * (1 + 0.012 * Math.sin(T * 7.3) * Math.sin(T * 2.1)); this.gantry.render(dt, d, this.w.game?.player); this.table.render(dt, d, this.w.game);
  }
  dispose() { this.tex?.dispose(); this.sky.dispose(); this.table.dispose(); }
}
