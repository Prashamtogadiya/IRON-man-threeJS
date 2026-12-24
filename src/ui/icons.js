// Hand-drawn 24 px glyphs, one stroke weight, so every ability reads at a glance.
const P = {
  pulse: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
  beam: '<path d="M3 21 14 10M10 6l8 8M13 3l8 8"/><path d="M6 21 17 10M3 18 14 7" opacity=".5"/>',
  swarm: '<path d="M12 13c.8-3 2.8-5 6-6-.8 3-2.8 5.200-6 6zM7 18c.6-2.300 2-3.800 4.400-4.500-.6 2.300-2.100 3.900-4.400 4.500zM4.500 12c.6-2.300 2-3.800 4.400-4.500-.6 2.300-2.100 3.900-4.400 4.500zM12 20.500c.6-2.300 2-3.800 4.400-4.500-.6 2.300-2.100 3.900-4.400 4.500z"/>',
  heavy: '<path d="M10 14c.9-5 4.600-9.500 10-10-.5 5.400-5 9.100-10 10zM10 14l-5-1-2.500 4 5.500.5M10 14l1 5-4 2.500-.5-5.500"/><path d="M14.500 6.500l3 3"/>',
  cluster: '<path d="M12 3v5M9.500 5.500L12 3l2.500 2.500M12 11l-6 8M12 11l-2 9M12 11l2 9M12 11l6 8"/><circle cx="6" cy="19.500" r="1"/><circle cx="10" cy="20.500" r="1"/><circle cx="14" cy="20.500" r="1"/><circle cx="18" cy="19.500" r="1"/>',
  missiles: '<path d="M13 11c1-4 4-7 8-8-1 4-4 7-8 8zM13 11l-3-1-3 3 4 0M13 11l1 3-3 3 0-4"/><path d="M8 16l-4 4M6 13l-3 3M11 18l-3 3" opacity=".6"/>',
  slam: '<path d="M12 2v11M7 9l5 5 5-5"/><path d="M3 18c3-2 15-2 18 0M6 21.500c3-1 9-1 12 0"/>',
  strike: '<path d="M4 20 15 9M12 4l8 0 0 8M20 4l-6 6"/><path d="M4 13l4-4M11 20l4-4" opacity=".6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9.500C8 20 4 17 4 12V6z"/><path d="M12 7v10" opacity=".6"/>',
  over: '<path d="M13 2 5 14h6l-1 8 9-13h-6z"/>',
  arc: '<path d="M4 4l6 5-3 2 7 4-3 2 9 4"/><circle cx="4" cy="4" r="1.500"/><circle cx="20" cy="21" r="1.500"/>',
  sing: '<circle cx="12" cy="12" r="3.500"/><path d="M2 12c0-6 14-9 18-4M22 12c0 6-14 9-18 4"/>',
  drones: '<path d="M7 9l-5 2 5 3 3-2.500zM17 9l5 2-5 3-3-2.500z"/><path d="M12 15v5M9 18h6" opacity=".6"/>',
  fracture: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/><path d="M4 5l4 4M20 19l-4-3" opacity=".6"/>',
  orbit: '<path d="M10 2v14M14 2v14M12 2v17"/><ellipse cx="12" cy="19" rx="8" ry="2.500"/>',
  dodge: '<path d="M9 6l6 6-6 6M15 6l6 6-6 6"/><path d="M2 9h4M2 15h4" opacity=".6"/>',
  armor: '<path d="M6 4l6 2 6-2 2 5-3 2v9H7v-9L4 9z"/>', reactor: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M3.300 7l3.500 2M17.200 15l3.500 2M20.700 7l-3.500 2M6.800 15l-3.500 2"/>',
  thrusters: '<path d="M8 3h8l1 8H7z"/><path d="M9 14l3 8 3-8" />', lab: '<path d="M9 3h6M10 3v6l-6 11h16l-6-11V3"/><path d="M7 15h10" opacity=".6"/>',
  lock: '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', check: '<path d="M4 12l6 6L20 6"/>',
};
export const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[k] ?? ''}</svg>`;
