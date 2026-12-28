import { ENEMY, SQUADS, WORLDS } from '../config.js';
import { META } from './forms.js';

/**
 * New monsters live in their own files and join the game here.
 *
 * pack({
 *   id: 'worm',                         one word, used everywhere
 *   stats: { name, hp, dmg, reward, speed },
 *   meta: { make(world) -> rig, r, hh, fly, solid, boss, boom, mid, up, drop,    see forms.js. drop: height above ground at which it leaves the rift
 *           calm: no falling rocks in the last stage; stage(e, enemies): own end of a stage; stun(e, t, enemies): own answer to a stun; dying(e, dt, enemies): each tick of its own death,
 *           begin(e, enemies), hurt(e, n, at, kind, enemies) -> damage that gets through (0 = none), die(e, enemies) -> true when it plays its own death, end(e, enemies) },
 *   mind(e, dt, P) {},                  one 60 Hz tick; `this` is Enemies
 *   squads: { name: [title, how to beat it, [[id, count], ...], seconds, rift size] },
 *   worlds: { dune: { bias: { name: 3 }, boss: ['worm'] } },    bias: how often a squad comes. boss: goes to the front of the line
 * })
 */
const minds = {};
export function pack({ id, stats, meta, mind, squads = {}, worlds = {} }) {
  if (id) { ENEMY[id] = stats; META[id] = meta; minds[id] = mind; }
  Object.assign(SQUADS, squads);
  for (const [w, { bias = {}, boss = [], drop = [] }] of Object.entries(worlds)) { const d = WORLDS[w]; Object.assign(d.bias, bias); for (const k of drop) { delete d.bias[k]; d.boss = d.boss.filter((b) => b !== k); } d.boss = [...boss, ...d.boss.filter((b) => !boss.includes(b))]; }
}
/** Called once by Enemies: gives it the new minds. */
export function join(Enemies) { for (const [id, f] of Object.entries(minds)) Enemies.prototype[id] = f; }
