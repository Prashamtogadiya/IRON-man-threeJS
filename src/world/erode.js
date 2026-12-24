// Rain on the far mountains: thousands of drops run downhill, cut gullies and leave the soil at the foot. Only the land outside the play area is touched.
const N8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
/** h: heights in metres, w × w points, cell metres apart. mask(i): 0 keeps a point as it is, 1 lets the rain work. Returns how much water passed each point (0..1). */
export function erode(h, w, cell, mask, drops, seed = 5) {
  const flow = new Float32Array(h.length), S = 1 / cell; let a = seed; const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
  const B = []; { let t = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const k = 2.4 - Math.hypot(x, y); if (k > 0) { B.push([y * w + x, k]); t += k; } } for (const b of B) b[1] /= t; } const BO = Int32Array.from(B, (b) => b[0]), BK = Float64Array.from(B, (b) => b[1]), nb = B.length;
  const start = new Int32Array(h.length); let ns = 0; for (let i = 0; i < h.length; i++) if (mask[i] > 0.05) start[ns++] = i; if (!ns) return flow;
  for (let n = 0; n < drops; n++) {
    const s = start[(rnd() * ns) | 0]; let x = (s % w) + rnd(), y = ((s / w) | 0) + rnd(), dx = 0, dy = 0, v = 1, water = 1, load = 0;
    for (let t = 0; t < 46; t++) {
      const i = x | 0, j = y | 0; if (i < 3 || j < 3 || i > w - 5 || j > w - 5) break; const k = j * w + i, m = mask[k]; if (m <= 0) break; const f = x - i, g = y - j, p = h[k], q = h[k + 1], r = h[k + w], u = h[k + w + 1];
      const gx = ((q - p) * (1 - g) + (u - r) * g) * S, gy = ((r - p) * (1 - f) + (u - q) * f) * S, y0 = p * (1 - f) * (1 - g) + q * f * (1 - g) + r * (1 - f) * g + u * f * g;
      dx = dx * 0.12 - gx * 0.88; dy = dy * 0.12 - gy * 0.88; const l = Math.sqrt(dx * dx + dy * dy); if (l < 1e-5) break; dx /= l; dy /= l; x += dx; y += dy; const i2 = x | 0, j2 = y | 0; if (i2 < 3 || j2 < 3 || i2 > w - 5 || j2 > w - 5) break;
      const k2 = j2 * w + i2, f2 = x - i2, g2 = y - j2, y1 = h[k2] * (1 - f2) * (1 - g2) + h[k2 + 1] * f2 * (1 - g2) + h[k2 + w] * (1 - f2) * g2 + h[k2 + w + 1] * f2 * g2, d = (y1 - y0) * S; flow[k] += water;
      const cap = Math.max(-d, 0.012) * v * water * 5; if (load > cap || d > 0) { const put = (d > 0 ? Math.min(d, load) : (load - cap) * 0.28); load -= put; const o = put * cell * m; h[k] += o * (1 - f) * (1 - g); h[k + 1] += o * f * (1 - g); h[k + w] += o * (1 - f) * g; h[k + w + 1] += o * f * g; }
      else { const cut = Math.min((cap - load) * 0.32, -d); load += cut; const o = cut * cell * m; for (let b = 0; b < nb; b++) h[k + BO[b]] -= o * BK[b]; }
      v = Math.sqrt(Math.max(0, v * v - d * 3)); if (v > 3) v = 3; water *= 0.972;
    }
  }
  let top = 0; for (let i = 0; i < flow.length; i++) { flow[i] = Math.log1p(flow[i]); if (flow[i] > top) top = flow[i]; } for (let i = 0; i < flow.length; i++) flow[i] /= top || 1; return flow;
}
/** Loose rock slides until no slope is steeper than it can be. */
export function slump(h, w, cell, mask, steep, rounds = 3) { const lim = steep * cell; for (let r = 0; r < rounds; r++) for (let j = 1; j < w - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i, m = mask[k]; if (m <= 0) continue; for (let e = 0; e < 8; e++) { const q = k + N8[e][1] * w + N8[e][0], d = h[k] - h[q] - (e > 3 ? lim * 1.414 : lim); if (d > 0) { h[k] -= d * 0.22 * m; h[q] += d * 0.22 * m; } } } }
/** Hollow (above 0) or crest (below 0) at each point, looking two and five points away. */
export function hollows(h, w, cell) { const o = new Float32Array(h.length); for (let j = 5; j < w - 5; j++) for (let i = 5; i < w - 5; i++) { const k = j * w + i, a = (h[k - 2] + h[k + 2] + h[k - 2 * w] + h[k + 2 * w]) / 4 - h[k], b = (h[k - 5] + h[k + 5] + h[k - 5 * w] + h[k + 5 * w]) / 4 - h[k]; o[k] = Math.max(-1, Math.min(1, (a * 0.6 + b * 0.24) / cell)); } return o; }
