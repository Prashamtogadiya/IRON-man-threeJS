/** Files that newer parts of the game need. Each entry: async (base, small) => {}. Loaded together with everything else. small: Low tier. */
import { loadCraft } from '../game/missions/models.js';
export const EXTRAS = [loadCraft];
