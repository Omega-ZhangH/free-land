// 真 3D 样品（玫瑰 / 百合）：9 种变体都能建、花瓣有厚度、换色只改材质、三角形预算。不需要浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor } from '../../src/plants.js';
import { buildSample3D, STATES, ORIENTS, triCount } from '../../src/models3d/index.js';

test('花材库登记：rose3d / lily3d，不进随机挑战（sample3d 标记）', () => {
  for (const k of ['rose3d', 'lily3d']) {
    assert.ok(PLANTS[k], k);
    assert.equal(PLANTS[k].sample3d, true);
    assert.equal(PLANTS[k].cat, 'main');
  }
  // 程序建模的原有玫瑰 / 百合不变
  assert.equal(PLANTS.rose.sample3d, undefined);
  assert.equal(PLANTS.lily.sample3d, undefined);
});

test('每种 9 个变体都能建，且在三角形预算内', () => {
  for (const t of ['rose3d', 'lily3d']) for (const s of STATES) for (const o of ORIENTS) {
    const g = buildSample3D(t, { state: s, orient: o, seed: 2 });
    const n = triCount(g);
    assert.ok(n > 3000 && n < 25000, `${t} ${s} ${o} ${n}`);
    assert.equal(g.userData.accent.length, 1);
    const box = new THREE.Box3().setFromObject(g);
    assert.ok(box.max.y > 15, `${t} ${s} ${o} 高度`);
  }
});

test('朝向不同，花头位置不同；垂头时花头低于茎顶弯折处', () => {
  for (const t of ['rose3d', 'lily3d']) {
    const f = buildSample3D(t, { orient: 'front' }).userData.head;
    const sd = buildSample3D(t, { orient: 'side' }).userData.head;
    const n = buildSample3D(t, { orient: 'nod' }).userData.head;
    assert.ok(f.z > 0.5, `${t} front 朝 +Z`);
    assert.ok(sd.x > 0.5, `${t} side 朝 +X`);
    assert.ok(n.y < f.y, `${t} nod 低头`);
  }
});

test('花瓣有厚度：花瓣材质网格里正反两面顶点都在', () => {
  const g = buildSample3D('rose3d', { state: 'full' });
  const pm = g.userData.accent[0];
  let mesh = null;
  g.traverse(o => { if (o.isMesh && o.material === pm) mesh = o; });
  assert.ok(mesh);
  // 正反两面的法线方向相反：法线点积为负的顶点对占相当比例
  const nrm = mesh.geometry.attributes.normal;
  let pos = 0, neg = 0;
  const ref = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  for (let i = 0; i < nrm.count; i++) { v.fromBufferAttribute(nrm, i); v.dot(ref) >= 0 ? pos++ : neg++; }
  assert.ok(pos > nrm.count * 0.2 && neg > nrm.count * 0.2, `${pos}/${neg}`);
});

test('换色：同一模型，setPlantColor 只改花瓣材质颜色', () => {
  const g = buildPlant('rose3d', 32, 1, '#c8334a');
  setPlantColor(g, '#f1e7d2');
  assert.equal('#' + g.userData.accent[0].color.getHexString(), '#f1e7d2');
});
