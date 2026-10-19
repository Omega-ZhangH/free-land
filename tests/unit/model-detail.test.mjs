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
export const QUALITY_TYPES = new Set(['rose_cut', 'manissa', 'tabledance', 'siberia', 'siberia_double', 'reed', 'rattan', 'bamboo', 'branch', 'lotus', 'driedreed', 'bunnytail', 'carnation', 'camellia', '#f4efe2', 'high', '#9e1b2c', 'low', '三角形预算：自动画质降一档，手动画质只提示', 'none', 'downgrade', 'medium', 'warn', ...MODEL3D_TYPES]);
