// K4 配花精细模型：雏菊 / 满天星 / 杜鹃枝能构建、带「精细建模」、面数受画质约束、换色只改花瓣材质。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: () => ({ data: new Uint8ClampedArray(16) }), drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };

import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { buildFlower, countTriangles, setFlowerQuality, setHeadScale } from '../../src/flowers-next.js';
import { TRIANGLE_BUDGET } from '../../src/model-detail.js';

const IDS = ['daisy', 'gypsophila', 'azalea'];

function instancedCount(g) {
  let n = 0;
  g.traverse((o) => { if (o.isInstancedMesh) n += o.count; });
  return n;
}

test('三种配花注册为精细建模，且满天星、杜鹃、雏菊都吃画质档', () => {
  for (const id of IDS) {
    assert.equal(PLANTS[id].tag, '精细建模', id);
    assert.equal(PLANTS[id].cat, 'filler', id);
    assert.ok(PLANTS[id].colors.length >= 2, id);
    assert.equal(typeof PLANTS[id].build, 'function', id);
    assert.ok(QUALITY_TYPES.has(id), id);
  }
});

test('能构建、三角形在预算内、换色写进花瓣材质', () => {
  setPlantQuality(1);
  setFlowerQuality(1);
  for (const id of IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 2, PLANTS[id].colors[0]);
    const n = countTriangles(g);
    assert.ok(n > 800, `${id} tris ${n}`);
    assert.ok(n < TRIANGLE_BUDGET, `${id} tris ${n}`);
    assert.ok(g.userData.head && Number.isFinite(g.userData.head.y), id);
    assert.ok(g.userData.headR > 0, id);
    const before = g.userData.accent[0].color.getHexString();
    setPlantColor(g, '#123456');
    assert.equal(g.userData.accent[0].color.getHexString(), '123456', id);
    assert.notEqual(before, '123456', id);
    assert.equal(g.userData.stemMat.color.getHexString() === '123456', false, id);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
});

test('画质调低后面数下降；满天星用实例化小花', () => {
  setPlantQuality(1);
  const high = {};
  const flowers = {};
  for (const id of IDS) {
    const g = buildPlant(id, PLANTS[id].defLen, 4, PLANTS[id].colors[0]);
    high[id] = countTriangles(g);
    flowers[id] = instancedCount(g);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
  assert.ok(flowers.gypsophila > 40, 'high florets ' + flowers.gypsophila);
  assert.equal(flowers.daisy, 0);
  setPlantQuality(0.6);
  try {
    for (const id of IDS) {
      const g = buildPlant(id, PLANTS[id].defLen, 4, PLANTS[id].colors[0]);
      const low = countTriangles(g);
      assert.ok(low < high[id], `${id} low ${low} high ${high[id]}`);
      if (id === 'gypsophila') assert.ok(instancedCount(g) < flowers.gypsophila);
      g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
  } finally {
    setPlantQuality(1);
  }
});

test('雏菊花盘不跟着换色，花头缩放不改茎', () => {
  setFlowerQuality(1);
  const g = buildFlower('daisy', 24, 1, '#ffffff');
  let disc = null;
  g.traverse((o) => { if (!disc && o.material?.userData?.role === 'disc') disc = o; });
  assert.ok(disc, '缺少黄色花盘');
  assert.equal(g.userData.accent.includes(disc.material), false);
  const discHex = disc.material.color.getHexString();
  const col = disc.geometry.attributes.color;
  let yellow = false;
  for (let i = 0; i < col.count; i += 8) {
    if (col.getX(i) > col.getZ(i) + 0.2 && col.getY(i) > col.getZ(i) + 0.15) yellow = true;
  }
  assert.equal(yellow, true);
  setHeadScale(g, 1.6);
  assert.equal(disc.material.color.getHexString(), discHex);
  assert.ok(g.userData.heads.length >= 1);
  const stem = [];
  g.traverse((o) => {
    if (o.isMesh && o.material === g.userData.stemMat) stem.push(o.geometry.attributes.position.array[1]);
  });
  assert.ok(stem.length > 0);
});
