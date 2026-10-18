import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { setFlowerData, dataKeyOf } from '../../src/shop.js';

const D = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
const tris = g => { let n = 0; g.traverse(o => { if (o.isMesh) n += o.geometry.index?.count / 3 || 0; }); return n; };

test('batch lily models registered, bounded and recolourable', () => {
  setFlowerData(D);
  for (const k of ['tabledance', 'siberia', 'siberia_double']) {
    assert.equal(PLANTS[k].multiHead, true);
    const g = buildPlant(k, 110, 2, PLANTS[k].colors[0]);
    assert.ok(tris(g) >= 15000 && tris(g) <= 60000);
    const before = g.userData.accent[0].color.getHexString();
    setPlantColor(g, '#123456');
    assert.equal(g.userData.accent[0].color.getHexString(), '123456');
    assert.notEqual(before, '123456');
  }
  assert.equal(dataKeyOf('siberia'), 'lily_white');
});
