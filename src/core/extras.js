import { loadDeep } from '../enemies/deep/bodies.js';
import { loadCraft } from '../game/missions/models.js';
/** Files that newer parts of the game need. Each entry: async (base, small) => {}. Loaded together with everything else. small: Low tier. */
export const EXTRAS = [loadDeep, loadCraft];
