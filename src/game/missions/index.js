/**
 * Everything that can happen between rifts, one class per file.
 *
 * class X {
 *   constructor(events) {}      events.g is the game, events.group a scene group that stays in every world
 *   id = 'x'; worlds = null;    null: everywhere, or a list of world ids
 *   weight = 1;                 how often it is picked
 *   start() -> bool             false: no room for it here, something else is picked
 *   step(dt)                    60 Hz. Finish with events.end(won, credits, text)
 *   render(dt, t) {}            every picture
 *   get marker()                { p: Vector3, name } for the HUD, or null
 *   get all() -> Vector3[]      points for the radar
 *   clear()                     take everything away; also called when the world changes
 *   mood = 'tense'              music: calm, tense, fight, boss
 * }
 *
 * Most of them build on Mission in kit.js, which also keeps medals, pay and the lines on the HUD. title and about: for lists.
 */
import { FallingJet } from './jet.js';
import { Warhead } from './warhead.js';
import { HighFire } from './highfire.js';
import { StarFall } from './starfall.js';
import { RunawayTrain } from './train.js';
import { SkyRace, Smuggler, Dogfight } from './air.js';
export const MISSIONS = [FallingJet, Warhead, HighFire, StarFall, RunawayTrain, SkyRace, Smuggler, Dogfight];
