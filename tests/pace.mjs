// node tests/pace.mjs : which quality each graphics card gets, and how Low adapts on PCs of different strength. Needs no browser.
import { guess } from '../src/gpu/cards.js';
import { Pace } from '../src/core/pace.js';
import { lean } from '../src/world/thin.js';
const A = (v, n) => `ANGLE (${v}, ${n} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
const T = { low: [A('Intel','Intel(R) UHD Graphics 630 (0x00003E98)'), A('Intel','Intel(R) Iris(R) Xe Graphics (0x000046A6)'), A('Intel','Intel(R) HD Graphics 4000'), A('AMD','AMD Radeon(TM) Graphics (0x00001638)'), A('AMD','AMD Radeon(TM) Vega 8 Graphics (0x000015D8)'), A('AMD','AMD Radeon 610M (0x0000164E)'), A('AMD','AMD Radeon R5 Graphics'), A('AMD','AMD Radeon(TM) R7 Graphics'), A('AMD','AMD Radeon HD 7700 Series'), A('NVIDIA','NVIDIA GeForce GT 1030 (0x00001D01)'), A('NVIDIA','NVIDIA GeForce GT 710'), A('NVIDIA','NVIDIA GeForce MX150'), A('NVIDIA','NVIDIA GeForce MX330'), A('NVIDIA','NVIDIA GeForce 940MX'), A('NVIDIA','NVIDIA GeForce 840M'), A('NVIDIA','NVIDIA GeForce GTX 650'), A('Google','Vulkan 1.3.0 (SwiftShader Device (Subzero))'), 'Adreno (TM) 650', 'Mali-G78', A('Microsoft','Microsoft Basic Render Driver')],
 medium: [A('NVIDIA','NVIDIA GeForce GTX 1050 Ti (0x00001C82)'), A('NVIDIA','NVIDIA GeForce GTX 1050'), A('NVIDIA','NVIDIA GeForce GTX 750 Ti'), A('NVIDIA','NVIDIA GeForce GTX 950M'), A('NVIDIA','NVIDIA GeForce GTX 960'), A('NVIDIA','NVIDIA GeForce MX450'), A('AMD','AMD Radeon 780M Graphics'), A('AMD','AMD Radeon(TM) 780M'), A('AMD','Radeon RX 550 Series'), A('AMD','Radeon RX 560'), A('Intel','Intel(R) Arc(TM) Graphics (0x00007D55)')],
 high: [A('NVIDIA','NVIDIA GeForce GTX 1650 (0x00001F82)'), A('NVIDIA','NVIDIA GeForce GTX 1650 SUPER'), A('NVIDIA','NVIDIA GeForce GTX 1060 6GB'), A('NVIDIA','NVIDIA GeForce GTX 970'), A('NVIDIA','NVIDIA GeForce GTX 1660 Ti'), A('NVIDIA','NVIDIA GeForce RTX 3050 Laptop GPU'), A('AMD','AMD Radeon RX 580 2048SP'), A('AMD','AMD Radeon RX 6600'), A('AMD','Radeon RX Vega 56'), A('AMD','AMD Radeon RX 5500M'), A('Intel','Intel(R) Arc(TM) A750 Graphics'), 'Apple M1', '', A('NVIDIA','NVIDIA GeForce RTX 4060')] };
let bad = 0; const ok = (name, k, more = '') => { if (!k) bad++; console.log(k ? 'PASS' : 'FAIL', name, more); };
let wrong = 0; for (const [k, l] of Object.entries(T)) for (const n of l) if (guess(n) !== k) { wrong++; console.log('  wrong:', n, 'is', guess(n), 'and should be', k); } ok('cards get the right quality', !wrong);

/** Plays for some seconds on a pretend PC. ms(size, lean): how long a picture takes. */
function play(ms, sec, area = 2.07e6, then) {
  const q = { hold: 0, area: () => area }, p = new Pace(q); let s = p.start(), avg = 16.7, t = 0, changes = 0, lateChanges = 0; const first = s;
  while (t < sec) { const m = (then && t > sec / 2 ? then : ms)(s, lean.k); avg += (m - avg) * 0.05; t += m / 1000; q.hold -= m / 1000; p.tick(m / 1000); if (q.hold > 0) continue; const n = p.next(avg, s); if (Math.abs(n - s) > 0.001) { s = n; changes++; if (t > sec / 2) lateChanges++; } }
  return { s, first, avg, k: lean.k, changes, lateChanges, mp: (s * s * area) / 1e6 };
}
const show = (r) => `size ${r.first.toFixed(2)} -> ${r.s.toFixed(2)} (${r.mp.toFixed(2)} million pixels), ${r.avg.toFixed(1)} ms, left out ${r.k.toFixed(2)}, ${r.changes} changes`;
let r = play(() => 16.7, 60); ok('a PC with time to spare gets a sharp picture with everything in it', r.mp > 1.3 && r.k === 0, show(r));
r = play((s) => Math.max(16.7, 6 + 24 * s * s), 60); ok('held up by pixels: a smaller drawing until it runs at 60', r.avg < 18.7 && r.k < 0.5, show(r));
r = play((s) => Math.max(16.7, 6 + 24 * s * s), 120); ok('and it does not keep changing', r.lateChanges <= 6, `${r.lateChanges} changes in the second minute`);
r = play((s, k) => 27 - 6 * k, 60); ok('held up by the processor: the picture stays sharp, distant details go', r.s > r.first * 0.8 && r.k === 1, show(r));
r = play((s, k) => 12 + 90 * s * s - 5 * k, 60); ok('very weak: smallest drawing, fewest details', Math.abs(r.mp - 0.42) < 0.02 && r.k === 1, show(r));
r = play((s, k) => 12 + 90 * s * s - 5 * k, 160, 2.07e6, () => 14); ok('time again: everything comes back', r.k === 0 && r.mp > 1.2, show(r));
r = play((s) => 12 + 90 * s * s, 40, 1.05e6); ok('small screens keep a readable picture', r.mp >= 0.41, show(r));
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
