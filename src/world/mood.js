import { Vector3, Vector4 } from 'three';
// Shared, live values every city material reads: how dark it is, how wet, how much of the windows is lit.
export const mood = { night: { value: 0 }, wet: { value: 0 }, lit: { value: 0 }, glow: { value: 0 }, day: { value: 0.3 }, time: { value: 0 }, storm: 0, sun: { value: new Vector3(0, 1, 0) }, wind: { value: 1 }, hero: { value: new Vector4(0, -99, 0, 0) } }; // hero: where the suit stands, and how hard its jets blow on the ground
