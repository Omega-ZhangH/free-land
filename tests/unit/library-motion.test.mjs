import test from 'node:test';
import assert from 'node:assert/strict';
import { yaw, dolly, sway, lightPosition, windowOffset, pauseState, easeRamp, params, resolveMotionType } from '../../src/app/library-motion.js';

const D = Math.PI / 180;
test('相机只左右摆 10–15°，一个来回 20–30 秒，不转整圈', () => {
  assert.ok(params.period >= 20 && params.period <= 30);
  const v = Array.from({ length: 2401 }, (_, i) => yaw(i / 50));
  const max = Math.max(...v.map(Math.abs));
  assert.ok(max >= 10 * D && max <= 15 * D, `max=${max / D}`);
  assert.ok(Math.abs(yaw(0) - yaw(params.period)) < 1e-9);
  assert.ok(Math.abs(yaw(params.period / 4) - params.yawAmplitude) < 1e-9);
});
test('呼吸推拉 ±2% 以内', () => {
  for (let t = 0; t < 30; t += 0.3) assert.ok(Math.abs(dolly(t) - 1) <= 0.0201);
});
test('风摆：叶子幅度大于花头，各枝相位不同', () => {
  const amp = (leaf) => Math.max(...Array.from({ length: 600 }, (_, i) => Math.abs(sway(i / 50, 0, leaf))));
  assert.ok(amp(true) > amp(false) * 2);
  assert.ok(amp(false) < 1.5 * D && amp(true) < 3.5 * D);
  assert.notEqual(sway(1, 0, true), sway(1, 1.73, true));
});
test('窗光与窗格光缓慢移动', () => {
  assert.notDeepEqual(lightPosition(0), lightPosition(10));
  assert.ok(Math.abs(windowOffset(10) - windowOffset(0)) > 0.05);
  assert.ok(Math.abs(windowOffset(0) - windowOffset(params.lightPeriod)) < 1e-9);
});
test('按住即停，松手 3 秒后 1 秒内缓入', () => {
  assert.deepEqual(pauseState(100, { held: true, lastActive: 0 }), { paused: true, amp: 0 });
  assert.equal(pauseState(2.9, { lastActive: 0 }).amp, 0);
  assert.equal(pauseState(2.9, { lastActive: 0 }).paused, true);
  const mid = pauseState(3.5, { lastActive: 0 }).amp;
  assert.ok(mid > 0 && mid < 1);
  assert.equal(pauseState(4.1, { lastActive: 0 }).amp, 1);
  assert.equal(easeRamp(0.5), 0.5);
});
test('减少动态：完全不动', () => {
  assert.equal(yaw(6, true), 0); assert.equal(dolly(6, true), 1); assert.equal(sway(6, 1, true, true), 0);
  assert.equal(pauseState(999, { reduced: true }).amp, 0);
});

test('动态卡片类型优先使用 motionType', () => {
  assert.equal(resolveMotionType({ dataset: { motionType: 'twlily', type: 'rose' } }), 'twlily');
  assert.equal(resolveMotionType({ dataset: { type: 'rose' } }), 'rose');
});
