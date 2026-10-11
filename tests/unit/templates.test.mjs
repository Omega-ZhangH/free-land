// templates.js 评分 / 角色匹配单元测试（node --test）
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, dirOf, scoreArrangement, assignRoles, stemScore, matchCost, W_ANG, W_LEN } from '../../src/templates.js';

const S = 40;
const exact = (tpl, ids = [1, 2, 3]) => tpl.stems.map((t, i) => ({ id: ids[i], name: 'x', dir: dirOf(t.tilt, t.rot), len: t.len * S }));
const targetsOf = tpl => tpl.stems.map(t => ({ ...t, dir: dirOf(t.tilt, t.rot), L: t.len * S }));

test('完全吻合 → 每个模板 100 分、优', () => {
  for (const tpl of Object.values(TEMPLATES)) {
    const r = scoreArrangement(tpl, S, exact(tpl).reverse());
    assert.equal(r.total, 100, tpl.name); assert.equal(r.grade, '优');
    assert.deepEqual(r.result.map(x => x.stem.id), tpl.stems.map((_, i) => i + 1), '倒序输入也能找回角色');
  }
});

test('排列匹配全局最优（贪心会选错的反例）', () => {
  // 目标：角色0 竖直 L=40；角色1 竖直 L=20；角色2 水平 L=20
  const tpl = { stems: [{ tilt: 0, rot: 0, len: 1 }, { tilt: 0, rot: 0, len: 0.5 }, { tilt: 80, rot: 90, len: 0.5 }] };
  // A：竖直 30cm（对角色0、1 都差 25%/50%）；B：竖直 41cm；C：水平 20cm
  // 贪心按角色顺序：角色0 选 B，角色1 选 A，角色2 选 C —— 恰好最优；构造另一个：
  const stems = [
    { id: 1, dir: dirOf(0, 0), len: 34 },   // 角色0 好（−15%），角色1 很差
    { id: 2, dir: dirOf(5, 0), len: 37 },   // 角色0 更好（−7.5%，5°），角色1 很差
    { id: 3, dir: dirOf(0, 0), len: 21 },   // 角色1 好
  ];
  const r = scoreArrangement(tpl, S, stems);
  const total = r.result.reduce((a, x) => a + x.score, 0);
  // 枚举验证：不存在总分更高的分配
  let best = 0;
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const t = targetsOf(tpl); best = Math.max(best, p.reduce((a, si, ri) => a + stemScore(stems[si], t[ri]).score, 0));
  }
  assert.equal(total, best);
});

test('穷举结果 = 暴力最优（随机样例）', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) {
    const tpl = Object.values(TEMPLATES)[k % 5];
    const n = 1 + (k % 6);
    const stems = Array.from({ length: n }, (_, i) => ({ id: i + 1, dir: dirOf(rnd() * 85, rnd() * 360), len: 5 + rnd() * 80 }));
    const t = targetsOf(tpl);
    const got = assignRoles(t, stems);
    const cost = asg => asg.reduce((a, s, i) => a + (s ? matchCost(s, t[i]) : 2), 0);
    // 暴力：每个角色选一个不同的枝或空
    let best = Infinity;
    const opts = [-1, ...stems.keys()];
    for (const a of opts) for (const b of opts) for (const c of opts) {
      const pick = [a, b, c]; const used = pick.filter(x => x >= 0);
      if (new Set(used).size !== used.length) continue;
      best = Math.min(best, cost(pick.map(x => x >= 0 ? stems[x] : null)));
    }
    assert.ok(Math.abs(cost(got) - best) < 1e-9, `case ${k}`);
  }
});

test('手动指定角色优先；重复 role 只取第一枝', () => {
  const tpl = TEMPLATES.rishin, ex = exact(tpl);
  ex[0].role = 2; // 把主枝的形状强制当客枝
  const r = scoreArrangement(tpl, S, ex);
  assert.equal(r.result[2].stem.id, 1);
  assert.ok(r.result[2].score < 100);
  const dup = [{ id: 1, dir: dirOf(10, 330), len: 60, role: 0 }, { id: 2, dir: dirOf(10, 330), len: 60, role: 0 }];
  const r2 = scoreArrangement(tpl, S, dup);
  assert.equal(r2.result[0].stem.id, 1);
  assert.ok(r2.result.every(x => x.stem?.id !== 2), '第二个 role=0 不参与自动匹配');
});

test('缺枝、空数组、长度 0、S=0 不产生 NaN', () => {
  const tpl = TEMPLATES.triangle;
  let r = scoreArrangement(tpl, S, []);
  assert.equal(r.total, 0); assert.equal(r.ratio, null); assert.equal(r.grade, '待练习');
  r = scoreArrangement(tpl, S, [{ id: 1, dir: dirOf(0, 0), len: 0 }]);
  assert.equal(r.result.filter(x => x.stem).length, 1);
  assert.ok(Number.isFinite(r.total));
  r = scoreArrangement(tpl, 0, exact(tpl));
  assert.ok(Number.isFinite(r.total));
  for (const x of r.result) assert.ok(Number.isFinite(x.score));
});

test('匹配成本与评分同权重：成本越低分越高', () => {
  assert.equal(W_ANG + W_LEN, 1);
  const t = targetsOf(TEMPLATES.keisha)[0];
  const a = { dir: dirOf(52, 295), len: t.L * 1.3 }, b = { dir: dirOf(40, 295), len: t.L };
  const sa = stemScore(a, t).score, sb = stemScore(b, t).score;
  assert.equal(matchCost(a, t) < matchCost(b, t), sa > sb);
  assert.equal(Math.round(100 * (1 - matchCost(b, t))), sb);
});
