import test from 'node:test';
import assert from 'node:assert/strict';
import { HostGame } from '../js/host.js';
import { SOLO, SQUADS, ZOMBIE, moveSpeed } from '../js/config.js';
import { mapArena } from '../js/maps.js';
import { encodeArena, walkable } from '../js/arena.js';

function room(slots) {
  const out = [], g = new HostGame((m, to) => out.push([m, to]));
  g.join('host', 'A', [200, 40, 40], true);
  g.setSettings({ mode: 'zombie', hide: 0, duration: 600, hp: 100, slots });
  return { g, out };
}

test('duo et trio : le salon refuse un joueur de trop', () => {
  for (const n of [2, 3]) {
    const { g, out } = room(n);
    for (let i = 1; i < n; i++) assert.equal(g.join('p' + i, 'P' + i, [40, 40, 200]), true);
    assert.equal(g.join('trop', 'X', [0, 200, 0]), false);
    assert.ok(out.some(([m, to]) => m.t === 'reject' && to === 'trop'));
    g.destroy();
  }
});

test('l\'équilibrage suit le nombre de joueurs présents', () => {
  const { g } = room(3);
  assert.equal(g.squad(), SOLO);
  g.join('b', 'B', [40, 40, 200]); assert.equal(g.squad(), SQUADS[2]);
  g.join('c', 'C', [40, 200, 40]); assert.equal(g.squad(), SQUADS[3]);
  g.leave('c'); assert.equal(g.squad(), SQUADS[2]);
  g.destroy();
  const libre = new HostGame(() => {}); // salon libre : réglages d'avant
  libre.join('host', 'A', [1, 2, 3], true); libre.join('b', 'B', [4, 5, 6]);
  assert.equal(libre.squad(), ZOMBIE); libre.destroy();
});

test('médina à trois : tous au joystick, départ groupé et hors des murs, l\'invité peut marcher', () => {
  const { g } = room(3);
  g.join('b', 'B', [40, 40, 200]); g.join('c', 'C', [40, 200, 40]);
  g.handle('host', { t: 'arena', arena: encodeArena(mapArena('medina')) });
  assert.equal(g.start(null), true);
  const pts = ['host', 'b', 'c'].map((id) => g.local(id));
  for (const [i, id] of ['host', 'b', 'c'].entries()) { assert.equal(g.s.players[id].remote, true); assert.ok(walkable(g.arena, pts[i].x, pts[i].y)); assert.ok(Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y) < 1.5); }
  g.handle('b', { t: 'mv', x: pts[1].x, y: pts[1].y + 0.4, h: 0 });
  assert.ok(g.local('b').y > pts[1].y + 0.2); assert.ok(moveSpeed(g.arena) > 2);
  g.handle('b', { t: 'mv', x: pts[1].x, y: pts[1].y + 40, h: 0 }); // téléportation refusée
  assert.ok(g.local('b').y < pts[1].y + 5);
  g.destroy();
});
