// Flower information card tests (the shopping-list feature was removed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES } from '../../src/features.js';
import { setFlowerData, visibleFields, infoHTML, cardNoteOf } from '../../src/shop.js';
const DATA = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
setFlowerData(DATA);
const PLANTS = { rose: { name: '玫瑰' }, chrysanthemum: { name: '小菊' } };
test('flower info card respects the price flag', () => {
  const old = FEATURES.showPrices;
  try {
    FEATURES.showPrices = true;
    assert.ok(visibleFields().some(([k]) => k === 'price'));
    assert.match(infoHTML('rose', PLANTS), /参考价/);
    FEATURES.showPrices = false;
    assert.ok(!visibleFields().some(([k]) => k === 'price'));
    assert.ok(!infoHTML('rose', PLANTS).includes('参考价'));
    assert.equal(cardNoteOf('chrysanthemum'), '');
  } finally { FEATURES.showPrices = old; }
});
