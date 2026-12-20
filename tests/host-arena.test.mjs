// Simulation de l'hôte sur la carte du lieu : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostGame } from '../js/host.js';
import { buildArena, encodeArena, decodeArena, rectPoly, walkable, clearPath } from '../js/arena.js';

const room = () => encodeArena(buildArena({ kind: 'indoor', poly: rectPoly(8, 5), obstacles: [{ x: 0, y: -0.5, w: 0.8, d: 3.5, h: 1.6, r: 0 }], spot: { x: -3, y: 0 }, quality: 80, source: 'test' }));

function game() {
  const out = [];
  const g = new HostGame((m) => out.push(m));
  g.join('host', 'Hote', [200, 0, 0], true);
  g.join('b', 'Ami', [0, 0, 200]);
  g.setSettings({ mode: 'zombie', hide: 0, duration: 120 });
  return { g, out };
}

test('seul l\'hôte envoie la carte, et seulement dans le salon', () => {
  const { g } = game();
  g.handle('b', { t: 'arena', arena: room() });
  assert.equal(g.s.arena, null, 'un invité ne peut pas imposer une carte');
  g.handle('host', { t: 'arena', arena: { v: 1, p: ['bad'] } });
  assert.equal(g.s.arena, null, 'carte invalide refusée');
  g.handle('host', { t: 'arena', arena: room() });
  assert.ok(g.s.arena && g.s.arenaV === 1);
  assert.ok(decodeArena(g.s.arena), 'l\'état contient une carte décodable par les invités');
  assert.ok(JSON.stringify(g.s).length < 4000, 'état léger');
  g.start(null);
  g.handle('host', { t: 'arena', arena: null });
  assert.ok(g.s.arena, 'pas de changement en cours de partie');
  g.destroy();
});

test('lieu fermé : positions, apparition dans la zone, zombies qui contournent l\'obstacle', async () => {
  const { g } = game();
  g.handle('host', { t: 'arena', arena: room() });
  g.handle('b', { t: 'spot', x: -3, y: 1 });
  assert.ok(g.start(null));
  const a = g.arena;
  assert.deepEqual(g.local('host'), { x: -3, y: 0 });
  assert.ok(Math.hypot(g.local('b').x + 3, g.local('b').y - 1) < 0.3);
  g.s.phase = 'playing';
  for (let i = 0; i < 5; i++) g.spawnZombie(Date.now());
  for (const z of g.s.zombies) assert.ok(walkable(a, z.x, z.y), 'apparition sur une case libre');
  // Un zombie de l'autre côté de l'obstacle : il doit faire le tour sans le traverser.
  g.s.zombies = [{ id: 999, kind: 'runner', x: 3, y: -0.5, vx: 0, vy: 0, hp: 50, max: 50, state: 'walk', target: null, lastAtk: 0, dead: false, deadAt: 0, born: Date.now() }];
  g.waveLeft = 0; g.nextWave = Infinity;
  const z = g.s.zombies[0];
  let prev = { x: z.x, y: z.y }, crossed = false, reached = false;
  for (let t = 0; t < 120; t++) {
    g.zTick();
    if (!clearPath(a, prev, z) && !walkable(a, z.x, z.y)) crossed = true;
    prev = { x: z.x, y: z.y };
    if (z.state === 'attack') { reached = true; break; }
  }
  assert.ok(!crossed, 'ne traverse pas l\'obstacle');
  assert.ok(reached, `atteint un joueur (pos ${z.x.toFixed(2)}, ${z.y.toFixed(2)})`);
  assert.ok(!JSON.stringify(g.s.zombies).includes('path'), 'le chemin reste côté hôte');
  g.destroy();
});

test('sans carte : comportement d\'avant inchangé', () => {
  const { g } = game();
  assert.ok(g.start({ lat: 33.58, lon: -7.62 }));
  g.s.phase = 'playing';
  g.spawnZombie(Date.now());
  const z = g.s.zombies[0];
  const d = Math.hypot(z.x, z.y);
  assert.ok(d >= 13 && d <= 31, `distance ${d}`);
  g.destroy();
});
