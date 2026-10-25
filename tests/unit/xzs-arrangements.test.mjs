import test from 'node:test';
import assert from 'node:assert/strict';
import { XZS_ARRANGEMENTS, XZS_DEMO_VESSELS } from '../../src/xzs-arrangements.js';
import { PLANTS } from '../../src/plants.js';

test('新中式三束复刻：结构、花材 id、器皿映射', () => {
  assert.deepEqual(Object.keys(XZS_ARRANGEMENTS).sort(), ['xzs_glass', 'xzs_greenjar', 'xzs_qinghua']);
  assert.deepEqual(XZS_DEMO_VESSELS, { xzs_qinghua: 'guanyin', xzs_glass: 'glass', xzs_greenjar: 'ceramic' });
  for (const [k, list] of Object.entries(XZS_ARRANGEMENTS)) {
    assert.ok(list.length >= 12 && list.length <= 20, k);
    for (const [type, x, z, len, tilt, rot] of list) {
      assert.ok(PLANTS[type], `${k}: ${type}`);
      assert.ok(Math.hypot(x, z) <= 1.0001, `${k}: ${type} 入口在瓶口内`);
      assert.ok(len > 10 && len < 80 && tilt >= 0 && tilt <= 110 && rot >= 0 && rot < 360, `${k}: ${type}`);
    }
  }
});
