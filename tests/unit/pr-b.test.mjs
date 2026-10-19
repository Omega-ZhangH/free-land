// PR-B：多头百合逐朵花头点（P1-1）、新花材物理参数（P0-4）、文案（P0-5）、细分档位（#13 接口）、固定花色（P2-6）
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, buildPlant } from '../../src/plants.js';
import { PHYS, PHYS_PENDING, physEstimated } from '../../src/physics.js';
import { buildManissaPlant } from '../../src/models3d/lilyManissa.js';
import { buildTabledancePlant } from '../../src/models3d/lilyTabledance.js';
import { buildSiberiaPlant } from '../../src/models3d/lilySiberia.js';
import { buildRoseCutPlant } from '../../src/models3d/roseCut.js';

const LILIES = ['manissa', 'tabledance', 'siberia', 'siberia_double'];
const NEW_TYPES = [...LILIES, 'rose_cut'];
const BUILDERS = {
  manissa: buildManissaPlant,
  tabledance: buildTabledancePlant,
  siberia: buildSiberiaPlant,
  siberia_double: buildSiberiaPlant,
  rose_cut: buildRoseCutPlant,
};
// 与 PR #13 的 modelDetail() 同形
const DETAIL = {
  high: { tier: 'high', petalScale: 1, leafScale: 1, castShadowSmall: true, sharePetalMaterial: true },
  medium: { tier: 'medium', petalScale: 0.85, leafScale: 0.75, castShadowSmall: true, sharePetalMaterial: true },
  low: { tier: 'low', petalScale: 0.65, leafScale: 0.5, castShadowSmall: false, sharePetalMaterial: true },
};
const tris = g => {
  let n = 0;
  g.traverse(o => {
    if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};

test('P1-1 多头百合：逐朵花头点，花头点取最高一朵，不落在主茎上', () => {
  for (const t of LILIES) for (const [len, seed, hs] of [[110, 1, 1], [80, 7, 1], [95, 3, 1.5]]) {
    const g = buildPlant(t, len, seed, null, hs);
    const { head, headR, headPoints } = g.userData;
    assert.equal(headPoints.length, g.userData.stats.open, `${t} 开放花数`);
    assert.equal(headPoints.length, { manissa: 3, tabledance: 3, siberia: 5, siberia_double: 3 }[t]);
    const maxY = Math.max(...headPoints.map(h => h.p.y));
    const nearest = headPoints.reduce((a, b) => (b.p.distanceTo(head) < a.p.distanceTo(head) ? b : a));
    assert.ok(head.distanceTo(nearest.p) < nearest.r, `${t} 花头点在某朵花的半径内`);
    assert.ok(Math.abs(head.y - maxY) < 1.5 * hs, `${t} 花头点 = 最高的一朵`);
    assert.ok(Math.hypot(head.x, head.z) > 2, `${t} 花头点离开主茎`);
    assert.ok(headR < 16 && headR > 5, `${t} 花头半径按单朵花`);
  }
});

test('P0-4 物理参数：非扫描、非照片花材都有 PHYS，或显式列入 PHYS_PENDING；新花材标估计', () => {
  for (const [k, p] of Object.entries(PLANTS)) {
    if (p.photo) continue;
    assert.ok(PHYS[k] || PHYS_PENDING.has(k), `${k} 缺物理参数`);
  }
  for (const t of NEW_TYPES) {
    assert.equal(PHYS[t]?.est, true, `${t} est`);
    assert.ok(physEstimated(t));
  }
  assert.equal(physEstimated('rose'), false);
});

test('P0-5 文案：花苞数与模型一致，不串品种', () => {
  for (const t of LILIES) {
    const g = buildPlant(t, 110, 1);
    const note = PLANTS[t].note;
    assert.ok(note.includes(`${g.userData.stats.buds} 个花苞`), `${t}: ${note}`);
    assert.ok(note.includes(`${g.userData.stats.open} 朵开放花`), `${t}: ${note}`);
  }
  for (const t of ['tabledance', 'siberia', 'siberia_double']) {
    assert.ok(!/黄百合|黄天霸/.test(PLANTS[t].note), t);
  }
  assert.ok(!/\bOT\b/.test(PLANTS.siberia.note));
  assert.ok(PLANTS.siberia.note.includes('橙红'));
});

test('细分档位：低 < 中 < 高；不传 detail 等于高档；低档小叶不投阴影', () => {
  for (const t of NEW_TYPES) {
    const build = d => BUILDERS[t](t, undefined, 1, undefined, d);
    const none = tris(build(undefined)), hi = tris(build(DETAIL.high)), mid = tris(build(DETAIL.medium)), low = tris(build(DETAIL.low));
    assert.equal(none, hi, `${t} 缺省 = 高档`);
    assert.ok(low < mid && mid < hi, `${t} ${low} < ${mid} < ${hi}`);
    const g = build(DETAIL.low);
    assert.equal(g.userData.detailTier, 'low');
    let off = 0;
    g.traverse(o => { if (o.isMesh && !o.castShadow) off++; });
    assert.ok(off > 0, `${t} 低档有不投阴影的小件`);
    let offHi = 0;
    build(DETAIL.high).traverse(o => { if (o.isMesh && !o.castShadow) offHi++; });
    assert.equal(offHi, 0, `${t} 高档全部投阴影`);
  }
});

test('P2-6 品种百合固定花色', () => {
  for (const t of LILIES) assert.equal(PLANTS[t].fixedColor, true, t);
  assert.ok(!PLANTS.rose_cut.fixedColor);
});

test('P2-3 / P2-4 数据：tabledance、siberia_double 单列条目；多头百合按头数取价', async () => {
  const { readFileSync } = await import('node:fs');
  const { setFlowerData, fieldOf, dataKeyOf, tierOf, flowerData } = await import('../../src/shop.js');
  const D = JSON.parse(readFileSync(new URL('../../public/flower-data.json', import.meta.url), 'utf8'));
  setFlowerData(D);
  for (const t of ['tabledance', 'siberia_double']) {
    assert.equal(dataKeyOf(t), t);
    assert.ok(D.flowers[t].cardNote.includes('不共用'), t);
    for (const k of ['season', 'price']) assert.equal(fieldOf(t, k).value, '待确认', `${t}.${k}`);
    assert.ok(fieldOf(t, 'vaseLife').source.startsWith('https://extension.umd.edu/'), t);
  }
  // 每个有值的字段都有来源
  for (const [id, e] of Object.entries(D.flowers)) for (const k of ['season', 'price', 'vaseLife', 'care']) {
    if (e[k].value !== '待确认') assert.ok(e[k].source, `${id}.${k} 有值但没来源`);
  }
  assert.equal(PLANTS.manissa.headCount, 6);
  assert.deepEqual(tierOf(flowerData().flowers.lily_yellow.price, PLANTS.manissa), [4.3, 5.3]);
  assert.equal(tierOf(flowerData().flowers.rose.price, PLANTS.rose), null);
});
