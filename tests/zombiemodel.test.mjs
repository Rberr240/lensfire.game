// Modèle du zombie : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('zombie.glb : squelette complet, poids valides, assez léger pour un téléphone', () => {
  const d = readFileSync(new URL('../assets/models/zombie/zombie.glb', import.meta.url)), n = d.readUInt32LE(12);
  const j = JSON.parse(d.subarray(20, 20 + n)), bin = d.subarray(28 + n), prim = j.meshes[0].primitives[0];
  assert.ok(d.length < 350e3, `${d.length} octets`);
  assert.ok(j.accessors[prim.indices].count / 3 <= 10000);
  const bones = j.skins[0].joints.map((i) => j.nodes[i].name);
  for (const b of ['hips', 'spine', 'chest', 'neck', 'head', ...['arm', 'fore', 'hand', 'leg', 'shin', 'foot'].flatMap((x) => [`${x}L`, `${x}R`])]) assert.ok(bones.includes(b), b);
  const at = (k) => { const a = j.accessors[prim.attributes[k]], v = j.bufferViews[a.bufferView]; return { n: a.count, b: bin.subarray(v.byteOffset, v.byteOffset + v.byteLength), a }; };
  const w = at('WEIGHTS_0'), jo = at('JOINTS_0');
  for (let i = 0; i < w.n; i++) {
    assert.equal(w.b[i * 4] + w.b[i * 4 + 1] + w.b[i * 4 + 2] + w.b[i * 4 + 3], 255, 'somme des poids');
    for (let k = 0; k < 4; k++) assert.ok(jo.b[i * 4 + k] < bones.length);
  }
  const { min, max } = at('POSITION').a;
  assert.ok(min[1] > -0.02 && max[1] > 1.75 && max[1] < 1.85, 'debout sur le sol, 1,80 m');
});
