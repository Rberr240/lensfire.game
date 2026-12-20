// Tests de la carte du lieu : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildArena, encodeArena, decodeArena, findPath, walkable, wallBetween, spawnPoint, rectPoly, circlePoly, clearPath, nearestWalkable, maxAliveFor, convexHull, pointInPoly } from '../js/arena.js';

// Pièce 6 × 4 m avec un canapé (haut) au milieu et une table basse.
const room = () => buildArena({ kind: 'indoor', poly: rectPoly(6, 4), obstacles: [{ x: 0, y: 0, w: 0.8, d: 2.4, h: 1.5, r: 0 }, { x: 2, y: 1, w: 0.6, d: 0.6, h: 0.5, r: 0 }], spot: { x: -2, y: 0 } });

test('grille : murs, obstacles et marge', () => {
  const a = room();
  assert.equal(a.kind, 'indoor');
  assert.ok(walkable(a, -2, 0));
  assert.ok(!walkable(a, 0, 0), 'canapé bloquant');
  assert.ok(!walkable(a, 2.9, 0), 'trop près du mur');
  assert.ok(!walkable(a, 10, 10), 'hors de la pièce');
  assert.ok(a.area > 10 && a.area < 20, `surface ${a.area}`);
});

test('A* contourne le canapé et ne traverse jamais un obstacle', () => {
  const a = room();
  const path = findPath(a, { x: -2, y: 0 }, { x: 2, y: 0 });
  assert.ok(path.length >= 2, 'il faut un détour');
  let cur = { x: -2, y: 0 };
  for (const p of path) { assert.ok(clearPath(a, cur, p), `segment bloqué vers ${JSON.stringify(p)}`); cur = p; }
  const end = path.at(-1);
  assert.ok(Math.hypot(end.x - 2, end.y) < 0.3);
  assert.ok(path.some((p) => Math.abs(p.y) > 1.2), 'passe par le bout du canapé');
});

test('A* : cible dans un obstacle → case libre la plus proche ; zone fermée → []', () => {
  const a = room();
  const p = findPath(a, { x: -2, y: 0 }, { x: 0, y: 0 });
  assert.ok(p.length && walkable(a, p.at(-1).x, p.at(-1).y));
  const walled = buildArena({ kind: 'outdoor', poly: rectPoly(10, 10), obstacles: [{ x: 3, y: 0, w: 0.4, d: 12, h: 2, r: 0 }] });
  assert.deepEqual(findPath(walled, { x: -3, y: 0 }, { x: 4.5, y: 0 }), []);
});

test('balles et vue : obstacle haut et murs de la pièce', () => {
  const a = room();
  const d = wallBetween(a, { x: -2, y: 0 }, { x: 2, y: 0 });
  assert.ok(d > 1.5 && d < 1.7, `contact à ${d}`);
  assert.equal(wallBetween(a, { x: 1.5, y: 1 }, { x: 2.5, y: 1 }), null, 'table basse : on tire par-dessus');
  assert.ok(wallBetween(a, { x: 1, y: 1.5 }, { x: 1, y: 5 }) !== null, 'mur de la pièce');
  const park = buildArena({ kind: 'outdoor', poly: circlePoly(15) });
  assert.equal(wallBetween(park, { x: 0, y: 0 }, { x: 0, y: 30 }), null, 'dehors, le bord n\'est pas un mur');
});

test('apparition : dans la zone, à distance, cachée si possible', () => {
  const a = room();
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 20; i++) {
    const s = spawnPoint(a, [{ x: -2, y: 0 }], rng);
    assert.ok(walkable(a, s.x, s.y));
    assert.ok(Math.hypot(s.x + 2, s.y) >= 1.5);
  }
  const hiddenCount = Array.from({ length: 20 }, () => spawnPoint(a, [{ x: -2, y: 0 }], rng)).filter((s) => wallBetween(a, { x: -2, y: 0 }, s) !== null).length;
  assert.ok(hiddenCount >= 15, `cachés : ${hiddenCount}/20`);
});

test('format réseau : aller-retour, taille, données invalides', () => {
  const a = room();
  const enc = encodeArena(a);
  const json = JSON.stringify(enc);
  assert.ok(json.length < 600, `taille ${json.length}`);
  const b = decodeArena(JSON.parse(json));
  assert.ok(b && b.kind === 'indoor' && b.w === a.w && b.h === a.h);
  assert.deepEqual([...b.grid], [...a.grid]);
  assert.deepEqual(b.spot, { x: -2, y: 0 });
  assert.equal(decodeArena(null), null);
  assert.equal(decodeArena({ v: 99, p: [0, 0, 1, 0, 1, 1] }), null);
  assert.equal(decodeArena({ v: 1, p: ['x', 0, 0, 0, 0, 0] }), null);
  const big = decodeArena({ v: 1, k: 'o', p: [-1e9, -1e9, 1e9, -1e9, 1e9, 1e9, -1e9, 1e9], o: Array(5000).fill([0, 0, 1, 1, 1, 0]) });
  assert.ok(big.size <= 1000 && big.obs.length <= 300, 'valeurs bornées');
});

test('lieu ouvert : grande zone, cases de 0,5 à 1 m, densité', () => {
  const park = buildArena({ kind: 'outdoor', poly: circlePoly(45), anchor: { lat: 33.58, lon: -7.62 } });
  assert.equal(park.cell, 1);
  assert.ok(maxAliveFor(park, 12) === 12);
  const small = room();
  assert.ok(maxAliveFor(small, 12) <= 3);
  const t0 = Date.now();
  const p = findPath(park, { x: -40, y: 0 }, { x: 40, y: 5 });
  assert.ok(p.length >= 1 && Date.now() - t0 < 200);
});

test('utilitaires', () => {
  assert.deepEqual(nearestWalkable(room(), -2, 0), { x: -2, y: 0 });
  const hull = convexHull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0.5]]);
  assert.equal(hull.length, 4);
  assert.ok(pointInPoly(1, 1, hull));
  assert.throws(() => buildArena({ poly: [[0, 0], [0.1, 0], [0, 0.1]] }));
});
