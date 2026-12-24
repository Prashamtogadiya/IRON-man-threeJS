// Runs the independent groups three at a time, slowest first.
import { spawn } from 'node:child_process';
const left = ['squads', 'beasts', 'hunt', 'worlds', 'combat', 'extras', 'move', 'powers', 'arms', 'melee', 'story', 'story2', 'modes', 'dune', 'xanthe', 'feel'], codes = [];
const run = (p) => new Promise((done) => { let o = ''; const c = spawn(process.execPath, ['tests/smoke.mjs', p]); c.stdout.on('data', (d) => (o += d)); c.stderr.on('data', (d) => (o += d)); c.on('close', (code) => { console.log(`--- ${p}\n${o}`); done(code); }); });
await Promise.all([0, 1, 2].map(async () => { while (left.length) codes.push(await run(left.shift())); }));
process.exit(codes.some(Boolean) ? 1 : 0);
