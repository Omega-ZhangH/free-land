// 模板插花参数（src/app/arrange.js）纯函数单测
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArrange, pickArrange, depthFor, hasFace, faceDir, yawPitchOf, drapeTargetY, solveDecreasing, ARRANGE_KEYS } from '../../src/app/arrange.js';

test('未设置任何字段：不产生任何键（老作品 / 现有模板不变）', () => {
  assert.deepEqual(pickArrange({ len: 1, tilt: 10, rot: 0, mat: 'rose' }), {});
  assert.deepEqual(pickArrange(undefined), {});
  assert.deepEqual(pickArrange({ headScale: 1, drape: false, depth: null, faceYaw: '' }), {});
});
test('depth：夹到 0–60，0.5 一档；depthFor 夹到器皿内深 −1', () => {
  assert.equal(pickArrange({ depth: 12.3 }).depth, 12.5);
  assert.equal(pickArrange({ depth: -3 }).depth, 0);
  assert.equal(pickArrange({ depth: 999 }).depth, 60);
  assert.equal(depthFor({ depth: 30 }, 20), 19);
  assert.equal(depthFor({}, 20), 0);
});
test('faceYaw / facePitch：方位归到 ±180，仰角夹到 ±90；方向向量与反算一致', () => {
  assert.deepEqual(pickArrange({ faceYaw: 270, facePitch: 120 }), { faceYaw: -90, facePitch: 90 });
  assert.ok(hasFace({ faceYaw: 0 })); assert.ok(!hasFace({}));
  const d = faceDir(45, 45); // 观众左上
  assert.ok(d[0] < 0 && d[1] > 0 && d[2] > 0);
  const r = yawPitchOf(d); assert.ok(Math.abs(r.yaw - 45) < 1e-9 && Math.abs(r.pitch - 45) < 1e-9);
  assert.deepEqual(faceDir(0, 0).map(x => +x.toFixed(9)), [0, 0, 1]); // 正对观众
});
test('drape：只有 drape === true 才生效；drapeDepth 默认 0.6、夹到 0.05–1', () => {
  assert.deepEqual(pickArrange({ drape: true }), { drape: true, drapeDepth: 0.6 });
  assert.deepEqual(pickArrange({ drape: 'yes', drapeDepth: 0.3 }), {});
  assert.equal(pickArrange({ drape: true, drapeDepth: 5 }).drapeDepth, 1);
  assert.equal(drapeTargetY({ drapeDepth: 0.6 }, 30), 18);
});
test('headScale：0.5–2，0.05 一档；1 视为未设置', () => {
  assert.equal(pickArrange({ headScale: 1.8 }).headScale, 1.8);
  assert.equal(pickArrange({ headScale: 9 }).headScale, 2);
  assert.equal(pickArrange({ headScale: 0.1 }).headScale, 0.5);
  assert.equal(pickArrange({ headScale: 1 }).headScale, undefined);
});
test('solveDecreasing：单调递减函数求根', () => {
  const x = solveDecreasing(c => 100 - c, 40); assert.ok(Math.abs(x - 60) < 1e-3);
  assert.equal(solveDecreasing(c => 10, 40), 0);
  assert.deepEqual(ARRANGE_KEYS, ['depth', 'faceYaw', 'facePitch', 'drape', 'drapeDepth', 'headScale']);
});
