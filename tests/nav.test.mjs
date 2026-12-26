// Foule Recast (js/nav.js) : node --test tests/
import './recast-loader.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostGame } from '../js/host.js';
import { buildArena, encodeArena, rectPoly, walkable, randomWalkable, findPath } from '../js/arena.js';
import { mapArena, MEDINA } from '../js/maps.js';
import { createCrowdNav, gridTriangles } from '../js/nav.js';

const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const zombie = (id, p, kind = 'walker') => ({ id, kind, x: p.x, y: p.y, vx: 0, vy: 0, state: 'walk' });
const walk = (nav, zs, goal, sec, each = () => {}) => { for (let t = 0; t < sec; t += 0.25) { for (const z of zs) nav.want(z, goal, 1.35); nav.step(zs, 0.25); each(); } };

test('grille → triangles : même surface que les cases libres, tournés vers le haut', () => {
  const a = mapArena('medina'), { pos, idx } = gridTriangles(a);
  let area = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => [pos[idx[i + k] * 3], pos[idx[i + k] * 3 + 2]]);
    const n = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    assert.ok(n > 0, 'normale vers le haut'); area += n / 2;
  }
  assert.ok(Math.abs(area - a.area) / a.area < 0.08);
});

test('30 zombies contournent un bâtiment sans le traverser ni se superposer', async () => {
  const a = buildArena({ kind: 'outdoor', poly: rectPoly(60, 60), obstacles: [{ x: 0, y: 0, w: 24, d: 8, h: 4, r: 0.2 }], spot: { x: 0, y: -22 } });
  const nav = await createCrowdNav(a), zs = Array.from({ length: 30 }, (_, i) => zombie(i, { x: -14.5 + (i % 10) * 3, y: 14 + Math.floor(i / 10) * 3 }));
  walk(nav, zs, { x: 0, y: -22 }, 70, () => {
    for (const z of zs) assert.ok(walkable(a, z.x, z.y), 'hors du bâtiment');
  });
  for (const z of zs) assert.ok(Math.hypot(z.x, z.y + 22) < 6, `arrivé (${z.x.toFixed(1)}, ${z.y.toFixed(1)})`);
  for (const z of zs) for (const q of zs) if (z !== q) assert.ok(Math.hypot(z.x - q.x, z.y - q.y) > 0.3, 'pas superposés');
  nav.destroy();
});

test('cartes au hasard, dehors et dedans : Recast rejoint tout ce que A* rejoint', async () => {
  const rng = seeded(11); let tried = 0;
  for (let k = 0; k < 24; k++) {
    const indoor = k % 2 === 0, S = indoor ? 10 : 30;
    const obstacles = Array.from({ length: 6 }, () => ({ x: (rng() - 0.5) * S, y: (rng() - 0.5) * S, w: 0.5 + rng() * S / 4, d: 0.5 + rng() * S / 4, h: 2, r: rng() * 3 }));
    const a = buildArena({ kind: indoor ? 'indoor' : 'outdoor', poly: rectPoly(S, S), obstacles });
    const nav = await createCrowdNav(a), goal = randomWalkable(a, rng), from = randomWalkable(a, rng);
    if (findPath(a, from, goal).length) {
      tried++;
      const z = zombie('b', from, k % 3 ? 'walker' : 'boss');
      walk(nav, [z], goal, 60, () => assert.ok(walkable(a, z.x, z.y), `carte ${k} : dans la zone`));
      assert.ok(Math.hypot(z.x - goal.x, z.y - goal.y) < 1, `carte ${k} : arrivé`);
    }
    nav.destroy();
  }
  assert.ok(tried >= 15, `${tried} cartes utiles`);
});

test('partie : les zombies de l\'hôte arrivent, meurent, et l\'hôte revient à A* sans foule', async () => {
  const g = new HostGame(() => {}); clearInterval(g.timer); clearInterval(g.ztimer);
  g.join('host', 'R', [200, 0, 0], true);
  g.handle('host', { t: 'arena', arena: encodeArena(mapArena('medina')) });
  g.handle('host', { t: 'remote', on: true });
  g.setSettings({ mode: 'zombie', hide: 0, duration: 600 }); g.start(null); g.s.phase = 'playing';
  g.s.wave = 1; g.waveLeft = 0; g.nextWave = Infinity; g.damage = () => {};
  g.setCrowd(await createCrowdNav(g.arena));
  const real = Date.now; let now = real(); Date.now = () => now;
  const run = (sec) => { for (let t = 0; t < sec; t += 0.25) { now += 250; g.zTick(); } };
  const add = (id) => { const p = { x: 0, y: MEDINA.spot.y + 10 }; g.s.zombies.push({ ...zombie(id, p), hp: 40, max: 40, lastAtk: 0, born: now }); };
  try {
    add('a'); run(20);
    assert.equal(g.s.zombies[0].state, 'attack', 'arrivé avec Recast');
    Object.assign(g.s.zombies[0], { dead: true, deadAt: now, state: 'dead' }); add('b'); run(5);
    assert.deepEqual(g.s.zombies.map((z) => z.id), ['b'], 'le mort est retiré');
    g.setCrowd(null); run(20);
    assert.equal(g.s.zombies[0].state, 'attack', 'arrivé avec A*');
  } finally { Date.now = real; g.destroy(); }
});

test('médina : 12 zombies lents rejoignent le joueur, aucun ne se fige contre un mur', async () => {
  const jam = async (agent) => {
    const a = mapArena('medina'), rng = seeded(5); let far = 0;
    for (let k = 0; k < 15; k++) {
      const nav = await createCrowdNav(a, { agent }), me = randomWalkable(a, rng), zs = [];
      while (zs.length < 12) {
        const p = randomWalkable(a, rng);
        if (Math.hypot(p.x - me.x, p.y - me.y) > 12 && zs.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 0.8)) zs.push(zombie(zs.length, p, zs.length < 2 ? 'brute' : 'walker'));
      }
      for (let t = 0; t < 120; t += 0.25) {
        for (const z of zs) if (Math.hypot(z.x - me.x, z.y - me.y) > 1.5) nav.want(z, me, 0.56); else nav.hold(z);
        nav.step(zs, 0.25);
      }
      far += zs.filter((z) => Math.hypot(z.x - me.x, z.y - me.y) > 5).length; nav.destroy();
    }
    return far;
  };
  assert.equal(await jam({}), 0);
  assert.ok(await jam({ updateFlags: 31, obstacleAvoidanceType: 1, separationWeight: 1.5, collisionQueryRange: 3 }) > 0, 'le test voit bien le blocage de l\'ancien réglage');
});
