/** Every action has a home key; the player can move any of them. The rest of the game only knows the home keys. */
export const ACTIONS = [
  ['Move', [['KeyW', 'Forward'], ['KeyS', 'Back; slow down in fast flight'], ['KeyA', 'Left'], ['KeyD', 'Right'], ['Space', 'Jump, hover, climb'], ['KeyC', 'Descend'], ['ShiftLeft', 'Sprint; hold to build speed'], ['KeyF', 'Flight on or off'], ['KeyX', 'Dodge'], ['KeyZ', 'Look behind, and shoot there']]],
  ['Fight', [['M0', 'Hand shot'], ['M2', 'Nova beam'], ['KeyQ', 'Missiles'], ['KeyY', 'Next missile type'], ['KeyE', 'Slam'], ['KeyV', 'Strike and punch combo'], ['KeyG', 'Grab and throw'], ['KeyT', 'Aegis shield'], ['KeyR', 'Overdrive'], ['KeyN', 'Call Vesper'], ['KeyK', 'Tap: the power of your suit. Hold: call another suit'], ['M1', 'Tap: lock on to a monster. Hold: charged blast'], ['KeyL', 'Lock on or let go'], ['Backquote', 'Flares against hunters'], ['Tab', 'Hold: power wheel. Tap: scan'], ['M3', 'Last power again']]],
  ['Powers, also on the wheel', [['Digit1', 'Power 1'], ['Digit2', 'Power 2'], ['Digit3', 'Power 3'], ['Digit4', 'Power 4'], ['Digit5', 'Power 5'], ['Digit6', 'Power 6, energy blade'], ['Digit7', 'Power 7, wrist lasers'], ['Digit8', 'Power 8, Colossus'], ['Digit9', 'Power 9, Legion']]],
  ['View and menus', [['KeyH', 'Helmet view'], ['KeyJ', 'Faceplate up or down'], ['KeyO', 'Photo mode'], ['KeyB', 'Workshop'], ['KeyM', 'Multiverse']]],
];
const NAMES = { M0: 'Left click', M1: 'Middle click', M2: 'Right click', M3: 'Mouse 4', M4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '~', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', Tab: 'Tab' };
export const codeName = (c) => (c ? NAMES[c] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ') : 'Not set');
const FIXED = new Set(['Escape', 'Enter', 'KeyP', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight']);

export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.latched = new Set(); this.dx = this.dy = 0; this.ptr = [0, 0]; this.opt = {}; this.setKeys({});
    this.active = false; this.onKey = null; this.onLockLost = null; this.catch = null; this.wheel = 0;
    const press = (c) => { this.keys.add(c); this.pressed.add(c); if ((c === 'ShiftLeft' && this.opt.sprintToggle) || (c === 'M2' && this.opt.beamToggle)) { if (!this.latched.delete(c)) this.latched.add(c); } };
    const free = (c) => { this.keys.delete(c); if (c === 'KeyW') this.latched.delete('ShiftLeft'); };
    addEventListener('keydown', (e) => {
      if (this.catch) { e.preventDefault(); if (!e.repeat) this.catch(e.code); return; }
      if (e.repeat) { if (this.active) e.preventDefault(); return; }
      const c = this.home(e.code);
      if (this.onKey?.(c ?? e.code)) { e.preventDefault(); return; }
      if (!this.active) return;
      e.preventDefault(); if (c) press(c);
    });
    addEventListener('keyup', (e) => { const c = this.home(e.code); if (c) free(c); });
    addEventListener('mousedown', (e) => { if (this.catch) { e.preventDefault(); this.catch('M' + e.button); return; } const c = this.home('M' + e.button); if (this.active && c) { if (e.button > 2 || e.button === 1) e.preventDefault(); if (!this.onKey?.(c)) press(c); } });
    addEventListener('mouseup', (e) => { const c = this.home('M' + e.button); if (c) free(c); if (e.button > 2 && this.active) e.preventDefault(); });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      this.ptr[0] = (e.clientX / innerWidth) * 2 - 1; this.ptr[1] = (e.clientY / innerHeight) * 2 - 1;
      if (!this.active || !this.locked) return;
      // Chrome occasionally reports a huge bogus delta after locking; ignore those.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX; this.dy += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => { if (!this.locked) { this.clear(); this.onLockLost?.(); } });
  }
  /** custom: {home key: chosen key}. Only the changed ones are stored. */
  setKeys(custom) { this.custom = custom; this.to = new Map(); const all = ACTIONS.flatMap(([, l]) => l.map(([c]) => c)); for (const c of all) if (custom[c] !== null) this.to.set(custom[c] ?? c, c); this.homes = new Set(all); if (!this.to.has('ShiftRight')) this.to.set('ShiftRight', 'ShiftLeft'); }
  /** The home key an actual key stands for. Keys that are not in the list keep their own name. */
  home(c) { return this.to.get(c) ?? (this.homes.has(c) ? null : c); }
  key(home) { return this.custom[home] === undefined ? home : this.custom[home]; }
  label(home) { return codeName(this.key(home)); }
  /** Move an action to another key. If that key was busy, the two actions swap. Returns false for keys that must stay put. */
  bind(home, code) {
    if (FIXED.has(code)) return false; const old = this.key(home), other = this.homes.has(this.to.get(code)) ? this.to.get(code) : null, k = { ...this.custom }, put = (h, c) => { if (c === h) delete k[h]; else k[h] = c; };
    if (other && other !== home) put(other, old); put(home, code); this.setKeys(k); return true;
  }
  /** Reads a controller into the same key names, so every system works with both. */
  poll(dt, game) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected && x.mapping === 'standard'); if (!p) { this.pad = false; return; }
    const B = p.buttons.map((b) => b.pressed || b.value > 0.4), was = this.pb ?? [], down = (i) => B[i] && !was[i], [lx, ly, rx, ry] = p.axes, dz = (x) => (Math.abs(x) < 0.16 ? 0 : (x - Math.sign(x) * 0.16) / 0.84); if (B.some(Boolean) || p.axes.some((x) => Math.abs(x) > 0.4)) this.pad = true; this.pb = B; this.padRef = p;
    const c = (v) => dz(v) * Math.abs(dz(v)); if (game.state === 'photo') { this.dx += c(rx) * 900 * dt; this.dy += c(ry) * 700 * dt; this.wheel += ((B[6] ? 1 : 0) - (B[7] ? 1 : 0)) * dt * 9; if (down(0)) game.photo_.save(); if (down(1) || down(9)) game.photo_.close(); return; }
    if (game.state !== 'play') { const d = down(12) ? [0, -1] : down(13) ? [0, 1] : down(14) ? [-1, 0] : down(15) ? [1, 0] : null; if (d || down(0) || down(1) || down(9)) game.menu.pad(d ?? [0, 0], down(0), down(1) || down(9)); else if (down(4) || down(5)) game.menu.turn(down(5) ? 1 : -1); return; }
    const x = dz(lx), y = dz(ly), key = (c, on) => { if (on && !this.vk.has(c)) { this.vk.add(c); this.keys.add(c); this.pressed.add(c); } else if (!on && this.vk.delete(c)) this.keys.delete(c); }; this.vk ??= new Set();
    key('KeyW', y < -0.3); key('KeyS', y > 0.3); key('KeyA', x < -0.3); key('KeyD', x > 0.3); key('ShiftLeft', Math.hypot(x, y) > 0.93); key('Space', B[0]); if (down(1)) this.pressed.add('KeyX'); this.hb = B[1] ? (this.hb ?? 0) + dt : 0; key('KeyC', this.hb > 0.25);
    [['KeyV', 2], ['KeyF', 3], ['KeyE', 5], ['M2', 6], ['M0', 7], ['KeyT', 10]].forEach(([c, i]) => key(c, B[i]));
    // buttons with two jobs: a tap does one thing, holding does the other
    const H = (this.held ??= {}), two = (i, tap, hold, keep) => { if (B[i]) { H[i] = (H[i] ?? 0) + dt; if (H[i] > 0.26 && !H['d' + i]) { H['d' + i] = true; if (!keep) hold(); } } else { if (H[i] && !H['d' + i]) tap(); H[i] = 0; H['d' + i] = false; } if (keep) key(keep, !!B[i] && !!H['d' + i]); }, hit = (c) => () => this.pressed.add(c), back = B[8];
    if (back && down(12)) { this.pressed.add('Digit5'); H.d8 = true; } else if (!back) [[12, 1], [15, 2], [13, 3], [14, 4]].forEach(([i, n]) => two(i, hit('Digit' + n), hit('Digit' + (n + 5)))); two(4, hit('KeyQ'), null, 'M1'); two(11, hit('KeyL'), hit('KeyR')); two(8, () => this.onKey('KeyM'), hit('Tab')); if (down(9)) this.onKey('Escape'); const slow = game.player?.target ? 1 - (this.opt.assist ?? 0) : 1; this.dx += c(rx) * 1500 * dt * slow; this.dy += c(ry) * 1050 * dt * slow; // the stick slows down a little over a target
  }
  /** Shake the controller, if it can. */
  rumble(strong, ms) { if (!this.pad || this.opt.shake === 0) return; try { this.padRef?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, strong * 0.7) }); } catch { /* not supported */ } }
  get locked() { return document.pointerLockElement === this.el; }
  async lock() {
    for (let i = 0; i < 4 && !this.locked; i++) {
      try { await this.el.requestPointerLock({ unadjustedMovement: true }); return true; }
      catch (e) {
        if (e.name === 'NotSupportedError') { try { await this.el.requestPointerLock(); return true; } catch { /* retry below */ } }
        await new Promise((r) => setTimeout(r, 450)); // Chrome blocks re-locking briefly after Esc
      }
    }
    return this.locked;
  }
  unlock() { if (this.locked) document.exitPointerLock(); }
  down(c) { return this.latched.has(c) || (this.keys.has(c) && !(c === 'ShiftLeft' && this.opt.sprintToggle) && !(c === 'M2' && this.opt.beamToggle)); }
  hit(c) { return this.pressed.has(c); }
  axis(n, p) { return (this.down(p) ? 1 : 0) - (this.down(n) ? 1 : 0); }
  clear() { this.vk?.clear(); this.keys.clear(); this.pressed.clear(); this.latched.clear(); this.dx = this.dy = 0; }
}
