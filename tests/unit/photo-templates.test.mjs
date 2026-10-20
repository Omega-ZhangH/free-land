// v3.0-D 照片模板 + 替身表单元测试
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEMPLATES, dirOf, scoreArrangement } from '../../src/templates.js';
import { PHOTO_TEMPLATES } from '../../src/photo-templates.js';
import { SUBSTITUTES, resolvePlant, resolveVessel, pendingSubs, subNote } from '../../src/substitutes.js';
import { maxTiltFor } from '../../src/physics.js';

const src = f => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const keysOf = (txt, re) => Object.fromEntries([...txt.matchAll(re)].map(m => [m[1], { name: m[2] }]));
const PLANTS = keysOf(src('plants.js'), /^\s+(\w+): \{ name: '([^']+)'/gm);
const VESSELS = keysOf(src('vessels.js'), /^\s+(\w+): \{ name: '([^']+)', sub:/gm);
const NEW = ['goblet_crescent', 'round_dome', 'modern_free', 'lotus_suiban'];

test('四个照片模板已并入 TEMPLATES，名称正确，原 5 个模板不变', () => {
  for (const k of ['rishin', 'keisha', 'triangle', 'lshape', 'crescent']) assert.ok(TEMPLATES[k] && !TEMPLATES[k].photo);
  const names = NEW.map(k => TEMPLATES[k]?.name);
  for (const n of ['高脚杯不对称新月形', '圆头花束形', '现代自由式', '水盘剑山莲花式']) assert.ok(names.some(x => x.includes(n)), n);
  assert.equal(Object.keys(TEMPLATES).length, 13); // v3.3 + 一枝独插（ikkarin）；2026-10-20 + 3 个作品模板（yoongcu）
});

test('结构：三枝 + 多边形轮廓 + 辅助枝，数值合法', () => {
  for (const k of NEW) {
    const t = TEMPLATES[k];
    assert.equal(t.stems.length, 3);
    assert.ok(Array.isArray(t.silhouette) && t.silhouette.length >= 8);
    for (const [x, y] of t.silhouette) assert.ok(Math.abs(x) < 2.5 && y > -1 && y < 2.5);
    for (const s of [...t.stems, ...t.extras]) {
      assert.ok(s.tilt >= 0 && s.tilt <= 150 && s.rot >= 0 && s.rot < 360 && s.len > 0.1 && s.len < 2.5, JSON.stringify(s));
      assert.ok(resolvePlant(s.mat, PLANTS), `材料无法映射：${s.mat}`);
      // 超过 85° 的目标必须落在可垂的花材上（否则练习无法达到）
      if (s.tilt > 85) assert.equal(maxTiltFor(resolvePlant(s.mat, PLANTS)), 150, `${k} ${s.mat} ${s.tilt}`);
    }
    assert.ok(resolveVessel(t.vessel, VESSELS), t.vessel);
  }
});

test('新月形（高脚杯）含约 140° 的下垂枝', () => {
  const ex = TEMPLATES.goblet_crescent.extras.find(e => e.tilt >= 130);
  assert.ok(ex && Math.abs(ex.tilt - 140) <= 5 && resolvePlant(ex.mat, PLANTS) === 'eucalyptus');
});

test('完全吻合 → 100 分；偏离 → 降分（沿用现有评分）', () => {
  for (const k of NEW) {
    const tpl = TEMPLATES[k], S = 37;
    const st = tpl.stems.map((t, i) => ({ id: i + 1, name: 'x', dir: dirOf(t.tilt, t.rot), len: t.len * S }));
    assert.equal(scoreArrangement(tpl, S, st).total, 100, k);
    st[0].dir = dirOf((tpl.stems[0].tilt + 35) % 150, tpl.stems[0].rot);
    assert.ok(scoreArrangement(tpl, S, st).total < 100, k);
  }
});

test('替身表：缺失对象映射到现有对象，真实对象就绪后自动改用', () => {
  for (const [k, s] of Object.entries(SUBSTITUTES)) {
    const lib = s.kind === 'vessel' ? VESSELS : PLANTS;
    assert.ok(lib[s.use], `${k} → ${s.use} 不存在`);
    assert.ok(!lib[k], `${k} 已有真实对象，应从替身表移除或保持自动生效`);
  }
  assert.equal(resolvePlant('fern', PLANTS), 'eucalyptus');
  assert.equal(resolvePlant('fern', { ...PLANTS, fern: { name: '蕨叶' } }), 'fern');
  assert.equal(resolveVessel('goblet', VESSELS), 'glass');
  assert.equal(resolveVessel('goblet', { ...VESSELS, goblet: { name: '高脚杯' } }), 'goblet');
  assert.equal(resolvePlant('unknown_thing', PLANTS), null);
  const note = subNote(['goblet', 'dendrobium', 'rose', 'dendrobium'], PLANTS, VESSELS);
  assert.match(note, /高脚玻璃杯暂用「玻璃瓶」代替/); assert.match(note, /石斛兰暂用「蝴蝶兰」代替/);
  assert.equal(note.match(/石斛兰/g).length, 1);
  assert.equal(pendingSubs(['rose', 'suiban'], PLANTS, VESSELS).length, 0);
});

test('照片模板生成文件与 PHOTO_TEMPLATES 一致', () => {
  for (const k of NEW) assert.equal(TEMPLATES[k], PHOTO_TEMPLATES[k]);
});
