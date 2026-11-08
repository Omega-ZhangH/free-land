import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlant, isBuildColor, lilyModelOf, setPlantColor, setPlantQuality } from '../../src/plants.js';

const triangles = group => {
  let total = 0;
  group.traverse(o => { if (o.isMesh) total += o.geometry.index.count / 3; });
  return total;
};

test('百合颜色映射到三个精细模型', () => {
  assert.equal(lilyModelOf('#f2c84a'), 'manissa');
  assert.equal(lilyModelOf('#F4B6C8'), 'tabledance');
  assert.equal(lilyModelOf('#f7f5f2'), 'siberia');
  assert.equal(lilyModelOf('#ffff00'), 'manissa');
  assert.equal(lilyModelOf('#ff88aa'), 'tabledance');
  assert.equal(lilyModelOf('#ffffff'), 'siberia');
  assert.equal(lilyModelOf(''), 'manissa');
});

function meanPetal(group) {
  let r = 0, g = 0, b = 0, n = 0;
  group.traverse(o => {
    if (!o.isMesh || o.userData.lilyRole !== 'petal') return;
    const c = o.geometry.attributes.color.array;
    for (let i = 0; i < c.length; i += 3) { r += c[i]; g += c[i + 1]; b += c[i + 2]; n++; }
  });
  return { r: r / n, g: g / n, b: b / n };
}

test('百合构建是参数化一枝，不按颜色换成品种模型', () => {
  for (const color of ['#f2c84a', '#f4b6c8', '#f7f5f2']) {
    const g = buildPlant('lily', 48, 1, color);
    assert.equal(g.userData.lilyParametric, true);
    assert.equal(g.userData.lilyModel, undefined);
    assert.equal(g.userData.type, 'lily');
    assert.equal(g.userData.stats.flowers, 4);
    assert.equal(g.userData.stats.petals, 24);
    assert.equal(g.userData.lilyState.opening, 0.62);
    assert.equal(g.userData.headPoints.length, 4);
  }
});

test('百合换色改花瓣顶点色，材质仍是样板的白底', () => {
  const g = buildPlant('lily', 48, 1, '#f2c84a');
  const before = meanPetal(g);
  setPlantColor(g, '#d14b86');
  const after = meanPetal(g);
  assert.equal(g.userData.accent[0].color.getHexString(), 'ffffff');
  assert.ok(Math.abs(after.r - before.r) + Math.abs(after.g - before.g) + Math.abs(after.b - before.b) > 0.05);
});

test('百合三档画质保持三角形预算', () => {
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    const count = triangles(buildPlant('lily', 48, 1, '#f7f5f2'));
    assert.ok(count < 40000, String(count));
  }
  setPlantQuality(1);
});

test('百合换色不重建网格，普通玫瑰也不需要', () => {
  assert.equal(isBuildColor('lily', '#f2c84a'), false);
  assert.equal(isBuildColor('rose', '#9e1b2c'), false);
});
