// 真 3D 马蹄莲（src/models3d/calla.js）：构建、三档三角形预算、换色、花头缩放、形态计数
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality } from '../../src/plants.js';
import { CALLA, buildCallaPlant } from '../../src/models3d/calla.js';

const COLORS = ['#f6f3ee', '#f2d056', '#f0a0c0', '#8e5aaf', '#7a1e3a'];
const triangles = (g) => {
  let n = 0;
  g.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; });
  return n;
};
const meshByRole = (g, role) => {
  let hit = null;
  g.traverse((o) => { if (!hit && o.isMesh && o.material?.userData?.role === role) hit = o; });
  return hit;
};

test('马蹄莲沿用原 id、颜色与默认枝长，标为精细建模', () => {
  assert.ok(CALLA.calla);
  assert.deepEqual(PLANTS.calla.colors, COLORS);
  assert.deepEqual(PLANTS.calla.colorNames, ['白色', '黄色', '粉色', '紫色', '酒红']);
  assert.equal(PLANTS.calla.defLen, 52);
  assert.equal(PLANTS.calla.tag, '精细建模');
});

test('构建不报错：所有网格挂在根上（物理弯曲可用），顶点有限', () => {
  for (const seed of [1, 3, 7, 42]) {
    const g = buildPlant('calla', 52, seed, COLORS[0]);
    assert.equal(g.userData.flattened, true);
    g.traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.parent, g);
      for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    });
  }
});

test('形态：单片佛焰苞 + 一根肉穗 + 无叶茎，一个花头', () => {
  const raw = buildCallaPlant('calla', 52, 3, COLORS[0]);
  assert.equal(raw.userData.heads.length, 1);
  assert.deepEqual(
    { spathes: raw.userData.stats.spathes, spadix: raw.userData.stats.spadix, leaves: raw.userData.stats.leaves },
    { spathes: 1, spadix: 1, leaves: 0 },
  );
  const g = buildPlant('calla', 52, 3, COLORS[0]);
  assert.ok(meshByRole(g, 'petal'));
  assert.ok(meshByRole(g, 'spadix'));
  assert.ok(meshByRole(g, 'stem'));
});

test('三档画质三角形在预算内且逐档递减', () => {
  const counts = {};
  try {
    for (const [tier, q, cap] of [['high', 1, 35000], ['medium', 0.85, 30000], ['low', 0.6, 22000]]) {
      setPlantQuality(q);
      const g = buildPlant('calla', 52, 3, COLORS[0]);
      counts[tier] = triangles(g);
      assert.equal(g.userData.modelDetail.tier, tier);
      assert.ok(counts[tier] <= cap && counts[tier] >= 4000, `${tier} ${counts[tier]}`);
    }
  } finally {
    setPlantQuality(1);
  }
  assert.ok(counts.high > counts.medium && counts.medium > counts.low, JSON.stringify(counts));
});

test('5 个颜色都能切：只改佛焰苞，肉穗和茎颜色不变', () => {
  const g = buildPlant('calla', 52, 3, COLORS[0]);
  const spadix = meshByRole(g, 'spadix').material.color.getHex();
  const stem = g.userData.stemMat.color.getHex();
  for (const c of COLORS) {
    setPlantColor(g, c);
    assert.equal('#' + g.userData.accent[0].color.getHexString(), c);
    assert.equal('#' + meshByRole(g, 'petal').material.color.getHexString(), c);
    assert.equal(meshByRole(g, 'spadix').material.color.getHex(), spadix);
    assert.equal(g.userData.stemMat.color.getHex(), stem);
  }
  // 构建时传入的颜色同样生效
  for (const c of COLORS) assert.equal('#' + buildPlant('calla', 52, 5, c).userData.accent[0].color.getHexString(), c);
});

test('花头缩放放大花头、茎长不变', () => {
  const a = buildPlant('calla', 52, 3, COLORS[0]);
  const b = buildPlant('calla', 52, 3, COLORS[0], 1.6);
  assert.ok(b.userData.headR > a.userData.headR * 1.4);
  assert.ok(b.userData.bbox.max[1] > a.userData.bbox.max[1] + 2);
  assert.equal(b.userData.bbox.min[1], a.userData.bbox.min[1]);
});

test('高度按真实尺寸：花头高出枝长约 6–16 cm', () => {
  for (const len of [40, 52, 70]) {
    const top = buildPlant('calla', len, 3, COLORS[0]).userData.bbox.max[1];
    assert.ok(top >= len + 6 && top <= len + 16, `${len}: ${top}`);
  }
});
