// 照片贴图花材已从花材库移除。模板与旧作品回到程序建模替身；没有替身的 id 直接跳过。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PLANTS } from '../../src/plants.js';
import { TEMPLATES } from '../../src/templates.js';
import { resolvePlant } from '../../src/substitutes.js';
import { shoppingList, setFlowerData } from '../../src/shop.js';
import { validateWork } from '../../src/app/workformat.js';
import { readFileSync } from 'node:fs';

const REMOVED = [
  'monstera', 'nandina', 'pussywillow', 'redtwig',
  'dypsis', 'dracaena', 'philodendron', 'asparagus', 'fern', 'fatsia', 'palmleaf', 'lotusleaf',
  'dendrobium', 'lotusflower', 'curlywillow',
  'lily_white', 'lily_pink', 'lily_yellow',
  'calla_white', 'calla_pink', 'calla_purple', 'calla_winered',
];

test('22 种照片贴图不在花材库，程序建模和扫描花材还在', () => {
  for (const id of REMOVED) assert.equal(PLANTS[id], undefined, id);
  assert.equal(Object.values(PLANTS).some(p => p.photo), false);
  assert.equal(PLANTS.orchid.name, '蝴蝶兰');
  assert.equal(PLANTS.eucalyptus.name, '尤加利');
  assert.equal(PLANTS.eucalyptus.photo, undefined);
  assert.equal(PLANTS.lily.photo, undefined);
  assert.equal(PLANTS.calla.photo, undefined);
  assert.equal(PLANTS.lotus.name, '干莲蓬');
  assert.equal(PLANTS.twlily.scan, true);
  assert.equal(PLANTS.foxtail.scan, true);
  assert.equal(existsSync(new URL('../../public/flower-data-pilot.json', import.meta.url)), false);
  assert.equal(existsSync(new URL('../../public/pilot/licenses.json', import.meta.url)), false);
  assert.equal(existsSync(new URL('../../src/pilot/photoPlants.js', import.meta.url)), false);
});

test('模板回到程序替身：石斛兰→蝴蝶兰，蕨叶→尤加利', () => {
  assert.equal(resolvePlant('dendrobium', PLANTS), 'orchid');
  assert.equal(resolvePlant('fern', PLANTS), 'eucalyptus');
  assert.equal(resolvePlant('palmfan', PLANTS), 'aspidistra');
  assert.equal(resolvePlant('lotus_leaf', PLANTS), 'aspidistra');
  assert.equal(resolvePlant('lotus_flower', PLANTS), 'lotus');
  assert.equal(resolvePlant('curly_willow', PLANTS), 'rattan');
  const used = new Set();
  for (const t of Object.values(TEMPLATES)) {
    for (const s of [...t.stems, ...(t.extras || [])]) {
      if (!s.mat) continue;
      const key = resolvePlant(s.mat, PLANTS);
      assert.ok(key && PLANTS[key] && !PLANTS[key].photo, `${t.short} ${s.mat}`);
      used.add(`${s.mat}->${key}`);
    }
  }
  assert.ok(used.has('dendrobium->orchid'));
  assert.ok(used.has('fern->eucalyptus'));
});

test('采购清单不出现已删除的照片贴图；有替身的并进替身', () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const base = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
  setFlowerData(base);
  for (const id of ['fern', 'palmleaf', 'lotusleaf', 'dendrobium', 'lily_white', 'calla_white']) {
    if (id === 'lily_white') assert.equal(base.flowers[id].inApp, true, id); else assert.equal(base.flowers[id].inApp, false, id);
  }
  const list = shoppingList(REMOVED.map(type => ({ type, length: 20 })), PLANTS);
  assert.deepEqual(list.rows.map(r => r.name).sort(), ['尤加利', '蝴蝶兰']);
  assert.equal(list.stems, 2);
  assert.equal(list.kinds, 2);
});

test('旧作品：石斛兰、蕨叶回退到替身，其余照片贴图跳过', () => {
  const w = validateWork({
    vessel: 'bamboo',
    stems: [
      { type: 'dendrobium', color: '#a10f75', length: 44, tilt: 30, seed: 9 },
      { type: 'fern', color: '#2e582c', length: 36, tilt: 48, seed: 11 },
      { type: 'monstera', length: 30, seed: 3 },
      { type: 'lily_white', length: 40 },
      { type: 'rose', length: 20, seed: 2, color: '#9e1b2c' },
    ],
  }, { vessels: { bamboo: {} }, plants: PLANTS, templates: {}, lights: {} });
  assert.deepEqual(w.stems.map(s => s.type), ['orchid', 'eucalyptus', 'rose']);
  assert.equal(w.stems[0].color, '#a10f75');
  assert.equal(w.stems[0].length, 44);
  assert.equal(w.stems[2].type, 'rose');
  assert.doesNotThrow(() => validateWork({ vessel: 'bamboo', stems: [{ type: 'no-such-photo' }] }, { vessels: { bamboo: {} }, plants: PLANTS, templates: {}, lights: {} }));
});
