// v3.1 合并检查：新花材在宿主 buildPlant 下压平 / 花头缩放；作品格式保留 headScale / 插点 / 双色；别名与养护文案；不显示价格
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const { PLANTS, BASE_PLANTS, buildPlant } = await import('../../src/plants.js');
const { FLOWERS } = await import('../../src/flowers-next.js');
const { validateWork } = await import('../../src/app/workformat.js');
const shop = await import('../../src/shop.js');
const { FEATURES } = await import('../../src/features.js');
const NEW = ['lily', 'mrose', 'carnation', 'daisy', 'sprayrose', 'bird', 'calla'];

test('PLANTS = 17 原有 + 7 新花材，键不冲突', () => {
  assert.equal(Object.keys(BASE_PLANTS).length, 17);
  for (const k of NEW) { assert.ok(FLOWERS[k], k); assert.ok(!BASE_PLANTS[k], k); assert.ok(PLANTS[k], k); }
  assert.ok(PLANTS.eucalyptus, '模型 key eucalyptus 不改');
});
test('新花材经宿主 buildPlant：网格全部直接挂在根上（形变只烘焙本地矩阵），花头半径随 headScale', () => {
  for (const k of NEW) {
    const g1 = buildPlant(k, FLOWERS[k].defLen, 3, FLOWERS[k].colors[0], 1);
    const g2 = buildPlant(k, FLOWERS[k].defLen, 3, FLOWERS[k].colors[0], 1.6);
    for (const g of [g1, g2]) {
      // 精细 3D 模型（userData.detailTier，如百合 / 玫瑰）由 Builder 直接产出根下网格，不经 flattenPlant，所以没有 flattened 标记；网格在根上仍逐项检查
      if (!g.userData.detailTier) assert.ok(g.userData.flattened, k);
      g.traverse(o => { if (o.isMesh) assert.equal(o.parent, g, `${k}: 网格不在根上`); });
      g.traverse(o => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v), k); });
      assert.ok(g.userData.head && Number.isFinite(g.userData.headR), k);
    }
    assert.ok(g2.userData.headR > g1.userData.headR * 1.4, `${k}: 花头没有放大`);
  }
});
test('作品格式：保留 headScale（钳 0.5–2，1 不写）、插点、调色板预设 id；非法值丢弃', () => {
  const ctx = { vessels: { bamboo: {}, suiban: {} }, plants: PLANTS, templates: {}, lights: {} };
  const w = validateWork({ vessel: 'suiban', stems: [
    { type: 'mrose', color: 'bicolour', headScale: 1.83, ins: { mech: 'kenzan', x: 1, z: -0.5, depth: 1.2 } },
    { type: 'lily', color: 'bicolour', headScale: 9, ins: { mech: 'warp', x: 1, z: 0, depth: 1 } },
    { type: 'calla', headScale: 1 },
  ] }, ctx);
  assert.equal(w.stems[0].color, 'bicolour'); assert.equal(w.stems[0].headScale, 1.85);
  assert.deepEqual(w.stems[0].ins, { mech: 'kenzan', x: 1, z: -0.5, depth: 1.2 });
  assert.equal(w.stems[1].color, PLANTS.lily.colors[0]); assert.equal(w.stems[1].headScale, 2); assert.equal(w.stems[1].ins, undefined);
  assert.equal(w.stems[2].headScale, undefined);
});
test('别名与 Codex 别名定稿：多色玫瑰 → 斗南玫瑰、鹤望兰 → strelitzia；尤加利养护文案 = 圆叶尤加利；待确认显示「待确认」', () => {
  const D = JSON.parse(read('public/flower-data.json'));
  shop.setFlowerData(D);
  shop.setCareCopy(JSON.parse(read('public/care-copy.json')));
  assert.equal(shop.dataKeyOf('mrose'), 'rose'); assert.equal(shop.dataKeyOf('bird'), 'strelitzia'); assert.equal(shop.dataKeyOf('eucalyptus'), 'eucalyptus');
  assert.deepEqual(shop.fieldOf('mrose', 'care'), shop.fieldOf('rose', 'care'));
  assert.equal(shop.careCopyOf('eucalyptus').copyId, 'eucalyptus_round');
  assert.ok(shop.careCopyOf('eucalyptus').flag, '保留 flag');
  assert.equal(shop.careCopyOf('daisy'), null, '雏菊不套用小菊文案');
  const html = shop.infoHTML('eucalyptus', PLANTS);
  assert.match(html, /养护要点/); assert.match(html, /尤加利（银元）[^]*待确认/);
  assert.match(shop.infoHTML('lily', PLANTS), /待确认/);
  assert.match(shop.infoHTML('mrose', PLANTS), /斗南玫瑰/);
});
test('不显示价格：showPrices=false 时信息卡与采购清单都没有价格', () => {
  assert.equal(FEATURES.showPrices, false);
  const html = NEW.map(k => shop.infoHTML(k, PLANTS)).join('');
  assert.doesNotMatch(html, /参考价|¥|元\/枝|data-field="price"/);
});
test('养护文案：原文与来源原样（与仓库内 ikebana-codex 快照 care-copy.json 一致）', () => {
  // 读仓库内快照（scripts/build_care_copy.py 的默认输入），不依赖仓库外的 /workspace/ikebana-codex
  const src = JSON.parse(read('data/sources/ikebana-codex/care-copy.json'));
  const C = JSON.parse(read('public/care-copy.json'));
  for (const [k, e] of Object.entries(C.entries)) {
    assert.equal(e.text, src[e.copyId].text, k); assert.equal(e.flag, src[e.copyId].flag, k);
    assert.deepEqual(e.sources.map(s => s.url), src[e.copyId].sources, k);
  }
});
