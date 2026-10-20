// 2026-10-20 作品模板（参考 @yoongcu）单元测试：模板能载入、花材 id 都能解析、替身都已标注、器皿 / 釉色存在
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEMPLATES, dirOf, scoreArrangement } from '../../src/templates.js';
import { YOONGCU_TEMPLATES, placeholdersOf } from '../../src/yoongcu-templates.js';
import { maxTiltFor } from '../../src/physics.js';
import { PLANTS as PLANT_TABLE } from '../../src/plants.js';

const src = f => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
// 真实花材表（plants.js 在 node 下可直接载入）
const PLANTS = new Set(Object.keys(PLANT_TABLE));
const KEYS = ['yc_qinghua_oriental', 'yc_greenjar_warm', 'yc_frosted_vertical'];
const all = t => [...t.stems, ...t.extras];

test('三个作品模板都已并入 TEMPLATES', () => {
  for (const k of KEYS) assert.equal(TEMPLATES[k], YOONGCU_TEMPLATES[k], k);
  assert.deepEqual(Object.keys(YOONGCU_TEMPLATES), KEYS);
  for (const n of ['青花瓶绿白东方式', '绿罐暖色张扬式', '磨砂玻璃白绿竖线式']) assert.ok(KEYS.some(k => TEMPLATES[k].name.includes(n)), n);
});

test('结构合法：三枝 + 辅助枝 + 轮廓，可垂角度只给可垂花材', () => {
  for (const k of KEYS) {
    const t = TEMPLATES[k];
    assert.equal(t.stems.length, 3, k);
    assert.ok(t.extras.length >= 4, k);
    assert.ok(Array.isArray(t.silhouette) && t.silhouette.length >= 8);
    for (const [x, y] of t.silhouette) assert.ok(Math.abs(x) < 2.5 && y > -1 && y < 2.5);
    for (const s of all(t)) {
      assert.ok(s.tilt >= 0 && s.tilt <= 150 && s.rot >= 0 && s.rot < 360 && s.len > 0.1 && s.len < 2.5, JSON.stringify(s));
      if (s.tilt > 85) assert.equal(maxTiltFor(s.mat), 150, `${k} ${s.mat} ${s.tilt}`);
    }
    assert.ok(t.heightRatio > 1.5 && t.heightRatio < 3.5);
    assert.equal(t.stage, 'chinese_ming_table'); // 只是场景提示
    assert.ok(t.palette.length >= 5 && t.palette.every(p => /^#[0-9a-f]{6}$/i.test(p.hex) && p.name));
    // 照模板摆满分
    const S = 40, r = scoreArrangement(t, S, t.stems.map((s, i) => ({ id: i, dir: dirOf(s.tilt, s.rot), len: s.len * S })));
    assert.equal(r.total, 100);
  }
});

test('所有花材 id 都能解析到现有花材；颜色在该花材的颜色列表里', () => {
  for (const k of KEYS) for (const s of all(TEMPLATES[k])) {
    assert.ok(PLANTS.has(s.mat), `${k}：${s.mat}`);
    if (s.color) assert.ok(PLANT_TABLE[s.mat].colors.includes(s.color), `${k}：${s.mat} ${s.color}`);
  }
});

test('替身都已标注：placeholder + intended（尚不存在）+ intendedName', () => {
  const want = ['pine_long', 'trumpet_lily', 'lotus_bud', 'tbd_double_yellowgreen', 'green_spider_mum', 'amaranthus', 'dill', 'spider_mum', 'dahlia',
    'needle_sprig', 'orange_pointed_small', 'white_green_single', 'green_pointed_flower', 'fine_leaf_vine', 'white_ball_small'];
  const got = new Set();
  for (const k of KEYS) for (const p of placeholdersOf(TEMPLATES[k])) {
    assert.ok(p.intended && p.intendedName && p.mat, JSON.stringify(p));
    assert.ok(!PLANTS.has(p.intended), `${p.intended} 已有真花材，应去掉 placeholder`);
    got.add(p.intended);
  }
  assert.deepEqual([...got].sort(), want.sort());
  // 非替身的花材不能带 intended
  for (const k of KEYS) for (const s of all(TEMPLATES[k])) if (!s.placeholder) assert.equal(s.intended, undefined);
});

test('器皿：罐（青花 / 绿地青花）与磨砂玻璃锥形瓶已注册；釉色列表不影响梅瓶 / 观音瓶', async () => {
  const p = src('porcelain.js');
  assert.match(p, /guan: \{ name: '罐'.*glazes: \['qinghua', 'lvdi'\]/);
  assert.match(p, /frosted_cone: \{ name: '磨砂玻璃锥形瓶'/);
  assert.match(p, /GLAZE_KEYS = \['qinghua', 'yingqing', 'jilan'\]/);
  assert.equal(TEMPLATES.yc_qinghua_oriental.vessel, 'guan');
  assert.equal(TEMPLATES.yc_greenjar_warm.glaze, 'lvdi');
  assert.equal(TEMPLATES.yc_frosted_vertical.vessel, 'frosted_cone');
  const { frostedInnerR } = await import('../../src/vessel-frosted.js');
  assert.ok(frostedInnerR(28) > frostedInnerR(3), '倒锥：口大底小');
});

test('罐的物理字段：口径够插多枝、重心低', async () => {
  const { vaseVessel } = await import('../../src/porcelain.js');
  const v = vaseVessel('guan');
  assert.ok(v.height > 22 && v.height < 26, `高 ${v.height}`);
  assert.ok(v.mouthR > 4 && v.mouthR < 6, `口内径 ${v.mouthR}`);
  assert.ok(v.maxR > 10 && v.bellyY > v.height * 0.5);
});
