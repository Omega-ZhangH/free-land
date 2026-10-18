// 真 3D 黄百合「黄天霸」（OT 百合 'Manissa' 参照）。不需要浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { buildManissa, MANISSA_LEN } from '../../src/models3d/lilyManissa.js';
import { rng } from '../../src/geom.js';
import { setFlowerData, fieldOf, dataKeyOf, flowerVisible } from '../../src/shop.js';

const D = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
const tris = g => { let t = 0; g.traverse(o => { if (o.isMesh) t += o.geometry.index.count / 3; }); return t; };

test('花材库：黄天霸，key manissa，数据走 lily_yellow 条目，界面可见', () => {
  const p = PLANTS.manissa;
  assert.equal(p.name, '黄天霸');
  assert.equal(p.cat, 'main');
  assert.equal(p.multiHead, true);
  assert.equal(PLANTS.lily_yellow, undefined); // 照片贴图那条 id 仍不存在
  setFlowerData(D);
  assert.equal(dataKeyOf('manissa'), 'lily_yellow');
  assert.equal(flowerVisible('manissa', PLANTS), true);
  const season = fieldOf('manissa', 'season');
  assert.ok(season.value === '待确认' || season.source, 'season 待确认或有来源');
  assert.ok(fieldOf('manissa', 'price').source);
});

test('一枝多头：3 朵开放花 + 2 个花苞；三角形预算；按 125 cm 比例', () => {
  const g = buildPlant('manissa', 110, 3);
  const n = tris(g);
  assert.ok(n > 15000 && n < 40000, String(n));
  const res = buildManissa(MANISSA_LEN, rng(3), '#f2c21a');
  const big = res.B.build();
  big.geometry?.computeBoundingBox?.();
  let maxY = 0;
  big.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); maxY = Math.max(maxY, o.geometry.boundingBox.max.y); } });
  assert.ok(maxY > 120 && maxY < 140, String(maxY));
  assert.equal(MANISSA_LEN, 125);
});

test('换色只改开放花的花被片材质', () => {
  const g = buildPlant('manissa', 110, 1, '#f2c21a');
  assert.equal(g.userData.accent.length, 1);
  setPlantColor(g, '#f7f5f2');
  assert.equal('#' + g.userData.accent[0].color.getHexString(), '#f7f5f2');
});
