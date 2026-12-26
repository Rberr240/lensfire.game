// Visée et aide à la visée : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSIST, cleanControls, aimError, pickTarget, snapTarget, pullStep, lookGain } from '../js/controls.js';

const me = { x: 0, y: 0 }, Z = (x, y, o = {}) => ({ id: 1, x, y, scale: 1, ...o });

test('réglages : valeurs inconnues ou absentes ramenées à des valeurs sûres', () => {
  assert.deepEqual(cleanControls(null), { look: 'touch', assist: 'light', sens: 1 });
  assert.deepEqual(cleanControls({ look: 'gyro', assist: 'off', sens: 9 }), { look: 'gyro', assist: 'off', sens: 2 });
  assert.deepEqual(cleanControls({ look: 'toString', assist: '__proto__', sens: 'x' }), { look: 'touch', assist: 'light', sens: 1 });
});

test('écart de visée : à droite positif, passage par le nord, plus loin = plus petit', () => {
  assert.ok(Math.abs(aimError(Z(5, 5), me, 0, 0).yaw - 45) < 1e-6);
  assert.ok(Math.abs(aimError(Z(0, 5), me, 355, 0).yaw - 5) < 1e-6);
  assert.ok(aimError(Z(0, 3), me, 0, 0).r > aimError(Z(0, 12), me, 0, 0).r);
});

test('cible : jamais un mort ni un zombie derrière un mur, la plus proche du viseur gagne', () => {
  const zs = [Z(0.3, 8, { id: 1, dead: true }), Z(0.2, 8, { id: 2, hidden: true }), Z(1.2, 8, { id: 3 }), Z(-0.6, 9, { id: 4 })];
  assert.equal(pickTarget(zs, me, 0, 0, 11).z.id, 4);
  assert.equal(pickTarget([Z(0, -8)], me, 0, 0, 11), null, 'rien dans le dos');
  assert.equal(snapTarget([Z(-2, 8, { id: 5 }), Z(8, 1, { id: 6 })], me, 0).z.id, 5);
  assert.equal(snapTarget([Z(0, 40)], me, 0), null, 'trop loin');
});

test('recentrage : converge vers le corps sans le dépasser, et reste nul sans aide', () => {
  for (const lvl of ['light', 'strong']) {
    let h = 5, p = 4, last = Infinity;
    for (let i = 0; i < 240; i++) {
      const t = pickTarget([Z(0, 8)], me, h, p, 30); const s = pullStep(t, lvl, 1 / 60);
      assert.ok(Math.hypot(s.yaw, s.pitch) <= ASSIST[lvl].max / 60 + 1e-9);
      h += s.yaw; p += s.pitch; assert.ok(t.off <= last + 1e-9); last = t.off;
    }
    assert.ok(last <= pickTarget([Z(0, 8)], me, h, p, 30).r, lvl);
  }
  assert.deepEqual(pullStep(pickTarget([Z(0, 8)], me, 3, 0, 30), 'off', 0.1), { yaw: 0, pitch: 0 });
});

test('vitesse du regard : lente pour viser, rapide pour se retourner', () => {
  assert.ok(lookGain(0.05, 844) <= 0.16); assert.ok(lookGain(2, 844) >= 0.45);
  assert.ok(lookGain(1, 844, 1, 3.5) < lookGain(1, 844) / 3);
  assert.equal(lookGain(1, 844, 2), 2 * lookGain(1, 844));
});
