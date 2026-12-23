import { UPGRADES, SKINS, WORLDS, POWERS, ENEMY, TRAITS, upgradeCost } from '../config.js';
import { store, wipe } from '../core/save.js';
import { CONTRACTS, MEDALS } from '../game/goals.js';
import { icon } from './icons.js';
const el = document.getElementById('menu'), hex = (h) => '#' + h.toString(16).padStart(6, '0'), n = (x) => x.toLocaleString('en-US');
const KEYS = {
  Move: [['W A S D', 'Move', 'Left stick'], ['Mouse', 'Look and steer', 'Right stick'], ['Space', 'Jump, again to hover', 'A'], ['Space / C', 'Climb / descend', 'A / B held'], ['Shift', 'Sprint, or boost in flight', 'Push stick fully'], ['F', 'Flight on / off', 'Y'], ['X, or A A, D D', 'Dodge', 'B'], ['Z (hold)', 'Look behind you', '']],
  Fight: [['Left click', 'Pulse shots', 'RT'], ['Right click', 'Nova beam', 'LT'], ['Q', 'Homing missiles', 'LB'], ['E', 'Ground slam', 'RB'], ['V', 'Lunging strike', 'X'], ['T', 'Aegis shield, late to parry', 'L3'], ['R', 'Overdrive when charged', 'R3'], ['1 to 5', 'Powers', 'D-pad']],
  Menus: [['B', 'Workshop', ''], ['M', 'Multiverse map', 'Back'], ['Esc', 'Pause', 'Start']],
};
const TABS = [['pause', 'Pause'], ['contracts', 'Contracts'], ['guide', 'Monsters'], ['shop', 'Workshop'], ['verse', 'Multiverse'], ['settings', 'Settings'], ['controls', 'Controls']];

/** Field guide: what each species does and what beats it. */
const GUIDE = {
  skitter: ['Runs in packs and pounces.', 'It crouches and flashes red first. Step aside, or fly.'], stinger: ['Dives after you in turns and follows your path.', 'Pull it past a building and turn. One wall kills it.'],
  harrower: ['Fires a harpoon and reels you in.', 'The red line shows the shot. If you are caught, dodge or go round a corner to cut the chain.'], warden: ['Shields every monster near it and scatters mines.', 'Kill it first. Lunging strikes go through its shield. Mines can be shot.'],
  gorehorn: ['Charges in a straight line.', 'Wait for the red lane with a wall behind you, then dodge. Hitting the wall stuns it.'], siege: ['Launches a salvo of hunters.', 'Let hunters get close, then turn hard round a building. You can also shoot them or dodge late. Aim for the rack on its back.'],
  drake: ['Fires volleys, launches hunters and dives.', 'The dive follows you. Lead it into a building to stun it.'], brute: ['Slams the ground and throws boulders.', 'Leave the red circle. Boulders can be shot.'],
  wraith: ['Charges up a fan of five shots, and blinks away when hurt.', 'Dodge as it fires, or raise Aegis late to send shots back.'], titan: ['Boss. Slams, hunters and a sweeping ray.', 'Aim for the head. Break the ray with a building.'],
  leviathan: ['Boss. Circles, launches hunters from its back, fires a ray and rams.', 'When it comes for you, fly close to a tower and turn. It hits the tower and takes extra damage.'],
};
export class Menu {
  constructor(game) {
    this.g = game; this.tab = 'systems'; el.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) this.act(b.dataset.do, b.dataset.id); }); el.addEventListener('input', (e) => this.option(e.target));
    el.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && b !== this.over) game.sound.play('tick'); this.over = b; });
  }
  hide() { el.className = ''; el.innerHTML = ''; this.page = null; }
  show(page) {
    const same = this.page === page, top = el.scrollTop, act = document.activeElement?.dataset, key = act?.do && `[data-do="${act.do}"]${act.id ? `[data-id="${act.id}"]` : ''}`; this.page = page; el.className = `on p-${page}`; const title = this.g.state === 'title';
    const tabs = page === 'title' ? '' : `<nav>${TABS.filter(([k]) => k !== 'pause' || !title).map(([k, t]) => `<button data-do="${k}" class="${k === page ? 'cur' : ''}" ${k === page ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;
    el.innerHTML = `<div class="page ${same ? '' : 'in'}">${tabs}${this[page]()}</div>`; el.scrollTop = same ? top : 0; if (same && key) el.querySelector(key)?.focus();
  }
  back() { return this.g.state === 'title' ? '<button class="go" data-do="title">Back</button>' : '<button class="go" data-do="play">Back to the world</button>'; }
  title() {
    const s = this.g.save, first = !s.wins && !s.tut;
    return `<h1>Riftward</h1><p class="lead">Rifts are opening across six worlds. Fly the suit, close every one of them, and spend the bounty on a better suit.</p>
      <div class="big"><button class="go" data-do="play">${first ? 'Start training' : 'Continue'}</button>${first ? '<button data-do="skipplay">Skip training</button>' : ''}<button data-do="verse">Choose a world</button><button data-do="shop">Workshop</button><button data-do="contracts">Contracts</button><button data-do="guide">Monsters</button><button data-do="settings">Settings</button><button data-do="controls">Controls</button></div>
      ${first ? '' : `<div class="stats"><span><b>${this.g.goals.rank.name}</b>rank</span><span><b>${s.wins}</b>rifts closed</span><span><b>${n(s.credits)}</b>credits</span></div>`}${this.gpu()}`;
  }
  gpu() { const q = this.g.quality; return q.integrated ? `<p class="note">Running on ${q.gpuName}, which is integrated graphics. Quality is set to low so it stays smooth.</p>` : ''; }
  pause() {
    const G = this.g.goals, w = this.g.world; return `<h2>Paused</h2><div class="row"><button class="go" data-do="play">Resume</button><button data-do="full">${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button>${G.lesson ? '<button data-do="skip">Skip training</button>' : ''}</div>
      <div class="card"><h3>${w.def.name}</h3><p>${w.def.tag}</p><div class="stats"><span><b>${G.shards.filter((x) => x.got).length} / 10</b>rift shards</span><span><b>${this.g.save.runs[w.id] ? this.g.save.runs[w.id].toFixed(2) + ' s' : 'Not flown'}</b>best sky run</span><span><b>x${w.def.threat.toFixed(1)}</b>bounty</span></div></div>
      <h3>Next contracts</h3>${this.contractList(G.active)}`;
  }
  contractList(list) { const G = this.g.goals; return `<div class="list">${list.map((c) => { const d = this.g.save.done.includes(c.id), k = G.value(c); return `<div class="item ct ${d ? 'done' : ''}"><b>${c.name}</b><span>${c.desc}</span><em>${d ? icon('check') : n(c.pay)}</em><div class="bar"><i style="transform:scaleX(${d ? 1 : k / c.n})"></i></div><small>${d ? 'Complete' : `${n(Math.floor(k))} of ${n(c.n)}`}</small></div>`; }).join('')}</div>`; }
  contracts() { const R = this.g.goals.rank, d = this.g.save.done; return `<h2>Contracts</h2><p>${d.length} of ${CONTRACTS.length} complete. Rank: <b>${R.name}</b>. ${R.next > d.length ? `${R.next - d.length} more for the next rank.` : ''}</p>${this.contractList([...CONTRACTS].sort((a, b) => d.includes(a.id) - d.includes(b.id)))}<div class="row">${this.back()}</div>`; }
  guide() { const s = this.g.save.stats, T = TRAITS[this.g.world.id]; return `<h2>Monsters</h2><p>Every attack has a warning, and every chase can be broken. In ${this.g.world.def.name} they are <b>${T.name}</b>: ${T.tip.toLowerCase()}.</p><div class="list">${Object.entries(GUIDE).map(([k, [a, b]]) => `<div class="item gd"><b>${ENEMY[k].name}</b><em>${s[k] ? `${n(s[k])} defeated` : 'Not defeated yet'}</em><span>${a}</span><span class="how">${b}</span></div>`).join('')}</div><div class="row">${this.back()}</div>`; }
  shop() {
    const s = this.g.save, t = this.tab, tabs = [['systems', 'Systems'], ['powers', 'Powers'], ['finish', 'Finish']].map(([k, x]) => `<button data-do="sub" data-id="${k}" class="${t === k ? 'cur' : ''}">${x}</button>`).join(''), price = (c) => (s.credits < c ? `${n(c)}<small>${n(c - s.credits)} short</small>` : n(c)); let body;
    if (t === 'systems') body = Object.entries(UPGRADES).map(([k, u]) => { const l = s.up[k], c = upgradeCost(k, l), m = l >= u.max; return `<div class="item up">${icon(k)}<b>${u.name}</b><span>${u.desc}</span><div class="pips" role="img" aria-label="Level ${l} of ${u.max}">${Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div><button data-do="buy" data-id="${k}" ${m || s.credits < c ? 'disabled' : ''}>${m ? 'Maxed' : price(c)}</button></div>`; }).join('');
    else if (t === 'powers') body = Object.entries(POWERS).map(([k, p], i) => { const own = s.powers.includes(k); return `<div class="item up">${icon(k)}<b>${p.name}<kbd>${i + 1}</kbd></b><span>${p.desc}</span><span class="fine">${p.cd} s cooldown, ${p.energy} energy</span><button data-do="power" data-id="${k}" ${own || s.credits < p.cost ? 'disabled' : ''}>${own ? 'Owned' : price(p.cost)}</button></div>`; }).join('');
    else body = `<div class="skins">${Object.entries(SKINS).map(([k, x]) => { const own = s.skins.includes(k); return `<button data-do="skin" data-id="${k}" class="${s.skin === k ? 'cur' : ''}" ${!own && s.credits < x.cost ? 'disabled' : ''}><i style="background:linear-gradient(115deg,${hex(x.c[0])} 58%,${hex(x.c[1])} 58% 82%,${hex(x.c[3])} 82%)"></i><b>${x.name}</b><span>${s.skin === k ? 'Worn' : own ? 'Owned' : price(x.cost)}</span></button>`; }).join('')}</div>`;
    return `<h2>Workshop</h2><p class="cash"><b>${n(s.credits)}</b> credits</p><div class="sub">${tabs}</div><div class="list">${body}</div><div class="row">${this.back()}</div>`;
  }
  verse() { const s = this.g.save; return `<h2>Multiverse</h2><p>Tougher worlds pay more. Traveling ends the current fight.</p><div class="worlds">${Object.entries(WORLDS).map(([k, w]) => { const here = this.g.world?.id === k, t = s.runs[k]; return `<button class="world ${here ? 'cur' : ''}" data-do="travel" data-id="${k}" style="background-image:linear-gradient(transparent 30%,rgba(5,9,12,.92)),url(${import.meta.env.BASE_URL}assets/worlds/${k}.jpg)"><b>${w.name}</b><span>${here ? 'You are here' : w.tag}</span><span class="fine">Bounty x${w.threat.toFixed(1)}. ${TRAITS[k].name} monsters. Shards ${(s.shards[k] ?? []).length}/10. ${t ? `Sky run ${t.toFixed(1)} s` : 'Sky run not flown'}</span></button>`; }).join('')}</div><div class="row">${this.back()}</div>`; }
  settings() {
    const o = this.g.save.opt, q = this.g.quality, range = (k, t, a, b, st, f) => `<label for="o-${k}">${t}</label><span class="rng"><input id="o-${k}" type="range" min="${a}" max="${b}" step="${st}" value="${o[k]}"><output>${f(o[k])}</output></span>`, tick = (k, t) => `<label for="o-${k}">${t}</label><input id="o-${k}" type="checkbox" ${o[k] ? 'checked' : ''}>`; this.fmt = { sens: (x) => x.toFixed(2), volume: pct, music: pct, shake: pct, fov: (x) => `${x}°`, hud: pct };
    return `<h2>Settings</h2><h3>Picture</h3><div class="opts"><label for="o-quality">Graphics</label><select id="o-quality">${['auto', 'low', 'medium', 'high'].map((x) => `<option value="${x}" ${o.quality === x ? 'selected' : ''}>${x === 'auto' ? `Auto (${q.integrated ? 'low' : 'high'})` : x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select>${range('fov', 'Field of view', 55, 85, 1, this.fmt.fov)}${range('shake', 'Camera shake', 0, 1, 0.1, pct)}${range('hud', 'Interface size', 0.8, 1.3, 0.05, pct)}${tick('numbers', 'Damage numbers')}</div>
      <h3>Controls</h3><div class="opts">${range('sens', 'Look speed', 0.3, 2.5, 0.05, this.fmt.sens)}${tick('invert', 'Invert look')}</div><h3>Sound</h3><div class="opts">${range('volume', 'Volume', 0, 1, 0.05, pct)}${range('music', 'Music', 0, 1, 0.05, pct)}</div>${this.gpu()}
      <div class="row">${this.back()}<button data-do="full">${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}</button><button data-do="wipe">${this.sure ? 'Click again to erase everything' : 'Erase saved progress'}</button></div>`;
  }
  controls() { return `<h2>Controls</h2><p>A controller works too. Plug it in and press any button.</p><div class="keys"><div class="kh"><span>Action</span><span>Keyboard and mouse</span><span>Controller</span></div>${Object.values(KEYS).flat().map(([k, d, p]) => `<div><span>${d}</span><b>${k}</b><b>${p}</b></div>`).join('')}</div><div class="row">${this.back()}</div>`; }
  act(a, id) {
    const { g } = this, s = g.save; g.sound.start(); if (a !== 'wipe') this.sure = false; if (!['buy', 'power', 'skin', 'play'].includes(a)) g.sound.play('click');
    if (a === 'play') g.play(); else if (a === 'skipplay') { g.goals.skip(); g.play(); } else if (TABS.some(([k]) => k === a) || a === 'title') g.menuPage(a);
    else if (a === 'sub') { this.tab = id; this.show('shop'); } else if (a === 'skip') { g.goals.skip(); g.play(); }
    else if (a === 'full') { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}).then(() => this.page && this.show(this.page)); }
    else if (a === 'travel') { if (id !== g.world.id) g.travel(id); else g.play(); }
    else if (a === 'buy') { const c = upgradeCost(id, s.up[id]); if (s.credits >= c && s.up[id] < UPGRADES[id].max) { s.credits -= c; s.up[id]++; const o = g.player.st; g.player.st = g.player.stats(); g.player.hp += g.player.st.hp - o.hp; g.sound.play('buy'); store(s); this.show('shop'); } }
    else if (a === 'power') { const p = POWERS[id]; if (!s.powers.includes(id) && s.credits >= p.cost) { s.credits -= p.cost; s.powers.push(id); g.sound.play('power'); store(s); this.show('shop'); } }
    else if (a === 'skin') { if (!s.skins.includes(id)) { if (s.credits < SKINS[id].cost) return; s.credits -= SKINS[id].cost; s.skins.push(id); } s.skin = id; g.player.suit.setSkin(id); g.sound.play('buy'); store(s); this.show('shop'); }
    else if (a === 'wipe') { if (!this.sure) { this.sure = true; this.show('settings'); } else { this.sure = false; wipe(s); g.player.suit.setSkin(s.skin); g.travel('prime'); } }
  }
  option(t) { const k = t.id?.slice(2), o = this.g.save.opt; if (!(k in o)) return; o[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value; store(this.g.save); const out = t.parentElement.querySelector('output'); if (out && this.fmt?.[k]) out.textContent = this.fmt[k](o[k]); if (k === 'volume') this.g.sound.setVolume(o.volume); if (k === 'music') this.g.sound.setMusic(o.music); if (k === 'quality') this.g.setQuality(); if (k === 'hud') document.documentElement.style.setProperty('--hud', o.hud); }
  /** Controller: move between buttons and press them. */
  pad(dir, press, back) {
    const list = [...el.querySelectorAll('button:not(:disabled),input,select')]; if (!list.length) return; const cur = document.activeElement, i = list.indexOf(cur);
    if (back) { if (this.g.state === 'title') { if (this.page !== 'title') this.g.menuPage('title'); } else this.g.play(); return; } if (press) { (i >= 0 ? cur : list[0]).click(); return; }
    if (i < 0) { list[0].focus(); return; } const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; if (cur.type === 'range' && dir[0]) { cur.value = +cur.value + dir[0] * cur.step; this.option(cur); return; } let best = null, bd = 1e9;
    for (const b of list) { if (b === cur) continue; const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, f = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); if (f > 4 && f + side * 1.8 < bd) { bd = f + side * 1.8; best = b; } } best?.focus(); best?.scrollIntoView({ block: 'nearest' }); this.g.sound.play('tick');
  }
}
const pct = (x) => `${Math.round(x * 100)}%`;
