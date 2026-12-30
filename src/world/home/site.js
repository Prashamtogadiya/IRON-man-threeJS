import * as THREE from 'three';
import { CITY } from '../../config.js';
const i = 5, j = 4, x = -CITY.HALF + (i + 0.5) * CITY.PITCH, z = -CITY.HALF + (j + 0.5) * CITY.PITCH, turn = Math.PI / 3, c = Math.cos(turn), s = Math.sin(turn);
/** Where Ardent Tower stands (city block i, j), the height of its flight deck, how far out the landing ring lies, and how far the whole tower is turned: the park sees it from the side, with the deck reaching out over the avenue. TURN and DECK in tools/home/tower.py must say the same. */
export const SITE = {
  i, j, x, z, deck: 96, pad: 35, turn,
  /** From the tower's own plan (z runs out along the deck) to the world, and back. y stays as it is. */
  out: (px, y, pz, v = new THREE.Vector3()) => v.set(x + px * c + pz * s, y, z - px * s + pz * c),
  in: (p, v) => { const dx = p.x - x, dz = p.z - z; return v.set(dx * c - dz * s, p.y, dx * s + dz * c); },
  quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
};
