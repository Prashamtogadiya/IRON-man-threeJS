/** Which quality suits a graphics chip, by its name. Only the start: while playing, the game measures and adapts. Unknown and strong cards get high. */
export function guess(name) {
  const s = name.toLowerCase(), n = (r) => +(s.match(r)?.[1] ?? 0);
  if (/swiftshader|basic render|llvmpipe|mali|adreno|powervr|videocore/.test(s)) return 'low';
  if (/intel|uhd|iris/.test(s)) return !/arc/.test(s) ? 'low' : /arc(\(tm\))? [ab]\d{3}/.test(s) ? 'high' : 'medium'; // "Arc Graphics" without a number sits in the processor
  if (/radeon|amd|\bati\b/.test(s)) {
    const m = n(/radeon(?:\(tm\))? (\d{3})m\b/), rx = n(/rx (?:vega )?(\d+)/); if (m) return m >= 680 ? 'medium' : 'low';
    if (/vega (3|6|7|8|9|10|11)\b|radeon ?(\(tm\))? ?(r[2-7] )?graphics|\br[2-5]\b|\bhd \d{4}/.test(s)) return 'low'; if (rx >= 400 && rx < 570) return 'medium'; return /\br7\b|\br9 (2[67]|m)/.test(s) ? 'medium' : 'high';
  }
  if (/nvidia|geforce|quadro/.test(s)) {
    if (/\bgt \d+|\bmx ?[1-3]\d0|geforce \d{3}m|geforce 9[1-4]0m|quadro (k|p[2-6]\d{2}\b|m[3-6]\d{2}\b|nvs)|\bnvs\b/.test(s)) return 'low'; const g = n(/gtx (\d{3,4})/);
    if (/\bmx ?[45]\d0/.test(s)) return 'medium'; if (g) return g < 700 || (g < 1000 && g % 100 < 50) ? 'low' : (g < 1000 && g % 100 < 70) || g === 1050 ? 'medium' : 'high';
  }
  return 'high';
}
/** One step down. */
export const below = { ultra: 'high', high: 'medium', medium: 'low', low: 'low' };
