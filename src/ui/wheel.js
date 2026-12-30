import { POWERS } from '../config.js';
import { icon } from './icons.js';
import { clamp } from '../core/util.js';
const NS = 'http://www.w3.org/2000/svg', HOLD = 0.17, R0 = 74, R1 = 176, TAU = Math.PI * 2;
/** Everything that would need a key far from the left hand. key: the home key that does it. */
const ITEMS = [...Object.entries(POWERS).map(([id, p], i) => ({ id, name: p.name, key: `Digit${i + 1}`, power: true })), { id: 'flares', name: 'Flares', key: 'Backquote' }, { id: 'ally', name: 'Call Vesper', key: 'KeyN' }, { id: 'visor', name: 'Faceplate', key: 'KeyJ' }];
/** The power wheel: hold Tab, push the mouse toward a power, let go. The world runs slowly meanwhile. A short press of Tab still scans. */
export class Wheel {
  constructor(game) {
    this.g = game; this.on = false; this.t = -1; this.x = this.y = 0; this.at = -1; this.last = 'Digit1'; const el = this.el = document.createElement('div'); el.id = 'wheel'; const n = ITEMS.length, s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-190 -190 380 380'); el.append(s);
    this.items = ITEMS.map((o, i) => {
      const a = (i / n) * TAU - Math.PI / 2, g = 0.018, p = (r, b) => `${(Math.cos(b) * r).toFixed(1)} ${(Math.sin(b) * r).toFixed(1)}`, h = Math.PI / n - g, path = document.createElementNS(NS, 'path'); path.setAttribute('d', `M${p(R0, a - h)}A${R0} ${R0} 0 0 1 ${p(R0, a + h)}L${p(R1, a + h * 1.04)}A${R1} ${R1} 0 0 0 ${p(R1, a - h * 1.04)}Z`); s.append(path);
      const b = document.createElement('div'); b.innerHTML = `${icon(o.id)}<b></b>`; b.style.left = `${50 + (Math.cos(a) * (R0 + R1) * 0.5) / 3.8}%`; b.style.top = `${50 + (Math.sin(a) * (R0 + R1) * 0.5) / 3.8}%`; el.append(b); return { ...o, path, b, n: b.querySelector('b') };
    });
    this.mid = document.createElement('p'); el.append(this.mid); document.getElementById('hud').append(el);
  }
  /** Before the game steps: decides between a tap and a hold, and moves the pointer. */
  frame(real) {
    const { g } = this, i = g.input; if ((this.idle = (this.idle ?? 0) + real) > 45 && !this.on && !g.enemies.list.length) { this.idle = -1e9; g.tip('wheel', 'Power wheel', `Hold ${i.label('Tab')}, push the mouse toward a power, let go`); }
    if (i.pressed.has('M3')) { i.pressed.delete('M3'); i.pressed.add(this.last); }
    if (i.pressed.has('Tab') && i.keys.has('Tab')) { i.pressed.delete('Tab'); this.t = 0; } if (this.t < 0) return;
    if (!i.keys.has('Tab')) { if (!this.on) i.pressed.add('Tab'); else if (this.at >= 0) { const o = this.items[this.at]; i.pressed.add(o.key); if (o.power) this.last = o.key; } this.close(); return; }
    this.t += real; if (!this.on && this.t > HOLD) { this.on = true; this.idle = -1e9; this.x = this.y = 0; this.at = -1; this.el.className = 'on'; g.sound.play('open'); this.paint(); } if (!this.on) return;
    g.slow(0.05); this.x = this.x + i.dx; this.y = this.y + i.dy; i.dx = i.dy = 0; const l = Math.hypot(this.x, this.y), k = Math.min(1, 120 / (l || 1)); this.x *= k; this.y *= k; const n = this.items.length, at = l < 34 ? this.at : Math.floor((((Math.atan2(this.y, this.x) + Math.PI / 2) / TAU) * n + n + 0.5) % n); if (at !== this.at) { this.at = at; g.sound.play('tick'); } this.paint();
  }
  close() { this.t = -1; if (!this.on) return; this.on = false; this.el.className = ''; }
  paint() {
    const { g } = this, ab = g.abilities; this.items.forEach((o, i) => { const own = !o.power || ab.owns(o.id), left = o.id === 'ally' ? (g.ally.cd ?? 0) : ab.cd[o.id] ?? 0, c = `${i === this.at ? 'at ' : ''}${own ? '' : 'no '}${left > 0.05 ? 'cool' : ''}`, t = !own ? '' : left > 0.05 ? String(Math.ceil(left)) : ''; if (o.c !== c) { o.c = c; o.path.setAttribute('class', c); o.b.className = c; } if (o.t !== t) { o.t = t; o.n.textContent = t; } });
    const o = this.items[this.at], text = !o ? 'Push the mouse\ntoward a power' : o.power && !ab.owns(o.id) ? `${o.name}\nBuy it in the Workshop` : `${o.name}${o.power ? `\n${POWERS[o.id].energy} energy` : ''}`; if (this.text !== text) { this.text = text; this.mid.textContent = text; }
    this.el.style.setProperty('--x', `${clamp(this.x / 2.4, -50, 50)}px`); this.el.style.setProperty('--y', `${clamp(this.y / 2.4, -50, 50)}px`);
  }
}
