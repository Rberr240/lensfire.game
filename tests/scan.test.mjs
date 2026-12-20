// Tests de l'analyse du lieu (calculs, sans navigateur) : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimPoint, guessKind, obstacleAt, arenaFromPoints, mapFileText, parseMapFile, defaultMapName } from '../js/scan.js';
import { buildArena, encodeArena, rectPoly } from '../js/arena.js';
import { walkable, wallBetween, findPath } from '../js/arena.js';

test('point visé : distance par l\'inclinaison, direction par la boussole', () => {
  const p = aimPoint(90, -45, 1.35);
  assert.ok(Math.abs(p.d - 1.35) < 1e-6 && Math.abs(p.x - 1.35) < 1e-6 && Math.abs(p.y) < 1e-6, 'à l\'est');
  assert.equal(aimPoint(0, 5), null, 'téléphone vers le ciel');
  assert.equal(aimPoint(null, -30), null, 'sans boussole');
  assert.equal(aimPoint(0, -7, 2, 12).d, 12, 'distance plafonnée');
});

test('type de lieu deviné par la précision GPS', () => {
  assert.equal(guessKind(null).kind, 'indoor');
  assert.equal(guessKind({ acc: 6 }).kind, 'outdoor');
  assert.equal(guessKind({ acc: 45 }).kind, 'indoor');
  assert.equal(guessKind({ acc: 20 }).kind, null);
});

test('obstacle posé en travers du regard, derrière le point visé', () => {
  const o = obstacleAt({ x: 0, y: 3 }, 0, 'tall');
  assert.ok(o.y > 3 && Math.abs(o.x) < 1e-9 && o.h > 1.5);
  assert.ok(Math.abs(Math.cos(o.r)) > 0.99, 'largeur vers l\'est quand on regarde au nord');
});

// Nuage de points WebXR simulé : pièce 5 × 4 m (sol + 4 murs) et une armoire de 1,8 m.
function fakeRoom() {
  const pts = [];
  for (let x = -2.4; x <= 2.4; x += 0.1) for (let z = -1.9; z <= 1.9; z += 0.1) pts.push({ x, y: -1.4, z, ny: 1 });
  for (let t = -2.5; t <= 2.5; t += 0.1) for (const y of [-1.2, -0.6]) { pts.push({ x: t, y, z: -2, ny: 0 }); pts.push({ x: t, y, z: 2, ny: 0 }); }
  for (let t = -2; t <= 2; t += 0.1) for (const y of [-1.2, -0.6]) { pts.push({ x: -2.5, y, z: t, ny: 0 }); pts.push({ x: 2.5, y, z: t, ny: 0 }); }
  for (let x = 0.5; x <= 1.5; x += 0.1) for (let z = -0.3; z <= 0.3; z += 0.1) pts.push({ x, y: 0.4, z, ny: 1 }); // dessus de l'armoire
  for (let x = 0.5; x <= 1.5; x += 0.1) pts.push({ x, y: -0.5, z: 0.35, ny: 0 });                                 // façade
  return pts;
}

test('scan WebXR → carte : sol, murs, armoire, chemin qui contourne', () => {
  const a = arenaFromPoints({ pts: fakeRoom(), spot: { x: -1.5, z: 0 }, heading: 0, kind: 'indoor', seconds: 40, taps: [{ x: -1, z: -1.5, kind: 'low' }] });
  assert.equal(a.kind, 'indoor');
  assert.equal(a.source, 'webxr');
  assert.ok(a.area > 8 && a.area < 20, `surface ${a.area}`);
  assert.ok(!walkable(a, 1, 0), 'armoire bloquante');
  assert.ok(walkable(a, -1.5, 0.5), 'zone libre');
  assert.ok(a.obs.some((o) => o.h >= 1.2), 'obstacle haut détecté');
  assert.ok(a.quality >= 50, `qualité ${a.quality}`);
  assert.ok(wallBetween(a, { x: -0.5, y: 0 }, { x: 2.2, y: 0 }) !== null, 'balle arrêtée par l\'armoire');
  const p = findPath(a, { x: 2.1, y: 0 }, { x: -1.5, y: 0 });
  assert.ok(p.length >= 2, 'détour');
  // Cap 90° : le devant du scan devient l'est.
  const b = arenaFromPoints({ pts: fakeRoom(), spot: { x: 0, z: -1 }, heading: 90, kind: 'indoor', seconds: 40 });
  assert.ok(b.spot.x > 0.9 && Math.abs(b.spot.y) < 0.1, `spot ${JSON.stringify(b.spot)}`);
});

test('scan WebXR : les murs de la pièce ne deviennent pas des obstacles', () => {
  const a = arenaFromPoints({ pts: fakeRoom(), spot: { x: 0, z: 0 }, heading: 0, kind: 'indoor', seconds: 40 });
  const near = a.obs.filter((o) => a.poly.some(([x, y], i) => {
    const [x2, y2] = a.poly[(i + 1) % a.poly.length];
    const dx = x2 - x, dy = y2 - y, t = Math.max(0, Math.min(1, ((o.x - x) * dx + (o.y - y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(o.x - x - t * dx, o.y - y - t * dy) < 0.3;
  }));
  assert.equal(near.length, 0, `${near.length} boîtes collées aux murs`);
  assert.ok(a.obs.length <= 10, `${a.obs.length} obstacles (boîtes fusionnées attendues)`);
});

test('scan trop court → message clair', () => {
  assert.throws(() => arenaFromPoints({ pts: [{ x: 0, y: 0, z: 0, ny: 1 }], kind: 'indoor' }), /Scan trop court/);
});


test('carte partagée en fichier : aller-retour, fichiers invalides refusés', () => {
  const a = buildArena({ kind: 'indoor', poly: rectPoly(4, 5), obstacles: [{ x: 1, y: 1, w: 0.8, d: 1.6, h: 0.8, r: 0 }], spot: { x: 0, y: 0 }, quality: 70, source: 'test' });
  const txt = mapFileText({ name: 'Salon <b>Rachid</b>', at: 1, enc: encodeArena(a) });
  const r = parseMapFile(txt);
  assert.equal(r.name, 'Salon bRachid/b', 'nom nettoyé (pas de HTML)');
  assert.equal(r.arena.obs.length, 1);
  assert.ok(Math.abs(r.arena.area - a.area) < 0.01);
  assert.throws(() => parseMapFile('pas du json'), /pas une carte/);
  assert.throws(() => parseMapFile(JSON.stringify({ lensfireMap: 2, map: {} })), /version inconnue/);
  assert.throws(() => parseMapFile(JSON.stringify({ lensfireMap: 1, map: { v: 1, p: [1e9] } })), /illisible/);
  assert.match(defaultMapName(a, new Date(2026, 11, 20).getTime()), /^Pièce \d+ m² · 20\/12$/);
});
