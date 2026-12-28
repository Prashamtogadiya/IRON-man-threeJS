import { clamp } from './util.js';
import { lean } from '../world/thin.js';
const LEAST = 0.42e6, FINE = 0.62e6;
/** Low: keeps the picture moving on a weak PC. First the drawing gets smaller, but only while that helps: when the processor is what holds it up, a blurred picture would win nothing. Then small things in the distance go. All of it comes back when there is time again. */
export class Pace {
  constructor(q) { this.q = q; this.lean = lean; this.was = null; this.stuck = 0; this.top = 1; this.topT = 0; lean.k = 0; }
  /** The part of the full size that is allowed, whatever the size of the screen: about 860 x 490 at least. */
  span() { const a = this.q.area(), hi = Math.min(1, Math.sqrt(1.35e6 / a)); return [Math.min(hi, Math.sqrt(LEAST / a)), hi, Math.min(hi, Math.sqrt(FINE / a))]; }
  start() { const [lo, hi] = this.span(); return clamp(Math.sqrt(0.8e6 / this.q.area()), lo, hi); }
  /** Returns the new size, or the old one. Called when the last change has had time to show. */
  next(avg, scale) {
    const { q, was } = this, [lo, hi, fine] = this.span(); this.was = null;
    if (was && avg > 18.6) { const won = (was.avg - avg) / was.avg, saved = 1 - (scale / was.scale) ** 2; if (won < saved * 0.2) { this.stuck = 20; this.less(avg); q.hold = 1.5; return was.scale; } }
    if (avg > 18.6 && !this.stuck && scale > lo + 0.002 && (avg > 22 || scale > fine + 0.002)) { if (this.rose > 0) { this.top = scale * 0.96; this.topT = 45; } const s = Math.max(avg > 22 || scale * 0.88 > fine ? lo : fine, scale * (avg > 28 ? 0.82 : 0.9)); this.was = { avg, scale }; q.hold = 1.3; return s; }
    if (avg > 22) { this.less(avg); q.hold = 1.5; return scale; }
    if (avg < 17.1) { if (lean.k > 0 && scale >= fine - 0.002) { if (!(this.topL > 0)) { lean.k = Math.max(0, lean.k - 0.25); lean.n++; this.eased = 8; } q.hold = 4; return scale; } const s = Math.min(hi, this.topT > 0 ? Math.max(this.top, scale) : hi, scale * 1.07); if (s > scale + 0.002) { this.rose = 6; q.hold = 3; return s; } }
    q.hold = 0.5; return scale;
  }
  less(avg) { if (this.eased > 0) this.topL = 60; if (avg > 20 && lean.k < 1) { lean.k = Math.min(1, lean.k + 0.34); lean.n++; } }
  tick(dt) { for (const k of ['stuck', 'topT', 'rose', 'eased', 'topL']) this[k] = Math.max(0, (this[k] ?? 0) - dt); }
}
