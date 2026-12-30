import { clamp, lerp, smooth } from '../core/util.js';
/**
 * Whole-body work with something heavy, used by missions: suit.act = { name, t: 0, d: 1e9, k, lr }.
 * k: how hard it is just now (0..1), lr: leaning to one side (-1..1). P(joint, x, y, z) sets a joint, A(side, {...}) an arm.
 */
export const POSES = {
  /** Under a great weight in the air: both palms overhead, back arched into it, legs trailing. */
  heave(a, P, A, suit) {
    const u = smooth(a.t / 0.4), k = a.k ?? 0.5, q = Math.sin(suit.t * 23) * 0.022 * k + Math.sin(suit.t * 2.3) * 0.03, b = 0.42 + 0.5 * k; for (const [n, s] of [['L', 1], ['R', -1]]) A(n, { x: lerp(-1.1, -2.86, u) + q * s, out: 0.34, bend: b, tw: 0.92, ext: 1.28, grip: 0.06 });
    P('torso', 0.05 - 0.1 * k + q, 0, (a.lr ?? 0) * 0.16); P('chest', -0.16 - 0.08 * k); P('head', -0.34 * u + 0.1 * k); P('thighL', -0.34 - 0.16 * k + q, 0, 0.1); P('shinL', 0.62 + 0.3 * k); P('footL', 0.5); P('thighR', 0.16 + 0.1 * k, 0, -0.08); P('shinR', 0.34 + q * 2); P('footR', 0.62);
  },
  /** Stretched out below something that flies: both hands on it, legs straight, body in the wind. */
  haul(a, P, A, suit) {
    const u = smooth(a.t / 0.3), k = a.k ?? 0.5, lr = a.lr ?? 0, q = Math.sin(suit.t * 27) * 0.025 * k; for (const [n, s] of [['L', 1], ['R', -1]]) A(n, { x: lerp(-1.4, -2.42, u) + q * s, out: 0.16, bend: 0.5 + 0.3 * k, tw: 0.9, ext: 1.1, grip: 0.3 });
    P('torso', -0.12 * u + q, 0, lr * 0.2); P('chest', -0.12); P('head', -0.62 * u); P('thighL', 0.12 + q, 0, 0.06); P('shinL', 0.2 + 0.12 * k); P('footL', 0.75); P('thighR', -0.06 - q, 0, -0.06); P('shinR', 0.34 + 0.12 * k); P('footR', 0.75);
  },
  /** The armour grows over him: he looks down at the reactor, opens arms and hands, then lifts the head as the helmet closes. */
  dress(a, P, A, suit) {
    const k = clamp(a.t / a.d), i = smooth(k / 0.14), o = 1 - smooth((k - 0.88) / 0.12), open = smooth((k - 0.12) / 0.24) * o, up = smooth((k - 0.62) / 0.2), q = Math.sin(suit.t * 1.7) * 0.02; for (const n of ['L', 'R']) { const s = n === 'L' ? 1 : -1, turn = smooth((k - (s > 0 ? 0.36 : 0.42)) / 0.14) * (1 - up) * o; A(n, { x: lerp(0.04, -0.42, open) - 0.4 * turn, out: lerp(0.16, 0.52, open) - 0.12 * turn, y: 0.3 * turn, bend: lerp(0.2, 0.5, open) + 0.65 * turn, tw: lerp(0.45, 0.08, open), ext: 0.12 * open, grip: lerp(0.4, 0.08, open) + 0.8 * smooth((k - 0.8) / 0.1) * o }); }
    P('torso', 0.05 * i * (1 - up) - 0.07 * up * o + q); P('chest', -0.1 * open + q); P('head', 0.46 * i * (1 - up) - 0.14 * up * o, 0.3 * Math.sin(clamp((k - 0.34) / 0.3) * Math.PI * 2) * (1 - up)); P('thighL', 0.02, 0, 0.12); P('thighR', -0.02, 0, -0.12);
  },
  /** Coming at a wall too slowly to break it: both palms and one boot take the push, then he shoves off. */
  catch(a, P, A) {
    const k = clamp(a.t / a.d), u = smooth(k / 0.16), give = Math.sin(clamp((k - 0.1) / 0.5) * Math.PI), off = smooth((k - 0.55) / 0.45), w = u * (1 - off); for (const n of ['L', 'R']) A(n, { x: -1.45 * w, out: 0.2 + 0.1 * give, bend: 0.25 + 0.95 * give * w, tw: 0.95, ext: 1.25 * w, grip: 0.1 });
    P('torso', (0.1 + 0.16 * give) * w); P('chest', 0.08 * w); P('head', -0.3 * w); P('thighL', -1.25 * w, 0, 0.12); P('shinL', (1.15 + 0.35 * give) * w); P('footL', -0.35 * w); P('thighR', 0.1 * w, 0, -0.1); P('shinR', 0.55 * w); P('footR', 0.45 * w);
  },
  /** No power: arms and legs trail behind the fall. */
  limp(a, P, A, suit) { const t = suit.t * 2.3; for (const [n, s] of [['L', 1], ['R', -1]]) A(n, { x: 0.5 + Math.sin(t + s) * 0.25, out: 0.7 + Math.sin(t * 1.3 + s) * 0.2, bend: 0.5, tw: 0.2, ext: 0, grip: 0.3 }); P('torso', 0.3 + Math.sin(t) * 0.08, 0.2); P('head', 0.4); P('thighL', -0.7 + Math.sin(t) * 0.1, 0, 0.14); P('shinL', 0.8); P('thighR', -0.3, 0, -0.14); P('shinR', 0.5); },
  /** Feet dug in, both hands against something that keeps coming. */
  brace(a, P, A, suit) {
    const u = smooth(a.t / 0.25), k = a.k ?? 0.5, lr = a.lr ?? 0, q = Math.sin(suit.t * 31) * 0.03 * k; for (const [n, s] of [['L', 1], ['R', -1]]) A(n, { x: lerp(-0.6, -1.34 - 0.1 * k, u) + q * s, out: 0.2 - 0.12 * lr * s, bend: 0.34 + 0.62 * k + 0.2 * lr * s, tw: 0.95, ext: 1.22, grip: 0.04 });
    P('torso', 0.3 + 0.16 * k + q, 0.1 * lr, 0.3 * lr); P('chest', 0.1 + 0.1 * k, 0, 0.12 * lr); P('head', -0.36 - 0.1 * k, 0, -0.3 * lr); P('thighL', -0.95 - 0.16 * k, 0.1, 0.16 + 0.12 * lr); P('shinL', 1.12 + 0.26 * k); P('footL', -0.52 - 0.12 * k); P('thighR', 0.36 + 0.1 * k, -0.12, -0.18 + 0.12 * lr); P('shinR', 0.42 + 0.22 * k); P('footR', -0.62 - 0.1 * k);
  },
  /** Like brace, but the weight sits on the shoulders: holding up a bridge. */
  atlas(a, P, A, suit) {
    const u = smooth(a.t / 0.4), k = a.k ?? 0.5, lr = a.lr ?? 0, q = Math.sin(suit.t * 27) * 0.02 * k; for (const [n, s] of [['L', 1], ['R', -1]]) A(n, { x: lerp(-1, -2.62, u) + q * s, out: 0.62 + 0.1 * lr * s, bend: 0.95 + 0.35 * k, tw: 0.9, ext: 1.35, grip: 0.06 });
    P('torso', 0.26 + 0.12 * k, 0, 0.22 * lr); P('chest', 0.1); P('head', 0.22 + 0.16 * k + q, 0, -0.1 * lr); P('thighL', -0.5 - 0.2 * k, 0, 0.2 + 0.1 * lr); P('shinL', 0.9 + 0.3 * k + q); P('footL', 0.35); P('thighR', -0.1 - 0.12 * k, 0, -0.22 + 0.1 * lr); P('shinR', 0.7 + 0.25 * k - q); P('footR', 0.45);
  },
  /** Both arms round something small held at the chest. */
  hug(a, P, A, suit) { const u = smooth(a.t / 0.3), q = Math.sin(suit.t * 1.9) * 0.02; for (const n of ['L', 'R']) A(n, { x: lerp(-0.4, -1.02, u) + q, out: 0.05, y: 0.42, bend: 1.22, tw: 0.3, ext: 0.1, grip: 0.45 }); P('chest', -0.05 + q); P('head', 0.16); },
};
/** Used by suit.js for every act it does not know itself. */
export const pose = (suit, a, P, A) => POSES[a.name]?.(a, P, A, suit, clamp(a.t / a.d));
