// Score, défi entre amis, qualité automatique : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameScore, mergeScores, encodeScore, decodeScore, MAX_SCORES } from '../js/scores.js';
import { createPerf } from '../js/perf.js';

test('score et classement : un seul score par pseudo, le meilleur', () => {
  assert.equal(gameScore({ xp: 25 }, 3), 550);
  const l = mergeScores([{ n: 'Ali', s: 100, w: 1 }], [{ n: 'ali', s: 300, w: 2 }, { n: 'Sara', s: 200, w: 2 }, { n: 'Ali', s: 50, w: 1 }]);
  assert.deepEqual(l.map((e) => [e.n, e.s]), [['ali', 300], ['Sara', 200]]);
  assert.equal(mergeScores([], Array.from({ length: 80 }, (_, i) => ({ n: `j${i}`, s: i + 1, w: 1 }))).length, MAX_SCORES);
  assert.deepEqual(mergeScores(null, [{ n: 'x', s: 0, w: 0 }, null, { n: '', s: 5, w: 1 }]), []);
});

test('lien défi : aller-retour, accents et arabe, données invalides refusées', () => {
  for (const n of ['Zoé', 'رشيد', '<img>']) {
    const d = decodeScore(encodeScore({ n, s: 1234, w: 7 }));
    assert.equal(d.n, n.replace(/[<>]/g, '')); assert.equal(d.s, 1234); assert.equal(d.w, 7);
  }
  for (const bad of [null, '', '%%%', 'x'.repeat(300), btoa('{}'), btoa('["a",-5,1]'), btoa('["a",1e9,1]')]) assert.equal(decodeScore(bad), null);
});

test('qualité : auto baisse si le jeu rame durablement, jamais en « haute »', () => {
  const run = (mode, step) => {
    let n = 0; const p = createPerf({ quality: mode, onLow: () => n++ });
    for (let t = 0; t < 20000; t += step) p.frame(1000 + t);
    return [p.low, n, p.fps];
  };
  assert.deepEqual(run('auto', 100).slice(0, 2), [true, 1]);
  assert.deepEqual(run('auto', 1000 / 60).slice(0, 2), [false, 0]);
  assert.deepEqual(run('high', 100).slice(0, 2), [false, 0]);
  assert.deepEqual(run('low', 16).slice(0, 2), [true, 0]);
  assert.ok(Math.abs(run('high', 100)[2] - 10) <= 1);
});
