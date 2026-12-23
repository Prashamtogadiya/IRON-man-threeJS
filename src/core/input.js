export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.dx = this.dy = 0;
    this.active = false; this.onKey = null; this.onLockLost = null;
    addEventListener('keydown', (e) => {
      if (e.repeat) { if (this.active) e.preventDefault(); return; }
      if (this.onKey?.(e.code)) { e.preventDefault(); return; }
      if (!this.active) return;
      e.preventDefault(); this.keys.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => { if (this.active) { this.keys.add('M' + e.button); this.pressed.add('M' + e.button); } });
    addEventListener('mouseup', (e) => this.keys.delete('M' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      if (!this.active || !this.locked) return;
      // Chrome occasionally reports a huge bogus delta after locking; ignore those.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX; this.dy += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => { if (!this.locked) { this.clear(); this.onLockLost?.(); } });
  }
  /** Reads a controller into the same key names, so every system works with both. */
  poll(dt, game) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected && x.mapping === 'standard'); if (!p) { this.pad = false; return; }
    const B = p.buttons.map((b) => b.pressed || b.value > 0.4), was = this.pb ?? [], down = (i) => B[i] && !was[i], [lx, ly, rx, ry] = p.axes, dz = (x) => (Math.abs(x) < 0.16 ? 0 : (x - Math.sign(x) * 0.16) / 0.84); if (B.some(Boolean) || p.axes.some((x) => Math.abs(x) > 0.4)) this.pad = true; this.pb = B;
    if (game.state !== 'play') { const d = down(12) ? [0, -1] : down(13) ? [0, 1] : down(14) ? [-1, 0] : down(15) ? [1, 0] : null; if (d || down(0) || down(1) || down(9)) game.menu.pad(d ?? [0, 0], down(0), down(1) || down(9)); return; }
    const x = dz(lx), y = dz(ly), key = (c, on) => { if (on && !this.vk.has(c)) { this.vk.add(c); this.keys.add(c); this.pressed.add(c); } else if (!on && this.vk.delete(c)) this.keys.delete(c); }; this.vk ??= new Set();
    key('KeyW', y < -0.3); key('KeyS', y > 0.3); key('KeyA', x < -0.3); key('KeyD', x > 0.3); key('ShiftLeft', Math.hypot(x, y) > 0.93); key('Space', B[0]); if (down(1)) this.pressed.add('KeyX'); this.hb = B[1] ? (this.hb ?? 0) + dt : 0; key('KeyC', this.hb > 0.25);
    [['KeyV', 2], ['KeyF', 3], ['KeyQ', 4], ['KeyE', 5], ['M2', 6], ['M0', 7], ['KeyT', 10], ['KeyR', 11], ['Digit1', 12], ['Digit2', 15], ['Digit3', 13], ['Digit4', 14]].forEach(([c, i]) => key(c, B[i]));
    if (down(9)) this.onKey('Escape'); else if (down(8)) this.onKey('KeyM'); const c = (v) => dz(v) * Math.abs(dz(v)); this.dx += c(rx) * 1500 * dt; this.dy += c(ry) * 1050 * dt;
  }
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
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  axis(n, p) { return (this.down(p) ? 1 : 0) - (this.down(n) ? 1 : 0); }
  clear() { this.vk?.clear(); this.keys.clear(); this.pressed.clear(); this.dx = this.dy = 0; }
}
