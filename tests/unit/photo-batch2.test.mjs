// 第五批照片贴图（2026-10-14）：花 / 枝材 10 种。不需要浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLANTS, buildPlant } from '../../src/plants.js';
import { BATCH2_IDS } from '../../src/pilot/photoPlants2.js';
import { setFlowerData, shoppingList } from '../../src/shop.js';
import { resolvePlant } from '../../src/substitutes.js';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const pilot = JSON.parse(read('public/flower-data-pilot.json'));
const licenses = JSON.parse(read('public/pilot/licenses.json'));
const base = JSON.parse(read('public/flower-data.json'));

test('10 种都注册为照片贴图，key 与花材数据条目一致', () => {
  assert.equal(BATCH2_IDS.length, 10);
  for (const id of BATCH2_IDS) {
    const p = PLANTS[id];
    assert.ok(p, id);
    assert.equal(p.photo, true, id);
    assert.equal(p.tag, '照片贴图', id);
    assert.ok(base.flowers[id], `${id} 应是 flower-data.json 里已有的条目`);
    assert.equal(base.flowers[id].inApp, false, id);
  }
  assert.equal(resolvePlant('dendrobium', PLANTS), 'dendrobium');
  // 程序建模的通用百合 / 马蹄莲不受影响
  assert.equal(PLANTS.lily.photo, undefined);
  assert.equal(PLANTS.calla.photo, undefined);
});

test('数据：sidecar 照抄原条目（含来源），只改 inApp / 名称 / pilotPhoto', () => {
  for (const id of BATCH2_IDS) {
    const e = pilot.flowers[id], b = base.flowers[id];
    assert.equal(e.inApp, true, id);
    assert.equal(e.pilotPhoto, true, id);
    for (const k of Object.keys(b)) if (!['inApp', 'name', 'note'].includes(k)) assert.deepEqual(e[k], b[k], `${id}.${k}`);
  }
});

test('采购清单能列出这 10 种', () => {
  setFlowerData({ meta: base.meta, flowers: { ...base.flowers, ...pilot.flowers } });
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const stems = BATCH2_IDS.map((type, i) => ({ id: 'c' + i, type, color: PLANTS[type].colors[0], length: 20 }));
  const txt = JSON.stringify(shoppingList(stems, PLANTS));
  for (const id of BATCH2_IDS) assert.ok(txt.includes(PLANTS[id].name), id);
});

test('CC0 许可证记录、贴图与参照图都在', () => {
  const files = new Set(readdirSync(new URL('public/pilot/textures', root)));
  for (const id of BATCH2_IDS) {
    const t = licenses.textures.find(x => x.appId === id);
    assert.ok(t, id);
    assert.equal(t.license, 'CC0 1.0');
    assert.match(t.sourcePage, /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/);
    for (const f of t.files) assert.ok(files.has(f.split('/').pop()), f);
    assert.ok(readFileSync(new URL('public/pilot/' + t.reference, root)).length > 1000, t.reference);
  }
});

test('低面数：每枝 < 1500 三角形，且有照片面', () => {
  for (const id of BATCH2_IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 3, PLANTS[id].colors[0]);
    assert.equal(g.userData.photo, true, id);
    let tris = 0, photo = 0;
    g.traverse(o => {
      if (!o.isMesh) return;
      const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      tris += n;
      if ((o.material?.name || '').endsWith('.png')) photo += n;
    });
    assert.ok(photo > 50, id);
    assert.ok(tris < 1500, `${id} ${tris}`);
  }
});
