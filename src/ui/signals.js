import * as THREE from 'three';
import { clamp } from '../core/util.js';
const v = new THREE.Vector3(), MAX = 6;
/** What helps against an attack. up: leave the ground. away: get out of its reach. turn: something follows you, corner hard. shield: many shots, raise the shield or step aside. Everything else: dodge. */
const HELP = [[/^(slam|fists?|fissure|jump|coil|sweep|getting up)/i, 'up'], [/^(inhale|whirlpool|breach|hammer|gathering|grenade|mines|frost breath)/i, 'away'], [/^(hunters|rockets|wheel)/i, 'turn'], [/fan|gun|cannon|burst|glass|shots|ray|marksman|blades|spectrum/i, 'shield']], SAY = { up: ['Get off the ground', 'Space'], away: ['Get away from it', 'ShiftLeft'], turn: ['Turn hard at the last moment', null], shield: ['Shield or dodge', 'KeyT'], dodge: ['Dodge', 'KeyX'] };
export const answer = (label = '') => HELP.find(([r]) => r.test(label))?.[1] ?? 'dodge';
/** The same sign for every heavy attack: a ring closes round the monster while it winds up, with the name of the attack; when the ring is shut, it strikes. The most urgent one also says what helps. Also draws the frame round the monster that is held in view. */
export class Signals {
  constructor(game) {
    this.g = game; const box = (this.el = document.createElement('div')); box.id = 'signals'; document.getElementById('hud').append(box);
    this.pool = Array.from({ length: MAX }, () => { const el = document.createElement('div'); el.className = 'tell'; el.innerHTML = '<i></i><i></i><b></b>'; box.append(el); return { el, ring: el.children[0], name: el.children[2], on: false }; });
    this.help = document.createElement('p'); box.append(this.help); this.frame_ = document.createElement('div'); this.frame_.id = 'held'; this.frame_.innerHTML = '<i></i><i></i><i></i><i></i><b></b><s><u></u></s><span></span>'; box.append(this.frame_); this.name = this.frame_.children[4]; this.hp = this.frame_.querySelector('u'); this.dist = this.frame_.children[6];
  }
  at(p, cam, W, H) { v.copy(p).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > -0.1, deep = Math.max(0.5, -v.z); v.applyMatrix4(cam.projectionMatrix); let x = v.x, y = v.y; if (behind) { x = -x * 9; y = -Math.abs(y) * 9 - 0.2; } const m = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.74), out = behind || m > 1; if (out) { x /= Math.max(m, 0.01); y /= Math.max(m, 0.01); } return { x: ((x + 1) * W) / 2, y: ((1 - y) * H) / 2, out, deep }; }
  frame(dt, cam) {
    const { g } = this, W = innerWidth, H = innerHeight, P = g.player, l = P.dead > 0 ? [] : g.enemies.list.filter((e) => e.tellT > 0.02 && !e.dead).map((e) => ({ e, d: e.center.distanceTo(P.pos) })).filter((x) => x.d < 170).sort((a, b) => a.d - a.e.radius * 4 - (b.d - b.e.radius * 4)).slice(0, MAX), F = 1 / Math.tan((cam.fov * Math.PI) / 360);
    this.pool.forEach((o, i) => {
      const x = l[i]; if (!x) { if (o.on) { o.on = false; o.el.className = 'tell'; } return; } const q = this.at(x.e.center, cam, W, H), k = clamp(x.e.tellT), r = q.out ? 24 : clamp(((x.e.radius * 1.15 * F) / q.deep) * H * 0.5, 22, H * 0.22), c = `tell on ${answer(x.e.told)}${q.out ? ' out' : ''}${k < 0.3 ? ' now' : ''}`;
      if (o.c !== c || !o.on) { o.c = c; o.on = true; o.el.className = c; } o.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; o.el.style.setProperty('--r', `${r.toFixed(0)}px`); o.ring.style.transform = `scale(${(1 + 1.25 * k).toFixed(3)})`; if (o.t !== x.e.told) { o.t = x.e.told; o.name.textContent = x.e.told ?? ''; }
    });
    // the nearest one that means the player: what to do
    const a = l.find((x) => x.d < 70 + x.e.radius * 5), h = a ? answer(a.e.told) : ''; if (this.h !== h) { this.h = h; const [t, key] = SAY[h] ?? ['']; this.help.className = h ? `on ${h}` : ''; if (h) this.help.innerHTML = `${key ? `<kbd>${g.input.label(key)}</kbd>` : ''}<span>${t}</span>`; }
    const e = g.lock.e; if (!e) { if (this.held) { this.held = false; this.frame_.className = ''; } return; }
    const q = this.at(e.center, cam, W, H), r = clamp(((Math.max(e.radius, 0.8) * 1.3 * F) / q.deep) * H * 0.5, 20, H * 0.3); if (!this.held) { this.held = true; } const c = q.out ? 'on out' : 'on'; if (this.frame_.className !== c) this.frame_.className = c; this.frame_.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; this.frame_.style.setProperty('--r', `${(r * (1 + 0.7 * Math.max(0, 1 - g.lock.t * 5))).toFixed(0)}px`);
    if (this.n !== e.name) { this.n = e.name; this.name.textContent = e.name; } const hp = Math.round(((e.bar ?? e.hp / e.max) || 0) * 100); if (this.hpv !== hp) { this.hpv = hp; this.hp.style.transform = `scaleX(${clamp(hp / 100)})`; } const d = `${Math.round(e.center.distanceTo(P.pos))} m`; if (this.dv !== d) { this.dv = d; this.dist.textContent = d; }
  }
}
