/**
 * The suit's voice. Uses only speech voices installed on this computer (localService), so nothing is ever sent
 * anywhere. If there is none, the same line still appears as text. Important lines cut in, small ones wait their turn.
 */
const LINES = {
  boot: ['Suit online. All systems ready.', 'Good to have you back. Systems green.'], rift: ['Rift opening. Marking it now.', 'I am reading a new rift.'], boss: ['Warning. Something very large is coming through.'],
  low: ['Hull below thirty percent. Break away.', 'Armor is failing. Get clear.'], crit: ['Hull critical.'], power: ['Overdrive is ready.'], over: ['Overdrive engaged.'], win: ['Rift closed. Nice work.', 'Area clear. Bounty received.', 'That was the last of them.'],
  hunter: ['Hunter inbound. Find a corner.', 'You have a hunter on your tail.'], shaken: ['It hit the wall. Nice flying.', 'Hunter lost.'], rescue: ['Escape pods falling. Catch them.'], runner: ['A courier drone is running. Stay on it.'], saved: ['Pod secured.'], done: ['Everyone is safe.'], fail: ['We lost that one.'], energy: ['Energy depleted.'], down: ['Suit offline. Rebooting.'], perfect: ['Perfect timing.'],
};
const GAP = { hunter: 22, shaken: 14, perfect: 25, energy: 20, low: 14, crit: 12, power: 20, saved: 0, win: 0 };
export class Voice {
  constructor(game) { this.g = game; this.last = {}; this.free = 0; this.pick(); try { speechSynthesis.addEventListener('voiceschanged', () => this.pick()); } catch { /* no speech in this browser */ } }
  pick() { let v = []; try { v = speechSynthesis.getVoices().filter((x) => x.localService && /^en/i.test(x.lang)); } catch { /* none */ } const want = [/hazel|susan|george/i, /en.GB/i, /zira|mark|david/i]; this.voice = want.map((r) => v.find((x) => r.test(x.name) || r.test(x.lang))).find(Boolean) ?? v[0] ?? null; }
  /** urgent lines interrupt whatever is being said. */
  say(k, urgent = false) {
    const o = this.g.save.opt, now = performance.now() / 1000, L = LINES[k]; if (!L || !o.voice || now - (this.last[k] ?? -99) < (GAP[k] ?? 6) || (!urgent && now < this.free)) return null; this.last[k] = now; const t = L[Math.floor(Math.random() * L.length)]; this.free = now + 0.6 + t.length * 0.07;
    this.g.hud?.subtitle(t); if (!this.voice || o.volume <= 0) return t;
    try { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = this.voice; u.rate = 1.08; u.pitch = 0.92; u.volume = Math.min(1, o.volume * 1.2); u.onstart = () => this.g.sound.talk(true); u.onend = u.onerror = () => this.g.sound.talk(false); this.utter = u; speechSynthesis.speak(u); } catch { /* text is enough */ } return t;
  }
  stop() { try { speechSynthesis.cancel(); } catch { /* nothing to stop */ } this.g.sound.talk(false); }
}
