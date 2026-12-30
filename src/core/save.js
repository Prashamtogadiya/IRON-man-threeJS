import { UPGRADES, POWERS } from '../config.js';
const FREE = Object.keys(POWERS).filter((k) => !POWERS[k].cost);
const KEY = 'riftward-save-v1';
const fresh = () => ({
  credits: 0, wins: 0, world: 'prime', skin: 'crimson', skins: ['crimson'], powers: [...FREE], shards: {}, runs: {}, done: [], stats: {}, tut: 0, story: [], skills: [], best: {}, missions: {}, trust: {}, gift: 0, daily: '', seen: [],
  up: Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, 0])),
  opt: { quality: 'auto', auto: '', sens: 1, volume: 0.6, music: 0.5, invert: false, shake: 1, blur: 1, fov: 62, numbers: true, hud: 1, effects: 1, voice: true, subs: true, keys: {}, sprintToggle: false, clear: true, rifts: 'wait', calls: 'often', beamToggle: false, flash: 1, film: true, assist: 0.35, helmet: false, fps: true, hour: 'cycle', sky: 'auto' },
});
export function load() {
  const d = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...d, ...s, up: { ...d.up, ...s.up }, opt: { ...d.opt, ...s.opt }, powers: [...new Set([...FREE, ...(s.powers ?? [])])], tut: s.tut ?? (s.wins > 0 ? 99 : 0) };
  } catch { return d; }
}
export const store = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
export const wipe = (s) => { const f = fresh(); f.opt = s.opt; Object.assign(s, f); store(s); };
