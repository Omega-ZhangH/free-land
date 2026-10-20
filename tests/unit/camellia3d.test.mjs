// 真 3D 山茶（src/models3d/camellia.js）：构建、三档三角形预算、换色、花头数
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { MODEL3D_TYPES } from '../../src/model-detail.js';

const tris = g => {
  let n = 0;
  g.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return n;
};

test('山茶沿用原 id 与原颜色，走真 3D 模型并登记画质分档', () => {
  const p = PLANTS.camellia;
  assert.equal(p.name, '山茶');
  assert.equal(p.cat, 'main');
  assert.equal(p.defLen, 34);
  assert.deepEqual(p.colors, ['#b3222f', '#e0566e', '#f3b3c0', '#f6f1e6']);
  assert.ok(MODEL3D_TYPES.includes('camellia'));
  assert.ok(QUALITY_TYPES.has('camellia'));
});

test('三档都能构建，三角形在预算内且高 > 中 > 低', () => {
  const n = {};
  for (const [q, tier, cap] of [[1, 'high', 35000], [0.85, 'medium', 30000], [0.6, 'low', 22000]]) {
    setPlantQuality(q);
    const g = buildPlant('camellia', 34, 3);
    assert.equal(g.userData.detailTier, tier);
    n[tier] = tris(g);
    assert.ok(n[tier] > 5000 && n[tier] <= cap, `${tier} ${n[tier]}`);
  }
  setPlantQuality(1);
  assert.ok(n.high > n.medium && n.medium > n.low, JSON.stringify(n));
});

test('1 朵开放花 + 1–2 个花苞，三轮花瓣，有雄蕊团', () => {
  const g = buildPlant('camellia', 34, 1);
  const s = g.userData.stats;
  assert.equal(s.open, 1);
  assert.ok(s.buds >= 1 && s.buds <= 2, String(s.buds));
  assert.equal(s.petals, 20);
  assert.ok(s.stamens >= 24);
  assert.ok(g.userData.headR > 3 && g.userData.headR < 8);
  assert.ok(g.userData.head.y > 30, String(g.userData.head.y));
});

test('换色：四个原颜色都生效（花瓣材质 color 与 emissive）', () => {
  for (const c of PLANTS.camellia.colors) {
    const g = buildPlant('camellia', 34, 2);
    setPlantColor(g, c);
    assert.equal('#' + g.userData.accent[0].color.getHexString(), c);
  }
});

test('花头缩放：head 与 headR 随 headScale 变化', () => {
  const a = buildPlant('camellia', 34, 2, null, 1), b = buildPlant('camellia', 34, 2, null, 1.5);
  assert.ok(b.userData.headR > a.userData.headR * 1.3, `${a.userData.headR} ${b.userData.headR}`);
});
