import * as THREE from 'three';
import { pack } from '../packs.js';
import { lerp, smooth } from '../../core/util.js';
import { Ship, course } from './ship.js';
import { shipRig, partRig } from './model.js';
// Vael's dreadnought: a warship the length of three football fields. Break its shield, fly in, destroy the reactor, get out.
const v = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3();
const part = (id, name, hp, dmg, r, o = {}) => pack({ id, stats: { name, hp, dmg, reward: 0, speed: 0 }, meta: { make: () => partRig(r), r, fly: 1, boom: 6, fixed: 1, wake: 0.3, hurt: (e, n, at) => e.ship.hurt(e, n, at), die: (e) => { e.ship.lost(e); return true; }, ...o }, mind() {} });
part('dn_gun', 'Gun turret', 420, 330, 3); part('dn_flak', 'Flak battery', 260, 300, 2.3); part('dn_pod', 'Missile rack', 340, 420, 2.7); part('dn_emit', 'Shield emitter', 640, 0, 3.4); part('dn_lance', 'Main gun', 1500, 700, 5.5); part('dn_vent', 'Heat vent', 9e5, 0, 3.6); part('dn_core', 'Reactor core', 2900, 0, 5); part('dn_sentry', 'Sentry gun', 130, 120, 1.3);

pack({
  id: 'dreadnought', stats: { name: 'Dreadnought', hp: 5000, dmg: 400, reward: 5200, speed: 6 },
  meta: {
    make: shipRig, r: 3, fly: 1, boss: 1, boom: 16, fixed: 1, hide: 1, wake: 72, drop: 160,
    /** The rift opens at the start of the ship's course, square to the way it will fly. */
    open(D) { const C = (D.course = course(D.g)); D.pos.set(C.qx, C.y, C.qz); D.face = Math.atan2(C.hx, C.hz); for (const t of ['dreadnought', 'dart', 'dart', 'dart']) D.g.enemies.rigs.warm(t, 1); },
    begin(e, E) { for (const o of E.list) if (o !== e && o.type === 'dreadnought') o.dead = 1e9; const D = E.g.director; e.hide = true; e.grow = 1; e.max = 1e9; const C = D.course ?? course(E.g); D.course = null; e.ship = new Ship(e, E, C); },
    hurt: () => 0, die: () => true, end(e) { e.ship?.drop(); e.ship = null; },
    /** Two shots: the bow breaks out of the rift, then it passes over the hero. */
    film(e, L) {
      const S = e.ship, P = L.g.player, C = S.C, F = L.g.physics, side = Math.sign((P.pos.x - C.qx) * C.hz - (P.pos.z - C.qz) * C.hx) || 1; L.start({ e, d: 7.4, cam(c, t) {
        if (t < 4) { const k = smooth(t / 4); c.fov = lerp(44, 52, k); c.position.set(C.qx + C.hx * lerp(168, 205, k) + C.hz * side * 74, C.y - lerp(64, 46, k), C.qz + C.hz * lerp(168, 205, k) - C.hx * side * 74); v.set(C.qx + C.hx * lerp(8, 66, k), C.y + 4, C.qz + C.hz * lerp(8, 66, k)); }
        else { const k = (t - 4) / 3.4; v.copy(S.pp); w.copy(P.rpos).sub(v).setY(0).normalize(); c.fov = 58; c.position.copy(P.rpos).addScaledVector(w, 5.5); c.position.x += w.z * 2.4; c.position.z -= w.x * 2.4; c.position.y += 0.3 - k * 0.3; u.copy(c.position).sub(P.rpos); const l = u.length(), r = F.castBall(P.rpos, u.multiplyScalar(1 / l), l); c.position.copy(P.rpos).addScaledVector(u, r); v.y = lerp(v.y - 6, v.y, k); }
        c.position.y = Math.max(c.position.y, F.height(c.position.x, c.position.z) + 0.6); c.up.set(0, 1, 0); c.lookAt(v); const q = P.shake ** 2 * 0.02 * L.g.save.opt.shake, s = performance.now() * 0.001; c.rotateX(Math.sin(s * 57) * q); c.rotateY(Math.sin(s * 49) * q);
      }, rate: () => 1 });
    },
  },
  mind(e, dt, P) { e.ship.step(dt, P); },
  squads: { dreadnought: ['Dreadnought Cinderwake', 'Boss. Break its shield emitters, fly in and destroy the reactor. Then get out', [['dreadnought', 1]], 420, 62] },
  worlds: { prime: { boss: ['dreadnought'] }, neon: { boss: ['dreadnought'] }, cinder: { boss: ['dreadnought'] } },
});

