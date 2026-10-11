// 价格计算单元测试：价格功能暂不上线（FEATURES.showPrices=false），这里强制打开开关，确保价格代码仍可用
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES } from '../../src/features.js';
import { setFlowerData, shoppingList, shoppingText, totalText, setOverride, visibleFields, infoHTML, cardNoteOf } from '../../src/shop.js';

const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const DATA = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
setFlowerData(DATA);
const F = DATA.flowers;
const PLANTS = { rose: { name: '玫瑰' }, hydrangea: { name: '绣球' }, azalea: { name: '杜鹃枝' } };
const stems = ['rose', 'rose', 'rose', 'hydrangea', 'azalea', 'azalea'].map(type => ({ type }));
const withPrices = fn => { const o = FEATURES.showPrices; FEATURES.showPrices = true; try { fn(); } finally { FEATURES.showPrices = o; } };

test('flag defaults to off', () => assert.equal(FEATURES.showPrices, false));

test('totals exclude pending (prices on)', () => withPrices(() => {
  store.clear();
  const L = shoppingList(stems, PLANTS);
  assert.equal(L.stems, 6); assert.equal(L.kinds, 3);
  assert.equal(L.pendingCount, 1); assert.equal(L.pendingStems, 2);
  assert.ok(Math.abs(L.totalMin - (3 * F.rose.price.perStemMin + F.hydrangea.price.perStemMin)) < 1e-9);
  assert.ok(Math.abs(L.totalMax - (3 * F.rose.price.perStemMax + F.hydrangea.price.perStemMax)) < 1e-9);
  assert.match(totalText(L), /^¥/);
}));

test('override replaces range and uses the unchanged localStorage key', () => withPrices(() => {
  store.clear();
  assert.equal(setOverride('azalea', '¥5'), 5);
  assert.deepEqual(JSON.parse(store.get('zhujian.priceOverride.v1')), { azalea: 5 });
  const L = shoppingList(stems, PLANTS);
  const az = L.rows.find(r => r.type === 'azalea');
  assert.equal(az.from, 'override'); assert.equal(az.subMin, 10); assert.equal(L.pendingCount, 0);
  setOverride('azalea', ''); assert.equal(shoppingList(stems, PLANTS).pendingCount, 1);
}));

test('text and info card include prices when the flag is on', () => withPrices(() => {
  store.clear();
  const t = shoppingText(shoppingList(stems, PLANTS), { date: new Date('2026-10-10') });
  assert.match(t, /单价/); assert.match(t, /估算合计/); assert.match(t, /¥/);
  assert.ok(visibleFields().some(([k]) => k === 'price'));
  assert.match(infoHTML('rose', PLANTS), /参考价/);
  assert.ok(cardNoteOf('chrysanthemum').length > 0);
}));

test('text and info card hide prices when the flag is off', () => {
  store.clear();
  assert.equal(FEATURES.showPrices, false);
  const t = shoppingText(shoppingList(stems, PLANTS), { date: new Date('2026-10-10') });
  for (const w of ['¥', '单价', '小计', '合计', '参考价']) assert.ok(!t.includes(w), w);
  assert.match(t, /玫瑰 × 3 枝/); assert.match(t, /瓶插/); assert.match(t, /上市季节/);
  assert.ok(!visibleFields().some(([k]) => k === 'price'));
  const h = infoHTML('rose', PLANTS);
  assert.ok(!h.includes('参考价') && !h.includes('¥') && !h.includes('0.75'));
  assert.equal(cardNoteOf('chrysanthemum'), '');
});
