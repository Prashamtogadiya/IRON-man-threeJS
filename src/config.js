// All gameplay tuning lives here. Units: metres, seconds.
export const STEP = 1 / 60;

export const CITY = { N: 12, PITCH: 86, ROAD: 22, get HALF() { return (this.N * this.PITCH) / 2; }, LIMIT: 800, CEILING: 640 };

export const PLAYER = {
  radius: 0.42, halfHeight: 0.52, // capsule: 1.88 m tall
  walk: 1.9, run: 5.4, sprint: 11, groundAccel: 12, groundFriction: 14, airAccel: 3,
  gravity: 30, jump: 14, jumpCut: 0.45, coyote: 0.12, buffer: 0.13, maxFall: 75,
  hover: 17, hoverAccel: 4.5, climb: 15,
  boost: 62, boostAccel: 2.4, boostTurn: 5.2,
  cruise: 20, spool: 0.36, brake: 58, // slowest fast flight; share of the way to top speed gained each second while Shift is held; what the air brake (S) takes off, in m/s each second
  drag: 0.9, dragSq: 0.004, // air resistance with the jets off: it takes off drag * v + dragSq * v * v each second
  bump: 9, crash: 17, crashMax: 0.2, // speed into a wall (m/s) from which he has to catch himself, and from which it hurts; the most a crash can cost, as a share of the hull
};

/** The light of the hand emitters: white in the middle, warm gold round it. */
export const HOT = 0xffa438;

/** dmg is measured against a 10,000 hull. HURT scales every monster at once: 2 is brutal, 0.5 is gentle. */
export const HURT = 1;
export const ENEMY = {
  skitter: { name: 'Skitter', hp: 70, dmg: 90, reward: 70, speed: 11 },
  stinger: { name: 'Stinger', hp: 60, dmg: 130, reward: 65, speed: 21 },
  harrower: { name: 'Harrower', hp: 560, dmg: 260, reward: 460, speed: 9.5 },
  warden: { name: 'Warden', hp: 380, dmg: 240, reward: 420, speed: 16 },
  gorehorn: { name: 'Gorehorn', hp: 820, dmg: 380, reward: 460, speed: 8 },
  siege: { name: 'Siegeback', hp: 1000, dmg: 380, reward: 560, speed: 3.6 },
  drake: { name: 'Rift Drake', hp: 620, dmg: 190, reward: 420, speed: 27 },
  brute: { name: 'Stone Brute', hp: 1000, dmg: 330, reward: 480, speed: 6.5 },
  wraith: { name: 'Rift Wraith', hp: 420, dmg: 150, reward: 460, speed: 15 },
  titan: { name: 'Worldbreaker', hp: 4200, dmg: 560, reward: 2200, speed: 5.5 },
  vael: { name: 'Vael, the Rift King', hp: 3600, dmg: 330, reward: 4000, speed: 24 },
  leviathan: { name: 'Sky Leviathan', hp: 4600, dmg: 560, reward: 2600, speed: 34 },
};
/** What comes out of a rift: [name, how to beat it, [[species, count], ...], seconds for the speed bonus, rift size]. small packs grow with your wins. */
export const SQUADS = {
  skitter: ['Skitter pack', 'They crouch before they pounce', [['skitter', 5]], 30, 4],
  swarm: ['Stinger swarm', 'They dive after you. Pull them into a wall', [['stinger', 6]], 40, 5],
  siege: ['Siege line', 'Its hunters chase you. Turn hard around a building to shake them', [['siege', 1], ['skitter', 3]], 60, 8],
  battery: ['Hunter battery', 'Two Siegebacks. Keep moving and use the corners', [['siege', 2]], 80, 9],
  rams: ['Gorehorn pair', 'Stand in front of a wall, then dodge the charge', [['gorehorn', 2]], 60, 7],
  hunt: ['Hunting party', 'Rams on the ground, stingers above', [['gorehorn', 1], ['stinger', 4]], 60, 7],
  stalk: ['Harrower pair', 'Dodge the harpoon, or cut the chain on a corner', [['harrower', 2]], 60, 7],
  snare: ['Snare team', 'One holds you still while the other fires', [['harrower', 1], ['siege', 1]], 75, 8],
  guard: ['Warded brute', 'Break the floating Warden first. It shields the rest', [['brute', 1], ['warden', 1], ['skitter', 2]], 70, 8],
  choir: ['Warded swarm', 'Break the floating Warden first', [['warden', 1], ['stinger', 5]], 60, 7],
  wing: ['Drake wing', 'The drake chases too. Corners stun it', [['drake', 1], ['stinger', 3]], 60, 7],
  haunt: ['Haunting', 'Dodge the fan of shots, watch for the harpoon', [['wraith', 1], ['harrower', 1]], 65, 7],
  drake: ['Rift Drake', 'When it dives, lead it into a building', [['drake', 1]], 40, 6],
  brute: ['Stone Brute', 'Shoot its boulders out of the air', [['brute', 1]], 45, 7],
  wraith: ['Rift Wraith', 'It blinks away when hurt. Dodge the fan of shots', [['wraith', 1]], 45, 6],
  titan: ['Worldbreaker', 'Boss. Its head is the weak point', [['titan', 1]], 120, 15],
  vael: ['Vael', 'Boss. Break his shield with your fists', [['vael', 1]], 150, 6],
  leviathan: ['Sky Leviathan', 'Boss. Make it ram a building, then hit the glowing parts', [['leviathan', 1]], 130, 14],
};

/** Every world bends the monsters' weapons its own way. glow is filled in from the monster palette. */
export const TRAITS = {
  prime: { id: 'none', name: 'Rift-born', tip: 'Hunters turn wider than you. Cut a corner and they hit the wall', glow: 0xb45cff },
  neon: { id: 'volt', name: 'Voltaic', tip: 'Blasts drain your energy', glow: 0x39f0d8 },
  cinder: { id: 'burn', name: 'Molten', tip: 'Blasts leave burning ground', glow: 0xff5a14 },
  cryon: { id: 'frost', name: 'Frozen', tip: 'Blasts slow your suit for a moment', glow: 0x5ad0ff },
  dune: { id: 'sand', name: 'Sandborn', tip: 'Hunters fly faster but turn even wider', glow: 0xffb02e },
  xanthe: { id: 'void', name: 'Voidborn', tip: 'Hunters split in two when they get close', glow: 0xff4fc8 },
};
/** Suit health: starting hull, hull per armor level, seconds without damage before healing, share of full hull healed per second. */
export const HULL = { base: 10000, perLevel: 2500, healDelay: 2, healRate: 0.2 };
export const UPGRADES = {
  pulse: { name: 'Pulse emitters', desc: '+20% pulse and strike damage', base: 350, max: 8 },
  beam: { name: 'Nova core', desc: '+20% beam damage, lower drain', base: 450, max: 8 },
  missiles: { name: 'Missile rack', desc: '+1 missile, +10% damage', base: 500, max: 6 },
  reactor: { name: 'Reactor', desc: '+15 energy, faster recharge', base: 400, max: 8 },
  armor: { name: 'Armor plating', desc: '+2,500 hull', base: 400, max: 8 },
  thrusters: { name: 'Thrusters', desc: '+7% flight speed', base: 300, max: 6 },
  lab: { name: 'Power lab', desc: '+15% power damage, 5% shorter cooldowns', base: 500, max: 8 },
};
/** Bought once in the Workshop, used with the number keys. */
export const POWERS = {
  arc: { name: 'Arc storm', desc: 'Lightning jumps between up to seven monsters and stuns them.', cost: 0, cd: 9, energy: 25 },
  sing: { name: 'Singularity', desc: 'A gravity well drags monsters together, swallows their shots, then bursts.', cost: 900, cd: 16, energy: 30 },
  drones: { name: 'Wing drones', desc: 'Two drones fight beside you for 16 seconds.', cost: 1400, cd: 30, energy: 25 },
  fracture: { name: 'Time fracture', desc: 'Slows monsters and their shots for five seconds. You keep full speed.', cost: 2000, cd: 28, energy: 30 },
  orbit: { name: 'Orbital lance', desc: 'Calls a column of light down on the target. Made for bosses.', cost: 3000, cd: 40, energy: 40 },
  blade: { name: 'Energy blade', desc: 'A blade of light slides out of the right wrist for 20 seconds. Longer reach, harder hits, and it cuts shots out of the air. Press again to put it away.', cost: 0, cd: 24, energy: 15 },
  lasers: { name: 'Wrist lasers', desc: 'Two cutting beams and a full turn. Whatever stands around you is cut.', cost: 1600, cd: 22, energy: 35 },
  colossus: { name: 'Colossus', desc: 'A giant armor falls from the sky and closes round you for 45 seconds. It has its own hull of 12,000 and hits much harder. Press again to step out.', cost: 3600, cd: 110, energy: 30 },
  legion: { name: 'Legion', desc: 'Five empty suits fly in and fight beside you for 26 seconds.', cost: 4800, cd: 80, energy: 30 },
};
export const upgradeCost = (k, lvl) => Math.round((UPGRADES[k].base * 1.55 ** lvl) / 10) * 10;

// [primary, secondary, dark, glow]
export const SKINS = {
  crimson: { name: 'Crimson', cost: 0, c: [0x8e0b12, 0xe5ad4e, 0x1b1d21, 0x9fe9ff], coat: [0.58, 0, 0.26] },
  arctic: { name: 'Arctic', cost: 900, c: [0xc9d0d6, 0x2f6fb5, 0x20262e, 0x7fd0ff], coat: [0.35, 0, 0.24] },
  nightjar: { name: 'Nightjar', cost: 1500, c: [0x16181d, 0x7a1fd1, 0x0c0d10, 0xd08bff], coat: [0.6, 0.6, 0.3] },
  cobalt: { name: 'Cobalt', cost: 1200, c: [0x123a8c, 0xdfe6ee, 0x14181f, 0x9fe0ff], coat: [0.6, 0, 0.24] },
  onyx: { name: 'Onyx gold', cost: 4000, c: [0x101114, 0xe0a92e, 0x08090b, 0xffd98a], coat: [0.5, 0, 0.16] },
  verdigris: { name: 'Verdigris', cost: 2500, c: [0x1d6b5a, 0xc98d5a, 0x1c211f, 0xa8ffcf], coat: [0.6, 0, 0.3] },
  // These three change how the suit handles. perk: hull, fly, energy, melee are multipliers; shy makes hunters turn wider; bulk widens the plates.
  ghost: { name: 'Ghost', cost: 5000, c: [0x23272c, 0x3a4047, 0x0c0e11, 0xff5a3c], coat: [0.25, 1, 0.55], steel: 0x3c4147, note: 'Stealth. Hunters turn 35% wider, dodges cost nothing, hull 15% thinner', perk: { hull: 0.85, shy: 0.65, dodge: 0 } },
  bastion: { name: 'Bastion', cost: 6500, c: [0x5d5a4e, 0xc27a1e, 0x1a1a18, 0xffd08a], coat: [0.7, 0, 0.42], steel: 0x7d7f80, note: 'Heavy. 45% more hull, fists hit 40% harder, flies 12% slower', perk: { hull: 1.45, melee: 1.4, fly: 0.88 }, bulk: 1.13 },
  apogee: { name: 'Apogee', cost: 6500, c: [0xd9d7cf, 0xc9cdd2, 0x23262b, 0x7fb4ff], coat: [0.12, 1, 0.34], steel: 0xb98a3a, note: 'Space. Flies 18% faster, 30% more energy, hull 10% thinner', perk: { hull: 0.9, fly: 1.18, energy: 1.3 } },
  regent: { name: 'Regent', cost: 0, earn: 'Finish the story', c: [0x101216, 0x5a0f0c, 0x08080a, 0xff3a22], coat: [0.75, 1, 0.3], steel: 0x34373c, note: 'The first armour. Fists hit 25% harder, 15% more hull, 8% faster', perk: { hull: 1.15, melee: 1.25, fly: 1.08 } },
};

/** Suits worn by other people. */
export const OTHERS = {
  colossus: { c: [0x8c1218, 0xcf9a3c, 0x17181b, 0x9fe9ff], coat: [0.62, 1, 0.34], steel: 0x7f8388 },
  vael: { c: [0x17191e, 0x7a1410, 0x0b0b0d, 0xff3a22], coat: [0.75, 1, 0.3], steel: 0x34373c, bulk: 1.08 },
  vesper: { c: [0xc4c9cf, 0x1f5f8a, 0x15181d, 0x8fe0ff], coat: [0.3, 1, 0.26], steel: 0x9aa0a6, bulk: 0.95 },
};
export const WORLDS = {
  prime: {
    name: 'Meridian', tag: 'Home city, late afternoon', seed: 11, threat: 1, gravity: 1,
    sky: { top: 0x2f6fc4, mid: 0x9cc4e4, bottom: 0xcbd8de, sun: 0xffe6bd, clouds: 0.55, stars: 0, tex: 'kloofendal_48d', sunU: 0.593, gain: 0.95 }, portal: 0x4fb8ff, rays: 0.35,
    sunDir: [0.55, 0.8, 0.5], sun: 3.9, hemi: [0xd9e2ea, 0x8a7f6c, 1.75], env: 0.5,
    fog: [0x9db7cf, 520, 2700],
    walls: [0xb3a794, 0x8f9294, 0xbdb5a6, 0x86705f, 0x6e7276, 0x9f978a], brick: [0x7d4f3e, 0x8d6450, 0x6b4a3f, 0xa88a6c, 0x94785f],
    glass: 0x4a6675, exposure: 1.32, day: 0.34, shops: 0.35, grass: 1, streetTrees: 1, signs: 0.5, lit: 0.05, litColors: [0xffd9a0, 0xfff1d6], glow: 0, heights: [16, 150], density: 1,
    ground: { road: 0x5b5a58, walk: 0x9b968c, lot: 0x807d76, park: 0x4b5a30, wild: 0x667046, rock: 0x7b756b, snow: 235, wood: 1, line: 0xe9dfc0, edge: 0x000000, crack: 0x000000 },
    flora: { kind: 'tree', colors: [0x4a6328, 0x57702c, 0x6b7a34, 0x405a2a], trunk: 0x8b8274 },
    particles: null, bias: { siege: 4, swarm: 3, skitter: 2, wing: 3, guard: 2, rams: 2, surge: 3 }, boss: ['titan', 'leviathan'],
  },
  neon: {
    name: 'Neon Umbra', tag: 'Midnight never ended here', seed: 47, threat: 1.4, gravity: 1,
    sky: { top: 0x05060f, mid: 0x161238, bottom: 0x4a1d5e, sun: 0xb9c6ff, clouds: 0.35, stars: 1 }, portal: 0xff5fb0, rays: 0,
    sunDir: [-0.4, 0.6, 0.5], sun: 0.9, hemi: [0x7a80c4, 0x45325a, 3.8], env: 1.7,
    fog: [0x1f1636, 140, 950],
    walls: [0x262a3a, 0x1d2230, 0x30283f, 0x222f3a, 0x2b2b34],
    glass: 0x141d30, exposure: 1.75, day: 0.05, shops: 0.85, grass: 1, streetTrees: 0.6, signs: 1.6, wet: 0.95, lit: 0.24, litColors: [0x4fd8ff, 0xff5fb0, 0xffc56b, 0xb58cff], glow: 1, heights: [24, 210], density: 1,
    ground: { road: 0x1c1d2a, walk: 0x3a3c52, lot: 0x292b3a, park: 0x1d3a3c, wild: 0x1b2230, rock: 0x3a3f58, line: 0x63e6ff, edge: 0xc23a9a, crack: 0x000000 },
    flora: { kind: 'tree', colors: [0x1f6f74, 0x2b5f8f, 0x6a3f94], trunk: 0x2a2433 },
    particles: { color: 0x9fb8ff, size: 0.05, fall: -11, drift: 0.6, count: 2200, streak: 1 }, bias: { swarm: 3, stalk: 4, haunt: 3, battery: 2, choir: 3, wraith: 1, surge: 3 }, boss: ['leviathan', 'titan'],
  },
  cinder: {
    name: 'Cinder Reach', tag: 'The city that burned through', seed: 83, threat: 1.9, gravity: 1.12,
    sky: { top: 0x1d0f12, mid: 0x5e2318, bottom: 0xe0672a, sun: 0xffa050, clouds: 0, stars: 0, tex: 'overcast_soil', sunU: 0.46, tint: 0xff9a6c, gain: 0.95 }, portal: 0xffa040, rays: 0.28,
    sunDir: [0.5, 0.32, -0.6], sun: 3.6, hemi: [0xb7a093, 0x64463a, 3.4], env: 0.6,
    fog: [0x633626, 150, 1500],
    walls: [0x3d3532, 0x4b3f39, 0x2e2a2a, 0x574840],
    land: { type: 'ash', a: 0x746a64, b: 0x37312f, rock: 0x4c423d, glow: 0xff5a14 }, glass: 0x1a1412, exposure: 1.4, day: 0.1, lit: 0.05, litColors: [0xff6a20, 0xffa040], glow: 0, flora: { kind: 'none', colors: [0x3b2d28] }, ground: { park: 0x33251f, wild: 0x3a2a24 },
    particles: { color: 0xff8a3a, size: 0.09, fall: 1.6, drift: 2.2, count: 900, streak: 0 }, bias: { rams: 4, guard: 3, siege: 3, brute: 1, hunt: 3, battery: 2, surge: 3 }, boss: ['titan', 'leviathan'],
  },
  cryon: {
    name: 'Cryon Drift', tag: 'Low gravity, deep frost', seed: 131, threat: 2.5, gravity: 0.62,
    sky: { top: 0x24507a, mid: 0x8fb9cf, bottom: 0xe3eef2, sun: 0xffdcb4, clouds: 0.7, stars: 0, tex: 'belfast_sunset', sunU: 0.635, tint: 0xe6ecff, gain: 1.05 }, portal: 0x8fe0ff, rays: 0.35,
    sunDir: [-0.72, 0.31, -0.62], sun: 3.9, hemi: [0xa9c4ea, 0x8f9fb8, 1.0], env: 0.75,
    fog: [0xb3bfd4, 200, 1700],
    walls: [0x8fa3b1, 0xa9b8c2, 0x73889a, 0xc3ced4],
    land: { type: 'ice', a: 0xdbe3ea, b: 0xb9c9d8, rock: 0x5fa3bd, glow: 0x8fe0ff, sea: -1.6, water: 0x1d5570 }, glass: 0x3d6880, exposure: 1.1, day: 0.3, lit: 0.1, litColors: [0xffc27a, 0xd8f4ff], glow: 0, flora: { kind: 'none', colors: [0xa8dcf0] }, ground: { park: 0xeef4f7, wild: 0xe6eef3 }, snow: 1,
    particles: { color: 0xffffff, size: 0.08, fall: -2.2, drift: 1.6, count: 1800, streak: 0 }, bias: { stalk: 3, wing: 4, choir: 2, snare: 3, drake: 1, rams: 2, surge: 3 }, boss: ['leviathan', 'titan'],
  },
  dune: {
    name: 'Sahrakan', tag: 'Dune sea under a hard sun', seed: 211, threat: 1.6, gravity: 1, portal: 0xffb050, rays: 0.3,
    sky: { top: 0x3a6fb4, mid: 0xb9c6cf, bottom: 0xe6d3b4, sun: 0xffe2b8, clouds: 0, stars: 0, tex: 'kloofendal_43d', sunU: 0.6, tint: 0xfff0dc, gain: 0.95 },
    sunDir: [0.62, 0.4, -0.72], sun: 5.0, hemi: [0xa9c0e6, 0xb08a62, 1.35], env: 0.8, fog: [0xd8c2a2, 260, 2300], exposure: 1.06, day: 0.3,
    land: { type: 'sand', a: 0xdcb585, b: 0xc89a69, rock: 0xa87552 }, walls: [0xd6a878], glass: 0x20150e, lit: 0.1, litColors: [0xffc070], glow: 0, flora: { kind: 'none', colors: [0xd9a064] }, ground: { park: 0xbf7d48, wild: 0xbf7d48 },
    particles: { color: 0xffd9a0, size: 0.045, fall: -0.4, drift: 5, count: 900, streak: 0 }, bias: { rams: 4, hunt: 4, skitter: 2, siege: 3, swarm: 2, brute: 1, surge: 3 }, boss: ['titan', 'leviathan'],
  },
  xanthe: {
    name: 'Xanthe Veil', tag: 'Floating isles under a ringed giant', seed: 307, threat: 2.1, gravity: 0.8, portal: 0xc77bff, rays: 0.25,
    sky: { top: 0x070515, mid: 0x3a1c66, bottom: 0x6a3a8c, sun: 0xffd2b0, clouds: 0, stars: 1, nebula: [0x5a3a9a, 0x147f8f, 0xc9705c] },
    sunDir: [0.75, 0.5, 0.42], sun: 3.4, hemi: [0x9f9cd6, 0x3c6468, 1.55], env: 1.0, fog: [0x4a4568, 170, 1700], exposure: 1.25, day: 0.1,
    land: { type: 'alien', a: 0x4a7a63, b: 0x4d4a58, rock: 0x6c6676, glow: 0x35f0d0 }, walls: [0x6a5f8a], glass: 0x141d30, lit: 0.3, litColors: [0x35f0d0], glow: 1, grass: 1, flora: { kind: 'none', colors: [0x2f8f86] }, ground: { park: 0x2f9f8c, wild: 0x2f9f8c },
    particles: { color: 0x8fffe6, size: 0.075, fall: 0.5, drift: 1.8, count: 1300, streak: 0 }, bias: { choir: 4, haunt: 4, wing: 3, snare: 3, swarm: 2, surge: 3 }, boss: ['leviathan', 'titan'],
  },
};
