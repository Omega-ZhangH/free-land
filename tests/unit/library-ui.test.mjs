// 花材库分组与信息卡「待确认」折叠。不改花材数据，只检查界面用的纯函数。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };

const { libraryItems } = await import('../../src/app/library-groups.js');
const { PLANTS } = await import('../../src/plants.js');
const shop = await import('../../src/shop.js');

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
shop.setFlowerData(JSON.parse(read('public/flower-data.json')));
shop.setCareCopy(JSON.parse(read('public/care-copy.json')));

test('主花把玫瑰、百合收成一组，品种 id 和标签都不变', () => {
  assert.equal(PLANTS.rose_cut.tag, '精细建模');
  assert.equal(PLANTS.lily.tag, '程序建模');
  assert.equal(PLANTS.twlily.tag, '实物扫描');
  assert.equal(PLANTS.manissa.tag, '精细建模');

  const items = libraryItems(PLANTS, 'main');
  const rose = items.find(i => i.kind === 'group' && i.id === 'rose');
  const lily = items.find(i => i.kind === 'group' && i.id === 'lily');
  assert.deepEqual(rose.ids, ['rose', 'mrose', 'sprayrose', 'rose_cut']);
  assert.deepEqual(lily.ids, ['lily', 'manissa', 'tabledance', 'siberia', 'siberia_double', 'twlily']);
  assert.equal(items[0].id, 'rose', '玫瑰组占斗南玫瑰原来的位置');
  assert.ok(items.some(i => i.kind === 'single' && i.id === 'camellia'));
  assert.ok(items.some(i => i.kind === 'single' && i.id === 'pompon'));
  assert.ok(!items.some(i => i.kind === 'single' && (i.id === 'rose' || i.id === 'lily' || i.id === 'twlily')));

  const ids = items.flatMap(i => (i.kind === 'group' ? i.ids : [i.id]));
  const mainIds = Object.keys(PLANTS).filter(k => PLANTS[k].cat === 'main');
  assert.equal(ids.length, new Set(ids).size);
  assert.deepEqual(new Set(ids), new Set(mainIds));
});

test('主花以外不分组', () => {
  for (const cat of ['filler', 'foliage', 'line', 'dried']) {
    const items = libraryItems(PLANTS, cat);
    assert.ok(items.every(i => i.kind === 'single'), cat);
    assert.deepEqual(items.map(i => i.id), Object.keys(PLANTS).filter(k => PLANTS[k].cat === cat));
  }
});

test('组里缺品种时不造空卡片；只剩一种就退回单张', () => {
  const plants = {
    rose: { cat: 'main', name: '斗南玫瑰' },
    camellia: { cat: 'main', name: '山茶' },
    lily: { cat: 'main', name: '百合' },
  };
  const items = libraryItems(plants, 'main');
  assert.deepEqual(items.map(i => i.id), ['rose', 'camellia', 'lily']);
  assert.ok(items.every(i => i.kind === 'single'));
});

function foldCount(type) {
  const fields = shop.visibleFields().filter(([k]) => shop.fieldOf(type, k).pending).length;
  const care = shop.careCopyOf(type) ? 0 : 1;
  const alias = (shop.flowerData().flowers[shop.dataKeyOf(type)]?.aliasPending || []).length;
  return fields + care + alias;
}

test('信息卡：有值的字段在前，待确认默认折进「另有 N 项待确认」', () => {
  const html = shop.infoHTML('rose', PLANTS);
  const det = html.indexOf('<details class="fi-pending">');
  assert.ok(det > 0, html.slice(0, 200));
  assert.match(html, new RegExp(`另有 ${foldCount('rose')} 项待确认`));
  assert.doesNotMatch(html, /<details class="fi-pending" open/);
  for (const [k] of shop.visibleFields()) {
    const at = html.indexOf(`data-field="${k}"`);
    assert.ok(at > 0, k);
    if (shop.fieldOf('rose', k).pending) assert.ok(at > det, `${k} 应在折叠里`);
    else assert.ok(at < det, `${k} 应排在折叠前`);
  }
  assert.ok(!html.includes('参考价') && !html.includes('data-field="price"'));
});

test('信息卡折叠不改数据，待确认原文仍在折叠块里', () => {
  const html = shop.infoHTML('twlily', PLANTS);
  assert.match(html, /另有 \d+ 项待确认/);
  assert.match(html, /实物扫描/);
  assert.match(html, /3D 扫描/);
  assert.match(html, /待确认/);
  const body = html.slice(html.indexOf('fi-pending-body'));
  assert.match(body, /待确认/);
  assert.equal(shop.fieldOf('twlily', 'season').value, '待确认');
});
