// Cartes intégrées et boss : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostGame } from '../js/host.js';
import { encodeArena, decodeArena, walkable, findPath, clearPath, cellIndex, spawnPoint } from '../js/arena.js';
import { MEDINA, MAPS, mapArena, builtinMap } from '../js/maps.js';
import { ZOMBIE, BUILTIN } from '../js/config.js';

const solo = () => {
  const ev = [], g = new HostGame((m) => { if (m.t === 'ev') ev.push(m); });
  g.join('host', 'R', [200, 0, 0], true);
  g.handle('host', { t: 'arena', arena: encodeArena(mapArena('medina')) });
  g.handle('host', { t: 'remote', on: true });
  g.setSettings({ mode: 'zombie', hide: 0, duration: 600 });
  return { g, ev };
};

// Tirage reproductible : un test ne doit pas échouer une fois sur mille par malchance.
let sd = 7;
const rng = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
test('médina : le plan passe le réseau, toutes les rues sont reliées', () => {
  const a = decodeArena(encodeArena(mapArena('medina')));
  assert.equal(builtinMap(a)?.id, 'medina');
  assert.ok(walkable(a, MEDINA.spot.x, MEDINA.spot.y));
  for (const [x, y] of [[0, 32], [-15.4, 0], [16.6, 11], [0, -12], [0, 9.6], [2.5, -4], [12, -12], [-26.4, 30], [26.4, -33]]) {
    assert.ok(walkable(a, x, y), `rue libre en ${x}, ${y}`);
    let p = MEDINA.spot;
    for (const q of findPath(a, p, { x, y })) { assert.ok(clearPath(a, p, q) || Math.hypot(p.x - q.x, p.y - q.y) < 1, 'chemin libre'); p = q; }
    assert.ok(Math.hypot(p.x - x, p.y - y) < 0.6, `rejoint ${x}, ${y}`);
  }
  for (const [x, y] of MEDINA.lamps) assert.ok(!MEDINA.blocks.some(([a0, b0, a1, b1]) => x > a0 && x < a1 && y > b0 && y < b1), 'lanterne hors des murs');
});

test('médina : l\'hôte joue au joystick, part de la rue sud, ne traverse pas les murs', () => {
  const { g } = solo();
  assert.ok(g.start(null)); g.s.phase = 'playing';
  assert.equal(g.s.players.host.remote, true);
  assert.deepEqual(g.local('host'), MEDINA.spot);
  g.handle('host', { t: 'mv', x: -5, y: -28, h: 0 });
  const p = g.local('host');
  assert.ok(walkable(g.arena, p.x, p.y), 'jamais dans un bâtiment');
  g.s.phase = 'ended'; g.toLobby(); assert.ok(g.start(null));
  assert.deepEqual(g.local('host'), MEDINA.spot, 'rejouer : retour au départ');
  assert.equal(g.s.players.host.remote, true);
  g.destroy();
});

test('médina : aucune case libre enfermée, zombies ni collés au joueur ni à l\'autre bout', () => {
  const a = mapArena('medina'), k0 = cellIndex(a, MEDINA.spot.x, MEDINA.spot.y), seen = new Set([k0]), q = [k0];
  while (q.length) { const k = q.pop(); for (const n of [k - 1, k + 1, k - a.w, k + a.w]) if (a.grid[n] && !seen.has(n)) { seen.add(n); q.push(n); } }
  assert.equal(seen.size, a.grid.reduce((n, v) => n + v, 0));
  for (const p of [MEDINA.spot, { x: 0, y: 4 }, { x: 26, y: 30 }]) for (let i = 0; i < 20; i++) {
    const c = spawnPoint(a, [p], rng, null, BUILTIN.spawnMax), d = Math.hypot(c.x - p.x, c.y - p.y); assert.ok(d >= 6 && d < 24, `${d}`);
  }
});

test('sans carte intégrée, l\'hôte ne peut pas jouer à distance', () => {
  const { g } = solo();
  g.handle('host', { t: 'remote', on: false });
  g.handle('host', { t: 'arena', arena: null });
  g.handle('host', { t: 'remote', on: true });
  assert.ok(!g.s.players.host.remote);
  g.destroy();
});

test('un seul Colosse toutes les 5 vagues, en plus des autres, avec un objet garanti', () => {
  const { g, ev } = solo();
  g.start(null); g.s.phase = 'playing'; g.damage = () => {};
  for (const w of [4, 5, 6, 10]) {
    g.s.zombies = []; g.s.items = []; g.waveLeft = 0; g.nextWave = 0; g.s.wave = w - 1;
    const kinds = [];
    for (let i = 0; i < 60; i++) { g.nextSpawn = 0; const n = g.s.zombies.length; g.zTick(); if (g.s.zombies.length > n) { kinds.push(g.s.zombies.at(-1).kind); g.s.zombies.at(-1).dead = true; g.s.zombies.at(-1).deadAt = Date.now(); } if (g.s.wave !== w) break; if (g.waveLeft === 0) break; }
    const e = ev.filter((x) => x.e === 'wave').at(-1);
    assert.equal(e.boss, w % 5 === 0); assert.equal(kinds.length, e.count);
    assert.equal(kinds.filter((k) => k === 'boss').length, w % 5 === 0 ? 1 : 0, `vague ${w}`);
  }
  g.s.items = [];
  g.killZombie({ id: 1, kind: 'boss', x: 0, y: -31, hp: 0 }, 'host', false);
  assert.equal(g.s.items.length, 1);
  assert.ok(ZOMBIE.kinds.boss.hp > ZOMBIE.kinds.brute.hp);
  g.destroy();
});

// Points de passage de chaque carte : intérieur du hangar, quai, cour des caravanes, palmeraie…
for (const [id, places] of [['port', [[18, -23], [22, -13], [0, 26], [-30.5, 0], [10, 17]]], ['kasbah', [[18, -16], [0, 4], [-10, 22], [28.5, 15], [5, 25], [-28.5, 20]]], ['atlas', [[-13, 12], [20, -21], [0, 4], [-15, -14], [28, 5], [10, 25], [-28, 10]]]]) test(`${id} : toutes les cases sont reliées, apparitions à bonne distance, rien dans les murs`, () => {
  const M = MAPS[id].plan, a = decodeArena(encodeArena(mapArena(id))), k0 = cellIndex(a, M.spot.x, M.spot.y), seen = new Set([k0]), q = [k0];
  assert.equal(builtinMap(a)?.id, id); assert.ok(BUILTIN.ids.includes(id));
  while (q.length) { const k = q.pop(); for (const n of [k - 1, k + 1, k - a.w, k + a.w]) if (a.grid[n] && !seen.has(n)) { seen.add(n); q.push(n); } }
  assert.equal(seen.size, a.grid.reduce((n, v) => n + v, 0));
  for (const [x, y] of places) assert.ok(walkable(a, x, y) && seen.has(cellIndex(a, x, y)), `libre en ${x}, ${y}`);
  for (const p of [M.spot, ...places.slice(0, 3).map(([x, y]) => ({ x, y }))]) for (let i = 0; i < 20; i++) {
    const c = spawnPoint(a, [p], rng, null, BUILTIN.spawnMax), d = Math.hypot(c.x - p.x, c.y - p.y); assert.ok(d >= 6 && d < 24, `${d}`);
  }
  assert.ok(M.lamps.length >= 3, 'le moteur éclaire les zombies avec les 3 lampes les plus proches');
  for (const [x, y] of M.lamps) assert.ok(!M.blocks.some(([a0, b0, a1, b1]) => x > a0 && x < a1 && y > b0 && y < b1), 'lampe hors des murs');
  for (const o of M.props) assert.ok(!M.blocks.some(([a0, b0, a1, b1]) => o.x + o.w / 2 > a0 + 0.03 && o.x - o.w / 2 < a1 - 0.03 && o.y + o.d / 2 > b0 + 0.03 && o.y - o.d / 2 < b1 - 0.03), `${o.k} en ${o.x}, ${o.y} hors des murs`);
});
