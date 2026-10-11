// v3.0-D 垂枝（倾斜 > 85°）物理单元测试
import test from 'node:test';
import assert from 'node:assert/strict';
import { TILT_MAX, CASCADE_TILT_MAX, canCascade, maxTiltFor, chordOffset, cascadeBend, spinePts, droopDeg } from '../../src/physics.js';
const D2R = Math.PI / 180;

test('只有柔软垂枝花材可超过 85°；上限 150°', () => {
  assert.equal(TILT_MAX, 85); assert.equal(CASCADE_TILT_MAX, 150);
  for (const t of ['eucalyptus', 'orchid', 'orchidleaf', 'rattan']) { assert.ok(canCascade(t)); assert.equal(maxTiltFor(t), 150); }
  for (const t of ['rose', 'hydrangea', 'branch', 'bamboo', 'lotus', 'aspidistra', 'nope']) { assert.ok(!canCascade(t)); assert.equal(maxTiltFor(t), 85); }
});

test('直茎弦偏角为 0；弯度越大偏角越大（单调）', () => {
  assert.ok(Math.abs(chordOffset(30, 0, 0)) < 1e-9);
  let prev = -1;
  for (let b = 0; b <= 180; b += 15) { const c = chordOffset(30, b * D2R, 0); assert.ok(c > prev); prev = c; }
  // 均匀圆弧：弦偏角 = 总转角 / 2
  assert.ok(Math.abs(chordOffset(30, 90 * D2R, 0) - 45) < 0.5);
});

test('cascadeBend 让弦正好达到目标角度（含下垂）', () => {
  for (const L of [15, 30, 60]) for (const target of [90, 106, 120, 140, 150]) {
    const thD = droopDeg('eucalyptus', 85) * D2R, b = cascadeBend(L, 85, target, 0, thD);
    assert.ok(b >= 0 && b <= 180, `${L}/${target}: ${b}`);
    const got = 85 + chordOffset(L, b * D2R, thD);
    assert.ok(Math.abs(got - target) < 0.3, `${L}/${target}: ${got}`);
  }
});

test('目标不超过现有偏角时不加弯；自身弯度计入', () => {
  const thD = droopDeg('orchid', 85) * D2R; // 蝴蝶兰花头重，85° 时自然下垂已超过 92°
  assert.equal(cascadeBend(30, 85, 86, 0, thD), 0);
  const b0 = cascadeBend(30, 85, 140, 0, 0), b1 = cascadeBend(30, 85, 140, 40, 0);
  assert.ok(Math.abs(b0 - (b1 + 40)) < 0.5, `${b0} vs ${b1}+40`);
});

test('140° 垂枝的茎点全部有限、末端低于入口', () => {
  const b = cascadeBend(20, 85, 140, 0, 0);
  const pts = spinePts(20, b * D2R, 0, [0.25, 0.5, 0.75, 1]);
  for (const p of pts) for (const x of p) assert.ok(Number.isFinite(x));
  // 局部坐标 → 倾斜 85° 后的世界高度：y·cos85 − z·sin85
  const y = p => p[1] * Math.cos(85 * D2R) - p[2] * Math.sin(85 * D2R);
  assert.ok(y(pts[3]) < -10, `tip y ${y(pts[3])}`);
});
