export const TIERS = {
  low: { label: 'Low', maxScale: 0.85, minScale: 0.5, shadow: 0, bloom: false, msaa: 0, far: 0.75, particles: 0.45, detail: false, grass: 2000, ao: null },
  medium: { label: 'Medium', maxScale: 1, minScale: 0.6, shadow: 1024, bloom: true, msaa: 0, far: 0.9, particles: 0.75, detail: true, grass: 16000, ao: 'Performance', mirror: false },
  high: { label: 'High', maxScale: 1, minScale: 0.7, shadow: 2048, bloom: true, msaa: 0, far: 1, particles: 1, detail: true, grass: 62000, ao: 'Performance', mirror: true, blur: true, steady: true, env: 512, clouds: true },
  ultra: { label: 'Ultra', maxScale: 1.25, minScale: 0.8, shadow: 4096, bloom: true, msaa: 0, far: 1.2, particles: 1.4, detail: true, grass: 110000, ao: 'Medium', mirror: true, blur: true, steady: true, env: 512, bounce: true, clouds: true },
};
