import { ARDENT, HALCYON } from '../home/index.js';
/**
 * Large things that stand in a world, one file each.
 *
 * { id, worlds: ['prime'],
 *   claim(world) {}             optional, before the city is filled: set world.claimed[j * N + i] = 1 to keep a block free (N = CITY.N)
 *   build(world) -> place       after the city stands, before reflections and shadows are taken. place: { step(dt, game), render(dt, camera, player), dispose(), hide: [meshes left out of the road's mirror] }, all optional
 * }
 */
export const PLACES = [ARDENT, HALCYON];
