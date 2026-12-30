// Drone ennemi : vol, visée annoncée, tir, parades. node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostGame } from '../js/host.js';
import { ZOMBIE } from '../js/config.js';
import { aimError } from '../js/controls.js';
import { LEVELS, BY_ID, cleanValue } from '../js/settings.js';
import { buildArena, encodeArena, rectPoly, walkable, wallBetween } from '../js/arena.js';

const D = ZOMBIE.kinds.drone;
function game({ rules = null, obs = null, wave = 5 } = {}) {
  const evs = [], g = new HostGame((m) => { if (m.t === 'ev') evs.push(m); });
  g.destroy(); g.join('a', 'A', [255, 0, 0], true);
  if (obs) g.handle('a', { t: 'arena', arena: encodeArena(buildArena({ kind: 'indoor', poly: rectPoly(24, 24), obstacles: obs, spot: { x: 0, y: -8 }, quality: 80, source: 'test' })) });
  g.setSettings({ mode: 'zombie', hide: 0, duration: 600, hp: 100, diff: 'normal', rules });
  g.start(null); g.destroy(); g.s.phase = 'playing'; g.s.wave = wave; g.nextWave = Infinity;
  const me = g.local('a');
  const drone = (x, y) => { const z = { id: ++g.zid, kind: 'drone', x: me.x + x, y: me.y + y, vx: 0, vy: 0, hp: 40, max: 40, state: 'walk', target: null, lastAtk: 0, dead: false, deadAt: 0, born: 0 }; g.s.zombies.push(z); return z; };
  // Avance le temps sans attendre : Date.now est remplacé pendant le pas.
  const real = Date.now, run = (s, each) => { let t = g.clock || real(); try { for (let i = 0; i < s * 4; i++) { t += 250; Date.now = () => t; g.zTick(); each?.(); } } finally { Date.now = real; g.clock = t; } };
  return { g, evs, me, drone, run };
}

test('le drone s\'approche, garde ses distances, annonce son tir puis blesse', () => {
  const { g, evs, me, drone, run } = game(), z = drone(0, 24);
  run(25);
  const d = Math.hypot(z.x - me.x, z.y - me.y); assert.ok(d > 3.5 && d < D.range, `distance ${d}`);
  const seq = evs.filter((e) => e.e === 'dcharge' || e.e === 'dshot').map((e) => e.e);
  assert.ok(seq.length >= 4); seq.forEach((e, i) => assert.equal(e, i % 2 ? 'dshot' : 'dcharge', 'jamais de tir sans annonce'));
  const p = g.s.players.a; assert.ok(p.hp + p.shield < 150, 'le joueur est blessé'); assert.ok(p.alive);
});

test('le toucher pendant la visée annule le tir', () => {
  const { g, evs, drone, run } = game(), z = drone(0, 6);
  let shots = 0; run(12, () => { if (z.fireAt) { g.handle('a', { t: 'zhit', zid: z.id, dmg: 1, weapon: 'pistol' }); shots++; } });
  assert.ok(shots > 1); assert.equal(evs.filter((e) => e.e === 'dshot').length, 0); assert.ok(evs.some((e) => e.e === 'dstop'));
});

test('sur une carte : contourne les murs, ne tire pas à travers, ne sort jamais du sol libre', () => {
  const { g, evs, me, drone, run } = game({ obs: [{ x: 0, y: 0, w: 14, d: 1.2, h: 3, r: 0 }] }), z = drone(0, 16);
  let through = 0, out = 0, n = 0;
  run(40, () => { for (; n < evs.length; n++) if (evs[n].e === 'dshot' && wallBetween(g.arena, z, me) !== null) through++; if (!walkable(g.arena, z.x, z.y)) out++; });
  assert.equal(through, 0); assert.equal(out, 0); assert.ok(evs.some((e) => e.e === 'dshot'), 'il a fini par trouver le joueur');
});

test('apparition : pas avant la vague prévue, jamais plus de 3, réglable jusqu\'à zéro', () => {
  const count = (o) => { const { g } = game(o); for (let i = 0; i < 300; i++) g.spawnZombie(Date.now()); return g.s.zombies.filter((z) => z.kind === 'drone').length; };
  assert.equal(count({ wave: ZOMBIE.droneWave - 1 }), 0); assert.equal(count({ wave: 6 }), ZOMBIE.droneMax); assert.equal(count({ wave: 6, rules: { drone: 0 } }), 0);
});

test('« seule la tête compte » : le drone reste vulnérable ; règle « zombies sans dégâts » respectée', () => {
  const { g, drone } = game({ rules: { headOnly: true } }), z = drone(0, 6);
  g.handle('a', { t: 'zhit', zid: z.id, dmg: 10, head: false, weapon: 'pistol' }); assert.equal(z.hp, 30);
  const q = game({ rules: { zdmg: 0 } }); q.drone(0, 6); q.run(12);
  assert.ok(q.evs.some((e) => e.e === 'dshot')); assert.equal(q.g.s.players.a.hp, 100); assert.equal(q.g.s.players.a.shield, 50);
});

test('pause : la visée du drone est décalée comme le reste', () => {
  const { g, drone } = game(), z = drone(0, 6); z.fireAt = 1000; z.next = 2000; g.pausedAt = Date.now() - 5000; g.resume(); g.destroy();
  assert.ok(Math.abs(z.fireAt - 6000) < 100 && Math.abs(z.next - 7000) < 100);
});

test('aide à la visée : vise la hauteur du drone', () => {
  const e = aimError({ x: 0, y: 6, scale: 1, h: 1.95 }, { x: 0, y: 0 }, 0, 0); assert.ok(e.pitch > 3 && e.pitch < 7, `${e.pitch}`);
});

test('niveaux d\'image : valeurs valides, et ombres réelles seulement en Haut et Ultra', () => {
  for (const L of Object.values(LEVELS)) for (const [k, v] of Object.entries(L.set)) assert.equal(cleanValue(BY_ID[k], v), v, k);
  assert.deepEqual(Object.values(LEVELS).map((L) => L.set.softShadow), [false, false, true, true]);
  for (const k of Object.keys(LEVELS.mid.set)) assert.equal(LEVELS.mid.set[k], BY_ID[k].def, `« Moyen » = réglages d'origine (${k})`);
});
