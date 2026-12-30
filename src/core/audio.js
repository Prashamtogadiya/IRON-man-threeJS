import { bin, json, raw } from './depot.js';
import { clamp, rand } from './util.js';
// Recordings, layered with a little synthesised weight,
// placed in 3D around the camera and sent through an echo that matches the world.
const FILES = ['spit0', 'spit1', 'spit2', 'engine', 'rift', 'growl', 'warp', 'amb', 'weird', 'howl'];
// One packed file with everything that shoots, burns, breaks or hits: studio recordings mixed in layers by tools/sounds.py, several versions of each. World beds are unpacked only when their world is entered.
const LATE = new Set(['boom', 'pop', 'huge', 'crash', 'lance', 'wellpop', 'far', 'stone', 'scrap', 'ice']), LOCAL = /^(bed|creak|crack)/, SPEED = 343;
// echo: seconds, wet level. wind, bed clip and its level. chord: drone notes in Hz.
const PLACE = {
  prime: { echo: [1.6, 0.2], wind: 0.03, bed: null, chord: [110, 164.8, 220, 277.2] }, neon: { echo: [2.4, 0.3], wind: 0.015, bed: ['amb', 0.1, 0.9], chord: [87.3, 130.8, 207.7, 261.6] },
  cinder: { echo: [2.6, 0.24], wind: 0.04, bed: ['bedlava', 0.3, 1], far: ['creak', 'rumble', 'stone', 'creak'], chord: [73.4, 110, 146.8, 174.6] }, cryon: { echo: [3.2, 0.32], wind: 0.04, bed: ['bedwind', 0.24, 1.15], far: ['crack', 'crack', 'creak', 'ice'], chord: [130.8, 196, 293.7, 392] },
  dune: { echo: [1.2, 0.13], wind: 0.05, bed: ['bedwind', 0.2, 0.85], far: ['rumble'], chord: [98, 146.8, 185, 220] }, xanthe: { echo: [4.2, 0.42], wind: 0.02, bed: ['bedalien', 0.16, 1], far: ['crack', 'creak'], chord: [92.5, 138.6, 233.1, 349.2] },
};
// Recorded CC0 music (see README): one calm track per world, one for fights, one for bosses. gain keeps the synth drone in balance.
const SONG = { prime: 'calm', dune: 'calm', cryon: 'calm', xanthe: 'dark', neon: 'dark', cinder: 'dark' };
// what the boots land on: [filter Hz, level, noise level, noise Hz, metal ring]
const FLOOR = { prime: [1500, 0.1, 0.05, 1900, 1], neon: [1700, 0.1, 0.1, 3400, 1], cinder: [1100, 0.09, 0.1, 1300, 0.8], cryon: [900, 0.05, 0.24, 2600, 0.4], dune: [700, 0.04, 0.22, 1500, 0.3], xanthe: [1000, 0.08, 0.09, 1100, 0.7] };
/** What each kind of monster sounds like. n pulses of a rough tone sliding from f[0] to f[1] Hz through a throat (band, width), over recorded growls slowed or sped to size. */
const VOX = {
  skitter: { n: 5, gap: 0.045, f: [1100, 1900], len: 0.04, band: 3100, q: 5, v: 0.11, type: 'square', clip: ['spit0', 0.3, 2.3, 0.2] }, stinger: { n: 2, gap: 0.16, f: [240, 380], len: 0.2, band: 1500, q: 2.4, v: 0.13, type: 'sawtooth', trem: 47 },
  brute: { n: 1, f: [74, 46], len: 0.95, band: 360, q: 1.6, v: 0.42, type: 'sawtooth', trem: 17, clip: ['roar', 0.6, 0.8, 1.3, 1600] }, gorehorn: { n: 2, gap: 0.22, f: [120, 78], len: 0.24, band: 620, q: 1.8, v: 0.3, type: 'sawtooth', trem: 29, breath: 0.5, clip: ['snarl', 0.6, 0.72, 0.7, 2200] },
  harrower: { n: 1, f: [560, 170], len: 0.7, band: 1300, q: 5, v: 0.17, type: 'sawtooth', trem: 36, clip: ['howl', 0.45, 0.8, 0.8] }, warden: { n: 3, gap: 0.13, f: [196, 233], len: 0.7, band: 700, q: 7, v: 0.13, type: 'triangle', chord: 1 },
  siege: { n: 1, f: [58, 88], len: 1.1, band: 300, q: 2, v: 0.36, type: 'square', trem: 11, clip: ['engine', 0.4, 0.5, 1] }, drake: { n: 1, f: [820, 330], len: 0.75, band: 1700, q: 3, v: 0.15, type: 'sawtooth', trem: 24, clip: ['snarl', 0.7, 0.6, 1.1] },
  wraith: { n: 1, f: [300, 520], len: 1.2, band: 900, q: 9, v: 0.12, type: 'triangle', trem: 6, breath: 0.4, clip: ['weird', 0.35, 1.3, 1.1] }, titan: { n: 1, f: [58, 34], len: 1.7, band: 260, q: 1.4, v: 0.5, type: 'sawtooth', trem: 13, clip: ['roar', 1, 0.55, 2.6, 1300] },
  leviathan: { n: 2, gap: 0.7, f: [92, 41], len: 1.6, band: 420, q: 2.6, v: 0.34, type: 'sawtooth', trem: 8, clip: ['howl', 0.8, 0.3, 2.6, 1000] },
  // machines: clicks, clipped speech and heavy joints
  tick: { n: 3, gap: 0.05, f: [1500, 2400], len: 0.03, band: 3600, q: 6, v: 0.07, type: 'square' }, mirage: { n: 5, gap: 0.08, f: [620, 170], len: 0.1, band: 1500, q: 9, v: 0.1, type: 'square', trem: 61 }, lattice: { n: 2, gap: 0.5, f: [72, 50], len: 1.3, band: 480, q: 3.5, v: 0.34, type: 'square', trem: 21, clip: ['creak', 0.75, 0.42, 1.7, 1900] },
  trooper: { n: 4, gap: 0.075, f: [310, 270], len: 0.05, band: 1150, q: 7, v: 0.08, type: 'square', trem: 90 }, lancer: { n: 3, gap: 0.1, f: [230, 170], len: 0.08, band: 900, q: 6, v: 0.1, type: 'sawtooth', trem: 70 }, marksman: { n: 2, gap: 0.12, f: [520, 760], len: 0.07, band: 1900, q: 9, v: 0.07, type: 'square' }, raptor: { n: 3, gap: 0.06, f: [420, 640], len: 0.05, band: 1700, q: 7, v: 0.08, type: 'square', trem: 80 },
  goliath: { n: 2, gap: 0.34, f: [66, 54], len: 0.6, band: 380, q: 3, v: 0.36, type: 'square', trem: 27, clip: ['servo', 0.6, 0.5, 0.9, 1500] }, vulture: { n: 1, f: [150, 210], len: 0.9, band: 800, q: 3, v: 0.14, type: 'sawtooth', trem: 33, clip: ['engine', 0.35, 0.8, 0.9] }, dart: { n: 2, gap: 0.09, f: [700, 1150], len: 0.07, band: 2300, q: 8, v: 0.08, type: 'sawtooth', trem: 55 }, dreadnought: { n: 1, f: [55, 52], len: 3.2, band: 280, q: 1.3, v: 0.46, type: 'sawtooth', chord: 1, trem: 4 },
  // the great ones
  cairn: { n: 1, f: [50, 29], len: 2.1, band: 230, q: 1.3, v: 0.55, type: 'sawtooth', trem: 9, clip: ['rumble', 0.95, 0.6, 2.4, 950] }, worm: { n: 1, f: [66, 29], len: 2.5, band: 310, q: 1.5, v: 0.55, type: 'sawtooth', trem: 15, breath: 0.7, clip: ['roar', 1, 0.42, 3.1, 1150] }, undertow: { n: 2, gap: 0.9, f: [112, 43], len: 1.9, band: 540, q: 3, v: 0.36, type: 'sawtooth', trem: 6, clip: ['howl', 0.9, 0.24, 3.1, 900] },
  prism: { n: 4, gap: 0.21, f: [880, 1320], len: 1.5, band: 2100, q: 14, v: 0.13, type: 'triangle', chord: 1, trem: 7, clip: ['weird', 0.5, 1.7, 1.6] },
};
export class Sound {
  constructor() { this.volume = 0.6; this.music = 0.5; this.effects = 1; this.songs = {}; this.mood = 'calm'; this.last = {}; this.buf = {}; this.kit = {}; this.was = {}; this.lag = 0; this.place = 'prime'; }
  /** Fetches the sounds. Called when the first picture stands, or by the first sound. */
  fetch() { this.pack ??= Promise.all([json('snd/pack.json'), bin('snd/pack.bin')]).catch(() => null); this.raw ??= Promise.all(FILES.map(async (f) => [f, await raw(`snd/${f}.ogg`)])).catch(() => []); }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } this.fetch();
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
    Promise.all([this.raw, this.pack]).then(async ([list, pack]) => { await Promise.all(list.map(([k, a]) => this.decode(k, a))); if (pack) { [this.index, this.blob] = [pack[0], pack[1]]; const L = Object.keys(this.index.clips), first = ['pulse', 'step', 'servo', 'boost', 'rack', 'eject', 'ignite', 'pop', 'boom']; await this.unpack(first); await this.unpack(L.filter((k) => !LOCAL.test(k))); }
      this.thrustLoop = this.loop('thrust0', 1); this.engineLoop = this.loop('turbine0', 0.9); this.beamLoop = this.loop('beam0', 1); this.flightV = [0, 1, 2, 3].map(() => { const v = this.loop('flight0', 1, true); return v; }).filter(Boolean); this.ready = true; this.setWorld(this.place); });
    this.setWorld(this.place);
  }
  /** Turns a file into sound, and measures how loud its loudest moment is so that every clip can be played at a known level. */
  async decode(k, a) { try { const x = await this.ctx.decodeAudioData(a); let e = 0; const c = x.getChannelData(0), w = 2048; for (let i = 0; i < c.length; i += w) { let s = 0; for (let j = i; j < Math.min(i + w, c.length); j++) s += c[j] * c[j]; e = Math.max(e, s / w); } x.level = 0.22 / Math.max(0.02, Math.sqrt(e)); this.buf[k] = x; } catch { /* the synth layer still plays */ } }
  async unpack(names) { if (!this.blob) return; await Promise.all(names.filter((k) => this.index.clips[k] && !this.kit[k]).map(async (k) => { const L = this.index.clips[k]; await Promise.all(L.map(([at, n], i) => this.decode(k + i, this.blob.slice(at, at + n)))); this.kit[k] = L.length; })); }
  /** Plays one of the versions of a packed sound, never the same one twice in a row. */
  take(k, vol, o, opt) { const n = this.kit[k]; if (!n) return; let i = Math.floor(Math.random() * n); if (n > 1 && i === this.was[k]) i = (i + 1) % n; this.was[k] = i; this.clip(k + i, vol, o, opt); }
  /** place: give the loop its own position in the world. */
  loop(k, rate, place = false) { const x = this.buf[k]; if (!x) return null; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = x; s.loop = true; const whole = this.index?.loops.includes(k.replace(/\d+$/, '')), cut = whole ? 0 : Math.min(0.12, x.duration * 0.1); if (place) { const p = this.panner(), wet = this.ctx.createGain(); wet.gain.value = 0.5; s.loopStart = 0; s.loopEnd = x.duration; g.gain.value = 0; s.connect(g).connect(p); p.connect(this.duck); p.connect(wet).connect(this.echo); s.start(0, Math.random() * x.duration); return { s, g, p, level: x.level }; } s.loopStart = cut; s.loopEnd = x.duration - cut; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g).connect(this.duck); s.start(0, cut); return { s, g, level: x.level }; }
  setWorld(id) {
    this.place = id; const C = this.ctx, P = PLACE[id]; if (!C || !P) return; const t = C.currentTime, [sec, wet] = P.echo, n = Math.floor(C.sampleRate * sec), ir = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const k = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * k); d[i] = lp * (1 - k) ** 3; } for (let e = 0; e < 5; e++) d[Math.floor(C.sampleRate * (0.02 + e * 0.027 + ch * 0.006))] += 0.6 / (e + 1); }
    this.echo.buffer = ir; this.wet.gain.setTargetAtTime(wet, t, 0.3); this.airG = P.wind; if (this.playing) { const m = this.mood; this.playing = null; this.setMood(m); }
    this.voices.forEach((v, i) => { v.os.forEach((o) => o.frequency.setTargetAtTime(P.chord[i], t, 0.8)); });
    if (this.bed) { this.bed.g.gain.setTargetAtTime(0, t, 0.4); this.bed.s.stop(t + 2); this.bed = null; } if (P.bed) { const lay = () => { if (this.place !== id || this.bed) return; const k = P.bed[0], b = this.loop(this.kit[k] ? k + '0' : k, P.bed[2]); if (b) { b.g.gain.setTargetAtTime(P.bed[1] * b.level, C.currentTime, 1.2); this.bed = b; } }; lay(); if (!this.bed && this.ready) this.unpack([P.bed[0]]).then(lay); } if (this.ready && P.far) this.unpack(P.far);
  }
  /** Loads a track the first time it is wanted; long tracks are dropped again when they fall silent, to save memory. */
  async song(k) {
    const S = this.songs; if (S[k]) return S[k]; const o = S[k] = { g: this.ctx.createGain(), k, to: 0 }; o.g.gain.value = 0; o.g.connect(this.songQ);
    try { const b = await this.ctx.decodeAudioData(await raw(`mus/${k}.ogg`)); if (S[k] !== o) return o; o.s = this.ctx.createBufferSource(); o.s.buffer = b; o.s.loop = true; o.s.connect(o.g); o.s.start(0, k === 'calm' ? Math.random() * 60 : 0); } catch { /* the drone still plays */ } return o;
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
    if (this.thrustLoop && this.engineLoop) { const L = this.thrustLoop, E = this.engineLoop, B = this.beamLoop; set(L.g.gain, thrust * (0.13 + 0.27 * fast) * L.level); set(L.s.playbackRate, 0.75 + 0.55 * fast + thrust * 0.15, 0.15); set(E.g.gain, thrust * (0.13 + 0.06 * fast) * E.level); set(E.s.playbackRate, 0.8 + 0.7 * fast, 0.2); if (B) set(B.g.gain, beam ? 0.3 * B.level : 0, 0.05); if (B) set(B.s.playbackRate, beam ? 1 + 0.03 * Math.sin(t * 9) : 0.8, 0.12); }
    if (!!beam !== !!this.beamWas) { this.beamWas = !!beam; this.play(beam ? 'beamon' : 'beamoff'); } set(this.beamG.gain, beam ? 0.035 : 0, 0.05);
    this.voices.forEach((v, i) => set(v.g.gain, 0.05 * (0.65 + 0.35 * Math.sin(t * (0.11 + i * 0.037) + i * 2)) / (1 + i * 0.35), 0.6)); set(this.mf.frequency, 380 + 170 * Math.sin(t * 0.09) + fight * 620, 0.8); set(this.heart.gain, fight * 0.8, 0.6);
    if (t > this.beat - 0.1) { const p = this.hg.gain, b = Math.max(this.beat, t); for (const [o, v] of [[0, 1], [0.21, 0.6]]) { p.setValueAtTime(0.0001, b + o); p.linearRampToValueAtTime(v, b + o + 0.012); p.exponentialRampToValueAtTime(0.0001, b + o + 0.19); } this.beat = b + 0.86; }
  }
  /** One call: kind is 'idle', 'hurt', 'rage' or 'die'. */
  creature(type, kind, near, at) {
    const X = VOX[type]; if (!X || !this.ctx || near < 0.03) return; const now = this.ctx.currentTime, key = type + kind; if (now - (this.last[key] ?? -1) < (kind === 'hurt' ? 0.22 : 0.4)) return; this.last[key] = now; const C = this.ctx, o = this.out(near, at, near > 0.6 ? 0.5 : 1), K = { idle: [1, 1, 0.55], hurt: [1.3, 0.55, 0.75], rage: [0.94, 1.25, 1.25], die: [0.86, 1.6, 1.1] }[kind], size = rand(0.92, 1.1);
    const bf = C.createBiquadFilter(), g = C.createGain(); bf.type = 'bandpass'; bf.Q.value = X.q; bf.connect(g).connect(o); g.gain.value = X.v * K[2] * 3.2; const n = kind === 'hurt' ? 1 : X.n, end = kind === 'die' ? 0.55 : 1;
    for (let i = 0; i < n; i++) { const t = now + i * (X.gap ?? 0) * rand(0.85, 1.2), L = X.len * K[1]; bf.frequency.setValueAtTime(X.band * size * K[0], t); bf.frequency.linearRampToValueAtTime(X.band * size * K[0] * (kind === 'die' ? 0.4 : 1.35), t + L * 0.4); bf.frequency.linearRampToValueAtTime(X.band * size * 0.7, t + L);
      for (const det of X.chord ? [0, 386, 702] : [-14, 17]) { const s = C.createOscillator(), a = C.createGain(); s.type = X.type; s.detune.value = det; const f0 = X.f[0] * size * K[0], f1 = X.f[1] * size * K[0] * end; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + L); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.5, t + L * 0.14); a.gain.exponentialRampToValueAtTime(0.0001, t + L); if (X.trem) { const l = C.createOscillator(), lg = C.createGain(); l.frequency.value = X.trem * rand(0.85, 1.2); lg.gain.value = f0 * 0.16; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + L); } s.connect(a).connect(bf); s.start(t); s.stop(t + L + 0.02); } }
    if (X.breath) this.burst(X.band * 2.2, X.band * 0.8, X.len * K[1] * n, X.breath * 0.4 * K[2], o, 'bandpass'); if (X.clip && kind !== 'hurt') { const [k, vol, rate, len, cut] = X.clip; const how = { rate: rate * size * (kind === 'die' ? 0.8 : 1), len: len * Math.min(1.3, K[1]), cut: cut ?? 0 }; if (this.kit[k]) this.take(k, vol * K[2] * 0.7, o, how); else this.clip(k, vol * K[2] * 0.7, o, how); }
  }
  /** The world around you: rain, traffic, voices in the street, birds by day and insects by night, and gusts between towers. All of it fades as you climb. */
  ambience(dt, { rain = 0, storm = 0, high = 0, city = 0, night = 0, wild = 0, near = 0, speed = 0, water = 0 }) {
    const C = this.ctx; if (!C || !this.noise) return; if (water > 0.02 && !this.sea) { this.sea = {}; this.unpack(['bedwater']).then(() => { this.sea = this.loop('bedwater0', 1) ?? {}; }); } if (this.sea?.g) this.sea.g.gain.setTargetAtTime(water * 0.3 * this.sea.level, C.currentTime, 0.5); const t = C.currentTime, A = this.amb ??= this.makeAmbience(), set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k), low = clamp(1 - high / 110), street = clamp(1 - high / 38), calm = 1 - rain * 0.55;
    set(A.rain.gain, rain * (0.1 + 0.09 * storm)); set(A.drops.gain, rain * 0.05 * (0.35 + street)); set(A.road.gain, city * (0.03 + 0.12 * low) * (1 - night * 0.35)); set(A.roadF.frequency, 130 + 300 * street); set(A.gust.gain, clamp(storm * 0.16 + near * clamp(speed / 40) * 0.12 + city * clamp((high - 25) / 120) * 0.05) * (0.7 + 0.5 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 1.9))); set(A.gustF.frequency, 260 + 170 * Math.sin(t * 0.43) + speed * 5);
    A.talk.forEach((v, i) => { if (t > v.next) { v.next = t + rand(0.09, 0.32); const on = Math.random() < 0.62; v.f.frequency.setTargetAtTime(v.base * rand(0.75, 1.5), t, 0.03); v.g.gain.setTargetAtTime(on ? city * street * street * calm * 0.05 * rand(0.4, 1) * (1 - night * 0.6) : 0.0001, t, 0.035); } });
    if ((this.ambT = (this.ambT ?? 4) - dt) <= 0) { this.ambT = rand(1.6, 5); if (city && low > 0.05) { const a = rand(6.28), c = this.cam?.position ?? { x: 0, y: 0, z: 0 }, at = { x: c.x + Math.cos(a) * 60, y: 1, z: c.z + Math.sin(a) * 60 }, r = Math.random(); if (r < 0.3) this.play('horn', 0.16 * low, at); else if (r < 0.42) this.siren(0.05 * low, at); else if (r < 0.62) this.play('passby', 0.35 * street, at); else if (!night && rain < 0.1) this.birds(0.05 * low, at); else if (night > 0.5 && rain < 0.1) this.insects(0.02 * street); } }
    // things happening far away in this world: ice splitting, steel giving way, a mountain grumbling
    const F = PLACE[this.place].far; if (F && (this.farT = (this.farT ?? 6) - dt) <= 0) { this.farT = rand(7, 19); const k = F[Math.floor(Math.random() * F.length)]; if (this.kit[k]) { const a = rand(6.28), c = this.cam?.position ?? { x: 0, y: 0, z: 0 }, v = rand(0.14, 0.34); this.take(k, 1, this.out(v, { x: c.x + Math.cos(a) * 120, y: c.y + 10, z: c.z + Math.sin(a) * 120 }, 2.2), { rate: rand(0.75, 1.05), cut: 1800 }); } }
  }
  makeAmbience() {
    const C = this.ctx, src = (type, f, q, to = this.duck) => { const s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(to); s.start(0, Math.random() * 2); return { b, g }; };
    const rain = src('highpass', 1500, 0.3), drops = src('bandpass', 5200, 1.2), road = src('lowpass', 200, 0.7), gust = src('bandpass', 300, 3.2), talk = [310, 480, 620, 850, 1150].map((f) => { const x = src('bandpass', f, 6); return { f: x.b, g: x.g, base: f, next: 0 }; });
    return { rain: rain.g, drops: drops.g, road: road.g, roadF: road.b, gust: gust.g, gustF: gust.b, talk };
  }
  siren(vol, at) { if (!this.ctx) return; const o = this.out(vol, at, 1.4); for (let i = 0; i < 5; i++) { this.tone('triangle', 620, 1180, 0.62, 0.5, o, i * 1.25); this.tone('triangle', 1180, 620, 0.62, 0.5, o, i * 1.25 + 0.62); } }
  birds(vol, at) { const o = this.out(vol, at, 0.8), f = rand(2600, 4200); for (let i = 0, d = 0; i < 3 + rand(4); i++) { this.tone('sine', f * rand(0.85, 1.2), f * rand(0.8, 1.35), rand(0.05, 0.13), 0.8, o, d); d += rand(0.1, 0.24); } }
  insects(vol) { const o = this.out(vol, null, 0.3); for (let i = 0; i < 9; i++) this.tone('square', 4300, 4350, 0.03, 0.4, o, i * 0.07); }
  /** A recorded line, coloured by who is speaking and through what. */
  async speech(id, who, len) {
    const C = this.ctx, my = (this.speechN = (this.speechN ?? 0) + 1); let b; try { b = await C.decodeAudioData(await raw(`vo/${id}.ogg`)); } catch { return; } if (my !== this.speechN) return; this.hush(false); len(b.duration);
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
    if (at) { const p = this.panner(); p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; g.connect(p); end = p; } // loudness by distance is set by the caller
    end.connect(this.duck); const s = C.createGain(); s.gain.value = wet; end.connect(s).connect(this.echo); return g;
  }
  panner() { const p = this.ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 1e4; return p; }
  /** Burning motors near the ear: up to four, each heard where it is, higher while it comes closer and lower once it has passed. list: things with p, v and loud. */
  flights(list, own) {
    if (!this.ctx || !this.flightV?.length || !this.cam) return; const t = this.ctx.currentTime, c = this.cam.position, near = list.map((o) => [o, o.p.distanceTo(c)]).filter(([, d]) => d < 150).sort((a, b) => a[1] - b[1]);
    this.flightV.forEach((V, i) => { const q = near[i]; if (!q) { V.g.gain.setTargetAtTime(0, t, 0.08); return; } const [o, d] = q, k = 1 / (d || 1), away = ((o.v.x - own.x) * (o.p.x - c.x) + (o.v.y - own.y) * (o.p.y - c.y) + (o.v.z - own.z) * (o.p.z - c.z)) * k; V.g.gain.setTargetAtTime(0.5 * (o.loud ?? 1) * V.level * (1 - d / 150) ** 1.6, t, 0.05); V.s.playbackRate.setTargetAtTime((o.pitch ?? 1) * SPEED / Math.max(120, SPEED + clamp(away, -170, 170)), t, 0.04); V.p.positionX.value = o.p.x; V.p.positionY.value = o.p.y; V.p.positionZ.value = o.p.z; });
  }
  clip(k, vol, o, { rate = 1, vary = 0.08, len = 0, at = 0, cut = 0 } = {}) {
    const x = this.buf[k]; if (!x) return; const C = this.ctx, t = C.currentTime + at + this.lag, s = C.createBufferSource(), g = C.createGain(); s.buffer = x; s.playbackRate.value = rate * rand(1 - vary, 1 + vary); g.gain.value = vol * x.level; let n = s; if (cut) { const f = C.createBiquadFilter(); f.frequency.value = cut; s.connect(f); n = f; }
    n.connect(g).connect(o); if (len) { g.gain.setValueAtTime(vol * x.level, t + len * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.start(t); s.stop(t + len); } else s.start(t);
  }
  any(k, n) { return k + Math.floor(Math.random() * n); }
  tone(type, f0, f1, dur, vol, o, delay = 0) { const C = this.ctx, t = C.currentTime + delay + this.lag, s = C.createOscillator(), g = C.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02); }
  burst(f0, f1, dur, vol, o, type = 'lowpass') { const C = this.ctx, t = C.currentTime + this.lag, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur); }
  /** near: 0..1 loudness from distance. at: world position, for direction. */
  play(name, near = 1, at = null, k = 1) {
    if (!this.ctx || near <= 0.02) return; const now = this.ctx.currentTime; if (now - (this.last[name] ?? -1) < 0.045) return; this.last[name] = now; this.lag = at && this.cam && LATE.has(name) ? Math.min(1.1, Math.max(0, Math.hypot(at.x - this.cam.position.x, at.y - this.cam.position.y, at.z - this.cam.position.z) - 6) / SPEED) : 0; // sound travels: a far blast is seen first and heard after
    const o = this.out(near, at, near > 0.6 ? 0.5 : 1), far = near < 0.45 ? 900 + near * 5000 : 0; // distant blasts lose their crack
    const T = (k, vol, opt) => this.take(k, vol, o, opt), late = this.lag;
    switch (name) {
      // --- weapons
      // the hand emitter: a short rising whine as it fills, then a hard push of air with a falling note, and a thump in the chest
      case 'pulse': { const j = rand(0.95, 1.06); this.tone('triangle', 780 * j, 2700 * j, 0.06, 0.085, o); this.tone('sine', 1900 * j, 260 * j, 0.17, 0.2, o, 0.045); this.tone('triangle', 640 * j, 95, 0.24, 0.2, o, 0.045); this.tone('sine', 168, 40, 0.24, 0.5, o, 0.04); this.burst(6400, 420, 0.2, 0.36, o); T('pulsebig', 0.2, { rate: 1.45 * j, len: 0.4 }); break; }
      case 'pulsebig': this.tone('triangle', 520, 2300, 0.09, 0.12, o); this.tone('sine', 1500, 170, 0.32, 0.24, o, 0.07); this.tone('sine', 140, 30, 0.42, 0.6, o, 0.06); this.burst(5200, 260, 0.36, 0.42, o); T('pulsebig', 0.75, { rate: 0.92 }); this.dip(0.2); break;
      case 'awake': this.tone('sine', 58, 116, 0.9, 0.3, o); this.tone('sine', 330, 990, 0.7, 0.05, o, 0.05); this.tone('triangle', 165, 660, 0.8, 0.05, o); this.burst(400, 3600, 0.8, 0.1, o, 'bandpass'); break;
      case 'nano': { const f = 1500 + 2600 * k * rand(0.7, 1.3); this.tone('triangle', f, f * rand(1.2, 1.7), 0.045, 0.028, o); this.tone('sine', f * 0.31, f * 0.36, 0.08, 0.03, o, 0.012); this.burst(2600 + 4200 * k, 5200, 0.06, 0.07, o, 'bandpass'); if (Math.random() < 0.3) T('metal', 0.05, { rate: 1.9 + k, vary: 0.3, len: 0.09 }); break; }
      case 'stage': T('boost', 0.6 * k, { rate: 0.8 + 0.4 * k, len: 0.8 }); this.tone('sine', 62 + 40 * k, 130 + 90 * k, 0.4, 0.26 * k, o); this.burst(900, 4200, 0.34, 0.14 * k, o, 'bandpass'); break;
      case 'thud': this.tone('sine', 128, 44, 0.2, 0.42 * k, o); this.burst(1500, 220, 0.14, 0.3 * k, o); T('metal', 0.26 * k, { rate: 0.62, vary: 0.1, len: 0.4 }); break;
      case 'hit': T('metal', 0.34, { rate: 1.35, vary: 0.2, len: 0.22 }); break;
      case 'rack': T('rack', 0.55); break;
      case 'rackoff': T('rackoff', 0.34); break;
      case 'eject': T('eject', 0.5, { vary: 0.12 }); break;
      case 'missile': T('ignite', 0.72, { vary: 0.12, cut: far }); break;
      case 'heavy': T('heavy', 1.05); this.tone('sine', 74, 26, 0.9, 0.5, o); this.dip(0.45); break;
      case 'split': T('pop', 0.7, { rate: 1.35, cut: far }); T('eject', 0.5, { rate: 0.8 }); break;
      case 'boom': if (near > 0.34) { T('boom', 0.95, { cut: far }); this.tone('sine', 82, 23, 0.95, 0.42 * near, o); } if (near < 0.6) T('far', 0.9 * (1 - near * 0.5)); this.dip(near * 0.42, late); break;
      case 'pop': if (near > 0.3) T('pop', 0.8, { cut: far, vary: 0.13 }); else T('far', 0.7, { rate: 1.35 }); this.dip(near * 0.22, late); break;
      case 'huge': T('huge', 1.15, { cut: far }); if (near < 0.5) T('far', 0.8, { rate: 0.85 }); this.tone('sine', 62, 19, 1.8, 0.6 * near, o); this.dip(near * 0.9, late); break;
      case 'slam': T('slam', 1.05, { cut: far }); this.tone('sine', 70, 21, 1, 0.5, o); this.dip(near * 0.6); break;
      case 'punch': T('punch', 0.85); T('metal', 0.3, { rate: 0.75 }); break;
      case 'swing': T('swing', 0.4 * k); break;
      case 'whoosh': T('swing', 0.42, { rate: 0.85 }); break;
      case 'smack': T('punch', 0.95); T('metal', 0.42, { rate: 0.9, vary: 0.14 }); break;
      case 'smash': T('smash', 1.1); this.tone('sine', 104, 26, 0.45, 0.5, o); this.dip(0.5); break;
      case 'grab': T('metal', 0.55, { rate: 0.6 }); T('servo', 0.5, { rate: 0.7 }); T('creak', 0.16, { rate: 1.6, len: 0.7 }); break;
      case 'throw': T('boost', 0.55, { rate: 1.3, len: 0.7 }); T('swing', 0.6, { rate: 0.8 }); break;
      case 'screech': T('snarl', 0.4, { rate: 1.35, vary: 0.15 }); this.clip('howl', 0.35, o, { rate: 1.5, vary: 0.2, len: 0.6 }); break;
      // --- the suit
      case 'step': { const [cut, m, nl, nf, ring] = FLOOR[this.place]; T('step', m * 3.4, { rate: 0.98, vary: 0.07, cut: cut * 2.4 }); this.burst(nf, nf * 0.4, 0.09 + nl * 0.4, nl, o, 'bandpass'); if (ring > 0.5 && Math.random() < 0.4) T('servo', 0.03 * ring, { rate: 1.2 }); break; }
      case 'stomp': T('stomp', 0.8); break;
      case 'servo': T('servo', 0.075, { vary: 0.16 }); break;
      case 'plate': T('plate', 0.5, { vary: 0.12 }); this.tone('sine', 130, 60, 0.09, 0.12, o); break;
      case 'visor': T('servo', 0.18, { rate: 1.1 }); T('plate', 0.6, { rate: 0.85, at: 0.15 }); this.tone('sine', 190, 70, 0.12, 0.2, o, 0.17); this.tone('sine', 880, 1320, 0.22, 0.045, o, 0.3); break;
      case 'spark': T('zap', 0.24, { rate: 1.3, len: 0.16 }); break;
      case 'liftoff': T('liftoff', 0.95, { vary: 0.04 }); this.tone('sine', 50, 104, 0.42, 0.3, o); this.dip(0.3); break;
      case 'boost': T('boost', 0.85, { vary: 0.05 }); this.tone('sine', 84, 32, 0.5, 0.4, o); break;
      case 'brake': T('brake', 0.5); break;
      case 'skid': T('metal', 0.22 * k, { rate: 0.55, len: 0.7, vary: 0.1 }); this.burst(2600, 700, 0.42, 0.2 * k, o, 'bandpass'); this.burst(420, 160, 0.4, 0.22 * k, o); T('servo', 0.12 * k, { rate: 0.7 }); break;
      case 'splash': T('stomp', 0.22, { rate: 0.7, cut: 700 }); this.burst(1500, 260, 0.5, 0.34, o); this.burst(5200, 1500, 0.8, 0.16, o, 'highpass'); this.burst(700, 2600, 0.35, 0.12, o, 'bandpass'); break;
      case 'land': T('stomp', 0.4, { rate: 1.12 }); this.burst(900, 180, 0.2, 0.12, o); break;
      case 'ignite': T('boost', 0.7, { rate: 1.22, len: 1 }); break;
      case 'dodge': T('boost', 0.55, { rate: 1.5, len: 0.5 }); T('swing', 0.5, { rate: 1.1 }); break;
      case 'hurt': T('punch', 0.6, { rate: 0.9 }); T('metal', 0.6, { rate: 0.8 }); if (Math.random() < 0.4) T('zap', 0.2, { at: 0.05 }); break;
      // --- things that break, weather, streets
      case 'thunder': if (near > 0.5) T('thunder', 1.1, { vary: 0.05 }); if (near < 0.75) T('rumble', 0.9, { vary: 0.06 }); break;
      case 'glass': T('glass', 0.7, { vary: 0.1 }); break;
      case 'stone': T('stone', 0.7, { vary: 0.1, cut: far }); break;
      case 'scrap': T('scrap', 0.6, { vary: 0.1, cut: far }); break;
      case 'ice': T('ice', 0.85, { vary: 0.1, cut: far }); break;
      case 'crash': T('crash', 1.05, { cut: far }); if (near < 0.5) T('far', 0.7); this.dip(near * 0.5, late); break;
      case 'passby': { const f = rand(70, 105); this.tone('sawtooth', f * 1.25, f * 0.8, 1.7, 0.16, o); this.burst(900, 300, 1.6, 0.3, o, 'bandpass'); break; }
      case 'horn': [370, 466].forEach((f) => { this.tone('sawtooth', f, f * 0.995, 0.45, 0.07, o); this.tone('square', f, f, 0.45, 0.03, o); }); break;
      case 'near': T('flyby', 0.6, { rate: 1.3 }); break;
      case 'flyby': T('flyby', 0.95, { rate: 1.05, vary: 0.12 }); break;
      // --- menus and signals
      case 'type': this.tone('triangle', 1250, 1220, 0.022, 0.018, o); break;
      case 'open': this.tone('sine', 330, 495, 0.13, 0.08, o); this.burst(900, 3000, 0.14, 0.05, o, 'bandpass'); break;
      case 'close': this.tone('sine', 495, 330, 0.12, 0.07, o); this.burst(3000, 800, 0.12, 0.04, o, 'bandpass'); break;
      case 'shutter': this.burst(5000, 1800, 0.04, 0.3, o, 'highpass'); this.burst(3600, 1400, 0.05, 0.22, o, 'highpass'); this.tone('square', 1800, 900, 0.02, 0.05, o); break;
      case 'select': T('plate', 0.3, { rate: 1.25 }); this.tone('sine', 740 * k, 740 * k, 0.09, 0.07, o); break;
      case 'catch': [523, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.45, 0.11, o, i * 0.06)); T('shield', 0.3, { rate: 1.4, len: 0.4 }); break;
      case 'call': [0, 0.16].forEach((d) => { this.tone('sine', 1175, 1175, 0.12, 0.12, o, d); this.tone('sine', 1760, 1760, 0.1, 0.05, o, d + 0.02); }); break;
      case 'alert': this.clip('rift', 0.6, o, { rate: 0.55, vary: 0 }); T('rumble', 0.4, { rate: 1.1, len: 4 }); this.tone('sine', 48, 96, 1.4, 0.4, o); [0, 0.24].forEach((d) => this.tone('triangle', 587, 580, 0.18, 0.1, o, d)); break;
      case 'tick': this.tone('sine', 1500, 1300, 0.03, 0.03, o); break;
      case 'click': this.tone('triangle', 620, 440, 0.07, 0.1, o); break;
      case 'tell': [0, 0.19, 0.38].forEach((d, i) => this.tone('square', 620 + i * 170, 600 + i * 170, 0.08, 0.075 + i * 0.015, o, d)); this.tone('sine', 110, 220, 0.62, 0.16, o); break; // three rising steps: on the third it strikes
      case 'lockon': this.tone('triangle', 880 * k, 880 * k, 0.05, 0.11, o); this.tone('triangle', 1320 * k, 1320 * k, 0.09, 0.12, o, 0.06); break;
      case 'lockoff': this.tone('triangle', 990, 620, 0.12, 0.08, o); break;
      case 'lock': this.tone('triangle', 1180 * k, 1180 * k, 0.055, 0.13, o); break;
      case 'win': [392, 523.3, 659.3, 784].forEach((f, i) => { this.tone('triangle', f, f, 0.7, 0.13, o, i * 0.1); this.tone('sine', f * 2, f * 2, 0.5, 0.05, o, i * 0.1); }); break;
      case 'buy': T('plate', 0.35); this.tone('triangle', 700, 1050, 0.18, 0.12, o); break;
      case 'deny': this.tone('square', 160, 120, 0.16, 0.06, o); break;
      case 'ring': this.tone('triangle', 660 * k, 660 * k, 0.3, 0.16, o); this.tone('sine', 990 * k, 990 * k, 0.4, 0.12, o, 0.06); break;
      case 'shard': [784, 1175, 1568].forEach((f, i) => this.tone('sine', f, f, 0.8, 0.13, o, i * 0.07)); break;
      case 'warp': this.clip('warp', 0.6, o, { rate: 0.8, vary: 0 }); T('time', 0.6, { rate: 1.1 }); this.tone('sine', 60, 520, 1, 0.3, o); this.burst(200, 5000, 0.9, 0.2, o, 'bandpass'); break;
      // --- powers
      case 'power': T('beamon', 0.9, { rate: 0.85 }); T('shield', 0.5, { rate: 0.7 }); this.tone('sawtooth', 110, 660, 0.7, 0.07, o); this.tone('triangle', 220, 1320, 0.7, 0.1, o); this.dip(0.3); break;
      case 'beamon': T('beamon', 0.75); break;
      case 'beamoff': T('beamoff', 0.45); break;
      case 'perfect': this.tone('sine', 1318, 1318, 0.7, 0.16, o); this.tone('sine', 1976, 1976, 0.55, 0.08, o, 0.05); this.tone('sine', 110, 40, 0.5, 0.4, o); T('time', 0.35, { rate: 1.5, len: 0.9 }); break;
      case 'shield': T('shield', 0.75); break;
      case 'block': T('block', 0.7, { vary: 0.1 }); break;
      case 'parry': T('parry', 0.95); this.tone('triangle', 880, 1760, 0.3, 0.12, o); this.dip(0.3); break;
      case 'windup': T('charge', 0.6, { rate: 1.25, vary: 0.02 }); T('whine', 0.3, { rate: 0.8 }); this.tone('sine', 90, 420, 1.15, 0.12, o); this.tone('sawtooth', 60, 240, 1.15, 0.035, o); break;
      case 'full': this.tone('sine', 1050, 1050, 0.22, 0.12, o); this.tone('sine', 1575, 1575, 0.3, 0.07, o, 0.05); T('block', 0.3, { rate: 1.5 }); break;
      case 'cannon': T('heavy', 0.75 * k, { rate: 1.25 }); T('pulsebig', 0.95 * k, { rate: 0.75 }); T('lance', 0.4 * k, { rate: 1.7, len: 0.9 }); this.tone('sine', 130, 27, 0.7, 0.55 * k, o); this.dip(0.5 * k); break;
      case 'flares': for (let i = 0; i < 5; i++) { T('eject', 0.55, { rate: 1.1 + i * 0.05, at: i * 0.07, vary: 0.1 }); T('ignite', 0.24, { rate: 1.7, at: i * 0.07, len: 0.5, vary: 0.15 }); } break;
      case 'scan': this.tone('sine', 420, 2100, 0.5, 0.11, o); this.tone('sine', 2100, 1400, 0.7, 0.06, o, 0.35); T('shield', 0.35, { rate: 1.7, len: 0.7 }); this.burst(300, 6000, 0.8, 0.06, o, 'bandpass'); break;
      case 'blade': T('servo', 0.2, { rate: 1.5 }); T('parry', 0.5, { rate: 1.35, at: 0.05 }); T('zap', 0.35, { rate: 0.6, at: 0.05 }); this.tone('sawtooth', 70, 210, 0.35, 0.09, o, 0.05); break;
      case 'bladeoff': T('parry', 0.25, { rate: 0.9, len: 0.4 }); T('plate', 0.45, { at: 0.18 }); this.tone('sawtooth', 200, 60, 0.3, 0.06, o); break;
      case 'slash': T('swing', 0.6 * k, { rate: 1.2 }); T('zap', 0.2 * k, { rate: 0.55, len: 0.35, vary: 0.15 }); this.tone('sawtooth', 190, 95, 0.22, 0.09 * k, o); this.burst(1200, 5200, 0.16, 0.09 * k, o, 'bandpass'); break;
      case 'cutin': T('zap', 0.55, { rate: 0.8, len: 0.4 }); T('metal', 0.7, { rate: 1.25, vary: 0.12 }); T('punch', 0.5, { rate: 1.1 }); this.tone('sine', 120, 38, 0.25, 0.3, o); break;
      case 'lasers': T('servo', 0.25, { rate: 0.8 }); T('charge', 0.55, { rate: 1.9, len: 0.4 }); T('beamon', 0.9, { rate: 1.3, at: 0.3 }); this.tone('sawtooth', 310, 290, 1.35, 0.075, o, 0.32); this.tone('sawtooth', 467, 440, 1.35, 0.05, o, 0.32); this.burst(5200, 3000, 1.3, 0.12, o, 'highpass'); this.dip(0.35, 0.3); break;
      case 'legion': [220, 277, 330, 440].forEach((f, i) => { this.tone('sawtooth', f, f, 0.5, 0.035, o, i * 0.09); this.tone('triangle', f * 2, f * 2, 0.55, 0.06, o, i * 0.09); }); T('boost', 0.6, { rate: 0.7, at: 0.45 }); break;
      case 'colossus': this.tone('sawtooth', 82, 82, 0.8, 0.08, o); this.tone('triangle', 165, 247, 0.8, 0.12, o); T('flyby', 1.1, { rate: 0.62, at: 0.1 }); T('ignite', 0.8, { rate: 0.55, at: 0.05 }); break;
      case 'bigstep': T('stomp', 0.95 * k, { rate: 0.72, vary: 0.06 }); T('servo', 0.14, { rate: 0.6, vary: 0.1 }); T('metal', 0.16, { rate: 0.42, vary: 0.1 }); this.tone('sine', 66, 26, 0.3, 0.38 * k, o); break;
      case 'bigoff': T('crash', 0.8, { rate: 0.85 }); T('scrap', 0.8, { rate: 0.7, at: 0.1 }); T('boom', 0.7, { rate: 0.8 }); T('boost', 0.8, { at: 0.12 }); this.dip(0.6); break;
      case 'arc': T('arc', 1.05); this.dip(0.4); break;
      case 'zap': T('zap', 0.6, { vary: 0.14 }); break;
      case 'well': T('well', 0.95, { vary: 0 }); this.tone('sine', 120, 30, 2.8, 0.35, o); break;
      case 'wellpop': T('wellpop', 1.15, { cut: far }); this.tone('sine', 70, 20, 1.6, 0.6 * near, o); this.dip(near * 0.8, late); break;
      case 'drone': this.tone('triangle', 520, 1040, 0.16, 0.12, o); this.tone('triangle', 780, 1560, 0.16, 0.1, o, 0.13); T('boost', 0.3, { rate: 1.7, len: 0.5 }); T('servo', 0.2, { rate: 1.3 }); break;
      case 'dshot': T('pulse', 0.17, { rate: 1.7 }); break;
      case 'charge': T('charge', 0.8, { vary: 0.02 }); break;
      case 'whine': T('whine', 0.35); break;
      case 'lance': T('lance', 1.2, { vary: 0.03 }); this.dip(0.85, late); break;
      case 'ray': T('zap', 0.3, { rate: 0.7 }); this.tone('sawtooth', 130, 120, 0.15, 0.08, o); break;
      case 'time': T('time', 1, { vary: 0 }); this.tone('sine', 900, 70, 1.3, 0.16, o); break;
      case 'blink': T('blink', 0.55); break;
      // --- monsters
      case 'launch': T('ignite', 0.95, { rate: 0.85, vary: 0.1, cut: far }); this.tone('sawtooth', 120, 420, 0.5, 0.06, o); break;
      case 'spit': this.clip(this.any('spit', 3), 0.4, o, { rate: 0.62 }); T('eject', 0.2, { rate: 0.7 }); break;
      case 'groan': T('creak', 0.9, { rate: 0.55, len: 1.5 }); T('metal', 0.28, { rate: 0.32, vary: 0.1 }); this.tone('sawtooth', 62, 47, 1.1, 0.05, o); break; // metal under a great load
      case 'scrape': this.burst(2700, 1900, 0.62, 0.15, o, 'bandpass'); this.tone('sawtooth', 1420 + Math.random() * 300, 1280, 0.6, 0.011, o); T('metal', 0.2, { rate: 0.8, vary: 0.2 }); break; // wheels locked on a rail
      case 'rumble': T('rumble', 1.25, { vary: 0.08 }); if (near > 0.4) T('stone', 0.45, { cut: 1100, vary: 0.1 }); break;
      case 'roar': T('roar', 1.05, { vary: 0.08, cut: near < 0.45 ? 1400 : 0 }); this.tone('sawtooth', 71, 33, 1.5, 0.08, o); break;
      case 'buzz': this.tone('sawtooth', 210, 340, 0.55, 0.1, o); this.tone('sawtooth', 217, 352, 0.55, 0.1, o); break;
      case 'harpoon': T('eject', 0.9, { rate: 0.8 }); T('metal', 0.4, { rate: 1.2 }); this.burst(900, 5200, 0.3, 0.2, o, 'bandpass'); break;
      case 'snap': T('metal', 0.8, { rate: 1.05 }); T('creak', 0.25, { rate: 2, len: 0.4 }); break;
      case 'leviathan': T('roar', 1.2, { rate: 0.55, cut: 1400 }); this.clip('howl', 0.5, o, { rate: 0.27, len: 3, cut: 900 }); this.tone('sine', 41, 24, 2.6, 0.4, o); break;
    }
    this.lag = 0;
  }
  /** Big hits push everything else down for a moment, so they read as big. */
  dip(k, late = 0) { if (k < 0.08) return; if (late > 0.12) { setTimeout(() => this.dip(k), late * 1000); return; } if (this.songD && k > 0.25) { const m = this.songD.gain, s = this.ctx.currentTime; m.setTargetAtTime(1 - k * 0.5, s, 0.03); m.setTargetAtTime(1, s + 0.3, 0.45); } const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - k * 0.35, t + 0.05, 0.03); g.setTargetAtTime(1, t + 0.22, 0.25); }
}
