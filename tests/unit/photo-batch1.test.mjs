// 第四批照片贴图（2026-10-14）：散尾葵 / 巴西木叶 / 春羽 / 文竹 / 蕨叶 / 八角金盘。不需要浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, buildPlant } from '../../src/plants.js';
import { BATCH1_IDS as B6, BATCH1_EXTRA_IDS } from '../../src/pilot/photoPlants.js';
import { setFlowerData, fieldOf, shoppingList } from '../../src/shop.js';
import { resolvePlant } from '../../src/substitutes.js';

const BATCH1_IDS = [...B6, ...BATCH1_EXTRA_IDS];
const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const pilot = JSON.parse(read('public/flower-data-pilot.json'));
const licenses = JSON.parse(read('public/pilot/licenses.json'));
const base = JSON.parse(read('public/flower-data.json'));

test('6 种都注册为照片贴图叶材', () => {
  assert.deepEqual(B6, ['dypsis', 'dracaena', 'philodendron', 'asparagus', 'fern', 'fatsia']);
  for (const id of BATCH1_IDS) {
    const p = PLANTS[id];
    assert.ok(p, id);
    assert.equal(p.photo, true, id);
    assert.equal(p.tag, '照片贴图', id);
    assert.equal(p.cat, 'foliage', id);
    assert.match(p.note, /licenses\.json/);
  }
  // 照片模板里的「蕨叶」不再用尤加利替身
  assert.equal(resolvePlant('fern', PLANTS), 'fern');
  assert.deepEqual(BATCH1_EXTRA_IDS, ['palmleaf', 'lotusleaf']);
});

test('数据：新条目季节和价格待确认；蕨叶沿用原条目的来源', () => {
  const merged = { meta: base.meta, flowers: { ...base.flowers, ...pilot.flowers } };
  setFlowerData(merged);
  for (const id of BATCH1_IDS) {
    const e = pilot.flowers[id];
    assert.equal(e.inApp, true, id);
    assert.equal(e.pilotPhoto, true, id);
    for (const f of ['season', 'price', 'vaseLife', 'care']) {
      const x = e[f];
      assert.ok(x, `${id}.${f}`);
      if (x.value !== '待确认') assert.ok(x.source, `${id}.${f} 有值必须有来源`);
    }
    if (!['fern', 'palmleaf', 'lotusleaf'].includes(id)) assert.equal(fieldOf(id, 'price').value, '待确认', id);
  }
  for (const id of ['fern', 'palmleaf', 'lotusleaf']) for (const f of ['season', 'price', 'vaseLife', 'care']) assert.deepEqual(pilot.flowers[id][f], base.flowers[id][f], id + '.' + f);
});

test('采购清单能列出这 8 种', () => {
  setFlowerData({ meta: base.meta, flowers: { ...base.flowers, ...pilot.flowers } });
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const stems = BATCH1_IDS.map((type, i) => ({ id: 'b' + i, type, color: PLANTS[type].colors[0], length: 20 }));
  const txt = JSON.stringify(shoppingList(stems, PLANTS));
  for (const id of BATCH1_IDS) assert.ok(txt.includes(PLANTS[id].name), id);
});

test('每种都有 CC0 许可证记录与参照图', () => {
  for (const id of BATCH1_IDS) {
    const t = licenses.textures.find(x => x.appId === id);
    assert.ok(t, id);
    assert.equal(t.license, 'CC0 1.0');
    assert.match(t.sourcePage, /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/);
    assert.ok(readFileSync(new URL('public/pilot/' + t.reference, root)).length > 1000, t.reference);
  }
});

test('低面数：每枝 < 1500 三角形，且有照片叶面', () => {
  for (const id of BATCH1_IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 3, PLANTS[id].colors[0]);
    assert.equal(g.userData.photo, true, id);
    let tris = 0, photo = 0;
    g.traverse(o => {
      if (!o.isMesh) return;
      const n = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3;
      tris += n;
      if ((o.material?.name || '').endsWith('.png')) photo += n;
    });
    assert.ok(photo > 50, `${id} 应有照片叶面`);
    assert.ok(tris < 1500, `${id} 三角形 ${tris}`);
    g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
});
