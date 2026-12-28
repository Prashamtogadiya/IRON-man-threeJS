// Where files come from. Everything belongs to a group. A world asks for the groups it needs before it is built; the rest arrives in the background while the game runs.
// Low gets pictures of half the size (made by tools/light.py), and the built game packs its models and sounds.
const BASE = `${import.meta.env.BASE_URL}assets/`, MARK = typeof __ASSETS__ === 'string' ? `?v=${__ASSETS__}` : ''; // the mark changes with the files, so a browser may keep them for good
const SMALL = /^(foes|army|deep|plants|mat|home|hero|crowd|props|missions)\/.+\.(jpg|webp)$/, WHOLE = /hall_light|^missions\/[a-z]+\.jpg$/, packed = import.meta.env.PROD && typeof DecompressionStream === 'function';
export const at = (f, small = false) => `${BASE}${small && SMALL.test(f) && !WHOLE.test(f) ? 's/' : ''}${f}${MARK}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** A request that is lost on the way is made again. */
async function get(url) { for (let i = 0; ; i++) { try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; } catch (e) { if (i > 2) throw e; await wait(400 * 3 ** i); } } }
export const json = async (f) => (await get(at(f))).json();
export const bin = async (f) => (packed ? new Response((await get(at(`${f}.packed`))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : (await get(at(f))).arrayBuffer());
export const raw = async (f) => (await get(at(f))).arrayBuffer();
/** A picture without colour changes. */
export const bitmap = async (f, small = false, o = {}) => createImageBitmap(await (await get(at(f, small))).blob(), { colorSpaceConversion: 'none', ...o });

const groups = new Map(); let low = false;
/** load(small) fetches a group. It is called again, with small false, when a sharper version is wanted. */
export const group = (id, load) => { groups.set(id, { id, load, level: 0, job: null }); };
export const setLow = (on) => { low = on; };
export const has = (id) => !groups.has(id) || groups.get(id).level > 0;
async function one(g) { const want = low ? 1 : 2; while (g.level < want) { if (g.job) { await g.job; continue; } g.job = g.load(low).then(() => { g.level = Math.max(g.level, want); }).finally(() => { g.job = null; }); await g.job; } }
/** Resolves when all of these groups are here. step(share) reports the progress. */
export function need(ids, step = null) { const l = ids.map((id) => groups.get(id)).filter(Boolean); let n = 0; return Promise.all(l.map((g) => one(g).then(() => step?.(++n / l.length)))); }
/** Groups that are here but only in their small version. */
export const again = () => need([...groups.values()].filter((g) => g.level > 0).map((g) => g.id));
/** Everything else, a few at a time so that the game and its next request keep some room. first: groups that should come early. */
export async function rest(first = []) { const l = [...new Set([...first, ...groups.keys()])].filter((id) => !low || (id !== 'walls' && id !== 'clouds')); const next = async () => { for (let id; (id = l.shift()); ) { try { if (groups.has(id)) await one(groups.get(id)); } catch (e) { console.warn('Not loaded for now:', id, e.message); } } }; await Promise.all([next(), next()]); }

/** What a monster is made from. */
const FROM = { trooper: ['army'], marksman: ['army'], lancer: ['army'], raptor: ['army'], goliath: ['army'], vulture: ['army'], lattice: ['army'], tick: ['army'], mirage: ['army'], sandmaw: ['worm'], undertow: ['kraken'] };
export const foe = (type) => FROM[type] ?? (groups.has(`foe:${type}`) ? [`foe:${type}`] : []);
/** Groups without which a world cannot be built. */
export function pantry(world, small) {
  const city = world === 'prime' || world === 'neon', trees = { prime: ['park', 'street', 'scrub', ...(small ? [] : ['fir', 'fir2'])], neon: ['park', 'street', 'scrub'], cryon: ['fir', 'fir2'], dune: ['quiver', 'scrub'], xanthe: ['scrub'] }[world] ?? [];
  return ['base', `sky:${world}`, ...(city || world === 'cryon' ? ['crowd', 'props'] : []), ...(world === 'prime' ? ['home'] : []), ...trees.map((t) => `plant:${t}`), ...(small ? [] : ['walls', 'clouds'])];
}
