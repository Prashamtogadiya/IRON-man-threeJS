import { has } from '../core/depot.js';
import { SQUADS, WORLDS } from '../config.js';
import { store } from '../core/save.js';
import { rng } from '../core/util.js';
/** Rules that change a daily run. */
export const RULES = {
  glass: ['Glass suits', 'Everyone takes double damage, you included'], fists: ['Bare hands', 'Fists do three times the damage, guns half'], giants: ['Thick hides', 'Monsters have half again as much health and pay for it'], storm: ['Storm front', 'Heavy storm, and your energy returns faster'], quick: ['Short fuse', 'Everything hits you harder, but Overdrive fills twice as fast'],
};
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** The same challenge all day. It is worked out from the date on this computer; nothing is downloaded. */
export function daily(day = today()) { let h = 7; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0; const r = rng(h), pick = (l) => l[Math.floor(r() * l.length)], world = pick(Object.keys(WORLDS)), pool = Object.keys(WORLDS[world].bias).filter((k) => k !== 'surge'), waves = []; while (waves.length < 4) { const k = pick(pool); if (waves.at(-1) !== k) waves.push(k); } waves.push(pick(WORLDS[world].boss)); return { day, world, rule: pick(Object.keys(RULES)), waves, pay: Math.round((1500 * (0.7 + WORLDS[world].threat * 0.5)) / 50) * 50 }; }

/** Endless waves and the daily challenge. Time trials are the sky runs: this only takes you to the start. */
export class Modes {
  constructor(game) { this.g = game; this.kind = null; }
  get active() { return !!this.kind; }
  rule(k) { return this.kind === 'daily' && this.D.rule === k; }
  start(kind, world = this.g.world.id) { const { g } = this; if (!g.cast.every(has)) return g.when(g.cast, () => this.start(kind, world)); g.story.stop(true); this.stop(true); this.D = kind === 'daily' ? daily() : null; this.want = kind; if (this.D) world = this.D.world; if (g.world.id !== world) g.travel(world); else { g.respawn(); g.play(); this.begin(); } }
  begin() {
    const k = this.want, { g } = this; if (!k) return; this.want = null; g.save.tut = 99; g.director.reset(1e9); if (k === 'trial') { const G = g.goals, a = G.rings[0], b = G.rings[1], P = g.player, d = b.clone().sub(a).normalize(); P.pos.copy(a).addScaledVector(d, -34); P.pos.y = Math.max(P.pos.y, g.physics.height(P.pos.x, P.pos.z) + 3); if (!g.physics.clear(P.pos, a)) P.pos.copy(a).addScaledVector(d, -12); P.prev.copy(P.pos); P.char.teleport(P.pos); P.vel.set(0, 0, 0); P.mode = 'hover'; P.grounded = false; P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.asin(d.y); g.view = null; g.director.reset(45); g.hud.say('Time trial', `Gold ${G.par[0].toFixed(1)} s. The clock starts at the first ring`); return; }
    this.kind = k; this.wave = 0; this.rest = 3.5; this.t = 0; this.earned = 0; if (this.D) { const [n, x] = RULES[this.D.rule]; g.hud.boss(n, x); if (this.D.rule === 'storm') { g.world.hours.storm = g.world.hours.to = 1; } } else g.hud.boss('Survival', 'How many waves can you last?');
  }
  stop(quiet) { this.want = null; if (!this.kind) return; this.kind = null; this.g.enemies.clear(); this.g.director.reset(10); if (!quiet) this.g.hud.say('Challenge left', ''); }
  /** Waves grow: one squad, then two at once, with a boss every sixth. */
  squads(n) { const { bias, boss } = this.g.world.def, pool = Object.keys(bias).filter((k) => k !== 'surge'), at = () => pool[Math.floor(Math.random() * pool.length)]; if (n % 6 === 0) return [boss[(n / 6 - 1) % boss.length], ...(n > 6 ? [at()] : [])]; return [at(), ...(n > 3 ? [at()] : []), ...(n > 9 ? [at()] : [])]; }
  step(dt) {
    if (!this.kind) return; const { g } = this, D = g.director; this.t += dt; if (D.state !== 'calm') return; D.t = 1e9; if (this.wave && !this.paid) { this.paid = true; if (this.kind === 'survive') { const pay = Math.round(90 * this.wave * g.world.def.threat); this.earned += pay; g.save.credits += pay; g.hud.toast(`Wave ${this.wave} cleared  +${pay}`, true); g.hud.cash(); const b = g.save.best; if (this.wave > (b[g.world.id] ?? 0)) { b[g.world.id] = this.wave; g.goals.high('waves', this.wave); } store(g.save); } else if (this.wave >= this.D.waves.length) return this.won(); }
    if ((this.rest -= dt) > 0 || g.player.dead > 0) return; this.rest = 4; this.paid = false; this.wave++; const list = this.kind === 'daily' ? [this.D.waves[this.wave - 1]] : this.squads(this.wave); D.open(list[0]); if (list.length > 1) { D.waves[0] = list.flatMap((k) => D.grown(SQUADS[k][2])); g.hud.say(`Wave ${this.wave}`, list.map((k) => SQUADS[k][0]).join(', '), true); }
  }
  won() { const { g } = this, first = g.save.daily !== this.D.day, pay = first ? this.D.pay : Math.round(this.D.pay * 0.2); g.save.daily = this.D.day; g.save.credits += pay; if (first) g.goals.bump('dailies'); store(g.save); this.kind = null; g.sound.play('win'); g.hud.cash(); g.hud.banner('Daily challenge complete', first ? 'See you tomorrow' : 'Played again', pay); g.director.reset(14); }
  /** Falling ends the run. */
  fell() { if (!this.kind) return; const { g } = this, k = this.kind; this.kind = null; g.director.reset(12); setTimeout(() => g.hud.boss(k === 'daily' ? 'Challenge failed' : `Wave ${this.wave}`, k === 'daily' ? 'You can try again today' : `Best in ${g.world.def.name}: ${g.save.best[g.world.id] ?? 0} waves cleared. Earned ${this.earned.toLocaleString('en-US')}`), 300); }
  get panel() { if (!this.kind) return null; const D = this.g.director, n = this.kind === 'daily' ? ` of ${this.D.waves.length}` : ''; return [this.kind === 'daily' ? RULES[this.D.rule][0] : 'Survival', D.state === 'calm' ? `Next wave in ${Math.max(0, Math.ceil(this.rest))}` : `Wave ${this.wave}${n}`, this.kind === 'daily' ? this.wave / this.D.waves.length : (this.wave % 6) / 6]; }
}
