// P1-4：细分接口与三角形预算。模型文件尚未读取 detail，这里只锁调用侧。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { modelDetail, triangleBudgetDecision, TRIANGLE_BUDGET, TRIANGLE_BUDGET_STATUS, MODEL3D_TYPES } from '../../src/model-detail.js';
import { buildPlant, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';

test('不传参数等于全细节', () => {
  const d = modelDetail();
  assert.equal(d.tier, 'high');
  assert.equal(d.quality, 1);
  assert.equal(d.petalScale, 1);
  assert.equal(d.leafScale, 1);
  assert.equal(d.castShadowSmall, true);
  assert.equal(d.sharePetalMaterial, true);
  assert.deepEqual(modelDetail(1).tier, 'high');
  assert.equal(modelDetail(0.85).tier, 'medium');
  assert.equal(modelDetail(0.85).leafScale, 0.75);
  assert.equal(modelDetail(0.85).petalScale, 0.85);
  assert.equal(modelDetail(0.6).tier, 'low');
  assert.equal(modelDetail(0.6).leafScale, 0.5);
  assert.equal(modelDetail(0.6).petalScale, 0.65);
  assert.equal(modelDetail(0.6).castShadowSmall, false);
  assert.equal(modelDetail(Number.NaN).tier, 'high');
});

test('buildPlant 把当前画质的 detail 交给四个新模型，并记在 userData 上', () => {
  assert.deepEqual([...MODEL3D_TYPES], ['rose_cut', 'manissa', 'tabledance', 'siberia', 'siberia_double', 'reed', 'rattan', 'bamboo', 'branch', 'plumtwig', 'lotus', 'driedreed', 'bunnytail', 'carnation', 'camellia', 'orchid', 'ruiyundian_white', 'ruiyundian_pink', 'eucalyptus', 'aspidistra', 'orchidleaf', 'needlesprig', 'spider_chrysanthemum', 'lotus_bud', 'amaranthus_green', 'gentian', 'scabiosa_pod', 'weeping_sprig', 'white_spray', 'monstera_l', 'monstera_m', 'monstera_s']);
  for (const t of MODEL3D_TYPES) assert.ok(QUALITY_TYPES.has(t), t);
  setPlantQuality(1);
  for (const t of MODEL3D_TYPES) {
    const g = buildPlant(t, 36, 2, '#f4efe2');
    assert.equal(g.userData.modelDetail.tier, 'high', t);
    assert.equal(g.userData.modelDetail.leafScale, 1, t);
    assert.ok(g.userData.head, t);
    g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
  setPlantQuality(0.6);
  const low = buildPlant('rose_cut', 36, 2, '#9e1b2c');
  assert.equal(low.userData.modelDetail.tier, 'low');
  assert.equal(low.userData.modelDetail.castShadowSmall, false);
  setPlantQuality(1);
});

test('三角形预算：自动画质降一档，手动画质只提示', () => {
  assert.equal(TRIANGLE_BUDGET, 450_000);
  assert.match(TRIANGLE_BUDGET_STATUS, /暂定，待真机校准/);
  assert.equal(triangleBudgetDecision({ triangles: TRIANGLE_BUDGET, quality: 'high', qualityAuto: true }).action, 'none');
  const down = triangleBudgetDecision({ triangles: TRIANGLE_BUDGET + 1, quality: 'high', qualityAuto: true });
  assert.equal(down.action, 'downgrade');
  assert.equal(down.tier, 'medium');
  assert.match(down.message, /中画质/);
  assert.equal(triangleBudgetDecision({ triangles: 800_000, quality: 'medium', qualityAuto: true }).tier, 'low');
  const warn = triangleBudgetDecision({ triangles: 800_000, quality: 'high', qualityAuto: false });
  assert.equal(warn.action, 'warn');
  assert.match(warn.message, /暂定，待真机校准/);
  assert.equal(triangleBudgetDecision({ triangles: 800_000, quality: 'low', qualityAuto: true, warned: true }).action, 'none');
});
