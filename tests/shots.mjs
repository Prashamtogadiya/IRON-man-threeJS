// Screenshots for eyeballing. usage: node tests/shots.mjs <outDir> <port> <quality> scene...
import { open } from './harness.mjs';
const [dir, port, quality, ...scenes] = process.argv.slice(2);
const { page, errors, close } = await open(+port);
await page.evaluate(async (q) => { const g = window.__game; g.quality.renderer.setAnimationLoop(null); g.save.opt.quality = q; await g.setQuality(); g.quality.scale = 1; g.quality.resize(); window.S = {
  go(world) { if (g.world.id !== world) g.load(world); g.director.reset(1e9); g.menu.hide(); g.state = 'play'; g.hud.root.hidden = false; g.input.active = true; },
  put(x, y, z, yaw, pitch, mode) { const P = g.player; P.pos.set(x, y, z); P.prev.copy(P.pos); P.vel.set(0, 0, 0); P.mode = mode; P.grounded = mode === 'ground'; P.yaw = yaw; P.pitch = pitch; P.facing = yaw + Math.PI; P.char.teleport(P.pos); },
  run(n, f) { for (let i = 0; i < n; i++) { f?.(i); g.step(); if (i >= n - 3) g.draw(1 / 60, 1); else { g.player.render(1 / 60, 1, g.camera); g.enemies.render(1 / 60, 1); g.fx.render(1 / 60, g.player, g.physics, g.camera, 720); } } }, K: g.input.keys, g, P: g.player,
  aim(e) { const d = e.center.clone().sub(g.camera.position).normalize(); g.player.yaw = Math.atan2(-d.x, -d.z); g.player.pitch = Math.asin(d.y); } }; }, quality);
const CARD = { prime: [86, 46, 330, 0.12, -0.06], neon: [86, 34, 300, 0.05, -0.04], cinder: [0, 30, 150, 0.25, 0.02], cryon: [120, 44, 330, 0.3, -0.05], dune: [215, 34, 235, 0.95, -0.03], xanthe: [120, 34, 230, 0.6, 0.06] };
const SC = {
  dune: () => { S.go('dune'); const h = S.g.physics.height; S.put(60, h(60, 90) + 0.97, 90, 2.3, 0.02, 'ground'); S.run(50); },
  dune2: () => { S.go('dune'); const b = S.g.world.buildings[0]; S.put(b.x + 70, 40, b.z + 110, 0.55, -0.12, 'hover'); S.run(50); },
  dune3: () => { S.go('dune'); S.put(200, 95, 260, 0.9, -0.2, 'hover'); S.run(50); },
  isle: () => { S.go('xanthe'); const h = S.g.physics.height; S.put(70, h(70, 100) + 0.97, 100, 0.6, 0.12, 'ground'); S.run(50); },
  isle2: () => { S.go('xanthe'); S.put(120, 70, 260, 0.6, -0.02, 'hover'); S.run(50); },
  isle3: () => { S.go('xanthe'); const h = S.g.physics.height; S.put(-150, h(-150, 60) + 0.97, 60, 0.6, 0.02, 'ground'); const f = S.P.forward(S.P.pos.clone()); const e = S.g.enemies.add('brute', -150 + f.x * 22, 60 + f.z * 22); e.grow = 1; e.cd = 9; S.K.add('M2'); S.run(30, () => S.aim(e)); S.K.clear(); },
  blast: () => { S.go('dune'); const h = S.g.physics.height; S.put(0, h(0, 60) + 0.97, 60, 0, 0.02, 'ground'); S.run(20); S.g.fx.explode(S.P.pos.clone().set(3, h(3, 40) + 1.5, 40), 6); S.g.fx.explode(S.P.pos.clone().set(-8, h(-8, 34) + 3, 34), 5); S.run(9); },
  title: () => { S.g.frame(performance.now() + 20); S.g.frame(performance.now() + 60); },
  idle: () => { S.go('prime'); S.put(3, 0.97, 40, 0.2, -0.05, 'ground'); S.run(50); },
  front: () => { S.go('prime'); S.put(3, 0.97, 40, 0.2, 0, 'ground'); S.run(30); const c = S.g.camera, p = S.P.pos; c.fov = 40; c.updateProjectionMatrix(); c.position.set(p.x - 1.5, p.y + 0.6, p.z + 0); c.position.set(p.x + Math.sin(S.P.facing + 0.5) * 3.1, p.y + 0.35, p.z + Math.cos(S.P.facing + 0.5) * 3.1); c.lookAt(p.x, p.y + 0.05, p.z); c.updateMatrixWorld(); S.g.hud.root.hidden = true; S.g.quality.render(0.016); },
  hero: () => { S.go('prime'); S.put(3, 0.97, 40, 0.2, 0, 'ground'); S.run(30); const c = S.g.camera, p = S.P.pos, a = S.P.facing + 0.5; c.fov = 24; c.updateProjectionMatrix(); c.position.set(p.x + Math.sin(a) * 3.2, p.y + 0.75, p.z + Math.cos(a) * 3.2); c.lookAt(p.x, p.y + 0.42, p.z); c.updateMatrixWorld(); S.g.hud.root.hidden = true; S.g.quality.render(0.016); },
  heroback: () => { S.go('prime'); S.put(3, 0.97, 40, 0.2, 0, 'ground'); S.run(30); const c = S.g.camera, p = S.P.pos, a = S.P.facing + 2.7; c.fov = 24; c.updateProjectionMatrix(); c.position.set(p.x + Math.sin(a) * 3.6, p.y + 0.75, p.z + Math.cos(a) * 3.6); c.lookAt(p.x, p.y + 0.3, p.z); c.updateMatrixWorld(); S.g.hud.root.hidden = true; S.g.quality.render(0.016); },
  wet: () => { S.go('neon'); S.put(86, 0.97, 330, 0.0, 0.06, 'ground'); S.run(40); },
  sky: () => { S.go('neon'); S.put(86, 58, 330, 0.12, 0.0, 'hover'); S.run(60); },
  clouds: () => { S.go('prime'); S.put(200, 250, 430, 0.5, -0.06, 'hover'); S.run(40); },
  wraith: () => { S.go('neon'); S.put(86, 4, 260, 0, 0.1, 'hover'); const e = S.g.enemies.add('wraith', 88, 244); e.pos.y = 7; e.grow = 1; e.cd2 = 99; S.run(40, () => { e.cd = 0; S.aim(e); }); },
  arc: () => { S.go('cryon'); S.put(86, 0.97, 230, 0, 0, 'ground'); for (let i = 0; i < 5; i++) S.g.enemies.add('skitter', 78 + i * 4, 216 - (i % 2) * 6).grow = 1; S.run(4); S.g.abilities.power_('arc'); S.run(3); },
  well: () => { S.go('dune'); const h = S.g.physics.height; S.g.save.powers.push('sing'); S.put(0, h(0, 60) + 0.97, 60, 0, 0.05, 'ground'); for (let i = 0; i < 4; i++) S.g.enemies.add('skitter', -8 + i * 5, 36).grow = 1; S.run(5); S.g.abilities.power_('sing'); S.run(70); },
  lance: () => { S.go('cinder'); S.g.save.powers.push('orbit'); S.put(0, 0.97, 110, 0, 0.12, 'ground'); const e = S.g.enemies.add('titan', 0, 60); e.grow = 1; S.run(6, () => S.aim(e)); S.g.abilities.power_('orbit'); S.run(95, () => S.aim(e)); },
  aegis: () => { S.go('xanthe'); const h = S.g.physics.height; S.put(70, h(70, 100) + 0.97, 100, 0.6, 0.05, 'ground'); S.g.save.powers.push('drones'); S.run(30); S.g.abilities.power_('drones'); S.g.input.pressed.add('KeyT'); S.run(30); },
  pause: () => { S.g.state = 'play'; S.g.menuPage('pause'); }, contracts: () => { S.g.menuPage('contracts'); }, settings: () => { S.g.menuPage('settings'); }, controls: () => { S.g.menuPage('controls'); }, powers: () => { S.g.save.credits = 2600; S.g.state = 'play'; S.g.menu.tab = 'powers'; S.g.menuPage('shop'); S.g.player.camera(9, S.g.camera, S.P.pos, 0); for (let i = 0; i < 40; i++) S.g.frame(performance.now() + 100 + i * 50); },
  zoo1: () => { S.go('prime'); S.put(0, 0.97, 46, 0, 0.12, 'ground'); ['gorehorn', 'siege', 'harrower'].forEach((t, i) => { const e = S.g.enemies.add(t, -9 + i * 9, 26); e.grow = 1; e.yaw = 0.5 - i * 0.4; e.cd = e.cd2 = 99; e.speed = 0; }); S.P.st.hp = 1e6; S.run(3); },
  zoo2: () => { S.go('cryon'); S.put(86, 4, 260, 0, 0.12, 'hover'); ['stinger', 'warden', 'stinger'].forEach((t, i) => { const e = S.g.enemies.add(t, 80 + i * 5, 251, 7); e.pos.set(82 + i * 4.5, 6, 249 + (i === 1 ? -3 : 0)); e.vel.set(0, 0, 0); e.grow = 1; e.yaw = 0.3; e.cd = 99; e.speed = 0; }); S.run(2); },
  levi: () => { S.go('neon'); S.put(86, 45, 400, 0, 0.05, 'boost'); const e = S.g.enemies.add('leviathan', 120, 330, 60); e.grow = 1; e.cd = e.cd2 = e.cd3 = 99; S.run(150, () => { S.P.pos.set(86, 45, 400); S.aim(e); S.P.vel.set(0, 0, 0); }); },
  levi2: () => { S.go('xanthe'); S.put(86, 60, 300, 0, 0.1, 'hover'); const e = S.g.enemies.add('leviathan', 60, 200, 60); e.grow = 1; e.cd = e.cd3 = 99; e.cd2 = 0; S.run(150, () => { S.P.hp = 9e9; S.P.pos.set(86, 60, 300); S.P.vel.set(0, 0, 0); S.aim(e); }); },
  chase: () => { S.go('prime'); S.put(86, 40, 400, 0, 0, 'boost'); S.P.vel.set(0, 0, -60); S.g.input.keys.add('KeyW'); S.g.input.keys.add('ShiftLeft'); const V = S.P.pos.clone(); for (let i = 0; i < 5; i++) S.g.shots.hunter(V.clone().set(80 + i * 4, 44 + (i % 3) * 4, 432 + i * 6), V.clone().set(0, 0, -50), 1, { rise: 0.1 }); S.run(45); S.g.input.keys.add('KeyZ'); S.run(12); S.g.input.keys.clear(); },
  lane: () => { S.go('dune'); const h = S.g.physics.height; S.put(0, h(0, 80) + 0.97, 80, 0, 0.0, 'ground'); const e = S.g.enemies.add('gorehorn', 6, 48); e.grow = 1; e.cd = 0; S.run(48, () => S.aim(e)); },
  hook: () => { S.go('cinder'); S.put(0, 9, 100, 0, 0, 'hover'); const e = S.g.enemies.add('harrower', 4, 76); e.grow = 1; S.run(5); S.g.enemies.latch(e); S.run(14, () => S.aim(e)); },
  guide: () => { S.g.menuPage('guide'); },
  run: () => { S.go('prime'); S.put(43 + 43, 0.97, 200, 0, 0, 'ground'); S.K.add('KeyW'); S.K.add('ShiftLeft'); S.run(65); S.K.clear(); },
  boost: () => { S.go('prime'); S.put(86, 60, 330, 0.1, -0.05, 'hover'); S.K.add('KeyW'); S.K.add('ShiftLeft'); S.run(90, (i) => { if (i > 60) S.P.yaw += 0.012; }); S.K.clear(); },
  aerial: () => { S.go('prime'); S.put(330, 190, 420, 0.65, -0.32, 'hover'); S.run(40); },
  brute: () => { S.go('prime'); S.put(0, 0.97, 60, 0, 0, 'ground'); const e = S.g.enemies.add('brute', 2, 34); e.grow = 1; S.K.add('M2'); S.run(30, () => S.aim(e)); S.K.clear(); },
  foe: () => { S.go('prime'); S.put(86, 0.97, 215, 0, 0.16, 'ground'); const e = S.g.enemies.add('brute', 87, 199); e.grow = 1; e.cd = 9; S.run(24, () => S.aim(e)); },
  back: () => { S.go('prime'); S.put(86, 40, 330, 0.3, -0.1, 'hover'); S.run(30); S.g.camera.position.lerp(S.P.pos, 0.55); S.g.camera.updateMatrixWorld(); S.g.hud.root.hidden = true; S.g.quality.render(0.016); },
  street: () => { S.go('neon'); S.put(86, 0.97, 260, 0, 0.03, 'ground'); S.run(40); },
  swarm: () => { S.go('cryon'); S.put(86, 0.97, 230, 0, 0, 'ground'); for (let i = 0; i < 5; i++) S.g.enemies.add('skitter', 81 + i * 2.6, 222 - (i % 2) * 3).grow = 1; S.run(4); },
  neon: () => { S.go('neon'); S.put(86, 34, 300, 0.05, -0.08, 'hover'); S.run(40); },
  drake: () => { S.go('neon'); S.put(0, 25, 90, 0, 0.1, 'hover'); const e = S.g.enemies.add('drake', 6, 62, 32); e.grow = 1; S.K.add('M0'); S.run(26, () => S.aim(e)); S.K.clear(); },
  cinder: () => { S.go('cinder'); S.put(0, 0.97, 110, 0, 0.1, 'ground'); const e = S.g.enemies.add('titan', 0, 55); e.grow = 1; S.run(50, () => S.aim(e)); },
  cryon: () => { S.go('cryon'); S.put(86, 0.97, 150, 0.3, 0.05, 'ground'); for (let i = 0; i < 5; i++) S.g.enemies.add('skitter', 80 + i * 3, 130 - i).grow = 1; S.run(20); },
  shop: () => { S.g.save.credits = 5400; S.g.save.up.pulse = 3; S.g.menuPage('shop'); }, verse: () => { S.g.menuPage('verse'); },
};
for (const s of scenes) { const cd = s.startsWith('card-') && s.slice(5); if (cd) SC[s] = Function(`S.go('${cd}'); const c = ${JSON.stringify(CARD[cd])}; S.put(c[0], S.g.physics.height(c[0], c[2]) + c[1], c[2], c[3], c[4], 'hover'); S.run(40); S.g.hud.root.hidden = true;`); try { await page.evaluate(SC[s]); } catch (e) { console.log(s, process.env.GPU ? e.stack : e.message); } await page.screenshot({ path: `${dir}/${s}.jpg`, type: 'jpeg', quality: 80 }); }
console.log(await page.evaluate(() => S.g.quality.gpu)); if (errors.length) console.log([...new Set(errors)].join('\n').slice(0, 3000)); await close(); process.exit(0);
