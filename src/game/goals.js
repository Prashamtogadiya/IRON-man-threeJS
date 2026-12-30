import * as THREE from 'three';
import { CITY } from '../config.js';
import { rng, clamp } from '../core/util.js';
import { store } from '../core/save.js';
const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

export const CONTRACTS = [
  ['first', 'Opening shift', 'Close your first rift', 'wins', 1, 200], ['dodger', 'Too quick', 'Dodge 3 attacks at the last moment', 'perfect', 3, 250], ['shard5', 'Shard hunter', 'Collect 5 rift shards', 'shards', 5, 300], ['run1', 'Flight school', 'Finish a sky run', 'runs', 1, 300],
  ['crit', 'Precision work', 'Hit weak points 60 times', 'crit', 60, 350], ['parry', 'Return to sender', 'Send back 5 shots with Aegis', 'parry', 5, 400], ['combo', 'Unbroken', 'Reach a 60 hit combo', 'combo', 60, 400], ['worlds', 'Tourist', 'Visit all six worlds', 'worlds', 6, 500],
  ['skit', 'Pest control', 'Defeat 40 Skitters', 'skitter', 40, 600], ['drake', 'Clear skies', 'Defeat 6 Rift Drakes', 'drake', 6, 700], ['high', 'Thin air', 'Climb to 400 metres', 'alt', 400, 300], ['wraith', 'Ghost story', 'Defeat 6 Rift Wraiths', 'wraith', 6, 700],
  ['brute', 'Rockfall', 'Defeat 8 Stone Brutes', 'brute', 8, 800], ['gold', 'Gold standard', 'Win gold on 3 sky runs', 'gold', 3, 1200], ['power', 'Full arsenal', 'Use powers 50 times', 'powers', 50, 900], ['titan', 'Giant killer', 'Defeat 3 Worldbreakers', 'titan', 3, 2000],
  ['shardall', 'Collector', 'Collect all 60 rift shards', 'shards', 60, 4000], ['shake', 'Threading the needle', 'Make 15 hunters crash while they chase you', 'shaken', 15, 700], ['bait', 'Crash course', 'Make 6 monsters hit a wall', 'bait', 6, 800], ['cut', 'No strings', 'Escape 3 harpoon chains', 'cut', 3, 600], ['inter', 'Point defence', 'Shoot down 25 hunters, rocks or mines', 'intercept', 25, 700], ['warden', 'Shield breaker', 'Defeat 5 Wardens', 'warden', 5, 900], ['levi', 'Dragonslayer', 'Defeat 2 Sky Leviathans', 'leviathan', 2, 2500], ['pods', 'Safe hands', 'Catch 15 falling pods', 'pods', 15, 800], ['courier', 'Repo pilot', 'Catch 5 courier drones', 'couriers', 5, 900], ['shave', 'Paint thinner', 'Skim past walls at full speed 40 times', 'shave', 40, 600], ['fin', 'Last word', 'Defeat 20 monsters with a finishing move', 'finish', 20, 900], ['thrower', 'Heavy post', 'Hit monsters with 8 thrown cars', 'carhit', 8, 900], ['stages', 'Off balance', 'Break 6 boss stages', 'stages', 6, 1500], ['waves', 'Last one standing', 'Clear 10 survival waves in one run', 'waves', 10, 2500], ['daily', 'Regular', 'Win 5 daily challenges', 'dailies', 5, 3000], ['story', 'The whole story', 'Finish all six chapters', 'chapters', 6, 4000],
  ['decoy', 'Bright idea', 'Lure away 20 hunters with flares', 'lured', 20, 700], ['deep', 'Full draw', 'Let go of 30 held blasts', 'blasts', 30, 600], ['round', 'Round table', 'Use the wrist lasers 15 times', 'lasers', 15, 900],
  ['wins', 'Riftwarden', 'Close 50 rifts', 'wins', 50, 5000],
].map(([id, name, desc, stat, n, pay]) => ({ id, name, desc, stat, n, pay }));
const RANKS = ['Recruit', 'Pilot', 'Sentinel', 'Vanguard', 'Riftbreaker', 'Warden', 'Worldguard'];
export const MEDALS = ['Gold', 'Silver', 'Bronze'];

/** Contracts, rank, shards, sky runs and first-flight training: the things to do between fights. */
export class Goals {
  constructor(game) { this.g = game; this.group = null; }
  get s() { return this.g.save.stats; }
  get rank() { const k = Math.min(RANKS.length - 1, Math.floor(this.g.save.done.length / 3)); return { name: RANKS[k], k, next: Math.min(CONTRACTS.length, (k + 1) * 3) }; }
  get active() { return CONTRACTS.filter((c) => !this.g.save.done.includes(c.id)).slice(0, 3); }
  value(c) { return Math.min(c.n, c.stat === 'wins' ? this.g.save.wins : this.s[c.stat] ?? 0); }
  bump(k, n = 1) { this.s[k] = (this.s[k] ?? 0) + n; this.dirty = true; }
  high(k, n) { if (n > (this.s[k] ?? 0)) { this.s[k] = n; this.dirty = true; } }
  visit(id) { const w = (this.s.seen ??= []); if (!w.includes(id)) w.push(id); this.s.worlds = w.length; this.dirty = true; }
  check() {
    if (!this.dirty) return; this.dirty = false; const s = this.g.save;
    for (const c of CONTRACTS) if (!s.done.includes(c.id) && this.value(c) >= c.n) { const r = this.rank.k; s.done.push(c.id); s.credits += c.pay; store(s); this.g.sound.play('win'); this.g.hud.banner('Contract complete', c.name, c.pay); this.g.hud.cash(); if (this.rank.k > r) this.g.hud.banner('Rank up', this.rank.name); }
  }

  // ---------------------------------------------------------------- world setup
  setWorld(world) {
    const { g } = this, id = world.id, r = rng(world.def.seed * 7 + 5), got = (g.save.shards[id] ??= []); this.run = null; this.visit(id); this.group = new THREE.Group(); world.group.add(this.group);
    // ten shards: roof tops in the city, high and awkward places elsewhere
    this.shards = []; const tall = world.buildings.filter((b) => (!b.ghost || world.wild) && b.y + b.sy > 12).sort((a, b) => b.y + b.sy - a.y - a.sy); let guard = 0;
    while (this.shards.length < 10 && guard++ < 900) {
      let x, y, z; if (!world.wild) { const b = tall[Math.floor(r() * tall.length)]; x = b.x; z = b.z; y = 303 - g.physics.cast({ x, y: 300, z }, { x: 0, y: -1, z: 0 }, 300); } else { const a = r() * 6.283, d = 70 + r() * 560; x = Math.cos(a) * d; z = Math.sin(a) * d; y = world.land.at(x, z) + 260; const h = g.physics.cast({ x, y, z }, { x: 0, y: -1, z: 0 }, 300); y = y - h + (r() < 0.5 ? 2.5 : 14 + r() * 40); }
      if (Math.hypot(x, z) > CITY.LIMIT - 60 || this.shards.some((o) => o.p.distanceTo(V.set(x, y, z)) < 70) || g.physics.castBall({ x, y: y + 0.01, z }, { x: 0, y: 1, z: 0 }, 6) < 4) continue; this.shards.push({ p: new THREE.Vector3(x, y, z), got: got.includes(this.shards.length) });
    }
    const col = new THREE.Color(world.def.portal), sg = new THREE.OctahedronGeometry(0.9, 0); sg.scale(0.62, 1.35, 0.62);
    this.sm = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.2, flatShading: true }), 10); this.sm.frustumCulled = false; this.group.add(this.sm);
    // each shard stands in a faint column so it can be found from the air
    const cg = new THREE.CylinderGeometry(0.5, 0.5, 60, 10, 1, true); cg.translate(0, 28, 0); this.cm = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: col } }, vertexShader: 'varying float h; void main(){ h=uv.y; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform vec3 c; void main(){ gl_FragColor=vec4(c*pow(1.-h,2.)*.28,1.); }' }), 10); this.cm.frustumCulled = false; this.group.add(this.cm);
    this.course(world, r); this.moveShards(0);
  }
  /** A ring course with clear air between every pair of rings. */
  course(world, r) {
    const { g } = this, P = CITY.PITCH, pts = [], F = g.physics;
    if (!world.wild) {
      let c = world.crossing(P, 2 * P), dir = [1, 0], y = 26; pts.push(new THREE.Vector3(c.x, y, c.z)); const lim = CITY.HALF - P;
      for (let i = 0; i < 13; i++) { const o = [dir, [dir[1], dir[0]], [-dir[1], -dir[0]]].filter(([a, b]) => Math.abs(c.x + a * P) <= lim && Math.abs(c.z + b * P) <= lim && Math.hypot(c.x + a * P, c.z + b * P) > 40 && !pts.slice(-4).some((p) => Math.hypot(p.x - c.x - a * P, p.z - c.z - b * P) < 5)); if (!o.length) break; dir = o[r() < 0.5 ? 0 : Math.floor(r() * o.length)]; c = { x: c.x + dir[0] * P, z: c.z + dir[1] * P }; y = clamp(y + (r() - 0.45) * 34, 14, 95); pts.push(new THREE.Vector3(c.x, y, c.z)); }
    } else for (let i = 0; i < 14; i++) { const a = 0.6 + i * 0.52, d0 = 150 + 80 * Math.sin(i * 1.7 + r()), lift = 14 + r() * 34, q = pts.at(-1), p = new THREE.Vector3();
      const fits = [1, 1.18, 0.84, 1.36, 0.7].some((m) => { const x = Math.cos(a) * d0 * m, z = Math.sin(a) * d0 * m; p.set(x, world.land.at(x, z) + lift, z); for (let k = 0; k < 12; k++, p.y += 9) if (F.castBall(p, V.set(0, 1, 0), 8) >= 8 && (!q || F.clear(q, p))) return true; return false; }); if (fits) pts.push(p); }
    this.rings = pts; let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]); this.par = [len / 47, len / 36, len / 25];
    const col = new THREE.Color(world.def.portal); this.rm = new THREE.InstancedMesh(new THREE.TorusGeometry(7, 0.22, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }), pts.length); this.rm.frustumCulled = false; this.rc = col; this.group.add(this.rm); this.ringN = pts.map((p, i) => new THREE.Vector3().copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize()); this.paint();
  }
  paint() { const n = this.run ? this.run.i : 0; this.rings.forEach((p, i) => { const on = this.run ? i >= n && i < n + 3 : i === 0; this.rm.setMatrixAt(i, M.compose(p, Q.setFromUnitVectors(Z, this.ringN[i]), S.setScalar(on ? 1 : 0))); this.rm.setColorAt(i, new THREE.Color(this.rc).multiplyScalar(i === n ? 3.4 : 0.8)); }); this.rm.instanceMatrix.needsUpdate = true; this.rm.instanceColor.needsUpdate = true; }
  moveShards(t) { this.shards.forEach((s, i) => { M.compose(V.copy(s.p).setY(s.p.y + Math.sin(t * 1.6 + i) * 0.3), Q.setFromAxisAngle(S.set(0, 1, 0), t * 1.3 + i), S.setScalar(s.got ? 0 : 1)); this.sm.setMatrixAt(i, M); if (s.drawn !== s.got) { s.drawn = s.got; this.cm.setMatrixAt(i, M.makeTranslation(s.p.x, s.got ? -900 : s.p.y, s.p.z)); this.cm.instanceMatrix.needsUpdate = true; } }); this.sm.instanceMatrix.needsUpdate = true; }

  // ---------------------------------------------------------------- play
  step(dt) {
    const { g } = this, p = g.player, sv = g.save, th = g.world.def.threat; if (p.dead) { if (this.run) this.endRun(false); return; }
    if (p.altitude > 60) this.high('alt', Math.floor(p.altitude));
    this.shards.forEach((s, i) => { if (s.got || s.p.distanceTo(p.pos) > 3.6) return; s.got = true; sv.shards[g.world.id].push(i); const pay = Math.round(60 * th); sv.credits += pay; this.bump('shards'); store(sv); p.energy = p.st.energy; g.sound.play('shard'); g.fx.sparks(s.p, 40, g.world.def.portal, 12, 0.22); g.fx.ring(s.p, 4, g.world.def.portal); g.hud.banner('Rift shard', `${sv.shards[g.world.id].length} of 10 in ${g.world.def.name}`, pay); g.hud.cash(); });
    const R = this.run, i = R ? R.i : 0, ring = this.rings[i], n = this.ringN[i], a = V.copy(p.prev).sub(ring).dot(n), b = S.copy(p.pos).sub(ring).dot(n);
    if ((a <= 0) !== (b <= 0) && Math.hypot(...S.addScaledVector(n, -b).toArray()) < 7.4) {
      if (!R) { if (g.director.state === 'calm' && !g.events.active) { this.run = { i: 1, t: 0 }; g.sound.play('ring'); g.hud.say('Sky run', `Gold ${this.par[0].toFixed(1)} s`); } } else { R.i++; g.sound.play('ring', 1, null, 1 + R.i * 0.05); p.energy = Math.min(p.st.energy, p.energy + 20); }
      g.fx.ring(ring, 11, g.world.def.portal, n, 0.5); if (this.run && this.run.i >= this.rings.length) this.endRun(true); this.paint();
    }
    if (this.run) { this.run.t += dt; if (this.run.t > this.par[2] * 1.7) this.endRun(false); }
    this.train(dt); this.check();
  }
  endRun(ok) {
    const { g } = this, t = this.run.t, id = g.world.id, sv = g.save; this.run = null; this.paint(); if (!ok) { g.hud.say('Sky run over', 'Fly through the first ring to try again'); return; }
    const m = this.par.findIndex((x) => t <= x), best = sv.runs[id], pays = [600, 350, 180], had = best ? this.par.findIndex((x) => best <= x) : -1, up = m >= 0 && (had < 0 || m < had), pay = Math.round((up ? pays[m] - (had < 0 ? 0 : pays[had]) : 50) * g.world.def.threat);
    if (!best || t < best) sv.runs[id] = t; this.bump('runs'); if (m === 0 && had !== 0) this.bump('gold'); sv.credits += pay; store(sv); g.sound.play('win'); g.hud.cash(); g.hud.banner(m >= 0 ? `${MEDALS[m]} medal` : 'Course finished', `${t.toFixed(2)} s${!best || t < best ? ', personal best' : `. Best ${best.toFixed(2)} s`}`, pay);
  }
  /** Only spin the shards when one is close enough to see it turn. */
  render(t) { if (!this.sm || (this.fr = (this.fr ?? 0) + 1) % 2) return; const p = this.g.player.pos; if (this.shards.some((s) => s.drawn !== s.got || (!s.got && s.p.distanceToSquared(p) < 14400))) this.moveShards(t); }

  // ---------------------------------------------------------------- training
  get lesson() { return LESSONS[this.g.save.tut] ?? null; }
  train(dt) {
    const L = this.lesson; if (!L) return; this.lt = (this.lt ?? 0) + dt; if (this.li !== this.g.save.tut) { this.li = this.g.save.tut; this.lk = 0; this.base = { ...this.s }; }
    this.lk = Math.max(this.lk, clamp(L.test(this.g, this, dt))); if (this.lk >= 1) { this.g.save.tut++; this.g.sound.play('buy'); if (!this.lesson) { this.g.hud.say('Training complete', this.g.save.opt.rifts === 'wait' ? 'Fly to a rift when you want to fight' : 'Good hunting'); this.g.director.t = 6; } store(this.g.save); }
  }
  since(k) { return (this.s[k] ?? 0) - (this.base[k] ?? 0); }
  skip() { this.g.save.tut = 99; store(this.g.save); }
}
const LESSONS = [
  { t: 'Walk around', k: '{KeyW} {KeyA} {KeyS} {KeyD}, and the mouse to look', test: (g, s, dt) => (s.lk ?? 0) + (Math.hypot(g.player.vel.x, g.player.vel.z) > 1.2 ? dt / 1.6 : 0) },
  { t: 'Take off', k: '{Space} twice, or {KeyF}', test: (g) => (g.player.mode === 'hover' && g.player.altitude > 1.5 ? 1 : 0) },
  { t: 'Boost across the sky', k: 'Hold {KeyW} and {ShiftLeft} to build speed. Let go and you keep it, {KeyS} slows you down', test: (g, s, dt) => (s.lk ?? 0) + (g.player.mode === 'boost' ? dt / 2.2 : 0) },
  { t: 'Fire from your hand', k: '{M0}', test: (g, s) => s.since('shots') / 6 },
  { t: 'Dodge', k: '{KeyX}, or tap {KeyA} or {KeyD} twice. Nothing can hit you while dodging', test: (g, s) => s.since('dodge') / 2 },
  { t: 'Use a power', k: 'Hold {Tab}, push the mouse toward Arc storm or the blade, and let go', test: (g, s) => s.since('powers') },
  { t: 'Raise the Aegis shield', k: '{KeyT}. Raise it just before a shot lands to send it back', test: (g, s) => s.since('shield') },
  { t: 'Shake off a hunter', k: 'Boost past a building, let it get close, then turn hard. Or hold {KeyZ} and shoot it', test: (g, s, dt) => { s.ht = (s.ht ?? 2) - dt; if (s.ht <= 0 && !g.shots.hunters.length && g.state === 'play') { s.ht = 5; const p = g.player, a = p.yaw + 0.6, q = new THREE.Vector3(p.pos.x + Math.sin(a) * 95, p.pos.y + 34, p.pos.z + Math.cos(a) * 95); g.shots.hunter(q, new THREE.Vector3(-Math.sin(a) * 40, 6, -Math.cos(a) * 40), 60, { rise: 0.4 }); g.hud.say('Hunter launched', 'Keep moving', true); } return s.since('shaken') + s.since('intercept') + s.since('perfect') > 0 ? 1 : 0; } },
];
