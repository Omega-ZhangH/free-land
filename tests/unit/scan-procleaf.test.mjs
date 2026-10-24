// 台湾百合程序茎的叶序：螺旋互生、全茎分布、向上渐短渐稀、数量有上限
import test from 'node:test';
import assert from 'node:assert/strict';
import { procLeafLayout } from '../../src/scan/scanProcStem.js';

test('叶从下到上铺满整段，间距向上变大，叶长向上变短', () => {
  const lay = procLeafLayout(1.5, 75);
  assert.ok(lay.length >= 12 && lay.length <= 22, String(lay.length));
  assert.ok(lay[0].y === 1.5 && lay.at(-1).y > 60);
  const gaps = lay.slice(1).map((l, i) => l.y - lay[i].y);
  assert.ok(gaps.at(-1) > gaps[0] * 1.8);
  const lo = lay.slice(0, 3).reduce((a, l) => a + l.scale, 0) / 3, hi = lay.slice(-3).reduce((a, l) => a + l.scale, 0) / 3;
  assert.ok(hi < lo * 0.7, `${lo} ${hi}`);
});
test('相邻叶按约黄金角错开（互生螺旋），短茎上叶少，过短不长叶', () => {
  const lay = procLeafLayout(1.5, 40);
  for (let i = 1; i < lay.length; i++) { const d = Math.abs(lay[i].angle - lay[i - 1].angle); assert.ok(d > 2.0 && d < 2.8, String(d)); }
  assert.ok(procLeafLayout(1.5, 4).length <= 2);
  assert.equal(procLeafLayout(1.5, 1.4).length, 0);
  assert.ok(procLeafLayout(1.5, 200, { maxN: 22 }).length <= 22);
});
