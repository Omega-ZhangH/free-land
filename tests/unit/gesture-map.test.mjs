// 直接手势 → 花枝参数映射（纯函数）
import test from 'node:test';
import assert from 'node:assert/strict';
import { stemT, classifyZone, tiltRotFromDir, pinchToBend, twistToRot, shiftDragToRot, wheelHeightStep, wheelToBend, wrapDeg } from '../../src/app/gesture-map.js';

test('按下位置投影到入口→花头连线', () => {
  assert.equal(stemT([0, 10, 0], [0, 0, 0], [0, 20, 0]), 0.5);
  assert.equal(stemT([5, 20, 0], [0, 0, 0], [0, 20, 0]), 1);
  assert.equal(stemT([0, 0, 0], [0, 0, 0], [0, 0, 0]), 1);
});
test('分区：花头 = 倾斜，底部 = 换插点，中段 = 高度，Shift = 朝向', () => {
  assert.equal(classifyZone(0.9), 'tip');
  assert.equal(classifyZone(0.1), 'move');
  assert.equal(classifyZone(-0.2), 'move');
  assert.equal(classifyZone(0.5), 'height');
  assert.equal(classifyZone(0.9, { shift: true }), 'twist');
});
test('花头方向 → 倾斜 + 朝向，并受最大倾斜限制', () => {
  assert.deepEqual(tiltRotFromDir([0, 1, 0], 85, 123), { tilt: 0, rot: 123 });
  const s = Math.SQRT1_2;
  assert.deepEqual(tiltRotFromDir([s, s, 0], 85), { tilt: 45, rot: 90 });
  assert.deepEqual(tiltRotFromDir([0, -1, 0], 60), { tilt: 60, rot: 0 });
  assert.equal(tiltRotFromDir([-s, s, 0], 85).rot, 270);
});
test('捏合：张开增加弯度、合拢减小，限制在范围内', () => {
  assert.equal(pinchToBend(0, 100, 100, -40, 60), 0);
  assert.equal(pinchToBend(0, 100, 200, -40, 60), 60);
  assert.equal(pinchToBend(10, 100, 50, -40, 60), -40);
  assert.equal(pinchToBend(10, 100, 141.42, -90, 90), 40);
  assert.equal(pinchToBend(5, 0, 10, -40, 60), 5);
});
test('双指旋转 / Shift 拖动 → 朝向（0–359 环绕）', () => {
  assert.equal(twistToRot(10, 0, Math.PI / 2), 100);
  assert.equal(twistToRot(10, 0, -Math.PI / 2), 280);
  assert.equal(twistToRot(0, 3, -3), wrapDeg(((6 - 2 * Math.PI) * -180 / Math.PI)));
  assert.equal(shiftDragToRot(350, 40), 10);
  assert.equal(shiftDragToRot(0, -2), 359);
});
test('滚轮：上滚升高 1 cm、Alt 上滚弯度 +2°', () => {
  assert.equal(wheelHeightStep(-100), 1);
  assert.equal(wheelHeightStep(53), -1);
  assert.equal(wheelHeightStep(0), 0);
  assert.equal(wheelToBend(59, -1, -40, 60), 60);
  assert.equal(wheelToBend(-40, 10, -40, 60), -40);
});
