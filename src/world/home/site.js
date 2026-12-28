import { CITY } from '../../config.js';
const i = 5, j = 4;
/** Where Ardent Tower stands (city block i, j), the height of its flight deck, and how far out the landing ring lies. */
export const SITE = { i, j, x: -CITY.HALF + (i + 0.5) * CITY.PITCH, z: -CITY.HALF + (j + 0.5) * CITY.PITCH, deck: 262, pad: 35 };
