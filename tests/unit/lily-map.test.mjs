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

test('百合构建使用正确模型和花头统计', () => {
  for (const [color, model, open] of [['#f2c84a', 'manissa', 3], ['#f4b6c8', 'tabledance', 3], ['#f7f5f2', 'siberia', 5]]) {
    const g = buildPlant('lily', 48, 1, color);
    assert.equal(g.userData.lilyModel, model);
    assert.equal(g.userData.type, 'lily');
    assert.equal(g.userData.stats.open, open);
    assert.ok(g.userData.headPoints?.length);
  }
});

test('百合换色更新开放花材质', () => {
  const g = buildPlant('lily', 48, 1, '#f2c84a');
  setPlantColor(g, '#d14b86');
  assert.equal(g.userData.accent[0].color.getHexString(), 'd14b86');
});

test('百合三档画质保持三角形预算', () => {
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    const count = triangles(buildPlant('lily', 48, 1, '#f7f5f2'));
    assert.ok(count < 40000, String(count));
  }
  setPlantQuality(1);
});

test('百合颜色需要重建，普通玫瑰不需要', () => {
  assert.equal(isBuildColor('lily', '#f2c84a'), true);
  assert.equal(isBuildColor('rose', '#9e1b2c'), false);
});
