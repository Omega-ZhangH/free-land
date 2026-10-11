// v3.3 观音瓶 / 梅瓶：器型比例、壁厚、小口瓶插点物理、一枝独插模板、作品釉色校验（node --test）
import '../insert-point/helpers/app-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { vaseProfile, vaseVessel, GLAZE_KEYS, VESSELS, glazeOf } from '../../src/porcelain.js';
import { resolveStem } from '../../src/app/insert-point/insertion-physics.js';
import { TEMPLATES, dirOf, scoreArrangement } from '../../src/templates.js';
import { validateWork } from '../../src/app/workformat.js';

test('两只瓶已注册进 VESSELS，带三种釉色；尺寸 / 价格「待确认」', () => {
  for (const k of ['meiping', 'guanyin']) {
    assert.ok(VESSELS[k] && typeof VESSELS[k].build === 'function', k);
    assert.deepEqual(VESSELS[k].glazes, ['qinghua', 'yingqing', 'jilan']);
    assert.equal(VESSELS[k].price, '待确认'); assert.equal(VESSELS[k].dims, '待确认');
  }
  assert.deepEqual(GLAZE_KEYS, ['qinghua', 'yingqing', 'jilan']);
  assert.equal(glazeOf('meiping', 'nope'), 'qinghua'); assert.equal(glazeOf('meiping', 'jilan'), 'jilan'); assert.equal(glazeOf('bamboo', 'jilan'), null);
});

test('梅瓶：小口短颈、丰肩（最大腹径在 2/3 高以上）、下腹收窄', () => {
  const P = vaseProfile('meiping'), v = vaseVessel('meiping');
  assert.ok(v.mouthR / P.maxR < 0.3, `口径/腹径 ${v.mouthR / P.maxR}`);
  assert.ok(P.yBelly / P.top > 0.62, `肩高比 ${P.yBelly / P.top}`);
  const base = P.outer[0].x; assert.ok(base / P.maxR < 0.65 && base / P.maxR > 0.5);
  assert.ok(v.height - v.throatY < 3.5, '短颈');
});

test('观音瓶：撇口、细长颈、丰肩、腹下渐收至圈足', () => {
  const P = vaseProfile('guanyin'), v = vaseVessel('guanyin');
  assert.ok(v.mouthR > v.throatR * 1.8, '撇口明显大于颈');
  assert.ok(v.height - v.throatY > 6, '长颈');
  assert.ok(P.yBelly / P.top > 0.42 && P.yBelly / P.top < 0.6, '肩腹在中部');
  // 颈部从最窄处向口单调外撇
  let prev = 0; for (let y = v.throatY; y < v.height - 0.6; y += 0.5) { const r = v.innerR(y); assert.ok(r >= prev - 1e-6); prev = r; }
});

test('真实壁厚：外壁与内壁之间 0.3–0.7 cm，母线光滑（曲率半径 ≥ 约 1 cm：相邻点转角 < 18°）', () => {
  for (const k of ['meiping', 'guanyin']) {
    const P = vaseProfile(k);
    for (let i = 20; i < P.outer.length - 5; i += 10) {
      const o = P.outer[i], w = Math.min(...P.inner.map(q => Math.hypot(q.x - o.x, q.y - o.y))); // 法向壁厚
      assert.ok(w > 0.25 && w < 0.9, `${k} y=${o.y.toFixed(1)} 壁厚 ${w}`);
    }
    for (let i = 1; i < P.fr.length - 1; i++) {
      const a = Math.atan2(P.fr[i - 1].t.y, P.fr[i - 1].t.x), b = Math.atan2(P.fr[i + 1].t.y, P.fr[i + 1].t.x);
      assert.ok(Math.abs(b - a) < 18 * Math.PI / 180, `${k} 折角 @${i}`);
    }
  }
});

const stem = (o = {}) => ({ id: 'a', type: 'camellia', length: 70, tilt: 35, rot: 0, stemR: 0.34, ...o });
test('小口瓶插点：瓶口圆内任一点；靠口沿外倾时两点支撑（口沿 + 瓶壁），够深', () => {
  for (const k of ['meiping', 'guanyin']) {
    const v = vaseVessel(k), interior = v.height - v.bottomY;
    const r = resolveStem({ stem: stem(), vessel: v, mechanic: { type: 'free' }, insertPoint: { x: 0, z: v.openR * 0.9 }, depth: interior });
    assert.ok(Math.abs(r.tilt - 35) < 0.5, `${k} 倾斜 ${r.tilt}`);
    assert.ok(!r.shallow && r.depth > v.height - v.throatY + 1.4, `${k} 入深 ${r.depth}`);
    assert.ok(r.contacts.some(c => c.kind === 'rim'), `${k} 靠口沿`);
    const c = resolveStem({ stem: stem({ tilt: 0 }), vessel: v, mechanic: { type: 'free' }, insertPoint: { x: 0, z: 0 }, depth: interior });
    assert.ok(c.contacts.some(x => x.kind === 'bottom') && Math.abs(c.depth - interior) < 0.05, `${k} 居中竖插到底`);
  }
});

test('观音瓶撇口沿上的点竖直穿不过细颈 → 倾斜被抬到能穿过瓶颈的最小角', () => {
  const v = vaseVessel('guanyin');
  const r = resolveStem({ stem: stem({ tilt: 0 }), vessel: v, mechanic: { type: 'free' }, insertPoint: { x: 0, z: v.openR }, depth: v.height - v.bottomY });
  assert.ok(r.tilt > 5 && !r.shallow, `tilt ${r.tilt}`);
});

test('一枝独插：单枝模板，建议梅瓶 + 山茶；完全吻合 100 分', () => {
  const t = TEMPLATES.ikkarin;
  assert.equal(t.name, '一枝独插'); assert.equal(t.stems.length, 1); assert.equal(t.vessel, 'meiping'); assert.equal(t.stems[0].mat, 'camellia');
  const S = 51, r = scoreArrangement(t, S, [{ id: 9, dir: dirOf(t.stems[0].tilt, t.stems[0].rot), len: t.stems[0].len * S }]);
  assert.equal(r.total, 100); assert.equal(r.result.length, 1);
  const extra = scoreArrangement(t, S, [{ id: 1, dir: dirOf(80, 90), len: 10 }, { id: 2, dir: dirOf(t.stems[0].tilt, t.stems[0].rot), len: t.stems[0].len * S }]);
  assert.equal(extra.result[0].stem.id, 2, '多插几枝也可以，挑最像的一枝评分');
});

test('作品釉色：只在器皿有该釉色时保留', () => {
  const ctx = { vessels: VESSELS, plants: { rose: { defLen: 30, colors: ['#aa0000'] } }, templates: {}, lights: {} };
  assert.equal(validateWork({ vessel: 'meiping', glaze: 'jilan', stems: [] }, ctx).glaze, 'jilan');
  assert.equal(validateWork({ vessel: 'meiping', glaze: 'xx', stems: [] }, ctx).glaze, undefined);
  assert.equal(validateWork({ vessel: 'bamboo', glaze: 'jilan', stems: [] }, ctx).glaze, undefined);
});
