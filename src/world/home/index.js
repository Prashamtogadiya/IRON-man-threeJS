import { EXTRAS } from '../../core/extras.js';
import { loadHome } from './parts.js';
import { Tower } from './tower.js';
import { Halcyon } from './halcyon.js';
EXTRAS.push(loadHome);
export const ARDENT = { id: 'ardent', worlds: ['prime'], claim: Tower.claim, build: (w) => new Tower(w) };
export const HALCYON = { id: 'halcyon', worlds: ['prime'], build: (w) => new Halcyon(w) };
