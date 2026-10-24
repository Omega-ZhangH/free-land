// 「扶起」搜索：只改枝长够不到时，找最少的倾斜减少量（朝向由调用方保持）
import test from 'node:test';
import assert from 'node:assert/strict';
import { searchTilt } from '../../src/app/height-raise.js';
// 模型：入口 20 cm，最长露出 50 cm，花头下垂使高度 = 20 + 50·cos(tilt)
const model = t => 20 + 50 * Math.cos(t * Math.PI / 180);

test('当前倾斜已够得到：不改角度', () => {
  const r = searchTilt(model, 30, 60);
  assert.equal(r.changed, false); assert.equal(r.tilt, 30); assert.equal(r.reached, true);
});
test('近水平 85° 要到 67 cm：扶起到刚好够得到的最大倾斜', () => {
  const r = searchTilt(model, 85, 67);
  assert.equal(r.reached, true); assert.equal(r.changed, true);
  assert.ok(model(r.tilt) >= 66.5 && model(r.tilt + 1) < 66.5, r);
  assert.equal(r.tilt, 21);
});
test('竖直也够不到：返回 0° 并标记未达到', () => {
  const r = searchTilt(model, 80, 90);
  assert.deepEqual([r.tilt, r.reached, r.changed], [0, false, true]);
  assert.equal(r.height, 70);
});
test('求值次数有界（二分）', () => {
  let n = 0; searchTilt(t => { n++; return model(t); }, 85, 67);
  assert.ok(n <= 10, n);
});
