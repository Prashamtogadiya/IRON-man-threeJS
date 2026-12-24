import { clamp } from '../core/util.js';
/** Rotate unit vector d towards unit vector w by at most max radians. */
export function turnTo(d, w, max) { const c = clamp(d.dot(w), -1, 1), a = Math.acos(c); if (a <= max || a < 1e-4) return d.copy(w); if (a > 3.1) { d.x += 0.02; d.z -= 0.02; d.normalize(); } const s = Math.sin(a), k = max / a; return d.multiplyScalar(Math.sin((1 - k) * a) / s).addScaledVector(w, Math.sin(k * a) / s).normalize(); }
