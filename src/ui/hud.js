import * as THREE from 'three';
import { ABILITIES } from '../player/abilities.js';
import { POWERS } from '../config.js';
import { clamp } from '../core/util.js';
import { icon } from './icons.js';
import { MISSILES } from '../fx/missiles.js';
const $ = (id) => document.getElementById(id), v = new THREE.Vector3(), TAU = Math.PI * 2;
const set = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
const bar = (el, k) => { k = Math.round(clamp(k) * 500) / 500; if (el._k !== k) { el._k = k; el.style.transform = `scaleX(${k})`; } };
const cls = (el, c, on) => { const k = '_' + c; if (el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } };
const SHORT = { 'Left click': 'LMB', 'Right click': 'RMB', 'Middle click': 'MMB', 'Mouse 4': 'M4', 'Mouse 5': 'M5' }, CODE = { missiles: 'KeyQ', slam: 'KeyE', strike: 'KeyV', shield: 'KeyT', over: 'KeyR', pulse: 'M0', beam: 'M2', blast: 'M1', flares: 'Backquote', scan: 'Tab' };
const PAD = { LMB: 'RT', RMB: 'LT', Q: 'LB', E: 'RB', V: 'X', T: 'L3', R: 'R3', 1: '▲', 2: '▶', 3: '▼', 4: '◀', 5: '⧉▲', 6: '▲…', 7: '▶…', 8: '▼…', 9: '◀…', MMB: 'LB…', '~': 'B', Tab: '⧉…' };

const AR = new Set(['blast', 'flares', 'scan', 'blade', 'lasers', 'colossus', 'legion']);
export class Hud {
  constructor(game) {
    this.g = game; this.root = $('hud'); this.shown = 0; this.nums = []; this.hurtK = this.markK = 0; this.map = $('map').getContext('2d'); this.comp = $('compass').getContext('2d'); this.sayT = 0; this.tick = 0; this.toastT = 0; this.banners = []; this.bannerT = 0;
    for (let i = 0; i < 26; i++) { const el = document.createElement('span'); $('nums').append(el); this.nums.push({ el, t: 9, p: new THREE.Vector3() }); } this.ni = 0;
    this.dirs = Array.from({ length: 4 }, () => { const el = document.createElement('i'); $('hurtdirs').append(el); return { el, t: 0, a: 0, k: 0 }; }); this.di = 0; this.sx = this.sy = 0; this.subT = 0; this.bossT = 0; this.clusters = ['tl', 'vitals', 'nav', 'compass', 'threat'].map($); this.keysFor = null;
    this.arrows = Array.from({ length: 8 }, () => { const el = document.createElement('i'); $('warn').append(el); return el; });
    const mk = (box, a) => { const el = document.createElement('div'); el.className = 'sk'; el.innerHTML = `<i></i>${icon(a.id)}<b>${a.key}</b><em></em><span>${a.name}</span>`; $(box).append(el); return { ...a, el, i: el.firstChild, n: el.querySelector('em'), kb: el.querySelector('b') }; };
    this.sk = ABILITIES.map((a) => mk('skills', a)); this.pw = Object.entries(POWERS).map(([id, p], i) => mk('powers', { id, key: String(i + 1), name: p.name }));
    this.tags = Array.from({ length: 12 }, () => { const el = document.createElement('div'); el.innerHTML = '<i></i><b></b><s><u></u></s><span></span>'; $('scan').append(el); return { el, i: el.children[0], n: el.children[1], b: el.children[2].firstChild, s: el.children[3] }; });
    this.hp = document.querySelector('.hp i'); this.hl = document.querySelector('.hp s'); this.lag = 1; this.en = document.querySelector('.en i'); this.th = document.querySelector('#threat i'); this.tl = document.querySelector('#threat s'); this.tlag = 1;
  }
  setWorld(world) { this.base = world.drawMap(); this.contractKey = null; }
  /** What the suit just said, for anyone who cannot hear it. */
  subtitle(t, who = '') { if (!this.g.save.opt.subs) return; const e = $('subs'); e.children[0].textContent = who; e.children[1].textContent = t; e.className = 'on'; this.subT = 2 + t.length * 0.068; }
  /** A boss gets the whole screen for a moment. */
  boss(name, tip) { const b = $('boss'); b.querySelector('b').textContent = name; b.querySelector('span').textContent = tip; b.className = 'on'; this.bossT = 3.4; $('say').className = ''; this.root.classList.add('cine'); }
  /** Key labels follow whatever the player has chosen. */
  labels() { const I = this.g.input; for (const s of [...this.sk, ...this.pw]) { const l = I.label(CODE[s.id] ?? `Digit${s.key}`); s.lab = l === 'Not set' ? '' : SHORT[l] ?? l; } this.keysFor = I.custom; }
  say(a, b = '', warn = false) { const s = $('say'); s.children[0].textContent = a; s.children[1].textContent = b; s.className = 'on' + (warn ? ' warn' : ''); this.sayT = 3.2; }
  /** Short feedback just under the crosshair. */
  toast(t, good = false) { const e = $('toast'); e.textContent = t; e.className = 'on' + (good ? ' good' : ''); this.toastT = 1.3; }
  /** Rewards queue up on the right so none of them is lost. */
  banner(title, text, pay) { this.banners.push([title, text, pay]); }
  hint(t) { this.hintT = t; }
  edge() { this.hint('Edge of this world. Turn back.'); this.edgeT = 0.5; }
  cash() { const p = $('purse'); p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop'); }
  number(p, n, kind) { if (!this.g.save.opt.numbers) return; const o = this.nums[this.ni = (this.ni + 1) % this.nums.length]; o.p.copy(p); o.p.x += Math.random() - 0.5; o.p.y += 0.5 + Math.random() * 0.6; o.t = 0; o.el.textContent = Math.round(n); o.el.className = kind === 'crit' ? 'crit' : kind === 'guard' ? 'guard' : n > 60 ? 'big' : ''; }
  mark(kill, crit) { this.markK = kill ? 1.6 : 1; $('mark').className = kill ? 'kill' : crit ? 'crit' : ''; }
  hurt(from, n) { this.hurtK = clamp(this.hurtK + 0.3 + n / 900); const p = this.g.player, d = this.dirs[this.di = (this.di + 1) % this.dirs.length]; d.a = Math.atan2(from.x - p.pos.x, from.z - p.pos.z); d.k = clamp(n / 600, 0.18, 1); d.t = 1; d.el.style.setProperty('--w', `${24 + 62 * d.k}deg`); d.el.style.setProperty('--r', `${Math.round(100 + 22 * d.k)}px`); d.el.style.setProperty('--h', `${Math.round(5 + 15 * d.k)}px`); }
  /** Marks from the scan: who it is, how much is left of it, and where it is soft. */
  scan(cam, W, H, t) {
    const on = t > 0; if (!on && !this.scanOn) return; this.scanOn = on; const { g } = this, P = g.player; let n = 0; const mark = (at, r, name, k, text, weak) => { const o = this.tags[n]; if (!o) return; const q = this.project(at, cam); if (q.behind || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) return; n++; o.el.className = weak ? 'on weak' : k < 0 ? 'on shard' : 'on'; const z = clamp((r / Math.max(4, at.distanceTo(cam.position))) * H * 1.1, 16, 260); o.el.style.setProperty('--z', `${z.toFixed(0)}px`); o.el.style.transform = `translate(${((q.x + 1) * W) / 2}px,${((1 - q.y) * H) / 2}px)`; o.el.style.opacity = Math.min(1, t * 2); set(o.n, name); set(o.s, text); bar(o.b, Math.max(0, k)); };
    if (on) { const L = g.enemies.alive.filter((e) => e.grow >= 1).sort((a, b) => a.center.distanceToSquared(P.pos) - b.center.distanceToSquared(P.pos)).slice(0, 7); for (const e of L) { const d = e.center.distanceTo(P.pos); mark(e.center, e.radius * 1.5, e.name, e.hp / e.max, `${Math.round(d)} m`, false); if (d < 170) { const at = this.weakAt(e); if (at) mark(at.p, at.r, '', -1, '', true); } } if (g.goals.shards) for (const s of g.goals.shards) if (!s.got && s.p.distanceTo(P.pos) < 260) mark(s.p, 1.4, 'Rift shard', -1, `${Math.round(s.p.distanceTo(P.pos))} m`, false); }
    for (let i = n; i < this.tags.length; i++) if (this.tags[i].el.className) this.tags[i].el.className = '';
  }
  weakAt(e) { const o = (this.wk ??= { p: new THREE.Vector3(), r: 1 }); if (e.ws) { const q = e.ws.find((x) => x.weak); if (!q) return null; o.p.copy(q.p); o.r = q.r; return o; } const w = e.rig.spheres[e.rig.weak]; if (!w) return null; const s = Math.sin(e.yaw), k = Math.cos(e.yaw); o.p.set(e.pos.x + w[0] * k + w[2] * s, e.pos.y + w[1], e.pos.z - w[0] * s + w[2] * k); o.r = w[3]; return o; }
  project(p, cam) { v.copy(p).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); return { x: v.x, y: v.y, behind }; }
  /** Every change makes the browser paint, which weak graphics feel. So on Low the numbers and bars follow fifteen times a second, and only what moves over the picture moves with every picture. */
  render(dt, cam) {
    this.numbers(dt, cam); this.struck(dt); if (this.g.quality.name !== 'low') { this.full(dt, cam); return; } this.due = (this.due ?? 0) + dt; if (this.due < 0.064 && this.due > 0) { this.pin(cam); if (this.scanOn) this.scan(cam, innerWidth, innerHeight, this.g.abilities.arsenal.scanT); return; } const t = this.due; this.due = 1e-6; this.full(t, cam);
  }
  /** The cross that flashes when a shot has hit. */
  struck(dt) { const was = this.markK; this.markK = Math.max(0, was - dt * 6); if (!was && !this.shownK) return; this.shownK = this.markK; $('mark').style.opacity = this.markK; if (this.markK) $('mark').style.transform = `scale(${0.8 + this.markK * 0.5})`; }
  /** Damage numbers. */
  numbers(dt, cam) { const W = innerWidth, H = innerHeight; for (const o of this.nums) { if (o.t > 0.8) continue; o.t += dt; o.p.y += dt * 1.6; const q = this.project(o.p, cam); o.el.style.opacity = q.behind || o.t > 0.8 ? 0 : clamp(1.4 - o.t * 1.7); o.el.style.transform = `translate(${((q.x + 1) * W) / 2}px,${((1 - q.y) * H) / 2}px) scale(${1 + Math.max(0, 0.14 - o.t) * 5})`; } }
  /** The mark over the target, at the edge of the screen when it lies outside. */
  pin(cam) {
    const t = this.pinned; if (!t) return false; const W = innerWidth, H = innerHeight, tag = $('tag'), q = this.project(t, cam); let { x, y } = q, off = false; if (q.behind) { x = -x; y = -Math.abs(y) - 0.5; } const m = Math.max(Math.abs(x) / 0.82, Math.abs(y) / 0.62); if (m > 1 || q.behind) { off = true; x /= Math.max(m, 0.01); y /= Math.max(m, 0.01); }
    tag.style.transform = `translate(${((x + 1) * W) / 2}px,${((1 - y) * H) / 2}px) translate(-50%,-100%)`; if (off) tag.style.setProperty('--r', `${Math.atan2(x * W, y * H)}rad`); if (off !== this.wasOff) { this.wasOff = off; cls(tag, 'off', off); } return off;
  }
  full(dt, cam) {
    const { g } = this, p = g.player, W = innerWidth, H = innerHeight, ab = g.abilities, sv = g.save, G = g.goals;
    this.shown += (sv.credits - this.shown) * Math.min(1, dt * 6); if (Math.abs(this.shown - sv.credits) < 1) this.shown = sv.credits;
    set($('credits'), Math.round(this.shown).toLocaleString('en-US')); set($('rank'), G.rank.name); set($('wins'), `${sv.wins} ${sv.wins === 1 ? 'rift' : 'rifts'} closed`);
    const hk = p.hp / p.st.hp; this.lag = hk > this.lag ? hk : this.lag + (hk - this.lag) * Math.min(1, dt * 2.5); bar(this.hp, hk); bar(this.hl, this.lag); bar(this.en, p.energy / p.st.energy); set($('hpn'), Math.ceil(p.hp).toLocaleString('en-US')); set($('enn'), String(Math.floor(p.energy))); { const C = ab.arsenal.colossus; cls($('vitals'), 'big', C.full); if (C.full) { set($('bign'), Math.ceil(C.hull).toLocaleString('en-US')); bar(document.querySelector('#bigb i'), C.hull / C.max); } } this.scan(cam, W, H, ab.arsenal.scanT); cls($('vitals'), 'low', hk < 0.3 && !ab.arsenal.colossus.full); cls($('vitals'), 'dry', p.energy < 20);
    set($('spd'), String(Math.round(p.vel.length() * 3.6 * (p.mode === 'ground' && p.vel.length() < 2.5 ? 0 : 1)))); set($('alt'), String(Math.max(0, Math.round(p.altitude)))); { const on = p.mode === 'boost', el = $('gas'); cls(el, 'on', on); if (on) { const k = Math.round(p.throttle * 100) / 100; if (this.gas !== k) { this.gas = k; el.style.setProperty('--k', k); cls(el, 'full', k > 0.985); } cls(el, 'slow', p.braking > 0.4); } }
    if (this.keysFor !== g.input.custom) this.labels(); const pad = g.input.pad; for (const s of [...this.sk, ...this.pw]) {
      if (s.id === 'sign') s.cd = g.sign.info[2]; const pow = POWERS[s.id], own = !pow || ab.owns(s.id), full = pow ? ab.cool(s.id) : s.cd, left = ab.cd[s.id] ?? 0; let k = full ? left / full : 0, act = false, ready = false, txt = left > 0 ? (left > 9.5 ? String(Math.round(left)) : left.toFixed(1)) : '';
      if (s.id === 'over') { k = ab.overdrive > 0 ? 0 : 1 - ab.charge; act = ab.overdrive > 0; ready = ab.charge >= 1; txt = act ? ab.overdrive.toFixed(0) : ready ? '' : `${Math.floor(ab.charge * 100)}%`; } else if (s.id === 'missiles') { act = ab.queue > 0 || ab.swapT > 0; if (s.kind !== ab.kind) { s.kind = ab.kind; s.el.querySelector('span').textContent = MISSILES[ab.kind].name; s.el.querySelector('svg')?.replaceWith(document.createRange().createContextualFragment(icon(ab.kind))); } } else if (s.id === 'beam') act = !!p.beam; else if (s.id === 'shield') act = ab.shield > 0; else if (s.id === 'drones') act = ab.droneT > 0; else if (s.id === 'fracture') act = ab.timeT > 0; else if (s.id === 'sing') act = !!ab.well; else if (s.id === 'orbit') act = !!ab.lance; else if (AR.has(s.id)) { act = ab.arsenal.act(s.id); const l = act ? ab.arsenal.left(s.id) : 0; if (l > 0) { txt = l > 9.5 ? String(Math.round(l)) : l.toFixed(1); k = 0; } if (s.id === 'blast') { k = 0; txt = act ? `${Math.floor(ab.arsenal.wind * 100)}%` : ''; ready = ab.arsenal.wind >= 1; } }
      if (s.was > 0 && left <= 0) { s.el.classList.remove('back'); void s.el.offsetWidth; s.el.classList.add('back'); } s.was = left; k = Math.round(k * 100) / 100; if (s.k !== k) { s.k = k; s.i.style.transform = `scaleY(${k})`; } set(s.n, txt); set(s.kb, pad ? PAD[s.key] ?? s.lab : s.lab); cls(s.el, 'act', act); cls(s.el, 'ready', ready); cls(s.el, 'off', !own);
    }
    // crosshair opens with movement and fire, and closes on a target
    { const c = $('cross'), gap = 9 + Math.min(12, p.vel.length() * 0.14) + (ab.fireT > 0.04 ? 5 : 0) - (p.target ? 3 : 0) - ab.arsenal.wind * 7; this.gap = (this.gap ?? 9) + (gap - (this.gap ?? 9)) * Math.min(1, dt * 14); c.style.setProperty('--g', this.gap.toFixed(1)); cls(c, 'on', !!p.target); }
    this.hurtK = Math.max(0, this.hurtK - dt * 1.3); $('hurt').style.opacity = Math.max(this.hurtK, hk < 0.3 ? 0.4 + 0.2 * Math.sin(performance.now() * 0.006) : 0) * (0.4 + 0.6 * sv.opt.flash); for (const d of this.dirs) if (d.t > 0) { d.t = Math.max(0, d.t - dt * 0.8); d.el.style.opacity = Math.min(1, d.t * 1.7); d.el.style.transform = `rotate(${Math.PI + p.yaw - d.a}rad) scale(${1 + 0.12 * Math.max(0, d.t - 0.8) * 5})`; }
    cls($('helmet'), 'on', p.fp); if (this.subT > 0 && (this.subT -= dt) <= 0) $('subs').className = ''; if (this.bossT > 0 && (this.bossT -= dt) <= 0) { $('boss').className = ''; this.root.classList.remove('cine'); }
    // the readouts trail the helmet a little, so they feel mounted in it rather than painted on the glass
    if (g.quality.name !== 'low' && sv.opt.shake > 0 && dt > 0) { const m = p.suit.motion, k = Math.min(1, dt * 8), tx = clamp((this.yaw0 ?? p.yaw) - p.yaw, -0.2, 0.2) / dt, ty = clamp((this.pit0 ?? p.pitch) - p.pitch, -0.2, 0.2) / dt; this.yaw0 = p.yaw; this.pit0 = p.pitch; this.sx += (clamp(-tx * 3.2 + m.a.l * 0.12, -16, 16) - this.sx) * k; this.sy += (clamp(-ty * 3.2 + p.dip.x * 26 + m.a.u * 0.1, -14, 14) - this.sy) * k; const t = `${this.sx.toFixed(1)}px ${this.sy.toFixed(1)}px`; if (t !== this.st) { this.st = t; for (const e of this.clusters) e.style.translate = t; } }
    $('chill').style.opacity = Math.min(1, ab.timeT * 2); $('surge').style.opacity = ab.overdrive > 0 ? Math.min(0.8, ab.overdrive) : 0;
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) $('say').className = ''; if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').className = ''; if (this.edgeT > 0 && (this.edgeT -= dt) <= 0) this.hint('');
    { const c = $('combo'); cls(c, 'on', ab.combo >= 5); if (ab.combo >= 5) { set(c.children[0], String(ab.combo)); bar(c.children[2].firstChild, ab.comboT / 3.5); } }
    { const b = $('banner'); if (this.bannerT > 0) { if ((this.bannerT -= dt) <= 0) b.className = ''; } else if (this.banners.length && (this.gapT = (this.gapT ?? 0) - dt) <= 0) { const [a, t, pay] = this.banners.shift(); b.children[0].textContent = a; b.children[1].textContent = t; b.children[2].textContent = pay ? `+${pay.toLocaleString('en-US')}` : ''; b.className = 'on'; this.bannerT = 3; this.gapT = 0.35; } }
    // objective tag, pinned to the screen edge when off screen
    const d = g.director, foes = d.foes.filter((e) => !e.dead), tag = $('tag'); let t = d.marker, name = d.state !== 'wait' ? 'Rift' : d.call ? 'Call for help' : 'Rift, waiting';
    if (G.run) { t = G.rings[G.run.i]; name = `Ring ${G.run.i + 1} of ${G.rings.length}`; }
    else if (foes.length) { const e = d.lead ?? foes.reduce((a, b) => (a.center.distanceToSquared(p.pos) < b.center.distanceToSquared(p.pos) ? a : b)); t = v.copy(e.center).setY(e.pos.y + e.height + 1).clone(); name = e.name + (foes.length > 1 && !d.lead ? ` (${foes.length})` : ''); }
    if (g.lock.e && foes.length && !G.run) t = null; // it already has its frame
    const st = g.story.marker; if (st && !foes.length) { t = st.p; name = st.name; }
    const ev = g.events.marker, foe = name; if (ev) { t = ev.p; name = ev.name; } else if (!foes.length && !st) { const c = g.calls.marker; if (c && (!t || c.p.distanceToSquared(p.pos) < t.distanceToSquared(p.pos) * 2 || p.pos.distanceTo(c.p) < 160)) { t = c.p; name = c.name; } }
    tag.style.display = t ? 'block' : 'none'; this.pinned = t ?? null; if (t) { this.pin(cam); set(tag.children[0], name); set(tag.children[1], `${Math.round(t.distanceTo(p.pos))} m`); }
    $('threat').style.display = foes.length && !G.run ? 'block' : 'none'; if (foes.length) { const boss = foes.some((e) => e.boss); cls($('threat'), 'boss', boss); this.tlag = d.hp > this.tlag ? d.hp : this.tlag + (d.hp - this.tlag) * Math.min(1, dt * 3); set($('tname'), (d.type === 'surge' ? `Rift surge, wave ${d.wave} of 3` : boss ? ((e) => `${e.name}${e.broken > 0 ? ', off balance' : ''}`)(foes.find((e) => e.boss)) : new Set(d.foes.map((e) => e.type)).size > 1 ? `${d.label} (${foes.length})` : foe)); bar(this.th, d.hp); bar(this.tl, this.tlag); }
    { const t = this.hintT || (this.tick % 6 === 0 ? (this.moveT = ab.melee.hint()) : this.moveT) || ''; set($('hint'), t); } this.warnings(cam); this.goalsPanel(G);
    const slow = g.quality.name === 'low'; ++this.tick; if (slow || this.tick % 2 === 0) this.compass(p, foes, d, G); if (this.tick % (slow ? 2 : 3) === 1) this.drawMap(p, foes, d, G); if (this.tick % 20 === 0) set($('perf'), sv.opt.fps ? `${Math.round(g.quality.fps)} fps` : '');
  }
  /** Arrows round the crosshair for anything about to hit from outside the view, plus the hunter count. */
  warnings(cam) {
    const { g } = this, H = g.shots.hunters, P = g.player.pos; let n = 0;
    const show = (p, kind, k) => { if (n >= this.arrows.length) return; v.copy(p).applyMatrix4(cam.matrixWorldInverse); const front = v.z < 0 && Math.abs(v.x / v.z) < 0.75 && Math.abs(v.y / v.z) < 0.45; if (front) return; const el = this.arrows[n++], a = Math.atan2(v.x, v.y); el.style.transform = `rotate(${a}rad) translateY(${-118 - 40 * k}px) scale(${1.35 - 0.6 * k})`; el.style.opacity = 1 - 0.55 * k; cls(el, 'tell', kind); };
    for (const o of H) show(o.p, false, clamp(o.p.distanceTo(P) / 110)); for (let i = 0; i < this.arrows.length; i++) cls(this.arrows[i], 'on', i < n);
    const L = $('lock'), near = H.length ? H[0].p.distanceTo(P) : 0; cls(L, 'on', H.length > 0); cls(L, 'hot', H.length > 0 && near < 22); if (H.length) { set(L.children[0], H.length === 1 ? 'Hunter on you' : `${H.length} hunters on you`); set(L.children[1], `${Math.round(near)} m`); }
  }
  goalsPanel(G) {
    const el = $('goals'), L = G.lesson, R = G.run, E = this.g.events, SP = this.g.story.panel ?? this.g.modes.panel;
    if (E.own?.panel) return E.own.panel(el, this); if (E.kind) { const key = `e${E.kind}${E.saved}${E.lost}`; if (this.contractKey !== key) { this.contractKey = key; el.innerHTML = E.kind === 'pods' ? `<h4>Escape pods</h4><div class="goal now"><b>${E.saved} of ${E.count} saved</b><span>Fly into each pod before it lands${E.lost ? `. ${E.lost} lost` : ''}</span></div>` : '<h4>Courier drone</h4><div class="goal now"><b>Run it down</b><span>Boost and touch it before time runs out</span><div class="bar"><i></i></div></div>'; } if (E.kind === 'runner') bar(el.querySelector('i'), E.t / 55); return; }
    if (SP && !R) { const ch = this.g.story.ch, key = `s${SP[0]}|${SP[1]}`; if (this.contractKey !== key) { this.contractKey = key; el.innerHTML = `<h4>${ch ? ch.name : 'Challenge'}</h4><div class="goal now"><b>${SP[0]}</b><span>${SP[1]}</span><div class="bar"><i></i></div></div>`; } bar(el.querySelector('i'), SP[2]); return; }
    if (R) { const next = G.par.findIndex((x) => R.t <= x), key = 'run'; if (this.contractKey !== key) { this.contractKey = key; el.innerHTML = '<h4>Sky run</h4><div class="time"></div><small></small>'; } set(el.children[1], R.t.toFixed(1)); set(el.children[2], next < 0 ? 'Finish the course' : `${['Gold', 'Silver', 'Bronze'][next]} until ${G.par[next].toFixed(1)} s`); return; }
    if (L) { const key = 'l' + G.g.save.tut; if (this.contractKey !== key) { this.contractKey = key; el.innerHTML = `<h4>Flight training, ${G.g.save.tut + 1} of 7</h4><div class="goal now"><b>${L.t}</b><span>${L.k.replace(/\{(\w+)\}/g, (_, c) => this.g.input.label(c))}</span><div class="bar"><i></i></div></div><small>Skip training from the pause menu (Esc)</small>`; } bar(el.querySelector('i'), G.lk ?? 0); return; }
    const a = G.active, key = a.map((c) => c.id + Math.floor(G.value(c))).join(); if (this.contractKey === key) return; this.contractKey = key;
    el.innerHTML = a.length ? `<h4>Contracts</h4>${a.map((c) => `<div class="goal"><b>${c.desc}</b><em>${Math.floor(G.value(c))}/${c.n}</em><div class="bar"><i style="transform:scaleX(${G.value(c) / c.n})"></i></div></div>`).join('')}` : '<h4>All contracts complete</h4>';
  }
  /** Heading strip: where the fight, the gate and the sky run are without looking at the map. */
  compass(p, foes, d, G) {
    const c = this.comp, W = 520, k = W / 2.1, x = (a) => W / 2 + Math.atan2(Math.sin(a), Math.cos(a)) * k, head = -p.yaw; c.clearRect(0, 0, W, 44); c.textAlign = 'center'; c.lineWidth = 2;
    for (let i = 0; i < 24; i++) { const X = x((i / 24) * TAU - head), e = 1 - Math.abs(X - W / 2) / (W / 2); if (e <= 0) continue; c.globalAlpha = Math.min(1, e * 2.2); if (i % 6 === 0) { c.font = '700 19px "Saira Condensed"'; c.fillStyle = '#f3efe6'; c.fillText('NESW'[i / 6], X, 19); } else { c.fillStyle = '#ffffff90'; c.fillRect(X - 1, i % 3 ? 11 : 7, 2, i % 3 ? 5 : 10); } }
    const mark = (q, col, shape) => { const X = x(Math.atan2(q.x - p.pos.x, -(q.z - p.pos.z)) - head), cx = clamp(X, 8, W - 8); c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); if (shape === 'o') c.arc(cx, 33, 5, 0, 7); else if (shape === 'd') { c.moveTo(cx, 25); c.lineTo(cx + 7, 33); c.lineTo(cx, 41); c.lineTo(cx - 7, 33); } else { c.moveTo(cx, 41); c.lineTo(cx + 7, 27); c.lineTo(cx - 7, 27); } c.fill(); };
    mark({ x: 0, z: 0 }, '#8fd6ff', 'o'); if (G.rings?.length) mark(G.run ? G.rings[G.run.i] : G.rings[0], G.run ? '#ffffff' : '#a5e08a', 'o'); if (d.marker) mark(d.marker, '#e3b04b', 'd'); for (const q of this.g.events.all) mark(q, '#ffc46a', 'd'); { const s = this.g.story.marker; if (s) mark(s.p, '#5aff9a', 'd'); const c = this.g.calls.marker; if (c) mark(c.p, '#ffb24a', 'd'); } for (const e of foes) mark(e.pos, '#ff5a45', 'v'); c.globalAlpha = 1;
  }
  drawMap(p, foes, d, G) {
    const c = this.map, R = 95, z = 0.72, b = this.base; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 190, 190); c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.clip(); c.fillStyle = '#0d1418'; c.fillRect(0, 0, 190, 190);
    c.translate(R, R); c.rotate(p.yaw); c.scale(z / b.k, z / b.k); c.globalAlpha = 0.85; c.drawImage(b.canvas, (-b.half - p.pos.x) * b.k, (-b.half - p.pos.z) * b.k); c.restore();
    const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), at = (x, y) => { const dx = x - p.pos.x, dy = y - p.pos.z; return [(dx * cs - dy * sn) * z, (dx * sn + dy * cs) * z]; };
    c.save(); c.beginPath(); c.arc(R, R, R - 2, 0, 7); c.clip(); c.strokeStyle = '#ffffff24'; c.lineWidth = 1; c.beginPath(); c.arc(R, R, R * 0.5, 0, 7); c.stroke(); c.fillStyle = '#ffffff10'; c.beginPath(); c.moveTo(R, R); c.arc(R, R, R, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); c.fill();
    if (G.run) { c.strokeStyle = '#ffffffb0'; c.lineWidth = 2; c.beginPath(); G.rings.slice(G.run.i, G.run.i + 4).forEach((q, i) => { const [X, Y] = i || 1 ? at(q.x, q.z) : [0, 0]; if (i) c.lineTo(R + X, R + Y); else { c.moveTo(R, R); c.lineTo(R + X, R + Y); } }); c.stroke(); } c.restore();
    const dot = (x, y, col, r, pin = true) => { let [X, Y] = at(x, y); const l = Math.hypot(X, Y); if (l > R - 9) { if (!pin) return; X *= (R - 9) / l; Y *= (R - 9) / l; } c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.arc(R + X, R + Y, r, 0, 7); c.fill(); c.stroke(); };
    for (const s of G.shards) if (!s.got) dot(s.p.x, s.p.z, '#d9b3ff', 3, false); dot(0, 0, '#8fd6ff', 4); { const b = this.g.world.base; if (b) dot(b.at.x, b.at.z, '#f3efe6', 4); } if (!G.run && G.rings.length) dot(G.rings[0].x, G.rings[0].z, '#a5e08a', 4); if (d.marker) dot(d.marker.x, d.marker.z, '#e3b04b', 6); for (const q of this.g.events.all) dot(q.x, q.z, '#ffc46a', 5); { const s = this.g.story.marker; if (s) dot(s.p.x, s.p.z, '#5aff9a', 6); } for (const e of foes) dot(e.pos.x, e.pos.z, '#ff5a45', e.solid ? 6 : 4);
    c.strokeStyle = '#ffffff55'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.stroke(); const n = p.yaw - Math.PI / 2; c.fillStyle = '#f3efe6'; c.font = '700 14px "Saira Condensed"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', R + Math.cos(n) * (R - 11), R + Math.sin(n) * (R - 11));
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.beginPath(); c.moveTo(R, R - 9); c.lineTo(R + 6, R + 7); c.lineTo(R, R + 3.5); c.lineTo(R - 6, R + 7); c.closePath(); c.fill(); c.stroke();
  }
}
