import { clamp, ease } from '../core/util.js';
const LOOKS = ['Natural', 'Noir', 'Warm', 'Cold', 'Vivid'], CSS = ['', 'grayscale(1) contrast(1.25)', 'sepia(.35) saturate(1.25)', 'saturate(.85) hue-rotate(12deg) brightness(1.04)', 'saturate(1.45) contrast(1.08)'];
/** Freezes the world and lets you walk a camera round the suit. Pictures are saved on this computer only. */
export class Photo {
  constructor(game) { this.g = game; this.el = document.getElementById('photo'); this.canvas = game.quality.renderer.domElement; }
  open() {
    const { g } = this, p = g.player; this.yaw = p.yaw; this.pitch = clamp(p.pitch, -0.6, 0.6); this.dist = 5; this.d = 5; this.h = 0.3; this.fov = 45; this.look = 0; g.state = 'photo'; g.hud.root.hidden = true; g.input.clear(); g.input.active = true; this.el.hidden = false; this.note(); g.sound.loops(0, 0, false); g.sound.play('open');
  }
  note(t = '') { const L = (c) => this.g.input.label(c); this.el.innerHTML = `<b>Photo mode</b><span>Mouse orbits, wheel zooms, ${L('KeyW')} and ${L('KeyS')} raise and lower, ${L('KeyA')} and ${L('KeyD')} change the lens</span><span><kbd>${L('M0')}</kbd>save picture <kbd>${L('KeyF')}</kbd>${LOOKS[this.look]} <kbd>Esc</kbd>back</span>${t ? `<em>${t}</em>` : ''}`; }
  close() { const { g } = this; this.el.hidden = true; this.canvas.style.filter = ''; g.player.camDist = 1; g.sound.play('close'); g.play(); }
  frame(dt) {
    const { g } = this, i = g.input, s = 0.0024 * g.save.opt.sens; this.yaw -= i.dx * s; this.pitch = clamp(this.pitch - i.dy * s, -1.3, 1.3); i.dx = i.dy = 0; this.dist = clamp(this.dist * (1 + i.wheel * 0.09), 1.1, 26); i.wheel = 0; this.h = clamp(this.h + i.axis('KeyS', 'KeyW') * dt * 1.4, -0.8, 4); this.fov = clamp(this.fov + i.axis('KeyA', 'KeyD') * dt * 26, 16, 95);
    if (i.hit('KeyF')) { this.look = (this.look + 1) % LOOKS.length; this.canvas.style.filter = CSS[this.look]; this.note(); } if (i.hit('M0')) this.save(); i.pressed.clear();
  }
  camera(cam) {
    const p = this.g.player.rpos, cp = Math.cos(this.pitch), f = { x: Math.sin(this.yaw) * cp, y: -Math.sin(this.pitch), z: Math.cos(this.yaw) * cp }, at = { x: p.x, y: p.y + this.h, z: p.z }, hit = this.g.physics.castBall(at, f, this.dist); this.d += (hit - this.d) * ease(12, 1 / 60); const d = Math.min(this.d, hit);
    cam.position.set(at.x + f.x * d, Math.max(at.y + f.y * d, this.g.physics.height(at.x + f.x * d, at.z + f.z * d) + 0.2), at.z + f.z * d); cam.fov = this.fov; cam.updateProjectionMatrix(); cam.lookAt(at.x, at.y, at.z); cam.updateMatrixWorld(); this.g.player.suit.root.visible = true;
  }
  save() { this.want = true; }
  /** Runs right after the frame is drawn, while the picture still exists. */
  after() {
    if (!this.want) return; this.want = false; const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; const x = c.getContext('2d'); x.filter = CSS[this.look] || 'none'; x.drawImage(this.canvas, 0, 0); this.g.sound.play('shutter');
    c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `riftward-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.note('Saved to your downloads'); }, 'image/png');
  }
}
