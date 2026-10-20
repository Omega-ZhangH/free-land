// 斗南玫瑰（rose）精细 3D：结构、三档三角形预算、换色、花头缩放、枝长
import test from 'node:test';
import assert from 'node:assert/strict';
const { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } = await import('../../src/plants.js');

const triangles = g => { let n = 0; g.traverse(o => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const BUDGET = { 1: 35000, 0.85: 30000, 0.6: 22000 };
const maxY = g => { let y = -Infinity; g.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); y = Math.max(y, o.geometry.boundingBox.max.y); } }); return y; };

test('斗南玫瑰：卡片数据不变，构建走精细模型', () => {
  assert.equal(PLANTS.rose.name, '斗南玫瑰');
  assert.equal(PLANTS.rose.defLen, 32);
  assert.equal(PLANTS.rose.colors.length, 8);
  assert.ok(QUALITY_TYPES.has('rose'));
  const g = buildPlant('rose', 32, 3, '#9e1b2c');
  const s = g.userData.stats;
  assert.equal(g.userData.type, 'rose');
  assert.ok(s.petals >= 34 && s.petals <= 44, String(s.petals));
  assert.equal(s.sepals, 5);
  assert.ok(s.leaves >= 2, String(s.leaves));
  assert.equal(s.leaflets, s.leaves * 5);
  assert.ok(s.thorns <= 4);
});

test('斗南玫瑰：三档三角形在预算内', () => {
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    const n = triangles(buildPlant('rose', 32, 3, '#9e1b2c'));
    console.log(`rose q=${q} triangles=${n}`);
    assert.ok(n <= BUDGET[q] && n > 8000, `${q}: ${n}`);
  }
  setPlantQuality(1);
});

test('斗南玫瑰：网格都在根上、顶点有限', () => {
  const g = buildPlant('rose', 32, 3, '#9e1b2c');
  g.traverse(o => {
    if (!o.isMesh) return;
    assert.equal(o.parent, g);
    for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
  });
});

test('斗南玫瑰：8 色都能构建，换色只改花瓣', () => {
  for (const c of PLANTS.rose.colors) assert.ok(buildPlant('rose', 32, 3, c).userData.accent.length === 1, c);
  const g = buildPlant('rose', 32, 3, '#9e1b2c');
  const stem = g.userData.stemMat.color.getHex();
  setPlantColor(g, '#00ff00');
  assert.equal(g.userData.accent[0].color.getHex(), 0x00ff00);
  assert.equal(g.userData.stemMat.color.getHex(), stem);
});

test('斗南玫瑰：花头缩放 1.6 时 headR 放大', () => {
  const a = buildPlant('rose', 32, 3, '#9e1b2c', 1), b = buildPlant('rose', 32, 3, '#9e1b2c', 1.6);
  assert.ok(b.userData.headR > a.userData.headR * 1.4, `${a.userData.headR} → ${b.userData.headR}`);
});

test('斗南玫瑰：最高点跟随枝长，短枝也能建且叶子不进入口以下', () => {
  const y = maxY(buildPlant('rose', 32, 3, '#9e1b2c'));
  assert.ok(y >= 32 && y <= 40, String(y));
  const g = buildPlant('rose', 10, 3, '#9e1b2c');
  g.traverse(o => {
    if (o.isMesh && o.material.color && o.material.color.getHex() === 0x2c5428) {
      o.geometry.computeBoundingBox();
      assert.ok(o.geometry.boundingBox.min.y > 0, String(o.geometry.boundingBox.min.y));
    }
  });
});
