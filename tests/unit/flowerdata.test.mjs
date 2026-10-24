// v3.0-D 花材数据合并结果检查（public/flower-data.json）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_PLANTS, FLOWERS } from '../../src/plants.js';
const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const D = JSON.parse(read('public/flower-data.json'));
const PLANTS = new Set(Object.keys(BASE_PLANTS));
const NEW = new Set(Object.keys(FLOWERS));
const ALIAS = D.meta.appAliases || {};
const FIELDS = ['season', 'price', 'vaseLife', 'care'];

test('每个字段：要么有来源网址 + 访问日期，要么为「待确认」', () => {
  for (const [k, fl] of Object.entries(D.flowers)) for (const f of FIELDS) {
    const x = fl[f]; assert.ok(x, `${k}.${f}`);
    if (x.value === '待确认') { assert.ok(!x.perStemMin && !x.perStemMax, `${k}.${f} 待确认却有价格`); continue; }
    assert.match(x.source || '', /^https?:\/\//, `${k}.${f}`); assert.match(x.accessed || '', /^\d{4}-\d{2}-\d{2}$/, `${k}.${f}`);
  }
});
test('价格：perStem 要么成对有限且 min ≤ max，要么为 null', () => {
  for (const [k, fl] of Object.entries(D.flowers)) {
    const p = fl.price, a = p.perStemMin, b = p.perStemMax;
    if (a == null || b == null) { assert.ok(a == null && b == null, k); continue; }
    assert.ok(Number.isFinite(a) && Number.isFinite(b) && a >= 0 && a <= b, k);
  }
});
test('17 种现有花材都在且 inApp:true；新增条目 inApp:false（界面暂不显示）', () => {
  assert.equal(PLANTS.size, 17);
  for (const k of PLANTS) assert.equal(D.flowers[k]?.inApp, true, k);
  // v3.1：新花材（含别名 mrose→rose、bird→strelitzia）的数据条目 inApp:true；其余（品种 / 颜色条目）仍 false
  // v3.2：3D 扫描花材 twlily / cindicum 也在界面上（数据全部「待确认」）
  const live = new Set([...PLANTS, ...[...NEW].map(k => ALIAS[k] || k), 'twlily', 'cindicum',
    // 花材库第二、三批扫描花材（batch23）及其共用的条目
    ...Object.keys(D.flowers).filter(k => D.flowers[k].batch23), 'lotuspod', 'statice',
    // 真 3D 黄天霸（app id manissa → 数据 lily_yellow）
    'lily_yellow', 'lily_white',
    // PR-B：Tabledance 与重瓣型单列条目（P2-3）
    'tabledance', 'siberia_double',
    // 真 3D 瑞云殿、黄蜘蛛菊：单列条目，不共用小菊
    'ruiyundian_white', 'ruiyundian_pink', 'spider_chrysanthemum',
    // 新中式：苋穗、龙胆
    'amaranthus_green', 'gentian']);
  const extra = Object.keys(D.flowers).filter(k => !live.has(k));
  assert.ok(extra.length >= 12); // batch23：lotuspod / statice 被扫描版共用后上线
  for (const k of extra) assert.equal(D.flowers[k].inApp, false, k);
});
test('v3.1：7 种新花材都有数据条目；别名与 Codex 别名定稿', () => {
  assert.deepEqual([...NEW].sort(), ['bird', 'calla', 'carnation', 'daisy', 'lily', 'mrose', 'sprayrose']);
  for (const k of NEW) assert.equal(D.flowers[ALIAS[k] || k]?.inApp, true, k);
  assert.equal(ALIAS.siberia, 'lily_white');
  assert.equal(ALIAS.rose_cut, 'rose');
  // 通用 lily / calla：品种间不一致的字段为「待确认」
  assert.equal(D.flowers.lily.price.value, '待确认');
  // PR-B：季节补了来源；规则为「待确认，或有来源」
  assert.ok(D.flowers.lily.season.value === '待确认' || D.flowers.lily.season.source);
  assert.equal(D.flowers.calla.season.value, '待确认'); assert.equal(D.flowers.calla.vaseLife.value, '待确认');
  const ad = D.meta.aliasDecisions;
  assert.deepEqual(ad.counts, { merge: 13, separate: 16, '待确认': 3 });
  assert.deepEqual(ad.dataAliases, { eucalyptus: 'eucalyptus_round' });
  assert.ok('eucalyptus' in D.flowers, '模型 key eucalyptus 不改');
  assert.deepEqual(ad.pending.map(r => r.key), ['D08', 'D12', 'D21']);
  assert.equal(D.flowers.eucalyptus.aliasPending[0].value, '待确认');
});
test('品名注意事项写进信息卡提醒：勿忘我 = 补血草、雏菊价格 = 多头小菊', () => {
  assert.match(D.flowers.statice.cardNote, /补血草.*Limonium/);
  assert.match(D.flowers.daisy.cardNote, /多头小菊/);
  assert.match(D.flowers.chrysanthemum.cardNote, /小雏菊/);
});
test('CSV 与 JSON 行数一致（每花材 4 行 + 表头）', () => {
  const lines = read('public/flower-data.csv').trim().split(/\r?\n/);
  assert.equal(lines.length, Object.keys(D.flowers).length * 4 + 1);
});
test('fieldExtras appAliases sentence occurs once', () => {
  const sentence = 'appAliases：app 花材 id → 数据条目 id';
  const extras = D.meta.fieldExtras;
  const count = Array.isArray(extras)
    ? extras.filter(x => x.includes(sentence)).length
    : extras.split(sentence).length - 1;
  assert.equal(count, 1);
});
