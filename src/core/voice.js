import { LINES, lineId } from './lines.js';
/**
 * Everybody who speaks. Recorded lines ship with the game (tools/voices.py). If one is missing, a speech voice installed on this
 * computer reads it (localService only, so nothing is ever sent anywhere), and if there is none, the line still appears as text.
 * Important lines cut in, small ones wait their turn.
 */
const GAP = { hunter: 22, shaken: 14, perfect: 25, energy: 20, low: 14, crit: 12, power: 20, saved: 0, win: 0, stagger: 8 };
export const NAMES = { suit: '', juno: 'Juno', vesper: 'Vesper', vael: 'Vael' };
export class Voice {
  constructor(game) { this.g = game; this.last = {}; this.free = 0; this.queue = []; this.pick(); this.has = null; fetch(`${import.meta.env.BASE_URL}assets/vo/index.json`).then((r) => r.json()).then((l) => (this.has = new Set(l))).catch(() => (this.has = new Set())); try { speechSynthesis.addEventListener('voiceschanged', () => this.pick()); } catch { /* no speech in this browser */ } }
  pick() { let v = []; try { v = speechSynthesis.getVoices().filter((x) => x.localService && /^en/i.test(x.lang)); } catch { /* none */ } const want = [/hazel|susan|george/i, /en.GB/i, /zira|mark|david/i]; this.voice = want.map((r) => v.find((x) => r.test(x.name) || r.test(x.lang))).find(Boolean) ?? v[0] ?? null; }
  /** The suit says one of its lines. Urgent lines interrupt whatever is being said. */
  say(k, urgent = false) { return this.line('suit', k, urgent); }
  line(who, k, urgent = false) {
    const now = performance.now() / 1000, L = LINES[who]?.[k], id = who === 'suit' ? k : `${who}.${k}`; if (!L || !this.g.save.opt.voice || now - (this.last[id] ?? -99) < (GAP[k] ?? 6) || (!urgent && now < this.free) || (this.queue.length && !urgent)) return null; this.last[id] = now; const t = L[Math.floor(Math.random() * L.length)]; this.speak(who, t, urgent); return t;
  }
  /** A conversation: each line waits for the one before it. */
  talk(list) { this.queue = list.slice(); this.free = 0; this.next(); }
  next() { const q = this.queue.shift(); if (q) { this.speak(q[0], q[1], true); this.wait = this.free + 0.35; } }
  step() { if (this.queue.length && performance.now() / 1000 > (this.wait ?? 0)) this.next(); }
  get busy() { return this.queue.length > 0 || performance.now() / 1000 < this.free; }
  skip() { this.queue = []; this.free = 0; this.stop(); }
  speak(who, t, urgent) {
    const { g } = this, o = g.save.opt, now = performance.now() / 1000; this.free = now + 0.7 + t.length * 0.068; g.hud?.subtitle(t, NAMES[who]); if (!o.voice || o.volume <= 0) return; if (urgent) this.stop(); const id = lineId(who, t);
    if (this.has?.has(id) && g.sound.ctx) { g.sound.speech(id, who, (d) => { this.free = performance.now() / 1000 + d; if (this.queue.length) this.wait = this.free + 0.3; }); return; } if (!this.voice) return;
    try { const u = new SpeechSynthesisUtterance(t); u.voice = this.voice; u.rate = who === 'vael' ? 0.92 : 1.08; u.pitch = { suit: 0.92, vael: 0.35, juno: 1.15, vesper: 1.25 }[who]; u.volume = Math.min(1, o.volume * 1.2); u.onstart = () => g.sound.talk(true); u.onend = u.onerror = () => g.sound.talk(false); this.utter = u; speechSynthesis.speak(u); } catch { /* text is enough */ }
  }
  stop() { try { speechSynthesis.cancel(); } catch { /* nothing to stop */ } this.g.sound.hush?.(); this.g.sound.talk(false); }
}
