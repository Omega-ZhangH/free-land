// 花材库第二、三批试点：4 种照片贴图。不需要浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLANTS, buildPlant } from '../../src/plants.js';
import { setFlowerData, fieldOf, shoppingList } from '../../src/shop.js';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const IDS = ['monstera', 'nandina', 'pussywillow', 'redtwig'];
const pilot = JSON.parse(read('public/flower-data-pilot.json'));
const licenses = JSON.parse(read('public/pilot/licenses.json'));
const base = JSON.parse(read('public/flower-data.json'));

test('4 种都在花材库，分类、标签、照片标记', () => {
  const cats = new Set(['foliage', 'line']);
  for (const id of IDS) {
    const p = PLANTS[id];
    assert.ok(p, id);
    assert.equal(p.tag, '照片贴图', id);
    assert.equal(p.photo, true, id);
    assert.ok(cats.has(p.cat), id);
    assert.equal(p.colorNames[0], '照片原色', id);
    assert.match(p.note, /待确认/);
    assert.match(p.note, /licenses\.json/);
  }
  assert.equal(PLANTS.monstera.name, '龟背竹');
  assert.match(PLANTS.pussywillow.note, /待确认/);
  assert.equal(PLANTS.euca_willow, undefined);
  assert.equal(PLANTS.eucalyptus.name, '尤加利');
  assert.equal(PLANTS.eucalyptus.photo, undefined);
});

test('数据：季节和价格是「待确认」，有值的字段必须有来源', () => {
  const merged = { meta: { ...base.meta, pilot: pilot.meta }, flowers: { ...base.flowers, ...pilot.flowers } };
  setFlowerData(merged);
  for (const id of IDS) {
    const e = pilot.flowers[id];
    assert.equal(e.inApp, true, id);
    assert.equal(e.pilotPhoto, true, id);
    assert.equal(fieldOf(id, 'season').value, '待确认', id);
    assert.equal(fieldOf(id, 'price').value, '待确认', id);
    for (const f of ['season', 'price', 'vaseLife', 'care']) {
      const x = e[f];
      assert.ok(x, `${id}.${f}`);
      if (x.value !== '待确认') assert.ok(x.source, `${id}.${f} 有值必须有来源`);
    }
  }
});

test('采购清单能列出这 4 种', () => {
  const merged = { meta: base.meta, flowers: { ...base.flowers, ...pilot.flowers } };
  setFlowerData(merged);
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const stems = IDS.map((type, i) => ({ id: 'p' + i, type, color: PLANTS[type].colors[0], length: 20 }));
  const list = shoppingList(stems, PLANTS);
  const txt = JSON.stringify(list);
  for (const id of IDS) assert.ok(txt.includes(PLANTS[id].name), id);
  assert.equal(list.pendingCount, IDS.length);
});

test('每张贴图都有许可证记录，文件都在', () => {
  const files = new Set(readdirSync(new URL('public/pilot/textures', root)).filter(f => f.endsWith('.png')));
  const listed = new Set();
  for (const t of licenses.textures) {
    assert.ok(t.license, t.material);
    assert.ok(t.author, t.material);
    assert.ok(t.sourcePage, t.material);
    assert.ok(t.license === 'CC0 1.0' || t.license === 'Public domain', t.license);
    if (t.license === 'CC0 1.0') assert.match(t.licenseUrl, /creativecommons\.org\/publicdomain\/zero/);
    for (const f of t.files) {
      const name = f.split('/').pop();
      assert.ok(files.has(name), name);
      listed.add(name);
    }
  }
  for (const f of files) assert.ok(listed.has(f), `贴图 ${f} 没有许可证记录`);
});

test('能建出带叶子的网格（节点环境无贴图像素，几何仍在）', () => {
  for (const id of IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 3, PLANTS[id].colors[0]);
    assert.equal(g.userData.photo, true, id);
    assert.equal(g.userData.accent.length, 0, id);
    let verts = 0, photo = 0;
    g.traverse(o => {
      if (!o.isMesh) return;
      verts += o.geometry.attributes.position.count;
      const name = o.material?.name || '';
      if (name.endsWith('.png')) photo += o.geometry.attributes.position.count;
    });
    assert.ok(verts > 100, id);
    assert.ok(photo > 50, `${id} 应有照片叶面`);
    g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
});
