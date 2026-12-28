/** Measures of the machines, in metres. The drawings in tools/engine use the same numbers. */
const D = Math.PI / 180, leg = (side, a, r, x, z) => ({ hip: [side * x, 0.15, z], rest: [side * Math.sin(a * D) * r, Math.cos(a * D) * r] });
export const LATTICE = {
  ride: 5.6, coxa: 1.5, femur: 8.4, tibia: 10.2, ankle: 0.9, span: 18.6, trig: 3.1, turn: 1.25, tilt: 2.4, push: 2,
  legs: [[34, 15, 2.35, 2.9], [72, 13.6, 2.7, 1.05], [107, 13.6, 2.7, -0.85], [146, 15, 2.35, -2.75]].flatMap(([a, r, x, z]) => [leg(1, a, r, x, z), leg(-1, a, r, x, z)]),
  body: [[0, 0.35, 1.3, 2.5], [0, 0.35, -1.5, 2.5], [0, 1.5, -5.4, 2.6], [0, 0, 4.6, 1.5]], core: [0, -1.55, -0.35, 1.35], head: [0, 0.05, 4.1], eye: [0, 0, 1.5], tail: [0, 1.1, -8.2],
};
