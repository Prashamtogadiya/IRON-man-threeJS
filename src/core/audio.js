import { clamp, rand } from './util.js';
// Recorded CC0 clips (Kenney, rubberduck and others, see README) layered with synthesised weight,
// placed in 3D around the camera and sent through an echo that matches the world.
const FILES = ['pulse0', 'pulse1', 'pulse2', 'pulse3', 'pulse4', 'boom0', 'boom1', 'boom2', 'boom3', 'boom4', 'metal0', 'metal1', 'metal2', 'metal3', 'metal4', 'spit0', 'spit1', 'spit2', 'low0', 'low1', 'thruster', 'engine', 'beam', 'force', 'rift', 'growl', 'rocket', 'warp', 'amb', 'weird', 'howl', 'warpout'];
// echo: seconds, wet level. wind, bed clip and its level. chord: drone notes in Hz.
const PLACE = {
  prime: { echo: [1.6, 0.2], wind: 0.03, bed: null, chord: [110, 164.8, 220, 277.2] }, neon: { echo: [2.4, 0.3], wind: 0.015, bed: ['amb', 0.1, 0.9], chord: [87.3, 130.8, 207.7, 261.6] },
  cinder: { echo: [2, 0.22], wind: 0.05, bed: ['engine', 0.05, 0.35], chord: [73.4, 110, 146.8, 174.6] }, cryon: { echo: [3.2, 0.32], wind: 0.075, bed: null, chord: [130.8, 196, 293.7, 392] },
  dune: { echo: [0.9, 0.1], wind: 0.085, bed: null, chord: [98, 146.8, 185, 220] }, xanthe: { echo: [4.2, 0.42], wind: 0.02, bed: ['weird', 0.09, 0.7], chord: [92.5, 138.6, 233.1, 349.2] },
};
// Recorded CC0 music (see README): one calm track per world, one for fights, one for bosses. gain keeps the synth drone in balance.
const SONG = { prime: 'calm', dune: 'calm', cryon: 'calm', xanthe: 'dark', neon: 'dark', cinder: 'dark' };
// what the boots land on: [filter Hz, level, noise level, noise Hz, metal ring]
const FLOOR = { prime: [1500, 0.1, 0.05, 1900, 1], neon: [1700, 0.1, 0.1, 3400, 1], cinder: [1100, 0.09, 0.1, 1300, 0.8], cryon: [900, 0.05, 0.24, 2600, 0.4], dune: [700, 0.04, 0.22, 1500, 0.3], xanthe: [1000, 0.08, 0.09, 1100, 0.7] };
/** What each kind of monster sounds like. n pulses of a rough tone sliding from f[0] to f[1] Hz through a throat (band, width), over recorded growls slowed or sped to size. */
const VOX = {
  skitter: { n: 5, gap: 0.045, f: [1100, 1900], len: 0.04, band: 3100, q: 5, v: 0.11, type: 'square', clip: ['spit0', 0.3, 2.3, 0.2] }, stinger: { n: 2, gap: 0.16, f: [240, 380], len: 0.2, band: 1500, q: 2.4, v: 0.13, type: 'sawtooth', trem: 47 },
  brute: { n: 1, f: [74, 46], len: 0.95, band: 360, q: 1.6, v: 0.42, type: 'sawtooth', trem: 17, clip: ['growl', 0.75, 0.42, 1.1, 1100] }, gorehorn: { n: 2, gap: 0.22, f: [120, 78], len: 0.24, band: 620, q: 1.8, v: 0.3, type: 'sawtooth', trem: 29, breath: 0.5, clip: ['growl', 0.5, 0.62, 0.5, 1500] },
  harrower: { n: 1, f: [560, 170], len: 0.7, band: 1300, q: 5, v: 0.17, type: 'sawtooth', trem: 36, clip: ['howl', 0.45, 0.8, 0.8] }, warden: { n: 3, gap: 0.13, f: [196, 233], len: 0.7, band: 700, q: 7, v: 0.13, type: 'triangle', chord: 1 },
  siege: { n: 1, f: [58, 88], len: 1.1, band: 300, q: 2, v: 0.36, type: 'square', trem: 11, clip: ['engine', 0.4, 0.5, 1] }, drake: { n: 1, f: [820, 330], len: 0.75, band: 1700, q: 3, v: 0.15, type: 'sawtooth', trem: 24, clip: ['howl', 0.7, 1.05, 0.9] },
  wraith: { n: 1, f: [300, 520], len: 1.2, band: 900, q: 9, v: 0.12, type: 'triangle', trem: 6, breath: 0.4, clip: ['weird', 0.35, 1.3, 1.1] }, titan: { n: 1, f: [58, 34], len: 1.7, band: 260, q: 1.4, v: 0.5, type: 'sawtooth', trem: 13, clip: ['growl', 0.9, 0.3, 2, 1300] },
  leviathan: { n: 2, gap: 0.7, f: [92, 41], len: 1.6, band: 420, q: 2.6, v: 0.34, type: 'sawtooth', trem: 8, clip: ['howl', 0.8, 0.3, 2.6, 1000] },
};
export class Sound {
  constructor() { this.volume = 0.6; this.music = 0.5; this.effects = 1; this.songs = {}; this.mood = 'calm'; this.last = {}; this.buf = {}; this.place = 'prime'; this.raw = Promise.all(FILES.map(async (f) => [f, await (await fetch(`${import.meta.env.BASE_URL}assets/snd/${f}.ogg`)).arrayBuffer()])).catch(() => []); }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new AudioContext(), gain = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.18; comp.connect(C.destination);
    this.master = gain(this.volume, comp); this.fxG = gain(this.effects, this.master); this.duck = gain(1, this.fxG);
    // Music has its own path: it steps back for speech and for heavy blows, and its body is thinned while a fight needs the room.
    this.songG = gain(this.music, this.master); this.songD = gain(1, this.songG); this.songQ = C.createBiquadFilter(); this.songQ.type = 'peaking'; this.songQ.frequency.value = 420; this.songQ.Q.value = 0.7; this.songQ.gain.value = 0; this.songQ.connect(this.songD); this.echo = C.createConvolver(); this.wet = gain(0.2, this.fxG); this.echo.connect(this.wet);
    const n = C.sampleRate * 2, b = this.noise = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type, f, q) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; const bf = C.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q; const g = gain(0, this.duck); s.connect(bf).connect(g); s.start(0, Math.random() * 2); return { bf, g }; };
    this.jet = hiss('lowpass', 300, 1); this.rush = hiss('bandpass', 700, 0.6); this.air = hiss('bandpass', 320, 0.9); this.airG = 0;
    const o = C.createOscillator(), o2 = C.createOscillator(), lp = C.createBiquadFilter(); o.type = o2.type = 'sawtooth'; o.frequency.value = 55; o2.frequency.value = 82.7; lp.frequency.value = 620; this.beamG = gain(0, this.duck); o.connect(lp); o2.connect(lp); lp.connect(this.beamG); o.start(); o2.start();
    // music: a slow drone chord, plus a pulse that rises during fights
    this.score = gain(this.music * 0.22, this.songD); const mf = this.mf = C.createBiquadFilter(); mf.frequency.value = 500; mf.Q.value = 0.8; mf.connect(this.score); mf.connect(this.echo);
    this.voices = [0, 1, 2, 3].map((i) => { const g = gain(0, mf); const os = [-4, 5].map((c) => { const v = C.createOscillator(); v.type = i ? 'sawtooth' : 'triangle'; v.detune.value = c; v.connect(g); v.start(); return v; }); return { g, os }; });
    this.heart = gain(0, this.score); const h = C.createOscillator(), hg = gain(0, this.heart); h.type = 'sine'; h.frequency.value = 48; h.connect(hg); h.start(); this.hg = hg; this.beat = C.currentTime + 0.5;
    this.raw.then(async (list) => { await Promise.all(list.map(async ([k, a]) => { try { const x = await C.decodeAudioData(a); let e = 0; const c = x.getChannelData(0), w = 2048; for (let i = 0; i < c.length; i += w) { let s = 0; for (let j = i; j < Math.min(i + w, c.length); j++) s += c[j] * c[j]; e = Math.max(e, s / w); } x.level = 0.22 / Math.max(0.02, Math.sqrt(e)); this.buf[k] = x; } catch { /* synth layer still plays */ } }));
      this.thrustLoop = this.loop('thruster', 1); this.engineLoop = this.loop('engine', 0.8); this.beamLoop = this.loop('beam', 1.5); this.setWorld(this.place); });
    this.setWorld(this.place);
  }
  loop(k, rate) { const x = this.buf[k]; if (!x) return null; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = x; s.loop = true; const cut = Math.min(0.12, x.duration * 0.1); s.loopStart = cut; s.loopEnd = x.duration - cut; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g).connect(this.duck); s.start(0, cut); return { s, g, level: x.level }; }
  setWorld(id) {
    this.place = id; const C = this.ctx, P = PLACE[id]; if (!C || !P) return; const t = C.currentTime, [sec, wet] = P.echo, n = Math.floor(C.sampleRate * sec), ir = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const k = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * k); d[i] = lp * (1 - k) ** 3; } for (let e = 0; e < 5; e++) d[Math.floor(C.sampleRate * (0.02 + e * 0.027 + ch * 0.006))] += 0.6 / (e + 1); }
    this.echo.buffer = ir; this.wet.gain.setTargetAtTime(wet, t, 0.3); this.airG = P.wind; if (this.playing) { const m = this.mood; this.playing = null; this.setMood(m); }
    this.voices.forEach((v, i) => { v.os.forEach((o) => o.frequency.setTargetAtTime(P.chord[i], t, 0.8)); });
    if (this.bed) { this.bed.g.gain.setTargetAtTime(0, t, 0.4); this.bed.s.stop(t + 2); this.bed = null; } if (P.bed) { const b = this.loop(P.bed[0], P.bed[2]); if (b) { b.g.gain.setTargetAtTime(P.bed[1] * b.level, t, 1.2); this.bed = b; } }
  }
  /** Loads a track the first time it is wanted; long tracks are dropped again when they fall silent, to save memory. */
  async song(k) {
    const S = this.songs; if (S[k]) return S[k]; const o = S[k] = { g: this.ctx.createGain(), k, to: 0 }; o.g.gain.value = 0; o.g.connect(this.songQ);
    try { const b = await this.ctx.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}assets/mus/${k}.ogg`)).arrayBuffer()); if (S[k] !== o) return o; o.s = this.ctx.createBufferSource(); o.s.buffer = b; o.s.loop = true; o.s.connect(o.g); o.s.start(0, k === 'calm' ? Math.random() * 60 : 0); } catch { /* the drone still plays */ } return o;
  }
  /** calm, tense (a rift is opening), fight or boss. Crossfades, and changes the drone with it. */
  setMood(m) { if (!this.ctx || this.playing === m + this.place) return; this.playing = m + this.place; this.mood = m; const base = SONG[this.place], want = m === 'fight' || m === 'boss' ? m : base, t = this.ctx.currentTime; if (m === 'tense') this.song('fight');
    const lvl = m === 'tense' ? 0.3 : want === 'fight' || want === 'boss' ? 0.62 : 0.8; this.song(want); for (const o of Object.values(this.songs)) { o.to = o.k === want ? lvl : 0; o.g.gain.setTargetAtTime(o.to, t, o.to ? (m === 'calm' ? 2.2 : 0.5) : 0.9); if (!o.to && o.k !== 'fight' && o.k !== base) { o.off = t; setTimeout(() => { if (!o.to && this.songs[o.k] === o) { delete this.songs[o.k]; try { o.s?.stop(); } catch { /* never started */ } o.g.disconnect(); } }, 9000); } } }
  /** Room for a spoken line. */
  talk(on) { if (!this.ctx) return; const t = this.ctx.currentTime; this.songD.gain.setTargetAtTime(on ? 0.45 : 1, t, on ? 0.06 : 0.4); this.duck.gain.setTargetAtTime(on ? 0.72 : 1, t, on ? 0.06 : 0.35); }
  /** Under water, almost: everything loses its top while time is slowed or the suit is failing. */
  setEffects(v) { this.effects = v; if (this.fxG) this.fxG.gain.value = v; }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setMusic(v) { this.music = v; if (this.score) this.score.gain.value = v * 0.22; if (this.songG) this.songG.gain.value = v; }
  /** Keep the ear on the camera. */
  listen(cam) {
    this.cam = cam; if (!this.ctx) return; const l = this.ctx.listener, e = cam.matrixWorld.elements; if (!l.positionX) { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); return; }
    l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14]; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6];
  }
  loops(thrust, speed, beam, fight = 0, { turn = 0, low = 0, near = 0 } = {}) {
    if (!this.ctx) return; this.alarm(low); const C = this.ctx, t = C.currentTime, set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k), fast = clamp((speed - 20) / 45);
    set(this.jet.g.gain, thrust * 0.15); set(this.jet.bf.frequency, 160 + thrust * 420 + speed * 6); set(this.rush.g.gain, clamp((speed - 15) / 70) * (0.25 + turn * 0.2 + near * 0.24)); set(this.rush.bf.frequency, 400 + speed * 13 + turn * 900 + near * 700); // air tears louder in hard turns and close to walls
    set(this.air.g.gain, this.airG * (0.7 + 0.5 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83)), 0.5); set(this.air.bf.frequency, 300 + 140 * Math.sin(t * 0.23), 0.5);
    if (this.thrustLoop) { const L = this.thrustLoop, E = this.engineLoop, B = this.beamLoop; set(L.g.gain, thrust * (0.13 + 0.27 * fast) * L.level); set(L.s.playbackRate, 0.75 + 0.55 * fast + thrust * 0.15, 0.15); set(E.g.gain, thrust * (0.13 + 0.06 * fast) * E.level); set(E.s.playbackRate, 0.8 + 0.7 * fast, 0.2); set(B.g.gain, beam ? 0.2 * B.level : 0, 0.05); }
    set(this.beamG.gain, beam ? 0.07 : 0, 0.05);
    this.voices.forEach((v, i) => set(v.g.gain, 0.05 * (0.65 + 0.35 * Math.sin(t * (0.11 + i * 0.037) + i * 2)) / (1 + i * 0.35), 0.6)); set(this.mf.frequency, 380 + 170 * Math.sin(t * 0.09) + fight * 620, 0.8); set(this.heart.gain, fight * 0.8, 0.6);
    if (t > this.beat - 0.1) { const p = this.hg.gain, b = Math.max(this.beat, t); for (const [o, v] of [[0, 1], [0.21, 0.6]]) { p.setValueAtTime(0.0001, b + o); p.linearRampToValueAtTime(v, b + o + 0.012); p.exponentialRampToValueAtTime(0.0001, b + o + 0.19); } this.beat = b + 0.86; }
  }
  /** One call: kind is 'idle', 'hurt', 'rage' or 'die'. */
  creature(type, kind, near, at) {
    const X = VOX[type]; if (!X || !this.ctx || near < 0.03) return; const now = this.ctx.currentTime, key = type + kind; if (now - (this.last[key] ?? -1) < (kind === 'hurt' ? 0.22 : 0.4)) return; this.last[key] = now; const C = this.ctx, o = this.out(near, at, near > 0.6 ? 0.5 : 1), K = { idle: [1, 1, 0.55], hurt: [1.3, 0.55, 0.75], rage: [0.94, 1.25, 1.25], die: [0.86, 1.6, 1.1] }[kind], size = rand(0.92, 1.1);
    const bf = C.createBiquadFilter(), g = C.createGain(); bf.type = 'bandpass'; bf.Q.value = X.q; bf.connect(g).connect(o); g.gain.value = X.v * K[2] * 3.2; const n = kind === 'hurt' ? 1 : X.n, end = kind === 'die' ? 0.55 : 1;
    for (let i = 0; i < n; i++) { const t = now + i * (X.gap ?? 0) * rand(0.85, 1.2), L = X.len * K[1]; bf.frequency.setValueAtTime(X.band * size * K[0], t); bf.frequency.linearRampToValueAtTime(X.band * size * K[0] * (kind === 'die' ? 0.4 : 1.35), t + L * 0.4); bf.frequency.linearRampToValueAtTime(X.band * size * 0.7, t + L);
      for (const det of X.chord ? [0, 386, 702] : [-14, 17]) { const s = C.createOscillator(), a = C.createGain(); s.type = X.type; s.detune.value = det; const f0 = X.f[0] * size * K[0], f1 = X.f[1] * size * K[0] * end; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + L); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.5, t + L * 0.14); a.gain.exponentialRampToValueAtTime(0.0001, t + L); if (X.trem) { const l = C.createOscillator(), lg = C.createGain(); l.frequency.value = X.trem * rand(0.85, 1.2); lg.gain.value = f0 * 0.16; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + L); } s.connect(a).connect(bf); s.start(t); s.stop(t + L + 0.02); } }
    if (X.breath) this.burst(X.band * 2.2, X.band * 0.8, X.len * K[1] * n, X.breath * 0.4 * K[2], o, 'bandpass'); if (X.clip && kind !== 'hurt') { const [k, vol, rate, len, cut] = X.clip; this.clip(k, vol * K[2] * 0.7, o, { rate: rate * size * (kind === 'die' ? 0.8 : 1), len: len * Math.min(1.3, K[1]), cut: cut ?? 0 }); }
  }
  /** The world around you: rain, traffic, voices in the street, birds by day and insects by night, and gusts between towers. All of it fades as you climb. */
  ambience(dt, { rain = 0, storm = 0, high = 0, city = 0, night = 0, wild = 0, near = 0, speed = 0 }) {
    const C = this.ctx; if (!C || !this.noise) return; const t = C.currentTime, A = this.amb ??= this.makeAmbience(), set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k), low = clamp(1 - high / 110), street = clamp(1 - high / 38), calm = 1 - rain * 0.55;
    set(A.rain.gain, rain * (0.1 + 0.09 * storm)); set(A.drops.gain, rain * 0.05 * (0.35 + street)); set(A.road.gain, city * (0.03 + 0.12 * low) * (1 - night * 0.35)); set(A.roadF.frequency, 130 + 300 * street); set(A.gust.gain, clamp(storm * 0.16 + near * clamp(speed / 40) * 0.12 + city * clamp((high - 25) / 120) * 0.05) * (0.7 + 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9))); set(A.gustF.frequency, 260 + 170 * Math.sin(t * 0.43) + speed * 5);
    A.talk.forEach((v, i) => { if (t > v.next) { v.next = t + rand(0.09, 0.32); const on = Math.random() < 0.62; v.f.frequency.setTargetAtTime(v.base * rand(0.75, 1.5), t, 0.03); v.g.gain.setTargetAtTime(on ? city * street * street * calm * 0.05 * rand(0.4, 1) * (1 - night * 0.6) : 0.0001, t, 0.035); } });
    if ((this.ambT = (this.ambT ?? 4) - dt) <= 0) { this.ambT = rand(1.6, 5); if (city && low > 0.05) { const a = rand(6.28), c = this.cam?.position ?? { x: 0, y: 0, z: 0 }, at = { x: c.x + Math.cos(a) * 60, y: 1, z: c.z + Math.sin(a) * 60 }, r = Math.random(); if (r < 0.3) this.play('horn', 0.16 * low, at); else if (r < 0.42) this.siren(0.05 * low, at); else if (r < 0.62) this.play('passby', 0.35 * street, at); else if (!night && rain < 0.1) this.birds(0.05 * low, at); else if (night > 0.5 && rain < 0.1) this.insects(0.02 * street); } }
  }
  makeAmbience() {
    const C = this.ctx, src = (type, f, q, to = this.duck) => { const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(to); s.start(0, Math.random() * 2); return { b, g }; };
    const rain = src('highpass', 1500, 0.3), drops = src('bandpass', 5200, 1.2), road = src('lowpass', 200, 0.7), gust = src('bandpass', 300, 3.2), talk = [310, 480, 620, 850, 1150].map((f) => { const x = src('bandpass', f, 6); return { f: x.b, g: x.g, base: f, next: 0 }; });
    return { rain: rain.g, drops: drops.g, road: road.g, roadF: road.b, gust: gust.g, gustF: gust.b, talk };
  }
  siren(vol, at) { const o = this.out(vol, at, 1.4); for (let i = 0; i < 5; i++) { this.tone('triangle', 620, 1180, 0.62, 0.5, o, i * 1.25); this.tone('triangle', 1180, 620, 0.62, 0.5, o, i * 1.25 + 0.62); } }
  birds(vol, at) { const o = this.out(vol, at, 0.8), f = rand(2600, 4200); for (let i = 0, d = 0; i < 3 + rand(4); i++) { this.tone('sine', f * rand(0.85, 1.2), f * rand(0.8, 1.35), rand(0.05, 0.13), 0.8, o, d); d += rand(0.1, 0.24); } }
  insects(vol) { const o = this.out(vol, null, 0.3); for (let i = 0; i < 9; i++) this.tone('square', 4300, 4350, 0.03, 0.4, o, i * 0.07); }
  /** A recorded line, coloured by who is speaking and through what. */
  async speech(id, who, len) {
    const C = this.ctx, my = (this.speechN = (this.speechN ?? 0) + 1); let b; try { b = await C.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}assets/vo/${id}.ogg`)).arrayBuffer()); } catch { return; } if (my !== this.speechN) return; this.hush(false); len(b.duration);
    const s = C.createBufferSource(), g = C.createGain(), out = this.voiceG ??= (() => { const x = C.createGain(); x.gain.value = 1.15; x.connect(this.master); return x; })(); s.buffer = b; const F = (type, f, q = 0.7, gain = 0) => { const x = C.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.gain.value = gain; return x; }, chain = (...l) => l.reduce((a, x) => (a.connect(x), x));
    if (who === 'suit') { const d = C.createDelay(0.05), dg = C.createGain(); d.delayTime.value = 0.011; dg.gain.value = 0.28; const e = chain(s, F('highpass', 170), F('peaking', 2600, 0.9, 4), g); e.connect(d).connect(dg).connect(out); }
    else if (who === 'vael') { s.playbackRate.value = 0.93; const d = C.createDelay(0.4), dg = C.createGain(); d.delayTime.value = 0.16; dg.gain.value = 0.2; const e = chain(s, F('lowshelf', 220, 0.7, 6), F('peaking', 900, 1, -3), g); e.connect(d).connect(dg).connect(out); const w = C.createGain(); w.gain.value = 0.3; e.connect(w).connect(this.echo); }
    else chain(s, F('highpass', 330), F('lowpass', 3900), F('peaking', 1700, 0.8, 5), g); // over the radio
    g.connect(out); s.start(); this.talk(true); this.saying = { s, g }; s.onended = () => { if (this.saying?.s === s) { this.saying = null; this.talk(false); } };
  }
  hush(cancel = true) { if (cancel) this.speechN = (this.speechN ?? 0) + 1; const x = this.saying; if (!x) return; this.saying = null; x.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); try { x.s.stop(this.ctx.currentTime + 0.15); } catch { /* already over */ } }
  /** Low hull: a soft double beat that quickens, so it can be heard without looking down. */
  alarm(low) { const t = this.ctx.currentTime; if (low <= 0 || t < (this.nextA ?? 0)) return; this.nextA = t + 1.15 - 0.55 * low; const o = this.out(0.5, null, 0.2); this.tone('sine', 62, 44, 0.16, 0.7, o); this.tone('sine', 56, 40, 0.18, 0.5, o, 0.2); this.tone('triangle', 988, 980, 0.07, 0.05 + 0.05 * low, o); }
  /** Output for one sound: placed in space when it has a position, always with some echo. */
  out(vol, at, wet = 1) {
    const C = this.ctx, g = C.createGain(); g.gain.value = vol; let end = g;
    if (at) { const p = C.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 1e4; p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; g.connect(p); end = p; } // loudness by distance is set by the caller
    end.connect(this.duck); const s = C.createGain(); s.gain.value = wet; end.connect(s).connect(this.echo); return g;
  }
  clip(k, vol, o, { rate = 1, vary = 0.08, len = 0, at = 0, cut = 0 } = {}) {
    const x = this.buf[k]; if (!x) return; const C = this.ctx, t = C.currentTime + at, s = C.createBufferSource(), g = C.createGain(); s.buffer = x; s.playbackRate.value = rate * rand(1 - vary, 1 + vary); g.gain.value = vol * x.level; let n = s; if (cut) { const f = C.createBiquadFilter(); f.frequency.value = cut; s.connect(f); n = f; }
    n.connect(g).connect(o); if (len) { g.gain.setValueAtTime(vol * x.level, t + len * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.start(t); s.stop(t + len); } else s.start(t);
  }
  any(k, n) { return k + Math.floor(Math.random() * n); }
  tone(type, f0, f1, dur, vol, o, delay = 0) { const C = this.ctx, t = C.currentTime + delay, s = C.createOscillator(), g = C.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02); }
  burst(f0, f1, dur, vol, o, type = 'lowpass') { const C = this.ctx, t = C.currentTime, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur); }
  /** near: 0..1 loudness from distance. at: world position, for direction. */
  play(name, near = 1, at = null, k = 1) {
    if (!this.ctx || near <= 0.02) return; const now = this.ctx.currentTime; if (now - (this.last[name] ?? -1) < 0.045) return; this.last[name] = now;
    const o = this.out(near, at, near > 0.6 ? 0.5 : 1), far = near < 0.45 ? 900 + near * 5000 : 0; // distant blasts lose their crack
    switch (name) {
      case 'pulse': this.clip(this.any('pulse', 5), 0.42, o, { rate: 0.74 }); this.tone('sine', 300, 44, 0.17, 0.46, o); this.clip('low1', 0.16, o, { rate: 1.9, len: 0.16 }); this.tone('triangle', 1650, 380, 0.07, 0.05, o); this.burst(5200, 900, 0.05, 0.14, o, 'highpass'); this.burst(700, 200, 0.18, 0.09, o, 'bandpass'); break;
      case 'hit': this.clip(this.any('metal', 5), 0.42, o, { rate: 1.7, vary: 0.2, len: 0.12 }); break;
      case 'missile': this.tone('sawtooth', 240, 70, 0.3, 0.12, o); this.tone('sine', 120, 38, 0.26, 0.4, o); this.clip('low1', 0.3, o, { rate: 1.4, len: 0.3 }); this.clip('rocket', 1.1, o, { rate: 1.15, vary: 0.15 }); this.burst(2600, 500, 0.45, 0.4, o, 'bandpass'); break;
      case 'boom': this.clip(this.any('boom', 5), 0.9, o, { rate: 0.8, vary: 0.15, cut: far }); this.clip(this.any('boom', 5), 0.4, o, { rate: 0.45, vary: 0.1, at: 0.06, cut: 900 }); this.clip('low0', 0.75, o, { rate: 0.7 }); this.tone('sine', 88, 23, 0.95, 0.66, o); if (near > 0.55) { this.burst(9000, 900, 0.05, 0.5, o, 'highpass'); [0.35, 0.52, 0.8].forEach((d) => this.clip(this.any('metal', 5), 0.12, o, { rate: rand(0.5, 1.3), at: d + rand(0, 0.15), len: 0.25 })); } this.dip(near * 0.4); break;
      case 'slam': this.clip('low1', 0.9, o, { rate: 0.7 }); this.clip('boom4', 0.7, o, { rate: 0.6, cut: far || 2600 }); this.tone('sine', 78, 22, 0.9, 0.75, o); this.dip(near * 0.6); break;
      case 'punch': this.clip(this.any('metal', 5), 0.75, o, { rate: 0.7 }); this.tone('sine', 150, 38, 0.26, 0.6, o); this.burst(1800, 150, 0.12, 0.35, o); break;
      case 'swing': this.burst(500, 1900, 0.16, 0.16 * k, o, 'bandpass'); this.tone('sawtooth', 210, 330, 0.12, 0.012, o); break;
      case 'whoosh': this.burst(700, 260, 0.2, 0.2, o, 'bandpass'); break;
      case 'smack': this.clip(this.any('metal', 5), 0.85, o, { rate: 0.82, vary: 0.14 }); this.clip('low1', 0.4, o, { rate: 1.5, len: 0.3 }); this.tone('sine', 170, 42, 0.2, 0.75, o); this.burst(3400, 220, 0.09, 0.5, o); this.burst(260, 90, 0.16, 0.45, o); break;
      case 'smash': this.clip(this.any('metal', 5), 1, o, { rate: 0.55, vary: 0.08 }); this.clip('boom4', 0.75, o, { rate: 1.05, cut: 3200, len: 0.7 }); this.clip('low0', 0.6, o, { rate: 1.1 }); this.tone('sine', 120, 28, 0.42, 0.9, o); this.burst(4200, 160, 0.16, 0.6, o); this.dip(0.45); break;
      case 'grab': this.clip(this.any('metal', 5), 0.6, o, { rate: 0.42, len: 0.7 }); this.clip(this.any('metal', 5), 0.4, o, { rate: 0.62, at: 0.16 }); this.tone('sawtooth', 70, 120, 0.4, 0.09, o); this.burst(500, 1400, 0.35, 0.1, o, 'bandpass'); break;
      case 'throw': this.burst(400, 2600, 0.34, 0.45, o, 'bandpass'); this.tone('sine', 140, 48, 0.3, 0.5, o); this.clip('thruster', 0.4, o, { rate: 1.5, len: 0.4 }); break;
      case 'screech': this.clip('howl', 0.5, o, { rate: 1.5, vary: 0.2, len: 0.6 }); this.tone('sawtooth', 900, 420, 0.3, 0.05, o); break;
      case 'step': { const [cut, m, nl, nf, ring] = FLOOR[this.place]; this.foot = !this.foot; this.clip(this.any('metal', 5), m, o, { rate: this.foot ? 0.55 : 0.5, vary: 0.1, len: 0.16, cut }); this.tone('sine', this.foot ? 105 : 96, 42, 0.09, 0.1, o); this.burst(nf, nf * 0.4, 0.09 + nl * 0.4, nl, o, 'bandpass'); if (ring > 0.5) this.tone('triangle', 1900 + Math.random() * 500, 1500, 0.03, 0.008, o, 0.02); break; }
      case 'servo': { const up = Math.random() < 0.5, f = 260 + Math.random() * 180; this.tone('sawtooth', f, f * (up ? 1.7 : 0.6), 0.2, 0.014, o); this.tone('triangle', f * 3.02, f * 3 * (up ? 1.6 : 0.65), 0.22, 0.02, o); this.burst(3200, 2400, 0.16, 0.016, o, 'bandpass'); this.tone('sine', 1500, 900, 0.025, 0.02, o, 0.2); break; }
      case 'plate': this.clip(this.any('metal', 5), 0.5, o, { rate: 1.05, vary: 0.25, len: 0.16 }); this.burst(4200, 1500, 0.06, 0.1, o, 'bandpass'); this.tone('sawtooth', 340 + Math.random() * 260, 190, 0.09, 0.02, o); this.tone('sine', 130, 60, 0.09, 0.2, o); break;
      case 'visor': this.tone('sawtooth', 420, 760, 0.16, 0.03, o); this.burst(2600, 4200, 0.16, 0.05, o, 'bandpass'); this.clip(this.any('metal', 5), 0.6, o, { rate: 1.5, len: 0.2, at: 0.17 }); this.tone('sine', 190, 70, 0.12, 0.3, o, 0.17); this.tone('sine', 880, 1320, 0.22, 0.05, o, 0.3); break;
      case 'spark': this.burst(6500, 2600, 0.09, 0.12, o, 'highpass'); this.tone('sawtooth', 1700, 240, 0.07, 0.05, o); this.burst(5200, 1800, 0.05, 0.08, o, 'highpass'); break;
      case 'liftoff': this.clip('thruster', 0.8, o, { rate: 0.95, len: 1.1 }); this.clip('low1', 0.55, o, { rate: 1.05 }); this.tone('sine', 52, 130, 0.42, 0.5, o); this.burst(180, 3600, 0.5, 0.42, o, 'bandpass'); this.tone('triangle', 240, 900, 0.32, 0.05, o); this.dip(0.3); break;
      case 'boost': this.clip('boom4', 0.42, o, { rate: 1.2, cut: 1900 }); this.clip('thruster', 0.7, o, { rate: 1.35, len: 0.9 }); this.tone('sine', 88, 34, 0.5, 0.55, o); this.burst(420, 5200, 0.42, 0.36, o, 'bandpass'); break;
      case 'brake': this.burst(4200, 420, 0.5, 0.3, o, 'bandpass'); this.clip('thruster', 0.45, o, { rate: 0.8, len: 0.6 }); break;
      case 'land': this.tone('sine', 92, 34, 0.2, 0.34, o); this.clip(this.any('metal', 5), 0.24, o, { rate: 0.48, len: 0.3, cut: 1400 }); this.burst(900, 180, 0.2, 0.2, o); this.tone('triangle', 310, 180, 0.16, 0.02, o, 0.16); break;
      case 'thunder': this.clip('boom0', 1, o, { rate: 0.42, vary: 0.12, cut: 700 + near * 1500 }); this.clip('boom4', 0.8, o, { rate: 0.34, at: 0.35 + Math.random() * 0.4, cut: 500 }); if (near > 0.75) this.burst(7000, 300, 0.7, 0.6, o, 'bandpass'); this.tone('sine', 44, 24, 2.4, 0.5, o); break;
      case 'glass': this.burst(9000, 3800, 0.35, 0.3, o, 'highpass'); for (let i = 0; i < 9; i++) this.tone('triangle', rand(2300, 6200), rand(1900, 5200), rand(0.05, 0.16), 0.07, o, rand(0, 0.6) ** 1.5); break;
      case 'passby': { const f = rand(70, 105); this.tone('sawtooth', f * 1.25, f * 0.8, 1.7, 0.16, o); this.burst(900, 300, 1.6, 0.3, o, 'bandpass'); break; }
      case 'horn': [370, 466].forEach((f) => { this.tone('sawtooth', f, f * 0.995, 0.45, 0.07, o); this.tone('square', f, f, 0.45, 0.03, o); }); break;
      case 'near': this.burst(2600, 500, 0.3, 0.42, o, 'bandpass'); break;
      case 'type': this.tone('triangle', 1250, 1220, 0.022, 0.018, o); break;
      case 'open': this.tone('sine', 330, 495, 0.13, 0.08, o); this.burst(900, 3000, 0.14, 0.05, o, 'bandpass'); break;
      case 'close': this.tone('sine', 495, 330, 0.12, 0.07, o); this.burst(3000, 800, 0.12, 0.04, o, 'bandpass'); break;
      case 'shutter': this.burst(5000, 1800, 0.04, 0.3, o, 'highpass'); this.burst(3600, 1400, 0.05, 0.22, o, 'highpass'); this.tone('square', 1800, 900, 0.02, 0.05, o); break;
      case 'catch': [523, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.45, 0.11, o, i * 0.06)); this.clip('force', 0.35, o, { rate: 1.4, len: 0.4 }); break;
      case 'ignite': this.clip('thruster', 0.65, o, { rate: 1.25, len: 0.75 }); this.burst(300, 2400, 0.35, 0.28, o, 'bandpass'); this.tone('sine', 120, 45, 0.3, 0.35, o); break;
      case 'hurt': this.clip(this.any('metal', 5), 0.6, o, { rate: 0.95 }); this.clip('force', 0.3, o, { rate: 1.3, len: 0.3 }); this.tone('sine', 170, 60, 0.18, 0.35, o); break;
      case 'spit': this.clip(this.any('spit', 3), 0.4, o, { rate: 0.62 }); break;
      case 'roar': this.clip('growl', 0.6, o, { rate: 0.34, len: 1.9, cut: 1500 }); this.clip('howl', 0.45, o, { rate: 0.42, len: 1.8, cut: 1100 }); this.tone('sawtooth', 92, 38, 1.4, 0.16, o); this.tone('sawtooth', 71, 33, 1.5, 0.14, o); this.burst(620, 120, 1.3, 0.2, o); break;
      case 'alert': this.clip('rift', 0.6, o, { rate: 0.55, vary: 0 }); this.tone('sine', 48, 96, 1.4, 0.4, o); [0, 0.24].forEach((d) => this.tone('triangle', 587, 580, 0.18, 0.1, o, d)); break;
      case 'dodge': this.burst(500, 4200, 0.2, 0.34, o, 'bandpass'); this.clip('thruster', 0.5, o, { rate: 1.7, len: 0.3 }); this.tone('sine', 300, 90, 0.16, 0.2, o); break;
      case 'perfect': this.tone('sine', 1318, 1318, 0.7, 0.16, o); this.tone('sine', 1976, 1976, 0.55, 0.08, o, 0.05); this.tone('sine', 110, 40, 0.5, 0.4, o); this.burst(6000, 400, 0.5, 0.12, o, 'bandpass'); break;
      case 'shield': this.clip('force', 0.6, o, { rate: 0.9, vary: 0.03 }); this.tone('triangle', 180, 520, 0.3, 0.18, o); break;
      case 'block': this.clip(this.any('metal', 5), 0.5, o, { rate: 1.25 }); this.tone('sine', 520, 260, 0.2, 0.22, o); break;
      case 'parry': this.clip(this.any('metal', 5), 0.8, o, { rate: 1.9 }); this.tone('triangle', 880, 1760, 0.3, 0.2, o); this.tone('sine', 90, 40, 0.3, 0.5, o); break;
      case 'arc': [0, 0.05, 0.11, 0.19].forEach((d, i) => this.tone('sawtooth', 1900 - i * 320, 90, 0.13, 0.13, o, d)); this.burst(7000, 700, 0.5, 0.5, o, 'highpass'); this.clip('boom2', 0.55, o, { rate: 1.5 }); this.dip(0.3); break;
      case 'well': this.tone('sine', 190, 34, 2.6, 0.5, o); this.clip('rift', 0.6, o, { rate: 0.45 }); this.burst(200, 1500, 2.4, 0.14, o, 'bandpass'); break;
      case 'drone': this.tone('triangle', 520, 1040, 0.16, 0.14, o); this.tone('triangle', 780, 1560, 0.16, 0.12, o, 0.13); this.clip('thruster', 0.35, o, { rate: 2, len: 0.5 }); break;
      case 'dshot': this.clip(this.any('pulse', 5), 0.13, o, { rate: 1.5 }); break;
      case 'charge': this.tone('sawtooth', 90, 760, 1.05, 0.12, o); this.tone('sine', 180, 1500, 1.05, 0.12, o); this.burst(300, 5000, 1.05, 0.1, o, 'bandpass'); break;
      case 'lance': this.clip('boom0', 0.9, o, { rate: 0.6 }); this.clip('low0', 0.8, o, { rate: 0.6 }); this.tone('sawtooth', 62, 48, 1.4, 0.3, o); this.burst(3000, 300, 1.4, 0.5, o); this.dip(0.8); break;
      case 'ray': this.burst(1800, 900, 0.16, 0.2, o, 'bandpass'); this.tone('sawtooth', 130, 120, 0.15, 0.12, o); break;
      case 'time': this.tone('sine', 900, 70, 1.3, 0.3, o); this.clip('warp', 0.6, o, { rate: 0.45, vary: 0 }); this.burst(4000, 150, 1.2, 0.2, o, 'bandpass'); break;
      case 'blink': this.clip('warpout', 0.45, o, { rate: 1.6 }); this.tone('sine', 1200, 200, 0.2, 0.12, o); break;
      case 'ring': this.tone('triangle', 660 * k, 660 * k, 0.3, 0.16, o); this.tone('sine', 990 * k, 990 * k, 0.4, 0.12, o, 0.06); break;
      case 'shard': [784, 1175, 1568].forEach((f, i) => this.tone('sine', f, f, 0.8, 0.13, o, i * 0.07)); break;
      case 'tick': this.tone('sine', 1500, 1300, 0.03, 0.03, o); break;
      case 'click': this.tone('triangle', 620, 440, 0.07, 0.1, o); break;
      case 'tell': this.tone('square', 740, 700, 0.09, 0.09, o); this.tone('square', 990, 940, 0.14, 0.09, o, 0.1); break;
      case 'launch': this.clip('rocket', 0.9, o, { rate: 0.85, vary: 0.1 }); this.burst(700, 3200, 0.5, 0.3, o, 'bandpass'); this.tone('sawtooth', 120, 420, 0.5, 0.1, o); break;
      case 'lock': this.tone('triangle', 1180 * k, 1180 * k, 0.055, 0.13, o); break;
      case 'flyby': this.burst(3200, 260, 0.55, 0.6, o, 'bandpass'); this.clip('thruster', 0.7, o, { rate: 1.5, len: 0.5 }); this.tone('sawtooth', 620, 170, 0.45, 0.12, o); break;
      case 'crash': this.clip(this.any('boom', 5), 1, o, { rate: 0.75, vary: 0.1, cut: far }); this.clip('low1', 0.7, o, { rate: 0.8 }); this.clip(this.any('metal', 5), 0.5, o, { rate: 0.55 }); this.burst(8000, 2600, 0.9, 0.3, o, 'highpass'); [0.07, 0.16, 0.24, 0.36].forEach((d) => this.tone('triangle', 2100 + Math.random() * 2400, 1700, 0.09, 0.05, o, d)); this.dip(near * 0.5); break;
      case 'buzz': this.tone('sawtooth', 210, 340, 0.55, 0.1, o); this.tone('sawtooth', 217, 352, 0.55, 0.1, o); break;
      case 'harpoon': this.clip(this.any('metal', 5), 0.6, o, { rate: 1.5 }); this.burst(900, 5200, 0.3, 0.3, o, 'bandpass'); this.tone('triangle', 260, 900, 0.22, 0.14, o); break;
      case 'snap': this.clip(this.any('metal', 5), 0.7, o, { rate: 1.1 }); this.tone('square', 420, 120, 0.12, 0.1, o); break;
      case 'leviathan': this.clip('growl', 0.8, o, { rate: 0.2, len: 3, cut: 1100 }); this.clip('howl', 0.7, o, { rate: 0.27, len: 3, cut: 900 }); this.tone('sawtooth', 58, 31, 2.4, 0.22, o); this.tone('sine', 41, 24, 2.6, 0.4, o); break;
      case 'win': [392, 523.3, 659.3, 784].forEach((f, i) => { this.tone('triangle', f, f, 0.7, 0.13, o, i * 0.1); this.tone('sine', f * 2, f * 2, 0.5, 0.05, o, i * 0.1); }); break;
      case 'buy': this.clip('force', 0.3, o, { rate: 1.6, len: 0.4 }); this.tone('triangle', 700, 1050, 0.18, 0.12, o); break;
      case 'deny': this.tone('square', 160, 120, 0.16, 0.06, o); break;
      case 'warp': this.clip('warp', 0.7, o, { rate: 0.8, vary: 0 }); this.clip('warpout', 0.5, o, { rate: 0.6, at: 0.35 }); this.tone('sine', 60, 520, 1, 0.3, o); this.burst(200, 5000, 0.9, 0.22, o, 'bandpass'); break;
      case 'power': this.clip('force', 0.7, o, { rate: 0.6, vary: 0 }); this.clip('low1', 0.6, o, { rate: 0.9 }); this.tone('sawtooth', 110, 660, 0.7, 0.11, o); this.tone('triangle', 220, 1320, 0.7, 0.14, o); break;
    }
  }
  /** Big hits push everything else down for a moment, so they read as big. */
  dip(k) { if (k < 0.08) return; if (this.songD && k > 0.25) { const m = this.songD.gain, s = this.ctx.currentTime; m.setTargetAtTime(1 - k * 0.5, s, 0.03); m.setTargetAtTime(1, s + 0.3, 0.45); } const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - k * 0.35, t + 0.05, 0.03); g.setTargetAtTime(1, t + 0.22, 0.25); }
}
