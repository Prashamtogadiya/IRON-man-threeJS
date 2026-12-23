# Riftward

Open-world armoured hero game for the browser. Three.js for rendering, Rapier (WASM) for physics. No API keys or accounts. Everything it needs is in this folder; only the first `npm install` uses the internet.

**Play:** double-click `Play Riftward.bat`, or run `npm run dev`.

## Controls
| Action | Keyboard and mouse | Controller |
|---|---|---|
| Move, look | WASD, mouse | Sticks |
| Jump, again to hover; climb / descend | Space; Space / C | A; hold A / B |
| Sprint, or boost in flight | Shift | Push the stick fully |
| Flight on / off | F | Y |
| Look behind you | Hold Z | |
| Dodge | X, or double-tap A, D or S | B |
| Pulse / Nova beam | Left / right click | RT / LT |
| Missiles / Slam / Strike | Q / E / V | LB / RB / X |
| Aegis shield (raise late to send shots back) | T | L3 |
| Overdrive | R | R3 |
| Powers: arc storm, singularity, wing drones, time fracture, orbital lance | 1 to 5 | D-pad (first four) |
| Workshop / multiverse / pause | B / M / Esc | Back opens the map, Start pauses |

## Things to do
Close rifts for credits, with bonuses for speed and unbroken hit combos. Aim for weak points (heads and the wraith's hood) for 60% more damage. Each world also has a timed sky run (green dot on the compass) and 10 rift shards. Contracts pay out and raise your rank. New players get a short training flight that can be skipped.

## Monsters and how to beat them
Every attack has a warning first, and everything that chases you turns wider than you do. The full list is in the pause menu under Monsters.
- **Hunters** (missiles that lock on): let them get close, then turn hard round a building. Or shoot them, or dodge late.
- **Stinger, Rift Drake, Sky Leviathan**: they fly after you. Lead them into a wall.
- **Gorehorn**: stand in front of a wall and dodge the charge.
- **Harrower**: dodge, or put a corner between you, to cut its chain.
- **Warden**: shields the others, so break it first. **Siegeback**: launches the hunters.
- Each world changes its monsters: Volt drains energy, Molten leaves fire, Frost slows you, and so on.
- Too hard or too easy? Change `HURT` in `src/config.js`.

## Worlds
Meridian (home city), Neon Umbra (midnight city), Cinder Reach (burning city), Cryon Drift (frozen, low gravity), Sahrakan (dune sea, temple, villages), Xanthe Veil (alien planet, floating islands). Travel with M, or Enter at the gate.

## Where things are
- `src/config.js`: every tuning number (speeds, enemy health, prices, worlds)
- `src/player`: movement, camera, suit animation, abilities
- `src/game/goals.js`: contracts, rank, shards, sky runs, training
- `src/fx`: explosions, powers, shots and particles
- `src/ui`: flight display, menus, icons
- `src/enemies`: monsters, AI, rift spawning and rewards
- `src/world/life.js`: clouds, mist, birds, air traffic, wet street reflections
- `src/world`: city generator (`world.js`), desert and alien worlds (`wild.js`), terrain, sky, shaders and baked sun shadows
- `src/core/audio.js`: sound layers, echo per world, music
- `public/assets`: scanned materials, skies, rocks, sound clips, world pictures
- `src/core/quality.js`: graphics tiers and automatic resolution

## WebGPU test version
`Play Riftward (WebGPU test).bat` runs the same game and the same saved progress on the browser's newer graphics system. The normal version stays the default. If the browser has no WebGPU, it opens the normal version instead.
- `src/gpu/glsl.js`: translates the game's shaders from GLSL to WGSL, so both versions share one set of shaders
- `src/gpu/compat.js`: plugs translated shaders into three.js's WebGPU materials
- `src/gpu/quality.js`: WebGPU renderer, fog and screen effects
- `vite.webgpu.config.js`: builds it into `dist/webgpu`. Set `GPU=1` to run any test against it.

## Tests
`npm test` builds the game and checks movement, collisions, weapons, monsters, rewards and world loading in headless Chrome.
`node tests/live.mjs 5301 prime` plays in real time and reports frame rate (build first). `node tests/audio.mjs` measures every sound; `node tests/profile.mjs 5302 dune low` shows GPU cost per feature.

## NVIDIA laptop or dual-GPU PC
If the title screen says you are on integrated graphics: Windows Settings > System > Display > Graphics > add your browser > High performance, then restart the browser.

## Asset credits (all CC0, free for any use)
- Materials, skies and rock scans: [Poly Haven](https://polyhaven.com)
- Sounds: [Kenney, Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds); [50 CC0 Sci-Fi SFX](https://opengameart.org/content/50-cc0-sci-fi-sfx); [Space Sound Effects](https://opengameart.org/content/space-sound-effects)
- Explosions, smoke and clouds: Unity Labs VFX image sequences
