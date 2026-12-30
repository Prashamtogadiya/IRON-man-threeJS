# Riftward

Open-world armoured hero game for the browser. Three.js for rendering, Rapier (WASM) for physics. No API keys or accounts. Everything it needs is in this folder; only the first `npm install` uses the internet.

**Play:** double-click `Play Riftward.bat`, or run `npm run dev`.

## Controls
| Action | Keyboard and mouse | Controller |
|---|---|---|
| Move, look | WASD, mouse | Sticks |
| Jump, again to hover; climb / descend | Space; Space / C | A; hold A / B |
| Sprint. In flight: hold to build speed step by step; let go and you keep it | Shift | Push the stick fully |
| Air brake: stops you from full speed in about a second; let go earlier to keep the speed you have | S | Stick back |
| Flight on / off | F | Y |
| Look behind you, and shoot there with one hand | Hold Z | |
| Dodge | X, or double-tap A, D or S | B |
| Hand shot / Nova beam | Left / right click | RT / LT |
| **Power wheel:** hold, push the mouse toward a power, let go. Time runs slowly meanwhile | Hold Tab | |
| Last power from the wheel again | Mouse 4 | |
| Missiles / Slam | Q / E | LB / RB |
| Change missile type | Y or mouse wheel | |
| Punch and kick combo, finishing move on a monster that is weak or off balance | V | X |
| Grab and throw a car or monster; take hold in a mission; use things in the tower | G | |
| Lock on to a monster, or let go. Flick the mouse or turn the wheel for the next one | Tap middle click, or L | R3 |
| Held blast: keep it down, let go to fire | Hold middle click | Hold LB |
| Flares, against missiles that follow you | ` (key above Tab) | |
| Scan: shows monsters through walls, and which copies are false | Tap Tab | |
| Call Vesper, your partner (after story chapter 2) | N | |
| Faceplate up or down | J | |
| Aegis shield (raise late to send shots back) | T | L3 |
| Overdrive | R | Hold R3 |
| The power of the suit you wear / call another suit in mid air | Tap K / hold K | On the wheel |
| Turn round in the air and shoot at whoever follows you | S twice in fast flight | |
| Powers: arc storm, singularity, wing drones, time fracture, orbital lance | 1 to 5 | D-pad (first four) |
| Energy blade, wrist lasers, Colossus (the giant suit), Legion (all your suits fight) | 6 to 9 | Hold the D-pad |
| Helmet view / photo mode | H / O | From the pause menu |
| Workshop / multiverse / pause | B / M / Esc | Back opens the map, Start pauses |

You never have to leave WASD: all nine powers, flares, Vesper and the faceplate are on the wheel. The number keys and the others still work. A dodge also drops flares when a missile is on your tail.

**He looks where he flies.** In fast flight he swings over or round a building by himself and comes back to your course. Hold C to come down and land. Switch it off under Settings, Control, and walls are hard: slowly, the suit catches itself with hands and feet. From about 60 km/h a crash costs health, up to a fifth at full speed, and throws you back tumbling until the jets catch you. It never kills by itself.

Every key can be changed under Controls in the menu. Settings also has press-once boost and beam, flash, camera and speed blur strength, suit voice and subtitles.

**Graphics:** High is meant for a card like the GTX 1650. Ultra adds light that bounces between surfaces and sharper shadows.

## Things to do
**Story:** six chapters, one per world, against Vael, the Rift King, with film scenes before and after (any key skips them). You meet him early, and the first time you lose. Later he learns what you use most against him, and it does half as much: change your ways. Falling in battle only restarts the current step.

**The living city** (Meridian and Neon Umbra): people call for help while you fly. Go to the amber marker or fly on, both are fine.
- **Getaway car:** grab it, block the road, or shoot its tyres
- **Broken cradle:** take the window cleaner off it, or catch him on the way down
- **Burning car:** rip the door off, then blow the fire out by flying past fast
- **Car on the edge** of a river bridge: take hold and pull it back

Every district remembers. Where they trust you, you earn more, heal faster, and people wave. See the City page. Settings, Control, Calls for help turns it down or off.

**Challenges:** survival waves, a daily challenge and timed sky runs. All of it stays on your computer.

**Missions:** hands-on rescues, from the pause menu or as they come up between rifts. Each gives a bronze, silver or gold medal.
- **Falling jet:** take hold of a burning airliner and set it down
- **Rogue warhead:** catch it, hold on, and steer it up and away
- **High fire:** carry people off the roof of a burning tower and blow the flames back
- **Star fall:** break burning rocks in the air before they reach a shelter
- **Runaway train:** stand in front of a monorail without brakes and stop it, gently
- **City race:** two laps against three rivals, under the river bridges and round the tower
- **Smuggler:** chase him through the streets and tear his engines off
- **Dogfight:** three waves of fighters over the city

**Ardent Tower:** your own tower at the north edge of the park in Meridian (Pause, then Go to the base), with its name along the rim of the flight deck. Land on the ring and walk through the three rings: mechanical arms work on the suit as you pass. Inside are your suits (press G to wear or buy one), a bar, a fireside lounge and the workshop. A lift beside the bar goes down to a second lounge with a pool table and the lower balcony over the park. The war table shows the city, and the carrier Halcyon holds its place over the harbour with a deck, a catapult and three fighters that help in big fights. Ghost is for stealth, Bastion is heavy, Apogee is for space.

**Suits:** ten of them, each with a power of its own on K: Crimson gets its second wind, Arctic freezes, Nightjar blinks through walls, Cobalt sends shots back, Onyx doubles the pay, Verdigris mends itself, Ghost vanishes, Bastion runs straight through buildings, Apogee goes supersonic, Regent steps behind its target.

**Skills:** three branches in the Workshop, paid with points from rifts, chapters and ranks.

Close rifts for credits, with bonuses for speed and unbroken hit combos. Aim for weak points (heads and the wraith's hood) for 60% more damage. Each world also has a timed sky run (green dot on the compass) and 10 rift shards. Contracts pay out and raise your rank. 

**You decide when to fight.** A rift waits under a column of light until you fly to it; an amber column is somebody who needs help. Settings, Control, Rifts has two other choices: rifts that open by themselves, or none at all. The pause menu has a Free flight button for the same thing.

**Warnings:** a ring closes round a monster before every heavy attack and names it. When the ring is shut, it strikes. Yellow: get off the ground, or away. Pink: something follows you, turn hard. Blue: raise the shield. Red: dodge.

In between, two other things can happen. **Escape pods** fall from the sky: fly into each one before it lands. A **courier drone** runs through the streets: boost and touch it before time is up. Flying fast within a few metres of a wall is a **close shave** and charges Overdrive. So does skimming the water.

New players get a short training flight that can be skipped.

## Monsters and how to beat them
Every attack has a warning first, and everything that chases you turns wider than you do. The full list is in the pause menu under Monsters.
- **Hunters** (missiles that lock on): let them get close, then turn hard round a building. Or shoot them, or dodge late.
- **Stinger, Rift Drake, Sky Leviathan**: they fly after you. Lead them into a wall.
- **Gorehorn**: stand in front of a wall and dodge the charge.
- **Harrower**: dodge, or put a corner between you, to cut its chain.
- **Warden**: shields the others, so break it first. **Siegeback**: launches the hunters.
- **Hollow Guard** (robot soldiers): troopers, marksmen with a laser sight, lancers with a shield, flying raptors, the walking tank Goliath and the Vulture that drops them off.

Every world has its own boss, and each one is beaten in its own way:
- **Dreadnought Cinderwake** (Meridian): a warship. Break the shield emitters, fly inside, destroy the reactor, and get out
- **The Lattice** (Neon Umbra): a machine that walks on the buildings. Break its knees or knock it off the wall
- **Cairn** (Cinder Reach): a burning heart that wears the rocks. Make it break them on the walls
- **Undertow** (Cryon Drift): something huge under the ice. Cut the arms, then wait for the head
- **Sandmaw** (Sahrakan): a worm that hunts by sound. Stay off the sand
- **The Prism** (Xanthe Veil): crystal and light. Closed, it bends your shots away; hit the white heart when it opens

There are five finishing moves. Which one you get depends on the monster, and on whether the blade is out.
- Each world changes its monsters: Volt drains energy, Molten leaves fire, Frost slows you, and so on.
- Too hard or too easy? Change `HURT` in `src/config.js`.

## Graphics settings
**Auto** looks at the name of the graphics card: Low for graphics inside the processor and old laptop cards, Medium for small cards such as the GTX 1050, High for a GTX 1650 and up. If play shows that this was too much, the game says so and uses one step less from the next world on. Choosing Auto again starts over; any other choice stays as it is.

**Low** is a renderer of its own for weak PCs:
- The picture is drawn once into a buffer of bright light and finished in one pass (glow, sharpening, colours). Only the size of the drawing changes, never the display over it.
- It gets smaller only as long as that helps. When the processor is the limit, small things in the distance go instead. Everything comes back when there is time again.
- Pictures have half the width and height, distant things have light models, and what stands still and looks alike is drawn in one go.

If the PC has two graphics cards and the browser uses the slow one: Windows Settings, Display, Graphics, add the browser, High performance.

## Worlds
Every world has its own map. Travel with M, or Enter at the gate.
- **Meridian**: home city on a river, with 13 bridges, a harbour, a pier with a big wheel, a stadium and curved glass towers
- **Neon Umbra**: midnight city with market alleys, stacked homes, walkways, highways and a monorail on four levels, moving screens and giant hologram fish
- **Cinder Reach**: ruined city with bare steel, broken highways, lava rivers and a volcano
- **Cryon Drift**: frozen harbour with trapped ships, ice cliffs, a research base and a buried town. Low gravity
- **Sahrakan**: dune sea with a canyon, a front carved into its wall, a hall of giant columns, an oasis and villages
- **Xanthe Veil**: alien planet with floating islands, a crashed starship to fly through and a temple around a small star

## Where things are
- `src/config.js`: every tuning number (speeds, enemy health, prices, worlds)
- `src/player`: movement, camera, suit animation, abilities
- `src/player/suit.js`, `poses.js`: the hero's body: gaits, flight poses, the arm that aims, and armour that flows out of the reactor
- `src/ui/wheel.js`: the power wheel
- `src/player/motion.js`: the weight of the body: springs, leaning, feet on the ground, idle habits, flinches
- `src/player/moves.js`, `melee.js`, `ally.js`: recorded body movement, punches and throws, the partner
- `src/game/story.js`, `modes.js`, `skills.js`: chapters, challenges, skill branches
- `src/core/lines.js`: every spoken line and the chapter list
- `src/enemies/vael.js`: the main villain and the three stages of a boss fight
- `src/world/hours.js`, `mood.js`: time of day, rain and storms
- `src/world/people.js`, `cars.js`, `carbody.js`, `street.js`, `breakables.js`: people, traffic and parked cars, street furniture and how it breaks
- `src/enemies/roster.js`, `packs.js`: the list of the newer monsters and how one joins the game. Each has its own folder: `fleet`, `army`, `engine`, `deep`, `cairn`, `prism`
- `src/game/missions`: the hands-on missions; `kit.js` is what they share
- `src/player/arsenal.js`, `colossus.js`, `legion.js`, `finish.js`: blast, blade, lasers, giant suit, the flying suits, finishing moves
- `src/core/lens.js`: film shots when a boss arrives, a finishing move lands or a boss falls (can be switched off in Settings)
- `src/core/depot.js`: every file the game loads. Only what the first world needs is loaded before the title; the rest follows while you play
- `src/world/skylight.js`: soft light that knows where it is. A grid of points over the world stores how much sky each spot sees and how much sunlight reaches it from the walls and ground around it (all settings but Low)
- `src/world/wall.js`: walls with real depth: windows, frames, ledges and shopfronts stand out and cast shadows (all settings but Low)
- `src/world/wounds.js`, `src/fx/debris.js`, `src/fx/haze.js`: damaged buildings, flying pieces, heat haze
- `src/game/calls.js`: calls for help, trust and the news; `scenes.js`: the film scenes; `missions/air.js`: race, chase, dogfight
- `src/player/signature.js`: the power of every suit, and the suit call
- `src/world/home`: Ardent Tower, its hall, and the carrier
- `src/game/events.js`: escape pods and the courier drone
- `src/game/goals.js`: contracts, rank, shards, sky runs, training
- `src/fx`: explosions, powers, shots and particles
- `src/ui`: flight display, menus, icons
- `src/enemies`: monsters, AI, rift spawning and rewards
- `src/world/life.js`: clouds, mist, birds, air traffic, wet street reflections
- `src/world/maps`: what makes each world different: `meridian.js`, `neon.js`, `cinder.js`, `cryon.js` (with `port.js` for ships and cranes), `places.js` (desert and alien places), `village.js` (clay houses and tents), `veil.js` (alien plants and crystals), `train.js` (the monorail)
- `src/world/kit.js`: the building set the maps are made with; `glass.js`: shaped glass towers; `trim.js`: balconies, ledges, fire stairs
- `src/world/clouds.js`, `src/core/deep.js`: clouds, bounce light, speed blur and calm edges
- `src/world/ground.js`, `pavement.js`, `scatter.js`: streets, kerbs, parks, litter; `erode.js`, `crag.js`: mountains shaped by rain and their rock
- `src/fx/flames.js`, `column.js`: fire and smoke columns
- `src/world`: city generator (`world.js`), open land (`wild.js`), terrain, sky, shaders and baked sun shadows
- `src/core/audio.js`: sound layers, echo per world, music that follows the fight
- `src/visits.js`: counts visits with Vercel Web Analytics, only on the live site
- `src/core/voice.js`: plays the recorded lines in `public/assets/vo`. A line without a recording uses a voice installed on the computer, never an online one
- `src/core/input.js`: keys, mouse, controller and key changes
- `public/assets`: scanned materials, skies, rocks, sound clips, world pictures
- `src/core/quality.js`: graphics tiers and automatic resolution; `src/gpu/cards.js`: which card gets which tier
- `src/core/lite.js`, `pace.js`: the renderer for Low, and how it adapts while playing
- `src/core/warm.js`: shows hidden things to the graphics driver while a menu is open, so the first shot or monster does not stop the game
- `src/world/thin.js`, `settle.js`: leave out what is not in the picture; make one mesh out of many (Low)

## WebGPU test version
`Play Riftward (WebGPU test).bat` runs the same game and the same saved progress on the browser's newer graphics system. The normal version stays the default. If the browser has no WebGPU, it opens the normal version instead.
- `src/gpu/glsl.js`: translates the game's shaders from GLSL to WGSL, so both versions share one set of shaders
- `src/gpu/compat.js`: plugs translated shaders into three.js's WebGPU materials
- `src/gpu/quality.js`: WebGPU renderer, fog and screen effects. Clouds to fly through and bounce light are only in the normal version
- `vite.webgpu.config.js`: builds it into `dist/webgpu`. Set `GPU=1` to run any test against it (run `npm run build:webgpu` first; a plain build removes this version).

## Tests
`npm test` builds the game and checks movement, collisions, weapons, monsters, rewards and world loading in headless Chrome. Bosses, soldiers, missions, the tower and finishing moves have their own files: `node tests/more/<name>.mjs`, listed in `tests/more/README.txt`.
`node tests/pace.mjs` checks the choice of quality and how Low adapts, without a browser.
`node tests/live.mjs 5301 prime` plays in real time and reports frame rate (build first). `node tests/audio.mjs` measures every sound; `node tests/profile.mjs 5302 dune low` shows GPU cost per feature.

## Tools
`tools/` holds the scripts that made the suit, monsters, walls, plants, crowd, props and voices. The game does not need them; the finished files are in `public/assets`. Each script says at the top how to run it.
- `hero.py`: builds the hero suit with [Blender](https://www.blender.org) 5 (free, works offline). The armour is described in `blender/suit.py`: change a line there, run `python tools/hero.py`, build the game. `blender/kit.py` makes the plates, `blender/bake.py` turns the fine detail into textures, `blender/make.py` renders previews. `blender/form.py` holds the body under the armour, measured from a real one by `blender/human.py`. `sculpt.py`: basic shapes
- `facade.py`: models the thirteen kinds of wall in `public/assets/wall`: windows, frames, sills and shopfronts, as heights the game reads as depth
- `foes.py`: sculpts the eleven monsters. Bodies are described in `foes/species.py` and `foes/species2.py` as muscles, plates, horns and cracks; the script turns that into a light mesh with bones and bakes the fine relief into pictures. The game puts them on their bones in `src/enemies/flesh.js`
- `moves.py`: packs the recorded body movement
- `mocap.py`: walking, jogging, running and sprinting, taken from recordings of people
- `people.mjs`, `crowd.py`: pack the people and their pictures
- `plants.py`: turns tree and shrub scans with millions of leaves into light plants: every clump of leaves is photographed onto two crossed cards, thick wood stays a real mesh. The game plants them in `src/world/plants.js`
- `props.mjs`, `bark.py`: street furniture and palm bark
- `army.py`, `army_moves.py`: the robot soldiers and how they move; `worm.py`, `kraken.py`: the two giants
- `home/`: the tower, the hall with its baked light, and the carrier; `missions/`: the airliner
- `fire.py`: burns a real fire in Blender and stores it as a loop of pictures; `sheets.py`: smoke and explosions; `cloudnoise.py`: what the clouds are shaped from
- `mats.py`: packs the scanned ground materials
- `light.py`: the small pictures for Low (`public/assets/s`); `suit_light.mjs`: the light suit for Low. Run them again after changing pictures or the suit
- `ship.js`: used by the build. Packs the models, and marks the files so that browsers keep them until they change
- `voices.mjs`, `voices.py`: list the spoken lines and record them on this computer
- `sounds.py`: mixes and packs the sound effects

## NVIDIA laptop or dual-GPU PC
If the title screen says you are on integrated graphics: Windows Settings > System > Display > Graphics > add your browser > High performance, then restart the browser.

## Asset credits
CC0, free for any use, unless a line says otherwise.
- People: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, Copyright (c) 2020 Microsoft. Full text in `public/assets/crowd/LICENSE.txt`
- Walking and running: the motion capture database of Carnegie Mellon University (mocap.cs.cmu.edu, funded by NSF EIA-0196217), in the BVH version by Bruce Hahne
- The body under the hero's armour, and the skull and muscles some monsters are stretched from: [Human Base Meshes](https://www.blender.org/download/demo-files/#assets) by Blender Studio
- Hero movement: [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) by Quaternius
- Movement of the robot soldiers: [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) human animations, CC0
- Voices: recorded with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0 licence. The model itself is not part of the game
- Trees and shrubs: Jacaranda, Tree Small 02, Fir Tree 01, Searsia Burchellii and Quiver Tree 01 from [Poly Haven](https://polyhaven.com/models)
- Materials, skies, street furniture and rock scans: [Poly Haven](https://polyhaven.com); building fronts: [ambientCG](https://ambientcg.com)
- **Sounds with a licence to respect:** missile, explosion, ability and world sounds come from the [Sonniss GDC audio bundles](https://sonniss.com/gdc-bundle-license/). They are free to use inside a game without credit, but may not be passed on as separate sound files or used to train AI. They are packed into one game file for that reason. Keep this repository private while it holds them
- More sounds: [Kenney, Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds); [50 CC0 Sci-Fi SFX](https://opengameart.org/content/50-cc0-sci-fi-sfx); [Space Sound Effects](https://opengameart.org/content/space-sound-effects)
- Music: [Exploration Theme](https://opengameart.org/content/exploration-theme) by CleytonKauffman; "Sector" from the [Dark Sci-Fi Audio Pack](https://opengameart.org/content/dark-sci-fi-audio-pack); [Space Battle](https://opengameart.org/content/space-battle) by megaconde; [Heavy Boss Battle 1](https://opengameart.org/node/183631) by MintoDog. Levelled and compressed for the game
- Explosions, smoke and clouds: Unity Labs VFX image sequences
