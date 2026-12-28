/** Sculpted bodies of the two bosses that belong to their world. Filled by the loader below; until then plain ones are used. */
export const deep = { low: false, worm: null, kraken: null };
export async function loadDeep(base, small) { deep.low = small; }
