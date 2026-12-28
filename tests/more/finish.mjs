// Finishing moves: node tests/more/finish.mjs
import { open } from '../harness.mjs';
const { page, errors, close } = await open(5597, [640, 360]); let bad = 0;
const results = await page.evaluate(async () => {
  const g = window.__game, out = [], ok = (name, pass, info = '') => out.push({ name, pass: !!pass, info: String(info) }), P = g.player, E = g.enemies, M = g.abilities.melee, A = g.abilities.arsenal;
  g.quality.renderer.setAnimationLoop(null); g.menu.hide(); g.state = 'play'; g.input.active = true; g.save.tut = 99;
  const run = (n, f) => { for (let i = 0; i < n; i++) { if (f?.(i) === false) return i; g.step(); P.render(1 / 60, 1, g.camera); E.render(1 / 60, 1); } return n; };
  const put = (x, y, z, mode) => { P.pos.set(x, y, z); P.prev.copy(P.pos); P.vel.set(0, 0, 0); P.mode = mode; P.grounded = mode === 'ground'; P.char.teleport(P.pos); P.dash = null; P.dead = 0; P.invuln = 0; P.st = P.stats(); P.hp = P.st.hp * 0.5; P.facing = P.yaw = 0; };
  const begin = (id, type, y, blade) => { M.reset(); E.clear(); g.shots.clear(); g.director.reset(1e9); put(-86, y ?? 1, 60, y ? 'hover' : 'ground'); run(20); const e = E.add(type, P.pos.x, P.pos.z + 3 + (/brute|goliath/.test(type) ? 2 : 0), P.pos.y); run(70, () => { e.stun = 1; }); e.hp = e.max * 0.1; e.pos.set(P.pos.x, e.pos.y, P.pos.z + 3); A.bladeT = blade ? 20 : 0; const was = M.start; M.start = function (b, x) { return b.act === id ? was.call(M, b, x) : false; }; for (let i = 0; i < 80 && !M.b; i++) { M.lastFin = null; P.target = e; M.tap(false); } M.start = was; return e; };
  for (const [id, type, y, blade] of [['finish', 'trooper'], ['choke', 'trooper'], ['crown', 'harrower'], ['dive', 'trooper'], ['dive', 'raptor', 26], ['dive', 'stinger', 26], ['crown', 'brute'], ['crown', 'goliath'], ['through', 'trooper', 0, 1]]) {
    const e = begin(id, type, y, blade), y0 = P.pos.y; if (type === 'stinger') { ok('small ones need no finishing move', !M.b?.fin); continue; } if (!M.b) { ok(`${id} on ${type}`, false, 'did not start'); continue; } let top = 0, held = 0, nan = 0; const h = P.hp, n = run(300, () => { top = Math.max(top, P.pos.y); held = Math.max(held, e.held ? 1 : 0); if (!Number.isFinite(P.pos.y + e.pos.x + e.pos.y)) nan++; return !!M.b; });
    ok(`${id} ends a ${type}${y ? ' high in the air' : ''}`, e.dead && !e.held && !M.held && !M.b && !nan && n < 290 && P.hp >= h, `${(n / 60).toFixed(1)} s, top +${(top - y0).toFixed(1)} m, ends at +${(P.pos.y - y0).toFixed(1)} m`); if (id === 'dive') ok('it goes up, and comes down to the ground', top > y0 + 4 && P.pos.y < g.physics.height(P.pos.x, P.pos.z) + 3); run(30);
  }
  { const n = {}; for (let i = 0; i < 40; i++) { const e = begin('none', 'trooper'); M.lastFin = window.lf ?? null; const was = M.start; M.start = (b) => { n[b.act] = (n[b.act] ?? 0) + 1; window.lf = b; return false; }; P.target = e; M.tap(false); M.start = was; if (i > 6 && Object.keys(n).length > 2) break; } ok('they take turns', Object.keys(n).length > 2, JSON.stringify(n)); }
  { const e = begin('dive', 'trooper'); run(40); const up = !!M.held; P.damage(1e9, e.pos); P.hp = 0; P.dead = P.dead || 1e-3; run(30); ok('the hero falls in the middle: it is let go', up && !e.held && !M.b, `${up} ${e.held}`); P.dead = 0; }
  { const e = begin('dive', 'trooper'); run(40); g.load('dune'); g.state = 'play'; g.menu.hide(); run(60); ok('the world changes in the middle', !M.held && !M.b && E.list.length === 0); }
  return out;
});
for (const r of results) { if (!r.pass) bad++; console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.name}${r.info ? '  (' + r.info + ')' : ''}`); }
if (errors.length) { bad++; console.log('FAIL page errors\n' + [...new Set(errors)].slice(0, 5).join('\n').slice(0, 3000)); }
await close(); process.exit(bad ? 1 : 0);
