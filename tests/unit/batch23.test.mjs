// 花材库第二、三批（batch23）：8 枝 CC0 扫描花材 —— 不需要浏览器的部分
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { SCAN_SPECS, isScanType } from '../../src/scan/scanStems.js';
import { PLANTS, CATS } from '../../src/plants.js';
import { setFlowerData, fieldOf, dataKeyOf, shoppingList } from '../../src/shop.js';
const root = new URL('../../', import.meta.url);
const D = JSON.parse(readFileSync(new URL('public/flower-data.json', root), 'utf8'));
const NEW = ['plum', 'pine', 'snowwillow', 'wheat', 'lotuspod_scan', 'pompon', 'statice_scan', 'foxtail'];

test('8 种扫描花材：注册为扫描类型、在花材库分类里、GLB 存在且不过大', () => {
  const cats = new Set(CATS.map(c => c[0]));
  for (const t of NEW) {
    assert.ok(isScanType(t), t);
    const p = PLANTS[t];
    assert.equal(p.tag, '3D 扫描', t); assert.ok(p.scan && cats.has(p.cat), t);
    assert.deepEqual(p.colorNames, ['扫描原色'], t);
    const sp = SCAN_SPECS[t];
    assert.ok(sp.neckY > 5 && sp.neckY < 60, t);
    const sz = statSync(new URL('public/' + sp.url, root)).size;
    assert.ok(sz > 100e3 && sz < 2.5e6, `${t} ${sz}`);
    const glb = readFileSync(new URL('public/' + sp.url, root));
    assert.equal(glb.toString('latin1', 0, 4), 'glTF');
    assert.ok(glb.toString('latin1').includes('"ikebanaScanStem"'), t);
  }
});

test('数据条目：每种都有（含别名），价格 / 季节为「待确认」，有值的字段都带来源', () => {
  setFlowerData(D);
  for (const t of NEW) {
    const k = dataKeyOf(t), e = D.flowers[k];
    assert.ok(e && e.inApp === true, t);
    if (e.batch23) assert.equal(fieldOf(t, 'price').value, '待确认', t);
    for (const f of ['season', 'price', 'vaseLife', 'care']) {
      const x = e[f]; assert.ok(x, `${t}.${f}`);
      if (x.value !== '待确认') assert.ok(x.source, `${t}.${f} 有值必须有来源`);
    }
    if (e.batch23) assert.equal(e.season.value, '待确认', `${t}：自然花期不当作上市季节`);
  }
});

test('采购清单：新花材能进清单', () => {
  setFlowerData(D);
  const stems = NEW.map((type, i) => ({ id: 'b' + i, type, color: PLANTS[type].colors[0], length: 10 }));
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const list = shoppingList(stems, PLANTS);
  const txt = JSON.stringify(list);
  for (const t of NEW) assert.ok(txt.includes(PLANTS[t].name), t);
});
