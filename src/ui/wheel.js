import { POWERS, SKINS } from '../config.js';
import { SIGN } from '../player/signature.js';
import { icon } from './icons.js';
import { clamp } from '../core/util.js';
const NS = 'http://www.w3.org/2000/svg', HOLD = 0.17, R0 = 74, R1 = 176, TAU = Math.PI * 2;
/** Everything that would need a key far from the left hand. key: the home key that does it. */
const ITEMS = [...Object.entries(POWERS).map(([id, p], i) => ({ id, name: p.name, key: `Digit${i + 1}`, power: true })), { id: 'flares', name: 'Flares', key: 'Backquote' }, { id: 'ally', name: 'Call Vesper', key: 'KeyN' }, { id: 'visor', name: 'Faceplate', key: 'KeyJ' }, { id: 'sign', name: 'Suit power', key: 'SignK' }];
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
/** The power wheel: hold Tab, push the mouse toward a power, let go. The world runs slowly meanwhile. A short press of Tab still scans. */
export class Wheel {
  hold = 'Tab'; items_ = ITEMS;
  look(o) { const ab = this.g.abilities; return [!o.power || ab.owns(o.id), o.id === 'ally' ? (this.g.ally.cd ?? 0) : ab.cd[o.id] ?? 0]; }
  tell(o) { return !o ? 'Push the mouse\ntoward a power' : o.id === 'sign' ? `${this.g.sign.info[0]}\nThe power of this suit` : o.power && !this.g.abilities.owns(o.id) ? `${o.name}\nBuy it in the Workshop` : `${o.name}${o.power ? `\n${POWERS[o.id].energy} energy` : ''}`; }
  pick(o) { if (o.id === 'sign') return this.g.sign.use(); this.g.input.pressed.add(o.key); if (o.power) this.last = o.key; }
  idle_(real) { const { g } = this; if ((this.idle = (this.idle ?? 0) + real) > 45 && !this.on && !g.enemies.list.length) { this.idle = -1e9; g.tip('wheel', 'Power wheel', `Hold ${g.input.label('Tab')}, push the mouse toward a power, let go`); } if (g.input.pressed.has('M3')) { g.input.pressed.delete('M3'); g.input.pressed.add(this.last); } }
  face(o) { return icon(o.id); }
  constructor(game) { this.g = game; this.on = false; this.t = -1; this.x = this.y = 0; this.at = -1; this.last = 'Digit1'; }
  build() {
    const ITEMS = this.items_, el = this.el = document.createElement('div'); el.className = 'wheel'; const n = ITEMS.length, s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-190 -190 380 380'); el.append(s);
    this.items = ITEMS.map((o, i) => {
      const a = (i / n) * TAU - Math.PI / 2, g = 0.018, p = (r, b) => `${(Math.cos(b) * r).toFixed(1)} ${(Math.sin(b) * r).toFixed(1)}`, h = Math.PI / n - g, path = document.createElementNS(NS, 'path'); path.setAttribute('d', `M${p(R0, a - h)}A${R0} ${R0} 0 0 1 ${p(R0, a + h)}L${p(R1, a + h * 1.04)}A${R1} ${R1} 0 0 0 ${p(R1, a - h * 1.04)}Z`); s.append(path);
      const b = document.createElement('div'); b.innerHTML = `${this.face(o)}<b></b>`; b.style.left = `${50 + (Math.cos(a) * (R0 + R1) * 0.5) / 3.8}%`; b.style.top = `${50 + (Math.sin(a) * (R0 + R1) * 0.5) / 3.8}%`; el.append(b); return { ...o, path, b, n: b.querySelector('b') };
    });
    this.mid = document.createElement('p'); el.append(this.mid); document.getElementById('hud').append(el); return this;
  }
  /** Before the game steps: decides between a tap and a hold, and moves the pointer. */
  frame(real) {
    const { g } = this, i = g.input, H = this.hold; this.idle_(real);
    if (i.pressed.has(H) && i.keys.has(H)) { i.pressed.delete(H); this.t = 0; } if (this.t < 0) return;
    if (!i.keys.has(H)) { if (!this.on) i.pressed.add(H); else if (this.at >= 0) this.pick(this.items[this.at]); this.close(); return; }
    this.t += real; if (!this.on && this.t > HOLD) { this.on = true; this.idle = -1e9; this.x = this.y = 0; this.at = -1; this.el.className = 'wheel on'; g.sound.play('open'); this.paint(); } if (!this.on) return;
    g.slow(0.05); this.x = this.x + i.dx; this.y = this.y + i.dy; i.dx = i.dy = 0; const l = Math.hypot(this.x, this.y), k = Math.min(1, 120 / (l || 1)); this.x *= k; this.y *= k; const n = this.items.length, at = l < 34 ? this.at : Math.floor((((Math.atan2(this.y, this.x) + Math.PI / 2) / TAU) * n + n + 0.5) % n); if (at !== this.at) { this.at = at; g.sound.play('tick'); } this.paint();
  }
  close() { this.t = -1; if (!this.on) return; this.on = false; this.el.className = 'wheel'; }
  paint() {
    this.items.forEach((o, i) => { const [own, left] = this.look(o), c = `${i === this.at ? 'at ' : ''}${own ? '' : 'no '}${left > 0.05 ? 'cool' : ''}`, t = !own ? '' : left > 0.05 ? String(Math.ceil(left)) : ''; if (o.c !== c) { o.c = c; o.path.setAttribute('class', c); o.b.className = c; } if (o.t !== t) { o.t = t; o.n.textContent = t; } });
    const text = this.tell(this.items[this.at]); if (this.text !== text) { this.text = text; this.mid.textContent = text; }
    this.el.style.setProperty('--x', `${clamp(this.x / 2.4, -50, 50)}px`); this.el.style.setProperty('--y', `${clamp(this.y / 2.4, -50, 50)}px`);
  }
}
/** Hold K: the suits he owns. The one he points at comes flying and closes round him. */
export class SuitWheel extends Wheel {
  hold = 'KeyK'; items_ = Object.keys(SKINS).map((id) => ({ id, name: SKINS[id].name }));
  look(o) { const S = this.g.save; return [S.skins.includes(o.id) && S.skin !== o.id, 0]; }
  tell(o) { const S = this.g.save; return !o ? 'Which suit?' : S.skin === o.id ? `${o.name}\nYou wear it` : S.skins.includes(o.id) ? `${o.name}\n${SIGN[o.id][0]}` : `${o.name}\nNot yours yet`; }
  pick(o) { this.g.sign.call(o.id); }
  idle_() {}
  face(o) { const c = SKINS[o.id].c; return `<i style="background:linear-gradient(130deg,${hex(c[0])} 52%,${hex(c[1])} 52% 80%,${hex(c[3])} 80%)"></i>`; }
}
